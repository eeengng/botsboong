import { describe, expect, it } from 'vitest'
import {
  computeSleepScore, deleteSleepRecord, fmtSleepDuration, importHcSleepSessions,
  sleepDailyTotals, sleepRecordsOf, sleepSummaryStats,
} from './sleep.ts'

describe('sleep (Health Connect importer, daily totals, stages, and debt)', () => {
  it('imports Health Sync sleep sessions with full stages, deduplicates, and separates naps', () => {
    const s: Record<string, unknown> = {}
    const sample = [
      {
        id: 's1',
        origin: 'nl.appyhapps.healthsync',
        start: 1798564267000,
        end: 1798579927000,
        durationMin: 261,
        deepMin: 55,
        remMin: 36,
        lightMin: 162,
        awakeMin: 8,
        sleepingMin: 0,
        outOfBedMin: 0,
      },
      {
        id: 's2',
        origin: 'nl.appyhapps.healthsync',
        start: 1798599626000,
        end: 1798609106000,
        durationMin: 158,
        deepMin: 23,
        remMin: 0,
        lightMin: 117,
        awakeMin: 18,
        sleepingMin: 0,
        outOfBedMin: 0,
      },
    ]

    const first = importHcSleepSessions(s, sample)
    expect(first.added).toBe(2)
    expect(sleepRecordsOf(s)).toHaveLength(2)

    // Re-importing same hcIds updates without duplicating
    const second = importHcSleepSessions(s, sample)
    expect(second.added).toBe(0)
    expect(second.updated).toBe(2)
    expect(sleepRecordsOf(s)).toHaveLength(2)

    const daily = sleepDailyTotals(sleepRecordsOf(s))
    expect(daily).toHaveLength(1)
    expect(daily[0]!.totalAsleepMin).toBe(393) // 253 + 140
    expect(daily[0]!.deepMin).toBe(78)
    expect(daily[0]!.remMin).toBe(36)
    expect(daily[0]!.napMin).toBe(140)

    const stats = sleepSummaryStats(sleepRecordsOf(s), 450, 7)
    expect(stats?.avgAsleepMin).toBe(393)
    expect(stats?.weeklyDebtMin).toBe(-57)
    expect(fmtSleepDuration(393)).toBe('6h 33m')

    const sc = computeSleepScore(daily[0]!, 450)
    expect(sc.score).toBeGreaterThanOrEqual(70)
    expect(sc.score).toBeLessThanOrEqual(100)
    expect(sc.adviceKeys.length).toBeGreaterThanOrEqual(1)

    deleteSleepRecord(s, sleepRecordsOf(s)[0]!.id)
    expect(sleepRecordsOf(s)).toHaveLength(1)
  })
})
