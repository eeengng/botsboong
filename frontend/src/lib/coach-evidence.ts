// Authoritative evidence-based coaching reference pack (local-first + zero-rebuild GitHub Raw updates).
// Bundled default lives in docs/coach-evidence-pack.json (~8 KB, 0 bytes in user state S).
import DEFAULT_PACK from '../../../docs/coach-evidence-pack.json'
import { nativeFetch } from './capacitor-fetch.js'

export interface EvidenceRef {
  id: string
  source: string
  year: number
  title: string
  summary: string
  rule: string
}

export interface EvidenceDomain {
  id: 'strength' | 'nutrition' | 'supplements_glp1' | 'cardio_recovery' | string
  title: string
  keywords: string[]
  refs: EvidenceRef[]
}

export interface EvidenceChangelogEntry {
  version: string
  date: string
  highlights: string[]
}

export interface EvidencePack {
  version: string
  updatedAt: string
  schedule: {
    cadence: string
    months: number[]
    nextReview: string
    label: string
  }
  changelog: EvidenceChangelogEntry[]
  domains: EvidenceDomain[]
}

export interface CustomEvidenceRule {
  id: string
  domain: string
  source: string
  rule: string
  addedAt: number
}

export const EVIDENCE_RAW_URL = 'https://raw.githubusercontent.com/eeengng/botsboong/main/docs/coach-evidence-pack.json'
const PACK_STORAGE_KEY = 'og_coach_evidence_pack'
const CHECKED_STORAGE_KEY = 'og_coach_evidence_checked_at'
const CUSTOM_RULES_KEY = 'og_coach_custom_rules'
const AUTO_CHECK_INTERVAL_MS = 30 * 24 * 3600 * 1000 // 30 days

export const DEFAULT_EVIDENCE_PACK: EvidencePack = DEFAULT_PACK as EvidencePack

function versionNum(v: string): number {
  const m = /^(\d{4})\.(\d{1,2})(?:\.(\d+))?/.exec(String(v || '').trim())
  if (!m) return 0
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3] || 0)
}

function isValidPack(x: unknown): x is EvidencePack {
  if (!x || typeof x !== 'object') return false
  const p = x as Record<string, unknown>
  return typeof p.version === 'string' && Array.isArray(p.domains) && p.domains.length > 0
}

/** Returns the active evidence pack (newer cached GitHub pack if available, else bundled default). */
export function getEvidencePack(): EvidencePack {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PACK_STORAGE_KEY) : null
    if (raw) {
      const parsed = JSON.parse(raw)
      if (isValidPack(parsed) && versionNum(parsed.version) >= versionNum(DEFAULT_EVIDENCE_PACK.version)) {
        return parsed
      }
    }
  } catch { /* fallback to bundled */ }
  return DEFAULT_EVIDENCE_PACK
}

export function getLastEvidenceCheckAt(): number {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(CHECKED_STORAGE_KEY) : null
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

/**
 * Checks GitHub Raw for an updated evidence pack (~8 KB).
 * Safe to call manually or passively (throttled to once every 30 days when `force` is false).
 */
export async function refreshEvidencePack(opts: { force?: boolean; fetchFn?: typeof fetch } = {}): Promise<{
  status: 'updated' | 'current' | 'skipped' | 'error'
  version: string
  message?: string
}> {
  const cur = getEvidencePack()
  const now = Date.now()
  if (!opts.force && now - getLastEvidenceCheckAt() < AUTO_CHECK_INTERVAL_MS) {
    return { status: 'skipped', version: cur.version }
  }
  const fetchFn = opts.fetchFn || (nativeFetch as unknown as typeof fetch)
  try {
    const r = await fetchFn(EVIDENCE_RAW_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout?.(8000),
    })
    if (!r.ok) return { status: 'error', version: cur.version, message: `HTTP ${r.status}` }
    const data = await r.json()
    if (!isValidPack(data)) return { status: 'error', version: cur.version, message: 'invalid-pack' }
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(CHECKED_STORAGE_KEY, String(now))
    } catch { /* */ }
    if (versionNum(data.version) > versionNum(cur.version)) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(data))
      } catch { /* */ }
      return { status: 'updated', version: data.version }
    }
    return { status: 'current', version: cur.version }
  } catch (e) {
    return { status: 'error', version: cur.version, message: e instanceof Error ? e.message : 'network-error' }
  }
}

export function getCustomEvidenceRules(): CustomEvidenceRule[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_RULES_KEY) : null
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(r => r && typeof r.rule === 'string' && r.rule.trim())
  } catch {
    return []
  }
}

export function addCustomEvidenceRule(input: { domain?: string; source: string; rule: string }): CustomEvidenceRule[] {
  const rule = String(input.rule || '').trim().slice(0, 300)
  if (!rule) return getCustomEvidenceRules()
  const source = String(input.source || '').trim().slice(0, 80) || 'My note'
  const domain = String(input.domain || 'strength').trim()
  const next: CustomEvidenceRule = {
    id: 'cr-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    domain,
    source,
    rule,
    addedAt: Date.now(),
  }
  const list = [...getCustomEvidenceRules(), next].slice(-50)
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CUSTOM_RULES_KEY, JSON.stringify(list))
  } catch { /* */ }
  return list
}

export function removeCustomEvidenceRule(id: string): CustomEvidenceRule[] {
  const list = getCustomEvidenceRules().filter(r => r.id !== id)
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CUSTOM_RULES_KEY, JSON.stringify(list))
  } catch { /* */ }
  return list
}

/**
 * Selects only the 1–2 most relevant evidence domains for a Coach call (~450–850 tokens total),
 * avoiding wasteful RAG retrieval while enforcing explicit citations and anti-hallucination rules.
 */
export function selectEvidenceForCoach(
  S: Record<string, unknown> | null | undefined,
  kind: string,
  note?: string | null,
): { packVersion: string; domainIds: string[]; blockText: string } {
  const pack = getEvidencePack()
  const q = String(note || '').toLowerCase()
  const scores = new Map<string, number>()

  for (const dom of pack.domains) {
    let sc = 0
    for (const kw of dom.keywords || []) {
      if (q && q.includes(kw.toLowerCase())) sc += 3
    }
    scores.set(dom.id, sc)
  }

  // Context-aware boosts based on Coach task kind and actual user state
  if (kind === 'review' || kind === 'create' || kind === 'debrief' || kind === 'adapt') {
    scores.set('strength', (scores.get('strength') || 0) + 4)
  }
  const hasMeds = Array.isArray(S?.medications) && S.medications.length > 0
  const hasSupps = Array.isArray(S?.supplements) && S.supplements.length > 0
  const hasDiet = Boolean(S?.nutritionDays && typeof S.nutritionDays === 'object' && Object.keys(S.nutritionDays as object).length > 0)
  if (hasMeds) scores.set('supplements_glp1', (scores.get('supplements_glp1') || 0) + 1)
  if (hasDiet && (kind === 'review' || /감량|체중|식단|단백질|칼로리|diet|weight|cut|protein/.test(q))) {
    scores.set('nutrition', (scores.get('nutrition') || 0) + 2)
  }
  if (hasSupps && /영양제|보충제|크레아틴|비타민|오메가|supplement/.test(q)) {
    scores.set('supplements_glp1', (scores.get('supplements_glp1') || 0) + 2)
  }

  const ranked = [...pack.domains]
    .map(d => ({ d, sc: scores.get(d.id) || 0 }))
    .sort((a, b) => b.sc - a.sc)

  const picked: EvidenceDomain[] = []
  for (const item of ranked) {
    if (picked.length === 0) picked.push(item.d)
    else if (picked.length < 2 && item.sc > 0) picked.push(item.d)
  }
  if (!picked.length && pack.domains[0]) picked.push(pack.domains[0])

  const domainIds = picked.map(d => d.id)
  const customRules = getCustomEvidenceRules().filter(r => domainIds.includes(r.domain) || !r.domain)

  const lines: string[] = [
    `## Evidence-Based Reference Pack (v${pack.version})`,
    'STRICT GROUNDING & ANTI-HALLUCINATION RULES:',
    '1. When giving training, nutrition, supplement, cardio, or GLP-1 guidance, rely ONLY on the user payload and the curated evidence below. Cite sources inline as [출처: Source Year] (or [Source Year] in English).',
    '2. Never invent studies, exact percentages, or medical diagnoses that are not in the data below. If the user payload lacks needed measurements (e.g. sleep, bloodwork, injury history), state clearly what is missing instead of guessing.',
    '3. Keep answers clear and well-structured. If your answer must be shortened or truncated due to output token limits, explicitly append a short warning at the end telling the user to ask a follow-up.',
    '',
  ]

  for (const dom of picked) {
    lines.push(`### ${dom.title}`)
    for (const ref of dom.refs) {
      lines.push(`- [${ref.source}, ${ref.year}] ${ref.rule}`)
    }
  }
  if (customRules.length) {
    lines.push('### User Custom Rules')
    for (const cr of customRules.slice(0, 6)) {
      lines.push(`- [${cr.source}] ${cr.rule}`)
    }
  }

  return { packVersion: pack.version, domainIds, blockText: lines.join('\n') }
}

/**
 * Self-check heuristic to detect whether a Coach answer may have been truncated or overly compressed
 * by output token limits (in addition to explicit provider MAX_TOKENS flags).
 */
export function detectPossibleTruncation(text: string, maxOutputTokens?: number): boolean {
  const s = String(text || '').trim()
  if (!s) return false
  // Explicit self-warning marker or suspiciously abrupt ending without sentence punctuation
  if (/출력.*(토큰|길이).*(제한|잘렸|요약)|token limit|truncated/i.test(s)) return true
  const approxTokens = s.length / 2.2 // Korean/mixed text averages ~2-2.5 chars/token
  if (maxOutputTokens && maxOutputTokens > 0 && approxTokens >= maxOutputTokens * 0.85) return true
  // Ends mid-clause (comma, colon, open bracket, bullet, or trailing particle without sentence end)
  if (s.length > 350 && /[,:;(\[\-·]$/.test(s)) return true
  return false
}
