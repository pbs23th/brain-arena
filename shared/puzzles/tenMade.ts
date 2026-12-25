import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  TenMadeData,
  TenMadeRect,
  VerificationResult,
} from "./types";

function rectSum(cells: number[], cols: number, rect: TenMadeRect): number {
  let sum = 0;
  for (let r = rect.r1; r <= rect.r2; r++) {
    for (let c = rect.c1; c <= rect.c2; c++) {
      sum += cells[r * cols + c];
    }
  }
  return sum;
}

function rectsOverlap(a: TenMadeRect, b: TenMadeRect): boolean {
  return !(a.r2 < b.r1 || b.r2 < a.r1 || a.c2 < b.c1 || b.c2 < a.c1);
}

/** Find a greedy set of non-overlapping sum=10 rectangles on the board */
function findDisjointTenRects(cells: number[], rows: number, cols: number): TenMadeRect[] {
  const all: TenMadeRect[] = [];
  for (let r1 = 0; r1 < rows; r1++) {
    for (let c1 = 0; c1 < cols; c1++) {
      for (let r2 = r1; r2 < rows; r2++) {
        for (let c2 = c1; c2 < cols; c2++) {
          const area = (r2 - r1 + 1) * (c2 - c1 + 1);
          if (area < 2 || area > 6) continue;
          const rect = { r1, c1, r2, c2 };
          if (rectSum(cells, cols, rect) === 10) {
            all.push(rect);
          }
        }
      }
    }
  }

  // Sort smaller area first to pack more disjoint rects
  all.sort((a, b) => (a.r2 - a.r1 + 1) * (a.c2 - a.c1 + 1) - (b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1));

  const picked: TenMadeRect[] = [];
  for (const r of all) {
    if (!picked.some((p) => rectsOverlap(p, r))) {
      picked.push(r);
    }
  }
  return picked;
}

export function generateTenMadePuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const rows = difficulty === "hard" ? 6 : 5;
  const cols = 6;
  const requiredRects = difficulty === "easy" ? 2 : difficulty === "normal" ? 3 : 4;

  let cells: number[] = [];
  let disjoint: TenMadeRect[] = [];

  for (let attempt = 0; attempt < 80; attempt++) {
    cells = Array.from({ length: rows * cols }, () => rng.int(1, 9));
    disjoint = findDisjointTenRects(cells, rows, cols);
    if (disjoint.length >= requiredRects + 1) break;
  }

  // Guarantee fallback if random failed (virtually impossible, <10^-10)
  if (disjoint.length < requiredRects) {
    cells = Array.from({ length: rows * cols }, () => rng.int(1, 5));
    for (let i = 0; i < requiredRects; i++) {
      cells[i * cols] = 4;
      cells[i * cols + 1] = 6;
    }
    disjoint = findDisjointTenRects(cells, rows, cols);
  }

  const sampleRects = disjoint.slice(0, requiredRects);
  const sampleText = sampleRects
    .map((r) => `(${r.r1 + 1},${r.c1 + 1})~(${r.r2 + 1},${r.c2 + 1})`)
    .join(" · ");

  const payload: TenMadeData = {
    type: "ten_made",
    rows,
    cols,
    cells,
    requiredRects,
  };

  return {
    id: `ten_made_${seed}`,
    type: "ten_made",
    category: "grid",
    difficulty,
    title: txt`텐메이드 (합 10 묶음 ${requiredRects}개)`,
    instruction: txt`숫자 격자에서 직사각형 영역(2칸 이상)의 합이 정확히 [10]이 되는 묶음을 겹치지 않게 총 ${requiredRects}개 찾아 완성하세요!`,
    hint: txt`${sampleRects[0].r1 + 1}행 부근에 합이 10이 되는 직사각형이 숨어 있습니다! 큰 숫자(7~9) 옆의 작은 숫자부터 묶어보면 빠릅니다.`,
    payload,
    secret: {
      sampleAnswer: txt`${requiredRects}개 영역 완성`,
      solutionText: txt`예시 정답 영역 ${requiredRects}개: ${sampleText} (겹치지 않는 모든 합=10 직사각형 조합이 정답 인정됩니다!)`,
      canonical: sampleRects,
    },
  };
}

export function verifyTenMadePuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "ten_made") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const rects = submission.tenMadeRects;
  const { rows, cols, cells, requiredRects } = puzzle.payload;

  if (!Array.isArray(rects) || rects.length < requiredRects) {
    return { correct: false, reason: txt`합이 10인 직사각형 영역을 총 ${requiredRects}개 찾아야 합니다.` };
  }

  const normalized: TenMadeRect[] = [];
  for (let i = 0; i < requiredRects; i++) {
    const raw = rects[i];
    const r1 = Math.min(raw.r1, raw.r2);
    const r2 = Math.max(raw.r1, raw.r2);
    const c1 = Math.min(raw.c1, raw.c2);
    const c2 = Math.max(raw.c1, raw.c2);

    if (r1 < 0 || r2 >= rows || c1 < 0 || c2 >= cols) {
      return { correct: false, reason: "격자 범위를 벗어난 영역입니다." };
    }
    if ((r2 - r1 + 1) * (c2 - c1 + 1) < 2) {
      return { correct: false, reason: "최소 2칸 이상의 직사각형 영역을 선택해야 합니다." };
    }
    const norm = { r1, c1, r2, c2 };
    const sum = rectSum(cells, cols, norm);
    if (sum !== 10) {
      return { correct: false, reason: txt`${i + 1}번째 영역의 합이 ${sum}입니다. 정확히 10이어야 합니다.` };
    }
    if (normalized.some((prev) => rectsOverlap(prev, norm))) {
      return { correct: false, reason: "이미 사용한 칸과 겹치는 영역은 선택할 수 없습니다." };
    }
    normalized.push(norm);
  }

  return { correct: true, normalizedDisplay: txt`합 10 영역 ${requiredRects}개 완성!` };
}
