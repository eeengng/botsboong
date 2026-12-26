import { describe, expect, it } from 'vitest'
import { buildWeightIntakeSeries } from './analytics.ts'
import { addMealEntry } from './diary.ts'
import type { FoodItem, State } from '../../types/model.ts'

const meal: FoodItem = {
  id: 'kr:1',
  name: '닭가슴살 도시락',
  servingG: 400,
  per100g: { kcal: 150, protein: 12, carbs: 18, fat: 3 },
  source: 'kr',
}

describe('buildWeightIntakeSeries', () => {
  it('computes 30-day average kcal/protein, protein adherence, and weight delta', () => {
    const s: Partial<State> = {
      unit: 'kg',
      bodyweight: [
        { d: '2026-12-01', w: 78.0 },
        { d: '2026-12-26', w: 76.8 },
      ],
      nutritionProfile: { manualTarget: { kcal: 2000, protein: 140 } },
    }
    // Day 1: 1200g -> 1800 kcal, 144g protein (meets >= 90% of 140g)
    addMealEntry(s, '2026-12-24', 'lunch', meal, 1200, 1000)
    // Day 2: 800g -> 1200 kcal, 96g protein (below 90% of 140g)
    addMealEntry(s, '2026-12-26', 'lunch', meal, 800, 2000)

    const out = buildWeightIntakeSeries(s, 30, '2026-12-26')
    expect(out.loggedDays).toBe(2)
    expect(out.avgKcal).toBe(1500)
    expect(out.avgProtein).toBe(120)
    expect(out.proteinAdherencePct).toBe(50)
    expect(out.weightDelta).toBe(-1.2)
    expect(out.kcalPoints).toHaveLength(2)
    expect(out.proteinPoints).toHaveLength(2)
  })
})
