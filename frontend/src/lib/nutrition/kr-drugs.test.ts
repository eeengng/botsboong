import { describe, expect, it } from 'vitest'
import { krDrugHitToDraft, searchKrCoreDrugs, searchKrDrugs } from './kr-drugs.ts'

describe('kr-drugs (Korean MFDS Drug DB & built-in oral medication presets)', () => {
  it('finds Finawin and other common oral medications with 0ms offline presets', () => {
    const hits = searchKrCoreDrugs('피나윈')
    expect(hits.length).toBeGreaterThanOrEqual(1)
    expect(hits[0]?.name).toContain('피나윈')
    const draft = krDrugHitToDraft(hits[0]!)
    expect(draft.category).toBe('medicine')
    expect(draft.servingCount).toBe(1)
    expect(draft.countPerBottle).toBe(30)
  })

  it('merges MFDS live API responses with presets when an API key is provided', async () => {
    const mockFetch: typeof fetch = async () => new Response(
      JSON.stringify({
        body: {
          items: [
            { ITEM_SEQ: '201200001', ITEM_NAME: '피나윈정 1밀리그램', ENTP_NAME: 'JW중외신약', ITEM_INGR_NAME: '피나스테리드' },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
    const res = await searchKrDrugs('피나윈', { mfdsApiKey: 'test-key', fetchFn: mockFetch })
    expect(res.usedApi).toBe(true)
    expect(res.hits.some(h => h.name.includes('피나윈정 1밀리그램'))).toBe(true)
  })
})
