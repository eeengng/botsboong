import { describe, expect, it } from 'vitest'
import { applyLatestWeekRoutines, extractLatestWeekRoutines } from './import-routines.ts'
import type { State, Workout } from '../types/model.ts'

const sampleWorkouts: Workout[] = [
  // Older week (should be ignored)
  { id: 'old1', d: '2026-12-01', name: 'Old Push', entries: [{ id: 'bench', sets: [{ w: 60, r: 10, done: true }] }] },
  // Most recent 7-day window (2026-12-20 .. 2026-12-26)
  {
    id: 'w1',
    d: '2026-12-21', // Monday (1)
    name: 'Push Day',
    entries: [
      { id: 'bench', sets: [{ w: 40, r: 10, warmup: true }, { w: 80, r: 8, done: true }, { w: 80, r: 8, done: true }, { w: 80, r: 6, done: true }] },
      { id: 'ohp', sets: [{ w: 50, r: 10, done: true }, { w: 50, r: 10, done: true }] },
    ],
  },
  {
    id: 'w2',
    d: '2026-12-23', // Wednesday (3)
    name: 'Pull Day',
    entries: [{ id: 'row', sets: [{ w: 70, r: 10, done: true }, { w: 70, r: 10, done: true }, { w: 70, r: 10, done: true }] }],
  },
  {
    id: 'w3',
    d: '2026-12-25', // Friday (5)
    name: 'Leg Day',
    entries: [{ id: 'squat', sets: [{ w: 100, r: 5, done: true }, { w: 100, r: 5, done: true }, { w: 100, r: 5, done: true }] }],
  },
]

describe('import-routines (auto-extract latest week)', () => {
  it('extracts only the most recent 7-day window and maps sets/reps excluding warmups', () => {
    const ext = extractLatestWeekRoutines(sampleWorkouts)!
    expect(ext.to).toBe('2026-12-25')
    expect(ext.from).toBe('2026-12-19')
    expect(ext.items.map(i => i.weekday)).toEqual([1, 3, 5])
    expect(ext.items[0]?.routine.name).toBe('Push Day')
    expect(ext.items[0]?.routine.ex[0]).toEqual({ id: 'bench', sets: 3, reps: 8 })
    expect(ext.items[0]?.routine.ex[1]).toEqual({ id: 'ohp', sets: 2, reps: 10 })

    const s: Partial<State> = { routines: [], week: {} }
    const res = applyLatestWeekRoutines(s, ext, 1000)
    expect(res).toEqual({ added: 3, scheduled: 3 })
    expect(s.routines).toHaveLength(3)
    expect(s.week?.['1']).toHaveLength(1)
    expect(s.week?.['3']).toHaveLength(1)
    expect(s.week?.['5']).toHaveLength(1)

    // Re-applying the same extraction is idempotent (no duplicates).
    const res2 = applyLatestWeekRoutines(s, ext, 2000)
    expect(res2).toEqual({ added: 0, scheduled: 0 })
    expect(s.routines).toHaveLength(3)
  })
})
