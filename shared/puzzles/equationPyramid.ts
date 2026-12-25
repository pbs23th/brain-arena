import { txt } from "../text";
import { SeededRNG } from "../prng";
import { evalThreeTermExpr } from "./sameNumberBoard";
import type {
  Difficulty,
  EquationPyramidData,
  PuzzleInstance,
  PuzzleSubmission,
  PyramidTile,
  VerificationResult,
} from "./types";

/** Pyramid adjacency: tile (r,c) connects to upper parents (r-1,c-1),(r-1,c) and lower children (r+1,c),(r+1,c+1) */
export function arePyramidTilesAdjacent(a: PyramidTile, b: PyramidTile): boolean {
  const dr = b.row - a.row;
  if (dr === 1) return b.col === a.col || b.col === a.col + 1;
  if (dr === -1) return a.col === b.col || a.col === b.col + 1;
  return false;
}

export function generateEquationPyramidPuzzle(
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // Some boards (e.g. almost all "-") have no chain in the target range: re-roll from the same RNG stream
  for (let attempt = 0; attempt < 50; attempt++) {
    const puzzle = tryGenerateEquationPyramid(rng, seed, difficulty);
    if (puzzle) return puzzle;
  }
  throw new Error(`equation_pyramid: no solvable board for seed ${seed}`);
}

function tryGenerateEquationPyramid(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance | null {
  const rows = 5; // Row 0(1 num), Row 1(2 op), Row 2(3 num), Row 3(4 op), Row 4(5 num) = 15 tiles
  const ops = ["+", "-", "×"];
  const maxDigit = difficulty === "easy" ? 7 : 9;

  const tiles: PyramidTile[] = [];
  let id = 0;
  for (let r = 0; r < rows; r++) {
    const kind: "num" | "op" = r % 2 === 0 ? "num" : "op";
    for (let c = 0; c <= r; c++) {
      tiles.push({
        id: id++,
        row: r,
        col: c,
        kind,
        value: kind === "num" ? String(rng.int(1, maxDigit)) : rng.pick(ops),
      });
    }
  }

  // Precompute adjacency list
  const adj: number[][] = tiles.map((a) =>
    tiles.filter((b) => arePyramidTilesAdjacent(a, b)).map((b) => b.id)
  );

  // Enumerate simple 5-tile chains (Num -> Op -> Num -> Op -> Num)
  const pathsByValue = new Map<number, Array<{ path: number[]; expr: string }>>();

  const dfs = (cur: number, path: number[], visited: Set<number>) => {
    if (path.length === 5) {
      const t = path.map((i) => tiles[i].value);
      const val = evalThreeTermExpr(Number(t[0]), t[1], Number(t[2]), t[3], Number(t[4]));
      if (val >= 6 && val <= (difficulty === "easy" ? 40 : 85)) {
        const arr = pathsByValue.get(val) ?? [];
        if (arr.length < 10) {
          arr.push({ path: [...path], expr: t.join(" ") });
          pathsByValue.set(val, arr);
        }
      }
      return;
    }
    for (const next of adj[cur]) {
      if (visited.has(next)) continue;
      visited.add(next);
      path.push(next);
      dfs(next, path, visited);
      path.pop();
      visited.delete(next);
    }
  };

  for (const tile of tiles) {
    if (tile.kind === "num") {
      dfs(tile.id, [tile.id], new Set([tile.id]));
    }
  }

  const allEntries = Array.from(pathsByValue.entries());
  if (allEntries.length === 0) return null;
  const filtered = allEntries.filter(([val, list]) =>
    difficulty === "hard"
      ? val >= 20 && list.length <= 4
      : difficulty === "normal"
        ? val >= 12 && list.length <= 6
        : list.length >= 2
  );
  const chosen = rng.pick(filtered.length > 0 ? filtered : allEntries);
  const target = chosen[0];
  const sample = rng.pick(chosen[1]);

  const payload: EquationPyramidData = {
    type: "equation_pyramid",
    rows,
    tiles,
    target,
    chainLength: 5,
  };

  const firstTile = tiles[sample.path[0]];

  return {
    id: `pyramid_${seed}`,
    type: "equation_pyramid",
    category: "math",
    difficulty,
    title: txt`수식 피라미드 (목표 ${target})`,
    instruction: txt`피라미드에서 위·아래로 맞닿은 타일 5개(숫자→기호→숫자→기호→숫자)를 이어 결과가 [${target}]이 되게 만드세요! (곱셈 × 우선 계산)`,
    hint: txt`${firstTile.row + 1}층의 숫자 '${firstTile.value}'에서 시작하는 연결 경로를 찾아보세요!`,
    payload,
    secret: {
      sampleAnswer: `${sample.expr} = ${target}`,
      solutionText: txt`예시 정답 경로: ${sample.expr} = ${target} (중복 없이 맞닿은 5개 타일로 ${target}이 나오는 모든 경로 정답 인정!)`,
      canonical: sample.path,
    },
  };
}

export function verifyEquationPyramidPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "equation_pyramid") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const sel = submission.selectedIndices;
  const { tiles, target, chainLength } = puzzle.payload;

  if (!Array.isArray(sel) || sel.length !== chainLength) {
    return { correct: false, reason: txt`맞닿은 피라미드 타일 ${chainLength}개를 순서대로 선택하세요.` };
  }

  const visited = new Set<number>();
  for (let i = 0; i < sel.length; i++) {
    const idx = sel[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= tiles.length) {
      return { correct: false, reason: "잘못된 타일 위치입니다." };
    }
    if (visited.has(idx)) {
      return { correct: false, reason: "같은 타일을 중복 선택할 수 없습니다." };
    }
    visited.add(idx);

    const expectedKind = i % 2 === 0 ? "num" : "op";
    if (tiles[idx].kind !== expectedKind) {
      return { correct: false, reason: "숫자 → 기호 → 숫자 → 기호 → 숫자 순으로 이어야 합니다." };
    }
    if (i > 0 && !arePyramidTilesAdjacent(tiles[sel[i - 1]], tiles[idx])) {
      return { correct: false, reason: "위·아래로 맞닿아 있는 인접 타일만 연결할 수 있습니다." };
    }
  }

  const t = sel.map((i) => tiles[i].value);
  const val = evalThreeTermExpr(Number(t[0]), t[1], Number(t[2]), t[3], Number(t[4]));
  if (val !== target) {
    return { correct: false, reason: txt`현재 수식(${t.join(" ")})의 값은 ${val}입니다. 목표값은 ${target}입니다!` };
  }

  return { correct: true, normalizedDisplay: `${t.join(" ")} = ${target}` };
}
