// BMR / TDEE / macro target engine (ported from OpenNutriTracker's Mifflin-St Jeor + PAL model)
// integrated with openGym's body-weight log, workouts, and sport activities.
import type { ISODate, NutritionProfile, State, Workout } from '../../types/model.ts'

export type PalKey = NonNullable<NutritionProfile['pal']>
export type GoalKey = NonNullable<NutritionProfile['goal']>

export const PAL_FACTORS: Record<PalKey, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
}

export const GOAL_DELTAS: Record<GoalKey, number> = {
  cut: -400,
  maintain: 0,
  bulk: 250,
}

const LB_PER_KG = 2.2046226218

export interface NutritionTarget {
  bmr: number
  tdee: number
  workoutKcal: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  weightKg: number | null
  source: 'auto' | 'manual' | 'default'
}

/** Reads the most recent logged body weight from S.bodyweight in kilograms. */
export function latestWeightKg(S: Pick<State, 'bodyweight' | 'unit'> | null | undefined): number | null {
  const list = Array.isArray(S?.bodyweight) ? S.bodyweight : []
  for (let i = list.length - 1; i >= 0; i--) {
    const w = Number(list[i]?.w)
    if (Number.isFinite(w) && w > 0) {
      return S?.unit === 'lb' ? Math.round((w / LB_PER_KG) * 10) / 10 : Math.round(w * 10) / 10
    }
  }
  return null
}

/** Mifflin-St Jeor BMR formula (kcal/day). */
export function mifflinBmr(weightKg: number, heightCm: number, ageYears: number, sex: 'm' | 'f' = 'm'): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === 'f' ? -161 : 5)
  return Math.max(800, Math.round(base))
}

/**
 * Estimates training calories burned on `iso` from openGym workouts and sport activities.
 * Conservative estimate:
 *   - Strength work sets: ~6.5 kcal per completed set (or duration * 5 kcal/min when timed)
 *   - Cardio entries: minutes * 7.5 kcal/min (or km * 60 kcal/km)
 *   - Sport activities (`S.activities`): minutes * 6.5 kcal/min
 * Capped at 900 kcal/day so extreme logs don't skew daily targets.
 */
export function estimateWorkoutKcal(S: Partial<State> | null | undefined, iso: ISODate): number {
  if (!S || !iso) return 0
  let total = 0
  const workouts: Workout[] = Array.isArray(S.workouts) ? S.workouts : []
  for (const w of workouts) {
    if (!w || w.d !== iso) continue
    let sessionKcal = 0
    for (const entry of Array.isArray(w.entries) ? w.entries : []) {
      for (const s of Array.isArray(entry?.sets) ? entry.sets : []) {
        if (!s || s.done === false) continue
        if (s.min && s.min > 0) sessionKcal += Number(s.min) * 7.5
        else if (s.km && s.km > 0) sessionKcal += Number(s.km) * 60
        else if (s.phase !== 'warmup' && !s.warmup) sessionKcal += 6.5
        else sessionKcal += 3
      }
    }
    if (sessionKcal === 0 && w.start && w.end && w.end > w.start) {
      const mins = Math.min(180, (w.end - w.start) / 60000)
      sessionKcal = mins * 4.5
    }
    total += sessionKcal
  }

  const acts = S.activities
  if (acts && typeof acts === 'object' && !Array.isArray(acts)) {
    for (const a of Object.values(acts as Record<string, Record<string, unknown>>)) {
      if (!a || a.d !== iso) continue
      const min = Number(a.min)
      if (Number.isFinite(min) && min > 0) total += min * 6.5
    }
  }
  return Math.min(900, Math.round(total))
}

/**
 * Computes daily calorie & macro targets for `iso`.
 * Combines `S.nutritionProfile`, latest `S.bodyweight`, and (when enabled) training bonus on `iso`.
 * Manual overrides take priority field-by-field.
 */
export function computeNutritionTarget(
  S: Partial<State> | null | undefined,
  iso: ISODate,
  nowYear: number = new Date().getFullYear(),
): NutritionTarget {
  const p: NutritionProfile = (S?.nutritionProfile && typeof S.nutritionProfile === 'object') ? S.nutritionProfile : {}
  const weightKg = latestWeightKg(S)
  const heightCm = Number(p.heightCm) > 80 && Number(p.heightCm) < 250 ? Number(p.heightCm) : 172
  const age = Number(p.birthYear) > 1920 && Number(p.birthYear) < nowYear ? Math.max(14, Math.min(95, nowYear - Number(p.birthYear))) : 30
  const sex: 'm' | 'f' = p.sex === 'f' ? 'f' : (S?.body === 'female' ? 'f' : 'm')
  const pal: PalKey = (p.pal && p.pal in PAL_FACTORS) ? p.pal : 'moderate'
  const goal: GoalKey = (p.goal && p.goal in GOAL_DELTAS) ? p.goal : 'maintain'
  const delta = Number.isFinite(Number(p.kcalDelta)) ? Number(p.kcalDelta) : GOAL_DELTAS[goal]

  const effectiveWeight = weightKg ?? (sex === 'f' ? 60 : 75)
  const bmr = mifflinBmr(effectiveWeight, heightCm, age, sex)
  const tdee = Math.round(bmr * PAL_FACTORS[pal])
  const workoutKcal = p.workoutBonus === false ? 0 : estimateWorkoutKcal(S, iso)

  const autoKcal = Math.max(1200, Math.round(tdee + delta + workoutKcal))
  const proteinPerKg = Number(p.proteinPerKg) >= 0.8 && Number(p.proteinPerKg) <= 3.5
    ? Number(p.proteinPerKg)
    : (goal === 'cut' ? 2.0 : 1.8)
  const fatRatio = Number(p.fatRatio) >= 0.15 && Number(p.fatRatio) <= 0.45 ? Number(p.fatRatio) : 0.25

  const autoProtein = Math.round(effectiveWeight * proteinPerKg)
  const autoFat = Math.round((autoKcal * fatRatio) / 9)
  const autoCarbs = Math.max(0, Math.round((autoKcal - autoProtein * 4 - autoFat * 9) / 4))

  const dayOverride = S?.nutritionDays?.[iso]?.targetOverride
  const m = p.manualTarget
  const kcal = positiveOr(dayOverride?.kcal, positiveOr(m?.kcal, autoKcal))
  const protein = positiveOr(dayOverride?.protein, positiveOr(m?.protein, autoProtein))
  const fat = positiveOr(m?.fat, autoFat)
  const carbs = positiveOr(m?.carbs, Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)))

  const hasManual = !!(m && (Number(m.kcal) > 0 || Number(m.protein) > 0 || Number(m.carbs) > 0 || Number(m.fat) > 0))
  const hasProfile = weightKg != null || Number(p.heightCm) > 0 || Number(p.birthYear) > 0

  return {
    bmr,
    tdee,
    workoutKcal,
    kcal,
    protein,
    carbs,
    fat,
    weightKg,
    source: hasManual ? 'manual' : hasProfile ? 'auto' : 'default',
  }
}

function positiveOr(v: unknown, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback
}
