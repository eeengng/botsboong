/* Built-in nutrition search & barcode proxy (Korean MFDS Public Data API + Open Food Facts).
 *
 * Keeps the Korean MFDS service key (MFDS_API_KEY) on the server, shields web browsers from
 * third-party CORS limits, and caches repeated queries in memory so daily API quotas last.
 *
 * Environment variables:
 *   MFDS_API_KEY  - data.go.kr service key (decoded or URL-encoded; optional)
 *   MFDS_API_URL  - override MFDS endpoint (default: FoodNtrCpntDbInfo02/getFoodNtrCpntDbInq02)
 *   OFF_BASE_URL  - override Open Food Facts host (default: https://world.openfoodfacts.org)
 */

const DEFAULT_MFDS_URL = 'https://apis.data.go.kr/1471000/FoodNtrCpntDbInfo03/getFoodNtrCpntDbInq03';
const DEFAULT_OFF_URL = 'https://world.openfoodfacts.org';
const OFF_FIELDS = 'code,product_name,product_name_ko,brands,serving_size,serving_quantity,nutriments';
const UA = 'openGym/1.4.7 (+https://opengym.ch)';
const HANGUL_RE = /[가-힣]/;

const round1 = v => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
};
const roundKcal = v => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};
const num = v => {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(/,/g, '').trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export function parseServingGrams(raw, fallback = 100) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  const m = /(\d+(?:\.\d+)?)/.exec(String(raw || '').replace(/,/g, ''));
  if (!m) return fallback;
  const v = Number(m[1]);
  return Number.isFinite(v) && v > 0 && v < 10000 ? Math.round(v) : fallback;
}

/** Normalizes a Korean MFDS Food Nutrition DB row to openGym's per-100g FoodItem shape. */
export function normalizeMfdsItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.FOOD_NM_KR || raw.DESC_KOR || '').replace(/_/g, ' ').trim();
  if (!name) return null;
  const code = String(raw.FOOD_CD || raw.NUM || name).trim();
  const brand = String(raw.MAKER_NM || raw.ANIMAL_PLANT || raw.CMPNY_NM || '').trim();
  const servingG = parseServingGrams(raw.SERVING_SIZE ?? raw.Z10500 ?? raw.SERVING_WT, 100);
  const isV2 = 'AMT_NUM1' in raw || 'FOOD_NM_KR' in raw;
  const basisG = isV2 ? parseServingGrams(raw.SERVING_SIZE, 100) : servingG;
  const factor = basisG > 0 && basisG !== 100 && !isV2 ? 100 / basisG : 1;

  const per100g = isV2
    ? {
        kcal: roundKcal(num(raw.AMT_NUM1) * factor),
        protein: round1(num(raw.AMT_NUM3) * factor),
        fat: round1(num(raw.AMT_NUM4) * factor),
        carbs: round1(num(raw.AMT_NUM6 ?? raw.AMT_NUM7) * factor),
        ...(raw.AMT_NUM7 != null && raw.AMT_NUM7 !== '' ? { sugar: round1(num(raw.AMT_NUM7) * factor) } : {}),
        ...(raw.AMT_NUM8 != null && raw.AMT_NUM8 !== '' ? { fiber: round1(num(raw.AMT_NUM8) * factor) } : {}),
        ...(raw.AMT_NUM13 != null && raw.AMT_NUM13 !== '' ? { sodium: Math.round(num(raw.AMT_NUM13) * factor) } : {})
      }
    : {
        kcal: roundKcal(num(raw.NUTR_CONT1) * factor),
        carbs: round1(num(raw.NUTR_CONT2) * factor),
        protein: round1(num(raw.NUTR_CONT3) * factor),
        fat: round1(num(raw.NUTR_CONT4) * factor),
        ...(raw.NUTR_CONT5 != null && raw.NUTR_CONT5 !== '' ? { sugar: round1(num(raw.NUTR_CONT5) * factor) } : {}),
        ...(raw.NUTR_CONT6 != null && raw.NUTR_CONT6 !== '' ? { sodium: Math.round(num(raw.NUTR_CONT6) * factor) } : {})
      };

  return {
    id: `kr:${code}`,
    name: name.slice(0, 120),
    ...(brand && brand !== '해당없음' ? { brand: brand.slice(0, 80) } : {}),
    servingG,
    per100g,
    source: 'kr'
  };
}

/** Normalizes an Open Food Facts product to openGym's per-100g FoodItem shape. */
export function normalizeOffProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.product_name_ko || raw.product_name || raw.generic_name || '').trim();
  if (!name) return null;
  const nut = raw.nutriments && typeof raw.nutriments === 'object' ? raw.nutriments : {};
  const kcal = roundKcal(num(nut['energy-kcal_100g'] ?? nut['energy-kcal']) || num(nut.energy_100g) / 4.184);
  const sodiumG = nut.sodium_100g != null ? num(nut.sodium_100g) : (nut.salt_100g != null ? num(nut.salt_100g) * 0.393 : null);
  const code = String(raw.code || raw._id || name).trim();
  const brand = String(raw.brands || '').split(',')[0]?.trim() || '';
  const servingG = parseServingGrams(raw.serving_quantity ?? raw.serving_size, 100);

  return {
    id: `off:${code}`,
    name: name.slice(0, 120),
    ...(brand ? { brand: brand.slice(0, 80) } : {}),
    ...(code && /^\d{6,18}$/.test(code) ? { barcode: code } : {}),
    servingG,
    per100g: {
      kcal,
      protein: round1(num(nut.proteins_100g)),
      carbs: round1(num(nut.carbohydrates_100g)),
      fat: round1(num(nut.fat_100g)),
      ...(nut.fiber_100g != null ? { fiber: round1(num(nut.fiber_100g)) } : {}),
      ...(nut.sugars_100g != null ? { sugar: round1(num(nut.sugars_100g)) } : {}),
      ...(sodiumG != null ? { sodium: Math.round(sodiumG * 1000) } : {})
    },
    source: 'off'
  };
}

/** Encodes a data.go.kr serviceKey once (avoiding double-encoding an already percent-encoded key). */
export function encodeServiceKey(rawKey) {
  const k = String(rawKey || '').trim();
  if (!k) return '';
  return /%[0-9A-Fa-f]{2}/.test(k) ? k : encodeURIComponent(k);
}

/** Extracts the item array from the various JSON shapes data.go.kr returns. */
export function extractMfdsRows(body) {
  if (!body || typeof body !== 'object') return [];
  const inner = body.body || body.response?.body || body.I2790 || body;
  const items = inner?.items ?? inner?.row ?? [];
  if (Array.isArray(items)) return items;
  if (items && Array.isArray(items.item)) return items.item;
  if (items && typeof items.item === 'object') return [items.item];
  return [];
}

export function createNutritionProxy({
  mfdsKey = process.env.MFDS_API_KEY || '',
  mfdsUrl = process.env.MFDS_API_URL || DEFAULT_MFDS_URL,
  offBase = process.env.OFF_BASE_URL || DEFAULT_OFF_URL,
  geminiKey = process.env.NUTRITION_VISION_API_KEY || process.env.GEMINI_API_KEY || '',
  openaiKey = process.env.OPENAI_API_KEY || '',
  fetchImpl = globalThis.fetch,
  cacheMs = 10 * 60 * 1000,
  maxCache = 500,
  now = Date.now
} = {}) {
  const cache = new Map();
  const keyEncoded = encodeServiceKey(mfdsKey);
  const offHost = String(offBase || DEFAULT_OFF_URL).replace(/\/+$/, '');

  const getCached = k => {
    const hit = cache.get(k);
    if (!hit) return null;
    if (hit.exp <= now()) { cache.delete(k); return null; }
    return hit.val;
  };
  const setCached = (k, val) => {
    if (cache.size >= maxCache) {
      const first = cache.keys().next().value;
      if (first !== undefined) cache.delete(first);
    }
    cache.set(k, { exp: now() + cacheMs, val });
  };

  async function queryMfds(q, limit) {
    if (!keyEncoded) return { status: 'unconfigured', items: [] };
    const sep = mfdsUrl.includes('?') ? '&' : '?';
    const url = `${mfdsUrl}${sep}serviceKey=${keyEncoded}&type=json&pageNo=1&numOfRows=${limit}&FOOD_NM_KR=${encodeURIComponent(q)}`;
    try {
      const r = await fetchImpl(url, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: AbortSignal.timeout?.(8000)
      });
      if (!r.ok) return { status: 'error', items: [] };
      const body = await r.json();
      const items = extractMfdsRows(body).map(normalizeMfdsItem).filter(Boolean);
      return { status: 'ok', items };
    } catch {
      return { status: 'error', items: [] };
    }
  }

  async function queryOff(q, limit) {
    const url = `${offHost}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=${limit}&fields=${OFF_FIELDS}`;
    try {
      const r = await fetchImpl(url, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: AbortSignal.timeout?.(8000)
      });
      if (!r.ok) return { status: 'error', items: [] };
      const body = await r.json();
      const items = (Array.isArray(body?.products) ? body.products : []).map(normalizeOffProduct).filter(Boolean);
      return { status: 'ok', items };
    } catch {
      return { status: 'error', items: [] };
    }
  }

  return {
    mfdsConfigured: Boolean(keyEncoded),

    async search({ q, source = 'all', limit = 20 } = {}) {
      const term = String(q || '').trim().slice(0, 80);
      if (!term) return { items: [], sources: {} };
      const src = source === 'kr' || source === 'off' ? source : 'all';
      const cap = Math.max(1, Math.min(40, Math.round(Number(limit) || 20)));
      const ck = `s:${src}:${cap}:${term.toLowerCase()}`;
      const hit = getCached(ck);
      if (hit) return hit;

      const wantKr = src === 'all' || src === 'kr';
      const wantOff = src === 'all' || src === 'off';
      const [kr, off] = await Promise.all([
        wantKr ? queryMfds(term, cap) : Promise.resolve(null),
        wantOff ? queryOff(term, cap) : Promise.resolve(null)
      ]);

      const sources = {};
      if (kr) sources.kr = kr.status;
      if (off) sources.off = off.status;

      const krItems = kr ? kr.items : [];
      const offItems = off ? off.items : [];
      // Put Korean MFDS entries first when the query contains Hangul or 'kr' was selected.
      const items = (HANGUL_RE.test(term) || src === 'kr')
        ? [...krItems, ...offItems].slice(0, cap * 2)
        : [...offItems, ...krItems].slice(0, cap * 2);

      const out = { items, sources };
      if (items.length || (kr?.status !== 'error' && off?.status !== 'error')) setCached(ck, out);
      return out;
    },

    async barcode(rawCode) {
      const code = String(rawCode || '').replace(/[^\dA-Za-z-]/g, '').trim();
      if (!code || code.length < 4 || code.length > 32) return { item: null, source: null };
      const ck = `b:${code}`;
      const hit = getCached(ck);
      if (hit) return hit;

      try {
        const r = await fetchImpl(`${offHost}/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`, {
          headers: { Accept: 'application/json', 'User-Agent': UA },
          signal: AbortSignal.timeout?.(8000)
        });
        if (r.ok) {
          const body = await r.json();
          if (body?.status === 1 && body.product) {
            const item = normalizeOffProduct({ code, ...body.product });
            if (item) {
              const out = { item, source: 'off' };
              setCached(ck, out);
              return out;
            }
          }
        }
      } catch {
        // Return null cleanly on network failure.
      }
      return { item: null, source: null };
    },

    visionConfigured: Boolean(geminiKey || openaiKey),

    /**
     * Parses one or more protein supplement purchase receipts, price screenshots, or nutrition
     * label images into structured fields using Gemini or OpenAI vision API when configured.
     */
    async parseProteinImage({ imageBase64, mimeType = 'image/jpeg', images } = {}) {
      const list = Array.isArray(images) && images.length
        ? images.slice(0, 6).map(img => ({
            b64: String(img?.base64 || img?.imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim(),
            mime: /^image\/(jpeg|jpg|png|webp)$/i.test(img?.mimeType || '') ? img.mimeType : 'image/jpeg'
          })).filter(x => x.b64 && x.b64.length <= 6 * 1024 * 1024)
        : (() => {
            const b64 = String(imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
            if (!b64 || b64.length > 6 * 1024 * 1024) return [];
            const mime = /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType) ? mimeType : 'image/jpeg';
            return [{ b64, mime }];
          })();
      if (!list.length) return { mode: 'error', parsed: {}, message: 'invalid-image' };
      if (!geminiKey && !openaiKey) return { mode: 'unconfigured', parsed: {} };

      const prompt = [
        'Extract protein supplement purchase/price/nutrition details across ALL provided screenshots (e.g. price page + nutrition facts table).',
        'Return ONLY a single JSON object (no markdown) with optional keys:',
        '{"name":string,"brand":string,"flavor":string,"packGrams":number,"packCount":number,"totalGrams":number,"servingG":number,"proteinPerServingG":number,"kcalPerServing":number,"carbsPerServingG":number,"fatPerServingG":number,"price":number}.',
        'IMPORTANT: If a listing sells multiple tubs/packs (e.g. "700g, 2개"), set packGrams=700, packCount=2, and totalGrams=1400. Convert kg/lb to grams. price must be the total checkout/sale integer in KRW. Omit unknown keys.'
      ].join(' ');

      try {
        let rawText = '';
        if (geminiKey) {
          const parts = [
            { text: prompt },
            ...list.map(img => ({ inline_data: { mime_type: img.mime, data: img.b64 } }))
          ];
          const r = await fetchImpl(
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
              body: JSON.stringify({
                contents: [{ parts }],
                generationConfig: { responseMimeType: 'application/json', temperature: 0 }
              }),
              signal: AbortSignal.timeout?.(24000)
            }
          );
          if (!r.ok) return { mode: 'error', parsed: {}, message: 'vision-status-' + r.status };
          const body = await r.json();
          rawText = body?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || '';
        } else if (openaiKey) {
          const content = [
            { type: 'text', text: prompt },
            ...list.map(img => ({ type: 'image_url', image_url: { url: `data:${img.mime};base64,${img.b64}` } }))
          ];
          const r = await fetchImpl('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
            body: JSON.stringify({
              model: 'gpt-4o-mini',
              temperature: 0,
              response_format: { type: 'json_object' },
              messages: [{ role: 'user', content }]
            }),
            signal: AbortSignal.timeout?.(24000)
          });
          if (!r.ok) return { mode: 'error', parsed: {}, message: 'vision-status-' + r.status };
          const body = await r.json();
          rawText = body?.choices?.[0]?.message?.content || '';
        }

        const cleaned = sanitizeParsedProtein(extractJsonObject(rawText));
        return { mode: 'ai', parsed: cleaned };
      } catch {
        return { mode: 'error', parsed: {}, message: 'vision-failed' };
      }
    }
  };
}

export function extractJsonObject(text) {
  const s = String(text || '').trim();
  if (!s) return {};
  try { return JSON.parse(s); } catch { /* strip fenced block */ }
  const m = /\{[\s\S]*\}/.exec(s);
  if (!m) return {};
  try { return JSON.parse(m[0]); } catch { return {}; }
}

export function sanitizeParsedProtein(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const out = {};
  if (typeof obj.name === 'string' && obj.name.trim()) out.name = obj.name.trim().slice(0, 120);
  if (typeof obj.brand === 'string' && obj.brand.trim()) out.brand = obj.brand.trim().slice(0, 80);
  if (typeof obj.flavor === 'string' && obj.flavor.trim()) out.flavor = obj.flavor.trim().slice(0, 60);
  const posInt = (v, min, max) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const posDec = (v, min, max) => {
    const n = Math.round(Number(v) * 10) / 10;
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const pgPack = posInt(obj.packGrams, 50, 50000); if (pgPack != null) out.packGrams = pgPack;
  const pc = posInt(obj.packCount, 1, 50); if (pc != null) out.packCount = pc;
  const tg = posInt(obj.totalGrams, 50, 100000);
  if (tg != null) out.totalGrams = tg;
  else if (out.packGrams != null) out.totalGrams = out.packGrams * (out.packCount || 1);
  if (out.packGrams == null && out.totalGrams != null) {
    out.packCount = out.packCount || 1;
    out.packGrams = Math.round(out.totalGrams / out.packCount);
  }
  const sg = posDec(obj.servingG, 5, 200); if (sg != null) out.servingG = sg;
  const pg = posDec(obj.proteinPerServingG, 1, 100); if (pg != null) out.proteinPerServingG = pg;
  const kc = posInt(obj.kcalPerServing, 10, 1500); if (kc != null) out.kcalPerServing = kc;
  const cg = posDec(obj.carbsPerServingG, 0, 150); if (cg != null) out.carbsPerServingG = cg;
  const fg = posDec(obj.fatPerServingG, 0, 100); if (fg != null) out.fatPerServingG = fg;
  const pr = posInt(obj.price, 1000, 2000000); if (pr != null) out.price = pr;
  return out;
}
