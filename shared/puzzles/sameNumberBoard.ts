import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  SameNumberBoardData,
  SameNumberCell,
  VerificationResult,
} from "./types";

/** Evaluate 3-number, 2-operator expression with standard operator precedence (× before +, -) */
export function evalThreeTermExpr(n1: number, op1: string, n2: number, op2: string, n3: number): number {
  if (op1 === "×" && op2 === "×") return n1 * n2 * n3;
  if (op1 === "×") {
    const first = n1 * n2;
    return op2 === "+" ? first + n3 : first - n3;
  }
  if (op2 === "×") {
    const second = n2 * n3;
    return op1 === "+" ? n1 + second : n1 - second;
  }
  const first = op1 === "+" ? n1 + n2 : n1 - n2;
  return op2 === "+" ? first + n3 : first - n3;
}

export function generateSameNumberBoardPuzzle(
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const size = 4;
  const ops = ["+", "-", "×"];
  const maxDigit = difficulty === "easy" ? 7 : 9;

  // Checkerboard: (r+c)%2 === 0 -> number, (r+c)%2 === 1 -> operator
  const cells: SameNumberCell[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if ((r + c) % 2 === 0) {
        cells.push({ r, c, kind: "num", value: String(rng.int(1, maxDigit)) });
      } else {
        cells.push({ r, c, kind: "op", value: rng.pick(ops) });
      }
    }
  }

  // Find valid 5-tile simple paths (Num -> Op -> Num -> Op -> Num)
  const pathsByValue = new Map<number, Array<{ path: number[]; expr: string }>>();
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  const dfs = (curIdx: number, path: number[], visited: Set<number>) => {
    if (path.length === 5) {
      const t = path.map((i) => cells[i].value);
      const val = evalThreeTermExpr(Number(t[0]), t[1], Number(t[2]), t[3], Number(t[4]));
      if (val >= 5 && val <= (difficulty === "easy" ? 35 : 80)) {
        const arr = pathsByValue.get(val) ?? [];
        if (arr.length < 10) {
          arr.push({ path: [...path], expr: t.join(" ") });
          pathsByValue.set(val, arr);
        }
      }
      return;
    }
    const { r, c } = cells[curIdx];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const ni = nr * size + nc;
      if (visited.has(ni)) continue;
      visited.add(ni);
      path.push(ni);
      dfs(ni, path, visited);
      path.pop();
      visited.delete(ni);
    }
  };

  for (let i = 0; i < cells.length; i++) {
    if (cells[i].kind === "num") {
      dfs(i, [i], new Set([i]));
    }
  }

  const allEntries = Array.from(pathsByValue.entries());
  // On hard, pick a rarer target value; on easy, pick one with multiple paths
  const filtered = allEntries.filter(([val, list]) =>
    difficulty === "hard"
      ? val >= 18 && list.length <= 4
      : difficulty === "normal"
        ? val >= 12 && list.length <= 6
        : list.length >= 2
  );
  const chosenEntry = rng.pick(filtered.length > 0 ? filtered : allEntries);
  const target = chosenEntry[0];
  const sample = rng.pick(chosenEntry[1]);

  const payload: SameNumberBoardData = {
    type: "same_number_board",
    size,
    cells,
    target,
    pathLength: 5,
  };

  const startCell = cells[sample.path[0]];

  return {
    id: `same_num_${seed}`,
    type: "same_number_board",
    category: "survival",
    difficulty,
    title: txt`같은 숫자 찾기 (목표 ${target})`,
    instruction: txt`4×4 보드에서 상하좌우로 인접한 5칸(숫자→기호→숫자→기호→숫자)을 이어 결과가 [${target}]이 되는 수식을 만드세요! (곱셈 × 우선 계산)`,
    hint: txt`(${startCell.r + 1}행 ${startCell.c + 1}열)의 숫자 '${startCell.value}'에서 출발하는 경로를 찾아보세요!`,
    payload,
    secret: {
      sampleAnswer: `${sample.expr} = ${target}`,
      solutionText: txt`예시 경로: ${sample.expr} = ${target} (같은 칸 중복 없이 인접 5칸으로 ${target}이 나오는 모든 경로 정답 인정!)`,
      canonical: sample.path,
    },
  };
}

export function verifySameNumberBoardPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "same_number_board") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const sel = submission.selectedIndices;
  const { size, cells, target, pathLength } = puzzle.payload;

  if (!Array.isArray(sel) || sel.length !== pathLength) {
    return { correct: false, reason: txt`인접한 타일 ${pathLength}개(숫자-기호-숫자-기호-숫자)를 순서대로 선택하세요.` };
  }

  const visited = new Set<number>();
  for (let i = 0; i < sel.length; i++) {
    const idx = sel[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= size * size) {
      return { correct: false, reason: "잘못된 칸 위치입니다." };
    }
    if (visited.has(idx)) {
      return { correct: false, reason: "같은 칸을 두 번 선택할 수 없습니다." };
    }
    visited.add(idx);

    const expectedKind = i % 2 === 0 ? "num" : "op";
    if (cells[idx].kind !== expectedKind) {
      return { correct: false, reason: "숫자 → 기호 → 숫자 → 기호 → 숫자 순서로 이어야 합니다." };
    }
    if (i > 0) {
      const prev = cells[sel[i - 1]];
      const cur = cells[idx];
      if (Math.abs(prev.r - cur.r) + Math.abs(prev.c - cur.c) !== 1) {
        return { correct: false, reason: "상하좌우로 인접한 타일만 연결할 수 있습니다." };
      }
    }
  }

  const t = sel.map((i) => cells[i].value);
  const val = evalThreeTermExpr(Number(t[0]), t[1], Number(t[2]), t[3], Number(t[4]));
  if (val !== target) {
    return { correct: false, reason: txt`선택한 식(${t.join(" ")})의 결과는 ${val}입니다. 목표값은 ${target}입니다!` };
  }

  return { correct: true, normalizedDisplay: `${t.join(" ")} = ${target}` };
}
