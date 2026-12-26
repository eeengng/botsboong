// Pure macro & micronutrient arithmetic for the built-in nutrition module.
import type { ISODate, Macros, MealEntry, MealSlot, NutritionDay } from '../../types/model.ts'

export const ZERO_MACROS: Readonly<Macros> = Object.freeze({
  kcal: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
})

/** Rounds to 1 decimal place, returning 0 for non-finite or negative noise. */
export function round1(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.round(n * 10) / 10
}

/** Rounds kcal to nearest whole number. */
export function roundKcal(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.round(n)
}

/** Sanitizes a raw macro object into non-negative numbers. */
export function cleanMacros(raw: Partial<Macros> | null | undefined): Macros {
  if (!raw || typeof raw !== 'object') return { ...ZERO_MACROS }
  const out: Macros = {
    kcal: roundKcal(raw.kcal),
    protein: round1(raw.protein),
    carbs: round1(raw.carbs),
    fat: round1(raw.fat),
  }
  if (raw.fiber != null && Number.isFinite(Number(raw.fiber)) && Number(raw.fiber) >= 0) out.fiber = round1(raw.fiber)
  if (raw.sugar != null && Number.isFinite(Number(raw.sugar)) && Number(raw.sugar) >= 0) out.sugar = round1(raw.sugar)
  if (raw.sodium != null && Number.isFinite(Number(raw.sodium)) && Number(raw.sodium) >= 0) out.sodium = Math.round(Number(raw.sodium))
  return out
}

/** Scales per-100g nutrition values to `grams`. */
export function scaleMacros(per100g: Partial<Macros> | null | undefined, grams: number): Macros {
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0
  if (g === 0 || !per100g) return { ...ZERO_MACROS }
  const factor = g / 100
  const out: Macros = {
    kcal: roundKcal((Number(per100g.kcal) || 0) * factor),
    protein: round1((Number(per100g.protein) || 0) * factor),
    carbs: round1((Number(per100g.carbs) || 0) * factor),
    fat: round1((Number(per100g.fat) || 0) * factor),
  }
  if (per100g.fiber != null) out.fiber = round1((Number(per100g.fiber) || 0) * factor)
  if (per100g.sugar != null) out.sugar = round1((Number(per100g.sugar) || 0) * factor)
  if (per100g.sodium != null) out.sodium = Math.round((Number(per100g.sodium) || 0) * factor)
  return out
}

/** Sums a list of MealEntry items into a single Macros total. */
export function sumEntries(entries: readonly MealEntry[] | null | undefined): Macros {
  let kcal = 0, protein = 0, carbs = 0, fat = 0
  let fiber = 0, sugar = 0, sodium = 0
  let hasFiber = false, hasSugar = false, hasSodium = false
  if (Array.isArray(entries)) {
    for (const e of entries) {
      if (!e?.macros) continue
      kcal += Number(e.macros.kcal) || 0
      protein += Number(e.macros.protein) || 0
      carbs += Number(e.macros.carbs) || 0
      fat += Number(e.macros.fat) || 0
      if (e.macros.fiber != null) { fiber += Number(e.macros.fiber) || 0; hasFiber = true }
      if (e.macros.sugar != null) { sugar += Number(e.macros.sugar) || 0; hasSugar = true }
      if (e.macros.sodium != null) { sodium += Number(e.macros.sodium) || 0; hasSodium = true }
    }
  }
  const out: Macros = {
    kcal: roundKcal(kcal),
    protein: round1(protein),
    carbs: round1(carbs),
    fat: round1(fat),
  }
  if (hasFiber) out.fiber = round1(fiber)
  if (hasSugar) out.sugar = round1(sugar)
  if (hasSodium) out.sodium = Math.round(sodium)
  return out
}

export interface DayTotals extends Macros {
  count: number
  waterMl: number
}

/** Totals across all meal slots for one calendar day. */
export function dayTotals(day: NutritionDay | null | undefined): DayTotals {
  const entries = Array.isArray(day?.entries) ? day.entries : []
  const totals = sumEntries(entries)
  const water = Number(day?.waterMl)
  return {
    ...totals,
    count: entries.length,
    waterMl: Number.isFinite(water) && water > 0 ? Math.round(water) : 0,
  }
}

/** Totals for one meal slot ('breakfast' | 'lunch' | 'dinner' | 'snack') in a day. */
export function slotTotals(day: NutritionDay | null | undefined, slot: MealSlot): Macros {
  const entries = Array.isArray(day?.entries) ? day.entries.filter(e => e.slot === slot) : []
  return sumEntries(entries)
}

/** Summary shape compatible with sister-nutrition.js and trainer nutrition sources. */
export interface SummaryDay {
  date: ISODate
  kcal: number
  protein: number
  carbs: number
  fat: number
  target?: { kcal: number; protein: number }
}

export function toSummaryDay(
  iso: ISODate,
  day: NutritionDay | null | undefined,
  target?: { kcal: number; protein: number } | null,
): SummaryDay {
  const totals = dayTotals(day)
  return {
    date: iso,
    kcal: totals.kcal,
    protein: totals.protein,
    carbs: totals.carbs,
    fat: totals.fat,
    ...(target ? { target: { kcal: roundKcal(target.kcal), protein: round1(target.protein) } } : {}),
  }
}
