import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  LightsOutData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

export function applyLightsOutClick(board: boolean[], size: number, idx: number): boolean[] {
  const next = [...board];
  const r = Math.floor(idx / size);
  const c = idx % size;
  const dirs = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      const ni = nr * size + nc;
      next[ni] = !next[ni];
    }
  }
  return next;
}

export function reduceLightsOutClicks(clicks: number[]): number[] {
  const active: number[] = [];
  for (const idx of clicks) {
    const existingPos = active.indexOf(idx);
    if (existingPos !== -1) {
      active.splice(existingPos, 1);
    } else {
      active.push(idx);
    }
  }
  return active;
}

/** Returns updated active switch list, or null when blocked by the move limit. */
export function toggleLightsOutSelection(
  clicks: number[],
  idx: number,
  maxMoves: number
): number[] | null {
  const existingPos = clicks.indexOf(idx);
  if (existingPos !== -1) {
    return clicks.filter((_, i) => i !== existingPos);
  }
  if (clicks.length >= maxMoves) return null;
  return [...clicks, idx];
}

const nullspaceCache = new Map<number, number[]>();

function getLightsOutNullspace(size: number): number[] {
  const cached = nullspaceCache.get(size);
  if (cached) return cached;

  const n = size * size;
  // Build augmented GF(2) matrix rows: each row is bitmask of columns (size <= 5 -> n <= 25 fits in 32-bit int)
  const rows: number[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let mask = 0;
      const dirs = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          mask |= 1 << (nr * size + nc);
        }
      }
      rows.push(mask);
    }
  }

  // Row-reduce over GF(2) to RREF
  const pivotColForRow: number[] = [];
  const isPivotCol = new Array<boolean>(n).fill(false);
  let curRow = 0;
  for (let col = 0; col < n && curRow < n; col++) {
    let pivot = -1;
    for (let r = curRow; r < n; r++) {
      if ((rows[r] & (1 << col)) !== 0) {
        pivot = r;
        break;
      }
    }
    if (pivot === -1) continue;
    [rows[curRow], rows[pivot]] = [rows[pivot], rows[curRow]];
    for (let r = 0; r < n; r++) {
      if (r !== curRow && (rows[r] & (1 << col)) !== 0) {
        rows[r] ^= rows[curRow];
      }
    }
    pivotColForRow[curRow] = col;
    isPivotCol[col] = true;
    curRow += 1;
  }

  // Extract nullspace basis vectors from free columns
  const basis: number[] = [];
  for (let col = 0; col < n; col++) {
    if (isPivotCol[col]) continue;
    let vec = 1 << col;
    for (let r = 0; r < curRow; r++) {
      if ((rows[r] & (1 << col)) !== 0) {
        vec |= 1 << pivotColForRow[r];
      }
    }
    basis.push(vec);
  }

  // Enumerate all 2^(basis.length) nullspace vectors (16 for 4x4, 4 for 5x5)
  const allNull: number[] = [0];
  for (const b of basis) {
    const len = allNull.length;
    for (let i = 0; i < len; i++) {
      allNull.push(allNull[i] ^ b);
    }
  }
  nullspaceCache.set(size, allNull);
  return allNull;
}

function popcount(mask: number): number {
  let x = mask;
  let count = 0;
  while (x !== 0) {
    x &= x - 1;
    count += 1;
  }
  return count;
}

export function findMinimalLightsOutSolution(size: number, clicks: number[]): number[] {
  let mask = 0;
  for (const idx of clicks) {
    mask ^= 1 << idx;
  }
  const nullspace = getLightsOutNullspace(size);
  let bestMask = mask;
  let bestWeight = popcount(mask);
  for (const nv of nullspace) {
    const candidate = mask ^ nv;
    const w = popcount(candidate);
    if (w < bestWeight) {
      bestWeight = w;
      bestMask = candidate;
    }
  }
  const result: number[] = [];
  const total = size * size;
  for (let i = 0; i < total; i++) {
    if ((bestMask & (1 << i)) !== 0) result.push(i);
  }
  return result;
}

export function generateLightsOutPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // Upgraded: 4x4 for easy/normal, 5x5 for hard!
  const size = difficulty === "hard" ? 5 : 4;
  const total = size * size;
  const clickCount =
    difficulty === "easy" ? 4 : difficulty === "normal" ? rng.int(5, 6) : rng.int(6, 7);
  const minPar = difficulty === "easy" ? 3 : difficulty === "normal" ? 4 : 5;

  let board = Array<boolean>(total).fill(true);
  let chosenClicks: number[] = [];

  for (let attempt = 0; attempt < 120; attempt++) {
    board = Array<boolean>(total).fill(true);
    const indices = rng.shuffle(Array.from({ length: total }, (_, i) => i));
    const rawClicks = indices.slice(0, clickCount);
    const optimal = findMinimalLightsOutSolution(size, rawClicks);
    for (const c of optimal) {
      board = applyLightsOutClick(board, size, c);
    }
    chosenClicks = optimal;
    const offCount = board.filter((v) => !v).length;
    if (offCount >= Math.max(4, size) && optimal.length >= minPar) break;
  }

  // Strict click budget anchored to TRUE minimum coset solution (undo refunds clicks!)
  const maxMoves =
    difficulty === "easy"
      ? chosenClicks.length + 2
      : difficulty === "normal"
        ? chosenClicks.length + 1
        : chosenClicks.length;

  const coordsText = chosenClicks
    .map((idx) => txt`(${Math.floor(idx / size) + 1}행 ${(idx % size) + 1}열)`)
    .join(", ");

  const payload: LightsOutData = {
    type: "lights_out",
    size,
    initial: board,
    parMoves: chosenClicks.length,
    maxMoves,
  };

  return {
    id: `lights_out_${seed}`,
    type: "lights_out",
    category: "grid",
    difficulty,
    title: txt`전구 스위치 ${size}×${size} (${maxMoves}회 제한)`,
    instruction: txt`칸을 누르면 본인+상하좌우가 반전됩니다. 최대 ${maxMoves}개 스위치 조합으로 모든 전구를 켜세요! (같은 칸을 다시 누르면 취소·횟수 복구)`,
    hint: txt`같은 칸을 다시 누르면 클릭이 취소되어 횟수가 복구됩니다! 예시 최단 풀이에 포함된 스위치 2곳: (${Math.floor(chosenClicks[0] / size) + 1}행 ${(chosenClicks[0] % size) + 1}열), (${Math.floor(chosenClicks[1] / size) + 1}행 ${(chosenClicks[1] % size) + 1}열)`,
    payload,
    secret: {
      sampleAnswer: txt`${chosenClicks.length}수 해결`,
      solutionText: txt`예시 최단 풀이 (${chosenClicks.length}수): ${coordsText} 스위치를 순서 상관없이 1번씩 누르면 전체 점등됩니다.`,
      canonical: chosenClicks,
    },
  };
}

export function verifyLightsOutPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "lights_out") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const clicks = submission.lightsClicks;
  if (!Array.isArray(clicks) || clicks.length === 0) {
    return { correct: false, reason: "스위치를 눌러 모든 전구를 켜주세요." };
  }
  const { size, initial, maxMoves } = puzzle.payload;
  const total = size * size;
  for (const idx of clicks) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= total) {
      return { correct: false, reason: "잘못된 스위치 위치입니다." };
    }
  }
  // Mod-2 cancellation: toggling the same switch twice cancels out and refunds moves
  const reduced = reduceLightsOutClicks(clicks);
  if (reduced.length === 0) {
    return { correct: false, reason: "스위치를 눌러 모든 전구를 켜주세요." };
  }
  if (reduced.length > maxMoves) {
    return {
      correct: false,
      reason: txt`최대 클릭 횟수(${maxMoves}회)를 초과했습니다! 누른 칸을 다시 눌러 취소하거나 초기화하세요.`,
    };
  }
  let board = [...initial];
  for (const idx of reduced) {
    board = applyLightsOutClick(board, size, idx);
  }
  if (board.every(Boolean)) {
    return { correct: true, normalizedDisplay: txt`${reduced.length}수 만에 전체 점등!` };
  }
  const offCount = board.filter((v) => !v).length;
  return { correct: false, reason: txt`아직 꺼진 전구가 ${offCount}개 남아 있습니다.` };
}
