import { txt } from "../text";
import { SeededRNG } from "../prng";
import { parseAndEvalExpression } from "./makeTarget";
import type {
  CountdownNumbersData,
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

const LARGE_POOL = [25, 50, 75, 100];
const SMALL_POOL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

interface Node {
  val: number;
  expr: string;
}

/** Construct a guaranteed-reachable 3-digit Countdown target (101..999) by randomly combining 3..5 of the 6 cards */
export function generateCountdownNumbersPuzzle(
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const largeCount = difficulty === "easy" ? 2 : difficulty === "normal" ? 2 : rng.pick([1, 2]);
  const larges = rng.shuffle(LARGE_POOL).slice(0, largeCount);
  const smalls = Array.from({ length: 6 - largeCount }, () => rng.pick(SMALL_POOL));
  const cards = [...larges, ...smalls];

  const minTarget = difficulty === "easy" ? 110 : difficulty === "normal" ? 200 : 300;
  const maxTarget = difficulty === "easy" ? 450 : 950;
  const useCardsCount = difficulty === "easy" ? 3 : difficulty === "normal" ? 4 : 5;

  let target = 250;
  let sampleExpr = "";

  for (let attempt = 0; attempt < 250; attempt++) {
    const subset = rng.shuffle(cards).slice(0, useCardsCount);
    // Ensure at least one large number is used so we easily reach 3 digits
    if (!subset.some((n) => n >= 25)) continue;

    let nodes: Node[] = subset.map((n) => ({ val: n, expr: String(n) }));
    let ok = true;

    while (nodes.length > 1) {
      const i = rng.int(0, nodes.length - 1);
      let j = rng.int(0, nodes.length - 1);
      while (j === i) j = rng.int(0, nodes.length - 1);

      const a = nodes[i];
      const b = nodes[j];
      const rest = nodes.filter((_, idx) => idx !== i && idx !== j);

      const cands: Node[] = [
        { val: a.val + b.val, expr: `(${a.expr} + ${b.expr})` },
        { val: a.val * b.val, expr: `(${a.expr} × ${b.expr})` },
      ];
      if (a.val > b.val) cands.push({ val: a.val - b.val, expr: `(${a.expr} - ${b.expr})` });
      if (b.val > a.val) cands.push({ val: b.val - a.val, expr: `(${b.expr} - ${a.expr})` });
      if (b.val > 1 && a.val % b.val === 0) {
        cands.push({ val: a.val / b.val, expr: `(${a.expr} ÷ ${b.expr})` });
      }
      if (a.val > 1 && b.val % a.val === 0) {
        cands.push({ val: b.val / a.val, expr: `(${b.expr} ÷ ${a.expr})` });
      }

      const valid = cands.filter((c) => c.val > 0 && c.val <= 1500);
      if (valid.length === 0) {
        ok = false;
        break;
      }
      nodes = [...rest, rng.pick(valid)];
    }

    if (!ok) continue;
    const finalNode = nodes[0];
    if (finalNode.val >= minTarget && finalNode.val <= maxTarget) {
      target = finalNode.val;
      sampleExpr =
        finalNode.expr.startsWith("(") && finalNode.expr.endsWith(")")
          ? finalNode.expr.slice(1, -1)
          : finalNode.expr;
      break;
    }
  }

  if (!sampleExpr) {
    // Guaranteed fallback
    const fallbackCards = [100, 25, 7, 4, 3, 2];
    target = 357;
    sampleExpr = "(100 + 25) × 3 - (7 × 2 + 4)"; // 375 - 18 = 357!
    return {
      id: `countdown_${seed}`,
      type: "countdown_numbers",
      category: "math",
      difficulty,
      title: txt`카운트다운 넘버스 (${target})`,
      instruction: txt`6장의 카드 중 원하는 카드만(각 최대 1번) 사칙연산과 괄호로 조합해 정확히 [${target}]을 만드세요! (다중 수식 자동 인정)`,
      hint: "큰 수(100, 25)에 작은 수를 곱해 목표 근처까지 단번에 점프한 뒤 나머지를 더하거나 빼세요!",
      payload: { type: "countdown_numbers", numbers: fallbackCards, target },
      secret: {
        sampleAnswer: sampleExpr,
        solutionText: txt`예시 정답: ${sampleExpr} = ${target} (카드를 중복 없이 사용해 ${target}이 되는 모든 수식 정답 인정!)`,
      },
    };
  }

  const payload: CountdownNumbersData = {
    type: "countdown_numbers",
    numbers: cards,
    target,
  };

  return {
    id: `countdown_${seed}`,
    type: "countdown_numbers",
    category: "math",
    difficulty,
    title: txt`카운트다운 넘버스 (${target})`,
    instruction: txt`6장의 카드 중 원하는 개수만(각 카드 최대 1번) 사칙연산(+, -, ×, ÷)과 괄호로 조합해 정확히 [${target}]을 만드세요!`,
    hint: txt`큰 수(${larges.join(", ")})를 먼저 곱해 ${target} 근처까지 근접시킨 뒤 남은 작은 카드로 오차를 줄여보세요! (전부 다 쓸 필요 없음!)`,
    payload,
    secret: {
      sampleAnswer: sampleExpr,
      solutionText: txt`예시 정답: ${sampleExpr} = ${target} (주어진 카드 중 일부만 써도 정확히 ${target}이 나오면 모두 정답 인정!)`,
    },
  };
}

export function verifyCountdownNumbersPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "countdown_numbers") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const text = (submission.text ?? "").trim();
  const parsed = parseAndEvalExpression(text);
  if ("error" in parsed) {
    return { correct: false, reason: parsed.error };
  }

  // Verify multiset SUBSET: every used number must exist in available cards without exceeding frequency
  const remaining = [...puzzle.payload.numbers];
  for (const n of parsed.usedNumbers) {
    const idx = remaining.indexOf(n);
    if (idx === -1) {
      return {
        correct: false,
        reason: txt`카드에 없거나 중복 사용된 숫자(${n})가 있습니다. 주어진 6장 중 각 최대 1번만 사용하세요.`,
      };
    }
    remaining.splice(idx, 1);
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
