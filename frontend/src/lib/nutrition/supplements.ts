// Supplement inventory, NIH DSLD API lookup, Gemini multi-photo OCR,
// RDA/UL daily micronutrient tracking, active-ingredient cost comparison,
// and daily schedule check-off with optional local notifications.
import { todayISO, uid } from '../format.ts'
import { nativeFetch } from '../capacitor-fetch.js'
import { fileToCompactBase64, getVisionApiKey } from './protein.ts'
import type {
  ISODate, ScheduleSlot, State, SupplementCategory, SupplementCompareItem,
  SupplementDayLog, SupplementInventoryItem, SupplementNutrient,
} from '../../types/model.ts'

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const r1 = (n: number): number => Math.round(n * 10) / 10

export interface SupplementCategoryMeta {
  key: SupplementCategory
  label: string
  unitLabel: string
  /** Divisor to compute price per standard active unit (e.g. 1000mg EPA+DHA, 1000 IU Vit D). */
  unitDivisor: number
  /** Primary nutrient key in RDA_TABLE if applicable. */
  nutrientKey?: string
}

export const SUPPLEMENT_CATEGORIES: readonly SupplementCategoryMeta[] = [
  { key: 'omega3', label: 'Omega-3', unitLabel: '1,000mg EPA+DHA', unitDivisor: 1000, nutrientKey: 'epaDha' },
  { key: 'vitaminD', label: 'Vitamin D', unitLabel: '1,000 IU', unitDivisor: 1000, nutrientKey: 'vitaminD' },
  { key: 'magnesium', label: 'Magnesium', unitLabel: '100mg Mg', unitDivisor: 100, nutrientKey: 'magnesium' },
  { key: 'multivitamin', label: 'Multivitamin', unitLabel: '1 serving', unitDivisor: 1 },
  { key: 'zinc', label: 'Zinc', unitLabel: '10mg Zn', unitDivisor: 10, nutrientKey: 'zinc' },
  { key: 'vitaminC', label: 'Vitamin C', unitLabel: '1,000mg', unitDivisor: 1000, nutrientKey: 'vitaminC' },
  { key: 'vitaminB', label: 'Vitamin B', unitLabel: '1 serving', unitDivisor: 1 },
  { key: 'probiotic', label: 'Probiotic', unitLabel: '10B CFU', unitDivisor: 10 },
  { key: 'creatine', label: 'Creatine', unitLabel: '5g', unitDivisor: 5, nutrientKey: 'creatine' },
  { key: 'medicine', label: 'Medicine', unitLabel: '1 serving', unitDivisor: 1 },
  { key: 'other', label: 'Other', unitLabel: '1 serving', unitDivisor: 1 },
]

export const SCHEDULE_SLOTS: readonly { key: ScheduleSlot; label: string; defaultTime: string }[] = [
  { key: 'wake', label: 'On waking', defaultTime: '07:00' },
  { key: 'breakfast', label: 'After breakfast', defaultTime: '08:30' },
  { key: 'lunch', label: 'After lunch', defaultTime: '13:00' },
  { key: 'workout', label: 'Pre / Post workout', defaultTime: '17:30' },
  { key: 'dinner', label: 'After dinner', defaultTime: '19:30' },
  { key: 'bedtime', label: 'Before bed', defaultTime: '22:30' },
]

export interface RdaNutrientMeta {
  key: string
  label: string
  unit: string
  rda: number
  ul?: number
}

/** Adult daily recommended intake (RDA/AI) & tolerable upper intake level (UL) reference table (26 nutrients). */
export const RDA_TABLE: readonly RdaNutrientMeta[] = [
  { key: 'vitaminA', label: 'Vitamin A', unit: 'mcg', rda: 900, ul: 3000 },
  { key: 'vitaminC', label: 'Vitamin C', unit: 'mg', rda: 100, ul: 2000 },
  { key: 'vitaminD', label: 'Vitamin D', unit: 'IU', rda: 800, ul: 4000 },
  { key: 'vitaminE', label: 'Vitamin E', unit: 'mg', rda: 15, ul: 540 },
  { key: 'vitaminK', label: 'Vitamin K', unit: 'mcg', rda: 75 },
  { key: 'vitaminB1', label: 'Vitamin B1 (Thiamine)', unit: 'mg', rda: 1.2 },
  { key: 'vitaminB2', label: 'Vitamin B2 (Riboflavin)', unit: 'mg', rda: 1.3 },
  { key: 'niacin', label: 'Niacin (Vitamin B3)', unit: 'mg', rda: 16, ul: 35 },
  { key: 'vitaminB5', label: 'Pantothenic acid (B5)', unit: 'mg', rda: 5 },
  { key: 'vitaminB6', label: 'Vitamin B6', unit: 'mg', rda: 1.5, ul: 100 },
  { key: 'biotin', label: 'Biotin', unit: 'mcg', rda: 30 },
  { key: 'folate', label: 'Folate', unit: 'mcg', rda: 400, ul: 1000 },
  { key: 'vitaminB12', label: 'Vitamin B12', unit: 'mcg', rda: 2.4 },
  { key: 'epaDha', label: 'Omega-3 (EPA+DHA)', unit: 'mg', rda: 1000, ul: 3000 },
  { key: 'calcium', label: 'Calcium', unit: 'mg', rda: 800, ul: 2500 },
  { key: 'iron', label: 'Iron', unit: 'mg', rda: 10, ul: 45 },
  { key: 'iodine', label: 'Iodine', unit: 'mcg', rda: 150, ul: 1100 },
  { key: 'magnesium', label: 'Magnesium', unit: 'mg', rda: 370, ul: 700 },
  { key: 'zinc', label: 'Zinc', unit: 'mg', rda: 10, ul: 35 },
  { key: 'selenium', label: 'Selenium', unit: 'mcg', rda: 60, ul: 400 },
  { key: 'copper', label: 'Copper', unit: 'mg', rda: 0.9, ul: 10 },
  { key: 'manganese', label: 'Manganese', unit: 'mg', rda: 2.3, ul: 11 },
  { key: 'chromium', label: 'Chromium', unit: 'mcg', rda: 35 },
  { key: 'molybdenum', label: 'Molybdenum', unit: 'mcg', rda: 45, ul: 2000 },
  { key: 'coq10', label: 'CoQ10', unit: 'mg', rda: 100 },
  { key: 'creatine', label: 'Creatine', unit: 'g', rda: 5 },
]

export const RDA_MAP: Record<string, RdaNutrientMeta> = Object.fromEntries(RDA_TABLE.map(x => [x.key, x]))

export function categoryMetaOf(cat?: SupplementCategory): SupplementCategoryMeta {
  return SUPPLEMENT_CATEGORIES.find(c => c.key === cat) || SUPPLEMENT_CATEGORIES[SUPPLEMENT_CATEGORIES.length - 1]!
}

export function detectSupplementCategory(text: string): SupplementCategory {
  const s = String(text || '').toLowerCase()
  if (/omega|fish oil|epa|dha|krill|오메가|피쉬오일|알티지|rtg/.test(s)) return 'omega3'
  if (/vitamin\s*d|vit\s*d|d3|cholecalciferol|비타민\s*d|비타민디/.test(s)) return 'vitaminD'
  if (/magnesium|glycinate|citrate|threonate|마그네슘/.test(s)) return 'magnesium'
  if (/two[- ]per[- ]day|multi[- ]?vitamin|종합비타민|멀티비타민/.test(s)) return 'multivitamin'
  if (/zinc|picolinate|아연/.test(s)) return 'zinc'
  if (/vitamin\s*c|ascorbic|비타민\s*c|비타민씨/.test(s)) return 'vitaminC'
  if (/b[- ]?complex|b12|folate|메틸코발라민|비타민\s*b|비타민비/.test(s)) return 'vitaminB'
  if (/probiotic|lactobacillus|유산균|프로바이오틱/.test(s)) return 'probiotic'
  if (/creatine|크레아틴/.test(s)) return 'creatine'
  if (/피나윈|피나스테리드|프로페시아|핀페시아|아보다트|두타스테리드|두타윈|미녹시딜|타이레놀|스타틴|메트포르민|암로디핀|텔미사르탄|전문의약품|처방|finasteride|dutasteride|minoxidil|medicine|rx/.test(s)) return 'medicine'
  return 'other'
}

export function supplementIdentityKey(item: { name?: string; brand?: string }): string {
  const norm = (v?: string) => String(v || '').toLowerCase().replace(/[^a-z0-9가-힣]/g, '')
  const n = norm(item.name)
  const b = norm(item.brand)
  return b && !n.includes(b) ? `${b}|${n}` : n
}

/* ---------- Inventory & Comparison CRUD ---------- */

export function supplementInventoryOf(S: Partial<State> | null | undefined): SupplementInventoryItem[] {
  if (!isMap(S?.supplementInventory)) return []
  return Object.values(S.supplementInventory)
    .filter((x): x is SupplementInventoryItem => !!x && typeof x === 'object' && !!x.name && !x.archived)
    .sort((a, b) => (b._ts || 0) - (a._ts || 0))
}

export function supplementCompareOf(S: Partial<State> | null | undefined): SupplementCompareItem[] {
  if (!isMap(S?.supplementCompare)) return []
  return Object.values(S.supplementCompare)
    .filter((x): x is SupplementCompareItem => !!x && typeof x === 'object' && !!x.name)
    .sort((a, b) => {
      const ca = supplementUnitCost(a) ?? Infinity
      const cb = supplementUnitCost(b) ?? Infinity
      return ca - cb
    })
}

export function findMatchingSupplement(
  S: Partial<State> | null | undefined,
  candidate: { name?: string; brand?: string },
): SupplementInventoryItem | null {
  const key = supplementIdentityKey(candidate)
  if (!key) return null
  return supplementInventoryOf(S).find(it => supplementIdentityKey(it) === key) || null
}

export function saveSupplementItem(
  s: Partial<State>,
  input: Omit<SupplementInventoryItem, 'id' | '_ts'> & { id?: string; mergeDuplicate?: boolean },
  now: number = Date.now(),
): SupplementInventoryItem | null {
  const name = String(input.name || '').trim().slice(0, 120)
  if (!name) return null
  if (!isMap(s.supplementInventory)) s.supplementInventory = {}

  const countPerBottle = Math.max(1, Math.round(Number(input.countPerBottle) || Number(input.totalCount) || 60))
  const bottleCount = Math.max(1, Math.round(Number(input.bottleCount) || 1))
  const totalCount = Math.max(1, countPerBottle * bottleCount)
  const servingCount = Math.max(0.5, Number(input.servingCount) || 1)
  const labelServingCount = Math.max(0.5, Number(input.labelServingCount) || servingCount)
  const category = input.category || detectSupplementCategory(`${input.brand || ''} ${name}`)

  if (!input.id && input.mergeDuplicate !== false) {
    const existing = findMatchingSupplement(s, { name, brand: input.brand })
    if (existing) {
      const prevBottles = Math.max(1, Math.round(Number(existing.bottleCount) || 1))
      const prevPerBottle = Math.max(1, Math.round(Number(existing.countPerBottle) || Number(existing.totalCount) || countPerBottle))
      const nextBottles = prevBottles + bottleCount
      const merged: SupplementInventoryItem = {
        ...existing,
        bottleCount: nextBottles,
        countPerBottle: prevPerBottle,
        totalCount: prevPerBottle * nextBottles,
        ...(input.price ? { price: Math.round(Number(input.price)) } : {}),
        ...(input.nutrients?.length ? { nutrients: input.nutrients } : {}),
        ...(input.primaryActiveAmount ? { primaryActiveAmount: Number(input.primaryActiveAmount) } : {}),
        purchasedDate: input.purchasedDate || todayISO(),
        _ts: now,
      }
      s.supplementInventory[existing.id] = merged
      return merged
    }
  }

  const id = input.id || 'supp:' + uid()
  const prev = input.id ? s.supplementInventory[id] : undefined
  const item: SupplementInventoryItem = {
    ...(prev || {}),
    id,
    name,
    ...(input.brand ? { brand: String(input.brand).trim().slice(0, 80) } : {}),
    category,
    countPerBottle,
    bottleCount,
    totalCount,
    labelServingCount,
    servingCount,
    daysPerWeek: Math.max(1, Math.min(7, Math.round(Number(input.daysPerWeek) || 7))),
    scheduleSlot: input.scheduleSlot || 'breakfast',
    ...(input.timingNote ? { timingNote: String(input.timingNote).trim().slice(0, 80) } : {}),
    ...(input.reminderTime ? { reminderTime: String(input.reminderTime).trim().slice(0, 5) } : {}),
    ...(Array.isArray(input.nutrients) && input.nutrients.length ? { nutrients: input.nutrients } : {}),
    ...(Number(input.primaryActiveAmount) > 0 ? { primaryActiveAmount: Number(input.primaryActiveAmount) } : {}),
    ...(Number(input.price) > 0 ? { price: Math.round(Number(input.price)) } : {}),
    purchasedDate: input.purchasedDate || prev?.purchasedDate || todayISO(),
    archived: false,
    _ts: now,
  }
  s.supplementInventory[id] = item
  return item
}

export function deleteSupplementItem(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.supplementInventory) || !s.supplementInventory[id]) return
  s.supplementInventory[id] = { id, archived: true, _ts: now }
}

/** Calibrates remaining supplement count (open bottle remaining + unopened spare bottles). */
export function calibrateSupplementStock(
  s: Partial<State>,
  id: string,
  openBottleRemaining: number,
  unopenedBottles: number = 0,
  now: number = Date.now(),
): SupplementInventoryItem | null {
  if (!isMap(s.supplementInventory) || !s.supplementInventory[id]) return null
  const item = s.supplementInventory[id]!
  const bottleCount = Math.max(1, Math.round(Number(item.bottleCount) || 1))
  const countPerBottle = Math.max(1, Math.round(Number(item.countPerBottle) || (Number(item.totalCount) || 60) / bottleCount))
  const openRem = Math.max(0, r1(Number(openBottleRemaining) || 0))
  const spares = Math.max(0, Math.round(Number(unopenedBottles) || 0))
  const totalRem = r1(openRem + spares * countPerBottle)
  const next: SupplementInventoryItem = {
    ...item,
    calibratedRemainingCount: totalRem,
    calibratedAt: now,
    _ts: now,
  }
  s.supplementInventory[id] = next
  return next
}

export function saveSupplementCompare(
  s: Partial<State>,
  input: Omit<SupplementCompareItem, 'id' | '_ts'> & { id?: string },
  now: number = Date.now(),
): SupplementCompareItem | null {
  const name = String(input.name || '').trim().slice(0, 120)
  if (!name) return null
  if (!isMap(s.supplementCompare)) s.supplementCompare = {}
  const id = input.id || 'scmp:' + uid()
  const item: SupplementCompareItem = {
    id,
    name,
    ...(input.brand ? { brand: String(input.brand).trim().slice(0, 80) } : {}),
    category: input.category || detectSupplementCategory(`${input.brand || ''} ${name}`),
    totalCount: Math.max(1, Math.round(Number(input.totalCount) || 60)),
    labelServingCount: Math.max(0.5, Number(input.labelServingCount) || Number(input.servingCount) || 1),
    servingCount: Math.max(0.5, Number(input.servingCount) || Number(input.labelServingCount) || 1),
    ...(Number(input.primaryActiveAmount) > 0 ? { primaryActiveAmount: Number(input.primaryActiveAmount) } : {}),
    ...(Number(input.price) > 0 ? { price: Math.round(Number(input.price)) } : {}),
    purchasedDate: input.purchasedDate || todayISO(),
    _ts: now,
  }
  s.supplementCompare[id] = item
  return item
}

export function deleteSupplementCompare(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.supplementCompare) || !s.supplementCompare[id]) return
  s.supplementCompare[id] = { id, _ts: now }
}

/* ---------- Daily Check-off & Stock Estimation ---------- */

export function supplementDayOf(S: Partial<State> | null | undefined, iso: ISODate): SupplementDayLog {
  const raw = isMap(S?.supplementDays) ? S.supplementDays[iso] : undefined
  return {
    taken: raw && isMap(raw.taken) ? { ...raw.taken } as Record<string, number> : {},
    _ts: Number(raw?._ts) || 0,
  }
}

export function toggleSupplementTaken(
  s: Partial<State>,
  iso: ISODate,
  suppId: string,
  now: number = Date.now(),
): boolean {
  if (!isMap(s.supplementDays)) s.supplementDays = {}
  const cur = supplementDayOf(s, iso)
  const taken = { ...(cur.taken || {}) }
  const nextOn = !(Number(taken[suppId]) > 0)
  if (nextOn) taken[suppId] = 1
  else delete taken[suppId]
  s.supplementDays[iso] = { taken, _ts: now }
  return nextOn
}

export interface SupplementStockEstimate {
  totalCount: number
  countPerBottle: number
  bottleCount: number
  consumedCount: number
  remainingCount: number
  /** Remaining capsules/tablets in the currently open bottle (same per-tub model as protein stock). */
  openBottleRemaining: number
  /** Number of sealed/unopened spare bottles remaining. */
  unopenedBottles: number
  /** Remaining % of the currently open bottle. */
  openBottlePct: number
  remainingServings: number
  daysLeft: number | null
  pctRemaining: number
}

export function supplementStockEstimate(
  S: Partial<State> | null | undefined,
  item: SupplementInventoryItem,
): SupplementStockEstimate {
  const bottleCount = Math.max(1, Math.round(Number(item.bottleCount) || 1))
  const countPerBottle = Math.max(1, Math.round(Number(item.countPerBottle) || (Number(item.totalCount) || 60) / bottleCount))
  const totalCount = Math.max(1, Number(item.totalCount) || countPerBottle * bottleCount)
  const servingCount = Math.max(0.5, Number(item.servingCount) || 1)
  const purchasedDate = item.purchasedDate || '2000-01-01'

  const calIso = item.calibratedAt ? new Date(item.calibratedAt).toISOString().slice(0, 10) : null
  let loggedServings = 0
  if (isMap(S?.supplementDays)) {
    for (const [iso, day] of Object.entries(S.supplementDays)) {
      if (calIso ? iso <= calIso : iso < purchasedDate) continue
      if (!day || !isMap(day.taken)) continue
      const n = Number(day.taken[item.id]) || 0
      if (n > 0) loggedServings += n
    }
  }
  const consumedCount = r1(loggedServings * servingCount)
  const baseRemaining = item.calibratedRemainingCount != null
    ? Math.max(0, Number(item.calibratedRemainingCount) - consumedCount)
    : Math.max(0, totalCount - consumedCount)
  const remainingCount = Math.max(0, r1(baseRemaining))

  // Per-bottle breakdown: track the currently open bottle (e.g. 60/60) + unopened spare bottles (e.g. +3).
  let unopenedBottles = 0
  let openBottleRemaining = 0
  if (remainingCount > 0) {
    const fullBottles = Math.floor(remainingCount / countPerBottle)
    const rem = r1(remainingCount - fullBottles * countPerBottle)
    if (rem > 0) {
      unopenedBottles = fullBottles
      openBottleRemaining = rem
    } else {
      unopenedBottles = Math.max(0, fullBottles - 1)
      openBottleRemaining = countPerBottle
    }
  }
  const openBottlePct = Math.max(0, Math.min(100, Math.round((openBottleRemaining / countPerBottle) * 100)))
  const remainingServings = Math.max(0, r1(openBottleRemaining / servingCount))
  const perDay = (servingCount * Math.max(1, Number(item.daysPerWeek) || 7)) / 7
  const daysLeft = perDay > 0 ? Math.floor(remainingCount / perDay) : null
  const pctRemaining = Math.max(0, Math.min(100, Math.round((remainingCount / totalCount) * 100)))
  return {
    totalCount,
    countPerBottle,
    bottleCount,
    consumedCount,
    remainingCount,
    openBottleRemaining,
    unopenedBottles,
    openBottlePct,
    remainingServings,
    daysLeft,
    pctRemaining,
  }
}

/** Normalizes raw probiotic CFU values (e.g. 10,000,000,000 -> 10 Billion CFU). */
function normalizePrimaryActive(category: SupplementCategory | undefined, rawAmount: number, name?: string): number {
  let amt = rawAmount
  if (category === 'probiotic') {
    if (amt >= 1_000_000) amt = amt / 1_000_000_000
    if (!(amt > 0) && name) {
      const mBil = /(\d+(?:\.\d+)?)\s*(?:billion|b\b)\s*(?:cfu)?/i.exec(name)
      const mKr = /(\d+(?:\.\d+)?)\s*억/i.exec(name)
      if (mBil) amt = Number(mBil[1])
      else if (mKr) amt = Number(mKr[1]) / 10
    }
  }
  return amt > 0 ? Math.round(amt * 100) / 100 : 0
}

/**
 * Computes KRW per standard active ingredient unit (e.g. per 1,000mg EPA+DHA, per 10B CFU, per 1,000 IU Vit D).
 * Always uses `labelServingCount` (falls back to `servingCount`) because `primaryActiveAmount` is per label serving.
 */
export function supplementUnitCost(item: {
  category?: SupplementCategory
  totalCount?: number
  labelServingCount?: number
  servingCount?: number
  primaryActiveAmount?: number
  price?: number
  name?: string
}): number | null {
  const price = Number(item.price)
  const totalCount = Number(item.totalCount)
  const labelServing = Math.max(0.5, Number(item.labelServingCount) || Number(item.servingCount) || 1)
  if (!(price > 0) || !(totalCount > 0)) return null
  const labelServings = totalCount / labelServing
  if (!(labelServings > 0)) return null
  const meta = categoryMetaOf(item.category)
  if (meta.unitDivisor === 1) {
    return Math.round(price / labelServings)
  }
  const activePerServing = normalizePrimaryActive(item.category, Number(item.primaryActiveAmount) || 0, item.name)
  if (!(activePerServing > 0)) return Math.round(price / labelServings)
  const totalActiveUnits = (labelServings * activePerServing) / meta.unitDivisor
  if (!(totalActiveUnits > 0)) return null
  return Math.round(price / totalActiveUnits)
}

/** Computes KRW per user's personal single dose (`servingCount`). */
export function supplementDoseCost(item: {
  totalCount?: number
  servingCount?: number
  labelServingCount?: number
  price?: number
}): number | null {
  const price = Number(item.price)
  const totalCount = Number(item.totalCount)
  const myDose = Math.max(0.5, Number(item.servingCount) || Number(item.labelServingCount) || 1)
  if (!(price > 0) || !(totalCount > 0)) return null
  const doses = totalCount / myDose
  if (!(doses > 0)) return null
  return Math.round(price / doses)
}

export interface DailyNutrientProgress {
  key: string
  label: string
  unit: string
  amount: number
  rda: number
  ul?: number
  pctRda: number
  overUl: boolean
}

/** Aggregates today's checked-off supplements into RDA/UL progress bars (scaled by servingCount / labelServingCount). */
export function dailyMicronutrientSummary(
  S: Partial<State> | null | undefined,
  iso: ISODate,
): DailyNutrientProgress[] {
  const inv = supplementInventoryOf(S)
  const day = supplementDayOf(S, iso)
  const totals: Record<string, number> = {}

  for (const item of inv) {
    const servings = Number(day.taken?.[item.id]) || 0
    if (servings <= 0) continue
    const doseRatio = Math.max(0.1, (Number(item.servingCount) || 1) / Math.max(0.5, Number(item.labelServingCount) || Number(item.servingCount) || 1))
    const mult = servings * doseRatio
    if (Array.isArray(item.nutrients) && item.nutrients.length) {
      for (const n of item.nutrients) {
        if (!n?.key || !(Number(n.amount) > 0)) continue
        totals[n.key] = (totals[n.key] || 0) + Number(n.amount) * mult
      }
    } else if (item.primaryActiveAmount && item.primaryActiveAmount > 0) {
      const cat = categoryMetaOf(item.category)
      if (cat.nutrientKey) {
        totals[cat.nutrientKey] = (totals[cat.nutrientKey] || 0) + item.primaryActiveAmount * mult
      }
    }
  }

  const list: DailyNutrientProgress[] = []
  for (const [key, amt] of Object.entries(totals)) {
    const meta = RDA_MAP[key]
    if (!meta) continue
    const amount = r1(amt)
    const pctRda = Math.round((amount / meta.rda) * 100)
    const overUl = meta.ul != null && amount > meta.ul
    list.push({
      key,
      label: meta.label,
      unit: meta.unit,
      amount,
      rda: meta.rda,
      ...(meta.ul != null ? { ul: meta.ul } : {}),
      pctRda,
      overUl,
    })
  }
  return list.sort((a, b) => (b.overUl ? 1 : 0) - (a.overUl ? 1 : 0) || b.pctRda - a.pctRda)
}

/** Computes live RDA / UL preview for a single supplement's nutrients scaled by (doseCount / labelServingCount). */
export function scaleNutrientsForRda(
  nutrients: readonly SupplementNutrient[],
  labelServingCount: number,
  doseCount: number,
): DailyNutrientProgress[] {
  const ratio = Math.max(0.1, (Number(doseCount) || 1) / Math.max(0.5, Number(labelServingCount) || 1))
  const list: DailyNutrientProgress[] = []
  for (const n of nutrients) {
    const meta = RDA_MAP[n.key]
    if (!meta || !(Number(n.amount) > 0)) continue
    const amount = r1(Number(n.amount) * ratio)
    const pctRda = Math.round((amount / meta.rda) * 100)
    const overUl = meta.ul != null && amount > meta.ul
    list.push({
      key: n.key,
      label: meta.label,
      unit: meta.unit,
      amount,
      rda: meta.rda,
      ...(meta.ul != null ? { ul: meta.ul } : {}),
      pctRda,
      overUl,
    })
  }
  return list.sort((a, b) => (b.overUl ? 1 : 0) - (a.overUl ? 1 : 0) || b.pctRda - a.pctRda)
}

/* ---------- NIH DSLD Public Supplement Label API ---------- */

export interface DsldSearchHit {
  id: string
  name: string
  brand: string
  category: SupplementCategory
}

/** Searches the free US NIH Dietary Supplement Label Database (200k+ overseas products). */
export async function searchDsldSupplements(
  query: string,
  fetchFn: typeof fetch = nativeFetch as unknown as typeof fetch,
): Promise<DsldSearchHit[]> {
  const q = String(query || '').trim()
  if (!q) return []
  const url = `https://api.ods.od.nih.gov/dsld/v9/search-filter?q=${encodeURIComponent(q)}&size=12`
  const r = await fetchFn(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(9000) })
  if (!r.ok) throw new Error('dsld-http-' + r.status)
  const body = (await r.json()) as { hits?: { _id?: string; _source?: { fullName?: string; brandName?: string } }[] }
  const hits = Array.isArray(body?.hits) ? body.hits : []
  return hits
    .map(h => {
      const id = String(h._id || '')
      const name = String(h._source?.fullName || '').trim()
      const brand = String(h._source?.brandName || '').trim()
      if (!id || !name) return null
      return { id, name, brand, category: detectSupplementCategory(`${brand} ${name}`) }
    })
    .filter((x): x is DsldSearchHit => !!x)
}

function mapDsldIngredientKey(name: string): string | null {
  const s = name.toLowerCase()
  if (/vitamin\s*a\b|retinol|beta[- ]?carotene/.test(s)) return 'vitaminA'
  if (/vitamin\s*c\b|ascorbic/.test(s)) return 'vitaminC'
  if (/vitamin\s*d\b|cholecalciferol|ergocalciferol/.test(s)) return 'vitaminD'
  if (/vitamin\s*e\b|tocopherol/.test(s)) return 'vitaminE'
  if (/vitamin\s*k\b|menaquinone|phylloquinone/.test(s)) return 'vitaminK'
  if (/thiamin|vitamin\s*b[- ]?1\b/.test(s)) return 'vitaminB1'
  if (/riboflavin|vitamin\s*b[- ]?2\b/.test(s)) return 'vitaminB2'
  if (/niacin|vitamin\s*b[- ]?3\b/.test(s)) return 'niacin'
  if (/pantothenic|vitamin\s*b[- ]?5\b/.test(s)) return 'vitaminB5'
  if (/vitamin\s*b[- ]?6\b|pyridox/.test(s)) return 'vitaminB6'
  if (/biotin/.test(s)) return 'biotin'
  if (/folate|folic/.test(s)) return 'folate'
  if (/vitamin\s*b[- ]?12|cobalamin/.test(s)) return 'vitaminB12'
  if (/\bepa\b|\bdha\b|eicosapentaenoic|docosahexaenoic|omega[- ]?3/.test(s)) return 'epaDha'
  if (/calcium/.test(s)) return 'calcium'
  if (/\biron\b/.test(s)) return 'iron'
  if (/iodine/.test(s)) return 'iodine'
  if (/magnesium/.test(s)) return 'magnesium'
  if (/\bzinc\b/.test(s)) return 'zinc'
  if (/selenium/.test(s)) return 'selenium'
  if (/copper/.test(s)) return 'copper'
  if (/manganese/.test(s)) return 'manganese'
  if (/chromium/.test(s)) return 'chromium'
  if (/molybdenum/.test(s)) return 'molybdenum'
  if (/coenzyme\s*q10|coq10|ubiquinol|ubiquinone/.test(s)) return 'coq10'
  if (/creatine/.test(s)) return 'creatine'
  return null
}

export interface ParsedSupplementDraft {
  name?: string
  brand?: string
  category?: SupplementCategory
  countPerBottle?: number
  bottleCount?: number
  labelServingCount?: number
  servingCount?: number
  primaryActiveAmount?: number
  price?: number
  nutrients?: SupplementNutrient[]
}

/** Fetches structured Supplement Facts from NIH DSLD v9 label endpoint. */
export async function fetchDsldLabel(
  dsldId: string,
  fetchFn: typeof fetch = nativeFetch as unknown as typeof fetch,
): Promise<ParsedSupplementDraft | null> {
  const r = await fetchFn(`https://api.ods.od.nih.gov/dsld/v9/label/${encodeURIComponent(dsldId)}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout?.(9000),
  })
  if (!r.ok) return null
  const data = (await r.json()) as {
    fullName?: string
    brandName?: string
    netContents?: { quantity?: number }[]
    servingSizes?: { minQuantity?: number }[]
    ingredientRows?: { name?: string; quantity?: { quantity?: number; unit?: string }[] }[]
  }
  const name = String(data.fullName || '').trim()
  const brand = String(data.brandName || '').trim()
  const category = detectSupplementCategory(`${brand} ${name}`)
  const countPerBottle = Math.round(Number(data.netContents?.[0]?.quantity) || 60)
  const servingCount = Math.max(0.5, Number(data.servingSizes?.[0]?.minQuantity) || 1)

  const acc: Record<string, number> = {}
  for (const row of Array.isArray(data.ingredientRows) ? data.ingredientRows : []) {
    const key = mapDsldIngredientKey(String(row.name || ''))
    const q = row.quantity?.[0]
    let amt = Number(q?.quantity)
    const unit = String(q?.unit || '').toLowerCase()
    if (!key || !(amt > 0)) continue
    // Convert Vitamin D mcg -> IU (1 mcg = 40 IU)
    if (key === 'vitaminD' && (unit === 'mcg' || unit === 'ug' || unit === 'µg')) amt = Math.round(amt * 40)
    // Convert grams to mg for mg-based nutrients
    if (RDA_MAP[key]?.unit === 'mg' && unit === 'g') amt = amt * 1000
    acc[key] = (acc[key] || 0) + amt
  }
  const nutrients: SupplementNutrient[] = Object.entries(acc).map(([key, amount]) => ({
    key,
    amount: r1(amount),
    unit: RDA_MAP[key]?.unit,
  }))
  const catMeta = categoryMetaOf(category)
  const primaryActiveAmount = catMeta.nutrientKey ? acc[catMeta.nutrientKey] : undefined
  return { name, brand, category, countPerBottle, bottleCount: 1, labelServingCount: servingCount, servingCount, primaryActiveAmount, nutrients }
}

/* ---------- Gemini BYOK Multi-Screenshot OCR ---------- */

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']
const SUPP_PROMPT = [
  'Analyze ALL attached dietary supplement screenshots together (e.g. iHerb/Coupang order screenshot + Supplement Facts bottle/label photo, which may be rotated or small).',
  'Carefully read EVERY vitamin and mineral row in the Supplement Facts table.',
  'Return ONLY a single JSON object (no markdown) with optional keys:',
  '{"name":string,"brand":string,"category":"omega3"|"vitaminD"|"magnesium"|"multivitamin"|"zinc"|"vitaminC"|"vitaminB"|"probiotic"|"creatine"|"medicine"|"other",',
  '"countPerBottle":number,"bottleCount":number,"labelServingCount":number,"price":number,"primaryActiveAmount":number,',
  '"nutrients":[{"key":"vitaminA"|"vitaminC"|"vitaminD"|"vitaminE"|"vitaminK"|"vitaminB1"|"vitaminB2"|"niacin"|"vitaminB5"|"vitaminB6"|"biotin"|"folate"|"vitaminB12"|"epaDha"|"calcium"|"iron"|"iodine"|"magnesium"|"zinc"|"selenium"|"copper"|"manganese"|"chromium"|"molybdenum"|"coq10"|"creatine","amount":number}]}.',
  'IMPORTANT RULES:',
  '1) "labelServingCount" = exact Serving Size number on the Supplement Facts / Nutrition label (e.g. "Serving Size: 2 Capsules", "2 VegCaps", "2 Softgels", "1일 섭취량: 2정" -> 2). Read the Serving Size line carefully! All nutrient amounts and primaryActiveAmount MUST be the values per that 1 label serving.',
  '2) "price" = total KRW paid for THIS product (e.g. "상품 합계: 45,674" for qty 4, NOT a different cart total). "bottleCount" = quantity ordered (e.g. 수량: 2 -> 2). "countPerBottle" = capsules/tablets in 1 bottle (e.g. 120캡슐 -> 120).',
  '3) "primaryActiveAmount" MUST match the category unit per 1 label serving: omega3 = EPA+DHA sum in mg (e.g. 1000); vitaminD = IU (e.g. 2000, 1 mcg = 40 IU); magnesium = elemental Mg in mg; zinc = mg; vitaminC = mg; creatine = g; probiotic = Billion CFU as a number (e.g. "10 Billion CFU" or "100억 CFU" -> 10, "5 Billion CFU" or "50억 CFU" -> 5, "50 Billion CFU" -> 50; NEVER return 1 or 10000000000); multivitamin/vitaminB/other = 1.',
  '4) Units for nutrients[]: vitaminD in IU (1 mcg = 40 IU); vitaminA/vitaminK/biotin/folate/vitaminB12/iodine/selenium/chromium/molybdenum in mcg; vitaminC/vitaminE/vitaminB1/vitaminB2/niacin/vitaminB5/vitaminB6/epaDha/calcium/iron/magnesium/zinc/copper/manganese/coq10 in mg; creatine in g.',
  '5) Include EVERY matching nutrient row visible on the label. Omit unknown keys.',
].join(' ')

async function fileToHighResBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  try {
    if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
      const bmp = await createImageBitmap(file)
      const maxDim = 1800
      const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bmp.width * scale))
      canvas.height = Math.max(1, Math.round(bmp.height * scale))
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
        bmp.close?.()
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
        const base64 = dataUrl.split(',')[1] || ''
        if (base64) return { base64, mimeType: 'image/jpeg' }
      }
      bmp.close?.()
    }
  } catch { /* fallback below */ }
  return fileToCompactBase64(file)
}

export async function parseSupplementImages(
  files: File[],
  opts: { geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<{ mode: 'ai' | 'unconfigured' | 'error'; parsed?: ParsedSupplementDraft; message?: string }> {
  const fetchFn = opts.fetchFn || globalThis.fetch
  const apiKey = (opts.geminiApiKey || (await getVisionApiKey()) || '').trim()
  if (!apiKey) return { mode: 'unconfigured' }
  if (!files.length) return { mode: 'error', message: 'no-files' }

  const parts: Record<string, unknown>[] = [{ text: SUPP_PROMPT }]
  for (const f of files.slice(0, 6)) {
    const { base64, mimeType } = await fileToHighResBase64(f)
    parts.push({ inline_data: { mime_type: mimeType, data: base64 } })
  }

  let lastError = 'network-error'
  for (const model of GEMINI_MODELS) {
    try {
      const r = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 },
          }),
        },
      )
      if (!r.ok) {
        lastError = `HTTP ${r.status}`
        if (r.status === 404 || r.status === 429) continue
        return { mode: 'error', message: lastError }
      }
      const body = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      const text = body?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || ''
      let raw: Record<string, unknown> = {}
      try { raw = JSON.parse(text) } catch {
        const m = /\{[\s\S]*\}/.exec(text)
        if (m) try { raw = JSON.parse(m[0]) } catch { raw = {} }
      }
      const looseNum = (v: unknown): number => {
        if (typeof v === 'number') return Number.isFinite(v) ? v : 0
        if (v == null) return 0
        const cleaned = String(v).replace(/,/g, '').replace(/[^0-9.]/g, '')
        const n = Number(cleaned)
        return Number.isFinite(n) ? n : 0
      }
      const nutrients: SupplementNutrient[] = []
      if (Array.isArray(raw.nutrients)) {
        for (const x of raw.nutrients) {
          const k = String((x as { key?: string })?.key || '')
          const amt = looseNum((x as { amount?: unknown })?.amount)
          if (RDA_MAP[k] && amt > 0) nutrients.push({ key: k, amount: r1(amt), unit: RDA_MAP[k]!.unit })
        }
      }
      const lblServing = looseNum(raw.labelServingCount) || looseNum(raw.servingCount) || 0
      const cntPerBottle = looseNum(raw.countPerBottle)
      const bCount = looseNum(raw.bottleCount)
      const parsedPrice = looseNum(raw.price)
      const nameStr = raw.name ? String(raw.name).trim() : ''
      const cat = (raw.category as SupplementCategory | undefined) || (nameStr ? detectSupplementCategory(`${raw.brand || ''} ${nameStr}`) : undefined)
      const catMeta = categoryMetaOf(cat)
      let primaryAmt = normalizePrimaryActive(cat, looseNum(raw.primaryActiveAmount), nameStr)
      if (!(primaryAmt > 0) && catMeta.nutrientKey) {
        const hit = nutrients.find(n => n.key === catMeta.nutrientKey)
        if (hit && hit.amount > 0) primaryAmt = hit.amount
      }
      if (cat === 'probiotic' && primaryAmt === 1 && nameStr) {
        const inferred = normalizePrimaryActive('probiotic', 0, nameStr)
        if (inferred > 0) primaryAmt = inferred
      }
      const parsed: ParsedSupplementDraft = {
        ...(nameStr ? { name: nameStr } : {}),
        ...(raw.brand ? { brand: String(raw.brand).trim() } : {}),
        ...(cat ? { category: cat } : {}),
        ...(cntPerBottle > 0 ? { countPerBottle: Math.round(cntPerBottle) } : {}),
        ...(bCount > 0 ? { bottleCount: Math.round(bCount) } : {}),
        ...(lblServing > 0 ? { labelServingCount: lblServing, servingCount: lblServing } : {}),
        ...(parsedPrice > 0 ? { price: Math.round(parsedPrice) } : {}),
        ...(primaryAmt > 0 ? { primaryActiveAmount: primaryAmt } : {}),
        ...(nutrients.length ? { nutrients } : {}),
      }
      return { mode: 'ai', parsed }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'network-error'
    }
  }
  return { mode: 'error', message: lastError }
}

/* ---------- Optional Native Local Notifications ---------- */

const SUPP_NOTIF_BASE_ID = 74000

/** Schedules repeating daily reminders on native Android/iOS for supplements that have `reminderTime` set. */
export async function syncSupplementNotifications(S: Partial<State> | null | undefined): Promise<void> {
  const cap = typeof window !== 'undefined' ? (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor : null
  if (!cap?.isNativePlatform?.()) return
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions()
      if (req.display !== 'granted') return
    }
    // Cancel previously scheduled supplement reminders (IDs 74000..74099)
    const pending = await LocalNotifications.getPending()
    const ours = (pending.notifications || []).filter(n => n.id >= SUPP_NOTIF_BASE_ID && n.id < SUPP_NOTIF_BASE_ID + 100)
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map(n => ({ id: n.id })) })

    const byTime = new Map<string, string[]>()
    for (const item of supplementInventoryOf(S)) {
      if (!item.reminderTime || !/^\d{2}:\d{2}$/.test(item.reminderTime)) continue
      const arr = byTime.get(item.reminderTime) || []
      arr.push(item.name || '')
      byTime.set(item.reminderTime, arr)
    }
    const notifications = [...byTime.entries()].slice(0, 20).map(([hhmm, names], idx) => {
      const [h, m] = hhmm.split(':').map(Number)
      return {
        id: SUPP_NOTIF_BASE_ID + idx,
        title: 'Botsboong Helper',
        body: names.join(', '),
        schedule: { on: { hour: h || 8, minute: m || 30 }, allowWhileIdle: true },
      }
    })
    if (notifications.length) await LocalNotifications.schedule({ notifications })
  } catch { /* ignore on unsupported platforms */ }
}
