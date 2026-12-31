// Protein supplement inventory (linked to S.nutritionDays consumption),
// cost-per-20g-protein ("단성비") calculator, and receipt/nutrition-label parser.
import { todayISO, uid } from '../format.ts'
import { secureGet, secureRemove, secureSet } from '../coach-secrets.js'
import type {
  FoodItem, ISODate, ProteinCompareItem, ProteinInventoryItem, ProteinType, State,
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
  /** Net weight of a single tub/bag (g). */
  packGrams: number
  /** Total tubs accumulated on this item. */
  packCount: number
  /** Estimated grams remaining in the currently open tub (0..packGrams). */
  currentPackRemainingG: number
  /** Percentage remaining in the currently open tub (0..100). */
  currentPackPct: number
  /** Scoops remaining in the currently open tub. */
  currentPackServingsLeft: number
  /** Number of full unopened reserve tubs remaining. */
  unopenedPacks: number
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
  const packCount = Math.max(1, Math.round(Number(item.packCount) || 1))
  const packGrams = Math.max(1, Math.round(Number(item.packGrams) || (totalGrams > 0 ? totalGrams / packCount : 1000)))
  const effectiveTotal = totalGrams > 0 ? totalGrams : packGrams * packCount
  const remainingGrams = Math.max(0, Math.round(effectiveTotal + adjustG - consumedGrams))
  const remainingPct = effectiveTotal > 0 ? Math.min(100, Math.max(0, Math.round((remainingGrams / effectiveTotal) * 100))) : 0
  const servingsLeft = Math.round((remainingGrams / servingG) * 10) / 10
  const consumedServings = Math.round((consumedGrams / servingG) * 10) / 10

  // Per-tub breakdown: current open tub remaining + full unopened reserve tubs.
  const unopenedPacks = remainingGrams > packGrams ? Math.floor((remainingGrams - 1) / packGrams) : 0
  const currentPackRemainingG = remainingGrams === 0 ? 0 : remainingGrams - unopenedPacks * packGrams
  const currentPackPct = packGrams > 0 ? Math.min(100, Math.max(0, Math.round((currentPackRemainingG / packGrams) * 100))) : 0
  const currentPackServingsLeft = Math.round((currentPackRemainingG / servingG) * 10) / 10

  // Compute days elapsed inside the 14-day window (at least 1 day) so recent purchases don't under-report daily usage.
  const windowStart = startIso > recentCutoff ? startIso : recentCutoff
  const windowDays = Math.max(1, Math.min(14, diffDays(windowStart, today) + 1))
  const avgDailyGrams = recentGrams > 0 ? Math.round((recentGrams / windowDays) * 10) / 10 : 0
  const estimatedDaysLeft = avgDailyGrams > 0 ? Math.ceil(remainingGrams / avgDailyGrams) : null
  const lowStock =
    remainingGrams === 0
    || (unopenedPacks === 0 && (currentPackPct <= 20 || currentPackServingsLeft <= 5))
    || (estimatedDaysLeft != null && estimatedDaysLeft <= 7)

  return {
    consumedGrams,
    consumedServings,
    remainingGrams,
    remainingPct,
    servingsLeft,
    packGrams,
    packCount,
    currentPackRemainingG,
    currentPackPct,
    currentPackServingsLeft,
    unopenedPacks,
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

/* ---------- Protein type classification & stock totals ---------- */

/** Classifies a supplement into whey (유청단백), soy (대두단백), or other/blend. */
export function detectProteinType(item: {
  name?: string
  brand?: string
  flavor?: string
  proteinType?: ProteinType
}): ProteinType {
  if (item.proteinType === 'whey' || item.proteinType === 'soy' || item.proteinType === 'other') {
    return item.proteinType
  }
  const text = `${item.name || ''} ${item.brand || ''} ${item.flavor || ''}`
  if (/소이|대두|식물성|완두|비건|\bsoy\b|\bisp\b|\bpea\b|\bplant\b|\bvegan\b/i.test(text)) return 'soy'
  if (/웨이|유청|\bwpc\b|\bwpi\b|\bwph\b|\bwhey\b|isolate|concentrate|프로틴|protein/i.test(text)) return 'whey'
  return 'other'
}

export interface ProteinStockSummary {
  totalRemainingGrams: number
  totalServingsLeft: number
  byType: Record<ProteinType, number>
  duplicateCount: number
}

/** Computes total remaining product weight (g) across active inventory, split by whey/soy/other. */
export function proteinStockSummary(
  S: Partial<State> | null | undefined,
  today: ISODate = todayISO(),
): ProteinStockSummary {
  const items = proteinInventoryOf(S)
  const byType: Record<ProteinType, number> = { whey: 0, soy: 0, other: 0 }
  let totalRemainingGrams = 0
  let totalServingsLeft = 0
  const seenKeys = new Set<string>()
  let duplicateCount = 0

  for (const item of items) {
    const est = estimateProteinStock(S, item, today)
    const pt = detectProteinType(item)
    totalRemainingGrams += est.remainingGrams
    totalServingsLeft += est.servingsLeft
    byType[pt] += est.remainingGrams
    const key = proteinIdentityKey(item)
    if (key) {
      if (seenKeys.has(key)) duplicateCount++
      else seenKeys.add(key)
    }
  }

  return {
    totalRemainingGrams: Math.round(totalRemainingGrams),
    totalServingsLeft: Math.round(totalServingsLeft * 10) / 10,
    byType: {
      whey: Math.round(byType.whey),
      soy: Math.round(byType.soy),
      other: Math.round(byType.other),
    },
    duplicateCount,
  }
}

/* ---------- Stamped-map CRUD ---------- */

/**
 * Normalizes a supplement identity key so minor OCR/naming variations merge into one stock card:
 * - Strips parenthetical brand aliases like "메이지 (Meiji)" -> "메이지"
 * - Strips weight/pack suffixes ("700g, 2개", "2.5kg")
 * - Strips flavor suffix words ("맛", "풍미", "향", "flavor")
 * - Avoids duplicating `brand` or `flavor` when `name` already contains them
 */
export function proteinIdentityKey(item: { name?: string; brand?: string; flavor?: string }): string {
  const cleanBrand = (v?: string) => String(v || '')
    .replace(/\([^)]*\)/g, '')
    .toLowerCase()
    .replace(/[\s,.\-_/()[\]·]+/g, '')
    .trim()
  const cleanCore = (v?: string) => String(v || '')
    .toLowerCase()
    .replace(/\d+(?:\.\d+)?\s*(?:kg|g|lb|lbs|파운드|개|통|팩|포)/gi, '')
    .replace(/(?:풍미|맛|향|flavor|flavour|taste)/gi, '')
    .replace(/[\s,.\-_/()[\]·]+/g, '')
    .trim()
  const b = cleanBrand(item.brand)
  const n = cleanCore(item.name)
  const f = cleanCore(item.flavor)
  const parts: string[] = []
  if (b && !n.includes(b)) parts.push(b)
  if (n) parts.push(n)
  if (f && !n.includes(f)) parts.push(f)
  return parts.filter(Boolean).join('|')
}

/**
 * Manually merges `sourceId` into `targetId`, folding pack count, total weight, manual adjustment,
 * and reassigning linked diary entries (`protein:<sourceId>` -> `protein:<targetId>`).
 */
export function mergeProteinItems(
  s: Partial<State>,
  sourceId: string,
  targetId: string,
  now: number = Date.now(),
): ProteinInventoryItem | null {
  if (!isMap(s.proteinInventory) || !sourceId || !targetId || sourceId === targetId) return null
  const src = s.proteinInventory[sourceId]
  const dst = s.proteinInventory[targetId]
  if (!src?.name || !dst?.name) return null

  const srcPacks = Math.max(1, Math.round(Number(src.packCount) || 1))
  const dstPacks = Math.max(1, Math.round(Number(dst.packCount) || 1))
  const dstPackG = Math.max(1, Math.round(Number(dst.packGrams) || (Number(dst.totalGrams) || 1000) / dstPacks))
  const srcTotalG = Math.max(1, Math.round(Number(src.totalGrams) || (Number(src.packGrams) || dstPackG) * srcPacks))
  const dstTotalG = Math.max(1, Math.round(Number(dst.totalGrams) || dstPackG * dstPacks))
  const manualAdjustG = (Number(dst.manualAdjustG) || 0) + (Number(src.manualAdjustG) || 0)

  const merged: ProteinInventoryItem = {
    ...dst,
    packGrams: dstPackG,
    packCount: dstPacks + srcPacks,
    totalGrams: dstTotalG + srcTotalG,
    ...(manualAdjustG !== 0 ? { manualAdjustG: Math.round(manualAdjustG) } : {}),
    _ts: now,
  }
  s.proteinInventory[targetId] = merged
  s.proteinInventory[sourceId] = { id: sourceId, _ts: now }

  // Re-link any logged diet entries from sourceId to targetId so consumed grams stay accurate.
  if (isMap(s.nutritionDays)) {
    const oldFoodId = PROTEIN_FOOD_PREFIX + sourceId
    const newFoodId = PROTEIN_FOOD_PREFIX + targetId
    for (const [iso, day] of Object.entries(s.nutritionDays)) {
      if (!day || !Array.isArray(day.entries)) continue
      let touched = false
      const nextEntries = day.entries.map(e => {
        if (e && e.foodId === oldFoodId) {
          touched = true
          return { ...e, foodId: newFoodId }
        }
        return e
      })
      if (touched) s.nutritionDays[iso] = { ...day, entries: nextEntries, _ts: now }
    }
  }
  return merged
}

/** Merges any existing duplicate inventory items sharing the same `proteinIdentityKey` into one card each. */
export function consolidateDuplicateProteins(s: Partial<State>, now: number = Date.now()): number {
  if (!isMap(s.proteinInventory)) return 0
  const items = proteinInventoryOf(s)
  const groups = new Map<string, ProteinInventoryItem[]>()
  for (const item of items) {
    const key = proteinIdentityKey(item)
    if (!key) continue
    const list = groups.get(key) || []
    list.push(item)
    groups.set(key, list)
  }
  let mergedCount = 0
  for (const group of groups.values()) {
    if (group.length < 2) continue
    // Keep the newest item as primary and fold older duplicates' packs/weight into it.
    const [primary, ...dups] = group
    if (!primary) continue
    let packCount = Math.max(1, Math.round(Number(primary.packCount) || 1))
    const packGrams = Math.max(
      1,
      Math.round(Number(primary.packGrams) || (Number(primary.totalGrams) || 1000) / packCount),
    )
    let totalGrams = Math.max(1, Math.round(Number(primary.totalGrams) || packGrams * packCount))
    let manualAdjustG = Number(primary.manualAdjustG) || 0
    for (const d of dups) {
      const dPacks = Math.max(1, Math.round(Number(d.packCount) || 1))
      const dPackG = Math.max(1, Math.round(Number(d.packGrams) || (Number(d.totalGrams) || packGrams) / dPacks))
      packCount += dPacks
      totalGrams += Math.max(1, Math.round(Number(d.totalGrams) || dPackG * dPacks))
      manualAdjustG += Number(d.manualAdjustG) || 0
      s.proteinInventory[d.id] = { id: d.id, _ts: now }
      mergedCount++
    }
    s.proteinInventory[primary.id] = {
      ...primary,
      packGrams,
      packCount,
      totalGrams,
      ...(manualAdjustG !== 0 ? { manualAdjustG: Math.round(manualAdjustG) } : {}),
      _ts: now,
    }
  }
  return mergedCount
}

/** Finds an existing active inventory item matching the same product (brand + name + flavor). */
export function findMatchingProteinItem(
  S: Partial<State> | null | undefined,
  candidate: { name?: string; brand?: string; flavor?: string },
): ProteinInventoryItem | null {
  const key = proteinIdentityKey(candidate)
  if (!key) return null
  for (const item of proteinInventoryOf(S)) {
    if (proteinIdentityKey(item) === key) return item
  }
  return null
}

export function saveProteinItem(
  s: Partial<State>,
  input: Omit<ProteinInventoryItem, 'id' | '_ts'> & { id?: string; mergeDuplicate?: boolean },
  now: number = Date.now(),
): ProteinInventoryItem | null {
  const name = String(input.name || '').trim().slice(0, 120)
  if (!name) return null
  if (!isMap(s.proteinInventory)) s.proteinInventory = {}

  const addPacks = Math.max(1, Math.round(Number(input.packCount) || 1))
  const singlePackG = Math.max(
    1,
    Math.round(Number(input.packGrams) || (Number(input.totalGrams) > 0 ? Number(input.totalGrams) / addPacks : 1000)),
  )
  const addTotalG = Math.max(1, Math.round(Number(input.totalGrams) || singlePackG * addPacks))

  // When adding a new purchase (no explicit `id`), auto-merge into an existing identical product.
  if (!input.id && input.mergeDuplicate !== false) {
    const existing = findMatchingProteinItem(s, { name, brand: input.brand, flavor: input.flavor })
    if (existing) {
      const prevPacks = Math.max(1, Math.round(Number(existing.packCount) || 1))
      const prevPackG = Math.max(1, Math.round(Number(existing.packGrams) || (Number(existing.totalGrams) || singlePackG) / prevPacks))
      const prevTotalG = Math.max(1, Math.round(Number(existing.totalGrams) || prevPackG * prevPacks))
      const merged: ProteinInventoryItem = {
        ...existing,
        packGrams: prevPackG,
        packCount: prevPacks + addPacks,
        totalGrams: prevTotalG + addTotalG,
        ...(Number(input.price) > 0 ? { price: Math.round(Number(input.price)) } : {}),
        ...(input.proteinType ? { proteinType: input.proteinType } : {}),
        ...(Number(input.proteinPerServingG) > 0 ? { proteinPerServingG: Math.round(Number(input.proteinPerServingG) * 10) / 10 } : {}),
        ...(Number(input.servingG) > 0 ? { servingG: Math.round(Number(input.servingG) * 10) / 10 } : {}),
        _ts: now,
      }
      s.proteinInventory[existing.id] = merged
      return merged
    }
  }

  const id = input.id || 'p_' + uid()
  const prev = input.id ? s.proteinInventory[input.id] : undefined
  const item: ProteinInventoryItem = {
    id,
    name,
    ...(input.brand ? { brand: String(input.brand).trim().slice(0, 80) } : {}),
    ...(input.flavor ? { flavor: String(input.flavor).trim().slice(0, 60) } : {}),
    proteinType: detectProteinType(input),
    packGrams: singlePackG,
    packCount: addPacks,
    totalGrams: addTotalG,
    servingG: Math.max(1, Math.round((Number(input.servingG) || 30) * 10) / 10),
    proteinPerServingG: Math.max(0, Math.round((Number(input.proteinPerServingG) || 22) * 10) / 10),
    ...(Number(input.kcalPerServing) > 0 ? { kcalPerServing: Math.round(Number(input.kcalPerServing)) } : {}),
    ...(Number(input.carbsPerServingG) >= 0 && input.carbsPerServingG != null ? { carbsPerServingG: Math.round(Number(input.carbsPerServingG) * 10) / 10 } : {}),
    ...(Number(input.fatPerServingG) >= 0 && input.fatPerServingG != null ? { fatPerServingG: Math.round(Number(input.fatPerServingG) * 10) / 10 } : {}),
    ...(Number(input.price) > 0 ? { price: Math.round(Number(input.price)) } : {}),
    currency: input.currency || prev?.currency || 'KRW',
    purchasedDate: ISO.test(String(input.purchasedDate || '')) ? input.purchasedDate : (prev?.purchasedDate || todayISO()),
    purchasedAt: Number(input.purchasedAt) > 0 ? Number(input.purchasedAt) : (prev?.purchasedAt || now),
    ...(Number.isFinite(Number(input.manualAdjustG ?? prev?.manualAdjustG)) && Number(input.manualAdjustG ?? prev?.manualAdjustG) !== 0
      ? { manualAdjustG: Math.round(Number(input.manualAdjustG ?? prev?.manualAdjustG)) }
      : {}),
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
    proteinType: detectProteinType(input),
    totalGrams: Math.max(1, Math.round(Number(input.totalGrams) || 1000)),
    servingG: Math.max(1, Math.round((Number(input.servingG) || 30) * 10) / 10),
    proteinPerServingG: Math.max(0, Math.round((Number(input.proteinPerServingG) || 22) * 10) / 10),
    ...(Number(input.kcalPerServing) > 0 ? { kcalPerServing: Math.round(Number(input.kcalPerServing)) } : {}),
    ...(Number(input.carbsPerServingG) >= 0 && input.carbsPerServingG != null ? { carbsPerServingG: Math.round(Number(input.carbsPerServingG) * 10) / 10 } : {}),
    ...(Number(input.fatPerServingG) >= 0 && input.fatPerServingG != null ? { fatPerServingG: Math.round(Number(input.fatPerServingG) * 10) / 10 } : {}),
    price: Math.max(0, Math.round(Number(input.price) || 0)),
    currency: input.currency || 'KRW',
    purchasedDate: ISO.test(String(input.purchasedDate || '')) ? input.purchasedDate : todayISO(),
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
    proteinType: compareItem.proteinType,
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
  proteinType?: ProteinType
  /** Single tub/pack weight in grams (e.g. 700 for "700g, 2개"). */
  packGrams?: number
  /** Number of tubs/packs (e.g. 2 for "700g, 2개"). */
  packCount?: number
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

  // 2. Pack weight & count ("700g, 2개", "1kg x 2개", "2.5kg", "5lb", "2,270g")
  const kgMatch = /(\d+(?:\.\d+)?)\s*kg(?:\s*[,x×*]\s*(\d+)\s*(?:개|통|팩)?)?/i.exec(text)
  const lbMatch = /(\d+(?:\.\d+)?)\s*(?:lb|lbs|파운드)(?:\s*[,x×*]\s*(\d+)\s*(?:개|통|팩)?)?/i.exec(text)
  const bigGMatch = /(\d{1,2},\d{3}|\d{3,4})\s*g(?:\s*[,x×*]\s*(\d+)\s*(?:개|통|팩)?)?/i.exec(text)
  if (kgMatch?.[1]) {
    const mult = Math.max(1, Number(kgMatch[2]) || 1)
    out.packGrams = Math.round(Number(kgMatch[1]) * 1000)
    out.packCount = mult
    out.totalGrams = out.packGrams * mult
  } else if (lbMatch?.[1]) {
    const mult = Math.max(1, Number(lbMatch[2]) || 1)
    out.packGrams = Math.round(Number(lbMatch[1]) * LB_TO_G)
    out.packCount = mult
    out.totalGrams = out.packGrams * mult
  } else if (bigGMatch?.[1]) {
    const g = Number(bigGMatch[1].replace(/,/g, ''))
    const mult = Math.max(1, Number(bigGMatch[2]) || 1)
    if (g >= 200) {
      out.packGrams = Math.round(g)
      out.packCount = mult
      out.totalGrams = out.packGrams * mult
    }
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
  'Extract protein supplement purchase, price, and nutrition details by combining ALL provided screenshots (Korean or English).',
  'Return ONLY a single JSON object (no markdown) with optional keys:',
  '{"name":string,"brand":string,"flavor":string,"proteinType":"whey"|"soy"|"other","packGrams":number,"packCount":number,"totalGrams":number,"servingG":number,"proteinPerServingG":number,"kcalPerServing":number,"carbsPerServingG":number,"fatPerServingG":number,"price":number}.',
  'Important: proteinType must be "soy" for soy/plant/ISP/대두/소이 protein, "whey" for whey/WPC/WPI/WPH/유청/웨이 protein, else "other". packGrams is the weight of ONE tub/bag in grams, packCount is how many tubs/bags (e.g. "700g, 2개" -> packGrams: 700, packCount: 2, totalGrams: 1400). Convert kg/lb to grams. price is the total selling price in KRW. Omit unknown keys.',
].join(' ')

function sanitizeVisionParsed(obj: unknown): ParsedProteinData {
  if (!obj || typeof obj !== 'object') return {}
  const r = obj as Record<string, unknown>
  const out: ParsedProteinData = {}
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, 120)
  if (typeof r.brand === 'string' && r.brand.trim()) out.brand = r.brand.trim().slice(0, 80)
  if (typeof r.flavor === 'string' && r.flavor.trim()) out.flavor = r.flavor.trim().slice(0, 60)
  if (r.proteinType === 'whey' || r.proteinType === 'soy' || r.proteinType === 'other') out.proteinType = r.proteinType
  else if (out.name) out.proteinType = detectProteinType(out)
  const looseNum = (v: unknown): number => {
    if (typeof v === 'number') return v
    if (typeof v === 'string') {
      const m = v.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
      return m ? Number(m[0]) : NaN
    }
    return NaN
  }
  const posInt = (v: unknown, lo: number, hi: number) => {
    const n = Math.round(looseNum(v))
    return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
  }
  const posDec = (v: unknown, lo: number, hi: number) => {
    const n = Math.round(looseNum(v) * 10) / 10
    return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
  }
  out.packGrams = posInt(r.packGrams, 50, 20000)
  out.packCount = posInt(r.packCount, 1, 50)
  out.totalGrams = posInt(r.totalGrams, 50, 50000)
  if (out.packGrams && !out.totalGrams) out.totalGrams = out.packGrams * (out.packCount || 1)
  if (out.totalGrams && !out.packGrams) {
    const pc = out.packCount || 1
    out.packGrams = Math.round(out.totalGrams / pc)
  }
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

/** Calls Google Gemini Flash directly with one or more screenshots (price + nutrition label together). */
export async function parseProteinWithGeminiDirect(
  images: { base64: string; mimeType: string }[],
  apiKey: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<ParseImageResult> {
  const tried = new Set<string>()
  const queue = [...GEMINI_MODELS]
  let discovered = false
  let lastError = 'gemini-network-error'
  const parts = [
    { text: VISION_PROMPT },
    ...images.map(img => ({ inline_data: { mime_type: img.mimeType, data: img.base64 } })),
  ]

  while (queue.length > 0) {
    const model = queue.shift()!
    if (tried.has(model)) continue
    tried.add(model)
    const { signal, clear } = withAbortTimeout(30000)
    try {
      const r = await fetchFn(geminiUrl(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts }],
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
 * Parses one or more purchase receipt / price / nutrition-facts screenshots together.
 * Order:
 *   1. Direct free Gemini API (BYOK) when a device key is saved (works in standalone APK & browser)
 *   2. Self-hosted server proxy (`POST /api/nutrition/parse-protein-image`)
 *   3. Clean `mode: 'unconfigured'` fallback for pasted-text / manual entry
 */
export async function parseProteinImages(
  files: readonly File[],
  opts: { apiBase?: string; geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<ParseImageResult> {
  const list = Array.isArray(files) ? files.filter(Boolean).slice(0, 6) : []
  if (!list.length) return { parsed: {}, mode: 'unconfigured' }
  const fetchFn = opts.fetchFn || globalThis.fetch
  const base = String(opts.apiBase || '').replace(/\/+$/, '')
  try {
    const encoded = await Promise.all(list.map(f => fileToCompactBase64(f)))
    const directKey = (opts.geminiApiKey || (await getVisionApiKey()) || '').trim()
    if (directKey) {
      return await parseProteinWithGeminiDirect(encoded, directKey, fetchFn)
    }

    const r = await fetchFn(`${base}/api/nutrition/parse-protein-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        imageBase64: encoded[0]!.base64,
        mimeType: encoded[0]!.mimeType,
        images: encoded,
      }),
      signal: AbortSignal.timeout?.(25000),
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

/** Convenience wrapper for a single screenshot. */
export function parseProteinImage(
  file: File,
  opts: { apiBase?: string; geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<ParseImageResult> {
  return parseProteinImages([file], opts)
}
