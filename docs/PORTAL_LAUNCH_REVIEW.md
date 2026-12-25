# CrazyGames · Poki 출시 검토서

> 작성일: 2026-12-25 · 출시 순서: **CrazyGames → Poki → 로블록스**
> 로블록스는 `roblox/port-review` 브랜치의 `docs/ROBLOX_PORT_REVIEW.md` 참고

## 1. 먼저 정할 것: Poki 독점 조건

Poki는 웹 독점 계약을 선호한다(기본 5년, 다른 웹 포털 게시 불가, 수익 배분은 Poki 유입 50:50, 직접 유입 100%).
이미 다른 웹 플랫폼에 나온 게임은 **수익 배분 없는 1회성 정액 비독점 계약** 대상이라고 안내한다. ([계약 유형](https://developers.poki.com/guide/revenue-deal-types))
즉 CrazyGames에 먼저 내면 Poki 독점 계약은 기대하기 어렵다. 안내 문서 기준이며 실제 조건은 계약서로 확인한다.

| 선택 | 결과 |
| :--- | :--- |
| CrazyGames 먼저 | 심사 없이 Basic으로 반응 확인 가능. Poki는 비독점 정액만 기대 |
| Poki 먼저 | 독점 수익 배분 가능. 선별 심사이며, 통과하면 CrazyGames 불가 |
| 다른 게임으로 나누기 | 풀버전은 CrazyGames, 구성이 다른 경량 게임은 Poki. 같은 게임으로 보는지 Poki에 확인 필요 |

## 2. 완료 (`portal/web-build`)

`npm run build:portal`로 `dist-portal/`을 만든다. 다른 도메인의 하위 폴더에서 방 생성, 2인 입장, 대전 시작까지 확인했다.

| 문제 | 조치 |
| :--- | :--- |
| `/lobby-art/...` 같은 절대 경로는 포털에서 깨짐(CrazyGames 금지) | 상대 경로로 변경 |
| `/api`와 WebSocket이 포털 도메인으로 감 | `.env.portal`의 서버 주소 사용, 방 API에만 CORS 허용(관리자 API 제외) |
| Google Fonts 요청(Poki는 외부 요청 기본 차단) | 포털 빌드에서 제거, 시스템 글꼴 사용 |
| 자유 채팅(Poki 금지, CrazyGames는 필터와 SDK 연동 필수), 음성 채팅 | 포털 빌드에서 제외. 게임 알림만 표시 |
| 자체 사이트로 가는 초대 링크 | 숨김. 방 코드는 유지 |
| 접속자 이름을 관리자 페이지로 전송 | 포털 빌드에서 전송 안 함 |
| 타이틀 이미지 4.1MB | JPG 0.4MB. 원본은 `art-source/` |

전체 용량은 약 5.8MB에서 2.1MB로 줄었다(CrazyGames 초기 다운로드 한도 50MB, 모바일 홈 20MB).

**주의:** 포털 빌드는 이 브랜치의 워커를 배포해야 동작한다. 현재 라이브 서버에는 CORS 설정이 없다.

## 3. 남은 작업

### 두 포털 공통

1. **영어화** — 완료(`portal/i18n-en`). 한국어 원문이 사전의 키다. 서버와 엔진은 원문과 값을 보내고, 화면이 플레이어 언어로 바꾼다(`shared/text.ts`, `src/i18n/en.ts`). 새 문장을 추가하고 영어를 빠뜨리면 테스트가 실패한다. 일본어는 홈 화면의 이름만 있고 나머지는 영어로 나온다. 관리자 화면은 한국어로 둔다.
2. **타이틀 이미지 교체** — "멀티플레이", "싱글플레이", "닉네임", "초상화 변경"이 그림에 그려져 있다. 글자 없는 이미지로 바꾸고 HTML 글자를 얹는다. 로비 그림의 "[Type message...]"도 지운다.
3. **작은 화면 (완료: `portal/small-screen`, `portal/ui-layout`)** — 머리글과 버튼줄 높이를 고정하고 칠판이 나머지를 쓴다. 칠판 크기는 같은 화면이면 퍼즐, 풀이, 해설 단계가 바뀌어도 같다. 640×360, 821×462, 휴대폰 세로(360×600 이상)에서 18종 모두 스크롤 없이 보인다. 휴대폰에서는 로고, 경기 중 채팅, 초상화를 숨긴다. 풀이·경기 기록 칸은 없앴고 온라인 채팅만 남겼다.
4. **첫 플레이까지 한 번 클릭** — CrazyGames Full 기준. 홈에 빠른 시작(봇 대전)을 둔다.
5. **닉네임 비속어 필터** — Poki는 엄격한 필터를 요구한다. 첫 버전은 자동 생성 이름만 쓰는 방법이 간단하다.
6. **이름과 문구** — 두 포털 모두 창작물 기준이 있다. 방송 프로그램명과 방송 고유 종목명은 쓰지 않는다.
7. **개인정보처리방침** — 외부 서버를 쓰므로 Poki는 게임 안 화면과 공개 URL을 요구한다.

### CrazyGames (`portal/crazygames`)

- SDK v3: 초기화, 로딩, `gameplayStart`/`gameplayStop`, 음소거 설정
- 방 상태 공유, 초대, 즉시 멀티플레이, CrazyGames 이름 표시와 자동 로그인(Full)
- Basic은 SDK 없이도 되지만 광고 수익이 없다. 혼자 하는 모드가 있으므로 Basic부터 시작할 가능성이 크다.

### Poki (`portal/poki`)

- SDK: `init`, `gameLoadingFinished`, `gameplayStart`/`gameplayStop`, `commercialBreak`
- 외부 서버 사용 승인 신청(Settings → CSP)
- 모바일과 태블릿 지원

## 4. 브랜치 순서

| 순서 | 브랜치 | 상태 |
| :---: | :--- | :--- |
| 0 | `fix/puzzle-engine-blockers` | 완료 |
| 1 | `portal/web-build` | 완료 |
| 2 | `portal/ui-polish` | 완료: 배경, 글꼴, 아이콘, 색, 용어 통일 |
| 3 | `portal/i18n-en` | 영어화와 타이틀 이미지 |
| 4 | `portal/small-screen` | 640×360까지 퍼즐 18종과 대결 4종 |
| 5 | `portal/crazygames` | SDK 연동 후 제출 |
| 6 | `portal/poki` | 계약 조건 확인 후 |
| 7 | `roblox/core-luau` 이후 | 로블록스 검토서 순서대로 |

3번에서 엔진 문장을 메시지 키로 분리하면 로블록스 이식에도 그대로 쓴다.

## 5. 출처

- CrazyGames: [기술](https://docs.crazygames.com/requirements/technical/), [게임플레이](https://docs.crazygames.com/requirements/gameplay/), [멀티플레이](https://docs.crazygames.com/requirements/multiplayer/), [출시 단계](https://docs.crazygames.com/requirements/intro/)
- Poki: [품질 요건](https://developers.poki.com/guide/requirements-quality), [외부 자원](https://developers.poki.com/guide/external-resources-policy), [안전](https://developers.poki.com/guide/content-player-safety)
- 두 곳 모두 음성 채팅 규정은 찾지 못했다. CrazyGames의 독점 관련 조건도 확인하지 못했다.

## CrazyGames 접수와 품질 가이드라인

접수는 2027년 1월 10일에 다시 열린다고 한다(사용자 전달, 공식 문서에서는 확인하지 못함).
[품질 가이드라인](https://docs.crazygames.com/requirements/quality/)은 필수가 아니라 권장이다. 아래는 지금 게임과 비교한 결과다.

| 항목 | 상태 | 처리할 곳 |
|---|---|---|
| 자연스러운 영어, 흔한 이름이나 남의 이름과 혼동 금지 | 반영. 영어 종목명 변경: Wall Territory, Six-Card Target, Triple Match, Light the Grid, Shade Duel | `portal/i18n-en` |
| 처음 온 사람이 바로 들어가는 짧고 건너뛸 수 있는 안내, 글보다 그림 | 없음. 지금은 규칙 도감뿐이다 | `portal/crazygames` |
| Esc 키 피하기(전체 화면이 풀림) | 창 닫기와 경기 중단에 Esc 사용 중 | `portal/crazygames` |
| 혼자 하기를 친구와 하기만큼 눈에 띄게 | 충족(타이틀의 두 버튼) | - |
| 기기에 맞는 화면 | 퍼즐과 대결판이 스크롤 없이 한 화면에 들어옴. 휴대폰 세로의 로비도 한 화면에 들어옴 | `portal/ui-layout` (완료) |
