# 뇌섹 아레나 (Brain Arena)

《문제적 남자》·《더 지니어스》·《대학전쟁》·《데블스 플랜》 스타일의 **100% 랜덤 생성 · 알고리즘 자동 검증** 실시간 멀티/싱글 두뇌 대결 게임입니다.

* **테스트 라이브 서버**: https://brain-arena.packet-defense.workers.dev
* **스택**: React 18 + TypeScript + Vite + Cloudflare Workers + SQLite Durable Objects

## 주요 문서
* [docs/PUZZLE_TYPES.md](./docs/PUZZLE_TYPES.md) — 12개 분야 80종 두뇌 서바이벌 게임 유형 마스터 카탈로그
* [docs/STEAM_ROADMAP.md](./docs/STEAM_ROADMAP.md) — 스팀 시장성 분석, 음성채팅 설계, 출시 로드맵 & 지인 테스트 체크리스트

## 실행 및 배포 명령어
```powershell
# 로컬 개발 서버 (Frontend + Cloudflare Workers + Durable Objects)
npm run dev

# 퍼즐 랜덤 생성·검증 단위 테스트 (11종 전체)
npm test

# 프로덕션 타입체크 + 빌드
npm run build

# Cloudflare Workers 라이브 배포
npm run deploy
```
