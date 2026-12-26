// Protein supplement inventory (linked to S.nutritionDays consumption),
// cost-per-20g-protein ("단성비") calculator, and receipt/nutrition-label parser.
import { todayISO, uid } from '../format.ts'
import { secureGet, secureRemove, secureSet } from '../coach-secrets.js'
import type {
  FoodItem, ISODate, ProteinCompareItem, ProteinInventoryItem, State,
} from '../../types/model.ts'
import { cleanMacros } from './macros.ts'
import { shiftISO } from './diary.ts'

export const PROTEIN_FOOD_PREFIX = 'protein:'
export const VISION_KEY_STORAGE = 'nutrition.geminiApiKey'
const WEB_KEY_FALLBACK = 'gym_nutrition_gemini_key'

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/
const LB_TO_G = 453.59237

export interface ProteinMetrics {
  totalGrams: number
  servingG: number
  proteinPerServingG: number
  servingsTotal: number
  proteinPct: number
  totalProteinG: number
  pricePer20gProtein: number | null
  pricePerServing: number | null
  grade: 'great' | 'good' | 'premium' | null
}

/**
 * Calculates key value metrics for a protein supplement:
 *   - proteinPct: % protein by weight
 *   - totalProteinG: total grams of protein in the container
 *   - pricePer20gProtein: KRW per 20g of pure protein ("단성비")
 *   - pricePerServing: KRW per scoop/serving
 */
export function proteinMetrics(item: {
  totalGrams?: number
  servingG?: number
  proteinPerServingG?: number
  price?: number
}): ProteinMetrics {
  const totalGrams = Math.max(0, Number(item.totalGrams) || 0)
  const servingG = Math.max(1, Number(item.servingG) || 30)
  const proteinPerServingG = Math.max(0, Number(item.proteinPerServingG) || 0)
  const price = Math.max(0, Number(item.price) || 0)

  const servingsTotal = totalGrams > 0 ? Math.round((totalGrams / servingG) * 10) / 10 : 0
  const proteinPct = servingG > 0 ? Math.round((proteinPerServingG / servingG) * 1000) / 10 : 0
  const totalProteinG = totalGrams > 0 && servingG > 0 ? Math.round(((totalGrams / servingG) * proteinPerServingG) * 10) / 10 : 0

  const pricePer20gProtein = price > 0 && totalProteinG > 0 ? Math.round((price / totalProteinG) * 20) : null
  const pricePerServing = price > 0 && servingsTotal > 0 ? Math.round(price / servingsTotal) : null

  let grade: ProteinMetrics['grade'] = null
  if (pricePer20gProtein != null) {
    if (pricePer20gProtein <= 900) grade = 'great'
    else if (pricePer20gProtein <= 1300) grade = 'good'
    else grade = 'premium'
  }

  return {
    totalGrams,
    servingG,
    proteinPerServingG,
    servingsTotal,
    proteinPct,
    totalProteinG,
    pricePer20gProtein,
    pricePerServing,
    grade,
  }
}

export interface ProteinStockEstimate {
  consumedGrams: number
  consumedServings: number
  remainingGrams: number
  remainingPct: number
  servingsLeft: number
  avgDailyGrams: number
  estimatedDaysLeft: number | null
  lowStock: boolean
}

/**
 * Estimates remaining protein stock by subtracting diet entries linked to this supplement
 * (`foodId === 'protein:' + item.id`) on or after `item.purchasedDate` from `totalGrams + manualAdjustG`.
 */
export function estimateProteinStock(
  S: Partial<State> | null | undefined,
  item: ProteinInventoryItem,
  today: ISODate = todayISO(),
): ProteinStockEstimate {
  const totalGrams = Math.max(0, Number(item.totalGrams) || 0)
  const servingG = Math.max(1, Number(item.servingG) || 30)
  const adjustG = Number(item.manualAdjustG) || 0
  const startIso = ISO.test(String(item.purchasedDate || '')) ? item.purchasedDate! : '1970-01-01'
  const foodId = PROTEIN_FOOD_PREFIX + item.id
  const recentCutoff = shiftISO(today, -13) // 14-day rolling window

  let consumedGrams = 0
  let recentGrams = 0
  const daysMap = isMap(S?.nutritionDays) ? S.nutritionDays : {}

  for (const [iso, day] of Object.entries(daysMap)) {
    if (!ISO.test(iso) || iso < startIso || iso > today) continue
    const entries = Array.isArray(day?.entries) ? day.entries : []
    for (const e of entries) {
      if (!e || e.foodId !== foodId) continue
      if (iso === startIso && item.purchasedAt && e.at && e.at < item.purchasedAt - 60_000) continue
      const g = Math.max(0, Number(e.grams) || 0)
      consumedGrams += g
      if (iso >= recentCutoff) recentGrams += g
    }
  }

  consumedGrams = Math.round(consumedGrams * 10) / 10
  const remainingGrams = Math.max(0, Math.round(totalGrams + adjustG - consumedGrams))
  const remainingPct = totalGrams > 0 ? Math.min(100, Math.max(0, Math.round((remainingGrams / totalGrams) * 100))) : 0
  const servingsLeft = Math.round((remainingGrams / servingG) * 10) / 10
  const consumedServings = Math.round((consumedGrams / servingG) * 10) / 10

  // Compute days elapsed inside the 14-day window (at least 1 day) so recent purchases don't under-report daily usage.
  const windowStart = startIso > recentCutoff ? startIso : recentCutoff
  const windowDays = Math.max(1, Math.min(14, diffDays(windowStart, today) + 1))
  const avgDailyGrams = recentGrams > 0 ? Math.round((recentGrams / windowDays) * 10) / 10 : 0
  const estimatedDaysLeft = avgDailyGrams > 0 ? Math.ceil(remainingGrams / avgDailyGrams) : null
  const lowStock = remainingGrams === 0 || remainingPct <= 20 || servingsLeft <= 5 || (estimatedDaysLeft != null && estimatedDaysLeft <= 7)

  return {
    consumedGrams,
    consumedServings,
    remainingGrams,
    remainingPct,
    servingsLeft,
    avgDailyGrams,
    estimatedDaysLeft,
    lowStock,
  }
}

function diffDays(aIso: ISODate, bIso: ISODate): number {
  const [ay, am, ad] = aIso.split('-').map(Number)
  const [by, bm, bd] = bIso.split('-').map(Number)
  const a = Date.UTC(ay || 2026, (am || 1) - 1, ad || 1)
  const b = Date.UTC(by || 2026, (bm || 1) - 1, bd || 1)
  return Math.max(0, Math.round((b - a) / 86400000))
}

/** Converts a ProteinInventoryItem into a FoodItem linked by `protein:<id>` for diet logging. */
export function proteinToFoodItem(item: ProteinInventoryItem): FoodItem | null {
  if (!item?.id || !item.name) return null
  const servingG = Math.max(1, Number(item.servingG) || 30)
  const protein = Math.max(0, Number(item.proteinPerServingG) || 0)
  const carbs = Math.max(0, Number(item.carbsPerServingG) || 0)
  const fat = Math.max(0, Number(item.fatPerServingG) || 0)
  const kcal = Number(item.kcalPerServing) > 0
    ? Number(item.kcalPerServing)
    : Math.round(protein * 4 + carbs * 4 + fat * 9)
  const factor = 100 / servingG
  return {
    id: PROTEIN_FOOD_PREFIX + item.id,
    name: item.flavor ? `${item.name} (${item.flavor})` : item.name,
    ...(item.brand ? { brand: item.brand } : {}),
    servingG,
    per100g: cleanMacros({
      kcal: kcal * factor,
      protein: protein * factor,
      carbs: carbs * factor,
      fat: fat * factor,
    }),
    source: 'custom',
    _ts: item._ts,
  }
}

/* ---------- Stamped-map CRUD ---------- */

export function saveProteinItem(
  s: Partial<State>,
  input: Omit<ProteinInventoryItem, 'id' | '_ts'> & { id?: string },
  now: number = Date.now(),
): ProteinInventoryItem | null {
  const name = String(input.name || '').trim().slice(0, 120)
  if (!name) return null
  if (!isMap(s.proteinInventory)) s.proteinInventory = {}
  const id = input.id || 'p_' + uid()
  const item: ProteinInventoryItem = {
    id,
    name,
    ...(input.brand ? { brand: String(input.brand).trim().slice(0, 80) } : {}),
    ...(input.flavor ? { flavor: String(input.flavor).trim().slice(0, 60) } : {}),
    totalGrams: Math.max(1, Math.round(Number(input.totalGrams) || 1000)),
    servingG: Math.max(1, Math.round((Number(input.servingG) || 30) * 10) / 10),
    proteinPerServingG: Math.max(0, Math.round((Number(input.proteinPerServingG) || 22) * 10) / 10),
    ...(Number(input.kcalPerServing) > 0 ? { kcalPerServing: Math.round(Number(input.kcalPerServing)) } : {}),
    ...(Number(input.carbsPerServingG) >= 0 && input.carbsPerServingG != null ? { carbsPerServingG: Math.round(Number(input.carbsPerServingG) * 10) / 10 } : {}),
    ...(Number(input.fatPerServingG) >= 0 && input.fatPerServingG != null ? { fatPerServingG: Math.round(Number(input.fatPerServingG) * 10) / 10 } : {}),
    ...(Number(input.price) > 0 ? { price: Math.round(Number(input.price)) } : {}),
    currency: input.currency || 'KRW',
    purchasedDate: ISO.test(String(input.purchasedDate || '')) ? input.purchasedDate : todayISO(),
    purchasedAt: Number(input.purchasedAt) > 0 ? Number(input.purchasedAt) : now,
    ...(Number.isFinite(Number(input.manualAdjustG)) && Number(input.manualAdjustG) !== 0 ? { manualAdjustG: Math.round(Number(input.manualAdjustG)) } : {}),
    ...(input.archived ? { archived: true } : {}),
    _ts: now,
  }
  s.proteinInventory[id] = item
  return item
}

/** Calibrates physical remaining grams for a protein tub by adjusting `manualAdjustG`. */
export function calibrateProteinRemaining(
  s: Partial<State>,
  id: string,
  actualRemainingGrams: number,
  today: ISODate = todayISO(),
  now: number = Date.now(),
): boolean {
  if (!isMap(s.proteinInventory)) return false
  const item = s.proteinInventory[id]
  if (!item || !item.name) return false
  const est = estimateProteinStock(s, { ...item, manualAdjustG: 0 }, today)
  const target = Math.max(0, Math.round(actualRemainingGrams))
  const total = Math.max(0, Number(item.totalGrams) || 0)
  const nextAdjust = Math.round(target + est.consumedGrams - total)
  s.proteinInventory[id] = { ...item, manualAdjustG: nextAdjust, _ts: now }
  return true
}

/** Marks a protein inventory entry deleted with a tombstone so removal syncs. */
export function deleteProteinItem(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.proteinInventory) || !id) return
  s.proteinInventory[id] = { id, _ts: now }
}

/** Active (non-deleted) protein inventory items, newest purchase first. */
export function proteinInventoryOf(S: Partial<State> | null | undefined, includeArchived: boolean = false): ProteinInventoryItem[] {
  const map = isMap(S?.proteinInventory) ? S.proteinInventory : {}
  const out: ProteinInventoryItem[] = []
  for (const [id, raw] of Object.entries(map)) {
    if (!raw || typeof raw !== 'object' || !raw.name) continue
    if (!includeArchived && raw.archived) continue
    out.push({ ...raw, id })
  }
  return out.sort((a, b) => (b.purchasedAt || b._ts || 0) - (a.purchasedAt || a._ts || 0))
}

export function saveCompareItem(
  s: Partial<State>,
  input: Omit<ProteinCompareItem, 'id' | '_ts'> & { id?: string },
  now: number = Date.now(),
): ProteinCompareItem | null {
  const name = String(input.name || '').trim().slice(0, 120)
  if (!name) return null
  if (!isMap(s.proteinCompare)) s.proteinCompare = {}
  const id = input.id || 'pc_' + uid()
  const item: ProteinCompareItem = {
    id,
    name,
    ...(input.brand ? { brand: String(input.brand).trim().slice(0, 80) } : {}),
    totalGrams: Math.max(1, Math.round(Number(input.totalGrams) || 1000)),
    servingG: Math.max(1, Math.round((Number(input.servingG) || 30) * 10) / 10),
    proteinPerServingG: Math.max(0, Math.round((Number(input.proteinPerServingG) || 22) * 10) / 10),
    ...(Number(input.kcalPerServing) > 0 ? { kcalPerServing: Math.round(Number(input.kcalPerServing)) } : {}),
    ...(Number(input.carbsPerServingG) >= 0 && input.carbsPerServingG != null ? { carbsPerServingG: Math.round(Number(input.carbsPerServingG) * 10) / 10 } : {}),
    ...(Number(input.fatPerServingG) >= 0 && input.fatPerServingG != null ? { fatPerServingG: Math.round(Number(input.fatPerServingG) * 10) / 10 } : {}),
    price: Math.max(0, Math.round(Number(input.price) || 0)),
    currency: input.currency || 'KRW',
    ...(input.note ? { note: String(input.note).trim().slice(0, 160) } : {}),
    _ts: now,
  }
  s.proteinCompare[id] = item
  return item
}

export function deleteCompareItem(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.proteinCompare) || !id) return
  s.proteinCompare[id] = { id, _ts: now }
}

/** Active comparison items sorted by best cost per 20g protein (ascending). */
export function proteinCompareOf(S: Partial<State> | null | undefined): (ProteinCompareItem & { metrics: ProteinMetrics })[] {
  const map = isMap(S?.proteinCompare) ? S.proteinCompare : {}
  const out: (ProteinCompareItem & { metrics: ProteinMetrics })[] = []
  for (const [id, raw] of Object.entries(map)) {
    if (!raw || typeof raw !== 'object' || !raw.name) continue
    out.push({ ...raw, id, metrics: proteinMetrics(raw) })
  }
  return out.sort((a, b) => {
    const pa = a.metrics.pricePer20gProtein ?? Number.POSITIVE_INFINITY
    const pb = b.metrics.pricePer20gProtein ?? Number.POSITIVE_INFINITY
    if (pa !== pb) return pa - pb
    return b.metrics.proteinPct - a.metrics.proteinPct
  })
}

/** Promotes a comparison candidate into active inventory (1-tap after purchase). */
export function promoteCompareToInventory(
  s: Partial<State>,
  compareItem: ProteinCompareItem,
  now: number = Date.now(),
): ProteinInventoryItem | null {
  return saveProteinItem(s, {
    name: compareItem.name,
    brand: compareItem.brand,
    totalGrams: compareItem.totalGrams,
    servingG: compareItem.servingG,
    proteinPerServingG: compareItem.proteinPerServingG,
    kcalPerServing: compareItem.kcalPerServing,
    carbsPerServingG: compareItem.carbsPerServingG,
    fatPerServingG: compareItem.fatPerServingG,
    price: compareItem.price,
    currency: compareItem.currency,
    purchasedDate: todayISO(),
    purchasedAt: now,
  }, now)
}

/* ---------- Receipt & Nutrition Label Text / Screenshot Parser ---------- */

export interface ParsedProteinData {
  name?: string
  brand?: string
  flavor?: string
  totalGrams?: number
  servingG?: number
  proteinPerServingG?: number
  kcalPerServing?: number
  carbsPerServingG?: number
  fatPerServingG?: number
  price?: number
}

/**
 * Extracts structured protein supplement fields from Korean/English order text or OCR output
 * (Coupang, Naver Shopping, Myprotein, iHerb receipts & nutrition facts labels).
 */
export function parseProteinText(raw: string): ParsedProteinData {
  const text = String(raw || '').trim()
  if (!text) return {}
  const out: ParsedProteinData = {}

  // 1. Price (KRW): "54,900원", "₩62,000", "결제금액 49,800"
  const pricePatterns = [
    /(?:결제\s*금액|총\s*결제|최종\s*가격|판매가|가격)[^\d]{0,12}(\d{1,3}(?:,\d{3})+|\d{4,6})/i,
    /(\d{1,3}(?:,\d{3})+)\s*원/,
    /[₩￦]\s*(\d{1,3}(?:,\d{3})+|\d{4,6})/,
    /(\d{4,6})\s*원/,
  ]
  for (const re of pricePatterns) {
    const m = re.exec(text)
    if (m?.[1]) {
      const val = Number(m[1].replace(/,/g, ''))
      if (val >= 3000 && val <= 1_000_000) { out.price = val; break }
    }
  }

  // 2. Total weight (kg, g, lb) with optional pack multiplier ("1kg x 2개", "2.5kg", "5lb", "2,270g")
  const kgMatch = /(\d+(?:\.\d+)?)\s*kg(?:\s*[x×*]\s*(\d+))?/i.exec(text)
  const lbMatch = /(\d+(?:\.\d+)?)\s*(?:lb|lbs|파운드)(?:\s*[x×*]\s*(\d+))?/i.exec(text)
  const bigGMatch = /(\d{1,2},\d{3}|\d{3,4})\s*g(?:\s*[x×*]\s*(\d+))?/i.exec(text)
  if (kgMatch?.[1]) {
    const mult = Math.max(1, Number(kgMatch[2]) || 1)
    out.totalGrams = Math.round(Number(kgMatch[1]) * 1000 * mult)
  } else if (lbMatch?.[1]) {
    const mult = Math.max(1, Number(lbMatch[2]) || 1)
    out.totalGrams = Math.round(Number(lbMatch[1]) * LB_TO_G * mult)
  } else if (bigGMatch?.[1]) {
    const g = Number(bigGMatch[1].replace(/,/g, ''))
    const mult = Math.max(1, Number(bigGMatch[2]) || 1)
    if (g >= 200) out.totalGrams = Math.round(g * mult)
  }

  // 3. Serving size (g): "1회 제공량 30g", "1스쿱(32g)", "Serving size 30 g"
  const servMatch =
    /(?:1\s*회\s*(?:제공량|섭취량|분량)|1\s*스쿱|serving\s*size)[^\d]{0,12}(\d+(?:\.\d+)?)\s*g/i.exec(text) ||
    /\((\d{2}(?:\.\d+)?)\s*g\)/.exec(text)
  if (servMatch?.[1]) {
    const sg = Number(servMatch[1])
    if (sg >= 5 && sg <= 150) out.servingG = sg
  }

  // 4. Protein per serving (or per 100g converted to serving)
  const pro100 = /100\s*g\s*당[^\n]{0,30}단백질[^\d]{0,8}(\d+(?:\.\d+)?)\s*g/i.exec(text)
  const proMatch = /(?:단백질|protein)[^\d]{0,10}(\d+(?:\.\d+)?)\s*g/i.exec(text)
  if (pro100?.[1]) {
    const sg = out.servingG || 30
    out.proteinPerServingG = Math.round((Number(pro100[1]) * sg) / 100 * 10) / 10
  } else if (proMatch?.[1]) {
    const p = Number(proMatch[1])
    if (p > 0 && p <= 100) {
      // If a number > 50g appears without serving context, it's likely per 100g.
      if (p > 50 && (!out.servingG || out.servingG < 60)) {
        const sg = out.servingG || 30
        out.proteinPerServingG = Math.round((p * sg) / 100 * 10) / 10
      } else {
        out.proteinPerServingG = p
      }
    }
  }

  // 5. Optional kcal / carbs / fat per serving
  const kcalMatch = /(\d{2,3})\s*kcal/i.exec(text)
  if (kcalMatch?.[1]) out.kcalPerServing = Number(kcalMatch[1])
  const carbMatch = /(?:탄수화물|carbohydrate|carbs?)[^\d]{0,10}(\d+(?:\.\d+)?)\s*g/i.exec(text)
  if (carbMatch?.[1]) out.carbsPerServingG = Number(carbMatch[1])
  const fatMatch = /(?:지방|fat)[^\d]{0,10}(\d+(?:\.\d+)?)\s*g/i.exec(text)
  if (fatMatch?.[1]) out.fatPerServingG = Number(fatMatch[1])

  // 6. Product name: first non-trivial line that is not purely price/metadata
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  for (const line of lines) {
    if (line.length < 2) continue
    if (/^(?:결제|주문|배송|영양정보|1회|단백질|탄수화물|지방|나트륨|총\s*내용량|\d[\d,\s]*원)/i.test(line)) continue
    out.name = line.slice(0, 80)
    break
  }

  return out
}

/** Reads an image File into a compact base64 payload (resizes to <=1280px JPEG in browsers, raw bytes in Node). */
export async function fileToCompactBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file)
      const maxDim = 1280
      const scale = Math.min(1, maxDim / Math.max(bmp.width || 1, bmp.height || 1))
      const w = Math.max(1, Math.round(bmp.width * scale))
      const h = Math.max(1, Math.round(bmp.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(bmp, 0, 0, w, h)
        bmp.close?.()
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
        const comma = dataUrl.indexOf(',')
        if (comma >= 0) return { base64: dataUrl.slice(comma + 1), mimeType: 'image/jpeg' }
      }
      bmp.close?.()
    } catch { /* fall back to raw bytes below */ }
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return { base64: btoa(bin), mimeType: file.type || 'image/jpeg' }
}

export interface ParseImageResult {
  parsed: ParsedProteinData
  mode: 'ai' | 'unconfigured' | 'error'
  message?: string
}

/** Reads the user's free Gemini API key (stored in Keystore/Keychain on mobile, or localStorage on web). */
export async function getVisionApiKey(): Promise<string | null> {
  try {
    const sec = await secureGet(VISION_KEY_STORAGE)
    if (sec) return sec
  } catch { /* fall through */ }
  try {
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem(WEB_KEY_FALLBACK)
      if (v && v.trim()) return v.trim()
    }
  } catch { /* storage blocked */ }
  return null
}

/** Saves (or clears when empty) the user's Gemini API key locally on this device (never synced in S). */
export async function setVisionApiKey(rawKey: string): Promise<void> {
  const k = String(rawKey || '').trim()
  if (!k) {
    await secureRemove(VISION_KEY_STORAGE).catch(() => {})
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(WEB_KEY_FALLBACK) } catch { /* */ }
    return
  }
  await secureSet(VISION_KEY_STORAGE, k).catch(() => {})
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(WEB_KEY_FALLBACK, k) } catch { /* */ }
}

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']
const GEMINI_LIST_URL = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100'
const geminiUrl = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model.replace(/^models\//, '')}:generateContent`
const VISION_PROMPT = [
  'Extract protein supplement purchase/price/nutrition details from this screenshot (Korean or English).',
  'Return ONLY a single JSON object (no markdown) with optional keys:',
  '{"name":string,"brand":string,"flavor":string,"totalGrams":number,"servingG":number,"proteinPerServingG":number,"kcalPerServing":number,"carbsPerServingG":number,"fatPerServingG":number,"price":number}.',
  'Convert kg/lb to grams for totalGrams and multiply by pack count (e.g. "700g, 2개" -> 1400). price must be the current selling price as a plain integer in KRW. Omit unknown keys.',
].join(' ')

function sanitizeVisionParsed(obj: unknown): ParsedProteinData {
  if (!obj || typeof obj !== 'object') return {}
  const r = obj as Record<string, unknown>
  const out: ParsedProteinData = {}
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, 120)
  if (typeof r.brand === 'string' && r.brand.trim()) out.brand = r.brand.trim().slice(0, 80)
  if (typeof r.flavor === 'string' && r.flavor.trim()) out.flavor = r.flavor.trim().slice(0, 60)
  const posInt = (v: unknown, lo: number, hi: number) => {
    const n = Math.round(Number(v))
    return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
  }
  const posDec = (v: unknown, lo: number, hi: number) => {
    const n = Math.round(Number(v) * 10) / 10
    return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
  }
  out.totalGrams = posInt(r.totalGrams, 50, 50000)
  out.servingG = posDec(r.servingG, 5, 200)
  out.proteinPerServingG = posDec(r.proteinPerServingG, 1, 100)
  out.kcalPerServing = posInt(r.kcalPerServing, 10, 1500)
  out.carbsPerServingG = posDec(r.carbsPerServingG, 0, 150)
  out.fatPerServingG = posDec(r.fatPerServingG, 0, 100)
  out.price = posInt(r.price, 1000, 2000000)
  for (const k of Object.keys(out) as (keyof ParsedProteinData)[]) {
    if (out[k] === undefined) delete out[k]
  }
  return out
}

function withAbortTimeout(ms: number): { signal?: AbortSignal; clear: () => void } {
  if (typeof AbortController === 'undefined') return { clear: () => {} }
  const ac = new AbortController()
  const tm = setTimeout(() => ac.abort(), ms)
  return { signal: ac.signal, clear: () => clearTimeout(tm) }
}

async function discoverGeminiFlashModels(apiKey: string, fetchFn: typeof fetch): Promise<string[]> {
  const { signal, clear } = withAbortTimeout(10000)
  try {
    const r = await fetchFn(GEMINI_LIST_URL, {
      headers: { 'x-goog-api-key': apiKey, Accept: 'application/json' },
      ...(signal ? { signal } : {}),
    })
    clear()
    if (!r.ok) return []
    const body = (await r.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] }
    const candidates = (Array.isArray(body?.models) ? body.models : [])
      .filter(m => typeof m?.name === 'string'
        && Array.isArray(m.supportedGenerationMethods)
        && m.supportedGenerationMethods.includes('generateContent')
        && /gemini-[\d.]+-flash/i.test(m.name)
        && !/tts|image|audio|embedding|live/i.test(m.name))
      .map(m => m.name!.replace(/^models\//, ''))
      .sort()
      .reverse()
    return candidates.slice(0, 3)
  } catch {
    clear()
    return []
  }
}

/** Calls Google Gemini Flash directly with the user's free API key (with dynamic model discovery & fallback). */
export async function parseProteinWithGeminiDirect(
  base64: string,
  mimeType: string,
  apiKey: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<ParseImageResult> {
  const tried = new Set<string>()
  const queue = [...GEMINI_MODELS]
  let discovered = false
  let lastError = 'gemini-network-error'

  while (queue.length > 0) {
    const model = queue.shift()!
    if (tried.has(model)) continue
    tried.add(model)
    const { signal, clear } = withAbortTimeout(25000)
    try {
      const r = await fetchFn(geminiUrl(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: VISION_PROMPT }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
        ...(signal ? { signal } : {}),
      })
      clear()
      if (!r.ok) {
        let detail = ''
        try {
          const errBody = (await r.json()) as { error?: { message?: string; status?: string } }
          detail = errBody?.error?.message || errBody?.error?.status || ''
        } catch { /* non-JSON error */ }
        lastError = `HTTP ${r.status}${detail ? ': ' + detail.slice(0, 140) : ''}`
        if (r.status === 404 || r.status === 429) {
          if (queue.length === 0 && !discovered) {
            discovered = true
            const extras = await discoverGeminiFlashModels(apiKey, fetchFn)
            for (const m of extras) if (!tried.has(m)) queue.push(m)
          }
          continue
        }
        return { parsed: {}, mode: 'error', message: lastError }
      }
      const body = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      const text = body?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || ''
      let rawObj: unknown = {}
      try { rawObj = JSON.parse(text) } catch {
        const m = /\{[\s\S]*\}/.exec(text)
        if (m) try { rawObj = JSON.parse(m[0]) } catch { rawObj = {} }
      }
      return { parsed: sanitizeVisionParsed(rawObj), mode: 'ai' }
    } catch (e) {
      clear()
      lastError = e instanceof Error ? e.message : 'network-error'
    }
  }
  return { parsed: {}, mode: 'error', message: lastError }
}

/**
 * Parses a purchase receipt / price / nutrition-facts screenshot.
 * Order:
 *   1. Direct free Gemini API (BYOK) when a device key is saved (works in standalone APK & browser)
 *   2. Self-hosted server proxy (`POST /api/nutrition/parse-protein-image`)
 *   3. Clean `mode: 'unconfigured'` fallback for pasted-text / manual entry
 */
export async function parseProteinImage(
  file: File,
  opts: { apiBase?: string; geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<ParseImageResult> {
  const fetchFn = opts.fetchFn || globalThis.fetch
  const base = String(opts.apiBase || '').replace(/\/+$/, '')
  try {
    const { base64, mimeType } = await fileToCompactBase64(file)
    const directKey = (opts.geminiApiKey || (await getVisionApiKey()) || '').trim()
    if (directKey) {
      return await parseProteinWithGeminiDirect(base64, mimeType, directKey, fetchFn)
    }

    const r = await fetchFn(`${base}/api/nutrition/parse-protein-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ imageBase64: base64, mimeType }),
      signal: AbortSignal.timeout?.(20000),
    })
    if (!r.ok) return { parsed: {}, mode: 'unconfigured' }
    const body = (await r.json()) as { mode?: ParseImageResult['mode']; parsed?: ParsedProteinData; message?: string }
    return {
      parsed: body?.parsed || {},
      mode: body?.mode || 'unconfigured',
      message: body?.message,
    }
  } catch {
    return { parsed: {}, mode: 'unconfigured' }
  }
}
