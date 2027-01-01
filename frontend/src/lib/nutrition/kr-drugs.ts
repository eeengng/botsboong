// Korean Drug DB lookup (MFDS e약은요 + Drug Product Permission API, sharing the user's MFDS key)
// with built-in 0ms presets for common daily oral medications (e.g. Finawin / Finasteride, Avodart, Minoxidil).
import { nativeFetch } from '../capacitor-fetch.js'
import { getMfdsApiKey } from './food-client.ts'
import type { ParsedSupplementDraft } from './supplements.ts'

export const KR_DRUG_PORTAL_URL =
  'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%9D%98%EC%95%BD%ED%92%88%EA%B0%9C%EC%9A%94%EC%A0%95%EB%B3%B4'

export interface KrDrugHit {
  id: string
  name: string
  brand: string
  ingredient?: string
  usage?: string
  countPerBottle?: number
  source: 'preset' | 'mfds-easy' | 'mfds-perm'
}

const KR_CORE_DRUGS: readonly (KrDrugHit & { aliases: string[] })[] = [
  {
    id: 'krdrug:finawin',
    name: '피나윈정 1mg',
    brand: 'JW중외신약',
    ingredient: '피나스테리드 1mg',
    usage: '1일 1회 1정 경구 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['피나윈', '피나윈정', 'finawin', '피나스테리드', 'finasteride', '탈모약'],
  },
  {
    id: 'krdrug:propecia',
    name: '프로페시아정 1mg',
    brand: '한국오가논',
    ingredient: '피나스테리드 1mg',
    usage: '1일 1회 1정 경구 복용',
    countPerBottle: 28,
    source: 'preset',
    aliases: ['프로페시아', 'propecia', '피나스테리드', 'finasteride', '탈모약'],
  },
  {
    id: 'krdrug:finpecia',
    name: '핀페시아정 1mg',
    brand: 'Cipla',
    ingredient: '피나스테리드 1mg',
    usage: '1일 1회 1정 경구 복용',
    countPerBottle: 100,
    source: 'preset',
    aliases: ['핀페시아', 'finpecia', '피나스테리드', 'finasteride', '탈모약'],
  },
  {
    id: 'krdrug:avodart',
    name: '아보다트연질캡슐 0.5mg',
    brand: 'GSK',
    ingredient: '두타스테리드 0.5mg',
    usage: '1일 1회 1캡슐 경구 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['아보다트', 'avodart', '두타스테리드', 'dutasteride', '탈모약'],
  },
  {
    id: 'krdrug:dutawin',
    name: '두타윈연질캡슐 0.5mg',
    brand: 'JW중외신약',
    ingredient: '두타스테리드 0.5mg',
    usage: '1일 1회 1캡슐 경구 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['두타윈', 'dutawin', '두타스테리드', 'dutasteride', '탈모약'],
  },
  {
    id: 'krdrug:minoxidil',
    name: '현대미녹시딜정 5mg',
    brand: '현대약품',
    ingredient: '미녹시딜 5mg',
    usage: '의사 처방에 따라 1일 1회 복용 (분할 복용 포함)',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['미녹시딜', '미녹시딜정', 'minoxidil', '탈모약'],
  },
  {
    id: 'krdrug:pansidil',
    name: '판시딜캡슐',
    brand: '동국제약',
    ingredient: '약용효모·케라틴·L-시스틴',
    usage: '1일 3회 1캡슐 식후 복용',
    countPerBottle: 90,
    source: 'preset',
    aliases: ['판시딜', 'pansidil', '탈모'],
  },
  {
    id: 'krdrug:circadin',
    name: '서카딘서방정 2mg',
    brand: '건일제약',
    ingredient: '멜라토닌 2mg',
    usage: '취침 1~2시간 전 1정 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['서카딘', '멜라토닌', 'melatonin', 'circadin', '수면'],
  },
  {
    id: 'krdrug:rosuvastatin',
    name: '로수바스타틴정 10mg',
    brand: '전문의약품',
    ingredient: '로수바스타틴칼슘 10mg',
    usage: '1일 1회 1정 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['로수바스타틴', '크레스토', 'rosuvastatin', '고지혈증', '스타틴'],
  },
  {
    id: 'krdrug:atorvastatin',
    name: '아토르바스타틴정 10mg',
    brand: '전문의약품',
    ingredient: '아토르바스타틴칼슘 10mg',
    usage: '1일 1회 1정 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['아토르바스타틴', '리피토', 'atorvastatin', '고지혈증', '스타틴'],
  },
  {
    id: 'krdrug:amlodipine',
    name: '암로디핀정 5mg',
    brand: '전문의약품',
    ingredient: '암로디핀베실산염 5mg',
    usage: '1일 1회 1정 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['암로디핀', '노바스크', 'amlodipine', '혈압약'],
  },
  {
    id: 'krdrug:telmisartan',
    name: '텔미사르탄정 40mg',
    brand: '전문의약품',
    ingredient: '텔미사르탄 40mg',
    usage: '1일 1회 1정 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['텔미사르탄', '미카르디스', 'telmisartan', '혈압약'],
  },
  {
    id: 'krdrug:metformin',
    name: '메트포르민서방정 500mg',
    brand: '전문의약품',
    ingredient: '메트포르민염산염 500mg',
    usage: '1일 1~2회 식사와 함께 복용',
    countPerBottle: 30,
    source: 'preset',
    aliases: ['메트포르민', '글루코파지', 'metformin', '당뇨'],
  },
  {
    id: 'krdrug:tylenol',
    name: '타이레놀정 500mg',
    brand: '한국존슨앤드존슨',
    ingredient: '아세트아미노펜 500mg',
    usage: '1회 1~2정, 4~6시간 간격 복용',
    countPerBottle: 10,
    source: 'preset',
    aliases: ['타이레놀', '아세트아미노펜', 'tylenol', '진통제'],
  },
]

function normalizeServiceKey(raw: string): string {
  const k = raw.trim()
  return /%[0-9A-Fa-f]{2}/.test(k) ? k : encodeURIComponent(k)
}

function stripTags(s: unknown): string {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

/** 0ms offline lookup across built-in common Korean oral medications. */
export function searchKrCoreDrugs(query: string): KrDrugHit[] {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return KR_CORE_DRUGS.slice(0, 8)
  return KR_CORE_DRUGS.filter(d => {
    const hay = `${d.name} ${d.brand} ${d.ingredient || ''} ${d.aliases.join(' ')}`.toLowerCase()
    return hay.includes(q)
  })
}

/**
 * Searches Korean medications via:
 * 1) Built-in 0ms common oral medication presets (Finawin, Propecia, Avodart, Minoxidil, etc.)
 * 2) MFDS Drug Product Permission API & e약은요 API using the user's shared data.go.kr MFDS API key.
 */
export async function searchKrDrugs(
  query: string,
  opts: { mfdsApiKey?: string; fetchFn?: typeof fetch } = {},
): Promise<{ hits: KrDrugHit[]; usedApi: boolean; apiError?: string }> {
  const q = String(query || '').trim()
  const presets = searchKrCoreDrugs(q)
  if (!q) return { hits: presets, usedApi: false }

  const rawKey = (opts.mfdsApiKey || (await getMfdsApiKey()) || '').trim()
  if (!rawKey) return { hits: presets, usedApi: false }

  const fetchFn = opts.fetchFn || (nativeFetch as unknown as typeof fetch)
  const encKey = normalizeServiceKey(rawKey)
  const remote: KrDrugHit[] = []
  let usedApi = false
  let lastErr = ''

  const endpoints = [
    {
      source: 'mfds-perm' as const,
      url: `https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService06/getDrugPrdtPrmsnInq06?serviceKey=${encKey}&item_name=${encodeURIComponent(q)}&numOfRows=12&pageNo=1&type=json`,
    },
    {
      source: 'mfds-easy' as const,
      url: `https://apis.data.go.kr/1471000/DrbEasyDrugInfoService/getDrbEasyDrugList?serviceKey=${encKey}&itemName=${encodeURIComponent(q)}&numOfRows=12&pageNo=1&type=json`,
    },
  ]

  await Promise.all(endpoints.map(async ep => {
    try {
      const r = await fetchFn(ep.url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(8000) })
      if (!r.ok) {
        lastErr = `HTTP ${r.status}`
        return
      }
      const body = (await r.json()) as {
        body?: { items?: Record<string, unknown>[] }
        response?: { body?: { items?: Record<string, unknown>[] | { item?: Record<string, unknown>[] } } }
      }
      const rawItems = body?.body?.items
        || (Array.isArray(body?.response?.body?.items) ? body.response?.body?.items : body?.response?.body?.items?.item)
      if (!Array.isArray(rawItems)) return
      usedApi = true
      for (const it of rawItems) {
        const name = stripTags(it.ITEM_NAME || it.itemName)
        if (!name) continue
        const brand = stripTags(it.ENTP_NAME || it.entpName)
        const ingredient = stripTags(it.ITEM_INGR_NAME || it.efcyQesitm).slice(0, 80)
        const usage = stripTags(it.useMethodQesitm).slice(0, 120)
        const seq = String(it.ITEM_SEQ || it.itemSeq || name)
        remote.push({
          id: `${ep.source}:${seq}`,
          name,
          brand,
          ...(ingredient ? { ingredient } : {}),
          ...(usage ? { usage } : {}),
          countPerBottle: 30,
          source: ep.source,
        })
      }
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'network-error'
    }
  }))

  // Deduplicate by normalized product name (keep presets first, then MFDS live hits)
  const seen = new Set<string>()
  const merged: KrDrugHit[] = []
  for (const h of [...presets, ...remote]) {
    const key = h.name.toLowerCase().replace(/\s+/g, '')
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(h)
  }
  return { hits: merged.slice(0, 20), usedApi, ...(lastErr && !usedApi ? { apiError: lastErr } : {}) }
}

/** Converts a selected KR Drug DB hit into a SupplementFormSheet draft. */
export function krDrugHitToDraft(hit: KrDrugHit): ParsedSupplementDraft {
  return {
    name: hit.name,
    brand: hit.brand || undefined,
    category: 'medicine',
    countPerBottle: hit.countPerBottle || 30,
    bottleCount: 1,
    labelServingCount: 1,
    servingCount: 1,
    primaryActiveAmount: 1,
    nutrients: [],
  }
}
