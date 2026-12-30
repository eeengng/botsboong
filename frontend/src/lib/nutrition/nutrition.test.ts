import { describe, expect, it, vi } from 'vitest'
import { dayTotals, scaleMacros, slotTotals, toSummaryDay } from './macros.ts'
import { computeNutritionTarget, estimateWorkoutKcal, latestWeightKg, mifflinBmr } from './tdee.ts'
import {
  addMealEntry, addWater, copyDayMeals, customFoodsOf, dayOf, deleteCustomFood,
  deleteRecipe, favoriteFoodsOf, isFavoriteFood, recentFoodsOf, recipesOf,
  recipeToFoodItem, removeMealEntry, saveCustomFood, saveRecipe, shiftISO,
  toggleFavoriteFood, updateMealGrams,
} from './diary.ts'
import {
  inferMfdsQueryParam, lookupBarcode, normalizeMfdsItem, normalizeOffProduct,
  parseFoodImages, parseServingGrams, searchFoods, testMfdsDbConnection,
} from './food-client.ts'
import type { FoodItem, State } from '../../types/model.ts'

const chicken: FoodItem = {
  id: 'kr:D000001',
  name: '닭가슴살 구이',
  servingG: 150,
  per100g: { kcal: 165, protein: 31, carbs: 0, fat: 3.6, sodium: 74 },
  source: 'kr',
}

const rice: FoodItem = {
  id: 'kr:D000002',
  name: '현미밥',
  servingG: 210,
  per100g: { kcal: 150, protein: 3.2, carbs: 32, fat: 1.1 },
  source: 'kr',
}

describe('macros', () => {
  it('scales per-100g macros cleanly and sums day/slot totals', () => {
    expect(scaleMacros(chicken.per100g, 150)).toEqual({
      kcal: 248, protein: 46.5, carbs: 0, fat: 5.4, sodium: 111,
    })
    const s: Partial<State> = {}
    addMealEntry(s, '2026-12-26', 'lunch', chicken, 150, 1000)
    addMealEntry(s, '2026-12-26', 'lunch', rice, 200, 1001)
    addMealEntry(s, '2026-12-26', 'dinner', chicken, 100, 1002)
    addWater(s, '2026-12-26', 500, 1003)

    const tot = dayTotals(s.nutritionDays?.['2026-12-26'])
    expect(tot.kcal).toBe(248 + 300 + 165)
    expect(tot.protein).toBe(46.5 + 6.4 + 31)
    expect(tot.carbs).toBe(64)
    expect(tot.count).toBe(3)
    expect(tot.waterMl).toBe(500)

    const lunch = slotTotals(s.nutritionDays?.['2026-12-26'], 'lunch')
    expect(lunch.kcal).toBe(548)

    const summary = toSummaryDay('2026-12-26', s.nutritionDays?.['2026-12-26'], { kcal: 2400, protein: 150 })
    expect(summary).toEqual({
      date: '2026-12-26', kcal: 713, protein: 83.9, carbs: 64, fat: 11.2,
      target: { kcal: 2400, protein: 150 },
    })
  })
})

describe('tdee & workout integration', () => {
  it('reads latest bodyweight (converting lb to kg) and computes Mifflin-St Jeor BMR', () => {
    expect(latestWeightKg({ unit: 'kg', bodyweight: [{ d: '2026-12-20', w: 78.5 }] })).toBe(78.5)
    expect(latestWeightKg({ unit: 'lb', bodyweight: [{ d: '2026-12-20', w: 176.4 }] })).toBe(80)
    expect(mifflinBmr(75, 175, 30, 'm')).toBe(1699)
    expect(mifflinBmr(60, 165, 28, 'f')).toBe(1330)
  })

  it('adds dynamic training bonus calories on workout days and respects manual overrides', () => {
    const base: Partial<State> = {
      unit: 'kg',
      bodyweight: [{ d: '2026-12-25', w: 75 }],
      nutritionProfile: { sex: 'm', birthYear: 1996, heightCm: 175, pal: 'moderate', goal: 'maintain', workoutBonus: true },
      workouts: [
        {
          id: 'w1',
          d: '2026-12-26',
          entries: [
            { id: 'ex1', sets: Array.from({ length: 12 }, () => ({ w: 80, r: 8, done: true })) },
            { id: 'cardio1', sets: [{ min: 20, done: true }] },
          ],
        },
      ],
    }
    const bonus = estimateWorkoutKcal(base, '2026-12-26')
    expect(bonus).toBe(Math.round(12 * 6.5 + 20 * 7.5))

    const restTarget = computeNutritionTarget(base, '2026-12-25', 2026)
    const trainTarget = computeNutritionTarget(base, '2026-12-26', 2026)
    expect(restTarget.workoutKcal).toBe(0)
    expect(trainTarget.workoutKcal).toBe(bonus)
    expect(trainTarget.kcal).toBe(restTarget.kcal + bonus)
    expect(trainTarget.source).toBe('auto')

    const manual = computeNutritionTarget(
      { ...base, nutritionProfile: { ...base.nutritionProfile, manualTarget: { kcal: 2100, protein: 160 } } },
      '2026-12-26',
      2026,
    )
    expect(manual.kcal).toBe(2100)
    expect(manual.protein).toBe(160)
    expect(manual.source).toBe('manual')
  })
})

describe('diary, custom foods & recipes', () => {
  it('supports adding, resizing, removing, copying meals and quick recent list', () => {
    const s: Partial<State> = {}
    const e1 = addMealEntry(s, '2026-12-25', 'breakfast', chicken, 100, 1000)
    expect(e1).toBeTruthy()
    expect(updateMealGrams(s, '2026-12-25', e1!.id, 200, 2000)).toBe(true)
    expect(dayOf(s, '2026-12-25').entries?.[0]?.macros.kcal).toBe(330)

    expect(copyDayMeals(s, '2026-12-25', '2026-12-26', undefined, 3000)).toBe(1)
    expect(dayOf(s, '2026-12-26').entries?.length).toBe(1)

    const recents = recentFoodsOf(s)
    expect(recents[0]?.name).toBe('닭가슴살 구이')
    expect(recents[0]?.per100g?.kcal).toBe(165)

    expect(removeMealEntry(s, '2026-12-25', e1!.id, 4000)).toBe(true)
    expect(dayOf(s, '2026-12-25').entries?.length).toBe(0)
    expect(s.nutritionDays?.['2026-12-25']?._ts).toBe(4000)
    expect(shiftISO('2026-12-26', -1)).toBe('2026-12-25')
  })

  it('handles stamped custom foods and recipes (including tombstones)', () => {
    const s: Partial<State> = {}
    const cf = saveCustomFood(s, { name: '단백질 쉐이크', servingG: 40, per100g: { kcal: 380, protein: 75, carbs: 10, fat: 4 } }, 100)
    expect(customFoodsOf(s)).toHaveLength(1)
    deleteCustomFood(s, cf!.id, 200)
    expect(customFoodsOf(s)).toHaveLength(0)
    expect(s.customFoods?.[cf!.id]?._ts).toBe(200)

    const r = saveRecipe(s, {
      name: '닭가슴살 덮밥',
      servings: 1,
      ingredients: [
        { foodId: chicken.id, name: chicken.name!, grams: 150, per100g: chicken.per100g! },
        { foodId: rice.id, name: rice.name!, grams: 200, per100g: rice.per100g! },
      ],
    }, 300)
    expect(recipesOf(s)).toHaveLength(1)
    const asFood = recipeToFoodItem(r!)
    expect(asFood?.servingG).toBe(350)
    expect(scaleMacros(asFood?.per100g, 350).kcal).toBe(550)
    deleteRecipe(s, r!.id, 400)
    expect(recipesOf(s)).toHaveLength(0)
  })
})

describe('food-client (Korean MFDS + Open Food Facts)', () => {
  it('normalizes MFDS FoodNtrCpntDbInfo02 and legacy I2790 records', () => {
    expect(parseServingGrams('100g')).toBe(100)
    expect(parseServingGrams('250 ml')).toBe(250)

    const v2 = normalizeMfdsItem({
      FOOD_CD: 'D101-001',
      FOOD_NM_KR: '현미밥',
      MAKER_NM: '해당없음',
      SERVING_SIZE: '100g',
      AMT_NUM1: '153',
      AMT_NUM3: '3.2',
      AMT_NUM4: '1.1',
      AMT_NUM6: '32.6',
      AMT_NUM7: '0.4',
      AMT_NUM8: '2.1',
      AMT_NUM13: '5',
    })
    expect(v2).toEqual({
      id: 'kr:D101-001',
      name: '현미밥',
      servingG: 100,
      per100g: { kcal: 153, protein: 3.2, carbs: 32.6, fat: 1.1, sugar: 0.4, fiber: 2.1, sodium: 5 },
      source: 'kr',
    })

    const legacy = normalizeMfdsItem({
      NUM: '99',
      DESC_KOR: '바나나우유',
      ANIMAL_PLANT: '빙그레',
      SERVING_WT: '240',
      NUTR_CONT1: '208',
      NUTR_CONT2: '27',
      NUTR_CONT3: '7',
      NUTR_CONT4: '8',
      NUTR_CONT5: '27',
      NUTR_CONT6: '115',
    })
    expect(legacy?.brand).toBe('빙그레')
    expect(legacy?.servingG).toBe(240)
    expect(legacy?.per100g?.kcal).toBe(Math.round((208 * 100) / 240))

    // 전국통합식품영양성분정보 표준데이터 (tn_pubr_public_nutri_*) camelCase schema
    const std = normalizeMfdsItem({
      foodCd: 'P101-0001',
      foodNm: '닭가슴살 스테이크',
      mfrNm: '하림',
      nutConSrtrQua: '100g',
      foodSize: '150g',
      enerc: '145',
      prot: '23.5',
      fatce: '3.2',
      chocdf: '5.5',
      sugar: '1.2',
      fibtg: '0.8',
      na: '380',
    })
    expect(std).toEqual({
      id: 'kr:P101-0001',
      name: '닭가슴살 스테이크',
      brand: '하림',
      servingG: 150,
      per100g: { kcal: 145, protein: 23.5, carbs: 5.5, fat: 3.2, sugar: 1.2, fiber: 0.8, sodium: 380 },
      source: 'kr',
    })
    expect(inferMfdsQueryParam('https://api.data.go.kr/openapi/tn_pubr_public_nutri_process_info_api')).toBe('foodNm')
    expect(inferMfdsQueryParam('https://apis.data.go.kr/1471000/FoodNtrCpntDbInfo03/getFoodNtrCpntDbInq03')).toBe('FOOD_NM_KR')
  })

  it('verifies MFDS DB connection before enabling (no_key, ok, unapproved)', async () => {
    const src = { id: 'std-food', endpoint: 'https://api.data.go.kr/openapi/tn_pubr_public_nutri_food_info_api', queryParam: 'foodNm' }
    const noKey = await testMfdsDbConnection(src, { apiKey: '' })
    expect(noKey.ok).toBe(false)
    expect(noKey.reason).toBe('no_key')

    const okFetch = vi.fn(async () => new Response(JSON.stringify({
      response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { items: [{ foodNm: '밥' }] } },
    }), { status: 200 })) as unknown as typeof fetch
    const okRes = await testMfdsDbConnection(src, { apiKey: 'test-key', fetchFn: okFetch })
    expect(okRes.ok).toBe(true)
    expect(okRes.sampleCount).toBe(1)

    const unapprovedFetch = vi.fn(async () => new Response(
      '<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>',
      { status: 200 },
    )) as unknown as typeof fetch
    const failRes = await testMfdsDbConnection(src, { apiKey: 'test-key', fetchFn: unapprovedFetch })
    expect(failRes.ok).toBe(false)
    expect(failRes.reason).toBe('unapproved')
  })

  it('normalizes Open Food Facts products and falls back cleanly when server proxy is unavailable', async () => {
    const off = normalizeOffProduct({
      code: '8801056028817',
      product_name_ko: '프로틴 음료',
      brands: '셀렉스, 매일유업',
      serving_quantity: 250,
      nutriments: { 'energy-kcal_100g': 52, proteins_100g: 8, carbohydrates_100g: 3.2, fat_100g: 0.8, salt_100g: 0.25 },
    })
    expect(off?.barcode).toBe('8801056028817')
    expect(off?.brand).toBe('셀렉스')
    expect(off?.per100g?.sodium).toBe(98)

    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      const s = String(url)
      if (s.includes('/api/nutrition/')) throw new Error('offline')
      return new Response(JSON.stringify({
        status: 1,
        product: { code: '8801056028817', product_name: 'Protein Shake', nutriments: { 'energy-kcal_100g': 50, proteins_100g: 8, carbohydrates_100g: 3, fat_100g: 1 } },
      }), { status: 200 })
    }) as unknown as typeof fetch

    const found = await lookupBarcode('8801056028817', { fetchFn })
    expect(found?.name).toBe('Protein Shake')

    const fetchSearch = vi.fn(async (url: string | URL | Request) => {
      const s = String(url)
      if (s.includes('/api/nutrition/search')) {
        return new Response(JSON.stringify({ items: [chicken], sources: { kr: 'ok', off: 'ok' } }), { status: 200 })
      }
      throw new Error('unexpected')
    }) as unknown as typeof fetch
    const res = await searchFoods('닭가슴살', { fetchFn: fetchSearch })
    expect(res.items.length).toBeGreaterThanOrEqual(1)
    expect(res.items.some(i => i.name === '닭가슴살 구이')).toBe(true)
    expect(res.sources.kr).toBe('ok')

    // Standalone device-local MFDS key (no backend server required, v03 schema)
    const directMfdsFetch = vi.fn(async (url: string | URL | Request) => {
      const s = String(url)
      if (s.includes('/api/nutrition/search')) throw new Error('offline')
      if (s.includes('FoodNtrCpntDbInfo03')) {
        return new Response(JSON.stringify({
          header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' },
          body: { items: [{ FOOD_CD: 'K1', FOOD_NM_KR: '샌드위치_닭가슴살', SERVING_SIZE: '100g', AMT_NUM1: '240', AMT_NUM3: '12.18', AMT_NUM4: '11.92', AMT_NUM6: '20.96', AMT_NUM7: '3.09', AMT_NUM8: '2.40' }] },
        }), { status: 200 })
      }
      return new Response(JSON.stringify({ products: [] }), { status: 200 })
    }) as unknown as typeof fetch
    const direct = await searchFoods('닭가슴살', { source: 'kr', mfdsApiKey: 'test-key-123', fetchFn: directMfdsFetch })
    expect(direct.sources.kr).toBe('ok')
    const foundMfds = direct.items.find(i => i.id === 'kr:K1')
    expect(foundMfds?.name).toBe('샌드위치 닭가슴살')
    expect(foundMfds?.per100g?.protein).toBe(12.2)
    expect(foundMfds?.per100g?.carbs).toBe(21)

    // Favorite food toggle (0ms local storage in S.customFoods)
    const favState: Partial<State> = {}
    expect(isFavoriteFood(favState, chicken)).toBe(false)
    expect(toggleFavoriteFood(favState, chicken, 100)).toBe(true)
    expect(isFavoriteFood(favState, chicken)).toBe(true)
    expect(favoriteFoodsOf(favState)).toHaveLength(1)
    expect(toggleFavoriteFood(favState, chicken, 200)).toBe(false)
    expect(favoriteFoodsOf(favState)).toHaveLength(0)

    // Nutrition label photo OCR via Gemini BYOK
    const fakePhoto = new File([new Uint8Array([1, 2, 3])], 'label.jpg', { type: 'image/jpeg' })
    const geminiFoodFetch = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ name: '그릭요거트', brand: '커클랜드', servingG: 150, kcalPer100g: 59, proteinPer100g: 10, carbsPer100g: 3.6, fatPer100g: 0 }) }] } }],
    }), { status: 200 })) as unknown as typeof fetch
    const ocr = await parseFoodImages([fakePhoto], { geminiApiKey: 'AIzaTest', fetchFn: geminiFoodFetch })
    expect(ocr.mode).toBe('ai')
    expect(ocr.parsed.name).toBe('그릭요거트')
    expect(ocr.parsed.proteinPer100g).toBe(10)
  })
})
