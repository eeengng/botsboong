# 📋 Botsboong Helper 버전별 업데이트 내역 (Release Notes)

각 버전 태그를 클릭하면 해당 시점의 코드와 릴리즈 페이지로 바로 이동할 수 있습니다.

---

## [v1.3.2](https://github.com/eeengng/botsboong/releases/tag/v1.3.2) — 한글 운동명 CSV 충돌 수정 · 88종 한국어 카탈로그 1:1 매칭 · 유산소 루틴 보완 (최신)
* **한글 운동명 ID 충돌 버그 수정 (`import-csv.js`):**
  * `wordsOf()`가 영문/숫자 외 문자를 제거해 모든 한글 운동명이 빈 키(`""`)로 충돌하던 문제를 유니코드(`\p{L}\p{N}`) 지원으로 해결했습니다.
* **한국어 Hevy·기본 운동 88종 1:1 카탈로그 자동 매칭 & 부위 자동 인식:**
  * 기구·동작까지 검증된 한국어 주요 운동 88종을 기본 카탈로그 ID에 직접 링크해 CSV 마이그레이션 후에도 1RM·PR·근육 볼륨·점진적 과부하 기록의 연속성이 유지됩니다.
  * 사전에 없는 커스텀 운동은 오매칭 없이 안전하게 개인운동으로 분리되며 한글 키워드로 부위(`bp`)가 자동 설정됩니다.
* **유산소·시간 종목 루틴 변환 수정 (`import-routines.ts`):**
  * 트레드밀·스피닝 등 유산소 종목이 `1 × undefined`로 표시되던 문제를 분(`min`)/속도 및 `mode: 'time'` 저장으로 해결했습니다.

---

## [v1.3.1](https://github.com/eeengng/botsboong/releases/tag/v1.3.1) — 한국어 Hevy CSV 가져오기 수정 & 컴팩트 UI 정렬 개선
* **한국어/CJK 운동기록 CSV 날짜 파싱 지원 (`import-csv.js`):**
  * 한국어 Hevy CSV 내보내기의 `"26 12월 2026, 19:59"` 형식뿐 아니라 `"26 12月 2026"`, `"2026년 12월 26일 오후 7:59"`, `"2026. 12. 26. 19:59"` 형식까지 정상 인식하도록 개선해 가져올 데이터가 없다고 뜨던 문제를 해결했습니다.
* **컴팩트·미니멀 UI 및 한글 라벨 정리:**
  * 모바일 화면에서 줄바꿈·정렬 깨짐을 유발하던 긴 한글 키·버튼·탭 라벨을 간결하게 다듬고(`식단 / 프로틴 / 단성비`, `사진 업로드`, `API 키`, `텍스트`, `체성분`, `1스쿱 기록`, `보정` 등), 배지·KPI 타일·액션 바에 `white-space: nowrap`과 균형 잡힌 여백을 적용했습니다.

---

## [v1.3.0](https://github.com/eeengng/botsboong/releases/tag/v1.3.0) — Release별 APK 자동 배포 · 프로틴 다중 스크린샷 · 개별 통 재고 & 중복 자동 합산
* **GitHub Release별 Android `.apk` 자동 첨부:**
  * `v*` 버전 태그 푸시 시 `.github/workflows/android-debug.yml`이 `BotsboongHelper-<버전>-android.apk`를 빌드해 해당 버전의 **GitHub Release Assets에 직접 업로드**합니다. 이제 Actions Artifacts가 아닌 Releases 페이지에서 바로 `.apk`를 내려받을 수 있습니다.
* **프로틴 다중 스크린샷(2장 이상) 동시 업로드 & 종합 분석:**
  * 가격 화면 스크린샷 + 영양성분표 스크린샷 등 **최대 6장**을 한 번에 선택하거나 추가할 수 있으며, 썸네일 미리보기·개별 삭제·전체 재분석을 지원합니다.
  * Gemini Vision 호출 시 모든 이미지를 함께 전달해 가격·용량·영양성분을 한 번에 통합 추출합니다.
* **1통 단위(`packGrams × packCount`) 개별 소모량 추적:**
  * 예: `700g, 2개`를 구매하면 `1,400g` 총합으로 표시하지 않고, **현재 개봉 중인 1통 잔량(`490g / 700g`, 프로그레스 바)**과 **`+미개봉 1통` 배지**로 분리해 실제 통 단위 소모량을 직관적으로 파악할 수 있습니다.
* **중복 제품 재구매 시 기존 재고 자동 합산:**
  * 브랜드·제품명·맛을 정규화(용량·개수 표기 무시)해 기존 보유 제품과 일치하는 경우 배너로 안내하고, 저장 시 새 항목을 중복 생성하지 않고 **기존 재고에 구매 수량(통/g)을 자동으로 추가**합니다.

---

## [v1.2.0](https://github.com/eeengng/botsboong/releases/tag/v1.2.0) — `Botsboong Helper` 리브랜딩 · 체성분 대시보드 · 최근 주차 루틴 자동 등록
* **브랜딩 변경 (`Botsboong Helper`):**
  * 웹 타이틀·매니페스트(`manifest.json`)·로고 락업(`BrandLogo.jsx`)·홈 헤더·Capacitor/Android 앱 이름을 **`Botsboong Helper`**로 통일
* **체성분 추적 대시보드 (`/body-composition`):**
  * **감량 퀄리티 리포트 배너:** 초기 대비 총 감량 중 순수 체지방 감량 비중(%)과 수분·근육 비중을 2색 프로그레스 바로 시각화
  * **체성분 리포트 사진 자동 등록:** 샤오미 홈·인바디 캡처 다중 선택 시 무료 Gemini API 키(프로틴 탭과 공유)로 체중·BMI·체지방률·체지방량·골격근량 자동 추출 및 기존 `체중(bodyweight)` 기록과 자동 동기화
  * **5대 핵심 KPI 카드 & 인터랙티브 추세 차트:** 체중·BMI·체지방량·체지방률·골격근량 탭 전환 및 기간 필터(`전체` / `최근 14회` / `최근 7회`)
  * **주차별 감량 궤적 · 날짜별 상세 테이블 · 단건 수동 입력 · CSV 일괄 병합/백업**
  * Home 및 Stats 체중 카드에서 **`체성분 대시보드`** 버튼으로 1탭 진입
* **타 앱 운동기록 마이그레이션 → 최근 주차 루틴 자동 등록:**
  * FitNotes, Strong, Hevy, CSV 등 운동기록 업로드 시 **가장 최근 7일 구간의 요일별 세션을 자동 인식**해 워밍업 제외 세트/대표 반복수로 루틴 생성 및 `S.week` 주간 계획 자동 배치 (중복 루틴 방지 및 미리보기 스위치 제공)

---

## [v1.1.0](https://github.com/eeengng/botsboong/releases/tag/v1.1.0) — CI 안정화 & 한국어 중심 문서 개편
* **GitHub Actions CI 안정화:**
  * Windows 초기 커밋 시 누락된 `frontend/android/gradlew` 및 `web/*.sh` 실행 권한(`+x`) 복원
  * `Tests` 워크플로우의 `actions/checkout`에 `fetch-depth: 2` 적용해 `dorny/paths-filter` 권한 오류 해결
* **한국어 중심 `README.md` 전면 개편:**
  * 핵심 차별화 기능(식단·식약처 DB·프로틴 재고·단성비·APK 다운로드) 전면 배치 및 AGPL-3.0 / openGym·OpenNutriTracker 오픈소스 크레딧 정리

---

## [v1.0.0](https://github.com/eeengng/botsboong/releases/tag/v1.0.0) — 운동 × 식단 통합 MVP · 프로틴 재고 · 단성비 · Android APK CI
* **스마트 식단 관리 (`/nutrition` · Home 카드 진입):**
  * 최신 체중 기반 BMR/TDEE 자동 계산 및 **운동일 소모 칼로리 자동 가산**
  * **한국 식약처 공공데이터(MFDS)** + **Open Food Facts** 통합 검색 + 모바일 바코드 스캔(ML Kit)
  * 최근 음식·내 음식·레시피 조합·어제 식단 복사·수분 섭취 기록
* **프로틴 보충제 재고 추정 & 무료 Gemini 스크린샷 자동 인식:**
  * 구매내역·영양성분 스크린샷 업로드 시 앱 내 무료 Gemini API(BYOK, 서버 불필요 · 최신 Flash 모델 자동 탐색) 또는 텍스트 붙여넣기로 제품명·총 중량(멀티팩 합산)·가격·단백질 자동 추출
  * 식단 기록(`1스쿱 식단 기록`)과 연계해 남은 중량·남은 스쿱·예상 소진일 자동 계산 및 재주문 알림·잔량 보정 제공
* **단성비(단백질 20g당 가격) 비교 탭:**
  * 단백질 20g당 가격 자동 랭킹, 초가성비 배지, 단백질 함량(%), 1스쿱당 가격 비교 및 `구매 완료 → 재고 등록` 1탭 전환
* **통계 · AI 코치 · MCP · Android APK CI:**
  * Stats → Body 30일 체중 × 섭취 칼로리·단백질 상관 차트
  * AI 코치(최근 14일 식단 요약) 및 MCP 도구(`get_nutrition_summary`) 연동
  * GitHub Actions Android Debug APK 자동 빌드 워크플로우(`.github/workflows/android-debug.yml`) 및 29개 언어팩 동기화
