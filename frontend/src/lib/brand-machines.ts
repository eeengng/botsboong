// 8-Brand Commercial Gym Machine Presets (72 signature machines).
// Each preset inherits the shipped 3D animation, still thumbnail, muscle map, and cues from its
// matching base exercise in EXDB (0 KB extra media), while remaining a first-class built-in
// catalogue entry — so users can search by brand (KR/EN), filter by brand, track progression,
// and attach their own gym machine photo/video via OwnExerciseMedia with 1-tap 3D toggle.
import type { CatalogueExercise } from '../types/library.ts'

export interface MachineBrandMeta {
  id: string
  name: string
  ko: string
  aliases: string[]
}

export interface BrandMachineSpec {
  id: string
  brandId: string
  baseId: string
  n: string
  ko: string
}

export const MACHINE_BRANDS: MachineBrandMeta[] = [
  { id: 'cybex', name: 'Cybex', ko: '싸이벡스', aliases: ['cybex', '싸이벡스', '사이벡스', '이글', 'eagle'] },
  { id: 'hammer', name: 'Hammer Strength', ko: '해머스트렝스', aliases: ['hammer strength', 'hammer', '해머스트렝스', '해머', '아이소', 'iso'] },
  { id: 'newtech', name: 'Newtech', ko: '뉴텍', aliases: ['newtech', '뉴텍', '토크', 'torque', '어드밴스', '엠토크'] },
  { id: 'lifefitness', name: 'Life Fitness', ko: '라이프 휘트니스', aliases: ['life fitness', 'lifefitness', '라이프휘트니스', '라이프 휘트니스', '라이프피트니스', '인시그니아'] },
  { id: 'panatta', name: 'Panatta', ko: '파나타', aliases: ['panatta', '파나타', '모놀리스', 'monolith'] },
  { id: 'nautilus', name: 'Nautilus', ko: '너틸러스', aliases: ['nautilus', '너틸러스', '노틸러스', '니트로', 'nitro'] },
  { id: 'startrac', name: 'Star Trac', ko: '스타트랙', aliases: ['star trac', 'startrac', '스타트랙', '임팩트'] },
  { id: 'gym80', name: 'Gym80', ko: '짐80', aliases: ['gym80', 'gym 80', '짐80', '짐 80', '퓨어크래프트', '시그넘'] },
]

export const MACHINE_BRAND_BY_ID: Record<string, MachineBrandMeta> = Object.fromEntries(
  MACHINE_BRANDS.map(b => [b.id, b]),
)

export const BRAND_MACHINE_SPECS: BrandMachineSpec[] = [
  // 1. Cybex (싸이벡스) — 9
  { id: 'bm-cybex-chest-press', brandId: 'cybex', baseId: '0577', n: 'Cybex Eagle NX Chest Press', ko: '싸이벡스 이글 NX 체스트 프레스' },
  { id: 'bm-cybex-incline-press', brandId: 'cybex', baseId: '1299', n: 'Cybex Eagle NX Incline Press', ko: '싸이벡스 이글 NX 인클라인 프레스' },
  { id: 'bm-cybex-fly', brandId: 'cybex', baseId: '1030', n: 'Cybex Eagle NX Fly / Rear Delt', ko: '싸이벡스 이글 NX 펙덱 플라이' },
  { id: 'bm-cybex-pulldown', brandId: 'cybex', baseId: '0579', n: 'Cybex Eagle NX Pulldown', ko: '싸이벡스 이글 NX 랫 풀다운' },
  { id: 'bm-cybex-row', brandId: 'cybex', baseId: '0588', n: 'Cybex Eagle NX Seated Row', ko: '싸이벡스 이글 NX 시티드 로우' },
  { id: 'bm-cybex-overhead-press', brandId: 'cybex', baseId: '1454', n: 'Cybex Eagle NX Overhead Press', ko: '싸이벡스 이글 NX 오버헤드 프레스' },
  { id: 'bm-cybex-squat-press', brandId: 'cybex', baseId: '8375', n: 'Cybex Squat Press', ko: '싸이벡스 스쿼트 프레스' },
  { id: 'bm-cybex-leg-extension', brandId: 'cybex', baseId: '0585', n: 'Cybex Eagle NX Leg Extension', ko: '싸이벡스 이글 NX 레그 익스텐션' },
  { id: 'bm-cybex-seated-leg-curl', brandId: 'cybex', baseId: '0599', n: 'Cybex Eagle NX Seated Leg Curl', ko: '싸이벡스 이글 NX 시티드 레그 컬' },

  // 2. Hammer Strength (해머스트렝스) — 9
  { id: 'bm-hs-iso-chest', brandId: 'hammer', baseId: '0576', n: 'Hammer Strength ISO-Lateral Chest Press', ko: '해머스트렝스 아이소 체스트 프레스' },
  { id: 'bm-hs-iso-incline', brandId: 'hammer', baseId: '2659', n: 'Hammer Strength ISO-Lateral Incline Press', ko: '해머스트렝스 아이소 인클라인 프레스' },
  { id: 'bm-hs-iso-decline', brandId: 'hammer', baseId: '1300', n: 'Hammer Strength ISO-Lateral Decline Press', ko: '해머스트렝스 아이소 디클라인 프레스' },
  { id: 'bm-hs-iso-high-row', brandId: 'hammer', baseId: '2662', n: 'Hammer Strength ISO-Lateral High Row', ko: '해머스트렝스 아이소 하이 로우' },
  { id: 'bm-hs-iso-dy-row', brandId: 'hammer', baseId: '3102', n: 'Hammer Strength ISO-Lateral D.Y. Row', ko: '해머스트렝스 아이소 DY 로우' },
  { id: 'bm-hs-iso-low-row', brandId: 'hammer', baseId: '3102', n: 'Hammer Strength ISO-Lateral Low Row', ko: '해머스트렝스 아이소 로우 로우' },
  { id: 'bm-hs-iso-front-lat', brandId: 'hammer', baseId: '0579', n: 'Hammer Strength ISO-Lateral Front Lat Pulldown', ko: '해머스트렝스 아이소 프론트 랫 풀다운' },
  { id: 'bm-hs-iso-shoulder', brandId: 'hammer', baseId: '0603', n: 'Hammer Strength ISO-Lateral Shoulder Press', ko: '해머스트렝스 아이소 숄더 프레스' },
  { id: 'bm-hs-linear-leg-press', brandId: 'hammer', baseId: '8375', n: 'Hammer Strength Linear Leg Press', ko: '해머스트렝스 리니어 레그 프레스' },

  // 3. Newtech (뉴텍) — 9
  { id: 'bm-newtech-chest-press', brandId: 'newtech', baseId: '0576', n: 'Newtech Torque Chest Press', ko: '뉴텍 토크 체스트 프레스' },
  { id: 'bm-newtech-incline-press', brandId: 'newtech', baseId: '2659', n: 'Newtech Torque Incline Press', ko: '뉴텍 토크 인클라인 프레스' },
  { id: 'bm-newtech-lat-pulldown', brandId: 'newtech', baseId: '0579', n: 'Newtech Torque Lat Pulldown', ko: '뉴텍 토크 랫 풀다운' },
  { id: 'bm-newtech-high-row', brandId: 'newtech', baseId: '2662', n: 'Newtech Torque High Row', ko: '뉴텍 토크 하이 로우' },
  { id: 'bm-newtech-low-row', brandId: 'newtech', baseId: '3102', n: 'Newtech Torque Low Row', ko: '뉴텍 토크 로우 로우' },
  { id: 'bm-newtech-tbar-row', brandId: 'newtech', baseId: '1349', n: 'Newtech Advance T-Bar Row', ko: '뉴텍 어드밴스 티바 로우' },
  { id: 'bm-newtech-shoulder-press', brandId: 'newtech', baseId: '0603', n: 'Newtech Torque Shoulder Press', ko: '뉴텍 토크 숄더 프레스' },
  { id: 'bm-newtech-lateral-raise', brandId: 'newtech', baseId: '0584', n: 'Newtech Advance Lateral Raise', ko: '뉴텍 어드밴스 레터럴 레이즈' },
  { id: 'bm-newtech-v-squat', brandId: 'newtech', baseId: '5516', n: 'Newtech Power V-Squat / Hack Squat', ko: '뉴텍 파워 브이스쿼트 / 핵스쿼트' },

  // 4. Life Fitness (라이프 휘트니스) — 9
  { id: 'bm-lf-chest-press', brandId: 'lifefitness', baseId: '0577', n: 'Life Fitness Insignia Chest Press', ko: '라이프 휘트니스 인시그니아 체스트 프레스' },
  { id: 'bm-lf-pec-fly', brandId: 'lifefitness', baseId: '1030', n: 'Life Fitness Insignia Pec Fly / Rear Delt', ko: '라이프 휘트니스 인시그니아 펙플라이 / 리어델트' },
  { id: 'bm-lf-lat-pulldown', brandId: 'lifefitness', baseId: '0579', n: 'Life Fitness Insignia Lat Pulldown', ko: '라이프 휘트니스 인시그니아 랫 풀다운' },
  { id: 'bm-lf-seated-row', brandId: 'lifefitness', baseId: '0588', n: 'Life Fitness Insignia Seated Row', ko: '라이프 휘트니스 인시그니아 시티드 로우' },
  { id: 'bm-lf-shoulder-press', brandId: 'lifefitness', baseId: '1454', n: 'Life Fitness Insignia Shoulder Press', ko: '라이프 휘트니스 인시그니아 숄더 프레스' },
  { id: 'bm-lf-leg-press', brandId: 'lifefitness', baseId: '8375', n: 'Life Fitness Signature Leg Press', ko: '라이프 휘트니스 시그니처 레그 프레스' },
  { id: 'bm-lf-leg-extension', brandId: 'lifefitness', baseId: '0585', n: 'Life Fitness Insignia Leg Extension', ko: '라이프 휘트니스 인시그니아 레그 익스텐션' },
  { id: 'bm-lf-seated-leg-curl', brandId: 'lifefitness', baseId: '0599', n: 'Life Fitness Insignia Seated Leg Curl', ko: '라이프 휘트니스 인시그니아 시티드 레그 컬' },
  { id: 'bm-lf-ab-crunch', brandId: 'lifefitness', baseId: '1452', n: 'Life Fitness Insignia Abdominal Crunch', ko: '라이프 휘트니스 인시그니아 앱 크런치' },

  // 5. Panatta (파나타) — 9
  { id: 'bm-panatta-super-chest', brandId: 'panatta', baseId: '0576', n: 'Panatta Super Horizontal Bench Press', ko: '파나타 슈퍼 호리즌탈 벤치 프레스' },
  { id: 'bm-panatta-super-incline', brandId: 'panatta', baseId: '2659', n: 'Panatta Super Incline Chest Press', ko: '파나타 슈퍼 인클라인 체스트 프레스' },
  { id: 'bm-panatta-pec-deck', brandId: 'panatta', baseId: '1030', n: 'Panatta Monolith Pectoral Machine', ko: '파나타 모놀리스 펙토랄 플라이' },
  { id: 'bm-panatta-super-high-row', brandId: 'panatta', baseId: '2662', n: 'Panatta Super High Row', ko: '파나타 슈퍼 하이 로우' },
  { id: 'bm-panatta-super-row', brandId: 'panatta', baseId: '3102', n: 'Panatta Super Rowing Circular', ko: '파나타 슈퍼 로잉 서큘러' },
  { id: 'bm-panatta-deltoid-press', brandId: 'panatta', baseId: '0603', n: 'Panatta Super Deltoid Press', ko: '파나타 슈퍼 델토이드 프레스' },
  { id: 'bm-panatta-lateral-raise', brandId: 'panatta', baseId: '1876', n: 'Panatta Standing Lateral Raise', ko: '파나타 스탠딩 레터럴 레이즈' },
  { id: 'bm-panatta-super-pendulum', brandId: 'panatta', baseId: '6523', n: 'Panatta Super Pendulum Squat', ko: '파나타 슈퍼 펜듈럼 스쿼트' },
  { id: 'bm-panatta-hack-squat', brandId: 'panatta', baseId: '5516', n: 'Panatta Super Hack Squat', ko: '파나타 슈퍼 핵 스쿼트' },

  // 6. Nautilus (너틸러스) — 9
  { id: 'bm-nautilus-pullover', brandId: 'nautilus', baseId: '2285', n: 'Nautilus Nitro Pullover', ko: '너틸러스 니트로 풀오버' },
  { id: 'bm-nautilus-chest-press', brandId: 'nautilus', baseId: '0577', n: 'Nautilus Inspiration Chest Press', ko: '너틸러스 인스피레이션 체스트 프레스' },
  { id: 'bm-nautilus-incline-press', brandId: 'nautilus', baseId: '2659', n: 'Nautilus Leverage Incline Press', ko: '너틸러스 레버리지 인클라인 프레스' },
  { id: 'bm-nautilus-lat-pulldown', brandId: 'nautilus', baseId: '0579', n: 'Nautilus Inspiration Lat Pulldown', ko: '너틸러스 인스피레이션 랫 풀다운' },
  { id: 'bm-nautilus-compound-row', brandId: 'nautilus', baseId: '0588', n: 'Nautilus Nitro Compound Row', ko: '너틸러스 니트로 컴파운드 로우' },
  { id: 'bm-nautilus-lateral-raise', brandId: 'nautilus', baseId: '0584', n: 'Nautilus Nitro Lateral Raise', ko: '너틸러스 니트로 레터럴 레이즈' },
  { id: 'bm-nautilus-glute-drive', brandId: 'nautilus', baseId: '6601', n: 'Nautilus Glute Drive', ko: '너틸러스 글루트 드라이브' },
  { id: 'bm-nautilus-leg-extension', brandId: 'nautilus', baseId: '0585', n: 'Nautilus Inspiration Leg Extension', ko: '너틸러스 인스피레이션 레그 익스텐션' },
  { id: 'bm-nautilus-bicep-curl', brandId: 'nautilus', baseId: '0592', n: 'Nautilus Nitro Bicep Curl', ko: '너틸러스 니트로 바이셉 컬' },

  // 7. Star Trac (스타트랙) — 9
  { id: 'bm-startrac-chest-press', brandId: 'startrac', baseId: '0577', n: 'Star Trac Inspiration Chest Press', ko: '스타트랙 인스피레이션 체스트 프레스' },
  { id: 'bm-startrac-pec-fly', brandId: 'startrac', baseId: '1030', n: 'Star Trac Impact Pectoral Fly / Rear Delt', ko: '스타트랙 임팩트 펙 플라이 / 리어델트' },
  { id: 'bm-startrac-lat-pulldown', brandId: 'startrac', baseId: '0579', n: 'Star Trac Inspiration Lat Pulldown', ko: '스타트랙 인스피레이션 랫 풀다운' },
  { id: 'bm-startrac-seated-row', brandId: 'startrac', baseId: '0588', n: 'Star Trac Impact Seated Row', ko: '스타트랙 임팩트 시티드 로우' },
  { id: 'bm-startrac-shoulder-press', brandId: 'startrac', baseId: '1454', n: 'Star Trac Inspiration Shoulder Press', ko: '스타트랙 인스피레이션 숄더 프레스' },
  { id: 'bm-startrac-leg-press', brandId: 'startrac', baseId: '8375', n: 'Star Trac Leverage Angled Leg Press', ko: '스타트랙 레버리지 앵글 레그 프레스' },
  { id: 'bm-startrac-leg-extension', brandId: 'startrac', baseId: '0585', n: 'Star Trac Impact Leg Extension', ko: '스타트랙 임팩트 레그 익스텐션' },
  { id: 'bm-startrac-lying-leg-curl', brandId: 'startrac', baseId: '0586', n: 'Star Trac Impact Prone Leg Curl', ko: '스타트랙 임팩트 라잉 레그 컬' },
  { id: 'bm-startrac-tricep-dip', brandId: 'startrac', baseId: '1451', n: 'Star Trac Impact Seated Dip', ko: '스타트랙 임팩트 시티드 딥' },

  // 8. Gym80 (짐80) — 9
  { id: 'bm-gym80-chest-press', brandId: 'gym80', baseId: '0576', n: 'Gym80 Pure Kraft Chest Press', ko: '짐80 퓨어크래프트 체스트 프레스' },
  { id: 'bm-gym80-incline-press', brandId: 'gym80', baseId: '2659', n: 'Gym80 Pure Kraft Incline Chest Press', ko: '짐80 퓨어크래프트 인클라인 프레스' },
  { id: 'bm-gym80-high-row', brandId: 'gym80', baseId: '2662', n: 'Gym80 Pure Kraft High Row', ko: '짐80 퓨어크래프트 하이 로우' },
  { id: 'bm-gym80-low-row', brandId: 'gym80', baseId: '3102', n: 'Gym80 Pure Kraft Low Row', ko: '짐80 퓨어크래프트 로우 로우' },
  { id: 'bm-gym80-pullover', brandId: 'gym80', baseId: '2285', n: 'Gym80 Sygnum Pullover', ko: '짐80 시그넘 풀오버' },
  { id: 'bm-gym80-shoulder-press', brandId: 'gym80', baseId: '0603', n: 'Gym80 Pure Kraft Shoulder Press', ko: '짐80 퓨어크래프트 숄더 프레스' },
  { id: 'bm-gym80-lateral-raise', brandId: 'gym80', baseId: '0584', n: 'Gym80 Sygnum Lateral Raise', ko: '짐80 시그넘 레터럴 레이즈' },
  { id: 'bm-gym80-pendulum-squat', brandId: 'gym80', baseId: '6523', n: 'Gym80 Pure Kraft Pendulum Squat', ko: '짐80 퓨어크래프트 펜듈럼 스쿼트' },
  { id: 'bm-gym80-seated-dip', brandId: 'gym80', baseId: '1871', n: 'Gym80 Pure Kraft Seated Dip', ko: '짐80 퓨어크래프트 시티드 딥' },
]

/** Builds built-in CatalogueExercise entries for all 72 brand machines by inheriting 3D media & muscles from EXDB. */
export function buildBrandMachineCatalogue(baseList: CatalogueExercise[]): CatalogueExercise[] {
  const byId = new Map<string, CatalogueExercise>()
  for (const ex of baseList) {
    if (ex?.id) byId.set(ex.id, ex)
  }
  const out: CatalogueExercise[] = []
  for (const spec of BRAND_MACHINE_SPECS) {
    const base = byId.get(spec.baseId)
    const brand = MACHINE_BRAND_BY_ID[spec.brandId]
    if (!base || !brand) continue
    out.push({
      ...base,
      id: spec.id,
      n: spec.n,
      ko: spec.ko,
      brandId: brand.id,
      brand: brand.name,
      brandKo: brand.ko,
      baseId: spec.baseId,
      ...(Array.isArray(base.sm) ? { sm: [...base.sm] } : {}),
      ...(Array.isArray(base.primaries) ? { primaries: [...base.primaries] } : {}),
      ...(Array.isArray(base.secondaries) ? { secondaries: [...base.secondaries] } : {}),
    })
  }
  return out
}
