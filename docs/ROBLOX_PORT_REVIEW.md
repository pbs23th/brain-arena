# Brain Arena 로블록스 이식 검토서

> 작성일: 2026-12-25 · 출시 순서: CrazyGames → Poki → 로블록스
> 기준 코드: `fix/puzzle-engine-blockers` 브랜치

## 1. 결론

기존 앱을 옮기는 작업이 아니라 **규칙 엔진만 재사용하는 재개발**이다.
`shared/`는 외부 패키지와 DOM에 의존하지 않아 Luau로 옮길 수 있고, React UI와 Cloudflare 서버는 새로 만든다.
첫 출시는 전체 18종이 아니라 **터치로 푸는 퍼즐 6종 + 흑과 백**으로 줄인다.

## 2. 코드 처리 방침

| 영역 | 규모 | 방침 |
| :--- | :--- | :--- |
| `shared/puzzles`, `shared/duel`, `roundArc`, `prng` | 약 7,250줄 | Luau로 이식. TS 구현을 정답 기준으로 삼아 대조 테스트 |
| `worker/room.ts` | 2,121줄 | 라운드·부저·채점·힌트 규칙만 이식. 소켓·저장·재접속 처리는 옮기지 않음 |
| `worker/directory.ts`, `worker/index.ts` | 723줄 | 로블록스에서는 쓰지 않음(웹 포털판은 유지). 로블록스 서버와 매칭으로 대체 |
| `src/` React UI | 약 13,200줄 | 로블록스에서는 쓰지 않음(웹 포털판은 유지). ScreenGui로 모바일 우선 재설계 |
| `useVoiceChat.ts`, `soundEngine.ts` | 1,506줄 | 로블록스에서는 쓰지 않음. 플랫폼 음성, 업로드한 사운드로 대체 |
| `electron/` | 90줄 | 로블록스에는 불필요 |

## 3. 소스에서 확인한 문제

### 수정 완료 (`fix/puzzle-engine-blockers`)

1. **정답 유출**: 클라이언트로 보내는 퍼즐 `id`에 시드가 있었다. 생성기가 클라이언트에도 있으므로 정답을 그대로 재생성할 수 있었다(18종, 난이도 3개 모두 재현).
2. **`equation_pyramid` 생성 예외**: 시드 20,000개당 쉬움 41개, 보통·어려움 각 23개에서 예외가 났다. 수정 후 0개.

### 이식 때 반영할 것

3. **`matchstick_shape` 문제 수 부족**: 시드 400개에서 서로 다른 문제가 쉬움 4개, 보통·어려움 각 33개뿐이다. 시작 템플릿을 늘리기 전에는 첫 출시에서 제외한다.
4. **남은 참가자가 모두 정답인데 라운드가 안 끝남**: 레이스 모드에서 아직 못 푼 마지막 참가자가 나가면 유예 시간이나 제한시간까지 기다린다. `PlayerRemoving`에서 종료 조건을 다시 검사한다.
5. **접속자 ID를 클라이언트가 정함**: `handleJoin`이 보낸 `playerId`를 그대로 믿는데, 이 ID는 다른 참가자에게도 전송된다. 로블록스에서는 `RemoteEvent`가 넘겨주는 `Player`만 쓴다.
6. **솔로 채점이 클라이언트에 있음**: `SoloArena.tsx`가 직접 생성하고 채점한다. 순위나 보상을 붙이려면 서버로 옮긴다.
7. **한국어가 엔진에 박혀 있음**: `shared/`에만 한국어 줄이 433줄이다. Luau 엔진은 문장 대신 메시지 키와 값만 반환한다.

## 4. Luau 이식 주의점

- `SeededRNG`: `Math.imul`은 double 곱셈으로 대체하면 하위 비트가 깨진다. 16비트씩 나눠 곱하고 매 단계 `bit32`로 32비트를 유지한다.
- 배열 시작이 0과 1로 다르다. 외부로 나가는 인덱스는 0 기준을 유지하고 접근할 때만 +1 한다.
- `Map`은 삽입 순서를 보장하지만 Luau 테이블은 아니다. `equationPyramid`처럼 `Map`을 순회해 뽑는 생성기는 키 순서 배열을 따로 둔다.
- `table.sort`는 안정 정렬이 아니다. 동점 비교 기준을 명시한다.
- Node 기준 최악 생성 시간은 `cipher` 10.5ms, `matchstick_shape` 10.1ms다. 나머지는 약 5ms 이하다. Luau에서는 다시 측정한다.
- 생성기와 정답은 `ServerScriptService`/`ServerStorage`에만 둔다. `ReplicatedStorage`에는 공개 타입과 표시용 상수만 둔다.

## 5. 첫 출시 범위

| 종목 | 입력 | 선정 이유 |
| :--- | :--- | :--- |
| `gyul_hap` | 카드 3장 탭 | 규칙이 짧고 경쟁이 잘 됨 |
| `hexagon_sum` | 칸 3개 탭 | 숫자만으로 이해됨 |
| `lights_out` | 칸 탭 | 비언어 |
| `memory_maze` | 칸 탭 | 비언어, 긴장감 |
| `equation_pyramid` | 타일 5개 탭 | 수리 종목 대표 |
| `mensa_matrix` | 보기 선택 | 비언어 |
| `black_white` (1:1) | 타일 탭 | 화면이 단순한 심리전 |

- 최대 8명, 레이스와 부저 모드, 5라운드. 인원이 비면 봇으로 채운다.
- 제외: 팀전, 유리 칠판, 관리자 페이지, 자체 채팅과 음성, 나머지 퍼즐 12종과 대결 3종.
- 이름과 설명: 방송 프로그램명은 스토어 문구에 쓰지 않는다. 방송에서 온 종목명(결! 합! 등)도 새 이름을 붙인다.

## 6. 브랜치 순서

| 순서 | 브랜치 | 완료 기준 |
| :---: | :--- | :--- |
| 0 | `fix/puzzle-engine-blockers` | 완료 |
| 1 | `roblox/port-review` | 이 문서 |
| 2 | `roblox/core-luau` | Rojo 구조, RNG, 퍼즐 6종, 흑과 백. TS가 만든 기준 데이터와 결과 일치 |
| 3 | `roblox/match-server` | 라운드·부저·채점·이탈 처리. 서버 권위 검증 |
| 4 | `roblox/mobile-ui` | 휴대폰 화면에서 6종 모두 터치로 완주 |
| 5 | `roblox/release` | 영어 우선 문구, 저장, 수익화, 등급 설문, 비공개 테스트 |

3과 4는 2에서 메시지 형식을 확정한 뒤 병행할 수 있다.

## 7. 출시 전 확인할 플랫폼 요건

- 게시 자격: 연령 확인, 신분증 인증, 2단계 인증, 콘텐츠 등급 설문이 공식 문서에 나온다. 게시 직전에 현재 조건을 다시 확인한다. ([Kids and Select](https://create.roblox.com/docs/production/publishing/kids-and-select), [계정 인증](https://create.roblox.com/docs/production/publishing/account-verification))
- 사용자가 입력한 글을 화면에 표시하면 개발자가 필터링해야 한다. 첫 버전은 자유 입력을 두지 않고 기본 채팅만 쓴다. ([텍스트 필터링](https://create.roblox.com/docs/ui/text-filtering))
- 수익 참고: 최근 60일 9.99달러 이상 결제한 이용자가 하루 10분 이상 플레이하면 5 Robux. 단, 그날 실행한 첫 3개 게임에 들어야 한다. ([Creator Rewards](https://create.roblox.com/docs/creator-rewards)) 그래서 한 판을 5라운드로 하고 바로 다음 판으로 잇는다.

## 8. 남은 위험

- 이전 전략 문서는 "퍼즐·퀴즈는 노출이 불리하다"는 이유로 로블록스를 포기 항목에 두었다. 이 위험은 그대로다. 4번 브랜치까지 만든 뒤 비공개 테스트에서 한 판 완주율과 재시작률을 보고 계속할지 정한다.
