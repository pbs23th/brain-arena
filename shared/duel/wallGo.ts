import { txt } from "../text";
import type { DuelPlayerRef, WallDir, WallGoState } from "./types";

export const WALL_GO_SIZE = 7;
export const WALL_GO_TURN_MS = 30_000;
export const MAX_WALL_GO_WALLS = 30;

const DIRS: Array<{ dir: WallDir; dr: number; dc: number }> = [
  { dir: "N", dr: -1, dc: 0 },
  { dir: "S", dr: 1, dc: 0 },
  { dir: "E", dr: 0, dc: 1 },
  { dir: "W", dr: 0, dc: -1 },
];

export function createWallGoDuel(
  players: [DuelPlayerRef, DuelPlayerRef],
  now: number
): WallGoState {
  const size = WALL_GO_SIZE;
  return {
    gameType: "wall_go",
    players,
    turnIndex: 0,
    turnStartedAt: now,
    turnEndsAt: now + WALL_GO_TURN_MS,
    winnerIndex: null,
    lastMessage: txt`말 배치 단계: ${players[0].name}님이 첫 번째 말을 놓아주세요.`,
    size,
    subPhase: "place",
    pieces: [],
    hWalls: Array.from({ length: size - 1 }, () => Array<boolean>(size).fill(false)),
    vWalls: Array.from({ length: size }, () => Array<boolean>(size - 1).fill(false)),
    activePieceId: null,
    scores: [0, 0],
    wallsPlaced: 0,
    maxWalls: MAX_WALL_GO_WALLS,
  };
}

export function isWallBlocked(
  state: Pick<WallGoState, "size" | "hWalls" | "vWalls">,
  r: number,
  c: number,
  dir: WallDir
): boolean {
  const { size, hWalls, vWalls } = state;
  if (dir === "N") return r <= 0 || hWalls[r - 1][c];
  if (dir === "S") return r >= size - 1 || hWalls[r][c];
  if (dir === "W") return c <= 0 || vWalls[r][c - 1];
  return c >= size - 1 || vWalls[r][c];
}

export function getValidWallDirs(
  state: Pick<WallGoState, "size" | "hWalls" | "vWalls">,
  r: number,
  c: number
): WallDir[] {
  return DIRS.map((d) => d.dir).filter((dir) => !isWallBlocked(state, r, c, dir));
}

export function getReachableWallGoCells(
  state: Pick<WallGoState, "size" | "hWalls" | "vWalls" | "pieces">,
  pieceId: string
): Array<{ r: number; c: number }> {
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) return [];

  const occupied = new Set(
    state.pieces.filter((p) => p.id !== pieceId).map((p) => `${p.r},${p.c}`)
  );

  // BFS depth 0..2 without crossing walls or occupied cells
  const visited = new Set<string>([`${piece.r},${piece.c}`]);
  const out: Array<{ r: number; c: number }> = [];
  const queue: Array<{ r: number; c: number; dist: number }> = [
    { r: piece.r, c: piece.c, dist: 0 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    // Must be able to place at least 1 wall at destination
    if (getValidWallDirs(state, cur.r, cur.c).length > 0) {
      out.push({ r: cur.r, c: cur.c });
    }
    if (cur.dist >= 2) continue;

    for (const { dir, dr, dc } of DIRS) {
      if (isWallBlocked(state, cur.r, cur.c, dir)) continue;
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      const key = `${nr},${nc}`;
      if (visited.has(key) || occupied.has(key)) continue;
      visited.add(key);
      queue.push({ r: nr, c: nc, dist: cur.dist + 1 });
    }
  }
  return out;
}

export function evaluateWallGoTerritories(state: WallGoState): {
  separated: boolean;
  scores: [number, number];
  territoryMap: number[][];
} {
  const { size } = state;
  const visited = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const territoryMap = Array.from({ length: size }, () => Array<number>(size).fill(-1));
  const scores: [number, number] = [0, 0];
  let separated = true;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (visited[r][c]) continue;
      const comp: Array<{ r: number; c: number }> = [];
      const q: Array<{ r: number; c: number }> = [{ r, c }];
      visited[r][c] = true;

      while (q.length > 0) {
        const cur = q.shift()!;
        comp.push(cur);
        for (const { dir, dr, dc } of DIRS) {
          if (isWallBlocked(state, cur.r, cur.c, dir)) continue;
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          if (!visited[nr][nc]) {
            visited[nr][nc] = true;
            q.push({ r: nr, c: nc });
          }
        }
      }

      const compSet = new Set(comp.map((p) => `${p.r},${p.c}`));
      let has0 = false;
      let has1 = false;
      for (const piece of state.pieces) {
        if (compSet.has(`${piece.r},${piece.c}`)) {
          if (piece.owner === 0) has0 = true;
          else has1 = true;
        }
      }

      if (has0 && has1) {
        separated = false;
      } else if (has0) {
        scores[0] += comp.length;
        for (const cell of comp) territoryMap[cell.r][cell.c] = 0;
      } else if (has1) {
        scores[1] += comp.length;
        for (const cell of comp) territoryMap[cell.r][cell.c] = 1;
      }
    }
  }

  return { separated, scores, territoryMap };
}

function finalizeWallGo(state: WallGoState, evalRes: ReturnType<typeof evaluateWallGoTerritories>): void {
  state.subPhase = "finished";
  state.activePieceId = null;
  state.scores = evalRes.scores;
  state.territoryMap = evalRes.territoryMap;
  state.winnerIndex =
    evalRes.scores[0] > evalRes.scores[1]
      ? 0
      : evalRes.scores[1] > evalRes.scores[0]
        ? 1
        : "draw";
  state.winReason =
    state.winnerIndex === "draw"
      ? txt`영토 동점! (${evalRes.scores[0]}칸 : ${evalRes.scores[1]}칸)`
      : txt`${state.players[state.winnerIndex].name}님 영토 승리! (${evalRes.scores[0]}칸 : ${evalRes.scores[1]}칸)`;
  state.lastMessage = txt`🏁 모든 말이 분리되었습니다! ${state.winReason}`;
}

export function applyWallGoPlace(
  state: WallGoState,
  actorIndex: 0 | 1,
  r: number,
  c: number,
  now: number
): { ok: boolean; error?: string } {
  if (state.subPhase !== "place" || state.winnerIndex !== null) {
    return { ok: false, error: "말 배치 단계가 아닙니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "지금은 상대 차례입니다." };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, error: "보드 범위 밖입니다." };
  }
  if (state.pieces.some((p) => p.r === r && p.c === c)) {
    return { ok: false, error: "이미 말이 놓여 있는 칸입니다." };
  }

  const ownedCount = state.pieces.filter((p) => p.owner === actorIndex).length;
  state.pieces.push({
    id: `p${actorIndex}_${ownedCount}`,
    owner: actorIndex,
    r,
    c,
  });

  // Snake draft order: P0 -> P1 -> P1 -> P0 (4 pieces total)
  const draftOrder: Array<0 | 1> = [0, 1, 1, 0];
  if (state.pieces.length < draftOrder.length) {
    const nextTurn = draftOrder[state.pieces.length];
    state.turnIndex = nextTurn;
    state.turnStartedAt = now;
    state.turnEndsAt = now + WALL_GO_TURN_MS;
    state.lastMessage = txt`말 배치 (${state.pieces.length}/4): ${state.players[nextTurn].name}님이 말을 배치하세요.`;
  } else {
    // Snake draft was P0 -> P1 -> P1 -> P0; grant P1 first move to balance P0's double placement tempo
    state.subPhase = "move";
    state.turnIndex = 1;
    state.turnStartedAt = now;
    state.turnEndsAt = now + WALL_GO_TURN_MS;
    state.lastMessage = txt`배치 완료! ${state.players[1].name}님 선공: 말을 0~2칸 이동 후 벽을 세우세요.`;
  }
  return { ok: true };
}

export function applyWallGoMove(
  state: WallGoState,
  actorIndex: 0 | 1,
  pieceId: string,
  toR: number,
  toC: number
): { ok: boolean; error?: string } {
  if (state.subPhase !== "move" || state.winnerIndex !== null) {
    return { ok: false, error: "말 이동 단계가 아닙니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "지금은 상대 차례입니다." };
  }
  const piece = state.pieces.find((p) => p.id === pieceId && p.owner === actorIndex);
  if (!piece) {
    return { ok: false, error: "자신의 말을 선택해 주세요." };
  }

  const reachable = getReachableWallGoCells(state, pieceId);
  if (!reachable.some((cell) => cell.r === toR && cell.c === toC)) {
    return { ok: false, error: "벽에 막히지 않은 0~2칸 이내의 빈 칸으로만 이동할 수 있습니다." };
  }

  piece.r = toR;
  piece.c = toC;
  state.activePieceId = piece.id;
  state.subPhase = "wall";
  state.lastMessage = txt`${state.players[actorIndex].name}님: 도착한 칸의 한 변에 벽을 세우세요.`;
  return { ok: true };
}

export function applyWallGoWall(
  state: WallGoState,
  actorIndex: 0 | 1,
  dir: WallDir,
  now: number,
  fromTimeout = false
): { ok: boolean; error?: string } {
  if (state.subPhase !== "wall" || state.winnerIndex !== null || !state.activePieceId) {
    return { ok: false, error: "벽 설치 단계가 아닙니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "지금은 상대 차례입니다." };
  }
  const piece = state.pieces.find((p) => p.id === state.activePieceId && p.owner === actorIndex);
  if (!piece) {
    return { ok: false, error: "활성 말을 찾을 수 없습니다." };
  }
  if (isWallBlocked(state, piece.r, piece.c, dir)) {
    return { ok: false, error: "이미 벽이 있거나 보드 외곽입니다." };
  }

  if (!fromTimeout) {
    const ct = (state.consecutiveTimeouts ??= [0, 0]);
    ct[actorIndex] = 0;
  }

  if (dir === "N") state.hWalls[piece.r - 1][piece.c] = true;
  else if (dir === "S") state.hWalls[piece.r][piece.c] = true;
  else if (dir === "W") state.vWalls[piece.r][piece.c - 1] = true;
  else state.vWalls[piece.r][piece.c] = true;

  state.wallsPlaced = (state.wallsPlaced ?? 0) + 1;
  state.activePieceId = null;

  const evalRes = evaluateWallGoTerritories(state);
  state.scores = evalRes.scores;

  if (evalRes.separated || state.wallsPlaced >= (state.maxWalls ?? MAX_WALL_GO_WALLS)) {
    finalizeWallGo(state, evalRes);
    if (!evalRes.separated) {
      state.lastMessage = txt`🏁 최대 벽(${state.maxWalls ?? MAX_WALL_GO_WALLS}개) 도달! 확정 영토 집계: ${state.winReason}`;
    }
    return { ok: true };
  }

  // Check if next player has any legal move+wall
  const nextTurn: 0 | 1 = actorIndex === 0 ? 1 : 0;
  const nextHasMove = state.pieces
    .filter((p) => p.owner === nextTurn)
    .some((p) => getReachableWallGoCells(state, p.id).length > 0);

  if (!nextHasMove) {
    finalizeWallGo(state, evalRes);
    return { ok: true };
  }

  state.subPhase = "move";
  state.turnIndex = nextTurn;
  state.turnStartedAt = now;
  state.turnEndsAt = now + WALL_GO_TURN_MS;
  state.lastMessage = txt`${state.players[nextTurn].name}님 차례입니다. 말을 0~2칸 이동하고 벽을 세우세요.`;
  return { ok: true };
}

export function handleWallGoTimeout(state: WallGoState, now: number): void {
  if (state.winnerIndex !== null) return;
  const actor = state.turnIndex;
  const ct = (state.consecutiveTimeouts ??= [0, 0]);
  ct[actor] += 1;
  if (ct[actor] >= 2) {
    const winner: 0 | 1 = actor === 0 ? 1 : 0;
    state.subPhase = "finished";
    state.activePieceId = null;
    state.winnerIndex = winner;
    state.winReason = txt`${state.players[actor].name}님 2연속 시간 초과 기권! ${state.players[winner].name}님 승리!`;
    state.lastMessage = txt`⏰ ${state.winReason}`;
    state.turnEndsAt = now;
    return;
  }

  if (state.subPhase === "place") {
    for (let r = 1; r < state.size - 1; r++) {
      for (let c = 1; c < state.size - 1; c++) {
        if (!state.pieces.some((p) => p.r === r && p.c === c)) {
          applyWallGoPlace(state, actor, r, c, now);
          return;
        }
      }
    }
    return;
  }

  if (state.subPhase === "move") {
    const myPieces = state.pieces.filter((p) => p.owner === actor);
    for (const p of myPieces) {
      const cells = getReachableWallGoCells(state, p.id);
      if (cells.length > 0) {
        const pick = cells[cells.length - 1];
        applyWallGoMove(state, actor, p.id, pick.r, pick.c);
        break;
      }
    }
  }

  if (state.subPhase === "wall" && state.activePieceId) {
    const piece = state.pieces.find((p) => p.id === state.activePieceId);
    if (piece) {
      const dirs = getValidWallDirs(state, piece.r, piece.c);
      if (dirs.length > 0) {
        applyWallGoWall(state, actor, dirs[0], now, true);
      }
    }
  }
}
