// GLP-1 & interval medication schedule tracker (e.g. Mounjaro, Wegovy, custom):
// titration dose presets, 7-day cycle with delayed-dose recalculation,
// injection site rotation, pen stock tracking, and BodyComp chart overlay markers.
import { todayISO, uid } from '../format.ts'
import type { InjectionSite, ISODate, MedicationDoseLog, MedicationItem, State } from '../../types/model.ts'

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/

export interface MedicationPresetMeta {
  key: 'mounjaro' | 'wegovy' | 'custom'
  label: string
  doses: readonly number[]
  defaultInterval: number
  defaultDosesPerPen: number
}

export const MEDICATION_PRESETS: readonly MedicationPresetMeta[] = [
  { key: 'mounjaro', label: 'Mounjaro (Tirzepatide)', doses: [2.5, 5, 7.5, 10, 12.5, 15], defaultInterval: 7, defaultDosesPerPen: 4 },
  { key: 'wegovy', label: 'Wegovy (Semaglutide)', doses: [0.25, 0.5, 1.0, 1.7, 2.4], defaultInterval: 7, defaultDosesPerPen: 4 },
  { key: 'custom', label: 'Custom medication', doses: [], defaultInterval: 7, defaultDosesPerPen: 4 },
]

export const INJECTION_SITES: readonly { key: InjectionSite; label: string }[] = [
  { key: 'abdomen_l', label: 'Abdomen (L)' },
  { key: 'abdomen_r', label: 'Abdomen (R)' },
  { key: 'thigh_l', label: 'Thigh (L)' },
  { key: 'thigh_r', label: 'Thigh (R)' },
  { key: 'arm_l', label: 'Upper arm (L)' },
  { key: 'arm_r', label: 'Upper arm (R)' },
]

export const MED_CONDITION_TAGS: readonly { key: string; label: string }[] = [
  { key: 'good', label: 'Feeling good' },
  { key: 'strong_suppression', label: 'Strong appetite control' },
  { key: 'nausea', label: 'Mild nausea' },
  { key: 'fatigue', label: 'Fatigue' },
  { key: 'gi', label: 'GI discomfort' },
]

function addDaysISO(iso: ISODate, days: number): ISODate {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days))
  return dt.toISOString().slice(0, 10)
}

function diffDaysISO(fromIso: ISODate, toIso: ISODate): number {
  const a = Date.parse(fromIso + 'T12:00:00Z')
  const b = Date.parse(toIso + 'T12:00:00Z')
  return Math.round((b - a) / 86400000)
}

export function medicationsOf(S: Partial<State> | null | undefined): MedicationItem[] {
  if (!isMap(S?.medications)) return []
  return Object.values(S.medications)
    .filter((x): x is MedicationItem => !!x && typeof x === 'object' && !!x.name && !x.archived)
    .sort((a, b) => (b._ts || 0) - (a._ts || 0))
}

export function medicationLogsOf(S: Partial<State> | null | undefined, medId?: string): MedicationDoseLog[] {
  if (!isMap(S?.medicationLogs)) return []
  return Object.values(S.medicationLogs)
    .filter((x): x is MedicationDoseLog => !!x && typeof x === 'object' && ISO.test(String(x.d || '')) && (!medId || x.medId === medId))
    .sort((a, b) => (String(a.d) < String(b.d) ? 1 : String(a.d) > String(b.d) ? -1 : (b._ts || 0) - (a._ts || 0)))
}

export function saveMedication(
  s: Partial<State>,
  input: Omit<MedicationItem, 'id' | '_ts'> & { id?: string },
  now: number = Date.now(),
): MedicationItem | null {
  const name = String(input.name || '').trim().slice(0, 80)
  if (!name) return null
  if (!isMap(s.medications)) s.medications = {}
  const id = input.id || 'med:' + uid()
  const prev = input.id ? s.medications[id] : undefined
  const item: MedicationItem = {
    ...(prev || {}),
    id,
    name,
    preset: input.preset || prev?.preset || 'custom',
    currentDoseMg: Math.max(0.05, Number(input.currentDoseMg) || 2.5),
    intervalDays: Math.max(1, Math.min(90, Math.round(Number(input.intervalDays) || 7))),
    ...(input.reminderTime ? { reminderTime: String(input.reminderTime).trim().slice(0, 5) } : {}),
    remainingDoses: Math.max(0, Math.round(Number(input.remainingDoses ?? prev?.remainingDoses ?? 4))),
    dosesPerPen: Math.max(1, Math.round(Number(input.dosesPerPen ?? prev?.dosesPerPen ?? 4))),
    ...(Number(input.pricePerPen) > 0 ? { pricePerPen: Math.round(Number(input.pricePerPen)) } : {}),
    archived: false,
    _ts: now,
  }
  s.medications[id] = item
  return item
}

export function deleteMedication(s: Partial<State>, id: string, now: number = Date.now()): void {
  if (!isMap(s.medications) || !s.medications[id]) return
  s.medications[id] = { id, archived: true, _ts: now }
}

export function logMedicationDose(
  s: Partial<State>,
  input: { medId: string; d?: ISODate; doseMg: number; site?: InjectionSite; tags?: string[]; note?: string },
  now: number = Date.now(),
): MedicationDoseLog | null {
  const d = input.d && ISO.test(input.d) ? input.d : todayISO()
  if (!input.medId) return null
  if (!isMap(s.medicationLogs)) s.medicationLogs = {}
  const id = 'mlog:' + uid()
  const log: MedicationDoseLog = {
    id,
    medId: input.medId,
    d,
    doseMg: Math.max(0.05, Number(input.doseMg) || 0.25),
    ...(input.site ? { site: input.site } : {}),
    ...(Array.isArray(input.tags) && input.tags.length ? { tags: input.tags } : {}),
    ...(input.note ? { note: String(input.note).trim().slice(0, 160) } : {}),
    _ts: now,
  }
  s.medicationLogs[id] = log

  // Auto-decrement remaining doses and update current dose on the medication record.
  if (isMap(s.medications) && s.medications[input.medId]) {
    const m = s.medications[input.medId]!
    const nextRem = Math.max(0, (Number(m.remainingDoses) || 0) - 1)
    s.medications[input.medId] = { ...m, currentDoseMg: log.doseMg, remainingDoses: nextRem, _ts: now }
  }
  return log
}

export function deleteMedicationDose(s: Partial<State>, logId: string, now: number = Date.now()): void {
  if (!isMap(s.medicationLogs) || !s.medicationLogs[logId]) return
  s.medicationLogs[logId] = { id: logId, _ts: now }
}

export interface NextDoseInfo {
  lastDate: ISODate | null
  lastSite: InjectionSite | null
  nextDate: ISODate
  daysUntil: number
  recommendedSite: InjectionSite
}

/** Calculates next scheduled dose date (auto-recalculated from actual last dose) and rotated injection site. */
export function nextDoseInfo(
  med: MedicationItem,
  logs: readonly MedicationDoseLog[],
  today: ISODate = todayISO(),
): NextDoseInfo {
  const mine = logs.filter(l => l.medId === med.id && l.d)
  const latest = mine[0] || null
  const interval = Math.max(1, Number(med.intervalDays) || 7)
  const lastDate = latest?.d || null
  const nextDate = lastDate ? addDaysISO(lastDate, interval) : today
  const daysUntil = diffDaysISO(today, nextDate)
  const lastSite = latest?.site || null
  const idx = lastSite ? INJECTION_SITES.findIndex(s => s.key === lastSite) : -1
  const recommendedSite = INJECTION_SITES[(idx + 1) % INJECTION_SITES.length]!.key
  return { lastDate, lastSite, nextDate, daysUntil, recommendedSite }
}

const MED_NOTIF_BASE_ID = 74200

/** Schedules next-dose local reminder notifications on native Android/iOS. */
export async function syncMedicationNotifications(S: Partial<State> | null | undefined): Promise<void> {
  const cap = typeof window !== 'undefined' ? (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor : null
  if (!cap?.isNativePlatform?.()) return
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions()
      if (req.display !== 'granted') return
    }
    const pending = await LocalNotifications.getPending()
    const ours = (pending.notifications || []).filter(n => n.id >= MED_NOTIF_BASE_ID && n.id < MED_NOTIF_BASE_ID + 50)
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map(n => ({ id: n.id })) })

    const logs = medicationLogsOf(S)
    const notifications = medicationsOf(S)
      .filter(m => m.reminderTime && /^\d{2}:\d{2}$/.test(m.reminderTime))
      .slice(0, 10)
      .map((m, idx) => {
        const info = nextDoseInfo(m, logs)
        const [h, min] = (m.reminderTime || '09:00').split(':').map(Number)
        const [y, mo, d] = info.nextDate.split('-').map(Number)
        const at = new Date(y || 2026, (mo || 1) - 1, d || 1, h || 9, min || 0, 0)
        if (at.getTime() <= Date.now()) at.setTime(Date.now() + 60000)
        return {
          id: MED_NOTIF_BASE_ID + idx,
          title: `${m.name} (${m.currentDoseMg}mg)`,
          body: `${info.nextDate} · ${INJECTION_SITES.find(s => s.key === info.recommendedSite)?.label || ''}`,
          schedule: { at, allowWhileIdle: true },
        }
      })
    if (notifications.length) await LocalNotifications.schedule({ notifications })
  } catch { /* ignore */ }
}
