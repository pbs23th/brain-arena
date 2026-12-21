# 뇌섹 아레나 (Brain Arena) — Steam PC 16:9 UI/UX 비평 & 개선 작업서

> **작성일**: 2026-12-15  
> **기준 목표**: Steam PC 설치형 전체화면(16:9 · 1920×1080 / 1280×720, 키보드+마우스 중심, 모바일 제외)  
> **진단 기준**: `impeccable critique` Dual-Agent 비평 + `impeccable detect` 정적 스캔 + 1280×720 / 1440×810 라이브 브라우저 실측  
> **현재 종합 점수**: **17 / 40 (42.5% · Poor)**  
> **발견 이슈**: 총 **26건** (P0: 6건 · P1: 11건 · P2: 7건 · P3: 2건)  
> **원본 스냅샷**: `.impeccable/critique/2026-12-14T16-32-51Z__src.md` (추후 `impeccable critique` 재실행 시 자동 점수 비교 기준)

---

## 0. 요약 & 작업 분배 가이드

겉모습의 컨셉(탐정 서재·예능 스튜디오 테이블탑)은 스팀 인디 게임으로서 개성이 확실하지만,  
① **1280×720 레이아웃 충돌**, ② **스팀 PC 키보드 조작·안전장치 부재**, ③ **설정/퍼즐 내부에 섞인 기본 OS 웹 폼·다크 SaaS 카드**가 체감 완성도를 떨어뜨리고 있습니다.

### 추천 작업 분담 (충돌 방지)
| 담당 | 영역 | 해당 이슈 ID |
|---|---|---|
| **Antigravity (기능·로직·UX 제어)** | 키보드 단축키, 확인 모달, `canStart`/에러 표시, 1:1 정원 표시, `reveal` 액션바 분리, `제목/설명` 구조, 재접속/복사 폴백, `aria-label` | `F3`, `F4`, `F5`, `F6`, `F12`, `F14`, `F19`, `F20`, `F22`, `F23` |
| **GPT (시각 디자인·CSS·아트)** | 1280×720 점수표/독 배치, 대기실 명패/카드/설정창 디자인, 16:10/21:9 책상 배경 확장, 회전 다이얼, 칠판 내부 팔레트·폰트 통일 | `F1`, `F2`, `F7`, `F8`, `F9`, `F10`, `F11`, `F13`, `F15`, `F16`, `F17`, `F18`, `F21`, `F24`, `F25`, `F26` |

---

## 1. Phase 1 — P0 즉시 수정 (레이아웃 충돌 & 스팀 PC 필수 조작)

가장 체감이 크고 첫 판 1분 안에 드러나는 치명적 결함 6건입니다.

- [ ] **F1 · 솔로 점수표 4번 플레이어(`타논리 AI`) 잘림 및 회색 OS 스크롤바 제거**
  - **위치**: `src/components/SoloDesk.css:8`, `src/components/MultiArena.css:30`
  - **문제**: 1280×720에서 `.match-ledger ul`이 `max-height`(~201px)에 걸려 4명째 참가자가 `38.4px` 세로로 잘리고 윈도우 기본 회색 스크롤바가 노출됨.
  - **수정**: 우측 컬럼을 `grid-template-rows: auto auto minmax(0, 1fr)`로 재설계하고 4인 이하에서는 무스크롤 컴팩트 행(42~46px)으로 전원 표시.

- [ ] **F2 · `AudioControlDock` / `VoiceControlDock` 겹침 제거 (상단 HUD 레일 통합)**
  - **위치**: `src/components/AudioControlDock.tsx:20-24`, `src/components/VoiceControlDock.tsx`, `src/components/MultiArena.css:3,105`
  - **문제**: `position: fixed` 우하단 오디오 독이 솔로 `대결 기록` 메모장과 멀티 `ChatPanel` 전송 버튼 영역을 가림.
  - **수정**: 떠 있는 웹 알약 독을 없애고 아레나 상단 `.match-heading`, 로비 상단 `.ink-tools`, 메뉴 상단 모서리 HUD 레일로 편입.

- [x] **F3 · 정답 공개(`reveal`) 시 제출 바·해설 박스 정면 충돌 수정** *(완료 — 2026-12-16: `ActionDockContext` `"hidden"` 분기로 `reveal` 중 `<PuzzleActions>` 완전 비렌더링)*
  - **위치**: `src/components/SoloArena.tsx:542`, `src/components/MultiArena.tsx:424`, `src/components/MultiArena.css:157-162`
  - **문제**: `reveal` 진입 시 포털 타겟이 `null`이 되면서 `<PuzzleActions>`가 칠판 내부 하단으로 떨어지고, `.match-solution-note`가 그 위를 덮쳐 절반이 겹침.
  - **수정**: `reveal` 중에는 `<PuzzleActions>`를 렌더링하지 않고, 하단 전용 해설 영역(footer/drawer)을 분리.

- [x] **F4 · 스팀 PC 전역 키보드 단축키 & 모달 `Esc` 닫기 구현** *(완료 — 2026-12-16: `Space` 부저+키캡, `1~6` 객관식 선택, `W` 칠판, `H` 힌트, `Enter` 다음 라운드, `Esc` 모달/팝오버 닫기, SVG 보드 `tabIndex`/`Enter` 포커스)*
  - **위치**: `src/App.tsx`, `src/components/RoomLobby.tsx`, `src/components/SoloArena.tsx`, `src/components/MultiArena.tsx`, `src/components/AudioControlDock.tsx`, `src/components/puzzles/MatchstickView.tsx:124`, `src/components/duel/WallGoView.tsx:137`
  - **문제**: `M`(마이크 음소거) 외 단축키가 전무함. 부저 모드 `Space` 무반응, `모드 / 설정`·사운드 팝오버 `Esc` 미작동, SVG 보드 키보드 포커스 불가.
  - **수정**: 입력창 포커스 외 전역 단축키 추가 — `Space`(부저 + 버튼 `[SPACE]` 키캡), `Esc`(열린 모달/팝오버 닫기 또는 일시정지 메뉴), `Enter`(정답 공개 후 다음 라운드), `W`(유리 칠판 토글), `H`(힌트). SVG 클릭 요소에 `tabIndex`/`Enter` 또는 숫자키(`1`~`6`) 단축 조작 추가.

- [x] **F5 · 경기 중 `나가기` & 1:1 `기권` 오클릭 방지 확인창 추가** *(완료 — 2026-12-16: `ConfirmModal` 적용 — `Esc` 취소 / `Enter` 확인)*
  - **위치**: `src/components/SoloArena.tsx:349`, `src/components/MultiArena.tsx:216`, `src/components/duel/DuelRenderer.tsx:59`, `src/components/RoomLobby.tsx:136`
  - **문제**: 경기 중 `나가기`나 1:1 `기권`을 실수로 한 번 누르면 확인 없이 즉시 경기 종료/기권패 처리됨.
  - **수정**: 테이블탑 테마의 빠른 확인 `<dialog>`(`Esc` 취소 / `Enter` 확인) 적용, 또는 `기권` 버튼에 1초 길게 누르기(Hold) 적용.

- [x] **F6 · 1:1·팀전 조건 미충족 시 `START` 잠금 + 로비 에러 배너 연결** *(완료 — 2026-12-16: `canStart` 잠금·사유 표시 + `room.error` 로비 인라인 알림 연결)*
  - **위치**: `src/App.tsx:213-237`, `src/components/RoomLobby.tsx:313`
  - **문제**: 1:1 데스매치에 혼자 있거나 팀전 한쪽 팀이 비어 있어도 `START` 봉인이 활성화돼 있고, `App.tsx`가 `room.error`를 `RoomLobby`에 넘기지 않아 에러가 안 보임.
  - **수정**: `canStart` + 차단 사유 리본(`"1:1 데스매치는 2명이 필요합니다"`, `"레드/블루 팀 최소 1명씩 필요"`) 표시, `room.error`를 `RoomLobby`에 전달해 인라인 알림 배너 노출.

---

## 2. Phase 2 — P1 가독성·대기실·규칙 안내 개선 (11건)

플레이어가 처음 들어왔을 때 “어색하다 / 헷갈린다”고 느끼는 지점을 해결하는 작업입니다.

- [ ] **F7 · 대기실 방 코드(`ROOM: GYEYKQ`) 명패 넘침 수정**
  - **위치**: `src/components/RoomLobby.css:9`
  - **문제**: 마지막 글자가 황동 명패 우측 테두리에 닿고, `#ead5ab` 단색 박스가 일러스트 질감과 이질적.
  - **수정**: 폰트 스케일(`clamp(14px, 1.55cqw, 24px)`)·자간 축소, 투명 배경 또는 벡터 황동 명패화 + `"클릭해서 복사"` 툴팁.

- [ ] **F8 · FFA/팀전 좌석 카드 기본 닉네임 잘림(`♛ 뇌섹...`) 수정**
  - **위치**: `src/components/RoomLobby.css:78-87`
  - **문제**: 좌우 분할(48%/52%) 때문에 텍스트 폭이 ~65px에 불과해 기본 닉네임 `뇌섹도전자`조차 `♛ 뇌섹...`으로 잘림.
  - **수정**: 1:1 카드처럼 **세로 폴라로이드형(위 초상화 / 아래 전폭 이름표)**으로 전환해 8~12자 한글 닉네임이 잘리지 않게 표시.

- [ ] **F9 · 대기실 `모드 / 설정` 시트 웹 폼 제거 & 용어 순화** *(부분 완료: `CATEGORY_LABELS` 번호 제거·`격자·논리` 순화 및 `Esc` 닫기 반영 / 시각 디자인·다이얼로그 스타일링은 GPT 담당)*
  - **위치**: `src/components/RoomLobby.tsx:179-312`, `src/components/RoomLobby.css:22`, `shared/puzzles/types.ts:41-49`
  - **문제**: 배경 어두워짐(backdrop) 없이 좌석 위에 떠 있고, 파란 OS 기본 체크박스·`<fieldset>`·`<select>`가 노출되며 `1. 성냥개비`, `4. WPC·격자` 등 내부 번호/전문 용어 사용.
  - **수정**: 네이티브 `<dialog>` + 따뜻한 어두운 `::backdrop` + `Esc` 닫기 + 황동/양피지 필 토글 적용, 분류명에서 번호 제거 및 `WPC·격자` → `격자·논리`로 순화.

- [ ] **F10 · 대기실 저대비 요소(`START` 봉인·팀 빈자리·상단 이모지) 개선**
  - **위치**: `src/components/RoomLobby.tsx:120-134,313`, `src/components/RoomLobby.css:25-27,89,98-101`
  - **문제**: 붉은 봉인 위 어두운 `START` 저대비, 팀전 빈자리 `#846f50` 대비 ~1.8:1, 상단 바 어두운 이모지 저대비.
  - **수정**: `START` 봉인에 고대비 금빛/상아 `게임 시작` 텍스트 + 누름 애니메이션, 빈자리 밝은 크림 톤(`#f8e7c4`), 상단 Lucide 황동 아이콘 적용.

- [ ] **F11 · 초기 배경 로딩 깜빡임 제거 & 16:10/21:9 PC 레터박스 해소**
  - **위치**: `src/components/HomeTitle.css:10-18`, `src/components/RoomLobby.css:2-3`, `src/components/TabletopProps.tsx`
  - **문제**: 큰 배경 이미지 로딩 시 ~1초 단색 갈색 플래시 발생; 16:10(1920×1200)·울트라와이드 PC 모니터에서 단색 갈색 여백 노출.
  - **수정**: 호두나무 책상 텍스처를 100vw×100vh 전체로 확장하고 핵심 배경 에셋을 프리로드/번들링, 투명 핫스팟 대신 실제 버튼 컴포넌트 배치.

- [x] **F12 · 인게임 `제목`/`설명` 택일 토글 제거 & 56px 클리핑 해소** *(완료 — 2026-12-16: `[분류] 제목` + 규칙 동시 표시, 택일 토글 제거)*
  - **위치**: `src/components/SoloArena.tsx:467-493`, `src/components/MultiArena.tsx:357-382`, `src/components/MultiArena.css:190-191`
  - **문제**: 규칙을 보면 문제 제목/분류가 숨고 제목을 보면 규칙이 사라지며, `56px` 고정 높이가 긴 규칙을 내부 스크롤로 자름.
  - **수정**: 상단 1줄 제목(`[수리·연산] 카운트다운 넘버스`) + 바로 아래 자동 높이 규칙(2~3줄) 동시 표시, `제목`/`설명` 토글 삭제.

- [ ] **F13 · `SingleplayerMenu` 19개 평면 드롭다운 개선 & 우측 아트 분리**
  - **위치**: `src/components/SingleplayerMenu.tsx`, `src/components/MultiplayerMenu.tsx`, `src/components/SoloDesk.css`
  - **문제**: 싱글 자유 연습 페이지에 멀티 초대봉투 일러스트가 그대로 쓰이고, `연습 종목`이 19개짜리 OS `<select>`로 쏟아지며 모드 설명·프로필 표시가 누락됨.
  - **수정**: 싱글 전용 우측 페이지 연출(칠판/도감 스타일), 카테고리별 퍼즐 선택 모달(1줄 설명 포함), 메뉴 전반에 일관된 프로필 배지 표시.

- [x] **F14 · 대기 중인 방 목록 1:1 방 정원 `/8명` 표기 오류 수정** *(완료 — 2026-12-16)*
  - **위치**: `src/components/MultiplayerMenu.tsx:169,174`
  - **문제**: 1:1 방도 목록에 `2/8명`으로 표시되고 클릭이 막히지 않아, 들어간 뒤 만원 에러가 뜸.
  - **수정**: `matchFormat === "duel" ? 2 : 8` 반영해 `1/2명` 표시 및 2명 이상 시 만원 비활성화.

- [ ] **F15 · 대기실 `RACE`/`BUZZER` 설명 추가 & 실제 회전하는 `ROUNDS` 다이얼**
  - **위치**: `src/components/RoomLobby.tsx:170-175`, `src/components/RoomLobby.css:10-18,55-62`
  - **문제**: 영문 `RACE`/`BUZZER` 규칙 설명이 없고, `7 ROUNDS`는 투명 `<select>`가 덮인 정적 이미지라 바늘이 돌지 않고 클릭 가능한지도 모름.
  - **수정**: 스위치보드 하단에 1줄 한글 규칙 설명 바 추가 + 선택 라운드(`3/5/7/10`)에 따라 실제 각도가 회전하는 CSS/SVG 황동 다이얼 구현.

- [ ] **F16 · 1:1 데스매치 종목 1줄 규칙 노출 & 1:1 스피드전 설정 복구**
  - **위치**: `src/components/RoomLobby.tsx:162-177,270-305`
  - **문제**: 1:1 종목 랙에 게임 이름만 있고 1줄 규칙이 설정 모달에 숨어 있음. `18종 스피드전` 선택 시 라운드/풀이 시간/점수 방식이 데스크에서 사라짐.
  - **수정**: 종목 랙 바로 아래 1줄 규칙 바 상시 표시; `18종 스피드전` 선택 시 라운드·시간·점수 설정 행을 데스크에 인라인 표시.

- [ ] **F21 · 멀티 인게임 상대 상태 배지 복원 & 부저 대기 보드 안내** *(부분 완료: 부저 대기 안내 배너+`[SPACE]` 키캡 반영 / `.mp-card small` 배지 CSS는 GPT 담당)*
  - **위치**: `src/components/MultiplayerScores.css:31`, `src/components/MultiArena.tsx:425-483`
  - **문제**: `.mp-card small { display: none; }` 때문에 FFA/팀전에서 누가 부저를 눌렀는지·정답·탈락·쿨타임인지 안 보임. 부저 모드 대기 중 보드가 무반응인데 안내가 없음.
  - **수정**: FFA/팀전 카드에 컴팩트 상태 배지 복원 + 부저 대기 중 보드 상단에 `"🔔 답을 알면 [SPACE] 또는 부저를 눌러 도전하세요!"` 안내 배너 표시.

---

## 3. Phase 3 — P2/P3 스팀 완성도·톤 통일·접근성 마감 (9건)

- [ ] **F17 (P2) · `RoomLobby` 중복 설정 진입점 정리** (`RoomLobby.tsx:120-134,176-178,214-295`)
  - 상단 `{formatBadge}`와 하단 `모드 / 설정` 중복 정리, 떠 있는 `문제당 풀이 시간`을 스위치보드에 통합, `세부 설정`은 난이도·출제 분야·팀 자동 균형 전용으로 슬림화.
- [ ] **F18 (P2) · 칠판 내부 다크 SaaS 톤(`#0f172a`/`#38bdf8`)을 테이블탑 팔레트로 통일** (`index.css:439-513`, `BlackWhiteView.tsx`, `MakeTargetView.tsx`, `WhiteboardOverlay.tsx`, `PortraitPicker.css`)
  - 따뜻한 분필 상아색(`#f8f1de`), 황동(`#d4a03c`), 칠판 딥그린(`#162a23`), 밀랍 크림슨(`#c83e3b`) 톤 통일 + `PortraitPicker`를 폴라로이드 앨범 스타일로 업그레이드.
- [x] **F19 (P2) · 용어 및 버튼 라벨 통일** *(완료 — 2026-12-16: `← 메뉴로`/`← 방 나가기`/`경기 중단`, `점` 단위 통일, AI 대결 `다음 라운드 (N/7)`)* (`SoloArena.tsx`, `MultiArena.tsx`, `RoomLobby.tsx`)
  - 뒤로가기 라벨 통일(`← 메뉴로` / `← 방 나가기` / `← 경기 중단`), 점수 단위 `점`으로 통일, AI 대결 `"다음 랜덤 문제"` → `"다음 라운드 (N/7)"`.
- [x] **F20 (P2) · 스팀 PC 시스템 메뉴 추가 & 불필요 SVG 마운트 정리** *(완료 — 2026-12-16: 타이틀 `규칙 도감`·`설정·단축키` 모달 추가 + `TabletopBackdrop` 조건부 마운트)* (`HomeTitle.tsx`, `App.tsx`)
  - 타이틀에 `규칙 도감(18종+4종 미리보기)` · `설정(오디오/화면/단축키)` · `(데스크톱 패키징 시) 게임 종료` 탭 추가, 불투명 배경 아래 숨겨진 1920×1080 `TabletopBackdrop` 조건부 마운트.
- [x] **F22 (P2) · 엣지케이스 복구 보강** *(완료 — 2026-12-16: 초대/이전 방 1클릭 재입장 카드, 클립보드 복사 실패 폴백, 빈 방목록 CTA, 메모 ON 경고 배너, 빈 닉네임 검증)* (`HomeTitle.tsx`, `RoomLobby.tsx`, `MultiplayerMenu.tsx`, `WhiteboardOverlay.tsx`)
  - 방 안 새로고침 시 1클릭 재입장 카드, 클립보드 복사 실패 시 직접 복사 폴백 토스트, 빈 대기방 목록 안내 CTA, `메모 ON` 활성 시 상단 경고 배너(`"✏️ 메모 모드 활성 — [W]로 해제"`), 빈 닉네임 인라인 검증.
- [ ] **F24 (P2 · 디텍터 검출) · 대기실 폰트 이탈 통일** (`RoomLobby.css:3`)
  - `"Arial Narrow","Malgun Gothic"` 제거 후 앱 전역 웹폰트(`Noto Sans KR` / `Playfair Display`)로 통일.
- [ ] **F26 (P2 · 브라우저 실측) · `12px` 미만 초소형 텍스트 제거 & `.puzzle-stage` 11px 오버플로·모달 시맨틱 보강** (`index.css:133,362`, `RoomLobby.css:126`, `AudioControlDock.tsx`, `VoiceControlDock.tsx`, `PortraitPicker.tsx`)
  - `.ready-stamp`(9.5px), `.wood-sign-sub`(11px), `.ink-versus`(11px), 독 텍스트를 최소 `12px` 이상으로 상향, `.chalk-surface` 패딩 미세 조정으로 세로 오버플로 제거, `PortraitPicker`에 `role="dialog"` 추가.
- [x] **F23 (P3) · 전역 `:focus-visible` 황동 링 & 아이콘 버튼 `aria-label` 추가** *(완료 — 2026-12-16)* (`index.css`, `VoiceControlDock.tsx`, `AudioControlDock.tsx`)
  - 모든 화면에 일관된 황동 포커스 링(`outline: 2.5px solid #f6d584; outline-offset: 2px;`) 및 보이스 독 아이콘 버튼 `aria-label` 보강.
- [ ] **F25 (P3 · 디텍터 검출) · 카드·채팅 왼쪽 색띠(`side-tab`) 스타일 통일** (`MultiplayerScores.css:61-62`, `ChatPanel.tsx:100,120`)
  - `.mp-card[data-mood=solved/wrong]`과 시스템 채팅의 3~4px 왼쪽 색띠를 전체 1px 컬러 테두리 + 은은한 배경 틴트 및 도장 아이콘으로 통일.

---

## 4. 닐슨 10대 휴리스틱 기준선 (재검수 비교용)

| # | 항목 | 현재 점수 | 다음 점수(+1) 달성 핵심 이슈 |
|---|---|---:|---|
| 1 | 시스템 상태 가시성 | 2 / 4 | `F21`, `F6`, `F11` |
| 2 | 현실 세계와의 일치 | 2 / 4 | `F15`, `F9`, `F19` |
| 3 | 사용자 제어와 자유 | 2 / 4 | `F5`, `F4` |
| 4 | 일관성과 표준 | 2 / 4 | `F18`, `F9`, `F14`, `F24` |
| 5 | 오류 예방 | 1 / 4 | `F5`, `F6`, `F21` |
| 6 | 기억보다 직관적 인식 | 2 / 4 | `F15`, `F16`, `F12` |
| 7 | 사용의 유연성과 효율성 | 1 / 4 | `F4`, `F20` |
| 8 | 심미적이고 미니멀한 디자인 | 2 / 4 | `F1`, `F2`, `F3`, `F7`, `F8` |
| 9 | 오류 인식·진단·복구 | 2 / 4 | `F6`, `F22` |
| 10 | 도움말과 문서 | 1 / 4 | `F20`, `F15`, `F16` |
| **합계** | | **17 / 40** | **목표: 1차 수정 후 28+ (Good), 출시 전 34+** |

---

## 5. 작업 후 재검수 방법
수정 후 아래처럼 요청하면 이번 기준선(`17/40`)과 자동으로 항목별 해결 여부(`fixed` / `partly fixed` / `still open`) 및 점수 변화 추이를 비교할 수 있습니다.

- `"UI_CRITIQUE_IMPROVEMENTS.md 보고 Phase 1(P0)부터 작업해 줘"`
- `"수정 끝났으니 impeccable critique 다시 돌려서 점수 변화 확인해 줘"`
