import { describe, expect, it, vi } from 'vitest'
import {
  calibrateProteinRemaining, consolidateDuplicateProteins, deleteCompareItem, deleteProteinItem,
  detectProteinType, estimateProteinStock, mergeProteinItems, parseProteinImage, parseProteinText,
  promoteCompareToInventory, proteinCompareOf, proteinIdentityKey, proteinInventoryOf,
  proteinMetrics, proteinStockSummary, proteinToFoodItem, saveCompareItem, saveProteinItem,
} from './protein.ts'
import { addMealEntry } from './diary.ts'
import type { State } from '../../types/model.ts'

describe('proteinMetrics (단성비: cost per 20g protein)', () => {
  it('computes protein percentage, total protein, and KRW per 20g protein accurately', () => {
    // Myprotein Impact Whey 2.5kg, 30g serving -> 21g protein, 65,000 KRW
    // Total protein = (2500 / 30) * 21 = 1750g -> per 20g = (65000 / 1750) * 20 = 743 KRW
    const m = proteinMetrics({ totalGrams: 2500, servingG: 30, proteinPerServingG: 21, price: 65000 })
    expect(m.proteinPct).toBe(70)
    expect(m.totalProteinG).toBe(1750)
    expect(m.pricePer20gProtein).toBe(743)
    expect(m.grade).toBe('great')

    // Premium WPI 1kg, 30g serving -> 25g protein, 70,000 KRW -> per 20g = 1,680 KRW
    const prem = proteinMetrics({ totalGrams: 1000, servingG: 30, proteinPerServingG: 25, price: 70000 })
    expect(prem.pricePer20gProtein).toBe(1680)
    expect(prem.grade).toBe('premium')
  })

  it('sorts comparison items by best cost per 20g protein and promotes to inventory', () => {
    const s: Partial<State> = {}
    const a = saveCompareItem(s, { name: '프리미엄 WPI', totalGrams: 1000, servingG: 30, proteinPerServingG: 24, price: 68000 }, 100)
    const b = saveCompareItem(s, { name: '임팩트 웨이', totalGrams: 2500, servingG: 30, proteinPerServingG: 21, price: 65000 }, 200)
    const ranked = proteinCompareOf(s)
    expect(ranked.map(x => x.id)).toEqual([b!.id, a!.id])

    const inv = promoteCompareToInventory(s, ranked[0]!, 300)
    expect(inv?.name).toBe('임팩트 웨이')
    expect(proteinInventoryOf(s)).toHaveLength(1)

    deleteCompareItem(s, a!.id, 400)
    expect(proteinCompareOf(s)).toHaveLength(1)
  })
})

describe('protein stock estimation linked with nutritionDays', () => {
  it('subtracts logged protein servings from stock, estimates days left, and supports calibration', () => {
    const s: Partial<State> = {}
    const tub = saveProteinItem(s, {
      name: '옵티멈 뉴트리션 골드스탠다드 웨이',
      brand: 'ON',
      flavor: '더블리치초콜릿',
      totalGrams: 900,
      servingG: 30,
      proteinPerServingG: 24,
      kcalPerServing: 120,
      price: 48000,
      purchasedDate: '2026-12-20',
      purchasedAt: 1000,
    }, 1000)!

    const food = proteinToFoodItem(tub)!
    expect(food.id).toBe('protein:' + tub.id)
    expect(food.servingG).toBe(30)

    // Log 60g/day for 5 days (300g consumed out of 900g -> 600g left, 20 servings left)
    for (const d of ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']) {
      addMealEntry(s, d, 'snack', food, 60, 5000)
    }
    // Entry before purchasedDate should NOT be subtracted
    addMealEntry(s, '2026-12-19', 'snack', food, 60, 500)

    const est = estimateProteinStock(s, tub, '2026-12-26')
    expect(est.consumedGrams).toBe(300)
    expect(est.remainingGrams).toBe(600)
    expect(est.servingsLeft).toBe(20)
    expect(est.remainingPct).toBe(67)
    expect(est.avgDailyGrams).toBeGreaterThan(0)
    expect(est.estimatedDaysLeft).toBeGreaterThan(0)
    expect(est.lowStock).toBe(false)

    // Calibrate physical remaining amount to 120g (4 servings -> lowStock = true)
    expect(calibrateProteinRemaining(s, tub.id, 120, '2026-12-26', 9000)).toBe(true)
    const updated = proteinInventoryOf(s)[0]!
    const afterCal = estimateProteinStock(s, updated, '2026-12-26')
    expect(afterCal.remainingGrams).toBe(120)
    expect(afterCal.servingsLeft).toBe(4)
    expect(afterCal.lowStock).toBe(true)

    deleteProteinItem(s, tub.id, 10000)
    expect(proteinInventoryOf(s)).toHaveLength(0)
  })

  it('tracks per-tub remaining stock (700g x 2 tubs) and auto-merges duplicate re-purchases', () => {
    const s: Partial<State> = {}
    const tub = saveProteinItem(s, {
      name: '피플스 프로틴',
      brand: '프로틴네이션',
      flavor: '초콜릿',
      packGrams: 700,
      packCount: 2,
      servingG: 35,
      proteinPerServingG: 24.2,
      price: 47630,
      purchasedDate: '2026-12-24',
      purchasedAt: 1000,
    }, 1000)!

    expect(tub.packGrams).toBe(700)
    expect(tub.packCount).toBe(2)
    expect(tub.totalGrams).toBe(1400)

    // Consume 210g (6 scoops across 3 days = 70g/day) -> current open tub: 490g / 700g (70%), plus 1 unopened reserve tub
    const food = proteinToFoodItem(tub)!
    addMealEntry(s, '2026-12-24', 'snack', food, 70, 2000)
    addMealEntry(s, '2026-12-25', 'snack', food, 70, 2100)
    addMealEntry(s, '2026-12-26', 'snack', food, 70, 2200)
    const est = estimateProteinStock(s, tub, '2026-12-26')
    expect(est.currentPackRemainingG).toBe(490)
    expect(est.currentPackPct).toBe(70)
    expect(est.currentPackServingsLeft).toBe(14)
    expect(est.unopenedPacks).toBe(1)
    expect(est.lowStock).toBe(false)

    // Re-purchasing the same product auto-merges into the existing item instead of duplicating!
    const merged = saveProteinItem(s, {
      name: '피플스 프로틴 700g, 2개',
      brand: '프로틴네이션',
      flavor: '초콜릿',
      packGrams: 700,
      packCount: 1,
      servingG: 35,
      proteinPerServingG: 24.2,
      price: 25000,
    }, 3000)!
    expect(merged.id).toBe(tub.id)
    expect(proteinInventoryOf(s)).toHaveLength(1)
    expect(merged.packCount).toBe(3)
    expect(merged.totalGrams).toBe(2100)
  })

  it('normalizes flavor/brand variants, consolidates existing duplicates, and summarizes whey/soy stock weight', () => {
    // "초콜릿 풍미" vs "초콜릿" and "메이지 (Meiji)" vs "메이지" produce identical keys
    expect(proteinIdentityKey({ brand: '프로틴네이션', name: '피플스 프로틴 초콜릿 풍미', flavor: '초콜릿 풍미' }))
      .toBe(proteinIdentityKey({ brand: '프로틴네이션', name: '피플스 프로틴 초콜릿 풍미', flavor: '초콜릿' }))
    expect(proteinIdentityKey({ brand: '메이지 (Meiji)', name: '자바스 웨이 프로틴 100 말차 맛', flavor: '말차' }))
      .toBe(proteinIdentityKey({ brand: '메이지', name: '자바스 웨이 프로틴 100 말차 맛', flavor: '말차 맛' }))

    // Whey vs Soy detection
    expect(detectProteinType({ name: '자바스 웨이 프로틴 100' })).toBe('whey')
    expect(detectProteinType({ name: '마이프로틴 소이 프로틴 아이솔레이트 대두단백' })).toBe('soy')

    // Consolidate two pre-existing duplicate stock items + summarize total product weight by type
    const s: Partial<State> = {
      proteinInventory: {
        p_1: {
          id: 'p_1', name: '피플스 프로틴 초콜릿 풍미', brand: '프로틴네이션', flavor: '초콜릿 풍미',
          proteinType: 'whey', packGrams: 700, packCount: 2, totalGrams: 1400, servingG: 30, proteinPerServingG: 22,
          purchasedDate: '2026-12-26', purchasedAt: 1000, _ts: 1000,
        },
        p_2: {
          id: 'p_2', name: '피플스 프로틴 초콜릿 풍미', brand: '프로틴네이션', flavor: '초콜릿',
          proteinType: 'whey', packGrams: 700, packCount: 2, totalGrams: 1400, servingG: 35, proteinPerServingG: 24.2,
          purchasedDate: '2026-12-27', purchasedAt: 2000, _ts: 2000,
        },
        p_3: {
          id: 'p_3', name: '소이 프로틴 아이솔레이트', brand: '마이프로틴',
          packGrams: 1000, packCount: 1, totalGrams: 1000, servingG: 30, proteinPerServingG: 27,
          purchasedDate: '2026-12-27', purchasedAt: 3000, _ts: 3000,
        },
      },
    }
    expect(proteinStockSummary(s, '2026-12-27').duplicateCount).toBe(1)
    expect(consolidateDuplicateProteins(s, 4000)).toBe(1)
    expect(proteinInventoryOf(s)).toHaveLength(2)

    const sum = proteinStockSummary(s, '2026-12-27')
    expect(sum.duplicateCount).toBe(0)
    expect(sum.totalRemainingGrams).toBe(3800)
    expect(sum.byType.whey).toBe(2800)
    expect(sum.byType.soy).toBe(1000)

    // Compare tab stores each purchase independently (same product, different purchase prices)
    saveCompareItem(s, { name: '피플스 프로틴 초콜릿 풍미', totalGrams: 1400, servingG: 35, proteinPerServingG: 24.2, price: 30000, purchasedDate: '2026-12-26' }, 5000)
    saveCompareItem(s, { name: '피플스 프로틴 초콜릿 풍미', totalGrams: 1400, servingG: 35, proteinPerServingG: 24.2, price: 47630, purchasedDate: '2026-12-27' }, 6000)
    expect(proteinCompareOf(s)).toHaveLength(2)

    // Brand embedded in product name matches even when brand field is omitted
    expect(proteinIdentityKey({ brand: '베네틴', name: '베네틴 플랜트 프로틴 쉐이크 아이솔레이트 곡물맛' }))
      .toBe(proteinIdentityKey({ brand: '', name: '베네틴 플랜트 프로틴 쉐이크 아이솔레이트 곡물맛' }))

    // Manual merge combines packs/grams and re-links logged shakes
    const ms: Partial<State> = {}
    const a = saveProteinItem(ms, { name: 'A 프로틴', packGrams: 1000, packCount: 1, servingG: 30, proteinPerServingG: 24, purchasedDate: '2026-12-25', purchasedAt: 100 }, 100)!
    const b = saveProteinItem(ms, { name: 'B 프로틴', packGrams: 1000, packCount: 2, servingG: 30, proteinPerServingG: 24, purchasedDate: '2026-12-26', purchasedAt: 200 }, 200)!
    addMealEntry(ms, '2026-12-26', 'snack', proteinToFoodItem(b)!, 60, 300)
    const combined = mergeProteinItems(ms, b.id, a.id, 400)!
    expect(combined.packCount).toBe(3)
    expect(combined.totalGrams).toBe(3000)
    expect(proteinInventoryOf(ms)).toHaveLength(1)
    expect(estimateProteinStock(ms, combined, '2026-12-26').consumedGrams).toBe(60)
  })
})

describe('parseProteinText & parseProteinImage', () => {
  it('extracts name, price, weight, serving size, and protein from Korean receipt/label text', () => {
    const sample = `
      마이프로틴 임팩트 웨이 프로틴 2.5kg 초콜릿 브라우니
      결제금액 64,900원
      1회 제공량 30g
      열량 114kcal 단백질 21g 탄수화물 2.5g 지방 1.9g
    `
    const parsed = parseProteinText(sample)
    expect(parsed.name).toContain('마이프로틴')
    expect(parsed.price).toBe(64900)
    expect(parsed.totalGrams).toBe(2500)
    expect(parsed.servingG).toBe(30)
    expect(parsed.proteinPerServingG).toBe(21)
    expect(parsed.kcalPerServing).toBe(114)
    expect(parsed.carbsPerServingG).toBe(2.5)
    expect(parsed.fatPerServingG).toBe(1.9)

    // Multi-pack + lb test
    const pack = parseProteinText('옵티멈 골드스탠다드 5lb\n판매가 89,000원\n1스쿱(31g) 단백질 24g')
    expect(pack.totalGrams).toBe(2268)
    expect(pack.servingG).toBe(31)
    expect(pack.proteinPerServingG).toBe(24)
    expect(pack.price).toBe(89000)
  })

  it('calls server image parser and gracefully falls back when unconfigured', async () => {
    const fakeFile = new File([new Uint8Array([1, 2, 3])], 'receipt.jpg', { type: 'image/jpeg' })
    const okFetch = vi.fn(async () => new Response(JSON.stringify({
      mode: 'ai',
      parsed: { name: 'WPI 프로틴', totalGrams: 2000, servingG: 30, proteinPerServingG: 24, price: 59000 },
    }), { status: 200 })) as unknown as typeof fetch

    const res = await parseProteinImage(fakeFile, { fetchFn: okFetch })
    expect(res.mode).toBe('ai')
    expect(res.parsed.price).toBe(59000)

    const offlineFetch = vi.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch
    const fallback = await parseProteinImage(fakeFile, { fetchFn: offlineFetch })
    expect(fallback.mode).toBe('unconfigured')

    // Direct free Gemini BYOK mode (no backend server required)
    const geminiFetch = vi.fn(async (url: string | URL | Request) => {
      expect(String(url)).toContain('generativelanguage.googleapis.com')
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ name: '마이프로틴', totalGrams: 2500, servingG: 30, proteinPerServingG: 21, price: 62000 }) }] } }],
      }), { status: 200 })
    }) as unknown as typeof fetch
    const direct = await parseProteinImage(fakeFile, { geminiApiKey: 'AIzaTestKey', fetchFn: geminiFetch })
    expect(direct.mode).toBe('ai')
    expect(direct.parsed.name).toBe('마이프로틴')
    expect(direct.parsed.price).toBe(62000)
  })
})
