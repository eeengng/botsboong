// 30-day (or N-day) Nutrition × Body Weight analytics for Stats -> Body (WeightIntakeCard.jsx).
import { todayISO } from '../format.ts'
import type { ISODate, State } from '../../types/model.ts'
import { dayTotals } from './macros.ts'
import { shiftISO } from './diary.ts'
import { computeNutritionTarget } from './tdee.ts'

export interface IntakePoint {
  t: number
  y: number
  d: ISODate
}

export interface WeightIntakeAnalytics {
  days: number
  loggedDays: number
  kcalPoints: IntakePoint[]
  proteinPoints: IntakePoint[]
  avgKcal: number
  avgProtein: number
  avgCarbs: number
  avgFat: number
  targetKcal: number
  targetProtein: number
  proteinAdherencePct: number
  weightDelta: number | null
}

const isoToMiddayMs = (iso: ISODate): number => Date.parse(iso + 'T12:00:00Z')

/**
 * Aggregates logged daily nutrition over the last `days` calendar days alongside
 * the body-weight delta over the same window.
 */
export function buildWeightIntakeSeries(
  S: Partial<State> | null | undefined,
  days: number = 30,
  today: ISODate = todayISO(),
): WeightIntakeAnalytics {
  const span = Math.max(1, Math.min(365, Math.round(days)))
  const startIso = shiftISO(today, -(span - 1))
  const target = computeNutritionTarget(S, today)

  const kcalPoints: IntakePoint[] = []
  const proteinPoints: IntakePoint[] = []
  let sumKcal = 0, sumPro = 0, sumCarb = 0, sumFat = 0
  let proteinHitDays = 0

  const map = S?.nutritionDays && typeof S.nutritionDays === 'object' ? S.nutritionDays : {}
  const dates = Object.keys(map).filter(d => d >= startIso && d <= today).sort()

  for (const d of dates) {
    const tot = dayTotals(map[d])
    if (tot.count === 0 && tot.kcal === 0) continue
    const tMs = isoToMiddayMs(d)
    kcalPoints.push({ t: tMs, y: tot.kcal, d })
    proteinPoints.push({ t: tMs, y: tot.protein, d })
    sumKcal += tot.kcal
    sumPro += tot.protein
    sumCarb += tot.carbs
    sumFat += tot.fat
    if (target.protein > 0 && tot.protein >= target.protein * 0.9) proteinHitDays++
  }

  const loggedDays = kcalPoints.length
  const bwInWindow = (Array.isArray(S?.bodyweight) ? S.bodyweight : [])
    .filter(b => b && typeof b.d === 'string' && b.d >= startIso && b.d <= today && Number.isFinite(Number(b.w)))
    .sort((a, b) => (a.d! < b.d! ? -1 : a.d! > b.d! ? 1 : 0))
  const weightDelta = bwInWindow.length >= 2
    ? Math.round((Number(bwInWindow[bwInWindow.length - 1]!.w) - Number(bwInWindow[0]!.w)) * 10) / 10
    : null

  return {
    days: span,
    loggedDays,
    kcalPoints,
    proteinPoints,
    avgKcal: loggedDays ? Math.round(sumKcal / loggedDays) : 0,
    avgProtein: loggedDays ? Math.round((sumPro / loggedDays) * 10) / 10 : 0,
    avgCarbs: loggedDays ? Math.round((sumCarb / loggedDays) * 10) / 10 : 0,
    avgFat: loggedDays ? Math.round((sumFat / loggedDays) * 10) / 10 : 0,
    targetKcal: target.kcal,
    targetProtein: target.protein,
    proteinAdherencePct: loggedDays ? Math.round((proteinHitDays / loggedDays) * 100) : 0,
    weightDelta,
  }
}
