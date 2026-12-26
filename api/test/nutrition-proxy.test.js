import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createNutritionProxy, encodeServiceKey, extractMfdsRows, normalizeMfdsItem, normalizeOffProduct
} from '../nutrition-proxy.js';

test('encodeServiceKey avoids double-encoding already percent-encoded data.go.kr keys', () => {
  assert.equal(encodeServiceKey('abc+def/ghi=='), 'abc%2Bdef%2Fghi%3D%3D');
  assert.equal(encodeServiceKey('abc%2Bdef%2Fghi%3D%3D'), 'abc%2Bdef%2Fghi%3D%3D');
  assert.equal(encodeServiceKey(''), '');
});

test('extractMfdsRows & normalizeMfdsItem handle FoodNtrCpntDbInfo02 and legacy I2790 payloads', () => {
  const rows = extractMfdsRows({
    body: {
      items: [
        {
          FOOD_CD: 'D000101',
          FOOD_NM_KR: '닭가슴살 훈제',
          MAKER_NM: '하림',
          SERVING_SIZE: '100g',
          AMT_NUM1: '130',
          AMT_NUM3: '27.5',
          AMT_NUM4: '1.8',
          AMT_NUM7: '1.0',
          AMT_NUM8: '0.2',
          AMT_NUM13: '420'
        }
      ]
    }
  });
  assert.equal(rows.length, 1);
  assert.deepEqual(normalizeMfdsItem(rows[0]), {
    id: 'kr:D000101',
    name: '닭가슴살 훈제',
    brand: '하림',
    servingG: 100,
    per100g: { kcal: 130, protein: 27.5, fat: 1.8, carbs: 1, sugar: 0.2, sodium: 420 },
    source: 'kr'
  });

  const wrapped = extractMfdsRows({ response: { body: { items: { item: { DESC_KOR: '고구마', SERVING_WT: '150', NUTR_CONT1: '195', NUTR_CONT2: '45', NUTR_CONT3: '3', NUTR_CONT4: '0.3' } } } } });
  assert.equal(wrapped.length, 1);
  const norm = normalizeMfdsItem(wrapped[0]);
  assert.equal(norm.name, '고구마');
  assert.equal(norm.servingG, 150);
  assert.equal(norm.per100g.kcal, 130);
});

test('createNutritionProxy prioritizes Korean MFDS for Hangul queries, caches results, and handles barcodes', async () => {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(String(url));
    if (String(url).includes('data.go.kr')) {
      return new Response(JSON.stringify({
        body: {
          items: [{ FOOD_CD: 'K1', FOOD_NM_KR: '현미밥', SERVING_SIZE: '100g', AMT_NUM1: '153', AMT_NUM3: '3.2', AMT_NUM4: '1.1', AMT_NUM7: '32.6' }]
        }
      }), { status: 200 });
    }
    if (String(url).includes('/api/v2/product/8801056028817')) {
      return new Response(JSON.stringify({
        status: 1,
        product: { product_name_ko: '프로틴 음료', brands: '셀렉스', serving_quantity: 250, nutriments: { 'energy-kcal_100g': 52, proteins_100g: 8, carbohydrates_100g: 3, fat_100g: 1 } }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      products: [{ code: '123456', product_name: 'Brown Rice', nutriments: { 'energy-kcal_100g': 150, proteins_100g: 3, carbohydrates_100g: 32, fat_100g: 1 } }]
    }), { status: 200 });
  };

  const proxy = createNutritionProxy({ mfdsKey: 'test+key', fetchImpl });
  const r1 = await proxy.search({ q: '현미밥', source: 'all' });
  assert.equal(r1.sources.kr, 'ok');
  assert.equal(r1.sources.off, 'ok');
  assert.equal(r1.items[0].source, 'kr');
  assert.equal(r1.items[1].source, 'off');
  assert.equal(calls.length, 2);

  // Second identical search hits the in-memory cache.
  const r2 = await proxy.search({ q: '현미밥', source: 'all' });
  assert.equal(r2.items.length, 2);
  assert.equal(calls.length, 2);

  const b = await proxy.barcode('8801056028817');
  assert.equal(b.source, 'off');
  assert.equal(b.item.name, '프로틴 음료');
  assert.equal(b.item.barcode, '8801056028817');

  // Unconfigured MFDS key reports 'unconfigured' without throwing.
  const noKeyProxy = createNutritionProxy({ mfdsKey: '', fetchImpl });
  const r3 = await noKeyProxy.search({ q: '현미밥', source: 'kr' });
  assert.equal(r3.sources.kr, 'unconfigured');
  assert.deepEqual(r3.items, []);
  assert.ok(normalizeOffProduct({ code: '999', product_name: 'Oats', nutriments: { 'energy-kcal_100g': 389 } }));
});

test('parseProteinImage extracts protein receipt data via Gemini vision and handles unconfigured mode', async () => {
  const unconf = createNutritionProxy({ geminiKey: '', openaiKey: '' });
  const r0 = await unconf.parseProteinImage({ imageBase64: 'YWJj', mimeType: 'image/png' });
  assert.equal(r0.mode, 'unconfigured');
  assert.deepEqual(r0.parsed, {});

  const fetchImpl = async () => new Response(JSON.stringify({
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            name: '마이프로틴 임팩트 웨이',
            brand: 'Myprotein',
            totalGrams: 2500,
            servingG: 30,
            proteinPerServingG: 21,
            kcalPerServing: 114,
            price: 64900
          })
        }]
      }
    }]
  }), { status: 200 });

  const proxy = createNutritionProxy({ geminiKey: 'test-gemini-key', fetchImpl });
  const r1 = await proxy.parseProteinImage({ imageBase64: 'YWJj', mimeType: 'image/jpeg' });
  assert.equal(r1.mode, 'ai');
  assert.equal(r1.parsed.name, '마이프로틴 임팩트 웨이');
  assert.equal(r1.parsed.totalGrams, 2500);
  assert.equal(r1.parsed.price, 64900);
});
