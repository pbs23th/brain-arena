import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  MatchstickShapeData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

const GRID = 3; // 3x3 cells -> 4*3=12 horiz edges [0..11], 3*4=12 vert edges [12..23]
const TOTAL_EDGES = 24;

export function hEdge(r: number, c: number): number {
  return r * GRID + c; // r: 0..3, c: 0..2
}

export function vEdge(r: number, c: number): number {
  return 12 + r * (GRID + 1) + c; // r: 0..2, c: 0..3
}

/** Count all 1x1, 2x2, 3x3 squares and detect whether any stick is unused (dangling) */
export function analyzeMatchstickSquares(edges: boolean[]): {
  squareCount: number;
  hasLooseStick: boolean;
  stickCount: number;
} {
  const used = new Set<number>();
  let squareCount = 0;

  for (let size = 1; size <= GRID; size++) {
    for (let r = 0; r <= GRID - size; r++) {
      for (let c = 0; c <= GRID - size; c++) {
        const border: number[] = [];
        let ok = true;
        for (let k = 0; k < size; k++) {
          const top = hEdge(r, c + k);
          const bot = hEdge(r + size, c + k);
          const left = vEdge(r + k, c);
          const right = vEdge(r + k, c + size);
          if (!edges[top] || !edges[bot] || !edges[left] || !edges[right]) {
            ok = false;
            break;
          }
          border.push(top, bot, left, right);
        }
        if (ok) {
          squareCount++;
          for (const e of border) used.add(e);
        }
      }
    }
  }

  let stickCount = 0;
  let hasLooseStick = false;
  for (let i = 0; i < TOTAL_EDGES; i++) {
    if (edges[i]) {
      stickCount++;
      if (!used.has(i)) hasLooseStick = true;
    }
  }

  return { squareCount, hasLooseStick, stickCount };
}

function buildEdgesFromUnitCells(cells: Array<[number, number]>): boolean[] {
  const edges = Array<boolean>(TOTAL_EDGES).fill(false);
  for (const [r, c] of cells) {
    edges[hEdge(r, c)] = true;
    edges[hEdge(r + 1, c)] = true;
    edges[vEdge(r, c)] = true;
    edges[vEdge(r, c + 1)] = true;
  }
  return edges;
}

// Clean starting templates (guaranteed 0 loose sticks!)
const START_TEMPLATES: Array<Array<[number, number]>> = [
  // 2x2 (12 sticks, 5 squares)
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  // 2x2 + 1 corner (15 sticks, 6 squares)
  [[0, 0], [0, 1], [1, 0], [1, 1], [2, 1]],
  // 5-cell cross (16 sticks, 5 squares)
  [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
  // 3x2 rectangle (17 sticks, 8 squares)
  [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
  // L-shape 4 cells (13 sticks, 4 squares)
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  // T-shape 4 cells (13 sticks, 4 squares)
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  // Stair 4 cells (13 sticks, 4 squares)
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  // 5-cell U-shape (16 sticks, 5 squares)
  [[0, 0], [1, 0], [1, 1], [1, 2], [0, 2]],
  // 2x2 + 2 opposite corners (18 sticks, 7 squares)
  [[0, 0], [0, 1], [1, 0], [1, 1], [0, 2], [2, 0]],
];

export function generateMatchstickShapePuzzle(
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const movesAllowed = difficulty === "easy" ? 1 : 2;

  for (const tpl of rng.shuffle(START_TEMPLATES)) {
    // Random rotation/flip of template on 3x3
    let cells = tpl.map(([r, c]) => [r, c] as [number, number]);
    const rots = rng.int(0, 3);
    for (let k = 0; k < rots; k++) {
      cells = cells.map(([r, c]) => [c, GRID - 1 - r]);
    }
    if (rng.chance(0.5)) {
      cells = cells.map(([r, c]) => [r, GRID - 1 - c]);
    }

    const startEdges = buildEdgesFromUnitCells(cells);
    const startInfo = analyzeMatchstickSquares(startEdges);

    const onIdx: number[] = [];
    const offIdx: number[] = [];
    for (let i = 0; i < TOTAL_EDGES; i++) {
      if (startEdges[i]) onIdx.push(i);
      else offIdx.push(i);
    }

    const candidates: Array<{ targetSquares: number; targetEdges: boolean[] }> = [];

    if (movesAllowed === 1) {
      for (const rem of onIdx) {
        for (const add of offIdx) {
          const next = [...startEdges];
          next[rem] = false;
          next[add] = true;
          const info = analyzeMatchstickSquares(next);
          if (!info.hasLooseStick && info.squareCount > 0 && info.squareCount !== startInfo.squareCount) {
            candidates.push({ targetSquares: info.squareCount, targetEdges: next });
          }
        }
      }
    } else {
      for (let a = 0; a < onIdx.length; a++) {
        for (let b = a + 1; b < onIdx.length; b++) {
          for (let c = 0; c < offIdx.length; c++) {
            for (let d = c + 1; d < offIdx.length; d++) {
              const next = [...startEdges];
              next[onIdx[a]] = false;
              next[onIdx[b]] = false;
              next[offIdx[c]] = true;
              next[offIdx[d]] = true;
              const info = analyzeMatchstickSquares(next);
              if (!info.hasLooseStick && info.squareCount > 0 && info.squareCount !== startInfo.squareCount) {
                candidates.push({ targetSquares: info.squareCount, targetEdges: next });
              }
            }
          }
        }
      }
    }

    if (candidates.length === 0) continue;

    // Differentiate Normal vs Hard: Hard prefers the rarest target square counts (fewest solutions)
    const countGroups = new Map<number, Array<{ targetSquares: number; targetEdges: boolean[] }>>();
    for (const cand of candidates) {
      const list = countGroups.get(cand.targetSquares) ?? [];
      list.push(cand);
      countGroups.set(cand.targetSquares, list);
    }
    const countsSortedByRarity = Array.from(countGroups.entries()).sort(
      (a, b) => a[1].length - b[1].length
    );
    let targetCount: number;
    if (difficulty === "hard" && countsSortedByRarity.length > 1) {
      // Pick from the top 2 rarest target counts
      const rarePool = countsSortedByRarity.slice(0, 2).map(([k]) => k);
      targetCount = rng.pick(rarePool);
    } else if (difficulty === "easy" && countsSortedByRarity.length > 1) {
      // Easy prefers more accessible targets (most solutions)
      const easyPool = countsSortedByRarity.slice(-2).map(([k]) => k);
      targetCount = rng.pick(easyPool);
    } else {
      targetCount = rng.pick(countsSortedByRarity.map(([k]) => k));
    }
    const sample = rng.pick(countGroups.get(targetCount)!);

    const payload: MatchstickShapeData = {
      type: "matchstick_shape",
      gridSize: GRID,
      initialEdges: startEdges,
      movesAllowed,
      targetSquares: targetCount,
      startSquares: startInfo.squareCount,
    };

    return {
      id: `matchstick_shape_${seed}`,
      type: "matchstick_shape",
      category: "matchstick",
      difficulty,
      title: txt`성냥개비 정사각형 (${startInfo.squareCount}개 → ${targetCount}개)`,
      instruction: txt`성냥개비 딱 ${movesAllowed}개를 옮겨서 정사각형을 정확히 [${targetCount}개]로 만드세요! (남거나 삐져나온 성냥개비 금지 · 큰 정사각형도 개수에 포함)`,
      hint:
        targetCount < startInfo.squareCount
          ? "정사각형끼리 맞닿은 '공유 변'을 떼어내거나, 큰 2×2 정사각형을 깨뜨리면 개수가 확 줄어듭니다!"
          : "성냥개비들이 서로 변을 공유하도록 뭉치면 더 많은 정사각형(2×2 포함)을 만들 수 있습니다!",
      payload,
      secret: {
        sampleAnswer: txt`정사각형 ${targetCount}개 완성`,
        solutionText: txt`성냥개비 ${movesAllowed}개를 옮겨 남는 막대 없이 정사각형 ${targetCount}개를 완성하면 모든 유효한 배치가 정답으로 인정됩니다!`,
        canonical: sample.targetEdges,
      },
    };
  }

  // Guaranteed fallback: 2x2 (5 squares) -> move 2 sticks -> 3 squares
  const fbStart = buildEdgesFromUnitCells([[0, 0], [0, 1], [1, 0], [1, 1]]);
  const fbSol = buildEdgesFromUnitCells([[0, 0], [1, 1], [2, 2]]);
  return {
    id: `matchstick_shape_${seed}`,
    type: "matchstick_shape",
    category: "matchstick",
    difficulty,
    title: "성냥개비 정사각형 (5개 → 3개)",
    instruction: "성냥개비 딱 2개를 옮겨서 정사각형을 정확히 [3개]로 만드세요! (남는 성냥개비 금지)",
    hint: "모서리 정사각형 하나를 떼어내어 대각선 방향으로 옮겨보세요!",
    payload: {
      type: "matchstick_shape",
      gridSize: GRID,
      initialEdges: fbStart,
      movesAllowed: 2,
      targetSquares: 3,
      startSquares: 5,
    },
    secret: {
      sampleAnswer: "정사각형 3개 완성",
      solutionText: "모서리 정사각형의 바깥쪽 2개 막대를 대각선 칸에 붙이면 남는 막대 없이 정사각형 3개가 완성됩니다.",
      canonical: fbSol,
    },
  };
}

export function verifyMatchstickShapePuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "matchstick_shape") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const submitted = submission.matchstickEdges;
  const initial = puzzle.payload.initialEdges;
  if (!Array.isArray(submitted) || submitted.length !== TOTAL_EDGES) {
    return { correct: false, reason: "성냥개비 배치 데이터가 올바르지 않습니다." };
  }

  let removed = 0;
  let added = 0;
  for (let i = 0; i < TOTAL_EDGES; i++) {
    if (initial[i] && !submitted[i]) removed++;
    if (!initial[i] && submitted[i]) added++;
  }

  const allowed = puzzle.payload.movesAllowed;
  if (removed !== allowed || added !== allowed) {
    return {
      correct: false,
      reason: txt`성냥개비를 정확히 ${allowed}개만 옮겨야 합니다. (현재 제거 ${removed}개, 추가 ${added}개)`,
    };
  }

  const info = analyzeMatchstickSquares(submitted);
  if (info.hasLooseStick) {
    return {
      correct: false,
      reason: "정사각형에 속하지 않고 삐져나온(남는) 성냥개비가 있습니다!",
    };
  }
  if (info.squareCount !== puzzle.payload.targetSquares) {
    return {
      correct: false,
      reason: txt`현재 정사각형은 ${info.squareCount}개입니다. 목표는 정확히 ${puzzle.payload.targetSquares}개입니다!`,
    };
  }

  return {
    correct: true,
    normalizedDisplay: txt`정사각형 ${info.squareCount}개 완성!`,
  };
}
