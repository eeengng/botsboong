import { describe, expect, it } from 'vitest'
import { BRAND_MACHINE_SPECS, MACHINE_BRANDS } from './brand-machines.ts'
import { CATALOGUE, EXIDX, isCustomEx } from './exercises.ts'
import { searchWithBrands } from './brand-search.js'

describe('8-brand commercial gym machine presets', () => {
  it('registers all 72 brand machines as built-in catalogue entries with inherited 3D media', () => {
    expect(MACHINE_BRANDS.length).toBe(8)
    expect(BRAND_MACHINE_SPECS.length).toBe(72)
    const ids = new Set<string>()
    for (const spec of BRAND_MACHINE_SPECS) {
      expect(ids.has(spec.id)).toBe(false)
      ids.add(spec.id)
      const ex = EXIDX[spec.id]
      expect(ex, `Missing ${spec.id}`).toBeTruthy()
      if (!ex) continue
      expect(isCustomEx(ex)).toBe(false)
      expect(ex.img).toBeTruthy()
      expect(ex.gif).toBeTruthy()
      expect(ex.bp).toBeTruthy()
      expect(ex.brandId).toBe(spec.brandId)
    }
  })

  it('finds brand machines by Korean and English brand queries', () => {
    const emptyS = {}
    const krHits = searchWithBrands(CATALOGUE, emptyS, '뉴텍')
    expect(krHits.filter(e => e.brandId === 'newtech').length).toBe(9)

    const gym80Hits = searchWithBrands(CATALOGUE, emptyS, '짐80')
    expect(gym80Hits.filter(e => e.brandId === 'gym80').length).toBe(9)

    const enHits = searchWithBrands(CATALOGUE, emptyS, 'panatta')
    expect(enHits.filter(e => e.brandId === 'panatta').length).toBe(9)

    const comboHits = searchWithBrands(CATALOGUE, emptyS, '싸이벡스 인클라인')
    expect(comboHits.some(e => e.id === 'bm-cybex-incline-press')).toBe(true)
  })
})
