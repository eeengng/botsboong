// Unified food search & barcode client supporting:
//   1. Korean MFDS Public Data API (식약처 식품영양성분DB) via server proxy OR device-local API key
//      (on Android/iOS Capacitor apps, `nativeFetch` bypasses CORS so MFDS works completely server-less).
//   2. Open Food Facts (global packaged foods + barcode lookup, via server proxy or direct fallback)
import type { FoodItem, Macros } from '../../types/model.ts'
import { cleanMacros } from './macros.ts'
import { secureGet, secureRemove, secureSet } from '../coach-secrets.js'
import { nativeFetch } from '../capacitor-fetch.js'

const MFDS_URL = 'https://apis.data.go.kr/1471000/FoodNtrCpntDbInfo02/getFoodNtrCpntDbInq02'
const MFDS_KEY_STORAGE = 'nutrition_mfds_api_key'
const MFDS_KEY_FALLBACK = 'og_nutrition_mfds_key'
const HANGUL_RE = /[가-힣]/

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
  sources: { kr?: 'ok' | 'unconfigured' | 'error'; off?: 'ok' | 'error' }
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
 * Normalizes a Korean MFDS Food Nutrition DB record to `FoodItem` (per 100g).
 * Handles both FoodNtrCpntDbInfo02 (FOOD_NM_KR / AMT_NUM*) and legacy I2790 (DESC_KOR / NUTR_CONT*).
 */
export function normalizeMfdsItem(raw: Record<string, unknown>): FoodItem | null {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.FOOD_NM_KR || raw.DESC_KOR || '').trim()
  if (!name) return null
  const code = String(raw.FOOD_CD || raw.NUM || name).trim()
  const brand = String(raw.MAKER_NM || raw.ANIMAL_PLANT || raw.CMPNY_NM || '').trim()
  const servingG = parseServingGrams(raw.SERVING_SIZE ?? raw.Z10500 ?? raw.SERVING_WT, 100)

  // FoodNtrCpntDbInfo02 reports values per 100g (or per SERVING_SIZE in legacy I2790).
  const isV2 = 'AMT_NUM1' in raw || 'FOOD_NM_KR' in raw
  const basisG = isV2 ? parseServingGrams(raw.SERVING_SIZE, 100) : servingG
  const factor = basisG > 0 && basisG !== 100 && !isV2 ? 100 / basisG : 1

  const macros: Macros = isV2
    ? cleanMacros({
        kcal: num(raw.AMT_NUM1) * factor,
        protein: num(raw.AMT_NUM3) * factor,
        fat: num(raw.AMT_NUM4) * factor,
        carbs: num(raw.AMT_NUM7 ?? raw.AMT_NUM6) * factor,
        sugar: raw.AMT_NUM8 != null ? num(raw.AMT_NUM8) * factor : undefined,
        fiber: raw.AMT_NUM9 != null ? num(raw.AMT_NUM9) * factor : undefined,
        sodium: raw.AMT_NUM13 != null ? num(raw.AMT_NUM13) * factor : undefined,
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

async function searchOffDirect(query: string, fetchFn: typeof fetch): Promise<FoodItem[]> {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=20&fields=${OFF_FIELDS}`
  const r = await fetchFn(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(10000) })
  if (!r.ok) throw new Error('off-status-' + r.status)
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

async function searchMfdsDirect(query: string, apiKey: string, fetchFn: typeof fetch): Promise<FoodItem[]> {
  const encoded = encodeMfdsKey(apiKey)
  if (!encoded) return []
  const url = `${MFDS_URL}?serviceKey=${encoded}&type=json&pageNo=1&numOfRows=20&FOOD_NM_KR=${encodeURIComponent(query)}`
  const r = await fetchFn(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(10000) })
  if (!r.ok) throw new Error('mfds-status-' + r.status)
  const body = await r.json()
  return extractMfdsRows(body)
    .map(normalizeMfdsItem)
    .filter((x): x is FoodItem => x !== null)
}

/**
 * Searches foods through openGym's server proxy (`/api/nutrition/search`), or directly using
 * a device-local MFDS API key (via CapacitorHttp on mobile, zero CORS) + Open Food Facts.
 */
export async function searchFoods(
  query: string,
  opts: { source?: SearchSource; apiBase?: string; mfdsApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<FoodSearchResult> {
  const q = String(query || '').trim()
  if (!q) return { items: [], sources: {} }
  const source: SearchSource = opts.source || 'all'
  const fetchFn = opts.fetchFn || globalThis.fetch
  const directFetch = opts.fetchFn || (nativeFetch as unknown as typeof fetch)
  const base = String(opts.apiBase || '').replace(/\/+$/, '')
  const localMfdsKey = opts.mfdsApiKey !== undefined ? opts.mfdsApiKey.trim() : (await getMfdsApiKey())

  try {
    const r = await fetchFn(
      `${base}/api/nutrition/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(source)}`,
      { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: AbortSignal.timeout?.(12000) },
    )
    if (r.ok) {
      const body = (await r.json()) as { items?: FoodItem[]; sources?: FoodSearchResult['sources'] }
      const srvItems = Array.isArray(body?.items) ? body.items : []
      const srvSources = body?.sources || {}
      // If server returned MFDS or caller didn't need MFDS or no local key is set, return server response directly.
      if (source === 'off' || srvSources.kr === 'ok' || !localMfdsKey) {
        return { items: srvItems, sources: srvSources }
      }
      // Server had MFDS unconfigured, but device has a local MFDS key — augment with direct MFDS!
      try {
        const krItems = await searchMfdsDirect(q, localMfdsKey, directFetch)
        const merged = (HANGUL_RE.test(q) || source === 'kr')
          ? [...krItems, ...srvItems]
          : [...srvItems, ...krItems]
        return { items: merged, sources: { ...srvSources, kr: 'ok' } }
      } catch {
        return { items: srvItems, sources: { ...srvSources, kr: 'error' } }
      }
    }
  } catch {
    // Fall through to direct client/native search below.
  }

  const wantKr = source === 'all' || source === 'kr'
  const wantOff = source === 'all' || source === 'off'
  const [krRes, offRes] = await Promise.all([
    wantKr
      ? (localMfdsKey
          ? searchMfdsDirect(q, localMfdsKey, directFetch)
              .then(items => ({ status: 'ok' as const, items }))
              .catch(() => ({ status: 'error' as const, items: [] as FoodItem[] }))
          : Promise.resolve({ status: 'unconfigured' as const, items: [] as FoodItem[] }))
      : Promise.resolve(null),
    wantOff
      ? searchOffDirect(q, directFetch)
          .then(items => ({ status: 'ok' as const, items }))
          .catch(() => ({ status: 'error' as const, items: [] as FoodItem[] }))
      : Promise.resolve(null),
  ])

  const sources: FoodSearchResult['sources'] = {}
  if (krRes) sources.kr = krRes.status
  if (offRes) sources.off = offRes.status
  const krItems = krRes ? krRes.items : []
  const offItems = offRes ? offRes.items : []
  const items = (HANGUL_RE.test(q) || source === 'kr')
    ? [...krItems, ...offItems]
    : [...offItems, ...krItems]
  return { items, sources }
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
