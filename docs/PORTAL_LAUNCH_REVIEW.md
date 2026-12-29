# CrazyGames · Poki 출시 검토서

> 작성일: 2026-12-25 · 갱신일: 2026-12-29 · 출시 순서: **CrazyGames → Poki → 로블록스**
> 로블록스는 `roblox/port-review` 브랜치의 `docs/ROBLOX_PORT_REVIEW.md` 참고

## 1. Poki 독점 조건

> **결정(2026-12-25): CrazyGames에 먼저 낸다.** Poki에서는 1회성 정액 계약만 기대한다.

Poki는 웹 독점 계약을 선호한다(기본 5년, 다른 웹 포털 게시 불가, 수익 배분은 Poki 유입 50:50, 직접 유입 100%).
이미 다른 웹 플랫폼에 나온 게임은 **수익 배분 없는 1회성 정액 비독점 계약** 대상이라고 안내한다. ([계약 유형](https://developers.poki.com/guide/revenue-deal-types), [배분 비율](https://developers.poki.com/guide/working-with-poki))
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
2. **타이틀·로비 이미지 클린 교체 (완료: `dk/chore-cg-launch-prep`)** — `art-source/title-desk.png`의 한글 문구(멀티플레이·싱글플레이·닉네임)와 `art-source/lobby-desk.jpg`의 고정 문구(LOBBY·RACE·BUZZER·5 ROUNDS·START·NOTES & CHAT·[Type message...])를 `art-source/extend-desks.mjs`로 제거하고, 좌측 커피잔 미러 확장 왜곡을 순수 목재 페이드로 교체했다. 로비 문구는 `RoomLobby.tsx`/`RoomLobby.css`의 실제 HTML/CSS 텍스트(`tr`)로 올려 다국어를 지원한다. ("초상화 변경"은 원본 그림에 그려진 글자가 아니라 `PortraitPicker.tsx` 버튼이었다.)
3. **작은 화면 (완료: `portal/small-screen`, `portal/ui-layout`)** — 머리글과 버튼줄 높이를 고정하고 칠판이 나머지를 쓴다. 칠판 크기는 같은 화면이면 퍼즐, 풀이, 해설 단계가 바뀌어도 같다. 640×360, 821×462, 휴대폰 세로(360×600 이상)에서 18종 모두 스크롤 없이 보인다. 휴대폰에서는 로고, 경기 중 채팅, 초상화를 숨긴다. 풀이·경기 기록 칸은 없앴고 온라인 채팅만 남겼다.
4. **첫 플레이까지 한 번 클릭** — 완료(`portal/crazygames`). 포털 빌드의 홈에 바로 시작(쉬운 AI 대결 5라운드) 버튼이 있고, CrazyGames에 처음 온 사람은 메뉴 없이 이 경기로 들어간다.
5. **닉네임 안전 · `safe` 방 분리 (완료: `dk/chore-cg-launch-prep`)** — 모든 포털 빌드(`IS_PORTAL`: CrazyGames·Poki·portal)에서 비로그인 게스트는 자동 생성 이름(`shared/generatedName.ts`)을 고정 사용하고(눌러서 다른 이름 선택 가능), 온라인 방 생성·목록·입장도 `safe` 방으로 분리한다. 서버(`worker/room.ts`)는 `safe` 방에서 자유 채팅을 차단하고 목록 밖 이름을 결정적 자동 생성 이름으로 바꾼다. (CrazyGames 로그인 계정명은 홈·싱글에서 표시되나, 서버 토큰 검증 도입 전까지 `safe` 온라인 방 안에서는 보안상 자동 생성 이름으로 치환된다.)
6. **이름과 문구** — 두 포털 모두 창작물 기준이 있다. 방송 프로그램명과 방송 고유 종목명은 쓰지 않는다. (영어 UI는 `Wall Territory`, `Triple Match` 등으로 치환 완료.)
7. **개인정보처리방침 (보류)** — `public/privacy.html` 영문본 작성과 설정 모달 연결은 완료됐다. **운영자 이름·연락처 표기 여부와 데이터 보관/삭제 기간, 공개 URL 확정은 대표님·유연호님 결정 대기 중**이다.

### CrazyGames (`portal/crazygames`)

SDK v3 연동 완료. 빌드는 `npm run build:crazygames`, 올릴 폴더는 `dist-crazygames`다. 코드는 `src/platform/crazygames.ts`에 모여 있고, SDK가 없거나 꺼져 있어도 게임은 그대로 진행된다.

- 플레이 시작/종료와 로딩 신호, 음소거 설정, 계정 저장(Data 모듈), 로그인한 사람의 CrazyGames 이름
- 방 상태 공유, 초대 링크, 초대로 바로 입장, 즉시 멀티플레이
- 광고(midgame): 라운드 경기가 끝나고 결과를 보여주기 전, 1:1 AI 대결을 다시 할 때, 온라인 1:1이 끝나고 로비로 갈 때. 간격(3분)은 CrazyGames가 조절한다. 보상형 광고와 배너는 넣지 않았다.
- Basic Launch(7~21일)에는 광고가 꺼져 있고 수익이 없다. 7일 이상, 500회 이상 플레이된 뒤 Full Launch 심사를 통과하면 광고가 켜진다. 정산은 100유로부터 매달. 배분율은 공개 문서와 약관에 없다.
- [개발자 약관](https://files.crazygames.com/documents/developer_terms_20250818.pdf)(2025-08-18): 독점은 선택이다. 정식 출시 후 2개월 동안 웹에서 CrazyGames에만 두면 그 기간 보상이 50% 늘어난다. 스팀과 앱 마켓은 제외. **보류: 공개된 우리 사이트가 이 조건에 어긋나는지 문의·적용 여부 미결정.** 계약은 정식 출시 후 1년이며 자동 연장되고, 끝난 뒤에도 최대 1년 더 게시될 수 있다.

- 언어: 포털 빌드는 한국어를 뺐다(영어가 기본). 우리 사이트는 한국어가 기본이고 광고와 결제가 없다.

제출 자료는 `store/crazygames`에 있다. 소개 글과 조작법은 `listing.md`, 표지 세 장은 `art-source/covers/render.mjs`, 미리보기 영상 두 개는 `art-source/video/record.mjs`로 다시 만든다. 타이틀·로비 화면이 바뀌었으므로 제출 전에 영상을 다시 찍고 컷 경계·음량 수치를 검수한다.

제출 전에 할 일:

1. 서버 배포(2026-12-25 완료). 서버 쪽 코드를 바꾸면 제출 전에 다시 배포한다.
2. 제출 화면에서 "Progress Save"를 켠다. 끄면 기록이 브라우저에만 남는다.
3. 개발자 포털의 Preview에서 광고, 로그인, 초대를 실제로 확인한다. 로컬에서는 SDK 테스트 모드만 확인했다.
4. SDK와 심사 기준이 바뀌었는지 문서를 다시 본다.
5. **보류: 무료로 열 범위를 정한다.** 스팀에서는 방 만들기 권한을 팔 계획이라, 팀전, 부저전, 문제 선택까지 웹에서 모두 열면 충돌한다. ([스팀 판매 방식](./STEAM_ROADMAP.md))
6. **보류: 개인정보처리방침 운영자·연락처·보관 기간 확정** 및 `store/crazygames` 미리보기 영상 재촬영.

### Poki (`portal/poki`)

SDK v2 연동 완료. 빌드는 `npm run build:poki`, 올릴 폴더는 `dist-poki`다. 코드는 `src/platform/poki.ts`에 있고, 게임은 두 포털 공통 창구인 `src/platform/portal.ts`만 부른다.

| 항목 | 처리 |
| :--- | :--- |
| 광고 | `commercialBreak`를 다음 문제, 새 경기, 재대결, 로비로 돌아갈 때 부른다. 빈도는 Poki가 정한다 |
| 이름 | 직접 입력 없이 만들어진 이름만 쓰고, 누르면 다른 이름이 나온다 |
| 온라인 방 | Poki에서 만든 방은 서버가 채팅을 막고 이름을 검사한다. Poki 이용자는 이런 방에만 들어간다 |
| 휴대폰 | 왼쪽 위 Poki 버튼 자리를 비운다(`src/platform/poki.css`) |
| 개인정보처리방침 | 설정 화면에서 열린다. 원본은 `public/privacy.html` |

남은 일:

- 외부 서버 사용 승인 신청(Settings → CSP). 공개된 개인정보처리방침 주소가 필요하다
- **보류: 개인정보처리방침에 운영자 이름과 연락처·데이터 보관 기간을 넣을지 결정**
- Poki Inspector와 실제 휴대폰에서 확인, 썸네일 제작

## 4. 브랜치 순서

| 순서 | 브랜치 | 상태 |
| :---: | :--- | :--- |
| 0 | `fix/puzzle-engine-blockers` | 완료 |
| 1 | `portal/web-build` | 완료 |
| 2 | `portal/ui-polish` | 완료: 배경, 글꼴, 아이콘, 색, 용어 통일 |
| 3 | `portal/i18n-en` | 영어화와 타이틀 이미지 |
| 4 | `portal/small-screen` | 640×360까지 퍼즐 18종과 대결 4종 |
| 5 | `portal/crazygames` | SDK 연동과 서버 배포 완료, 접수가 열리면 제출 |
| 6 | `portal/poki` | SDK 연동과 서버 배포 완료. CrazyGames 출시 후 진행 |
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
| 처음 온 사람이 바로 들어가는 짧고 건너뛸 수 있는 안내, 글보다 그림 | 반영. 첫 퍼즐 위에 그림 세 개짜리 안내 한 장, 한 번 눌러 닫음 | `portal/crazygames` (완료) |
| Esc 키 피하기(전체 화면이 풀림) | 반영. 포털 빌드는 Esc를 쓰지 않음 | `portal/crazygames` (완료) |
| 혼자 하기를 친구와 하기만큼 눈에 띄게 | 충족(타이틀의 두 버튼) | - |
| 기기에 맞는 화면 | 퍼즐과 대결판이 스크롤 없이 한 화면에 들어옴. 휴대폰 세로의 로비도 한 화면에 들어옴 | `portal/ui-layout` (완료) |
