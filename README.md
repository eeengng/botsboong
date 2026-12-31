<div align="center">

# 🏋️‍♂️ Botsboong Helper

**근력·유산소 운동 기록부터 한국 식약처(MFDS) 식단·식사 사진 AI, 프로틴 단성비, 영양제·약제 스케줄, 체성분 분석까지 하나로 통합한 프라이버시 중심 올인원 피트니스 앱**

구독 없음 · 광고 없음 · 서버 없이 단독 실행 가능 · Android APK / iOS·웹 PWA / 셀프호스팅 지원

[🌐 iOS / 웹 PWA 바로 실행](https://eeengng.github.io/botsboong/) · [📦 최신 Android APK / iOS IPA 다운로드](https://github.com/eeengng/botsboong/releases) · [📄 라이선스 (AGPL-3.0)](LICENSE)

</div>

---

## ⚡ 핵심 기능 한눈에 보기

| 영역 | 요약 |
| :--- | :--- |
| **🥗 스마트 식단 & 식사 사진 AI** | 운동량 연동 목표 칼로리 자동 계산 · 식사 사진 업로드 시 Gemini AI로 음식·중량·영양성분 추론 · 한국 식약처/표준데이터 다중 DB & 바코드 스캔 |
| **🥤 프로틴 · 💊 영양제 & 쇼핑 공유 스캐너** | 쿠팡/네이버/iHerb 공유하기 → 인앱 브라우저 스캐너 & 실시간 순위 미리보기 · 1통 단위 재고 추적 · 단성비/가성비 자동 랭킹 · 26종 영양소 RDA/UL · GLP-1 스케줄 |
| **😴 수면 대시보드 & 수면 점수** | 헬스 커넥트 4단계 수면(깊은/REM/얕은/깸) & 낮잠 자동 연동 · 100점 수면 점수 & 맞춤 회복 조언 · 7일 수면 밸런스 분석 |
| **🤖 학술 근거 기반 AI 코치** | 공신력 학술 레퍼런스 팩(`v2026.12.1`) 기반 출처 명시 답변 · 1탭 실시간 웹 검색(Google Grounding) · 답변 잘림 자동 감지 · SNS 스타일 부드러운 채팅 UI |
| **🏋️ 근력 운동 & 헬스 커넥트 유산소** | 5,600+ 운동 카탈로그 · 점진적 과부하 엔진 · 홈 주간 캘린더 지난 운동 기록 상세 조회 · 갤럭시 핏/삼성 헬스 유산소(심박수 Zone 1~5·속도·케이던스) 연동 · Hevy/Strong CSV 마이그레이션 |
| **📊 체성분 대시보드** | 샤오미 홈·인바디 캡처 OCR(골격근량/체지방량) · 순수 체지방 감량 비중 리포트 · 5대 핵심 지표 추세 차트 |
| **🔒 프라이버시 & 로컬 퍼스트** | 모든 데이터와 API 키는 사용자 기기 보안 저장소에만 보관(외부 수집·전송 없음) |

---

## 📱 빠른 설치 및 실행

* **🤖 Android (정식 서명 APK):** [GitHub Releases](https://github.com/eeengng/botsboong/releases) 최신 버전(`v1.9.2`)에서 **`BotsboongHelper-v1.9.2-android.apk`** 다운로드 *(v1.4.7 이상에서는 삭제 없이 바로 덮어쓰기 업데이트 가능)*
* **🌐 iOS / 웹 PWA (즉시 실행):** **[https://eeengng.github.io/botsboong/](https://eeengng.github.io/botsboong/)** 접속 → iPhone Safari `공유 → 홈 화면에 추가`
* **🍎 iOS Unsigned IPA (SideStore / AltStore):** Releases Assets에서 **`BotsboongHelper-v1.9.2-ios-unsigned.ipa`** 다운로드 *(정식 릴리즈 전용)*

---

## 🔑 초기 설정 가이드 (Gemini API · 한국 식품 DB · 수면 연동)

별도의 백엔드 서버 없이 무료 개인 API 키만으로 **AI 사진 인식**과 **실시간 한국 식품 DB 검색**을 모두 사용할 수 있습니다. 입력한 키는 **내 기기 내부에만 저장**되며 외부로 전송·공유되지 않습니다.

### 1. 무료 Gemini API 키 연결 *(식사 사진 AI · 프로틴/영양제/체성분 OCR용)*

1. **[Google AI Studio API 키 발급 페이지](https://aistudio.google.com/apikey)** 에 Google 계정으로 로그인합니다.
2. **`API 키 만들기(Create API key)`** 버튼을 눌러 무료 API 키(`AIza...`)를 발급받아 복사합니다.
3. 앱 내 사진 업로드 화면(식사 사진 / 프로틴 / 영양제 / 내 음식 / 체성분)에서 **`Gemini 키`** 버튼을 누르고 복사한 키를 붙여넣은 뒤 **`저장`** 합니다.
   * 키가 미등록 상태일 때는 등록 버튼 옆의 **`API 키 발급 ↗`** 버튼을 누르면 발급 페이지로 바로 이동합니다.
   * 한 번만 저장하면 앱 내 모든 OCR·식사 사진 AI 기능에 공통으로 적용됩니다.

### 2. 한국 식품 DB (공공데이터포털 MFDS) 연결 *(실시간 한국 음식·가공식품 검색용)*

> **참고:** 키를 등록하지 않아도 앱에 **내장된 한국 핵심 식품 65종 DB**와 **Open Food Facts(글로벌/바코드)** 는 즉시 검색할 수 있습니다. 외식 메뉴·시중 가공식품까지 폭넓게 검색하려면 아래 무료 키를 연결하세요.

1. **[공공데이터포털(data.go.kr)](https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84DB%EC%A0%95%EB%B3%B4)** 로그인 후 **`식품의약품안전처_식품영양성분DB정보`** 활용신청을 누릅니다 *(개발계정 자동승인)*.
2. `마이페이지 → 데이터 활용 → Open API`에서 발급된 **일반 인증키(Encoding 또는 Decoding)** 를 복사합니다.
3. 앱에서 **`영양 → 식단 → 음식 추가 → MFDS 키`** (또는 **`영양 설정`**)를 열고 인증키를 붙여넣어 저장합니다.
4. **다중 DB 확장 (선택):** 공공데이터포털은 **일반 인증키 1개를 모든 DB가 공용**합니다.
   * 포털에서 아래 표준데이터를 추가로 활용신청한 뒤, 앱의 **`연결된 공공데이터 DB`** 목록에서 해당 항목을 터치하면 **자동 연결 테스트 후 `✓` 활성화**됩니다.
     * `식약처 식품영양성분DB (기본)` — 기본 활성화
     * `전국통합식품영양성분정보표준데이터`
     * `전국통합식품영양성분정보(음식) 표준데이터`
     * `전국통합식품영양성분정보(가공식품) 표준데이터`
   * 목록 우측의 `↗` 아이콘을 누르면 해당 DB의 활용신청 페이지로 바로 이동하며, **`+ DB 추가`** 로 원하는 공공데이터 End Point를 직접 추가할 수도 있습니다.

### 3. 😴 삼성 헬스 / 갤럭시 핏 수면 데이터 동기화 오류 해결 *(Health Sync 가이드)*

> **증상:** 삼성 헬스 앱에는 수면 기록이 정상 표시되고, 헬스 커넥트에서 삼성 헬스의 `수면` 쓰기 권한도 켜져 있는데 **헬스 커넥트(`데이터 및 액세스`)에 수면 항목이 아예 보이지 않거나** Botsboong Helper에서 수면 기록이 `0건`으로 불러와지는 경우.

* **원인:** 갤럭시 핏 등 일부 삼성 헬스 연동 환경에서는 권한을 허용해도 삼성 헬스 앱이 헬스 커넥트로 수면 세션(`SleepSessionRecord`)을 자동으로 기록하지 않는 삼성 헬스 측 제약/버그가 발생합니다.
* **해결 방법 (`Health Sync`로 수면 데이터만 중계 동기화):**
  1. **삼성 헬스 개발자 모드 활성화** *(Health Sync가 삼성 헬스 데이터를 읽을 수 있도록 허용)*
     * 삼성 헬스 앱 실행 → 우측 상단 `⋮` → **`설정`** → **`삼성 헬스 정보`**
     * 화면의 **버전 번호를 10회 연속 탭** → 버전 옆에 `*(Developer mode)*` 표시 확인
  2. **[Health Sync](https://play.google.com/store/apps/details?id=nl.appyhapps.healthsync) 설치 및 동기화 방향 설정**
     * Google Play 스토어에서 `Health Sync` 설치 후 실행
     * **동기화 소스(From):** `삼성 헬스(Samsung Health)` → **대상(To):** `헬스 커넥트(Health Connect)` 선택
  3. **수면 항목만 선택해 동기화 (중복 방지)**
     * 이미 삼성 헬스가 헬스 커넥트로 직접 잘 넘기는 유산소·걸음수·체중 등은 체크 해제하고 **`수면(Sleep)`만 선택**하는 것을 권장합니다.
     * 권한 요청 창에서 삼성 헬스 읽기 권한과 헬스 커넥트 수면 쓰기 권한을 허용합니다.
  4. **연동 확인**
     * 수 분 내 동기화가 완료되면 Android `헬스 커넥트 → 데이터 및 액세스 → 수면`에 기록이 생성됩니다.
     * Botsboong Helper의 **`수면(/sleep)`** 화면에서 불러오기를 누르면 **깊은 수면 · REM · 얕은 수면 · 깸 4단계와 낮잠 세션까지 모두 정상 반영**됩니다.

---

## ✨ 핵심 기능 상세 설명

### 1. 🥗 운동과 연동되는 스마트 식단 & 식사 사진 AI
* **동적 목표 칼로리(BMR · TDEE):** 체중 추이와 신체 정보로 목표 칼로리·단백질을 계산하고, 운동을 기록한 날에는 실제 세트·유산소 활동량에 맞춰 목표치를 자동 가산합니다.
* **식사 사진 AI 분석:** 식단 탭의 `식사 사진` 버튼으로 음식 사진을 올리면 Gemini Vision이 음식명·예상 중량(g)·영양성분을 추론합니다. 수정·추가·삭제 후 원하는 식사 슬롯에 한 번에 등록할 수 있습니다.
* **자유로운 식단 구성:** 아침·점심·저녁·간식 외 간식 슬롯 추가/순서 변경, 용량(Amount) 버튼 커스텀, 즐겨찾기(★), 최근 음식, 어제 식단 복사 및 실행 취소(롤백), 나만의 레시피, 수분 섭취 기록을 지원합니다.
* **빠른 영양 탭 전환:** `식단 ↔ 단백질 ↔ 영양제` 탭을 좌우 스와이프로 부드럽게 전환할 수 있습니다.

### 2. 🥤 프로틴 재고 관리 & 단성비(단백질 20g당 가격) 비교
* **다중 스크린샷 OCR:** 쇼핑몰 가격 화면 + 영양성분표 등 최대 6장의 사진을 한 번에 올리면 제품명·브랜드·맛·1통 용량·수량·가격·1스쿱 성분을 자동 입력합니다. *(텍스트 붙여넣기 폴백 지원)*
* **1통 단위 잔량 & 중복 구매 자동 합산:** `유청단백 / 대두단백` 섹션별로 접어볼 수 있으며, 현재 개봉 통 잔량과 `+미개봉 통`을 분리 추적합니다. 동일 제품 재구매 시 기존 재고에 자동 합산되며, 식단에 1스쿱을 기록하면 재고가 자동 차감되고 소진 예정일을 추정합니다.
* **단성비 자동 랭킹:** 여러 프로틴 후보의 **단백질 20g당 가격(원)** 과 단백질 함량(%)을 계산해 순위를 매기고, `구매 완료 → 재고 등록`으로 바로 이관합니다.

### 3. 💊 영양제 통합 관리 & GLP-1 약제 스케줄
* **해외 영양제 DB & 라벨 OCR:** 미국 NIH DSLD(Life Extension, Sports Research 등 20만+ 제품) 검색과 고해상도 성분표 다중 사진 OCR을 지원합니다.
* **26종 영양소 권장량(RDA/UL) 비교:** 라벨 기준 섭취량과 실제 복용 수량을 분리 설정해 하루 누적 섭취량과 상한선(UL)을 실시간 막대로 확인합니다.
* **1통 단위 재고 · 가성비 · 복용 알림:** 개봉 통 잔량 보정 + 미개봉 여분 통 추적, 핵심 성분 기준 `가성비` 비교, 시간대별 복용 체크 및 로컬 알림을 제공합니다.
* **GLP-1 약제 스케줄:** 마운자로·위고비 등 주간 투여 일정, 주사 부위 로테이션, 펜 재고 및 체성분 대시보드 투여 이력 연동을 지원합니다.

### 4. 🏋️ 근력 운동 트래킹 · 갤럭시 핏 유산소 연동 · 마이그레이션
* **5,600+ 운동 카탈로그 & 점진적 과부하:** 요일별/로테이션 루틴, 자동 중량 증량(Linear, Double/Triple Progression), 추정 1RM, 원판 계산기, 근육별 볼륨·회복 맵을 제공합니다.
* **갤럭시 핏 / 삼성 헬스 유산소 연동 (Android Health Connect):** 러닝·트레드밀·사이클 등 유산소 세션의 심박수(Zone 1~5 분포), 거리, 평균/최고 속도, 케이던스, 소모 칼로리를 운동 루틴에 바로 붙여넣을 수 있습니다.
* **타 앱 운동기록 마이그레이션:** Hevy·Strong·FitNotes CSV를 업로드하면 88종 한글 운동 1:1 매칭과 함께 가장 최근 주차 루틴을 자동으로 등록합니다.

### 5. 📊 체성분 대시보드 (`/body-composition`)
* **샤오미 홈 · 인바디 캡처 OCR:** 스크린샷에서 날짜·체중·BMI·체지방률·골격근량(SMM)·체지방량을 추출하며, 저장 전 검토·수정 및 기존 기록 편집/삭제를 지원합니다.
* **감량 퀄리티 리포트:** 전체 체중 변화 중 순수 체지방이 차지하는 비중(%)과 주차별 감량 궤적, 5대 핵심 지표 추세 차트, 30일 체중 × 섭취량 상관 분석을 제공합니다.

### 6. 😴 수면 대시보드 & 100점 수면 점수 (`/sleep`)
* **헬스 커넥트 4단계 수면 & 낮잠 연동:** 깊은 수면 · REM · 얕은 수면 · 깸 4단계 비율과 낮잠 세션을 자동 병합해 분석하며, 홈 대시보드 카드에서 최근 수면 요약을 바로 확인할 수 있습니다. *(삼성 헬스·갤럭시 핏에서 수면이 안 넘어오는 경우 상단의 **Health Sync 동기화 가이드**를 참고하세요.)*
* **100점 수면 점수 & 7일 수면 밸런스:** 수면 시간(45점) · 효율(20점) · 깊은 수면(15점) · REM(10점) · 취침 규칙성(10점)을 종합해 직관적인 점수와 맞춤 회복 조언을 제공하며, 7일 목표 수면 대비 누적 초과/부채(밸런스)를 추적합니다.

### 7. 🤖 학술 근거 기반 AI 코치 & 쇼핑몰 공유 스캐너
* **큐레이션 학술 레퍼런스 팩 (`v2026.12.1`):** 근비대·근력·영양·유산소·수면 분야의 최신 공신력 논문·가이드라인을 도메인별 선택 주입해 토큰 효율을 유지하고, 모든 핵심 조언에 `[출처: ...]`를 명시합니다. `근거` 탭에서 버전별 업데이트 내역과 핵심 요약을 확인하고 앱 재빌드 없이 최신화할 수 있습니다.
* **1탭 실시간 웹 검색 & SNS 스타일 채팅 UI:** 입력창 상단의 `웹 검색` 칩으로 필요 시 Google Search Grounding을 켜고 끌 수 있으며, 출력 토큰 제한으로 답변이 잘리면 자동으로 안내 배너와 `이어서 답변` 버튼을 표시합니다.
* **쇼핑몰 공유 인앱 스캐너 (Android):** 쿠팡·네이버·iHerb 등에서 `공유하기 → Botsboong Helper`를 선택하면 0-토큰 텍스트 파싱 + 인앱 브라우저 가격/성분표 캡처 스캐너로 프로틴 단성비·영양제 가성비 순위를 즉시 미리보고 저장할 수 있습니다.

---

## 🏷️ 버전별 업데이트 내역

각 버전을 클릭하면 해당 버전의 **GitHub Release 페이지(변경사항 및 APK/IPA)** 로 바로 이동합니다. 전체 상세 내역은 [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)에서 확인할 수 있습니다.

| 버전 | 주요 업데이트 내용 | 바로가기 |
| :--- | :--- | :---: |
| **[v1.9.2](https://github.com/eeengng/botsboong/releases/tag/v1.9.2)** *(최신)* | **8대 헬스머신 브랜드 인기 머신 72종 프리셋 추가(싸이벡스·해머스트렝스·뉴텍·라이프 휘트니스·파나타·너틸러스·스타트랙·짐80)** · **기존 3D 동작 애니메이션 매핑 & 내 헬스장 사진 첨부** · **운동 탭 브랜드 필터 칩 & 한/영 브랜드 검색** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.9.2) |
| **[v1.9.1](https://github.com/eeengng/botsboong/releases/tag/v1.9.1)** | **공유 상품 가져오기(`ShareImport`) 프로틴 종류(`유청/대두/기타`) 선택 추가** · **식단 `내 음식` 탭 상단 보유 프로틴·즐겨찾기 접기/펼치기 토글 개선** · **iOS IPA 빌드를 정식 릴리즈 전용으로 제한** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.9.1) |
| **[v1.9.0](https://github.com/eeengng/botsboong/releases/tag/v1.9.0)** | **수면 대시보드 & 100점 수면 점수·맞춤 조언(헬스 커넥트 4단계+낮잠)** · **AI 코치 학술 근거 팩(`v2026.12.1`)·`근거` 탭·1탭 웹 검색·답변 잘림 감지·부드러운 SNS 채팅 UI** · **쿠팡/쇼핑몰 공유 인앱 스캐너(가격/성분 자동 인식 & 실시간 단성비/가성비 순위)** · **홈 주간 캘린더 지난 운동 상세 조회** · **모든 OCR 사진 확대 미리보기 & 메모리 누수 제거** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.9.0) |
| **[v1.8.2](https://github.com/eeengng/botsboong/releases/tag/v1.8.2)** | **MFDS DB 연결 사전 테스트 후 활성화(활용신청 미승인·키 미등록·CORS 안내)** | [릴리즈 · APK/IPA](https://github.com/eeengng/botsboong/releases/tag/v1.8.2) |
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
# 한국 식약처 식품영양성분 DB 검색용 (공공데이터포털 발급 키)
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

더 자세한 기능 설명과 아키텍처는 **[통합 워크플로우 가이드 (docs/NUTRITION_WORKFLOW.md)](docs/NUTRITION_WORKFLOW.md)** 를 참고해 주세요.

---

## ⚖️ 라이선스 및 오픈소스 출처 (Acknowledgements)

* 이 프로젝트는 **[GNU Affero General Public License v3.0 (AGPL-3.0-or-later)](LICENSE)** 라이선스를 따릅니다.
* **[openGym](https://github.com/DuarteSantos8/openGym)** (AGPL-3.0-or-later)을 기반으로 확장 개발되었습니다.
