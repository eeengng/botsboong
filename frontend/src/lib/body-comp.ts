// Body composition analytics, CSV import/export, and Gemini screenshot OCR
// (Xiaomi Home / InBody reports) synced with S.bodyComp and S.bodyweight.
import { todayISO } from './format.ts'
import { fileToCompactBase64, getVisionApiKey } from './nutrition/protein.ts'
import type { BodyCompRecord, ISODate, State } from '../types/model.ts'

export type BodyCompMetricKey = 'weight' | 'bmi' | 'fatMass' | 'fatPct' | 'muscle'

export interface BodyCompMetricMeta {
  key: BodyCompMetricKey
  label: string
  unit: string
  color: string
  lowerIsBetter: boolean
  group: 'top' | 'bottom'
}

export const BODY_COMP_METRICS: readonly BodyCompMetricMeta[] = [
  { key: 'weight', label: 'Body weight', unit: 'kg', color: 'var(--green)', lowerIsBetter: true, group: 'top' },
  { key: 'bmi', label: 'BMI', unit: '', color: 'var(--indigo)', lowerIsBetter: true, group: 'top' },
  { key: 'fatMass', label: 'Body fat mass', unit: 'kg', color: 'var(--orange)', lowerIsBetter: true, group: 'bottom' },
  { key: 'fatPct', label: 'Body fat %', unit: '%', color: 'var(--pink)', lowerIsBetter: true, group: 'bottom' },
  { key: 'muscle', label: 'Skeletal muscle', unit: 'kg', color: 'var(--blue)', lowerIsBetter: false, group: 'bottom' },
]

const ISO = /^\d{4}-\d{2}-\d{2}$/
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const r1 = (v: number): number => Math.round(v * 10) / 10
const pos = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = Number(v)
  return Number.isFinite(n) && n >= lo && n <= hi ? r1(n) : undefined
}

/**
 * Merges `S.bodyComp` and `S.bodyweight` into a unified chronological list (oldest first).
 * If fatMass is missing but weight & fatPct exist, computes fatMass = weight * fatPct / 100.
 */
export function bodyCompRecordsOf(S: Partial<State> | null | undefined): BodyCompRecord[] {
  const byDate = new Map<ISODate, BodyCompRecord>()

  // Seed from S.bodyweight so existing weigh-ins show up automatically.
  for (const bw of Array.isArray(S?.bodyweight) ? S.bodyweight : []) {
    if (!bw || !ISO.test(String(bw.d || ''))) continue
    const w = pos(bw.w, 20, 400)
    if (w == null) continue
    byDate.set(bw.d!, { d: bw.d!, weight: w, _ts: Number(bw.t) || 0 })
  }

  // Overlay richer S.bodyComp entries.
  const compMap = isMap(S?.bodyComp) ? S.bodyComp : {}
  for (const [iso, raw] of Object.entries(compMap)) {
    if (!ISO.test(iso) || !raw || typeof raw !== 'object') continue
    const w = pos(raw.weight, 20, 400)
    const bmi = pos(raw.bmi, 8, 80)
    const fatPct = pos(raw.fatPct, 2, 75)
    const muscle = pos(raw.muscle, 5, 120)
    let fatMass = pos(raw.fatMass, 1, 200)
    if (w == null && bmi == null && fatPct == null && muscle == null && fatMass == null) continue
    const prev = byDate.get(iso)
    const effWeight = w ?? prev?.weight
    if (fatMass == null && effWeight != null && fatPct != null) {
      fatMass = r1((effWeight * fatPct) / 100)
    }
    byDate.set(iso, {
      d: iso,
      ...(effWeight != null ? { weight: effWeight } : {}),
      ...(bmi != null ? { bmi } : {}),
      ...(fatPct != null ? { fatPct } : {}),
      ...(muscle != null ? { muscle } : {}),
      ...(fatMass != null ? { fatMass } : {}),
      _ts: Number(raw._ts) || prev?._ts || 0,
    })
  }

  return [...byDate.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
}

export interface WeightLossQuality {
  first: BodyCompRecord
  latest: BodyCompRecord
  weightDelta: number
  fatMassDelta: number | null
  muscleDelta: number | null
  otherDelta: number | null
  fatSharePct: number | null
}

/** Computes weight-loss quality (pure fat share % vs water/muscle) between first and latest record. */
export function weightLossQuality(records: readonly BodyCompRecord[]): WeightLossQuality | null {
  if (records.length < 2) return null
  const withWeight = records.filter(r => r.weight != null)
  if (withWeight.length < 2) return null
  const first = withWeight[0]!
  const latest = withWeight[withWeight.length - 1]!
  const weightDelta = r1((latest.weight || 0) - (first.weight || 0))

  const withFat = records.filter(r => r.fatMass != null)
  const fatMassDelta = withFat.length >= 2
    ? r1((withFat[withFat.length - 1]!.fatMass || 0) - (withFat[0]!.fatMass || 0))
    : null

  const withMuscle = records.filter(r => r.muscle != null)
  const muscleDelta = withMuscle.length >= 2
    ? r1((withMuscle[withMuscle.length - 1]!.muscle || 0) - (withMuscle[0]!.muscle || 0))
    : null

  let fatSharePct: number | null = null
  let otherDelta: number | null = null
  if (weightDelta < -0.1 && fatMassDelta != null) {
    const rawShare = (Math.abs(Math.min(0, fatMassDelta)) / Math.abs(weightDelta)) * 100
    fatSharePct = Math.max(0, Math.min(100, r1(rawShare)))
    otherDelta = r1(weightDelta - fatMassDelta)
  }

  return { first, latest, weightDelta, fatMassDelta, muscleDelta, otherDelta, fatSharePct }
}

export interface WeeklyRow {
  weekStart: ISODate
  startDate: ISODate
  endDate: ISODate
  startWeight: number
  endWeight: number
  weightDelta: number
  fatPctDelta: number | null
  count: number
}

function mondayOf(iso: ISODate): ISODate {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
  const day = dt.getUTCDay()
  const diff = (day + 6) % 7
  dt.setUTCDate(dt.getUTCDate() - diff)
  return dt.toISOString().slice(0, 10)
}

/** Groups chronological records into weekly weight/fatPct trajectories (newest week first). */
export function weeklyTrajectory(records: readonly BodyCompRecord[]): WeeklyRow[] {
  const groups = new Map<ISODate, BodyCompRecord[]>()
  for (const rec of records) {
    if (rec.weight == null) continue
    const wk = mondayOf(rec.d)
    const arr = groups.get(wk) || []
    arr.push(rec)
    groups.set(wk, arr)
  }
  const out: WeeklyRow[] = []
  for (const [weekStart, list] of groups.entries()) {
    const first = list[0]!
    const last = list[list.length - 1]!
    const fatList = list.filter(x => x.fatPct != null)
    const fatPctDelta = fatList.length >= 2
      ? r1((fatList[fatList.length - 1]!.fatPct || 0) - (fatList[0]!.fatPct || 0))
      : null
    out.push({
      weekStart,
      startDate: first.d,
      endDate: last.d,
      startWeight: first.weight!,
      endWeight: last.weight!,
      weightDelta: r1(last.weight! - first.weight!),
      fatPctDelta,
      count: list.length,
    })
  }
  return out.sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
}

/** Saves a body-composition entry into `S.bodyComp` and keeps `S.bodyweight` in sync. Mutates draft `s`. */
export function upsertBodyComp(
  s: Partial<State>,
  input: Omit<BodyCompRecord, '_ts'>,
  now: number = Date.now(),
  opts: { replace?: boolean } = {},
): BodyCompRecord | null {
  if (!ISO.test(String(input.d || ''))) return null
  const w = pos(input.weight, 20, 400)
  const bmi = pos(input.bmi, 8, 80)
  const fatPct = pos(input.fatPct, 2, 75)
  const muscle = pos(input.muscle, 5, 120)
  let fatMass = pos(input.fatMass, 1, 200)
  if (fatMass == null && w != null && fatPct != null) fatMass = r1((w * fatPct) / 100)
  if (w == null && bmi == null && fatPct == null && muscle == null && fatMass == null) return null

  if (!isMap(s.bodyComp)) s.bodyComp = {}
  const prev = opts.replace ? undefined : s.bodyComp[input.d]
  const rec: BodyCompRecord = {
    d: input.d,
    ...(w != null ? { weight: w } : prev?.weight != null ? { weight: prev.weight } : {}),
    ...(bmi != null ? { bmi } : prev?.bmi != null ? { bmi: prev.bmi } : {}),
    ...(fatPct != null ? { fatPct } : prev?.fatPct != null ? { fatPct: prev.fatPct } : {}),
    ...(muscle != null ? { muscle } : prev?.muscle != null ? { muscle: prev.muscle } : {}),
    ...(fatMass != null ? { fatMass } : prev?.fatMass != null ? { fatMass: prev.fatMass } : {}),
    _ts: now,
  }
  s.bodyComp[input.d] = rec

  // Keep S.bodyweight synchronized when weight is present.
  if (rec.weight != null) {
    if (!Array.isArray(s.bodyweight)) s.bodyweight = []
    const idx = s.bodyweight.findIndex(b => b?.d === rec.d)
    if (idx >= 0) s.bodyweight[idx] = { ...s.bodyweight[idx], d: rec.d, w: rec.weight, t: now }
    else s.bodyweight.push({ d: rec.d, w: rec.weight, t: now })
    s.bodyweight.sort((a, b) => (String(a?.d || '') < String(b?.d || '') ? -1 : 1))
  }
  return rec
}

/** Deletes a body-composition entry using a stamped tombstone so removal syncs. */
export function deleteBodyComp(s: Partial<State>, iso: ISODate, now: number = Date.now()): void {
  if (!isMap(s.bodyComp) || !ISO.test(iso)) return
  s.bodyComp[iso] = { d: iso, _ts: now }
}

/** Parses pasted CSV lines (`YYYY-MM-DD,weight,bmi,fatPct,muscle,fatMass`). */
export function parseBodyCompCsv(text: string): Omit<BodyCompRecord, '_ts'>[] {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const out: Omit<BodyCompRecord, '_ts'>[] = []
  for (const line of lines) {
    const cols = line.split(/[,\t;]+/).map(c => c.trim())
    const dateRaw = (cols[0] || '').replace(/[./]/g, '-')
    if (!ISO.test(dateRaw)) continue
    const weight = pos(cols[1], 20, 400)
    const bmi = pos(cols[2], 8, 80)
    const fatPct = pos(cols[3], 2, 75)
    const muscle = pos(cols[4], 5, 120)
    const fatMass = pos(cols[5], 1, 200)
    if (weight == null && bmi == null && fatPct == null && muscle == null && fatMass == null) continue
    out.push({
      d: dateRaw,
      ...(weight != null ? { weight } : {}),
      ...(bmi != null ? { bmi } : {}),
      ...(fatPct != null ? { fatPct } : {}),
      ...(muscle != null ? { muscle } : {}),
      ...(fatMass != null ? { fatMass } : {}),
    })
  }
  return out
}

/** Formats body-composition records as UTF-8 CSV for backup download. */
export function exportBodyCompCsv(records: readonly BodyCompRecord[]): string {
  const header = 'date,weight,bmi,fatPct,muscle,fatMass'
  const rows = records.map(r => [
    r.d,
    r.weight ?? '',
    r.bmi ?? '',
    r.fatPct ?? '',
    r.muscle ?? '',
    r.fatMass ?? '',
  ].join(','))
  return [header, ...rows].join('\n')
}

/* ---------- Gemini Vision OCR for Xiaomi Home / InBody Screenshots ---------- */

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']
const BODY_COMP_PROMPT = [
  'Extract body composition measurements from this Xiaomi Home / InBody / smart scale screenshot.',
  'Return ONLY a single JSON object (no markdown) with optional keys:',
  '{"date":"YYYY-MM-DD","weight":number,"bmi":number,"fatPct":number,"skeletalMuscle":number,"fatMass":number}.',
  'CRITICAL: "skeletalMuscle" MUST ONLY be Skeletal Muscle Mass (골격근량 / SMM / 骨骼肌).',
  'NEVER copy total "Muscle mass" (근육량 / 肌肉量) or "Lean body mass" (제지방량 / FFM) into "skeletalMuscle".',
  'If both "Muscle mass" and "Skeletal muscle mass" appear, extract ONLY "Skeletal muscle mass".',
  'If only total "Muscle mass" (근육량) appears without "Skeletal muscle mass" (골격근량), OMIT "skeletalMuscle".',
  'All weights in kg, fatPct in %. If year is missing on the screenshot, use the current year. Omit unknown keys.',
].join(' ')

export interface ParseBodyCompResult {
  mode: 'ai' | 'unconfigured' | 'error'
  record?: Omit<BodyCompRecord, '_ts'>
  message?: string
}

export async function parseBodyCompImage(
  file: File,
  opts: { geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<ParseBodyCompResult> {
  const fetchFn = opts.fetchFn || globalThis.fetch
  const apiKey = (opts.geminiApiKey || (await getVisionApiKey()) || '').trim()
  if (!apiKey) return { mode: 'unconfigured' }

  const { base64, mimeType } = await fileToCompactBase64(file)
  let lastError = 'network-error'
  for (const model of GEMINI_MODELS) {
    try {
      const r = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: BODY_COMP_PROMPT }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 },
          }),
        },
      )
      if (!r.ok) {
        let detail = ''
        try {
          const e = (await r.json()) as { error?: { message?: string } }
          detail = e?.error?.message || ''
        } catch { /* ignore */ }
        lastError = `HTTP ${r.status}${detail ? ': ' + detail.slice(0, 120) : ''}`
        if (r.status === 404 || r.status === 429) continue
        return { mode: 'error', message: lastError }
      }
      const body = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      const text = body?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || ''
      let raw: Record<string, unknown> = {}
      try { raw = JSON.parse(text) } catch {
        const m = /\{[\s\S]*\}/.exec(text)
        if (m) try { raw = JSON.parse(m[0]) } catch { raw = {} }
      }
      const dRaw = String(raw.date || '').replace(/[./]/g, '-')
      const d = ISO.test(dRaw) ? dRaw : todayISO()
      const weight = pos(raw.weight, 20, 400)
      const bmi = pos(raw.bmi, 8, 80)
      const fatPct = pos(raw.fatPct, 2, 75)
      const muscle = pos(raw.skeletalMuscle ?? raw.skeletal_muscle ?? raw.smm, 5, 120)
      let fatMass = pos(raw.fatMass, 1, 200)
      if (fatMass == null && weight != null && fatPct != null) fatMass = r1((weight * fatPct) / 100)
      if (weight == null && bmi == null && fatPct == null && muscle == null && fatMass == null) {
        return { mode: 'error', message: 'no-values-extracted' }
      }
      return {
        mode: 'ai',
        record: {
          d,
          ...(weight != null ? { weight } : {}),
          ...(bmi != null ? { bmi } : {}),
          ...(fatPct != null ? { fatPct } : {}),
          ...(muscle != null ? { muscle } : {}),
          ...(fatMass != null ? { fatMass } : {}),
        },
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'network-error'
    }
  }
  return { mode: 'error', message: lastError }
}
