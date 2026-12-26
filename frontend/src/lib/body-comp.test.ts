import { describe, expect, it, vi } from 'vitest'
import {
  bodyCompRecordsOf, deleteBodyComp, exportBodyCompCsv, parseBodyCompCsv,
  parseBodyCompImage, upsertBodyComp, weeklyTrajectory, weightLossQuality,
} from './body-comp.ts'
import type { State } from '../types/model.ts'

describe('body-comp domain engine', () => {
  it('upserts bodyComp records, syncs S.bodyweight, and computes weight-loss quality', () => {
    const s: Partial<State> = { bodyweight: [] }
    upsertBodyComp(s, { d: '2026-11-04', weight: 115.4, bmi: 34.5, fatPct: 37.4, muscle: 39.1, fatMass: 43.2 }, 1000)
    upsertBodyComp(s, { d: '2026-12-13', weight: 104.8, bmi: 31.3, fatPct: 33.7, muscle: 37.3, fatMass: 35.3 }, 2000)

    expect(s.bodyweight).toHaveLength(2)
    expect(s.bodyweight?.[1]?.w).toBe(104.8)

    const recs = bodyCompRecordsOf(s)
    expect(recs).toHaveLength(2)

    const q = weightLossQuality(recs)!
    expect(q.weightDelta).toBe(-10.6)
    expect(q.fatMassDelta).toBe(-7.9)
    expect(q.muscleDelta).toBe(-1.8)
    expect(q.fatSharePct).toBe(74.5)
    expect(q.otherDelta).toBe(-2.7)

    const weeks = weeklyTrajectory(recs)
    expect(weeks).toHaveLength(2)
    expect(weeks[0]?.endWeight).toBe(104.8)

    deleteBodyComp(s, '2026-11-04', 3000)
    expect(s.bodyComp?.['2026-11-04']?._ts).toBe(3000)
  })

  it('parses and exports CSV cleanly', () => {
    const parsed = parseBodyCompCsv(`
      date,weight,bmi,fatPct,muscle,fatMass
      2026-12-14,104.5,31.2,33.5,37.3,35.0
      2026.12.15,104.1,31.0,33.3,37.4,34.7
    `)
    expect(parsed).toHaveLength(2)
    expect(parsed[1]?.d).toBe('2026-12-15')
    expect(parsed[1]?.muscle).toBe(37.4)

    const csv = exportBodyCompCsv(parsed.map(r => ({ ...r, _ts: 1 })))
    expect(csv).toContain('2026-12-14,104.5,31.2,33.5,37.3,35')
  })

  it('extracts Xiaomi/InBody screenshot via free Gemini API key', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'inbody.jpg', { type: 'image/jpeg' })
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ date: '2026-12-27', weight: 103.8, bmi: 30.9, fatPct: 33.0, muscle: 37.5 }) }] } }],
    }), { status: 200 })) as unknown as typeof fetch

    const res = await parseBodyCompImage(file, { geminiApiKey: 'AIzaTest', fetchFn })
    expect(res.mode).toBe('ai')
    expect(res.record?.weight).toBe(103.8)
    expect(res.record?.fatMass).toBe(34.3)
  })
})
