import { describe, expect, it } from 'vitest'
import { parseSharedProductText, previewProteinRank, previewSupplementRank } from './share-import.ts'

describe('share-import (0-token shopping link parser & live rank preview)', () => {
  it('parses Coupang protein share text and auto-classifies as protein', () => {
    const d = parseSharedProductText(
      '쿠팡을 추천합니다!\n옵티멈 골드스탠다드 웨이 프로틴 2.27kg 1개 89,900원\nhttps://link.coupang.com/a/abc123',
    )
    expect(d.kind).toBe('protein')
    expect(d.url).toBe('https://link.coupang.com/a/abc123')
    expect(d.price).toBe(89900)
    expect(d.packGrams).toBe(2270)
    expect(d.proteinType).toBe('whey')
  })

  it('parses iHerb / Coupang supplement share text and detects category & tablet count', () => {
    const d = parseSharedProductText(
      'Life Extension 투 퍼 데이 태블릿 60정 2개 22,800원 https://kr.iherb.com/pr/life-extension-two-per-day/86453',
    )
    expect(d.kind).toBe('supplement')
    expect(d.countPerBottle).toBe(60)
    expect(d.packCount).toBe(2)
    expect(d.price).toBe(22800)
    expect(d.supplementCategory).toBe('multivitamin')
  })

  it('computes live protein & supplement rank against existing comparisons', () => {
    const S = {
      proteinCompare: {
        c1: { id: 'c1', name: 'A', totalGrams: 1000, servingG: 30, proteinPerServingG: 24, price: 32000, _ts: 1 }, // 800원/20g
        c2: { id: 'c2', name: 'B', totalGrams: 1000, servingG: 30, proteinPerServingG: 24, price: 48000, _ts: 1 }, // 1200원/20g
      },
      supplementCompare: {
        s1: { id: 's1', name: 'O1', category: 'omega3' as const, totalCount: 120, servingCount: 1, primaryActiveAmount: 1000, price: 36000, _ts: 1 }, // 300원
      },
    }
    const pRank = previewProteinRank(S, { totalGrams: 1000, servingG: 30, proteinPerServingG: 24, price: 40000 }) // 1000원/20g -> #2 / 3
    expect(pRank.rank).toBe(2)
    expect(pRank.total).toBe(3)

    const sRank = previewSupplementRank(S, { category: 'omega3', totalCount: 120, servingCount: 1, primaryActiveAmount: 1000, price: 24000 }) // 200원 -> #1 / 2
    expect(sRank.rank).toBe(1)
    expect(sRank.total).toBe(2)
    expect(sRank.doseCost).toBe(200)
  })

  it('computes probiotic 10B CFU active unit cost separately from personal dose cost', () => {
    // Jarro-Dophilus EPS 10 Billion CFU: 120 caps x 2 bottles = 240 caps, label serving = 2 caps, my dose = 1 cap, 47,260 KRW
    const r = previewSupplementRank({}, {
      category: 'probiotic',
      name: 'Jarro-Dophilus EPS 10 Billion CFU',
      totalCount: 240,
      labelServingCount: 2,
      servingCount: 1,
      primaryActiveAmount: 10,
      price: 47260,
    })
    expect(r.unitCost).toBe(394) // 47260 / 120 label servings (each 10B CFU)
    expect(r.doseCost).toBe(197) // 47260 / 240 personal doses (1 cap each)
  })
})
