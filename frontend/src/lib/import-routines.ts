// Automatically extracts the most recent week's workout split from imported history
// (FitNotes, Strong, Hevy, CSV, etc.) and registers them into S.routines + S.week.
import { uid } from './format.ts'
import { shiftISO } from './nutrition/diary.ts'
import type { ISODate, Routine, RoutineSlot, State, Weekday, Workout } from '../types/model.ts'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const DAY_SHORT: Record<Weekday, string> = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' }

export interface ExtractedWeekRoutine {
  weekday: Weekday
  date: ISODate
  routine: Routine
}

export interface LatestWeekExtraction {
  from: ISODate
  to: ISODate
  items: ExtractedWeekRoutine[]
}

function weekdayOf(iso: ISODate): Weekday {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1)).getUTCDay() as Weekday
}

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b)
  if (!s.length) return 0
  return s[Math.floor(s.length / 2)]!
}

function entryToSlot(entry: Workout['entries'][number]): RoutineSlot | null {
  if (!entry?.id) return null
  const sets = Array.isArray(entry.sets) ? entry.sets : []
  const work = sets.filter(s => s && s.phase !== 'warmup' && !s.warmup)
  const use = work.length ? work : sets
  const count = Math.max(1, Math.min(12, use.length || 3))

  const repsList = use.map(s => Number(s?.r)).filter(n => Number.isFinite(n) && n > 0)
  const secList = use.map(s => Number(s?.sec)).filter(n => Number.isFinite(n) && n > 0)
  const minList = use.map(s => Number(s?.min)).filter(n => Number.isFinite(n) && n > 0)
  const speedList = use.map(s => Number(s?.speed)).filter(n => Number.isFinite(n) && n > 0)

  const slot: RoutineSlot = { id: entry.id, sets: count }
  if (repsList.length) {
    slot.reps = Math.round(median(repsList))
  } else if (minList.length) {
    slot.min = Math.max(1, Math.round(median(minList)))
    if (speedList.length) slot.speed = Math.round(median(speedList) * 10) / 10
  } else if (secList.length) {
    slot.mode = 'time'
    slot.sec = Math.round(median(secList))
  } else {
    slot.reps = 10
  }
  return slot
}

/**
 * Finds the most recent 7-day window in `workouts` and converts each distinct weekday's
 * latest session into a ready-to-schedule openGym Routine.
 */
export function extractLatestWeekRoutines(workouts: readonly Workout[] | null | undefined): LatestWeekExtraction | null {
  const valid = (Array.isArray(workouts) ? workouts : [])
    .filter(w => w && ISO.test(String(w.d || '')) && Array.isArray(w.entries) && w.entries.length > 0)
  if (!valid.length) return null

  const sorted = [...valid].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.start || 0) - (b.start || 0)))
  const to = sorted[sorted.length - 1]!.d
  const from = shiftISO(to, -6)

  const inWeek = sorted.filter(w => w.d >= from && w.d <= to)
  const byWeekday = new Map<Weekday, Workout>()
  for (const w of inWeek) {
    byWeekday.set(weekdayOf(w.d), w)
  }

  const items: ExtractedWeekRoutine[] = []
  for (const [weekday, w] of [...byWeekday.entries()].sort((a, b) => a[0] - b[0])) {
    const slots = w.entries.map(entryToSlot).filter((x): x is RoutineSlot => x !== null)
    if (!slots.length) continue
    const cleanName = typeof w.name === 'string' && w.name.trim() ? w.name.trim().slice(0, 60) : `${DAY_SHORT[weekday]} Workout`
    items.push({
      weekday,
      date: w.d,
      routine: {
        id: 'imp_' + uid(),
        name: cleanName,
        ex: slots,
      },
    })
  }

  return items.length ? { from, to, items } : null
}

/**
 * Adds extracted routines into `s.routines` (reusing identical existing routines to avoid
 * duplicates) and assigns them to `s.week[weekday]`. Mutates draft `s`.
 */
export function applyLatestWeekRoutines(
  s: Partial<State>,
  extracted: LatestWeekExtraction | null | undefined,
  now: number = Date.now(),
): { added: number; scheduled: number } {
  if (!extracted?.items?.length) return { added: 0, scheduled: 0 }
  if (!Array.isArray(s.routines)) s.routines = []
  if (!s.week || typeof s.week !== 'object') s.week = {}

  let added = 0
  let scheduled = 0

  for (const item of extracted.items) {
    const sig = item.routine.ex.map(e => e.id).join(',')
    const existing = s.routines.find(
      r => r && r.name?.trim().toLowerCase() === item.routine.name.trim().toLowerCase()
        && Array.isArray(r.ex) && r.ex.map(e => e.id).join(',') === sig,
    )
    let id: string
    if (existing) {
      id = existing.id
    } else {
      id = item.routine.id
      s.routines.push({ ...item.routine, _ts: now })
      added++
    }
    const wkKey = `${item.weekday}` as `${Weekday}`
    const cur = Array.isArray(s.week[wkKey]) ? [...s.week[wkKey]!] : []
    if (!cur.includes(id)) {
      cur.push(id)
      s.week[wkKey] = cur
      scheduled++
    }
  }

  return { added, scheduled }
}
