// Sleep tracking data model, Health Connect (Health Sync / Samsung Health) importer,
// daily aggregation (main sleep + naps), sleep stage breakdown, and 7-day summary stats.
import { isoOf } from './format.ts'

export interface SleepRecord {
  id: string
  d: string              // local wake-up date YYYY-MM-DD
  start: number          // epoch ms
  end: number            // epoch ms
  durationMin: number    // total time in bed
  asleepMin: number      // actual sleep (excluding awake/outOfBed)
  deepMin: number
  remMin: number
  lightMin: number
  awakeMin: number
  efficiencyPct: number  // 0..100
  isNap?: boolean
  source: 'hc' | 'manual'
  hcId?: string
  origin?: string
  note?: string
}

export interface RawHcSleepSession {
  id?: string
  origin?: string
  start: number
  end: number
  durationMin?: number
  stageCount?: number
  deepMin?: number
  remMin?: number
  lightMin?: number
  awakeMin?: number
  sleepingMin?: number
  outOfBedMin?: number
  unknownMin?: number
}

export interface DailySleepSummary {
  d: string
  totalAsleepMin: number
  totalDurationMin: number
  deepMin: number
  remMin: number
  lightMin: number
  awakeMin: number
  efficiencyPct: number
  sessions: SleepRecord[]
  mainSession: SleepRecord
  napMin: number
}

export const DEFAULT_SLEEP_GOAL_MIN = 450 // 7h 30m

const round1 = (n: number) => Math.round(n * 10) / 10
const posNum = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function sleepGoalMinOf(S: Record<string, unknown> | null | undefined): number {
  const g = Number((S as { sleepGoalMin?: unknown } | null)?.sleepGoalMin)
  return Number.isFinite(g) && g >= 180 && g <= 720 ? Math.round(g) : DEFAULT_SLEEP_GOAL_MIN
}

export function setSleepGoalMin(S: Record<string, unknown>, min: number): void {
  const clamped = Math.max(180, Math.min(720, Math.round(Number(min) || DEFAULT_SLEEP_GOAL_MIN)))
  S.sleepGoalMin = clamped
}

export function sleepRecordsOf(S: Record<string, unknown> | null | undefined): SleepRecord[] {
  const raw = (S as { sleepSessions?: unknown } | null)?.sleepSessions
  if (!Array.isArray(raw)) return []
  return (raw as SleepRecord[])
    .filter(r => r && typeof r.d === 'string' && r.end > r.start)
    .sort((a, b) => a.start - b.start)
}

export function normalizeSleepRecord(input: Partial<SleepRecord> & { start: number; end: number }): SleepRecord | null {
  const start = Number(input.start)
  const end = Number(input.end)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  const durationMin = Math.max(1, round1((end - start) / 60000))
  const deepMin = round1(posNum(input.deepMin))
  const remMin = round1(posNum(input.remMin))
  const lightMin = round1(posNum(input.lightMin))
  const awakeMin = round1(posNum(input.awakeMin))
  const stageAsleep = deepMin + remMin + lightMin
  const asleepMin = input.asleepMin != null && Number(input.asleepMin) > 0
    ? round1(Math.min(durationMin, Number(input.asleepMin)))
    : stageAsleep > 0
      ? round1(Math.min(durationMin, stageAsleep))
      : round1(Math.max(1, durationMin - awakeMin))
  const efficiencyPct = Math.max(0, Math.min(100, Math.round((asleepMin / durationMin) * 100)))
  const endDate = new Date(end)
  const d = input.d && /^\d{4}-\d{2}-\d{2}$/.test(input.d) ? input.d : isoOf(endDate)
  const wakeHour = endDate.getHours()
  const isNap = input.isNap !== undefined
    ? Boolean(input.isNap)
    : (durationMin < 210 && wakeHour >= 12 && wakeHour <= 21)

  return {
    id: input.id || 'slp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    d,
    start,
    end,
    durationMin,
    asleepMin,
    deepMin,
    remMin,
    lightMin,
    awakeMin,
    efficiencyPct,
    ...(isNap ? { isNap: true } : {}),
    source: input.source === 'hc' ? 'hc' : 'manual',
    ...(input.hcId ? { hcId: String(input.hcId) } : {}),
    ...(input.origin ? { origin: String(input.origin) } : {}),
    ...(input.note ? { note: String(input.note).trim().slice(0, 160) } : {}),
  }
}

export function upsertSleepRecord(S: Record<string, unknown>, input: Partial<SleepRecord> & { start: number; end: number }): SleepRecord | null {
  const rec = normalizeSleepRecord(input)
  if (!rec) return null
  const list = Array.isArray(S.sleepSessions) ? [...(S.sleepSessions as SleepRecord[])] : []
  const idx = list.findIndex(x =>
    x.id === rec.id
    || (rec.hcId && x.hcId === rec.hcId)
    || (Math.abs(x.start - rec.start) < 600_000 && Math.abs(x.end - rec.end) < 600_000),
  )
  if (idx >= 0) {
    const existing = list[idx]
    list[idx] = { ...rec, id: existing?.id || rec.id }
  } else {
    list.push(rec)
  }
  list.sort((a, b) => a.start - b.start)
  S.sleepSessions = list.slice(-365)
  return rec
}

export function deleteSleepRecord(S: Record<string, unknown>, id: string): void {
  if (!Array.isArray(S.sleepSessions)) return
  S.sleepSessions = (S.sleepSessions as SleepRecord[]).filter(x => x.id !== id)
}

/** Imports raw Health Connect SleepSessionRecords into S.sleepSessions with deduplication. */
export function importHcSleepSessions(
  S: Record<string, unknown>,
  rawSessions: RawHcSleepSession[],
): { added: number; updated: number; total: number } {
  if (!Array.isArray(rawSessions) || !rawSessions.length) return { added: 0, updated: 0, total: 0 }
  const before = new Map<string, SleepRecord>()
  for (const r of sleepRecordsOf(S)) {
    if (r.hcId) before.set(r.hcId, r)
  }
  let added = 0
  let updated = 0
  for (const raw of rawSessions) {
    if (!raw || !Number.isFinite(raw.start) || !Number.isFinite(raw.end) || raw.end <= raw.start) continue
    const deep = posNum(raw.deepMin)
    const rem = posNum(raw.remMin)
    const light = posNum(raw.lightMin)
    const awake = posNum(raw.awakeMin)
    const sleeping = posNum(raw.sleepingMin)
    const outOfBed = posNum(raw.outOfBedMin)
    const dur = Math.max(1, round1((raw.end - raw.start) / 60000))
    const stageAsleep = deep + rem + light + sleeping
    const asleep = stageAsleep > 0 ? Math.min(dur, stageAsleep) : Math.max(1, dur - awake - outOfBed)

    const existed = raw.id ? before.has(raw.id) : false
    const saved = upsertSleepRecord(S, {
      start: raw.start,
      end: raw.end,
      durationMin: dur,
      asleepMin: round1(asleep),
      deepMin: round1(deep),
      remMin: round1(rem),
      lightMin: round1(light),
      awakeMin: round1(awake + outOfBed),
      source: 'hc',
      ...(raw.id ? { hcId: raw.id } : {}),
      ...(raw.origin ? { origin: raw.origin } : {}),
    })
    if (saved) {
      if (existed) updated++
      else added++
    }
  }
  return { added, updated, total: added + updated }
}

/** Groups sleep records by wake-up date, keeping both main sleep and daytime naps. */
export function sleepDailyTotals(records: SleepRecord[]): DailySleepSummary[] {
  const map = new Map<string, SleepRecord[]>()
  for (const r of records) {
    const arr = map.get(r.d) || []
    arr.push(r)
    map.set(r.d, arr)
  }
  const out: DailySleepSummary[] = []
  for (const [d, list] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const sorted = [...list].sort((a, b) => b.asleepMin - a.asleepMin)
    const mainSession = sorted[0]!
    let totalAsleepMin = 0
    let totalDurationMin = 0
    let deepMin = 0
    let remMin = 0
    let lightMin = 0
    let awakeMin = 0
    let napMin = 0
    for (const r of list) {
      totalAsleepMin += r.asleepMin
      totalDurationMin += r.durationMin
      deepMin += r.deepMin
      remMin += r.remMin
      lightMin += r.lightMin
      awakeMin += r.awakeMin
      if (r.isNap || (list.length > 1 && r.id !== mainSession.id)) napMin += r.asleepMin
    }
    out.push({
      d,
      totalAsleepMin: round1(totalAsleepMin),
      totalDurationMin: round1(totalDurationMin),
      deepMin: round1(deepMin),
      remMin: round1(remMin),
      lightMin: round1(lightMin),
      awakeMin: round1(awakeMin),
      efficiencyPct: totalDurationMin > 0 ? Math.min(100, Math.round((totalAsleepMin / totalDurationMin) * 100)) : 0,
      sessions: [...list].sort((a, b) => a.start - b.start),
      mainSession,
      napMin: round1(napMin),
    })
  }
  return out
}

export function fmtSleepDuration(min: number): string {
  const m = Math.max(0, Math.round(min || 0))
  const h = Math.floor(m / 60)
  const rem = m % 60
  if (h <= 0) return `${rem}m`
  if (rem === 0) return `${h}h`
  return `${h}h ${rem}m`
}

export function fmtClock(epochMs: number): string {
  const dt = new Date(epochMs)
  const hh = String(dt.getHours()).padStart(2, '0')
  const mm = String(dt.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function sleepSummaryStats(records: SleepRecord[], goalMin: number = DEFAULT_SLEEP_GOAL_MIN, days: number = 7) {
  const daily = sleepDailyTotals(records).slice(-days)
  if (!daily.length) return null
  const n = daily.length
  const avgAsleepMin = Math.round(daily.reduce((a, x) => a + x.totalAsleepMin, 0) / n)
  const avgEfficiencyPct = Math.round(daily.reduce((a, x) => a + x.efficiencyPct, 0) / n)
  const stageTotal = daily.reduce((a, x) => a + x.deepMin + x.remMin + x.lightMin, 0)
  const deepRemTotal = daily.reduce((a, x) => a + x.deepMin + x.remMin, 0)
  const avgDeepRemPct = stageTotal > 0 ? Math.round((deepRemTotal / stageTotal) * 100) : null
  const weeklyDebtMin = Math.round(daily.reduce((a, x) => a + (x.totalAsleepMin - goalMin), 0))
  return {
    days: n,
    avgAsleepMin,
    avgEfficiencyPct,
    avgDeepRemPct,
    weeklyDebtMin, // negative = sleep debt, positive = surplus
  }
}

export interface SleepScoreResult {
  score: number
  grade: 'excellent' | 'good' | 'fair' | 'poor'
  deepPct: number | null
  remPct: number | null
  adviceKeys: Array<{ key: string; args?: string[] }>
}

/**
 * Computes an intuitive 0-100 sleep score and actionable advice based on BJSM (2021)
 * & AASM benchmarks: duration vs goal (45), sleep efficiency (25), Deep+REM stages (30).
 */
export function computeSleepScore(
  day: Pick<DailySleepSummary, 'totalAsleepMin' | 'efficiencyPct' | 'deepMin' | 'remMin' | 'lightMin' | 'awakeMin'>,
  goalMin: number = DEFAULT_SLEEP_GOAL_MIN,
): SleepScoreResult {
  const asleep = Math.max(0, day.totalAsleepMin || 0)
  const eff = Math.max(0, Math.min(100, day.efficiencyPct || 0))
  const durRatio = Math.min(1, asleep / Math.max(180, goalMin || DEFAULT_SLEEP_GOAL_MIN))
  const durPts = durRatio * 45
  const effPts = Math.max(0, Math.min(25, ((eff - 65) / 27) * 25))

  const stageAsleep = (day.deepMin || 0) + (day.remMin || 0) + (day.lightMin || 0)
  let deepPct: number | null = null
  let remPct: number | null = null
  let score = 0

  if (stageAsleep > 0) {
    deepPct = Math.round(((day.deepMin || 0) / stageAsleep) * 100)
    remPct = Math.round(((day.remMin || 0) / stageAsleep) * 100)
    // Optimal Deep >= 15% (15 pts), Optimal REM >= 20% (15 pts)
    const deepPts = Math.min(15, (deepPct / 15) * 15)
    const remPts = Math.min(15, (remPct / 20) * 15)
    score = Math.round(Math.max(0, Math.min(100, durPts + effPts + deepPts + remPts)))
  } else {
    // No stage breakdown available: rescale duration + efficiency (70 pts) to 100
    score = Math.round(Math.max(0, Math.min(100, ((durPts + effPts) / 70) * 100)))
  }

  const grade: SleepScoreResult['grade'] =
    score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= 55 ? 'fair' : 'poor'

  const adviceKeys: Array<{ key: string; args?: string[] }> = []
  const deficitMin = Math.round(goalMin - asleep)
  if (deficitMin >= 45) {
    adviceKeys.push({
      key: 'You slept {0} less than your goal. Try going to bed 30–45 min earlier tonight and avoid excessive training volume.',
      args: [fmtSleepDuration(deficitMin)],
    })
  }
  if (eff < 85 && (day.awakeMin || 0) >= 20) {
    adviceKeys.push({
      key: 'Frequent awakenings ({0} awake) lowered efficiency. Cut caffeine 6–8h before bed and keep your room cool and dark.',
      args: [fmtSleepDuration(day.awakeMin)],
    })
  }
  if (deepPct != null && deepPct < 12) {
    adviceKeys.push({
      key: 'Deep sleep share is low ({0}%). Avoid heavy meals, alcohol, or intense workouts within 2h of bedtime.',
      args: [String(deepPct)],
    })
  }
  if (remPct != null && remPct < 15) {
    adviceKeys.push({
      key: 'REM sleep share is low ({0}%). REM concentrates in the final hours of sleep — aim for a consistent wake time and longer total sleep.',
      args: [String(remPct)],
    })
  }
  if (!adviceKeys.length) {
    adviceKeys.push({
      key: 'Great balance of duration, efficiency, and deep/REM sleep! You are well recovered for heavy training today.',
    })
  }

  return { score, grade, deepPct, remPct, adviceKeys: adviceKeys.slice(0, 2) }
}
