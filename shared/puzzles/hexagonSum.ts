import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  HexCell,
  HexagonSumData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

// Canonical 19-cell radius-2 hex grid in axial coordinates (q, r)
const HEX_COORDS: Array<[number, number]> = [];
for (let r = -2; r <= 2; r++) {
  for (let q = -2; q <= 2; q++) {
    const s = -q - r;
    if (Math.abs(s) <= 2) {
      HEX_COORDS.push([q, r]);
    }
  }
}

const COORD_TO_ID = new Map<string, number>();
HEX_COORDS.forEach(([q, r], idx) => COORD_TO_ID.set(`${q},${r}`, idx));

// Precompute ALL straight contiguous 3-cell lines along all 3 hex axes (27 lines total!)
const HEX_DIRS: Array<[number, number]> = [
  [1, 0],  // horizontal
  [0, 1],  // diag SE
  [-1, 1], // diag SW
];

export const ALL_HEX_LINES: Array<[number, number, number]> = [];
for (let i = 0; i < HEX_COORDS.length; i++) {
  const [q, r] = HEX_COORDS[i];
  for (const [dq, dr] of HEX_DIRS) {
    const id2 = COORD_TO_ID.get(`${q + dq},${r + dr}`);
    const id3 = COORD_TO_ID.get(`${q + 2 * dq},${r + 2 * dr}`);
    if (id2 !== undefined && id3 !== undefined) {
      ALL_HEX_LINES.push([i, id2, id3]);
    }
  }
}

export function generateHexagonSumPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const maxNum = difficulty === "easy" ? 12 : difficulty === "normal" ? 16 : 22;

  let cells: HexCell[] = [];
  let target = 20;
  let matchingLines: Array<[number, number, number]> = [];

  for (let attempt = 0; attempt < 100; attempt++) {
    cells = HEX_COORDS.map(([q, r], id) => ({
      id,
      q,
      r,
      value: rng.int(1, maxNum),
    }));

    // Map each sum to lines achieving it
    const sumMap = new Map<number, Array<[number, number, number]>>();
    for (const line of ALL_HEX_LINES) {
      const sum = cells[line[0]].value + cells[line[1]].value + cells[line[2]].value;
      const arr = sumMap.get(sum) ?? [];
      arr.push(line);
      sumMap.set(sum, arr);
    }

    const desiredMax = difficulty === "easy" ? 3 : difficulty === "normal" ? 2 : 1;
    const goodTargets = Array.from(sumMap.entries()).filter(
      ([, lines]) => lines.length >= 1 && lines.length <= desiredMax
    );

    if (goodTargets.length > 0) {
      const [chosenTarget, chosenLines] = rng.pick(goodTargets);
      target = chosenTarget;
      matchingLines = chosenLines;
      break;
    }
  }

  if (matchingLines.length === 0) {
    const line = ALL_HEX_LINES[0];
    target = cells[line[0]].value + cells[line[1]].value + cells[line[2]].value;
    matchingLines = [line];
  }

  const sample = matchingLines[0];
  const sampleNums = `${cells[sample[0]].value} + ${cells[sample[1]].value} + ${cells[sample[2]].value} = ${target}`;

  const payload: HexagonSumData = {
    type: "hexagon_sum",
    cells,
    target,
  };

  return {
    id: `hex_${seed}`,
    type: "hexagon_sum",
    category: "survival",
    difficulty,
    title: txt`헥사곤 (목표 합 ${target})`,
    instruction: txt`육각형 보드에서 일직선으로 연속된 3칸의 합이 정확히 [${target}]이 되는 조합을 찾아 클릭하세요! (가로·좌하·우하 3축)`,
    hint: txt`정답 줄의 숫자 중 하나는 [${cells[sample[1]].value}] (가운데 칸)입니다!`,
    payload,
    secret: {
      sampleAnswer: sampleNums,
      solutionText: txt`예시 정답 줄: ${sampleNums} (이 판에는 합이 ${target}인 직선 3칸 조합이 총 ${matchingLines.length}개 있으며 모두 정답 인정!)`,
      canonical: sample,
    },
  };
}

export function verifyHexagonSumPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "hexagon_sum") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const sel = submission.selectedIndices;
  if (!Array.isArray(sel) || sel.length !== 3) {
    return { correct: false, reason: "일직선으로 이어진 육각형 3칸을 선택해 주세요." };
  }
  const sorted = [...sel].sort((a, b) => a - b);
  const isLine = ALL_HEX_LINES.some((line) => {
    const ls = [...line].sort((a, b) => a - b);
    return ls[0] === sorted[0] && ls[1] === sorted[1] && ls[2] === sorted[2];
  });

  if (!isLine) {
    return { correct: false, reason: "선택한 3칸이 일직선으로 연속되어 있지 않습니다!" };
  }

  const { cells, target } = puzzle.payload;
  const sum = cells[sorted[0]].value + cells[sorted[1]].value + cells[sorted[2]].value;
  if (sum !== target) {
    return { correct: false, reason: txt`선택한 3칸의 합은 ${sum}입니다. 목표값은 ${target}입니다!` };
  }

  return {
    correct: true,
    normalizedDisplay: `${cells[sorted[0]].value}+${cells[sorted[1]].value}+${cells[sorted[2]].value} = ${target}`,
  };
}
