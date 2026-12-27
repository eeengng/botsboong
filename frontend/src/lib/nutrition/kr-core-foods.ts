// Embedded offline Korean core food DB (per 100g, based on Korean MFDS reference values).
// Provides 0ms instant search for everyday Korean fitness & meal foods with space-insensitive
// and synonym matching — zero API key or network required.
import type { FoodItem } from '../../types/model.ts'

interface CoreEntry {
  id: string
  name: string
  servingG: number
  kcal: number
  p: number
  c: number
  f: number
  alias?: string
}

const CORE_LIST: readonly CoreEntry[] = [
  // Protein & Meat
  { id: 'kr-core:chicken-breast', name: '닭가슴살 (생/삶은)', servingG: 100, kcal: 109, p: 23.1, c: 0, f: 1.2, alias: '닭 가슴살 치킨브레스트' },
  { id: 'kr-core:chicken-breast-smoked', name: '훈제 닭가슴살', servingG: 100, kcal: 125, p: 24.5, c: 1.5, f: 2.0, alias: '스팀 닭가슴살' },
  { id: 'kr-core:chicken-tender', name: '닭안심살', servingG: 100, kcal: 108, p: 23.5, c: 0, f: 1.0, alias: '닭 안심' },
  { id: 'kr-core:chicken-thigh', name: '닭다리살 (껍질 제거)', servingG: 100, kcal: 121, p: 19.6, c: 0, f: 4.1, alias: '닭정육' },
  { id: 'kr-core:egg-whole', name: '계란 (삶은 달걀)', servingG: 50, kcal: 147, p: 12.6, c: 1.1, f: 10.0, alias: '달걀 구운란 반숙란' },
  { id: 'kr-core:egg-white', name: '계란 흰자 (난백)', servingG: 35, kcal: 52, p: 10.9, c: 0.7, f: 0.2, alias: '달걀흰자 흰자' },
  { id: 'kr-core:beef-round', name: '소고기 우둔살', servingG: 100, kcal: 132, p: 22.0, c: 0.2, f: 4.3, alias: '우둔 설도 소고기' },
  { id: 'kr-core:beef-tenderloin', name: '소고기 안심', servingG: 100, kcal: 155, p: 21.3, c: 0.2, f: 7.2, alias: '소안심 스테이크' },
  { id: 'kr-core:beef-sirloin', name: '소고기 등심', servingG: 100, kcal: 218, p: 19.5, c: 0.2, f: 15.0, alias: '소등심 한우' },
  { id: 'kr-core:pork-tenderloin', name: '돼지고기 안심', servingG: 100, kcal: 117, p: 22.2, c: 0.1, f: 2.8, alias: '돼지안심' },
  { id: 'kr-core:pork-front', name: '돼지고기 앞다리살', servingG: 100, kcal: 168, p: 19.8, c: 0.2, f: 9.5, alias: '전지 수육' },
  { id: 'kr-core:pork-neck', name: '돼지고기 목살', servingG: 100, kcal: 205, p: 18.6, c: 0.2, f: 14.0, alias: '목심' },
  { id: 'kr-core:pork-belly', name: '삼겹살 (구이)', servingG: 100, kcal: 331, p: 17.2, c: 0.2, f: 28.4, alias: '돼지고기 삼겹살' },
  { id: 'kr-core:tofu', name: '두부 (부침/찌개용)', servingG: 100, kcal: 84, p: 9.3, c: 2.3, f: 4.5, alias: '모두부 순두부' },
  { id: 'kr-core:salmon', name: '연어 (생/구이)', servingG: 100, kcal: 161, p: 20.4, c: 0, f: 8.4, alias: '연어회 훈제연어' },
  { id: 'kr-core:mackerel', name: '고등어 구이', servingG: 100, kcal: 220, p: 21.5, c: 0.3, f: 14.5, alias: '고등어' },
  { id: 'kr-core:tuna-can', name: '참치캔 (기름 뺀 라이트)', servingG: 100, kcal: 116, p: 25.5, c: 0.2, f: 1.0, alias: '동원참치 살코기참치' },
  { id: 'kr-core:shrimp', name: '새우 (삶은 칵테일새우)', servingG: 100, kcal: 99, p: 20.9, c: 0.2, f: 1.1, alias: '새우살' },
  { id: 'kr-core:squid', name: '오징어 (데친 것)', servingG: 100, kcal: 92, p: 18.2, c: 0.8, f: 1.4, alias: '오징어숙회' },
  { id: 'kr-core:duck-smoked', name: '훈제오리', servingG: 100, kcal: 245, p: 17.8, c: 2.0, f: 18.5, alias: '오리고기' },

  // Grains & Carbs
  { id: 'kr-core:white-rice', name: '백미밥 (쌀밥)', servingG: 210, kcal: 145, p: 2.7, c: 32.1, f: 0.3, alias: '공기밥 햇반 흰쌀밥 밥' },
  { id: 'kr-core:brown-rice', name: '현미밥', servingG: 210, kcal: 153, p: 3.2, c: 32.6, f: 1.1, alias: '햇반현미 현미' },
  { id: 'kr-core:multigrain-rice', name: '잡곡밥 (흑미/현미)', servingG: 210, kcal: 150, p: 3.4, c: 32.0, f: 0.9, alias: '오곡밥 잡곡' },
  { id: 'kr-core:sweet-potato', name: '고구마 (찐/군고구마)', servingG: 150, kcal: 130, p: 1.6, c: 30.8, f: 0.2, alias: '꿀고구마 밤고구마' },
  { id: 'kr-core:potato', name: '감자 (삶은 감자)', servingG: 150, kcal: 77, p: 2.0, c: 17.5, f: 0.1, alias: '찐감자' },
  { id: 'kr-core:oatmeal', name: '오트밀 (귀리)', servingG: 40, kcal: 372, p: 13.5, c: 66.0, f: 6.5, alias: '롤드오츠 퀵오츠' },
  { id: 'kr-core:bread-white', name: '식빵 (우유식빵)', servingG: 40, kcal: 265, p: 8.5, c: 49.0, f: 3.8, alias: '토스트 빵' },
  { id: 'kr-core:bread-whole', name: '통밀 식빵', servingG: 40, kcal: 247, p: 10.2, c: 43.0, f: 3.4, alias: '통밀빵 호밀빵' },
  { id: 'kr-core:bagel', name: '플레인 베이글', servingG: 100, kcal: 257, p: 10.0, c: 50.5, f: 1.6, alias: '베이글' },
  { id: 'kr-core:corn', name: '옥수수 (삶은 찰옥수수)', servingG: 150, kcal: 106, p: 3.4, c: 21.0, f: 1.5, alias: '대학찰옥수수' },
  { id: 'kr-core:pasta-cooked', name: '파스타면 (삶은 것)', servingG: 200, kcal: 158, p: 5.8, c: 30.9, f: 0.9, alias: '스파게티' },

  // Dairy & Plant Milk
  { id: 'kr-core:greek-yogurt', name: '그릭요거트 (무가당 플레인)', servingG: 100, kcal: 95, p: 10.0, c: 4.0, f: 4.5, alias: '그릭 요거트 꾸덕' },
  { id: 'kr-core:greek-yogurt-0', name: '무지방 그릭요거트 (0%)', servingG: 100, kcal: 59, p: 10.3, c: 3.6, f: 0.2, alias: '커클랜드 그릭요거트 0%' },
  { id: 'kr-core:milk', name: '우유 (일반 흰우유)', servingG: 200, kcal: 62, p: 3.2, c: 4.8, f: 3.4, alias: '서울우유 멸균우유' },
  { id: 'kr-core:milk-lowfat', name: '저지방 우유', servingG: 200, kcal: 44, p: 3.3, c: 4.9, f: 1.2, alias: '저지방우유' },
  { id: 'kr-core:soymilk-unsweet', name: '무가당 두유', servingG: 190, kcal: 42, p: 4.2, c: 1.8, f: 2.1, alias: '매일두유 99.9 두유' },
  { id: 'kr-core:almond-milk', name: '아몬드 브리즈 (언스위트)', servingG: 190, kcal: 18, p: 0.6, c: 0.8, f: 1.3, alias: '아몬드밀크' },
  { id: 'kr-core:cheese-slice', name: '체다 슬라이스 치즈', servingG: 18, kcal: 315, p: 19.5, c: 4.0, f: 24.5, alias: '치즈' },

  // Fruits, Vegetables & Nuts
  { id: 'kr-core:banana', name: '바나나', servingG: 110, kcal: 89, p: 1.1, c: 22.8, f: 0.3, alias: '바나나 1개' },
  { id: 'kr-core:apple', name: '사과', servingG: 200, kcal: 52, p: 0.3, c: 13.8, f: 0.2, alias: '사과 1개' },
  { id: 'kr-core:cherry-tomato', name: '방울토마토', servingG: 100, kcal: 18, p: 0.9, c: 3.9, f: 0.2, alias: '토마토' },
  { id: 'kr-core:blueberry', name: '블루베리', servingG: 50, kcal: 57, p: 0.7, c: 14.5, f: 0.3, alias: '냉동블루베리' },
  { id: 'kr-core:avocado', name: '아보카도', servingG: 100, kcal: 160, p: 2.0, c: 8.5, f: 14.7, alias: '아보카도' },
  { id: 'kr-core:broccoli', name: '브로콜리 (데친 것)', servingG: 100, kcal: 35, p: 2.4, c: 7.2, f: 0.4, alias: '브로콜리' },
  { id: 'kr-core:salad-mix', name: '양상추/샐러드 야채 믹스', servingG: 100, kcal: 17, p: 1.2, c: 3.3, f: 0.2, alias: '샐러드 채소' },
  { id: 'kr-core:kimchi', name: '배추김치', servingG: 50, kcal: 23, p: 1.7, c: 3.8, f: 0.4, alias: '김치' },
  { id: 'kr-core:almond', name: '아몬드 (구운 아몬드)', servingG: 25, kcal: 598, p: 21.0, c: 21.0, f: 52.5, alias: '견과류 아몬드' },
  { id: 'kr-core:peanut-butter', name: '땅콩버터 (무가당 100%)', servingG: 15, kcal: 598, p: 25.0, c: 20.0, f: 50.0, alias: '피넛버터' },
  { id: 'kr-core:olive-oil', name: '올리브유 (엑스트라버진)', servingG: 10, kcal: 884, p: 0, c: 0, f: 100, alias: '올리브오일 식용유' },

  // Korean Everyday Dishes
  { id: 'kr-core:kimchi-stew', name: '김치찌개 (돼지고기)', servingG: 400, kcal: 62, p: 4.5, c: 3.5, f: 3.3, alias: '돼지김치찌개' },
  { id: 'kr-core:doenjang-stew', name: '된장찌개', servingG: 400, kcal: 42, p: 3.2, c: 4.0, f: 1.5, alias: '차돌된장찌개' },
  { id: 'kr-core:seaweed-soup', name: '소고기 미역국', servingG: 400, kcal: 36, p: 3.0, c: 2.0, f: 1.8, alias: '미역국' },
  { id: 'kr-core:bulgogi', name: '소불고기', servingG: 200, kcal: 165, p: 15.0, c: 9.0, f: 7.5, alias: '불고기' },
  { id: 'kr-core:jeyuk', name: '제육볶음', servingG: 200, kcal: 195, p: 14.5, c: 10.5, f: 10.8, alias: '돼지불백' },
  { id: 'kr-core:bibimbap', name: '비빔밥', servingG: 450, kcal: 132, p: 5.2, c: 21.5, f: 2.8, alias: '돌솥비빔밥' },
  { id: 'kr-core:gimbap', name: '야채 김밥 (1줄)', servingG: 240, kcal: 156, p: 4.8, c: 26.5, f: 3.4, alias: '김밥 참치김밥' },
  { id: 'kr-core:tteokbokki', name: '떡볶이', servingG: 250, kcal: 152, p: 3.5, c: 32.0, f: 1.2, alias: '국물떡볶이' },
  { id: 'kr-core:ramen', name: '라면 (봉지라면 조리)', servingG: 500, kcal: 100, p: 2.1, c: 15.8, f: 3.2, alias: '신라면 진라면' },
  { id: 'kr-core:samgyetang', name: '삼계탕', servingG: 800, kcal: 112, p: 10.8, c: 5.5, f: 5.0, alias: '닭백숙' },
  { id: 'kr-core:pork-cutlet', name: '돈까스 (등심)', servingG: 200, kcal: 278, p: 16.5, c: 18.0, f: 15.5, alias: '돈가스' },
  { id: 'kr-core:fried-chicken', name: '후라이드 치킨', servingG: 200, kcal: 275, p: 21.0, c: 11.5, f: 16.0, alias: '치킨' },
  { id: 'kr-core:subway-chicken', name: '닭가슴살 샐러드', servingG: 250, kcal: 78, p: 11.0, c: 4.5, f: 1.8, alias: '치킨샐러드 포케' },
  { id: 'kr-core:protein-shake-rtd', name: '단백질 음료 (RTD 250ml)', servingG: 250, kcal: 54, p: 8.0, c: 3.2, f: 0.9, alias: '셀렉스 하이뮨 더단백 프로틴음료' },

  // Beverages
  { id: 'kr-core:americano', name: '아메리카노 (무가당)', servingG: 355, kcal: 3, p: 0.2, c: 0.4, f: 0, alias: '아이스아메리카노 커피' },
  { id: 'kr-core:cafe-latte', name: '카페라떼 (무가당)', servingG: 355, kcal: 45, p: 2.4, c: 3.8, f: 2.2, alias: '라떼' },
  { id: 'kr-core:zero-cola', name: '제로 콜라 (무설탕)', servingG: 355, kcal: 0, p: 0, c: 0, f: 0, alias: '콜라제로 펩시제로 사이다제로' },
]

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '')

/** Searches the embedded offline Korean core food DB in 0ms (space-insensitive + synonym support). */
export function searchKoreanCoreFoods(query: string, limit: number = 10): FoodItem[] {
  const raw = String(query || '').trim().toLowerCase()
  const compact = norm(raw)
  if (!compact) return []
  const tokens = raw.split(/\s+/).filter(Boolean)

  const scored: { item: CoreEntry; score: number }[] = []
  for (const entry of CORE_LIST) {
    const hay = norm(`${entry.name} ${entry.alias || ''}`)
    const nameCompact = norm(entry.name)
    let score = 0
    if (nameCompact === compact) score = 100
    else if (nameCompact.startsWith(compact)) score = 80
    else if (nameCompact.includes(compact)) score = 60
    else if (hay.includes(compact)) score = 45
    else if (tokens.length > 1 && tokens.every(tk => hay.includes(norm(tk)))) score = 35
    if (score > 0) scored.push({ item: entry, score })
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length)
  return scored.slice(0, limit).map(({ item }) => ({
    id: item.id,
    name: item.name,
    servingG: item.servingG,
    per100g: { kcal: item.kcal, protein: item.p, carbs: item.c, fat: item.f },
    source: 'kr' as const,
  }))
}
