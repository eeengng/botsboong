// Health Connect cardio session bridge & deduplication helpers (lib/cardio-hc.ts).
// Verified against real Galaxy Fit -> Samsung Health -> Health Connect output.
import type { SetRow, State } from '../types/model.ts'

export interface HcCardioSession {
  id: string
  exerciseType: number
  sport: string
  start: number
  end: number
  durationMin: number
  title?: string
  origin?: string
  hrSamples?: number
  hrAvg?: number
  hrMax?: number
  hrZones?: number[]
  distanceKm?: number
  speedSamples?: number
  speedAvgKmh?: number
  speedMaxKmh?: number
  cadenceSamples?: number
  cadenceAvgSpm?: number
  stepsTotal?: number
  stepsPerMin?: number
  totalKcal?: number
  activeKcal?: number
}

const HC_EXERCISE_NAMES: Record<number, string> = {
  57: 'Treadmill running',
  56: 'Running',
  8: 'Cycling',
  9: 'Indoor cycling',
  25: 'Elliptical',
  54: 'Rowing machine',
  69: 'Stair climber',
  79: 'Walking',
  37: 'Hiking',
  73: 'Swimming',
}

export function hcSessionLabel(sess: HcCardioSession): string {
  if (sess.title && sess.title.trim()) return sess.title.trim()
  return HC_EXERCISE_NAMES[sess.exerciseType] || sess.sport || 'Cardio'
}

/** Collects all Health Connect session IDs already linked to any workout or active session. */
export function linkedHcSessionIds(S: Partial<State> | null | undefined): Set<string> {
  const out = new Set<string>()
  const scan = (entries?: { sets?: SetRow[] }[]) => {
    for (const e of Array.isArray(entries) ? entries : []) {
      for (const st of Array.isArray(e?.sets) ? e.sets : []) {
        if (st?.hcSessionId) out.add(String(st.hcSessionId))
      }
    }
  }
  scan((S?.active as { entries?: { sets?: SetRow[] }[] } | null)?.entries)
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    scan((w as { entries?: { sets?: SetRow[] }[] })?.entries)
  }
  return out
}

/** Applies a Health Connect cardio session onto a SetRow without losing existing fields. */
export function applyHcSessionToSet(base: SetRow, sess: HcCardioSession): SetRow {
  const cadence = sess.cadenceAvgSpm && sess.cadenceAvgSpm > 0
    ? sess.cadenceAvgSpm
    : (sess.stepsPerMin && sess.stepsPerMin > 0 ? sess.stepsPerMin : undefined)
  const kcal = sess.totalKcal && sess.totalKcal > 0
    ? sess.totalKcal
    : (sess.activeKcal && sess.activeKcal > 0 ? sess.activeKcal : undefined)
  const speed = sess.speedAvgKmh && sess.speedAvgKmh > 0
    ? sess.speedAvgKmh
    : (sess.distanceKm && sess.durationMin > 0 ? Math.round((sess.distanceKm / (sess.durationMin / 60)) * 10) / 10 : base.speed)

  return {
    ...base,
    min: Math.round(sess.durationMin * 10) / 10,
    ...(sess.distanceKm != null && sess.distanceKm > 0 ? { km: sess.distanceKm } : {}),
    ...(speed != null && speed > 0 ? { speed } : {}),
    ...(sess.speedMaxKmh != null && sess.speedMaxKmh > 0 ? { speedMax: sess.speedMaxKmh } : {}),
    ...(sess.hrAvg != null && sess.hrAvg > 0 ? { hrAvg: sess.hrAvg } : {}),
    ...(sess.hrMax != null && sess.hrMax > 0 ? { hrMax: sess.hrMax } : {}),
    ...(Array.isArray(sess.hrZones) && sess.hrZones.length === 5 ? { hrZones: sess.hrZones } : {}),
    ...(cadence != null ? { cadence } : {}),
    ...(sess.stepsTotal != null && sess.stepsTotal > 0 ? { steps: sess.stepsTotal } : {}),
    ...(kcal != null ? { kcal } : {}),
    hcSessionId: sess.id,
    done: true,
  }
}

/** Requests Health Connect cardio read permissions and fetches external sessions from the last `hoursBack` hours. */
export async function fetchHcCardioSessions(hoursBack: number = 48): Promise<{
  sessions: HcCardioSession[]
  granted: Record<string, boolean>
}> {
  const { registerPlugin } = await import('@capacitor/core')
  const HC = registerPlugin<{
    requestPermissions: (opts: { read: string[]; write: string[] }) => Promise<unknown>
    readCardioSessions: (opts: { since: number }) => Promise<{ sessions?: HcCardioSession[]; granted?: Record<string, boolean> }>
  }>('HealthConnect')
  await HC.requestPermissions({
    read: ['exercise', 'heartRate', 'distance', 'speed', 'steps', 'totalCalories', 'activeCalories'],
    write: [],
  })
  const res = await HC.readCardioSessions({ since: Date.now() - hoursBack * 3600 * 1000 })
  const sessions = Array.isArray(res?.sessions)
    ? [...res.sessions].sort((a, b) => (b.start || 0) - (a.start || 0))
    : []
  return { sessions, granted: res?.granted || {} }
}
