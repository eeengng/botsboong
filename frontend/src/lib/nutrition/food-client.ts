// Unified food search & barcode client supporting:
//   1. Korean MFDS Public Data API (식약처 식품영양성분DB) via server proxy OR device-local API key
//      (on Android/iOS Capacitor apps, `nativeFetch` bypasses CORS so MFDS works completely server-less).
//   2. Open Food Facts (global packaged foods + barcode lookup, via server proxy or direct fallback)
import type { FoodItem, Macros } from '../../types/model.ts'
import { cleanMacros } from './macros.ts'
import { secureGet, secureRemove, secureSet } from '../coach-secrets.js'
import { nativeFetch } from '../capacitor-fetch.js'
import { fileToCompactBase64, getVisionApiKey } from './protein.ts'
import { searchKoreanCoreFoods } from './kr-core-foods.ts'

export interface MfdsDbSource {
  id: string
  name: string
  endpoint: string
  queryParam: string
  enabled: boolean
  portalUrl?: string
  builtin?: boolean
}

export const MFDS_DB_PRESETS: MfdsDbSource[] = [
  {
    id: 'mfds-v3',
    name: '식약처 식품영양성분DB (기본)',
    endpoint: 'https://apis.data.go.kr/1471000/FoodNtrCpntDbInfo03/getFoodNtrCpntDbInq03',
    queryParam: 'FOOD_NM_KR',
    enabled: true,
    portalUrl: 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84DB%EC%A0%95%EB%B3%B4',
    builtin: true,
  },
  {
    id: 'std-all',
    name: '전국통합식품영양성분정보표준데이터',
    endpoint: 'https://api.data.go.kr/openapi/tn_pubr_public_nutri_info_api',
    queryParam: 'foodNm',
    enabled: false,
    portalUrl: 'https://www.data.go.kr/data/15100064/standard.do',
    builtin: true,
  },
  {
    id: 'std-food',
    name: '전국통합식품영양성분정보(음식) 표준데이터',
    endpoint: 'https://api.data.go.kr/openapi/tn_pubr_public_nutri_food_info_api',
    queryParam: 'foodNm',
    enabled: false,
    portalUrl: 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%A0%84%EA%B5%AD%ED%86%B5%ED%95%A9%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84%EC%A0%95%EB%B3%B4(%EC%9D%8C%EC%8B%9D)',
    builtin: true,
  },
  {
    id: 'std-process',
    name: '전국통합식품영양성분정보(가공식품) 표준데이터',
    endpoint: 'https://api.data.go.kr/openapi/tn_pubr_public_nutri_process_info_api',
    queryParam: 'foodNm',
    enabled: false,
    portalUrl: 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%A0%84%EA%B5%AD%ED%86%B5%ED%95%A9%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84%EC%A0%95%EB%B3%B4(%EA%B0%80%EA%B3%B5%EC%8B%9D%ED%92%88)',
    builtin: true,
  },
]

const MFDS_V2_FALLBACK = 'https://apis.data.go.kr/1471000/FoodNtrCpntDbInfo02/getFoodNtrCpntDbInq02'
const MFDS_DBS_STORAGE = 'og_nutrition_mfds_dbs'
const MFDS_KEY_STORAGE = 'nutrition_mfds_api_key'
const MFDS_KEY_FALLBACK = 'og_nutrition_mfds_key'
const HANGUL_RE = /[가-힣]/
const SEARCH_CACHE = new Map<string, { exp: number; val: FoodSearchResult }>()
const CACHE_TTL_MS = 5 * 60 * 1000
const CACHE_MAX = 60

export function inferMfdsQueryParam(endpoint: string): string {
  const u = String(endpoint || '').trim()
  if (/tn_pubr_public_nutri|\/openapi\//i.test(u)) return 'foodNm'
  if (/I2790/i.test(u)) return 'DESC_KOR'
  return 'FOOD_NM_KR'
}

export function clearFoodSearchCache(): void {
  SEARCH_CACHE.clear()
}

/** Reads configured MFDS / public nutrition DB sources (built-in presets + user-added custom endpoints). */
export function getMfdsDbSources(): MfdsDbSource[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(MFDS_DBS_STORAGE) : null
    if (!raw) return MFDS_DB_PRESETS.map(p => ({ ...p }))
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return MFDS_DB_PRESETS.map(p => ({ ...p }))
    const byId = new Map<string, Partial<MfdsDbSource>>()
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof item.id === 'string') {
        byId.set(item.id, item as Partial<MfdsDbSource>)
      }
    }
    const merged: MfdsDbSource[] = MFDS_DB_PRESETS.map(preset => {
      const saved = byId.get(preset.id)
      return saved ? { ...preset, enabled: saved.enabled !== false } : { ...preset }
    })
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue
      if (MFDS_DB_PRESETS.some(p => p.id === item.id)) continue
      const ep = String(item.endpoint || '').trim()
      if (!ep) continue
      merged.push({
        id: item.id,
        name: String(item.name || ep).trim().slice(0, 80),
        endpoint: ep,
        queryParam: String(item.queryParam || inferMfdsQueryParam(ep)).trim() || 'FOOD_NM_KR',
        enabled: item.enabled !== false,
        ...(item.portalUrl ? { portalUrl: String(item.portalUrl).trim() } : {}),
        builtin: false,
      })
    }
    return merged
  } catch {
    return MFDS_DB_PRESETS.map(p => ({ ...p }))
  }
}

export function saveMfdsDbSources(list: MfdsDbSource[]): MfdsDbSource[] {
  const clean = list.map(s => ({
    id: s.id,
    name: s.name.trim().slice(0, 80),
    endpoint: s.endpoint.trim(),
    queryParam: (s.queryParam || inferMfdsQueryParam(s.endpoint)).trim() || 'FOOD_NM_KR',
    enabled: Boolean(s.enabled),
    ...(s.portalUrl ? { portalUrl: s.portalUrl } : {}),
    ...(s.builtin ? { builtin: true } : {}),
  }))
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(MFDS_DBS_STORAGE, JSON.stringify(clean))
  } catch { /* */ }
  clearFoodSearchCache()
  return clean
}

export function setMfdsDbEnabled(id: string, enabled: boolean): MfdsDbSource[] {
  const list = getMfdsDbSources().map(s => (s.id === id ? { ...s, enabled } : s))
  return saveMfdsDbSources(list)
}

export function toggleMfdsDbSource(id: string): MfdsDbSource[] {
  const list = getMfdsDbSources().map(s => (s.id === id ? { ...s, enabled: !s.enabled } : s))
  return saveMfdsDbSources(list)
}

export interface MfdsTestResult {
  ok: boolean
  reason?: 'no_key' | 'unapproved' | 'cors' | 'error'
  message?: string
  sampleCount?: number
}

/**
 * Tests whether the user's MFDS API key is approved and can query a specific data.go.kr DB endpoint.
 * Sends a lightweight 1-row query (`numOfRows=1`); both resultCode '00' and '03' (NO_DATA) confirm connectivity.
 */
export async function testMfdsDbConnection(
  source: Pick<MfdsDbSource, 'id' | 'endpoint' | 'queryParam'>,
  opts: { apiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<MfdsTestResult> {
  const rawKey = (opts.apiKey !== undefined ? opts.apiKey : (await getMfdsApiKey())) || ''
  const encoded = encodeMfdsKey(rawKey)
  if (!encoded) return { ok: false, reason: 'no_key' }

  const fetchFn = opts.fetchFn || (nativeFetch as unknown as typeof fetch)
  const endpoints = source.id === 'mfds-v3' ? [source.endpoint, MFDS_V2_FALLBACK] : [source.endpoint]
  const qp = encodeURIComponent(source.queryParam || inferMfdsQueryParam(source.endpoint))
  const isNative = typeof window !== 'undefined' && Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())

  let lastReason: 'unapproved' | 'cors' | 'error' = 'error'
  let lastMsg = ''

  for (const endpoint of endpoints) {
    const sep = endpoint.includes('?') ? '&' : '?'
    const url = `${endpoint}${sep}serviceKey=${encoded}&type=json&pageNo=1&numOfRows=1&${qp}=${encodeURIComponent('밥')}`
    try {
      const r = await fetchFn(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(10000) })
      const text = await r.text()
      if (!r.ok) {
        lastReason = (r.status === 401 || r.status === 403) ? 'unapproved' : 'error'
        lastMsg = `HTTP ${r.status}`
        continue
      }
      if (text.trim().startsWith('<')) {
        const msg = /<returnAuthMsg>([^<]+)<\/returnAuthMsg>/i.exec(text)?.[1]
          || /<errMsg>([^<]+)<\/errMsg>/i.exec(text)?.[1]
          || 'XML error'
        const clean = msg.trim()
        lastReason = /NOT_REGISTERED|UNREGISTERED|ACCESS_DENIED|UNAUTHORIZED|NO_OPENAPI_SERVICE|LIMITED/i.test(clean)
          ? 'unapproved'
          : 'error'
        lastMsg = clean
        continue
      }
      const body = JSON.parse(text) as { header?: { resultCode?: string; resultMsg?: string }; response?: { header?: { resultCode?: string; resultMsg?: string } } }
      const hdr = body?.header || body?.response?.header
      if (hdr?.resultCode && hdr.resultCode !== '00' && hdr.resultCode !== '03') {
        const msg = String(hdr.resultMsg || `Code ${hdr.resultCode}`).trim()
        lastReason = /NOT_REGISTERED|UNREGISTERED|ACCESS_DENIED|UNAUTHORIZED|NO_OPENAPI_SERVICE|LIMITED/i.test(msg)
          ? 'unapproved'
          : 'error'
        lastMsg = msg
        continue
      }
      const rows = extractMfdsRows(body)
      return { ok: true, sampleCount: rows.length }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'network-error'
      lastMsg = msg
      if (!isNative && /failed to fetch|networkerror|load failed|cors/i.test(msg)) {
        lastReason = 'cors'
      } else {
        lastReason = 'error'
      }
    }
  }
  return { ok: false, reason: lastReason, message: lastMsg }
}

export function addCustomMfdsDbSource(input: { name: string; endpoint: string; queryParam?: string }): MfdsDbSource[] {
  const ep = String(input.endpoint || '').trim()
  if (!/^https?:\/\//i.test(ep)) throw new Error('Invalid URL')
  const name = String(input.name || '').trim() || ep.replace(/^https?:\/\//i, '').slice(0, 40)
  const qp = String(input.queryParam || '').trim() || inferMfdsQueryParam(ep)
  const list = getMfdsDbSources()
  const next: MfdsDbSource = {
    id: 'custom-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: name.slice(0, 80),
    endpoint: ep,
    queryParam: qp,
    enabled: true,
    builtin: false,
  }
  return saveMfdsDbSources([...list, next])
}

export function removeMfdsDbSource(id: string): MfdsDbSource[] {
  const list = getMfdsDbSources().filter(s => s.id !== id || s.builtin)
  return saveMfdsDbSources(list)
}

function cachePut(key: string, val: FoodSearchResult): void {
  if (SEARCH_CACHE.size >= CACHE_MAX) {
    const oldest = SEARCH_CACHE.keys().next().value
    if (oldest !== undefined) SEARCH_CACHE.delete(oldest)
  }
  SEARCH_CACHE.set(key, { exp: Date.now() + CACHE_TTL_MS, val })
}

/** Reads the device-local Korean MFDS API key (Keystore/Keychain on mobile, localStorage on web). */
export async function getMfdsApiKey(): Promise<string | null> {
  try {
    const v = await secureGet(MFDS_KEY_STORAGE)
    if (v && v.trim()) return v.trim()
  } catch { /* fallback below */ }
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(MFDS_KEY_FALLBACK) : null
    return v && v.trim() ? v.trim() : null
  } catch {
    return null
  }
}

/** Saves (or clears when empty) the device-local Korean MFDS API key. Never synced to any server. */
export async function setMfdsApiKey(key: string): Promise<void> {
  const k = String(key || '').trim()
  clearFoodSearchCache()
  if (!k) {
    await secureRemove(MFDS_KEY_STORAGE).catch(() => {})
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(MFDS_KEY_FALLBACK) } catch { /* */ }
    return
  }
  await secureSet(MFDS_KEY_STORAGE, k).catch(() => {})
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(MFDS_KEY_FALLBACK, k) } catch { /* */ }
}

/** Encodes a data.go.kr serviceKey once (avoiding double-encoding an already percent-encoded key). */
export function encodeMfdsKey(rawKey: string): string {
  const k = String(rawKey || '').trim()
  if (!k) return ''
  return /%[0-9A-Fa-f]{2}/.test(k) ? k : encodeURIComponent(k)
}

function extractMfdsRows(body: unknown): Record<string, unknown>[] {
  if (!body || typeof body !== 'object') return []
  const b = body as Record<string, unknown>
  const resp = b.response as Record<string, unknown> | undefined
  const inner = (b.body || resp?.body || b.I2790 || b) as Record<string, unknown> | undefined
  const items = inner?.items ?? inner?.row ?? []
  if (Array.isArray(items)) return items as Record<string, unknown>[]
  if (items && typeof items === 'object') {
    const it = (items as Record<string, unknown>).item
    if (Array.isArray(it)) return it as Record<string, unknown>[]
    if (it && typeof it === 'object') return [it as Record<string, unknown>]
  }
  return []
}

export type SearchSource = 'all' | 'kr' | 'off'

export interface FoodSearchResult {
  items: FoodItem[]
  sources: {
    kr?: 'ok' | 'unconfigured' | 'error'
    off?: 'ok' | 'error'
    krError?: string
    offError?: string
  }
}

const num = (v: unknown): number => {
  if (v === null || v === undefined || v === '') return 0
  const n = Number(String(v).replace(/,/g, '').trim())
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** Extracts numeric grams/ml from a serving string such as '100g', '150ml', '250'. */
export function parseServingGrams(raw: unknown, fallback: number = 100): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw)
  const m = /(\d+(?:\.\d+)?)/.exec(String(raw || '').replace(/,/g, ''))
  if (!m) return fallback
  const v = Number(m[1])
  return Number.isFinite(v) && v > 0 && v < 10000 ? Math.round(v) : fallback
}

/**
 * Normalizes a Korean MFDS / 전국통합식품영양성분정보 standard DB record to `FoodItem` (per 100g).
 * Handles:
 *  - FoodNtrCpntDbInfo03/02 (`FOOD_NM_KR`, `AMT_NUM*`)
 *  - 전국통합식품영양성분정보 표준데이터 (`tn_pubr_public_nutri_*`: `foodNm`, `enerc`, `prot`, `fatce`, `chocdf`, `sugar`, `fibtg`, `na`)
 *  - Legacy I2790 (`DESC_KOR`, `NUTR_CONT*`)
 */
export function normalizeMfdsItem(raw: Record<string, unknown>): FoodItem | null {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.FOOD_NM_KR || raw.foodNm || raw.DESC_KOR || '').replace(/_/g, ' ').trim()
  if (!name) return null
  const code = String(raw.FOOD_CD || raw.foodCd || raw.NUM || name).trim()
  const brand = String(
    raw.MAKER_NM || raw.ANIMAL_PLANT || raw.CMPNY_NM || raw.mfrNm || raw.restNm || raw.distNm || raw.imptNm || '',
  ).trim()
  const servingG = parseServingGrams(
    raw.SERVING_SIZE ?? raw.Z10500 ?? raw.SERVING_WT ?? raw.foodSize ?? raw.nutConSrtrQua,
    100,
  )

  const isStd = 'enerc' in raw || 'foodNm' in raw
  const isV2 = !isStd && ('AMT_NUM1' in raw || 'FOOD_NM_KR' in raw)
  const basisG = isStd
    ? parseServingGrams(raw.nutConSrtrQua, 100)
    : isV2
      ? parseServingGrams(raw.SERVING_SIZE, 100)
      : servingG
  const factor = basisG > 0 && basisG !== 100 && !isV2 ? 100 / basisG : 1

  const macros: Macros = isStd
    ? cleanMacros({
        kcal: num(raw.enerc) * factor,
        protein: num(raw.prot) * factor,
        fat: num(raw.fatce) * factor,
        carbs: num(raw.chocdf) * factor,
        sugar: raw.sugar != null && raw.sugar !== '' ? num(raw.sugar) * factor : undefined,
        fiber: raw.fibtg != null && raw.fibtg !== '' ? num(raw.fibtg) * factor : undefined,
        sodium: raw.na != null && raw.na !== '' ? num(raw.na) * factor : undefined,
      })
    : isV2
      ? cleanMacros({
          kcal: num(raw.AMT_NUM1) * factor,
          protein: num(raw.AMT_NUM3) * factor,
          fat: num(raw.AMT_NUM4) * factor,
          carbs: num(raw.AMT_NUM6 ?? raw.AMT_NUM7) * factor,
          sugar: raw.AMT_NUM7 != null && raw.AMT_NUM7 !== '' ? num(raw.AMT_NUM7) * factor : undefined,
          fiber: raw.AMT_NUM8 != null && raw.AMT_NUM8 !== '' ? num(raw.AMT_NUM8) * factor : undefined,
          sodium: raw.AMT_NUM13 != null && raw.AMT_NUM13 !== '' ? num(raw.AMT_NUM13) * factor : undefined,
        })
      : cleanMacros({
          kcal: num(raw.NUTR_CONT1) * factor,
          carbs: num(raw.NUTR_CONT2) * factor,
          protein: num(raw.NUTR_CONT3) * factor,
          fat: num(raw.NUTR_CONT4) * factor,
          sugar: raw.NUTR_CONT5 != null ? num(raw.NUTR_CONT5) * factor : undefined,
          sodium: raw.NUTR_CONT6 != null ? num(raw.NUTR_CONT6) * factor : undefined,
        })

  return {
    id: `kr:${code}`,
    name: name.slice(0, 120),
    ...(brand && brand !== '해당없음' ? { brand: brand.slice(0, 80) } : {}),
    servingG,
    per100g: macros,
    source: 'kr',
  }
}

/** Normalizes an Open Food Facts product record into `FoodItem` (per 100g). */
export function normalizeOffProduct(raw: Record<string, unknown>): FoodItem | null {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.product_name_ko || raw.product_name || raw.generic_name || '').trim()
  if (!name) return null
  const nut = (raw.nutriments && typeof raw.nutriments === 'object' ? raw.nutriments : {}) as Record<string, unknown>
  const kcal = num(nut['energy-kcal_100g'] ?? nut['energy-kcal']) || Math.round(num(nut.energy_100g) / 4.184)
  const sodiumG = nut.sodium_100g != null ? num(nut.sodium_100g) : (nut.salt_100g != null ? num(nut.salt_100g) * 0.393 : null)
  const code = String(raw.code || raw._id || name).trim()
  const brand = String(raw.brands || '').split(',')[0]?.trim() || ''
  const servingG = parseServingGrams(raw.serving_quantity ?? raw.serving_size, 100)

  return {
    id: `off:${code}`,
    name: name.slice(0, 120),
    ...(brand ? { brand: brand.slice(0, 80) } : {}),
    ...(code && /^\d{6,18}$/.test(code) ? { barcode: code } : {}),
    servingG,
    per100g: cleanMacros({
      kcal,
      protein: num(nut.proteins_100g),
      carbs: num(nut.carbohydrates_100g),
      fat: num(nut.fat_100g),
      ...(nut.fiber_100g != null ? { fiber: num(nut.fiber_100g) } : {}),
      ...(nut.sugars_100g != null ? { sugar: num(nut.sugars_100g) } : {}),
      ...(sodiumG != null ? { sodium: Math.round(sodiumG * 1000) } : {}),
    }),
    source: 'off',
  }
}

const OFF_FIELDS = 'code,product_name,product_name_ko,brands,serving_size,serving_quantity,nutriments'

async function fetchWithRetry(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  retries: number = 1,
): Promise<Response> {
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetchFn(url, init)
      if (r.ok || (r.status < 500 && r.status !== 429) || attempt === retries) return r
      lastErr = new Error('http-' + r.status)
    } catch (e) {
      lastErr = e
      if (attempt === retries) throw e
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('fetch-failed')
}

async function searchOffDirect(query: string, fetchFn: typeof fetch, fast: boolean = false): Promise<FoodItem[]> {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=20&fields=${OFF_FIELDS}`
  const r = await fetchWithRetry(
    fetchFn,
    url,
    { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(fast ? 5000 : 8000) },
    fast ? 0 : 1,
  )
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const body = (await r.json()) as { products?: Record<string, unknown>[] }
  return (Array.isArray(body?.products) ? body.products : [])
    .map(normalizeOffProduct)
    .filter((x): x is FoodItem => x !== null)
}

async function lookupOffBarcodeDirect(barcode: string, fetchFn: typeof fetch): Promise<FoodItem | null> {
  const clean = barcode.replace(/\D/g, '')
  if (!clean) return null
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=${OFF_FIELDS}`
  const r = await fetchFn(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(10000) })
  if (!r.ok) return null
  const body = (await r.json()) as { status?: number; product?: Record<string, unknown> }
  if (body?.status !== 1 || !body.product) return null
  return normalizeOffProduct({ code: clean, ...body.product })
}

async function queryMfdsOnce(
  endpoint: string,
  query: string,
  encodedKey: string,
  fetchFn: typeof fetch,
  queryParam: string = 'FOOD_NM_KR',
): Promise<FoodItem[]> {
  const sep = endpoint.includes('?') ? '&' : '?'
  const qp = encodeURIComponent(queryParam || 'FOOD_NM_KR')
  const url = `${endpoint}${sep}serviceKey=${encodedKey}&type=json&pageNo=1&numOfRows=20&${qp}=${encodeURIComponent(query)}`
  const r = await fetchWithRetry(fetchFn, url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(12000) }, 1)
  const text = await r.text()
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  // data.go.kr returns XML (<OpenAPI_ServiceResponse><returnAuthMsg>...) when key or endpoint is invalid!
  if (text.trim().startsWith('<')) {
    const msg = /<returnAuthMsg>([^<]+)<\/returnAuthMsg>/i.exec(text)?.[1]
      || /<errMsg>([^<]+)<\/errMsg>/i.exec(text)?.[1]
      || 'XML error'
    throw new Error(msg.trim())
  }
  const body = JSON.parse(text) as { header?: { resultCode?: string; resultMsg?: string }; response?: { header?: { resultCode?: string; resultMsg?: string } } }
  const hdr = body?.header || body?.response?.header
  if (hdr?.resultCode && hdr.resultCode !== '00' && hdr.resultCode !== '03') {
    throw new Error(hdr.resultMsg || `Code ${hdr.resultCode}`)
  }
  return extractMfdsRows(body)
    .map(normalizeMfdsItem)
    .filter((x): x is FoodItem => x !== null)
}

async function queryMfdsSource(source: MfdsDbSource, query: string, encodedKey: string, fetchFn: typeof fetch): Promise<FoodItem[]> {
  const endpoints = source.id === 'mfds-v3' ? [source.endpoint, MFDS_V2_FALLBACK] : [source.endpoint]
  let lastErr: Error | null = null
  for (const endpoint of endpoints) {
    try {
      let items = await queryMfdsOnce(endpoint, query, encodedKey, fetchFn, source.queryParam)
      // MFDS FOOD_NM_KR / foodNm is strict about spaces/modifiers; retry with the core token if 0 results.
      if (!items.length && query.includes(' ')) {
        const tokens = query.split(/\s+/).filter(t => t.length >= 2).sort((a, b) => b.length - a.length)
        if (tokens[0]) items = await queryMfdsOnce(endpoint, tokens[0], encodedKey, fetchFn, source.queryParam)
      }
      return items
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error('mfds-error')
    }
  }
  throw lastErr || new Error('mfds-error')
}

async function searchMfdsDirect(
  query: string,
  apiKey: string,
  fetchFn: typeof fetch,
  dbSources?: MfdsDbSource[],
): Promise<FoodItem[]> {
  const encoded = encodeMfdsKey(apiKey)
  if (!encoded) return []
  const active = (dbSources || getMfdsDbSources()).filter(s => s.enabled && s.endpoint)
  const targets = active.length ? active : MFDS_DB_PRESETS.slice(0, 1)
  const settled = await Promise.allSettled(targets.map(src => queryMfdsSource(src, query, encoded, fetchFn)))
  const items: FoodItem[] = []
  let okCount = 0
  let firstErr: Error | null = null
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      okCount++
      items.push(...res.value)
    } else if (!firstErr) {
      firstErr = res.reason instanceof Error ? res.reason : new Error(String(res.reason || 'mfds-error'))
    }
  }
  if (okCount === 0 && firstErr) throw firstErr
  return dedupeFoods(items)
}

function dedupeFoods(list: FoodItem[]): FoodItem[] {
  const seen = new Set<string>()
  const out: FoodItem[] = []
  for (const item of list) {
    const k = `${item.name || ''}|${item.brand || ''}`.toLowerCase().replace(/\s+/g, '')
    if (!k || seen.has(k)) continue
    seen.add(k)
    out.push(item)
  }
  return out
}

/**
 * Searches foods across:
 *   1. Embedded offline Korean core DB (0ms instant, no missing everyday Korean foods)
 *   2. Korean MFDS Public Data API v03 (with automatic v02 fallback + retry)
 *   3. Open Food Facts (with automatic retry)
 */
export async function searchFoods(
  query: string,
  opts: { source?: SearchSource; apiBase?: string; mfdsApiKey?: string; fetchFn?: typeof fetch; noCache?: boolean } = {},
): Promise<FoodSearchResult> {
  const q = String(query || '').trim()
  if (!q) return { items: [], sources: {} }
  const source: SearchSource = opts.source || 'all'
  const fetchFn = opts.fetchFn || globalThis.fetch
  const directFetch = opts.fetchFn || (nativeFetch as unknown as typeof fetch)
  const base = String(opts.apiBase || '').replace(/\/+$/, '')
  const localMfdsKey = opts.mfdsApiKey !== undefined ? opts.mfdsApiKey.trim() : (await getMfdsApiKey())

  const cacheKey = `${source}:${localMfdsKey ? 'k' : 'n'}:${q.toLowerCase()}`
  if (!opts.noCache && !opts.fetchFn) {
    const hit = SEARCH_CACHE.get(cacheKey)
    if (hit && hit.exp > Date.now()) return hit.val
  }

  const coreItems = source !== 'off' ? searchKoreanCoreFoods(q, 8) : []
  const isStaticPwa = Boolean((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_PWA_LOCAL === '1')
  const isNative = typeof window !== 'undefined' && Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())

  // Skip relative /api proxy on standalone native mobile apps or static PWA builds (no backend server).
  if (base || (!isNative && !isStaticPwa)) {
    try {
      const r = await fetchFn(
        `${base}/api/nutrition/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(source)}`,
        { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: AbortSignal.timeout?.(8000) },
      )
      if (r.ok) {
        const ct = r.headers?.get?.('content-type') || ''
        if (!ct.includes('html')) {
          const body = (await r.json()) as { items?: FoodItem[]; sources?: FoodSearchResult['sources'] }
          const srvItems = Array.isArray(body?.items) ? body.items : []
          const srvSources = body?.sources || {}
          if (source === 'off' || srvSources.kr === 'ok' || !localMfdsKey) {
            const out = { items: dedupeFoods([...coreItems, ...srvItems]), sources: srvSources }
            if (!opts.fetchFn && out.items.length) cachePut(cacheKey, out)
            return out
          }
          try {
            const krItems = await searchMfdsDirect(q, localMfdsKey, directFetch)
            const merged = (HANGUL_RE.test(q) || source === 'kr')
              ? dedupeFoods([...coreItems, ...krItems, ...srvItems])
              : dedupeFoods([...srvItems, ...coreItems, ...krItems])
            const out: FoodSearchResult = { items: merged, sources: { ...srvSources, kr: 'ok' } }
            if (!opts.fetchFn && out.items.length) cachePut(cacheKey, out)
            return out
          } catch (e) {
            return {
              items: dedupeFoods([...coreItems, ...srvItems]),
              sources: { ...srvSources, kr: 'error', krError: e instanceof Error ? e.message : 'error' },
            }
          }
        }
      }
    } catch {
      // Fall through to direct client/native search below.
    }
  }

  const wantKr = source === 'all' || source === 'kr'
  const wantOff = source === 'all' || source === 'off'
  const fastOff = wantKr && HANGUL_RE.test(q)
  const [krRes, offRes] = await Promise.all([
    wantKr
      ? (localMfdsKey
          ? searchMfdsDirect(q, localMfdsKey, directFetch)
              .then(items => ({ status: 'ok' as const, items, err: '' }))
              .catch(e => ({ status: 'error' as const, items: [] as FoodItem[], err: e instanceof Error ? e.message : 'error' }))
          : Promise.resolve({ status: 'unconfigured' as const, items: [] as FoodItem[], err: '' }))
      : Promise.resolve(null),
    wantOff
      ? searchOffDirect(q, directFetch, fastOff)
          .then(items => ({ status: 'ok' as const, items, err: '' }))
          .catch(e => ({ status: 'error' as const, items: [] as FoodItem[], err: e instanceof Error ? e.message : 'error' }))
      : Promise.resolve(null),
  ])

  const sources: FoodSearchResult['sources'] = {}
  if (krRes) {
    sources.kr = krRes.status
    if (krRes.err) sources.krError = krRes.err
  }
  if (offRes) {
    sources.off = offRes.status
    if (offRes.err) sources.offError = offRes.err
  }
  const krItems = krRes ? krRes.items : []
  const offItems = offRes ? offRes.items : []
  const items = (HANGUL_RE.test(q) || source === 'kr')
    ? dedupeFoods([...coreItems, ...krItems, ...offItems])
    : dedupeFoods([...offItems, ...coreItems, ...krItems])
  const out: FoodSearchResult = { items, sources }
  if (!opts.fetchFn && items.length && sources.kr !== 'error' && sources.off !== 'error') {
    cachePut(cacheKey, out)
  }
  return out
}

/**
 * Looks up a packaged food barcode via `/api/nutrition/barcode/:code`, falling back directly
 * to Open Food Facts v2 API when running without a connected openGym server.
 */
export async function lookupBarcode(
  barcode: string,
  opts: { apiBase?: string; fetchFn?: typeof fetch } = {},
): Promise<FoodItem | null> {
  const clean = String(barcode || '').replace(/[^\dA-Za-z-]/g, '').trim()
  if (!clean) return null
  const fetchFn = opts.fetchFn || globalThis.fetch
  const base = String(opts.apiBase || '').replace(/\/+$/, '')

  try {
    const r = await fetchFn(`${base}/api/nutrition/barcode/${encodeURIComponent(clean)}`, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      signal: AbortSignal.timeout?.(10000),
    })
    if (r.ok) {
      const body = (await r.json()) as { item?: FoodItem | null }
      if (body?.item) return body.item
    }
  } catch {
    // Fall through to direct Open Food Facts lookup.
  }
  try {
    return await lookupOffBarcodeDirect(clean, fetchFn)
  } catch {
    return null
  }
}

/* ---------- Food Nutrition Label Photo OCR (Free Gemini BYOK) ---------- */

export interface ParsedFoodLabel {
  name?: string
  brand?: string
  servingG?: number
  kcalPer100g?: number
  proteinPer100g?: number
  carbsPer100g?: number
  fatPer100g?: number
}

export interface ParseFoodImageResult {
  parsed: ParsedFoodLabel
  mode: 'ai' | 'unconfigured' | 'error'
  message?: string
}

const FOOD_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']
const FOOD_VISION_PROMPT = [
  'Extract food name, brand, serving size, and nutrition facts from ALL provided product/label photos (Korean or English).',
  'Return ONLY a single JSON object (no markdown) with optional keys:',
  '{"name":string,"brand":string,"servingG":number,"kcalPer100g":number,"proteinPer100g":number,"carbsPer100g":number,"fatPer100g":number}.',
  'CRITICAL: Always normalize kcalPer100g, proteinPer100g, carbsPer100g, fatPer100g to PER 100g (or 100ml). If the label shows nutrition per serving/pack (e.g. total 150g has 240kcal, 22g protein), convert to per 100g by multiplying by (100 / 150) and set servingG=150. Omit unknown keys.',
].join(' ')

function sanitizeFoodParsed(obj: unknown): ParsedFoodLabel {
  if (!obj || typeof obj !== 'object') return {}
  const r = obj as Record<string, unknown>
  const out: ParsedFoodLabel = {}
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, 120)
  if (typeof r.brand === 'string' && r.brand.trim()) out.brand = r.brand.trim().slice(0, 80)
  const posInt = (v: unknown, lo: number, hi: number) => {
    const n = Math.round(Number(v))
    return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
  }
  const posDec = (v: unknown, lo: number, hi: number) => {
    const n = Math.round(Number(v) * 10) / 10
    return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
  }
  out.servingG = posInt(r.servingG, 1, 5000)
  out.kcalPer100g = posInt(r.kcalPer100g, 0, 1000)
  out.proteinPer100g = posDec(r.proteinPer100g, 0, 100)
  out.carbsPer100g = posDec(r.carbsPer100g, 0, 100)
  out.fatPer100g = posDec(r.fatPer100g, 0, 100)
  for (const k of Object.keys(out) as (keyof ParsedFoodLabel)[]) {
    if (out[k] === undefined) delete out[k]
  }
  return out
}

/**
 * Extracts food name, brand, serving size, and per-100g macros from 1+ photos using
 * the user's free device-local Gemini API key (shared with Protein & Body Comp tabs).
 */
export async function parseFoodImages(
  files: File[],
  opts: { geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<ParseFoodImageResult> {
  const list = Array.isArray(files) ? files.filter(Boolean).slice(0, 4) : []
  if (!list.length) return { mode: 'error', parsed: {}, message: 'no-files' }
  const fetchFn = opts.fetchFn || globalThis.fetch
  const key = (opts.geminiApiKey !== undefined ? opts.geminiApiKey : (await getVisionApiKey()))?.trim()
  if (!key) return { mode: 'unconfigured', parsed: {} }

  const encoded = await Promise.all(list.map(f => fileToCompactBase64(f)))
  const parts = [
    { text: FOOD_VISION_PROMPT },
    ...encoded.map(img => ({ inline_data: { mime_type: img.mimeType, data: img.base64 } })),
  ]

  let lastErr = ''
  const models = [...FOOD_GEMINI_MODELS]
  const tried = new Set<string>()
  let discovered = false

  for (let i = 0; i < models.length; i++) {
    const model = models[i]!
    if (tried.has(model)) continue
    tried.add(model)
    try {
      const r = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 },
          }),
          signal: AbortSignal.timeout?.(25000),
        },
      )
      if (!r.ok) {
        let detail = ''
        try {
          const err = (await r.json()) as { error?: { message?: string } }
          detail = err?.error?.message ? `: ${err.error.message.slice(0, 100)}` : ''
        } catch { /* ignore */ }
        lastErr = `HTTP ${r.status}${detail}`
        if (r.status === 404 && !discovered) {
          discovered = true
          try {
            const lr = await fetchFn('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
              headers: { 'x-goog-api-key': key, Accept: 'application/json' },
              signal: AbortSignal.timeout?.(10000),
            })
            if (lr.ok) {
              const lb = (await lr.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] }
              const found = (lb?.models || [])
                .filter(m => typeof m?.name === 'string' && m.supportedGenerationMethods?.includes('generateContent') && /gemini-[\d.]+-flash/i.test(m.name) && !/tts|image|audio|embedding|live/i.test(m.name))
                .map(m => m.name!.replace(/^models\//, ''))
                .sort().reverse().slice(0, 3)
              for (const fm of found) if (!tried.has(fm)) models.push(fm)
            }
          } catch { /* ignore */ }
        }
        if (r.status === 404 || r.status === 429 || r.status >= 500) continue
        return { mode: 'error', parsed: {}, message: lastErr }
      }
      const body = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      const rawText = body?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || ''
      const m = /\{[\s\S]*\}/.exec(rawText)
      const parsed = m ? sanitizeFoodParsed(JSON.parse(m[0])) : {}
      if (Object.keys(parsed).length > 0) return { mode: 'ai', parsed }
      lastErr = 'empty-response'
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'network-error'
    }
  }
  return { mode: 'error', parsed: {}, message: lastErr || 'gemini-failed' }
}

export interface MealPhotoFoodDraft {
  name: string
  grams: number
  per100g: Macros
}

export interface ParseMealPhotoResult {
  mode: 'ai' | 'unconfigured' | 'error'
  items?: MealPhotoFoodDraft[]
  message?: string
}

const MEAL_PHOTO_PROMPT = [
  'Analyze this meal photo (Korean or international food). Identify EVERY distinct food item visible on the plate/table.',
  'Estimate each item\'s realistic eaten weight in grams ("grams") and nutrition per 100g ("kcalPer100g", "proteinPer100g", "carbsPer100g", "fatPer100g").',
  'Return ONLY a single JSON object (no markdown):',
  '{"items":[{"name":string,"grams":number,"kcalPer100g":number,"proteinPer100g":number,"carbsPer100g":number,"fatPer100g":number}]}.',
  'Use natural Korean food names when the dish is Korean or everyday food (e.g. "현미밥", "닭가슴살 구이", "배추김치", "계란후라이").',
  'If multiple photos are provided, combine all visible foods without duplicating the same dish.',
].join(' ')

const MEAL_PHOTO_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']

/** Uses free Gemini BYOK Vision to infer foods, estimated gram portions, and per-100g macros from meal photo(s). */
export async function parseMealPhotoImages(
  files: File[],
  opts: { geminiApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<ParseMealPhotoResult> {
  const fetchFn = opts.fetchFn || globalThis.fetch
  const apiKey = (opts.geminiApiKey || (await getVisionApiKey()) || '').trim()
  if (!apiKey) return { mode: 'unconfigured' }
  if (!files.length) return { mode: 'error', message: 'no-files' }

  const parts: Record<string, unknown>[] = [{ text: MEAL_PHOTO_PROMPT }]
  for (const f of files.slice(0, 4)) {
    const { base64, mimeType } = await fileToCompactBase64(f)
    parts.push({ inline_data: { mime_type: mimeType, data: base64 } })
  }

  let lastError = 'network-error'
  for (const model of MEAL_PHOTO_MODELS) {
    try {
      const r = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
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
        if (r.status === 404 || r.status === 429 || r.status >= 500) continue
        return { mode: 'error', message: lastError }
      }
      const body = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
      const text = body?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || ''
      let raw: { items?: Record<string, unknown>[] } = {}
      try { raw = JSON.parse(text) } catch {
        const m = /\{[\s\S]*\}/.exec(text)
        if (m) try { raw = JSON.parse(m[0]) } catch { raw = {} }
      }
      const rawItems = Array.isArray(raw.items) ? raw.items : []
      const items: MealPhotoFoodDraft[] = []
      for (const it of rawItems) {
        const name = String(it?.name || '').trim().slice(0, 100)
        if (!name) continue
        const grams = Math.max(1, Math.round(Number(it?.grams) || 100))
        const per100g = cleanMacros({
          kcal: num(it?.kcalPer100g ?? it?.kcal),
          protein: num(it?.proteinPer100g ?? it?.protein),
          carbs: num(it?.carbsPer100g ?? it?.carbs),
          fat: num(it?.fatPer100g ?? it?.fat),
        })
        items.push({ name, grams, per100g })
      }
      if (!items.length) return { mode: 'error', message: 'no-foods-detected' }
      return { mode: 'ai', items }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'network-error'
    }
  }
  return { mode: 'error', message: lastError }
}
