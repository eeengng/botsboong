import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_EVIDENCE_PACK, detectPossibleTruncation, refreshEvidencePack, selectEvidenceForCoach,
} from './coach-evidence.ts'

describe('coach-evidence (curated clinical & coaching reference pack)', () => {
  it('selects only 1-2 relevant domains and enforces citation + anti-hallucination rules', () => {
    const cut = selectEvidenceForCoach(
      { nutritionDays: { '2026-12-30': {} }, medications: [{ id: 'm1', name: 'Mounjaro' }] },
      'ask',
      '마운자로 맞으면서 감량 중인데 단백질 얼마나 먹어야 근손실 안 나?',
    )
    expect(cut.packVersion).toBe(DEFAULT_EVIDENCE_PACK.version)
    expect(cut.domainIds.length).toBeLessThanOrEqual(2)
    expect(cut.domainIds).toContain('nutrition')
    expect(cut.domainIds).toContain('supplements_glp1')
    expect(cut.blockText).toContain('STRICT GROUNDING & ANTI-HALLUCINATION RULES')
    expect(cut.blockText).toContain('[출처:')
    expect(cut.blockText).toContain('Prado et al.')

    const cardio = selectEvidenceForCoach({}, 'ask', '유산소 심박 존 4가 너무 높으면 근비대에 방해돼?')
    expect(cardio.domainIds).toContain('cardio_recovery')
    expect(cardio.blockText).toContain('Schumann et al.')
  })

  it('detects possible output token truncation', () => {
    expect(detectPossibleTruncation('정상적으로 끝난 답변입니다.', 4000)).toBe(false)
    expect(detectPossibleTruncation('출력 토큰 제한으로 일부 내용이 요약되었습니다.', 4000)).toBe(true)
    expect(detectPossibleTruncation('a'.repeat(400) + ',', 4000)).toBe(true)
    expect(detectPossibleTruncation('가'.repeat(1000), 500)).toBe(true)
  })

  it('supports remote zero-rebuild refresh from GitHub Raw', async () => {
    const fetchCurrent = vi.fn(async () => new Response(JSON.stringify(DEFAULT_EVIDENCE_PACK), { status: 200 })) as unknown as typeof fetch
    const res1 = await refreshEvidencePack({ force: true, fetchFn: fetchCurrent })
    expect(res1.status).toBe('current')

    const newer = { ...DEFAULT_EVIDENCE_PACK, version: '2027.07', updatedAt: '2027-07-01' }
    const fetchNewer = vi.fn(async () => new Response(JSON.stringify(newer), { status: 200 })) as unknown as typeof fetch
    const res2 = await refreshEvidencePack({ force: true, fetchFn: fetchNewer })
    expect(res2.status).toBe('updated')
    expect(res2.version).toBe('2027.07')
  })
})
