# openGym × Nutrition 통합 워크플로우 가이드

**openGym**의 근력 운동·신체 기록·셀프호스팅 동기화 플랫폼에 **OpenNutriTracker** 스타일의 프라이버시 중심 식단 관리, **한국 식약처 공공데이터(MFDS)**, **프로틴 재고 추정**, **단성비(단백질 20g당 가격) 비교**를 하나로 통합한 올인원 피트니스 솔루션 가이드입니다.

---

## 1. 전체 사용 흐름 한눈에 보기

```mermaid
flowchart LR
    A["Home 식단 카드"] --> B["/nutrition 통합 화면"]
    B --> C["식단 탭 (아침/점심/저녁/간식)"]
    B --> D["프로틴 재고 탭 (식단 연계 자동 차감)"]
    B --> E["단성비 비교 탭 (단백질 20g당 가격 랭킹)"]
    C --> F["Stats → Body (30일 체중 × 섭취량 차트)"]
    C --> G["AI 코치 & MCP 서버 (최근 14일 식단 요약)"]
    D -->|"1스쿱 식단 기록"| C
    E -->|"구매 완료 → 재고 등록"| D
```

---

## 2. 핵심 기능 요약

### 🥗 일일 식단 & 동적 운동 칼로리 연동 (`식단` 탭)
* **자동 목표 계산 (BMR / TDEE):** openGym에 기록한 최신 체중(`S.bodyweight`)과 신체·목표 설정(감량/유지/증량)으로 일일 목표 칼로리·탄단지를 자동 산출합니다.
* **운동일 칼로리 자동 가산:** 당일 완료한 근력 세트·유산소·스포츠 활동량을 추정해 운동한 날에는 목표 칼로리를 자동으로 높여 줍니다.
* **식품 검색 & 바코드 스캔:**
  * **한국 식약처 공공데이터(MFDS)** + **Open Food Facts** 통합 검색 (한글 검색 시 식약처 결과 우선)
  * 모바일 네이티브 바코드 스캐너(`ML Kit`) 및 브라우저 카메라 스캔 지원
  * **최근 기록 · 내 음식 직접 등록 · 나만의 레시피 조합** 및 **어제 식단 1탭 복사 · 수분 섭취 기록**

### 🥤 프로틴 보충제 재고 자동 추정 (`프로틴 재고` 탭)
* **스크린샷 업로드 자동 등록:** 쿠팡·마이프로틴·네이버쇼핑 등의 구매내역·가격·영양성분표 스크린샷을 올리면 제품명·브랜드·맛·총 중량(멀티팩 `700g × 2개 → 1,400g` 포함)·가격·1스쿱당 단백질·칼로리를 자동 추출합니다.
  * **무료 Gemini API (BYOK):** 앱 내 `🔑 Gemini 키` 버튼에 [Google AI Studio](https://aistudio.google.com) 무료 키를 1회 저장하면 **별도 서버 없이 모바일 APK 단독으로도** 스크린샷 자동 인식이 동작합니다. (키는 기기 보안 저장소에만 보관되며 동기화·백업에 포함되지 않습니다.)
  * **텍스트 붙여넣기 폴백:** API 키 없이도 주문/영양 텍스트를 붙여넣어 자동 추출하거나 수동으로 입력할 수 있습니다.
* **식단 연계 잔량 추정:** `1스쿱 식단 기록` 버튼이나 식단 추가 시트의 `보유 중인 프로틴`에서 기록하면 구매일 이후 소비량이 자동 차감되어 **남은 중량(g) · 남은 스쿱 수 · 최근 14일 평균 소비량 기준 예상 소진일**이 실시간 계산됩니다.
* **재주문 알림 & 잔량 보정:** 잔량 20% 이하 / 5스쿱 이하 / 7일 이내 소진 예상 시 Home 카드와 재고 탭에 `재주문 필요` 알림이 표시되며, 실제 통의 잔량과 차이가 나면 `잔량 보정`으로 즉시 맞출 수 있습니다.

### 💰 단성비 비교 (`단성비 비교` 탭)
* 보충제 후보들을 등록(스크린샷 업로드 또는 직접 입력)하면 **단백질 20g당 가격(원)**을 기준으로 자동 랭킹 정렬합니다.
* **1위 초가성비 배지**, **단백질 함량(%)**, **1스쿱당 가격**, **총 스쿱 수**를 한눈에 비교하고, 구매를 결정한 제품은 **`구매 완료 → 재고 등록`** 버튼 한 번으로 프로틴 재고 탭으로 옮길 수 있습니다.

### 📊 통계 · AI 코치 · MCP 연동
* **Stats → Body → 식단 추이 (30일):** 최근 30일 칼로리·단백질 섭취 곡선(목표선 포함), 평균 섭취량, 단백질 목표 달성률, 30일 체중 변화를 함께 확인합니다.
* **AI 코치 & MCP 서버:** 최근 14일 평균 섭취량·단백질 달성률·프로틴 재고 추정치를 AI 코치(`api/coach/core/`)와 MCP 도구(`get_nutrition_summary`)에 연동해 운동 정체 원인과 영양 상태를 종합 분석합니다.
* **모듈 On/Off & 멀티 디바이스 동기화:** `Settings → Modules → Nutrition`에서 켜고 끌 수 있으며, 모든 식단·프로틴·단성비 데이터는 기존 openGym 동기화 엔진(`STAMPED_MAPS` / `PER_KEY`)으로 기기 간 자동 병합됩니다.

---

## 3. 선택 환경 변수 설정 (셀프호스팅 서버용, `.env`)

```env
# 한국 식약처 식품영양성분 DB 검색용 (공공데이터포털 FoodNtrCpntDbInfo02 키)
MFDS_API_KEY=

# 서버 공용 스크린샷 자동 인식용 (선택 — 앱 내 개별 Gemini 키 입력 시 불필요)
NUTRITION_VISION_API_KEY=
```

---

## 4. Android APK 자동 빌드 방법 (GitHub Actions)

이 저장소에는 Android 디버그 APK를 클라우드에서 자동 빌드하는 워크플로우([android-debug.yml](../.github/workflows/android-debug.yml))가 포함되어 있습니다.

1. 이 저장소를 본인의 GitHub 저장소에 푸시합니다.
2. GitHub 저장소 상단 **Actions** 탭 → **`Build Android Debug APK`** 선택 → **`Run workflow`** 클릭 (또는 `main` 브랜치 푸시 시 자동 실행).
3. 빌드가 완료되면 하단 **Artifacts**에서 **`openGym-android-debug-apk`**를 다운로드해 압축을 풀고 `.apk` 파일을 Android 휴대폰에 설치합니다.

---

## 5. 주요 코드 위치

| 영역 | 파일 |
| :--- | :--- |
| 데이터 모델 & 동기화 | `frontend/src/types/model.ts`, `frontend/src/lib/sync-merge.ts`, `api/sync-stamps.js` |
| 식단·TDEE·검색·통계 엔진 | `frontend/src/lib/nutrition/` (`macros.ts`, `tdee.ts`, `diary.ts`, `food-client.ts`, `protein.ts`, `analytics.ts`) |
| UI 화면 & 컴포넌트 | `frontend/src/views/Nutrition.jsx`, `frontend/src/components/` (`NutritionHomeCard.jsx`, `FoodSearchSheet.jsx`, `ProteinInventoryTab.jsx`, `ProteinCompareTab.jsx`, `ProteinFormSheet.jsx`, `NutritionSettingsSheet.jsx`, `WeightIntakeCard.jsx`) |
| 백엔드 프록시 & OpenAPI | `api/nutrition-proxy.js`, `api/server.js`, `api/openapi.yaml` |
| AI 코치 & MCP 연동 | `api/coach/core/context.js`, `api/coach/core/payload.js`, `mcp/src/tools.js` |
| Android CI 빌드 | `.github/workflows/android-debug.yml` |
