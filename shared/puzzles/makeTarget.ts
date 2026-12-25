import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  MakeTargetData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

interface ExprNode {
  val: number;
  expr: string;
}

/** Exact solver for Make-Target using +, -, *, / */
function solveMakeTarget(nums: number[], target: number): string | null {
  const nodes: ExprNode[] = nums.map((n) => ({ val: n, expr: String(n) }));

  function dfs(arr: ExprNode[]): string | null {
    if (arr.length === 1) {
      if (Math.abs(arr[0].val - target) < 1e-9) return arr[0].expr;
      return null;
    }
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const rest = arr.filter((_, idx) => idx !== i && idx !== j);
        const a = arr[i];
        const b = arr[j];
        const cands: ExprNode[] = [
          { val: a.val + b.val, expr: `(${a.expr} + ${b.expr})` },
          { val: a.val - b.val, expr: `(${a.expr} - ${b.expr})` },
          { val: b.val - a.val, expr: `(${b.expr} - ${a.expr})` },
          { val: a.val * b.val, expr: `(${a.expr} × ${b.expr})` },
        ];
        if (Math.abs(b.val) > 1e-9) {
          cands.push({ val: a.val / b.val, expr: `(${a.expr} ÷ ${b.expr})` });
        }
        if (Math.abs(a.val) > 1e-9) {
          cands.push({ val: b.val / a.val, expr: `(${b.expr} ÷ ${a.expr})` });
        }
        for (const c of cands) {
          const hit = dfs([...rest, c]);
          if (hit) return hit;
        }
      }
    }
    return null;
  }

  const raw = dfs(nodes);
  if (!raw) return null;
  // Strip outer redundant parens
  if (raw.startsWith("(") && raw.endsWith(")")) return raw.slice(1, -1);
  return raw;
}

/** Safe recursive-descent arithmetic parser */
export function parseAndEvalExpression(
  input: string
): { value: number; usedNumbers: number[] } | { error: string } {
  const normalized = input
    .replace(/×/g, "*")
    .replace(/[xX]/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "");

  if (!normalized) return { error: "수식을 입력해 주세요." };
  if (!/^[0-9+\-*/()]+$/.test(normalized)) {
    return { error: "숫자와 사칙연산(+, -, *, /), 괄호만 사용할 수 있습니다." };
  }

  let pos = 0;
  const usedNumbers: number[] = [];

  function peek(): string {
    return normalized[pos] ?? "";
  }

  function parseExpr(): number {
    let val = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = normalized[pos++];
      const rhs = parseTerm();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = normalized[pos++];
      const rhs = parseFactor();
      if (op === "/") {
        if (Math.abs(rhs) < 1e-12) throw new Error("0으로 나눌 수 없습니다.");
        val = val / rhs;
      } else {
        val = val * rhs;
      }
    }
    return val;
  }

  function parseFactor(): number {
    if (peek() === "(") {
      pos++;
      const val = parseExpr();
      if (peek() !== ")") throw new Error("닫는 괄호 ')'가 누락되었습니다.");
      pos++;
      return val;
    }
    const start = pos;
    while (pos < normalized.length && /[0-9]/.test(normalized[pos])) {
      pos++;
    }
    if (pos === start) throw new Error("수식 문법이 올바르지 않습니다.");
    const num = Number(normalized.slice(start, pos));
    usedNumbers.push(num);
    return num;
  }

  try {
    const value = parseExpr();
    if (pos !== normalized.length) {
      return { error: "수식 끝에 잘못된 문자가 있습니다." };
    }
    if (!Number.isFinite(value)) return { error: "계산할 수 없는 수식입니다." };
    return { value, usedNumbers };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "수식 오류" };
  }
}

export function generateMakeTargetPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const targets =
    difficulty === "easy" ? [10, 12, 15, 16, 20] : difficulty === "normal" ? [24] : [24, 30, 36];
  const target = rng.pick(targets);
  const maxCard = difficulty === "easy" ? 9 : difficulty === "normal" ? 9 : 12;

  for (let attempt = 0; attempt < 250; attempt++) {
    const nums = [
      rng.int(1, maxCard),
      rng.int(1, maxCard),
      rng.int(1, maxCard),
      rng.int(1, maxCard),
    ];
    // Avoid trivial sum on normal/hard
    const sum = nums.reduce((a, b) => a + b, 0);
    if (difficulty !== "easy" && sum === target) continue;

    const solution = solveMakeTarget(nums, target);
    if (!solution) continue;

    // On hard, prefer puzzles that need multiplication or division
    if (difficulty === "hard" && !solution.includes("×") && !solution.includes("÷")) continue;

    const payload: MakeTargetData = {
      type: "make_target",
      numbers: nums,
      target,
    };

    return {
      id: `make_target_${seed}`,
      type: "make_target",
      category: "math",
      difficulty,
      title: txt`타겟 숫자 ${target} 만들기`,
      instruction: txt`주어진 4개의 숫자를 모두 딱 1번씩 사용하고 사칙연산(+, -, ×, ÷)과 괄호로 ${target}을 만드세요.`,
      hint: txt`곱셈이나 나눗셈을 먼저 활용해 ${target}의 약수(예: 24라면 3×8, 4×6, 2×12)를 만들어 보세요!`,
      payload,
      secret: {
        sampleAnswer: solution,
        solutionText: txt`예시 정답: ${solution} = ${target} (같은 숫자를 1번씩 쓴 모든 올바른 수식이 정답 인정됩니다)`,
      },
    };
  }

  // Fallback classic: [3, 4, 6, 8] -> 24
  return {
    id: `make_target_${seed}`,
    type: "make_target",
    category: "math",
    difficulty,
    title: "타겟 숫자 24 만들기",
    instruction: "주어진 4개의 숫자를 모두 딱 1번씩 사용하고 사칙연산(+, -, ×, ÷)과 괄호로 24를 만드세요.",
    hint: "8 × 3 = 24 를 만들 수 있는지 생각해 보세요!",
    payload: { type: "make_target", numbers: [3, 4, 6, 8], target: 24 },
    secret: {
      sampleAnswer: "(8 - 6) × 3 × 4",
      solutionText: "예시 정답: (8 - 6) × 3 × 4 = 24 (주어진 4개 숫자를 1번씩 쓴 모든 올바른 수식이 정답 인정됩니다)",
    },
  };
}

export function verifyMakeTargetPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "make_target") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const text = (submission.text ?? "").trim();
  const parsed = parseAndEvalExpression(text);
  if ("error" in parsed) {
    return { correct: false, reason: parsed.error };
  }

  const expectedSorted = [...puzzle.payload.numbers].sort((a, b) => a - b);
  const usedSorted = [...parsed.usedNumbers].sort((a, b) => a - b);
  if (
    expectedSorted.length !== usedSorted.length ||
    expectedSorted.some((v, i) => v !== usedSorted[i])
  ) {
    return {
      correct: false,
      reason: txt`주어진 카드 [${puzzle.payload.numbers.join(", ")}]를 각각 정확히 1번씩만 사용해야 합니다.`,
    };
  }

  if (Math.abs(parsed.value - puzzle.payload.target) > 1e-6) {
    const rounded = Math.round(parsed.value * 1000) / 1000;
    return {
      correct: false,
      reason: txt`계산 결과가 ${rounded}입니다. 목표값은 ${puzzle.payload.target}입니다.`,
    };
  }

  return {
    correct: true,
    normalizedDisplay: `${text} = ${puzzle.payload.target}`,
  };
}
