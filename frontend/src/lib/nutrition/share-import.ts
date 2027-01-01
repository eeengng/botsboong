// Zero-token shared shopping link/text parser (Coupang, Naver, iHerb, etc.),
// Protein vs Supplement auto-classifier, and live rank preview against saved comparisons.
import type { ProteinType, State, SupplementCategory } from '../../types/model.ts'
import { detectProteinType, parseProteinText, proteinCompareOf, proteinMetrics } from './protein.ts'
import { supplementCompareOf, supplementDoseCost, supplementUnitCost } from './supplements.ts'

export interface SharedProductDraft {
  kind: 'protein' | 'supplement'
  url?: string
  name: string
  price?: number
  packGrams?: number
  countPerBottle?: number
  packCount?: number
  servingG?: number
  proteinPerServingG?: number
  proteinType?: ProteinType
  supplementCategory?: SupplementCategory
}

const URL_RE = /https?:\/\/[^\s<>"{}|\\^`[\]]+/i
const PROTEIN_RE = /프로틴|단백질|웨이|유청|대두|카제인|게이너|protein|whey|wpi|wpc|isp|casein|isolate/i
const SUPP_RE = /비타민|오메가|크레아틴|마그네슘|아연|루테인|유산균|프로바이오틱|코엔자임|종합비타민|멀티비타민|투퍼데이|태블릿|소프트젤|캡슐|vitamin|omega|creatine|magnesium|zinc|two-per-day|softgel|capsule|tablet|fish oil/i

function detectSuppCategory(text: string): SupplementCategory {
  const s = text.toLowerCase()
  if (/오메가|omega|epa|dha|fish oil|피쉬\s*오일|rTG/i.test(s)) return 'omega3'
  if (/비타민\s*d|vitamin\s*d/i.test(s)) return 'vitaminD'
  if (/마그네슘|magnesium/i.test(s)) return 'magnesium'
  if (/크레아틴|creatine/i.test(s)) return 'creatine'
  if (/아연|zinc/i.test(s)) return 'zinc'
  if (/종합|멀티|multi|two-per-day|투\s*퍼\s*데이/i.test(s)) return 'multivitamin'
  if (/유산균|프로바이오틱|probiotic/i.test(s)) return 'probiotic'
  return 'other'
}

/**
 * Extracts URL, cleaned product name, price, weight/count, pack count, and product kind
 * from a shared text snippet (e.g. Coupang / Naver / iHerb Share Sheet) with 0 AI tokens.
 */
export function parseSharedProductText(rawText?: string | null, rawSubject?: string | null): SharedProductDraft {
  const text = [rawSubject || '', rawText || ''].filter(Boolean).join('\n').trim()
  const urlMatch = URL_RE.exec(text)
  const url = urlMatch ? urlMatch[0].replace(/[),.]+$/, '') : undefined

  // Strip URLs and boilerplate shopping share prefixes
  const cleaned = text
    .replace(URL_RE, ' ')
    .replace(/쿠팡을\s*추천합니다!?|쿠팡에서\s*확인하세요!?|\[쿠팡\]|\[네이버\s*쇼핑\]|\[iHerb\]|네이버\s*쇼핑/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const isProtein = PROTEIN_RE.test(cleaned)
  const isSupp = SUPP_RE.test(cleaned)
  const kind: 'protein' | 'supplement' = isProtein && !isSupp ? 'protein' : isSupp ? 'supplement' : 'protein'

  const base = parseProteinText(cleaned)

  // Extract tablet/capsule count for supplements (e.g. "60정", "120캡슐", "180 softgels", "90 tablets")
  const countM = /(\d{2,4})\s*(?:정|캡슐|소프트젤|알|포|(?:capsules?|caps|tablets?|tabs|softgels?)\b)/i.exec(cleaned)
  const countPerBottle = countM ? Number(countM[1]) : undefined

  // Extract multi-pack quantity (e.g. "2개", "3통", "2팩", "x 2")
  const packM = /(?:[x×]\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:개입|개|통|팩|병|박스))/i.exec(cleaned)
  const packCount = packM ? Math.max(1, Number(packM[1] || packM[2]) || 1) : base.packCount

  // Clean product name by removing trailing price tokens
  const name = cleaned
    .replace(/[\d,]+\s*원/g, '')
    .replace(/₩\s*[\d,]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)

  return {
    kind,
    ...(url ? { url } : {}),
    name,
    ...(base.price ? { price: base.price } : {}),
    ...(base.packGrams ? { packGrams: base.packGrams } : base.totalGrams ? { packGrams: base.totalGrams } : {}),
    ...(countPerBottle ? { countPerBottle } : {}),
    ...(packCount ? { packCount } : {}),
    ...(base.servingG ? { servingG: base.servingG } : {}),
    ...(base.proteinPerServingG ? { proteinPerServingG: base.proteinPerServingG } : {}),
    ...(kind === 'protein' ? { proteinType: detectProteinType({ name: cleaned }) } : {}),
    ...(kind === 'supplement' ? { supplementCategory: detectSuppCategory(cleaned) } : {}),
  }
}

/** Computes where a candidate protein ranks against S.proteinCompare by KRW per 20g protein. */
export function previewProteinRank(
  S: Partial<State> | null | undefined,
  candidate: { totalGrams: number; servingG: number; proteinPerServingG: number; price: number },
): { pricePer20gProtein: number | null; rank: number | null; total: number } {
  const m = proteinMetrics(candidate)
  const existing = proteinCompareOf(S || {})
    .map(it => proteinMetrics(it).pricePer20gProtein)
    .filter((v): v is number => v != null && v > 0)
  const total = existing.length + (m.pricePer20gProtein != null ? 1 : 0)
  if (m.pricePer20gProtein == null) return { pricePer20gProtein: null, rank: null, total }
  const cheaper = existing.filter(v => v < m.pricePer20gProtein!).length
  return { pricePer20gProtein: m.pricePer20gProtein, rank: cheaper + 1, total }
}

/** Computes where a candidate supplement ranks against S.supplementCompare in the same category. */
export function previewSupplementRank(
  S: Partial<State> | null | undefined,
  candidate: {
    category: SupplementCategory
    totalCount: number
    labelServingCount?: number
    servingCount: number
    primaryActiveAmount: number
    price: number
    name?: string
  },
): { unitCost: number | null; doseCost: number | null; rank: number | null; total: number } {
  const cost = supplementUnitCost(candidate)
  const doseCost = supplementDoseCost(candidate)
  const existing = supplementCompareOf(S || {})
    .filter(it => it.category === candidate.category)
    .map(it => supplementUnitCost(it))
    .filter((v): v is number => v != null && v > 0)
  const total = existing.length + (cost != null ? 1 : 0)
  if (cost == null) return { unitCost: null, doseCost, rank: null, total }
  const cheaper = existing.filter(v => v < cost).length
  return { unitCost: cost, doseCost, rank: cheaper + 1, total }
}

/** Converts a base64 JPEG/PNG data URL (from Android Share/WebView capture) into a File for OCR. */
export function dataUrlToFile(dataUrl: string, filename: string = 'capture.jpg'): File | null {
  try {
    const m = /^data:([^;]+);base64,(.+)$/.exec(String(dataUrl || ''))
    if (!m) return null
    const mime = m[1] || 'image/jpeg'
    const bin = atob(m[2] || '')
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new File([bytes], filename, { type: mime })
  } catch {
    return null
  }
}
