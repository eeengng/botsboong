<div align="center">

# 🏋️‍♂️ Botsboong Helper — 운동 · 식단 · 체성분 · 프로틴 단성비 올인원 피트니스 앱

**근력 운동 기록부터 한국 식약처(MFDS) 식단 관리, 프로틴 재고 자동 추정, 단백질 20g당 단성비 비교까지 하나로 통합한 프라이버시 중심 피트니스 애플리케이션**

구독 없음 · 광고 없음 · 개인정보 수집 없음 · Android 네이티브 앱 & 셀프호스팅 지원

[🌐 iOS / 웹 PWA 바로 실행](https://eeengng.github.io/botsboong/) · [📖 상세 워크플로우 가이드](docs/NUTRITION_WORKFLOW.md) · [🏷️ GitHub Releases & APK/IPA 다운로드](https://github.com/eeengng/botsboong/releases) · [📄 라이선스 (AGPL-3.0)](LICENSE)

</div>

---

## ✨ 이 앱만의 핵심 기능

### 1. 🥗 운동과 연동되는 스마트 식단 관리
* **체중·운동 기반 동적 목표 계산:** 기록한 체중 추이와 신체 정보로 기초대사량(BMR)·활동대사량(TDEE)을 자동 산출하고, **운동한 날에는 실제 수행한 세트·유산소·스포츠 활동량에 맞춰 목표 칼로리를 자동으로 가산**합니다.
* **한국 식약처(MFDS) + 글로벌 식품 검색 & 바코드 스캔:** 한글 검색 시 **식약처 식품영양성분 DB** 결과를 우선 제공하며, Open Food Facts 검색과 모바일 네이티브 바코드 스캔(ML Kit)을 지원합니다.
* **빠른 기록 도구:** 최근 먹은 음식 1탭 재기록, 어제 식단 복사, 내 음식 등록, 나만의 레시피 조합, 수분 섭취 기록을 제공합니다.

### 2. 🥤 여러 장의 스크린샷으로 끝나는 프로틴 재고 관리
* **다중 스크린샷(가격 + 영양성분) 자동 인식:** 쿠팡·마이프로틴·네이버쇼핑의 **가격 화면 + 영양성분표 등 2장 이상(최대 6장)**의 스크린샷을 한 번에 올리면 Gemini Vision이 모든 이미지를 종합해 제품명·브랜드·맛·**1통당 용량 × 구매 수량**·가격·1스쿱당 단백질/칼로리를 자동으로 추출합니다.
  * **서버 없이 무료 Gemini API로 단독 동작:** 앱 내 `🔑 Gemini 키`에 [Google AI Studio](https://aistudio.google.com) 무료 키를 1회만 저장하면 별도 서버 없이 모바일 APK 단독으로도 스크린샷 자동 인식이 동작합니다. *(API 키는 기기 보안 저장소에만 보관되며 외부로 동기화되지 않습니다.)*
  * **텍스트 붙여넣기 폴백:** API 키 없이도 주문/영양 텍스트를 붙여넣어 자동 추출할 수 있습니다.
* **개별 통(1통 단위) 소모량 추적 & 중복 구매 자동 합산:** `700g × 2개`를 구매하면 `1,400g`으로 뭉뚱그리지 않고 **현재 개봉한 통 잔량(`예: 490g / 700g`) + `+미개봉 1통` 배지**로 실제 소모량을 정확히 추적합니다. 추후 같은 제품을 재구매해 등록하면 **기존 항목을 자동으로 인식해 재고에 수량을 합산**하므로 목록이 중복되지 않습니다.
* **재주문 알림 & 잔량 보정:** 미개봉 재고가 없고 현재 통 잔량 20% 이하 / 5스쿱 이하 / 7일 이내 소진 예상 시 홈 화면과 재고 탭에 **재주문 필요** 알림을 띄워주며, 실제 통에 남은 양과 차이가 나면 `잔량 보정`으로 즉시 맞출 수 있습니다.

### 3. 💰 프로틴 단성비(단백질 20g당 가격) 자동 비교
* 여러 보충제 후보의 가격·영양성분 스크린샷이나 정보를 등록하면 **단백질 20g당 가격(원)**을 자동 계산해 **가장 가성비 좋은 순서대로 랭킹**을 매겨줍니다.
* **#1 초가성비 배지**, **단백질 함량(%)**, **1스쿱당 가격**, **총 스쿱 수**를 한눈에 비교하고, 구매를 결정한 제품은 **`구매 완료 → 재고 등록`** 버튼 한 번으로 프로틴 재고 탭에 바로 옮길 수 있습니다.

### 4. 🏋️ 강력한 근력 운동 트래킹 · 체성분 대시보드 · 마이그레이션
* **체성분 추적 대시보드 (`/body-composition`):** 샤오미 홈·인바디 캡처 다중 업로드(무료 Gemini 자동 추출), **감량 퀄리티 리포트(순수 체지방 감량 비중 %)**, 5대 핵심 KPI(체중·BMI·체지방량·체지방률·골격근량) 추세 차트, 주차별 감량 궤적, CSV 병합·백업을 제공합니다.
* **타 앱 운동기록 마이그레이션 → 최근 주차 루틴 자동 등록:** FitNotes·Strong·Hevy·CSV 운동기록을 업로드하면 가장 최근 7일간의 요일별 세션을 자동 인식해 내 주간 운동 루틴(`S.week`)에 한 번에 등록합니다.
* **5,600+ 운동 카탈로그 & 점진적 과부하 엔진:** 요일별/로테이션 루틴, 자동 중량 증량(Linear, Double/Triple Progression 등), 추정 1RM, 원판 계산기, 근육별 볼륨/회복 맵을 지원합니다.
* **30일 체중 × 섭취량 상관 차트 (`Stats → Body`):** 최근 30일 칼로리·단백질 섭취 곡선(목표선 포함)과 단백질 달성률, 동일 기간 체중 변화를 함께 분석합니다.
* **통합 AI 코치 & MCP 서버:** 최근 14일 식단 요약과 프로틴 재고 추정치를 AI 코치 및 MCP 도구(`get_nutrition_summary`)에 연동해 운동·영양을 종합 코칭받을 수 있습니다.
* **모듈형 UX & 멀티 디바이스 동기화:** `설정 → 모듈`에서 필요한 기능만 켜고 끌 수 있으며, 셀프호스팅 서버 연결 시 Passkey 로그인 및 필드 단위 충돌 없는 기기 간 동기화를 지원합니다.

---

## 🏷️ 버전별 업데이트 내역

각 버전을 클릭하면 해당 버전의 **GitHub Release 페이지(변경사항 및 소스 스냅샷)**로 바로 이동합니다. 전체 상세 내역은 [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)에서 확인할 수 있습니다.

| 버전 | 주요 업데이트 내용 | 바로가기 |
| :--- | :--- | :---: |
| **[v1.8.2](https://github.com/eeengng/botsboong/releases/tag/v1.8.2)** *(최신)* | **MFDS DB 연결 사전 테스트 후 활성화(활용신청 미승인·키 미등록·CORS 안내)** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.8.2) |
| **[v1.8.1](https://github.com/eeengng/botsboong/releases/tag/v1.8.1)** | **MFDS 다중 DB 선택(전국통합·음식·가공식품 표준데이터) 및 개별 DB 추가** · **Gemini API 미등록 시 전 OCR 화면 `API 키 발급 ↗` 바로가기 추가** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.8.1) |
| **[v1.8.0](https://github.com/eeengng/botsboong/releases/tag/v1.8.0)** | **식사 사진 AI 분석 (Gemini 음식·중량 추론 → 확인·수정 후 등록)** · **영양제 보유중 `보정` 기능 추가** · **영양제 가성비 탭 명칭 변경(`가성비`)** · **README & 전체 릴리스 노트 최신화** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.8.0) |
| **[v1.7.1](https://github.com/eeengng/botsboong/releases/tag/v1.7.1)** | **어제 식단 복사 실행 취소(롤백)** · **헬스 커넥트 유산소 세션 재선택 허용** · **영양제 1통 단위 재고(`개봉 통 + 미개봉 통`)** · **영양 탭 좌우 스와이프 전환** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.7.1) |
| **[v1.7.0](https://github.com/eeengng/botsboong/releases/tag/v1.7.0)** | **갤럭시 핏/삼성 헬스 → 헬스 커넥트 유산소 루틴 연동 (`HC 불러오기`, 심박수 Zone 1~5·속도·케이던스·칼로리)** · **한글 버튼 세로 줄바꿈 전역 수정** · **영양제 스케줄 상단 고정** · **성능·메모리 리팩토링** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.7.0) |
| **[v1.6.1](https://github.com/eeengng/botsboong/releases/tag/v1.6.1)** | **프로틴 탭 통합(`식단 \| 단백질 \| 영양제`)** · **영양제 26종 라벨 OCR & 복용 수량별 권장량(RDA/UL) 실시간 비교** · **영양제 스케줄 수정/삭제 강화** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.6.1) |
| **[v1.6.0](https://github.com/eeengng/botsboong/releases/tag/v1.6.0)** | **영양제 통합 관리(NIH DSLD 20만+ 검색·재고·가성비·복용 알림)** · **GLP-1 약제(마운자로·위고비) 주간 스케줄 & 주사 부위 로테이션** · **식단 간식 슬롯 추가/순서 변경 & 용량(Amount) 버튼 커스텀** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.6.0) |
| **[v1.5.0](https://github.com/eeengng/botsboong/releases/tag/v1.5.0)** | **체성분 OCR 골격근량(SMM) 오인식 방지** · **OCR 추출값 저장 전 검토·수정** · **기존 체성분 기록 수정/삭제** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.5.0) |
| **[v1.4.9](https://github.com/eeengng/botsboong/releases/tag/v1.4.9)** | **iOS/웹 PWA 공식 배포(`eeengng.github.io/botsboong`)** · **iOS Unsigned IPA 자동 빌드(SideStore/AltStore)** · **체성분 OCR 카드 간결화** | [릴리즈 · PWA/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.4.9) |
| **[v1.4.8](https://github.com/eeengng/botsboong/releases/tag/v1.4.8)** | **프로틴/음식 OCR 버튼 2단 개편(텍스트 넘침 해결)** · **폼 숫자 입력칸 스타일 통일** | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.4.8) |
| **[v1.4.7](https://github.com/eeengng/botsboong/releases/tag/v1.4.7)** | **정식 서명 Release APK(`assembleSideloadRelease`) 전환** *(v1+v2 이중 서명, ARM 전용 -12MB 경량화, 원활한 덮어쓰기 업데이트)* | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.4.7) |
| **[v1.4.6](https://github.com/eeengng/botsboong/releases/tag/v1.4.6)** | **0ms 한국 핵심 식품 즉시 표시** · **MFDS `키 발급 바로가기 ↗`** · **검색창 영양성분표 OCR 카메라 전환** · **단성비 카드 수정** | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.4.6) |
| **[v1.4.5](https://github.com/eeengng/botsboong/releases/tag/v1.4.5)** | **식약처 MFDS v03 지원 & 탄수화물 필드 교정** · **내장 한국 핵심 식품 65종 오프라인 DB** · **검색 재시도·캐시** | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.4.5) |
| **[v1.4.4](https://github.com/eeengng/botsboong/releases/tag/v1.4.4)** | **Android APK 고정 서명 키 & 자동 증가 `versionCode` 패치** | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.4.4) |
| **[v1.4.0 ~ v1.4.3](https://github.com/eeengng/botsboong/releases/tag/v1.4.3)** | **유청/대두 섹션 토글** · **프로틴 사후 수정·수동 병합** · **음식 즐겨찾기(★) & 내 음식 사진 OCR** · **기기 로컬 MFDS 키 등록** | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.4.3) |
| **[v1.3.0 ~ v1.3.2](https://github.com/eeengng/botsboong/releases/tag/v1.3.2)** | **Release APK 자동 배포** · **프로틴 다중 사진 OCR & 1통 단위 재고** · **한글 Hevy CSV & 88종 1:1 운동 매칭** | [릴리즈 · APK](https://github.com/eeengng/botsboong/releases/tag/v1.3.2) |
| **[v1.0.0 ~ v1.2.0](https://github.com/eeengng/botsboong/releases/tag/v1.2.0)** | **운동 × 식단 통합 MVP** · **Botsboong Helper 리브랜딩** · **체성분 대시보드** · **최근 주차 루틴 자동 추출** | [릴리즈 보기](https://github.com/eeengng/botsboong/releases/tag/v1.2.0) |

---

## 🗺️ 전체 워크플로우

```mermaid
flowchart LR
    A["홈 화면 (식단 요약 카드)"] --> B["/nutrition 통합 화면"]
    B --> C["식단 탭 (식약처/바코드/레시피)"]
    B --> D["프로틴 재고 탭 (식단 연계 잔량 추정)"]
    B --> E["단성비 비교 탭 (단백질 20g당 가격 랭킹)"]
    C --> F["통계 (30일 체중 × 칼로리·단백질 차트)"]
    C --> G["AI 코치 & MCP 서버"]
    D -->|"1스쿱 식단 기록"| C
    E -->|"구매 완료 → 재고 등록"| D
```

---

## 📱 앱 설치 및 실행 (Android · iOS · 웹 PWA)

- **🌐 iOS / 웹 PWA (즉시 실행):** **[https://eeengng.github.io/botsboong/](https://eeengng.github.io/botsboong/)** *(아이폰 Safari → 공유 → 홈 화면에 추가)*
- **🤖 Android 정식 서명 Release APK:** **[GitHub Releases](https://github.com/eeengng/botsboong/releases)** 최신 버전(`v1.8.2`) Assets에서 **`BotsboongHelper-v1.8.2-android.apk`** 다운로드
- **🍎 iOS Unsigned IPA (SideStore/AltStore):** Releases Assets에서 **`BotsboongHelper-v1.8.2-ios-unsigned.ipa`** 다운로드

---

## 💻 로컬 실행 및 셀프호스팅

### Docker Compose로 셀프호스팅 실행
```bash
git clone https://github.com/eeengng/botsboong.git
cd botsboong
cp .env.example .env
docker compose up -d --build
```
브라우저에서 `http://localhost:8080` 접속

### 선택 환경 변수 (`.env`)
```env
# 한국 식약처 식품영양성분 DB 검색용 (공공데이터포털 FoodNtrCpntDbInfo02 발급 키)
MFDS_API_KEY=

# 서버 공용 스크린샷 자동 인식용 (선택 — 앱 내 개별 무료 Gemini 키 입력 시 불필요)
NUTRITION_VISION_API_KEY=
```

### 개발 서버 실행 (프론트엔드 / 백엔드)
```bash
# 프론트엔드 (Vite)
cd frontend && npm ci && npm run dev

# 백엔드 (Node.js)
cd api && npm ci && npm start
```

더 자세한 기능 설명과 아키텍처는 **[통합 워크플로우 가이드 (docs/NUTRITION_WORKFLOW.md)](docs/NUTRITION_WORKFLOW.md)**를 참고해 주세요.

---

## ⚖️ 라이선스 및 오픈소스 출처 (Acknowledgements)

* 이 프로젝트는 **[GNU Affero General Public License v3.0 (AGPL-3.0-or-later)](LICENSE)** 라이선스를 따릅니다.
* **[openGym](https://github.com/DuarteSantos8/openGym)** (AGPL-3.0-or-later)을 기반으로 확장 개발되었습니다.
* 식단 관리 및 BMR/TDEE/영양소 추적 설계는 **[OpenNutriTracker](https://github.com/simonoppowa/OpenNutriTracker)** (GPL-3.0)에서 영감을 받아 통합했습니다.
* 운동 동작 이미지 및 애니메이션(`catalogue/media/`)은 AGPL이 아닌 별도 라이선스(Gym Visual)가 적용됩니다. 재배포 시 **[NOTICE.md](NOTICE.md)**의 조건을 반드시 확인해 주세요.
