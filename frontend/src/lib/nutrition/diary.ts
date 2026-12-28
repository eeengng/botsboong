// Pure state helpers for S.nutritionDays, S.customFoods, and S.nutritionRecipes.
// All mutations stamp `_ts` so lib/sync-merge.ts (STAMPED_MAPS) merges multi-device edits cleanly.
import { uid } from '../format.ts'
import type { FoodItem, ISODate, MealEntry, MealSlot, MealSlotConfig, NutritionDay, NutritionRecipe, State } from '../../types/model.ts'
import { cleanMacros, scaleMacros } from './macros.ts'

export const MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack']

export const MEAL_SLOT_LABEL: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
}

export const DEFAULT_AMOUNT_PRESETS: readonly number[] = [50, 100, 150, 200]

/** Returns the ordered meal slots for this profile (default 4 + any user-added snacks). */
export function mealSlotsOf(S: Partial<State> | null | undefined): MealSlotConfig[] {
  const raw = S?.nutritionProfile?.mealSlots
  if (!Array.isArray(raw) || !raw.length) {
    return MEAL_SLOTS.map(id => ({ id, custom: false }))
  }
  const seen = new Set<string>()
  const out: MealSlotConfig[] = []
  for (const item of raw) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || seen.has(item.id)) continue
    seen.add(item.id)
    out.push({
      id: item.id,
      ...(item.label ? { label: String(item.label).trim().slice(0, 40) } : {}),
      custom: item.custom ?? !MEAL_SLOTS.includes(item.id),
    })
  }
  // Ensure the 4 built-in slots always exist even if old config missed one.
  for (const id of MEAL_SLOTS) {
    if (!seen.has(id)) out.push({ id, custom: false })
  }
  return out
}

/** Adds an extra snack slot (e.g. "Snack 2" or custom label) and persists into S.nutritionProfile.mealSlots. */
export function addMealSlot(s: Partial<State>, label?: string, now: number = Date.now()): MealSlotConfig {
  const cur = mealSlotsOf(s)
  const customCount = cur.filter(x => x.custom).length
  const cleanLabel = String(label || '').trim().slice(0, 40)
  const slot: MealSlotConfig = {
    id: 'snack_' + uid().slice(0, 6),
    label: cleanLabel || `Snack ${customCount + 2}`,
    custom: true,
  }
  s.nutritionProfile = { ...(s.nutritionProfile || {}), mealSlots: [...cur, slot], _ts: now }
  return slot
}

/** Moves a meal slot up (-1) or down (+1) in the display order. */
export function moveMealSlot(s: Partial<State>, slotId: string, delta: -1 | 1, now: number = Date.now()): boolean {
  const cur = [...mealSlotsOf(s)]
  const idx = cur.findIndex(x => x.id === slotId)
  const nextIdx = idx + delta
  if (idx < 0 || nextIdx < 0 || nextIdx >= cur.length) return false
  const tmp = cur[idx]!
  cur[idx] = cur[nextIdx]!
  cur[nextIdx] = tmp
  s.nutritionProfile = { ...(s.nutritionProfile || {}), mealSlots: cur, _ts: now }
  return true
}

/** Removes a custom meal slot (built-in 4 cannot be removed). Reassigns any existing entries to 'snack'. */
export function removeMealSlot(s: Partial<State>, slotId: string, now: number = Date.now()): boolean {
  if (MEAL_SLOTS.includes(slotId)) return false
  const cur = mealSlotsOf(s)
  const next = cur.filter(x => x.id !== slotId)
  if (next.length === cur.length) return false
  s.nutritionProfile = { ...(s.nutritionProfile || {}), mealSlots: next, _ts: now }
  if (isMap(s.nutritionDays)) {
    for (const [iso, day] of Object.entries(s.nutritionDays)) {
      if (!day || !Array.isArray(day.entries)) continue
      if (day.entries.some(e => e.slot === slotId)) {
        s.nutritionDays[iso] = {
          ...day,
          entries: day.entries.map(e => (e.slot === slotId ? { ...e, slot: 'snack' } : e)),
          _ts: now,
        }
      }
    }
  }
  return true
}

/** Returns user's quick gram preset chips (sorted ascending). */
export function amountPresetsOf(S: Partial<State> | null | undefined): number[] {
  const raw = S?.nutritionProfile?.amountPresets
  if (!Array.isArray(raw)) return [...DEFAULT_AMOUNT_PRESETS]
  const clean = [...new Set(raw.map(n => Math.round(Number(n) * 10) / 10).filter(n => Number.isFinite(n) && n >= 1 && n <= 5000))]
  return clean.sort((a, b) => a - b)
}

/** Persists custom quick gram preset chips into S.nutritionProfile.amountPresets. */
export function setAmountPresets(s: Partial<State>, presets: number[], now: number = Date.now()): number[] {
  const clean = [...new Set(presets.map(n => Math.round(Number(n) * 10) / 10).filter(n => Number.isFinite(n) && n >= 1 && n <= 5000))]
    .sort((a, b) => a - b)
  s.nutritionProfile = { ...(s.nutritionProfile || {}), amountPresets: clean, _ts: now }
  return clean
}

export const WATER_STEP_ML = 250

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/

export interface NormalizedNutritionDay extends NutritionDay {
  entries: MealEntry[]
  waterMl: number
}

/** Normalized day record for `iso` (never mutates `S`). */
export function dayOf(S: Partial<State> | null | undefined, iso: ISODate): NormalizedNutritionDay {
  const raw = isMap(S?.nutritionDays) ? S.nutritionDays[iso] : undefined
  const entries = Array.isArray(raw?.entries) ? raw.entries.filter(e => e && typeof e.id === 'string') : []
  const waterMl = Number.isFinite(Number(raw?.waterMl)) && Number(raw?.waterMl) > 0 ? Math.round(Number(raw?.waterMl)) : 0
  return {
    entries,
    waterMl,
    targetOverride: raw?.targetOverride ?? null,
    _ts: Number(raw?._ts) || 0,
  }
}

function ensureDays(s: Partial<State>): Record<ISODate, NutritionDay> {
  if (!isMap(s.nutritionDays)) s.nutritionDays = {}
  return s.nutritionDays
}

/** Logs a food item on `iso` under `slot`. Mutates draft `s`. Returns the created MealEntry. */
export function addMealEntry(
  s: Partial<State>,
  iso: ISODate,
  slot: MealSlot,
  food: FoodItem,
  grams: number,
  now: number = Date.now(),
): MealEntry | null {
  if (!ISO.test(iso) || !food?.name) return null
  const g = Math.max(1, Math.round(Number(grams) * 10) / 10)
  const entry: MealEntry = {
    id: uid(),
    slot: typeof slot === 'string' && slot.trim() ? slot.trim() : 'snack',
    foodId: food.id || 'custom:' + uid(),
    name: String(food.name).trim().slice(0, 120),
    ...(food.brand ? { brand: String(food.brand).trim().slice(0, 80) } : {}),
    grams: g,
    macros: scaleMacros(food.per100g, g),
    at: now,
  }
  const days = ensureDays(s)
  const cur = dayOf(s, iso)
  days[iso] = {
    ...cur,
    entries: [...cur.entries, entry],
    _ts: now,
  }
  return entry
}

/** Updates an existing logged entry's grams (rescaling macros proportionally). Mutates draft `s`. */
export function updateMealGrams(
  s: Partial<State>,
  iso: ISODate,
  entryId: string,
  newGrams: number,
  now: number = Date.now(),
): boolean {
  const g = Math.max(1, Math.round(Number(newGrams) * 10) / 10)
  const days = ensureDays(s)
  const cur = dayOf(s, iso)
  let changed = false
  const nextEntries = cur.entries.map(e => {
    if (e.id !== entryId) return e
    changed = true
    const ratio = e.grams > 0 ? g / e.grams : 1
    const scaled = cleanMacros({
      kcal: e.macros.kcal * ratio,
      protein: e.macros.protein * ratio,
      carbs: e.macros.carbs * ratio,
      fat: e.macros.fat * ratio,
      ...(e.macros.fiber != null ? { fiber: e.macros.fiber * ratio } : {}),
      ...(e.macros.sugar != null ? { sugar: e.macros.sugar * ratio } : {}),
      ...(e.macros.sodium != null ? { sodium: e.macros.sodium * ratio } : {}),
    })
    return { ...e, grams: g, macros: scaled }
  })
  if (!changed) return false
  days[iso] = { ...cur, entries: nextEntries, _ts: now }
  return true
}

/** Removes a logged meal entry from `iso`. Mutates draft `s` and keeps `_ts` so removal syncs. */
export function removeMealEntry(s: Partial<State>, iso: ISODate, entryId: string, now: number = Date.now()): boolean {
  const days = ensureDays(s)
  const cur = dayOf(s, iso)
  const next = cur.entries.filter(e => e.id !== entryId)
  if (next.length === cur.entries.length) return false
  days[iso] = { ...cur, entries: next, _ts: now }
  return true
}

/** Removes multiple logged meal entries by id from `iso` (e.g. undo Copy yesterday). Mutates draft `s`. */
export function removeMealEntries(s: Partial<State>, iso: ISODate, entryIds: readonly string[], now: number = Date.now()): number {
  if (!entryIds.length) return 0
  const drop = new Set(entryIds)
  const days = ensureDays(s)
  const cur = dayOf(s, iso)
  const next = cur.entries.filter(e => !drop.has(e.id))
  const removed = cur.entries.length - next.length
  if (removed <= 0) return 0
  days[iso] = { ...cur, entries: next, _ts: now }
  return removed
}

/** Copies entries from `fromIso` into `toIso` and returns the newly created entry IDs. Mutates draft `s`. */
export function copyDayMealsIds(
  s: Partial<State>,
  fromIso: ISODate,
  toIso: ISODate,
  slot?: MealSlot,
  now: number = Date.now(),
): string[] {
  if (!ISO.test(fromIso) || !ISO.test(toIso) || fromIso === toIso) return []
  const src = dayOf(s, fromIso).entries.filter(e => !slot || e.slot === slot)
  if (!src.length) return []
  const days = ensureDays(s)
  const dst = dayOf(s, toIso)
  const copies: MealEntry[] = src.map((e, i) => ({ ...e, id: uid() + i, at: now }))
  days[toIso] = { ...dst, entries: [...dst.entries, ...copies], _ts: now }
  return copies.map(c => c.id)
}

/** Copies entries from `fromIso` into `toIso` (all slots or one specific slot). Mutates draft `s`. */
export function copyDayMeals(
  s: Partial<State>,
  fromIso: ISODate,
  toIso: ISODate,
  slot?: MealSlot,
  now: number = Date.now(),
): number {
  return copyDayMealsIds(s, fromIso, toIso, slot, now).length
}

/** Increments or decrements water intake (ml) on `iso`. Mutates draft `s`. */
export function addWater(s: Partial<State>, iso: ISODate, deltaMl: number, now: number = Date.now()): number {
  if (!ISO.test(iso)) return 0
  const days = ensureDays(s)
  const cur = dayOf(s, iso)
  const next = Math.max(0, Math.min(20000, Math.round((cur.waterMl || 0) + deltaMl)))
  days[iso] = { ...cur, waterMl: next, _ts: now }
  return next
}

/** Saves or updates a custom food in `S.customFoods` (stamped map). Mutates draft `s`. */
export function saveCustomFood(
  s: Partial<State>,
  food: Omit<FoodItem, 'id' | 'source' | '_ts'> & { id?: string; source?: FoodItem['source'] },
  now: number = Date.now(),
): FoodItem | null {
  const name = String(food.name || '').trim().slice(0, 120)
  if (!name) return null
  if (!isMap(s.customFoods)) s.customFoods = {}
  const id = food.id || 'custom:' + uid()
  const item: FoodItem = {
    id,
    name,
    ...(food.brand ? { brand: String(food.brand).trim().slice(0, 80) } : {}),
    ...(food.barcode ? { barcode: String(food.barcode).trim().slice(0, 40) } : {}),
    servingG: Math.max(1, Math.round(Number(food.servingG) || 100)),
    per100g: cleanMacros(food.per100g),
    source: food.source || 'custom',
    ...(food.favorite ? { favorite: true } : {}),
    _ts: now,
  }
  s.customFoods[id] = item
  return item
}

/** Marks a custom food deleted with a `{ id, _ts }` tombstone so removal syncs. Mutates draft `s`. */
export function deleteCustomFood(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.customFoods) || !id) return
  s.customFoods[id] = { id, _ts: now }
}

/** Active (non-deleted) custom foods, newest first. */
export function customFoodsOf(S: Partial<State> | null | undefined): FoodItem[] {
  const map = isMap(S?.customFoods) ? S.customFoods : {}
  const out: FoodItem[] = []
  for (const [id, raw] of Object.entries(map)) {
    if (!raw || typeof raw !== 'object' || !raw.name || !raw.per100g) continue
    out.push({ ...raw, id })
  }
  return out.sort((a, b) => (b._ts || 0) - (a._ts || 0))
}

/** Starred favorite foods saved locally in `S.customFoods` for instant 0ms logging. */
export function favoriteFoodsOf(S: Partial<State> | null | undefined): FoodItem[] {
  return customFoodsOf(S).filter(f => f.favorite === true)
}

/** Checks whether a food item is currently starred in `S.customFoods`. */
export function isFavoriteFood(
  S: Partial<State> | null | undefined,
  food: Pick<FoodItem, 'id' | 'name' | 'brand'> | null | undefined,
): boolean {
  if (!food) return false
  const favs = favoriteFoodsOf(S)
  if (food.id && favs.some(f => f.id === food.id)) return true
  const n = String(food.name || '').trim().toLowerCase()
  const b = String(food.brand || '').trim().toLowerCase()
  return Boolean(n) && favs.some(
    f => String(f.name || '').trim().toLowerCase() === n && String(f.brand || '').trim().toLowerCase() === b,
  )
}

/**
 * Toggles favorite status for any food (MFDS, Open Food Facts, recent, or custom).
 * Stores a full local copy in `S.customFoods` so it loads instantaneously with zero network delay.
 * Returns `true` if now favorited, `false` if unfavorited.
 */
export function toggleFavoriteFood(
  s: Partial<State>,
  food: FoodItem,
  now: number = Date.now(),
): boolean {
  if (!food?.name) return false
  if (!isMap(s.customFoods)) s.customFoods = {}
  const n = String(food.name || '').trim().toLowerCase()
  const b = String(food.brand || '').trim().toLowerCase()
  const existing = Object.values(s.customFoods).find(
    f => f && f.name && f.per100g && (
      (food.id && f.id === food.id)
      || (String(f.name).trim().toLowerCase() === n && String(f.brand || '').trim().toLowerCase() === b)
    ),
  )
  if (existing) {
    const nextFav = !existing.favorite
    const next: FoodItem = { ...existing, _ts: now }
    if (nextFav) next.favorite = true
    else delete next.favorite
    s.customFoods[existing.id] = next
    return nextFav
  }
  const id = food.id && !food.id.startsWith('protein:') ? food.id : 'fav:' + uid()
  saveCustomFood(s, { ...food, id, favorite: true }, now)
  return true
}

/** Extracts unique recently logged foods from `S.nutritionDays` (newest first) for quick re-logging. */
export function recentFoodsOf(S: Partial<State> | null | undefined, limit: number = 15): FoodItem[] {
  const map = isMap(S?.nutritionDays) ? S.nutritionDays : {}
  const dates = Object.keys(map).filter(k => ISO.test(k)).sort().reverse()
  const seen = new Set<string>()
  const out: FoodItem[] = []
  for (const d of dates) {
    const entries = Array.isArray(map[d]?.entries) ? [...map[d].entries!].reverse() : []
    for (const e of entries) {
      const key = e.foodId || e.name.toLowerCase()
      if (seen.has(key) || !(e.grams > 0)) continue
      seen.add(key)
      const factor = 100 / e.grams
      out.push({
        id: e.foodId,
        name: e.name,
        ...(e.brand ? { brand: e.brand } : {}),
        servingG: Math.round(e.grams),
        per100g: cleanMacros({
          kcal: e.macros.kcal * factor,
          protein: e.macros.protein * factor,
          carbs: e.macros.carbs * factor,
          fat: e.macros.fat * factor,
          ...(e.macros.fiber != null ? { fiber: e.macros.fiber * factor } : {}),
          ...(e.macros.sugar != null ? { sugar: e.macros.sugar * factor } : {}),
          ...(e.macros.sodium != null ? { sodium: e.macros.sodium * factor } : {}),
        }),
        source: 'custom',
        _ts: e.at,
      })
      if (out.length >= limit) return out
    }
  }
  return out
}

/** Saves a custom recipe into `S.nutritionRecipes` (stamped map). Mutates draft `s`. */
export function saveRecipe(
  s: Partial<State>,
  recipe: Omit<NutritionRecipe, 'id' | '_ts'> & { id?: string },
  now: number = Date.now(),
): NutritionRecipe | null {
  const name = String(recipe.name || '').trim().slice(0, 120)
  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients.filter(i => i && i.grams > 0) : []
  if (!name || !ingredients.length) return null
  if (!isMap(s.nutritionRecipes)) s.nutritionRecipes = {}
  const id = recipe.id || 'recipe:' + uid()
  const item: NutritionRecipe = {
    id,
    name,
    servings: Math.max(1, Math.round(Number(recipe.servings) || 1)),
    ingredients,
    _ts: now,
  }
  s.nutritionRecipes[id] = item
  return item
}

/** Marks a recipe deleted with a tombstone so removal syncs. */
export function deleteRecipe(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.nutritionRecipes) || !id) return
  s.nutritionRecipes[id] = { id, _ts: now }
}

/** Active (non-deleted) recipes, newest first. */
export function recipesOf(S: Partial<State> | null | undefined): NutritionRecipe[] {
  const map = isMap(S?.nutritionRecipes) ? S.nutritionRecipes : {}
  const out: NutritionRecipe[] = []
  for (const [id, raw] of Object.entries(map)) {
    if (!raw || typeof raw !== 'object' || !raw.name || !Array.isArray(raw.ingredients) || !raw.ingredients.length) continue
    out.push({ ...raw, id })
  }
  return out.sort((a, b) => (b._ts || 0) - (a._ts || 0))
}

/** Converts a NutritionRecipe into a single loggable FoodItem (servingG = one serving's weight). */
export function recipeToFoodItem(r: NutritionRecipe): FoodItem | null {
  const ingredients = Array.isArray(r.ingredients) ? r.ingredients : []
  let totalG = 0, kcal = 0, protein = 0, carbs = 0, fat = 0
  for (const ing of ingredients) {
    const g = Number(ing.grams) || 0
    if (g <= 0) continue
    totalG += g
    const m = scaleMacros(ing.per100g, g)
    kcal += m.kcal; protein += m.protein; carbs += m.carbs; fat += m.fat
  }
  if (totalG <= 0 || !r.name) return null
  const factor = 100 / totalG
  const servings = Math.max(1, Number(r.servings) || 1)
  return {
    id: r.id,
    name: r.name,
    servingG: Math.round(totalG / servings),
    per100g: cleanMacros({ kcal: kcal * factor, protein: protein * factor, carbs: carbs * factor, fat: fat * factor }),
    source: 'recipe',
    _ts: r._ts,
  }
}

/** Shifts an ISO calendar date ('YYYY-MM-DD') by `deltaDays` without timezone drift. */
export function shiftISO(iso: ISODate, deltaDays: number): ISODate {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays))
  return dt.toISOString().slice(0, 10)
}
