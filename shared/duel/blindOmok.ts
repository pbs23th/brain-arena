import { txt } from "../text";
import type { BlindOmokPublicState, BlindOmokServerState, DuelPlayerRef } from "./types";

export const BLIND_OMOK_SIZE = 9;
export const BLIND_OMOK_TURN_MS = 15_000;
const FLASH_VISIBLE_MS = 1_600;

export function createBlindOmokDuel(
  players: [DuelPlayerRef, DuelPlayerRef],
  now: number
): BlindOmokServerState {
  const size = BLIND_OMOK_SIZE;
  return {
    gameType: "blind_omok",
    players,
    turnIndex: 0,
    turnStartedAt: now,
    turnEndsAt: now + BLIND_OMOK_TURN_MS,
    winnerIndex: null,
    lastMessage: txt`흑돌(${players[0].name}) 선공! 돌은 착수 후 1.6초 뒤 보이지 않게 됩니다. (턴 15초 블리츠 · 흑 3-3 금수)`,
    size,
    board: Array.from({ length: size }, () => Array<number>(size).fill(-1)),
    moveCount: 0,
    revealedCells: [],
    lastPlacement: null,
    lastFoul: null,
  };
}

function findWinningLine(
  board: number[][],
  r: number,
  c: number,
  owner: 0 | 1
): Array<{ r: number; c: number }> | null {
  const size = board.length;
  const axes: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (const [dr, dc] of axes) {
    const line: Array<{ r: number; c: number }> = [{ r, c }];
    for (let step = 1; step < 5; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size || board[nr][nc] !== owner) break;
      line.push({ r: nr, c: nc });
    }
    for (let step = 1; step < 5; step++) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size || board[nr][nc] !== owner) break;
      line.unshift({ r: nr, c: nc });
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function isBlackOpenThreeOnAxis(
  board: number[][],
  r: number,
  c: number,
  dr: number,
  dc: number
): boolean {
  const size = board.length;
  // Extract 11-cell window centered at index 5 = (r, c), where board[r][c] is already 0 (Black)
  const line: string[] = [];
  for (let offset = -5; offset <= 5; offset++) {
    const nr = r + dr * offset;
    const nc = c + dc * offset;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
      line.push("W");
    } else if (board[nr][nc] === 0) {
      line.push("B");
    } else if (board[nr][nc] === -1) {
      line.push(".");
    } else {
      line.push("W");
    }
  }

  // If (r, c) is already part of 4+ contiguous Black stones, this axis is a 4+, not an open three
  let left = 5;
  while (left > 0 && line[left - 1] === "B") left--;
  let right = 5;
  while (right < 10 && line[right + 1] === "B") right++;
  if (right - left + 1 >= 4) return false;

  // An open three exists iff placing a Black stone at some empty cell on this axis forms an exact ".BBBB." containing center (5)
  for (let i = 1; i <= 9; i++) {
    if (line[i] !== ".") continue;
    line[i] = "B";
    let makesOpenFour = false;
    for (let start = 0; start <= 5; start++) {
      // Check exact 6-cell pattern ".BBBB." at start..start+5
      if (
        line[start] === "." &&
        line[start + 1] === "B" &&
        line[start + 2] === "B" &&
        line[start + 3] === "B" &&
        line[start + 4] === "B" &&
        line[start + 5] === "."
      ) {
        // Ensure both center (5) and test cell (i) belong to these 4 B's
        if (5 >= start + 1 && 5 <= start + 4 && i >= start + 1 && i <= start + 4) {
          makesOpenFour = true;
          break;
        }
      }
    }
    line[i] = ".";
    if (makesOpenFour) return true;
  }
  return false;
}

export function isBlackDoubleThree(board: number[][], r: number, c: number): boolean {
  const axes: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  let openThreeCount = 0;
  for (const [dr, dc] of axes) {
    if (isBlackOpenThreeOnAxis(board, r, c, dr, dc)) {
      openThreeCount += 1;
      if (openThreeCount >= 2) return true;
    }
  }
  return false;
}

export function applyBlindOmokPlace(
  state: BlindOmokServerState,
  actorIndex: 0 | 1,
  r: number,
  c: number,
  now: number
): { ok: boolean; foul?: boolean; error?: string } {
  if (state.winnerIndex !== null) {
    return { ok: false, error: "이미 종료된 대결입니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "지금은 상대 차례입니다." };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, error: "보드 범위 밖입니다." };
  }

  const nextTurn: 0 | 1 = actorIndex === 0 ? 1 : 0;

  // Reject clicking an already-revealed stone without punishing as a hidden-stone foul
  if (state.revealedCells.some((cell) => cell.r === r && cell.c === c)) {
    return { ok: false, error: "이미 공개된 돌 위에는 착수할 수 없습니다." };
  }

  // Clicking an already-occupied hidden cell -> FOUL! Reveal that stone and forfeit turn!
  const existing = state.board[r][c];
  if (existing !== -1) {
    state.revealedCells.push({ r, c, owner: existing as 0 | 1 });
    state.lastFoul = { r, c, by: actorIndex, at: now };
    state.lastPlacement = null;
    state.turnIndex = nextTurn;
    state.turnStartedAt = now;
    state.turnEndsAt = now + BLIND_OMOK_TURN_MS;
    state.lastMessage = txt`⚠️ ${state.players[actorIndex].name}님 중복 착수 파울! 숨겨진 ${existing === 0 ? "흑돌" : "백돌"}이 공개되고 턴이 넘어갑니다.`;
    return { ok: true, foul: true };
  }

  // Temporarily place to check immediate 5-in-a-row win vs Black 3-3 forbidden move
  state.board[r][c] = actorIndex;
  const winLine = findWinningLine(state.board, r, c, actorIndex);
  if (!winLine && actorIndex === 0 && isBlackDoubleThree(state.board, r, c)) {
    state.board[r][c] = -1;
    return { ok: false, error: "흑돌(선공)은 쌍삼(3-3) 금수 자리에 놓을 수 없습니다." };
  }

  state.moveCount += 1;
  state.lastFoul = null;
  state.lastPlacement = {
    r,
    c,
    owner: actorIndex,
    visibleUntil: now + FLASH_VISIBLE_MS,
  };

  if (winLine) {
    state.winnerIndex = actorIndex;
    state.winningLine = winLine;
    state.winReason = txt`${state.players[actorIndex].name}님 5목 완성! (${state.moveCount}수)`;
    state.lastMessage = txt`🏆 ${state.winReason}`;
    return { ok: true };
  }

  if (state.moveCount >= state.size * state.size) {
    state.winnerIndex = "draw";
    state.winReason = "모든 칸이 채워져 무승부입니다.";
    state.lastMessage = txt`🏁 ${state.winReason}`;
    return { ok: true };
  }

  state.turnIndex = nextTurn;
  state.turnStartedAt = now;
  state.turnEndsAt = now + BLIND_OMOK_TURN_MS;
  state.lastMessage = txt`${state.players[actorIndex].name}님이 착수했습니다 (${state.moveCount}수). ${state.players[nextTurn].name}님 차례!`;
  return { ok: true };
}

export function handleBlindOmokTimeout(state: BlindOmokServerState, now: number): void {
  if (state.winnerIndex !== null) return;
  const actor = state.turnIndex;
  const winner: 0 | 1 = actor === 0 ? 1 : 0;
  state.winnerIndex = winner;
  state.winReason = txt`${state.players[actor].name}님 시간 초과! ${state.players[winner].name}님 승리!`;
  state.lastMessage = txt`⏰ ${state.winReason}`;
  state.turnEndsAt = now;
}

export function projectBlindOmok(
  state: BlindOmokServerState,
  now: number,
  viewerId = "",
  broadcastSpectator = false
): BlindOmokPublicState {
  const isFinished = state.winnerIndex !== null;
  const isSpectator =
    viewerId !== "" &&
    state.players[0].id !== viewerId &&
    state.players[1].id !== viewerId;
  const revealAll = isFinished || (isSpectator && broadcastSpectator);
  let visibleBoard: number[][];

  if (revealAll) {
    visibleBoard = state.board.map((row) => [...row]);
  } else {
    visibleBoard = Array.from({ length: state.size }, () => Array<number>(state.size).fill(-1));
    for (const cell of state.revealedCells) {
      visibleBoard[cell.r][cell.c] = cell.owner;
    }
    if (state.lastPlacement && now < state.lastPlacement.visibleUntil) {
      visibleBoard[state.lastPlacement.r][state.lastPlacement.c] = state.lastPlacement.owner;
    }
  }

  return {
    gameType: "blind_omok",
    players: state.players,
    turnIndex: state.turnIndex,
    turnStartedAt: state.turnStartedAt,
    turnEndsAt: state.turnEndsAt,
    winnerIndex: state.winnerIndex,
    winReason: state.winReason,
    lastMessage: state.lastMessage,
    disconnectedPlayerId: state.disconnectedPlayerId,
    disconnectForfeitAt: state.disconnectForfeitAt,
    size: state.size,
    moveCount: state.moveCount,
    visibleBoard,
    revealedCells: state.revealedCells,
    lastPlacement: state.lastPlacement,
    lastFoul: state.lastFoul,
    winningLine: state.winningLine,
  };
}
