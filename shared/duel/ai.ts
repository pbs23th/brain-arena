import { tileShade } from "./blackWhite";
import { TRACK_OPENINGS, isSingleClosedLoop, validateMonorailPlacements } from "./monorail";
import type {
  BlackWhiteServerState,
  BlindOmokServerState,
  DuelAction,
  DuelServerState,
  MonorailState,
  TrackKind,
  WallDir,
  WallGoState,
} from "./types";
import { getReachableWallGoCells, getValidWallDirs, isWallBlocked } from "./wallGo";

const ALL_TRACKS: TrackKind[] = ["H", "V", "NE", "NW", "SE", "SW"];

function chooseBlackWhiteAi(state: BlackWhiteServerState, aiIdx: 0 | 1): DuelAction | null {
  const hand = [...state.hands[aiIdx]].sort((a, b) => a - b);
  if (hand.length === 0) return null;
  const oppIdx: 0 | 1 = aiIdx === 0 ? 1 : 0;
  const oppPick = state.currentPicks[oppIdx];

  // Follower: sees ONLY opponent's shade (black/white), never the exact number!
  if (oppPick !== null) {
    const oppShade = tileShade(oppPick);
    const oppPossible = state.hands[oppIdx].filter((v) => tileShade(v) === oppShade);
    const avgOpp =
      oppPossible.length > 0
        ? oppPossible.reduce((s, v) => s + v, 0) / oppPossible.length
        : 4;

    // Slight bluffing jitter around expected opponent value
    const target = avgOpp + (Math.random() < 0.35 ? 1 : 0);
    const beating = hand.filter((v) => v > target);
    if (beating.length > 0) {
      // Pick smallest tile likely to win while saving top cards when possible
      return { kind: "bw_pick", value: beating[0] };
    }
    // Sacrifice lowest tile when opponent shade looks too strong
    return { kind: "bw_pick", value: hand[0] };
  }

  // Lead: vary tempo based on score lead & remaining hand
  const scoreDiff = state.scores[aiIdx] - state.scores[oppIdx];
  if (hand.length <= 2) {
    return { kind: "bw_pick", value: hand[hand.length - 1] };
  }
  const midIdx = Math.floor(hand.length / 2);
  if (scoreDiff >= 2) {
    // Pressure with upper-mid tiles
    const idx = Math.min(hand.length - 1, midIdx + (Math.random() < 0.5 ? 1 : 0));
    return { kind: "bw_pick", value: hand[idx] };
  }
  if (scoreDiff <= -2) {
    // Push high tiles to recover
    return { kind: "bw_pick", value: hand[hand.length - 1] };
  }
  // Balanced mix of mid / low-bait / high
  const roll = Math.random();
  const idx = roll < 0.3 ? Math.max(0, midIdx - 1) : roll < 0.72 ? midIdx : Math.min(hand.length - 1, midIdx + 1);
  return { kind: "bw_pick", value: hand[idx] };
}

function bfsReachableArea(
  state: WallGoState,
  startR: number,
  startC: number,
  extraWall?: { r: number; c: number; dir: WallDir }
): number {
  const n = state.size;
  const hWalls = state.hWalls.map((row) => [...row]);
  const vWalls = state.vWalls.map((row) => [...row]);
  if (extraWall) {
    const { r, c, dir } = extraWall;
    if (dir === "N" && r > 0) hWalls[r - 1][c] = true;
    else if (dir === "S" && r < n - 1) hWalls[r][c] = true;
    else if (dir === "W" && c > 0) vWalls[r][c - 1] = true;
    else if (dir === "E" && c < n - 1) vWalls[r][c] = true;
  }
  const temp = { ...state, hWalls, vWalls };
  const visited = new Set<string>([`${startR},${startC}`]);
  const q: Array<[number, number]> = [[startR, startC]];
  let head = 0;
  while (head < q.length) {
    const [r, c] = q[head++];
    for (const [dr, dc, dir] of [
      [-1, 0, "N"],
      [1, 0, "S"],
      [0, -1, "W"],
      [0, 1, "E"],
    ] as const) {
      if (isWallBlocked(temp, r, c, dir)) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const key = `${nr},${nc}`;
      if (!visited.has(key)) {
        visited.add(key);
        q.push([nr, nc]);
      }
    }
  }
  return visited.size;
}

function chooseWallGoAi(state: WallGoState, aiIdx: 0 | 1): DuelAction | null {
  const n = state.size;
  const oppIdx: 0 | 1 = aiIdx === 0 ? 1 : 0;

  if (state.subPhase === "place") {
    const preferred: Array<[number, number]> = [
      [2, 2],
      [4, 4],
      [2, 4],
      [4, 2],
      [3, 3],
      [1, 3],
      [5, 3],
      [3, 1],
      [3, 5],
    ];
    for (const [r, c] of preferred) {
      if (!state.pieces.some((p) => p.r === r && p.c === c)) {
        return { kind: "wg_place", r, c };
      }
    }
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!state.pieces.some((p) => p.r === r && p.c === c)) {
          return { kind: "wg_place", r, c };
        }
      }
    }
    return null;
  }

  if (state.subPhase === "move") {
    const myPieces = state.pieces.filter((p) => p.owner === aiIdx);
    const oppPieces = state.pieces.filter((p) => p.owner === oppIdx);
    let bestScore = -Infinity;
    let bestMove: DuelAction | null = null;

    for (const piece of myPieces) {
      const cells = getReachableWallGoCells(state, piece.id);
      for (const cell of cells) {
        const dirs = getValidWallDirs(state, cell.r, cell.c);
        if (dirs.length === 0) continue;
        const centerDist = Math.abs(cell.r - 3) + Math.abs(cell.c - 3);
        const minOppDist = oppPieces.reduce(
          (best, op) => Math.min(best, Math.abs(cell.r - op.r) + Math.abs(cell.c - op.c)),
          99
        );
        // Prefer staying central & close enough to wall off opponent, with slight randomness
        const score = -centerDist * 1.4 - Math.abs(minOppDist - 2) * 1.1 + Math.random() * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestMove = { kind: "wg_move", pieceId: piece.id, toR: cell.r, toC: cell.c };
        }
      }
    }
    return bestMove;
  }

  if (state.subPhase === "wall" && state.activePieceId) {
    const piece = state.pieces.find((p) => p.id === state.activePieceId);
    if (!piece) return null;
    const dirs = getValidWallDirs(state, piece.r, piece.c);
    if (dirs.length === 0) return null;
    const oppPieces = state.pieces.filter((p) => p.owner === oppIdx);

    let bestScore = -Infinity;
    let bestDir: WallDir = dirs[0];
    for (const dir of dirs) {
      const dr = dir === "N" ? -1 : dir === "S" ? 1 : 0;
      const dc = dir === "W" ? -1 : dir === "E" ? 1 : 0;
      const nr = piece.r + dr;
      const nc = piece.c + dc;
      const myArea = bfsReachableArea(state, piece.r, piece.c, { r: piece.r, c: piece.c, dir });
      const oppArea = oppPieces.reduce(
        (sum, op) => sum + bfsReachableArea(state, op.r, op.c, { r: piece.r, c: piece.c, dir }),
        0
      );
      const facingOpp = oppPieces.some(
        (op) => Math.abs(nr - op.r) + Math.abs(nc - op.c) < Math.abs(piece.r - op.r) + Math.abs(piece.c - op.c)
      )
        ? 3.5
        : 0;
      const score = myArea * 1.3 - oppArea * 0.5 + facingOpp + Math.random() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestDir = dir;
      }
    }
    return { kind: "wg_wall", dir: bestDir };
  }

  return null;
}

function scoreOmokLine(board: number[][], r: number, c: number, who: 0 | 1): number {
  const n = board.length;
  let total = 0;
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    let count = 1;
    let openEnds = 0;
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign;
      let nc = c + dc * sign;
      while (nr >= 0 && nr < n && nc >= 0 && nc < n && board[nr][nc] === who) {
        count++;
        nr += dr * sign;
        nc += dc * sign;
      }
      if (nr >= 0 && nr < n && nc >= 0 && nc < n && board[nr][nc] === -1) {
        openEnds++;
      }
    }
    if (count >= 5) total += 100_000;
    else if (count === 4 && openEnds === 2) total += 15_000;
    else if (count === 4 && openEnds === 1) total += 2_400;
    else if (count === 3 && openEnds === 2) total += 1_800;
    else if (count === 3 && openEnds === 1) total += 220;
    else if (count === 2 && openEnds === 2) total += 120;
    else if (count === 2 && openEnds === 1) total += 25;
  }
  return total;
}

function chooseBlindOmokAi(state: BlindOmokServerState, aiIdx: 0 | 1): DuelAction | null {
  const n = state.size;
  const oppIdx: 0 | 1 = aiIdx === 0 ? 1 : 0;
  if (state.moveCount === 0) {
    return { kind: "omok_place", r: Math.floor(n / 2), c: Math.floor(n / 2) };
  }

  let bestScore = -Infinity;
  let bestCell: [number, number] | null = null;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (state.board[r][c] !== -1) continue;
      const attack = scoreOmokLine(state.board, r, c, aiIdx);
      const defend = scoreOmokLine(state.board, r, c, oppIdx) * 0.94;
      const centerBonus = 10 - (Math.abs(r - 4) + Math.abs(c - 4));
      const score = attack + defend + centerBonus + Math.random() * 6;
      if (score > bestScore) {
        bestScore = score;
        bestCell = [r, c];
      }
    }
  }
  return bestCell ? { kind: "omok_place", r: bestCell[0], c: bestCell[1] } : null;
}

function chooseMonorailAi(state: MonorailState): DuelAction | null {
  const n = state.size;
  // Find all empty cells adjacent to existing tracks
  const candidates: Array<{ r: number; c: number; kind: TrackKind; score: number }> = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (state.board[r][c] !== null) continue;
      let touches = false;
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && state.board[nr][nc] !== null) {
          touches = true;
          break;
        }
      }
      if (!touches) continue;

      for (const kind of ALL_TRACKS) {
        const check = validateMonorailPlacements(
          state.board,
          state.remainingTiles,
          [{ r, c, kind }],
          state.subPhase === "challenge_impossible"
        );
        if (!check.valid || !check.nextBoard) continue;
        // Immediate win if this completes the 16-tile closed loop!
        if (state.remainingTiles === 1 && isSingleClosedLoop(check.nextBoard)) {
          return { kind: "mono_commit", placements: [{ r, c, kind }] };
        }
        // Score keeping openings pointed toward interior empty cells
        let openInterior = 0;
        for (const dir of TRACK_OPENINGS[kind]) {
          const dr = dir === "N" ? -1 : dir === "S" ? 1 : 0;
          const dc = dir === "W" ? -1 : dir === "E" ? 1 : 0;
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
            if (check.nextBoard[nr][nc] === null) openInterior += 2;
            else openInterior += 1;
          }
        }
        const centerDist = Math.abs(r - 3) + Math.abs(c - 3);
        candidates.push({
          r,
          c,
          kind,
          score: openInterior * 3 - centerDist * 0.7 + Math.random() * 1.2,
        });
      }
    }
  }

  if (candidates.length === 0) {
    if (state.subPhase === "challenge_impossible") {
      return { kind: "mono_concede" };
    }
    if (state.remainingTiles <= 8) {
      return { kind: "mono_declare_impossible" };
    }
    return { kind: "resign" };
  }

  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0];
  return { kind: "mono_commit", placements: [{ r: chosen.r, c: chosen.c, kind: chosen.kind }] };
}

export function chooseDuelAiAction(state: DuelServerState, aiIdx: 0 | 1): DuelAction | null {
  if (state.winnerIndex !== null) return null;
  if (state.turnIndex !== aiIdx) return null;

  switch (state.gameType) {
    case "black_white":
      return chooseBlackWhiteAi(state, aiIdx);
    case "wall_go":
      return chooseWallGoAi(state, aiIdx);
    case "blind_omok":
      return chooseBlindOmokAi(state, aiIdx);
    case "monorail":
      return chooseMonorailAi(state);
  }
}
