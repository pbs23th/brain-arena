import { txt } from "../text";
import type { DuelPlayerRef, MonorailState, TrackKind, TrackPlacement, WallDir } from "./types";

export const MONORAIL_SIZE = 7;
export const MONORAIL_INITIAL_REMAINING = 14; // + 2 starting tiles = 16 total
export const MONORAIL_IMPOSSIBLE_MAX_REMAINING = 8; // At least 6 tiles placed (8 on board) before Impossible
export const MONORAIL_TURN_MS = 45_000;
export const MONORAIL_CHALLENGE_MS = 65_000;

export const TRACK_OPENINGS: Record<TrackKind, [WallDir, WallDir]> = {
  H: ["W", "E"],
  V: ["N", "S"],
  NE: ["N", "E"],
  NW: ["N", "W"],
  SE: ["S", "E"],
  SW: ["S", "W"],
};

const OPPOSITE: Record<WallDir, WallDir> = {
  N: "S",
  S: "N",
  E: "W",
  W: "E",
};

const DELTA: Record<WallDir, [number, number]> = {
  N: [-1, 0],
  S: [1, 0],
  E: [0, 1],
  W: [0, -1],
};

export function createMonorailDuel(
  players: [DuelPlayerRef, DuelPlayerRef],
  now: number
): MonorailState {
  const size = MONORAIL_SIZE;
  const board: (TrackKind | null)[][] = Array.from({ length: size }, () =>
    Array<TrackKind | null>(size).fill(null)
  );
  // Two central horizontal starting tracks
  board[3][2] = "H";
  board[3][3] = "H";

  return {
    gameType: "monorail",
    players,
    turnIndex: 0,
    turnStartedAt: now,
    turnEndsAt: now + MONORAIL_TURN_MS,
    winnerIndex: null,
    lastMessage: txt`${players[0].name}님 선공! 일직선으로 선로 1~3개를 이어 놓으세요.`,
    size,
    board,
    remainingTiles: MONORAIL_INITIAL_REMAINING,
    subPhase: "play",
    challengerIndex: null,
    lastTurnTiles: [],
  };
}

export function isSingleClosedLoop(board: (TrackKind | null)[][]): boolean {
  const size = board.length;
  const coords: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== null) coords.push({ r, c });
    }
  }
  if (coords.length < 4) return false;

  // Every track cell must have BOTH openings connected to a reciprocal neighbor
  for (const { r, c } of coords) {
    const kind = board[r][c]!;
    for (const dir of TRACK_OPENINGS[kind]) {
      const [dr, dc] = DELTA[dir];
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) return false;
      const neighbor = board[nr][nc];
      if (!neighbor || !TRACK_OPENINGS[neighbor].includes(OPPOSITE[dir])) return false;
    }
  }

  // Single connected loop traversal check
  const visited = new Set<string>();
  const start = coords[0];
  const stack: Array<{ r: number; c: number }> = [start];
  visited.add(`${start.r},${start.c}`);

  while (stack.length > 0) {
    const cur = stack.pop()!;
    const kind = board[cur.r][cur.c]!;
    for (const dir of TRACK_OPENINGS[kind]) {
      const [dr, dc] = DELTA[dir];
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      const key = `${nr},${nc}`;
      if (!visited.has(key)) {
        visited.add(key);
        stack.push({ r: nr, c: nc });
      }
    }
  }

  return visited.size === coords.length;
}

export function validateMonorailPlacements(
  board: (TrackKind | null)[][],
  remainingTiles: number,
  placements: TrackPlacement[],
  isChallengeProof: boolean
): { valid: boolean; reason?: string; nextBoard?: (TrackKind | null)[][] } {
  const size = board.length;
  if (placements.length === 0) {
    return { valid: false, reason: "최소 1개의 선로를 배치해야 합니다." };
  }
  if (!isChallengeProof && placements.length > 3) {
    return { valid: false, reason: "한 턴에는 최대 3개까지만 놓을 수 있습니다." };
  }
  if (placements.length > remainingTiles) {
    return { valid: false, reason: txt`남은 선로(${remainingTiles}개)보다 많이 놓을 수 없습니다.` };
  }

  const nextBoard = board.map((row) => [...row]);
  const seen = new Set<string>();

  for (const p of placements) {
    if (p.r < 0 || p.r >= size || p.c < 0 || p.c >= size) {
      return { valid: false, reason: "보드 밖에는 선로를 놓을 수 없습니다." };
    }
    const key = `${p.r},${p.c}`;
    if (seen.has(key) || nextBoard[p.r][p.c] !== null) {
      return { valid: false, reason: "이미 선로가 있는 칸에는 놓을 수 없습니다." };
    }
    if (!TRACK_OPENINGS[p.kind]) {
      return { valid: false, reason: "올바르지 않은 선로 모양입니다." };
    }
    seen.add(key);
    nextBoard[p.r][p.c] = p.kind;
  }

  // In normal play mode, placements in one turn must lie contiguously on the same row or same column
  if (!isChallengeProof && placements.length > 1) {
    const sameRow = placements.every((p) => p.r === placements[0].r);
    const sameCol = placements.every((p) => p.c === placements[0].c);
    if (!sameRow && !sameCol) {
      return { valid: false, reason: "한 턴에 놓는 선로는 같은 가로줄 또는 같은 세로줄에 일직선으로 배치해야 합니다." };
    }
    const coords = placements.map((p) => (sameRow ? p.c : p.r)).sort((a, b) => a - b);
    for (let i = 1; i < coords.length; i++) {
      if (coords[i] - coords[i - 1] !== 1) {
        return { valid: false, reason: "한 턴에 놓는 선로는 빈칸이나 기존 선로를 건너뛰지 않고 연속으로 붙여 놓아야 합니다." };
      }
    }
  }

  // Validate no dead-wall collisions or out-of-bounds openings on ALL placed tracks
  let touchesExistingViaTrack = false;
  for (const p of placements) {
    const openings = TRACK_OPENINGS[p.kind];
    for (const dir of openings) {
      const [dr, dc] = DELTA[dir];
      const nr = p.r + dr;
      const nc = p.c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
        return { valid: false, reason: "선로 끝이 보드 바깥을 향할 수 없습니다." };
      }
      const neighbor = nextBoard[nr][nc];
      if (neighbor) {
        if (!TRACK_OPENINGS[neighbor].includes(OPPOSITE[dir])) {
          return { valid: false, reason: "인접한 선로와 연결 방향이 어긋납니다." };
        }
        if (board[nr][nc] !== null) {
          touchesExistingViaTrack = true;
        }
      }
    }

    // Also check if any neighbor points INTO this tile without reciprocal opening
    for (const dir of ["N", "S", "E", "W"] as WallDir[]) {
      const [dr, dc] = DELTA[dir];
      const nr = p.r + dr;
      const nc = p.c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const neighbor = nextBoard[nr][nc];
      if (neighbor && TRACK_OPENINGS[neighbor].includes(OPPOSITE[dir])) {
        if (!openings.includes(dir)) {
          return { valid: false, reason: "기존 선로의 열린 끝과 자연스럽게 이어져야 합니다." };
        }
      }
    }
  }

  if (!touchesExistingViaTrack) {
    return { valid: false, reason: "기존 선로의 열린 끝과 최소 1곳 이상 연결되어야 합니다." };
  }

  // Ensure the entire track network stays a single connected component (no floating disconnected piece)
  const totalTracks: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (nextBoard[r][c] !== null) totalTracks.push({ r, c });
    }
  }
  const visited = new Set<string>([`3,2`]);
  const stack: Array<{ r: number; c: number }> = [{ r: 3, c: 2 }];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    const kind = nextBoard[cur.r][cur.c]!;
    for (const dir of TRACK_OPENINGS[kind]) {
      const [dr, dc] = DELTA[dir];
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const neighbor = nextBoard[nr][nc];
      const key = `${nr},${nc}`;
      if (neighbor && TRACK_OPENINGS[neighbor].includes(OPPOSITE[dir]) && !visited.has(key)) {
        visited.add(key);
        stack.push({ r: nr, c: nc });
      }
    }
  }

  if (visited.size !== totalTracks.length) {
    return { valid: false, reason: "모든 선로가 끊어지지 않고 하나로 이어져 있어야 합니다." };
  }

  // Must use ALL 16 tiles — closing a smaller loop early leaves remaining tiles unplayable
  const nextRemaining = remainingTiles - placements.length;
  if (nextRemaining > 0 && isSingleClosedLoop(nextBoard)) {
    return {
      valid: false,
      reason: txt`남은 선로(${nextRemaining}개)가 있어 순환선을 미리 닫을 수 없습니다! 16개 선로를 모두 연결해야 합니다.`,
    };
  }

  return { valid: true, nextBoard };
}

export function applyMonorailCommit(
  state: MonorailState,
  actorIndex: 0 | 1,
  placements: TrackPlacement[],
  now: number
): { ok: boolean; error?: string } {
  if (state.winnerIndex !== null) {
    return { ok: false, error: "이미 종료된 대결입니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "지금은 상대 차례입니다." };
  }

  const isChallenge = state.subPhase === "challenge_impossible";
  const check = validateMonorailPlacements(
    state.board,
    state.remainingTiles,
    placements,
    isChallenge
  );
  if (!check.valid || !check.nextBoard) {
    return { ok: false, error: check.reason ?? "유효하지 않은 선로 배치입니다." };
  }

  if (isChallenge) {
    if (placements.length !== state.remainingTiles || !isSingleClosedLoop(check.nextBoard)) {
      return {
        ok: false,
        error: "반박하려면 남은 선로를 모두 사용해 하나의 순환선을 완성해야 합니다!",
      };
    }
    state.board = check.nextBoard;
    state.remainingTiles -= placements.length;
    state.lastTurnTiles = placements;
    state.subPhase = "finished";
    state.winnerIndex = actorIndex;
    state.winReason = txt`${state.players[actorIndex].name}님 불가능 선언 반박 성공! 16타일 순환선 완성!`;
    state.lastMessage = txt`🏆 ${state.winReason}`;
    return { ok: true };
  }

  state.board = check.nextBoard;
  state.remainingTiles -= placements.length;
  state.lastTurnTiles = placements;

  if (state.remainingTiles === 0 && isSingleClosedLoop(state.board)) {
    state.subPhase = "finished";
    state.winnerIndex = actorIndex;
    state.winReason = txt`${state.players[actorIndex].name}님 16타일 모노레일 순환선 완성 승리!`;
    state.lastMessage = txt`🏆 ${state.winReason}`;
    return { ok: true };
  }

  if (state.remainingTiles <= 0) {
    const winner: 0 | 1 = actorIndex === 0 ? 1 : 0;
    state.subPhase = "finished";
    state.winnerIndex = winner;
    state.winReason = txt`남은 선로를 모두 소진했으나 순환선 미완성! ${state.players[winner].name}님 승리!`;
    state.lastMessage = txt`🏁 ${state.winReason}`;
    return { ok: true };
  }

  const nextTurn: 0 | 1 = actorIndex === 0 ? 1 : 0;
  state.turnIndex = nextTurn;
  state.turnStartedAt = now;
  state.turnEndsAt = now + MONORAIL_TURN_MS;
  state.lastMessage = txt`${state.players[actorIndex].name}님이 선로 ${placements.length}개 배치 (남은 선로 ${state.remainingTiles}개). ${state.players[nextTurn].name}님 차례!`;
  return { ok: true };
}

export function applyMonorailDeclareImpossible(
  state: MonorailState,
  actorIndex: 0 | 1,
  now: number
): { ok: boolean; error?: string } {
  if (state.winnerIndex !== null || state.subPhase !== "play") {
    return { ok: false, error: "지금은 불가능 선언을 할 수 없습니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "자신의 차례에만 불가능 선언을 할 수 있습니다." };
  }
  if (state.remainingTiles > MONORAIL_IMPOSSIBLE_MAX_REMAINING) {
    return {
      ok: false,
      error: txt`선로를 최소 ${MONORAIL_INITIAL_REMAINING - MONORAIL_IMPOSSIBLE_MAX_REMAINING}개 이상 배치한 뒤(남은 선로 ${MONORAIL_IMPOSSIBLE_MAX_REMAINING}개 이하)부터 불가능 선언을 할 수 있습니다.`,
    };
  }

  const defender: 0 | 1 = actorIndex === 0 ? 1 : 0;
  state.subPhase = "challenge_impossible";
  state.challengerIndex = actorIndex;
  state.turnIndex = defender;
  state.turnStartedAt = now;
  state.turnEndsAt = now + MONORAIL_CHALLENGE_MS;
  state.lastMessage = txt`🚨 ${state.players[actorIndex].name}님이 [완성 불가능]을 선언했습니다! ${state.players[defender].name}님은 남은 선로로 직접 순환선을 완성해 반박하거나 항복하세요!`;
  return { ok: true };
}

export function applyMonorailConcede(
  state: MonorailState,
  actorIndex: 0 | 1
): { ok: boolean; error?: string } {
  if (state.winnerIndex !== null || state.subPhase !== "challenge_impossible") {
    return { ok: false, error: "반박 단계가 아닙니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "상대의 반박을 기다리는 중입니다." };
  }
  const challenger: 0 | 1 = state.challengerIndex ?? (actorIndex === 0 ? 1 : 0);
  state.subPhase = "finished";
  state.winnerIndex = challenger;
  state.winReason = txt`${state.players[actorIndex].name}님 완성 불가 인정! ${state.players[challenger].name}님 승리!`;
  state.lastMessage = txt`🏆 ${state.winReason}`;
  return { ok: true };
}

export function handleMonorailTimeout(state: MonorailState, now: number): void {
  if (state.winnerIndex !== null) return;
  const wasChallenge = state.subPhase === "challenge_impossible";
  const loser = state.turnIndex;
  const winner: 0 | 1 = loser === 0 ? 1 : 0;
  state.subPhase = "finished";
  state.winnerIndex = winner;
  state.winReason =
    wasChallenge && state.challengerIndex === winner
      ? txt`${state.players[loser].name}님 반박 시간 초과! ${state.players[winner].name}님 불가능 선언 승리!`
      : txt`${state.players[loser].name}님 시간 초과! ${state.players[winner].name}님 승리!`;
  state.lastMessage = txt`⏰ ${state.winReason}`;
  state.turnEndsAt = now;
}
