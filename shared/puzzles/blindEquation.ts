import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  BlindEquationData,
  BlindEquationRow,
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

type Op = "+" | "-" | "×";
const OPS: Op[] = ["+", "-", "×"];

function applyOp(a: number, op: Op, b: number): number {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  return a * b;
}

/**
 * Blind Equation (더 타임 호텔 파이널 스타일):
 * 3 coupled equations with hidden numbers (★, ●, ▲) AND hidden operators ([?]).
 * Exhaustive solver verifies that the target unknown ★ has a STRICTLY UNIQUE integer solution!
 */
export function generateBlindEquationPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const maxVal = difficulty === "easy" ? 9 : difficulty === "normal" ? 12 : 15;

  for (let attempt = 0; attempt < 250; attempt++) {
    const star = rng.int(2, maxVal); // ★ (target!)
    const circle = rng.int(2, maxVal); // ●
    const tri = rng.int(2, maxVal); // ▲
    if (star === circle || circle === tri || star === tri) continue;

    const k1 = rng.int(2, 9);
    const k2 = rng.int(2, 9);

    const op1: Op = rng.pick(OPS);
    const op2: Op = rng.pick(OPS);
    const op3: Op = rng.pick(OPS);

    // Row 1: ● [op1] k1 = r1   (op1 hidden on normal/hard!)
    // Row 2: ● [op2] ▲ = r2    (op2 hidden!)
    // Row 3: ★ [op3] ▲ = r3    (or ★ + ● - ▲ = r3 on hard)
    const r1 = applyOp(circle, op1, k1);
    const r2 = applyOp(circle, op2, tri);
    const r3 = applyOp(star, op3, tri);
    const r4 = star + circle + tri;

    if (r1 <= 0 || r2 <= 0 || r3 <= 0) continue;

    // Hide op1 on normal/hard, always hide op2 and op3 -> verify UNIQUE star across ALL (star, circle, tri, op1, op2, op3)!
    const hideOp1 = difficulty !== "easy";
    const op1Domain: Op[] = hideOp1 ? OPS : [op1];

    const possibleStars = new Set<number>();
    const validTuples: Array<{ star: number; circle: number; tri: number; op1: Op; op2: Op; op3: Op }> = [];

    for (let c = 2; c <= maxVal; c++) {
      for (const o1 of op1Domain) {
        if (applyOp(c, o1, k1) !== r1) continue;
        for (let t = 2; t <= maxVal; t++) {
          if (t === c) continue;
          for (const o2 of OPS) {
            if (applyOp(c, o2, t) !== r2) continue;
            const s = r4 - c - t;
            if (s < 2 || s > maxVal || s === c || s === t) continue;
            for (const o3 of OPS) {
              if (applyOp(s, o3, t) === r3) {
                possibleStars.add(s);
                validTuples.push({ star: s, circle: c, tri: t, op1: o1, op2: o2, op3: o3 });
              }
            }
          }
        }
      }
    }

    if (possibleStars.size === 1 && possibleStars.has(star)) {
      const rows: BlindEquationRow[] = [
        { tokens: ["●", hideOp1 ? "?" : op1, String(k1), "=", String(r1)] },
        { tokens: ["●", "?", "▲", "=", String(r2)] },
        { tokens: ["★", "?", "▲", "=", String(r3)] },
        { tokens: ["★", "+", "●", "+", "▲", "=", String(r4)] },
      ];

      const payload: BlindEquationData = {
        type: "blind_equation",
        rows,
        questionLabel: "★ = ?",
        legendNote: txt`★, ●, ▲는 서로 다른 2~${maxVal} 사이의 자연수 · [?]는 +, -, × 중 하나`,
      };

      const v = validTuples[0];
      return {
        id: `blind_eq_${seed}`,
        type: "blind_equation",
        category: "math",
        difficulty,
        title: "블라인드 수식 추론",
        instruction: txt`가려진 연산 기호([?]: +, -, ×)와 서로 다른 자연수(★, ●, ▲: 2~${maxVal})를 모두 추론해 [★]의 값을 구하세요!`,
        hint: hideOp1
          ? txt`첫 번째 식의 가려진 연산 기호([?])는 '${v.op1}' 입니다! 이를 바탕으로 ● 후보를 먼저 좁혀 보세요.`
          : txt`세 번째 식의 가려진 연산 기호([?])는 '${v.op3}' 입니다! 첫 번째 식과 합 식을 함께 활용해 보세요.`,
        payload,
        secret: {
          sampleAnswer: String(star),
          solutionText: txt`●=${v.circle} (${v.circle} ${v.op1} ${k1} = ${r1}), ▲=${v.tri} (${v.circle} ${v.op2} ${v.tri} = ${r2}), ★=${star} (${star} ${v.op3} ${v.tri} = ${r3}, 합=${r4})`,
          canonical: star,
        },
      };
    }
  }

  // Deterministic unique fallback
  const fbRows: BlindEquationRow[] = [
    { tokens: ["●", "×", "4", "=", "24"] },
    { tokens: ["●", "?", "▲", "=", "18"] },
    { tokens: ["★", "?", "▲", "=", "27"] },
    { tokens: ["★", "+", "●", "+", "▲", "=", "18"] },
  ];
  return {
    id: `blind_eq_${seed}`,
    type: "blind_equation",
    category: "math",
    difficulty,
    title: "블라인드 수식 추론",
    instruction: "가려진 연산 기호([?]: +, -, ×)와 서로 다른 자연수(★, ●, ▲: 2~12)를 추론해 [★]의 값을 구하세요!",
    hint: "● × 4 = 24 이므로 ● = 6 입니다!",
    payload: {
      type: "blind_equation",
      rows: fbRows,
      questionLabel: "★ = ?",
      legendNote: "★, ●, ▲는 서로 다른 2~12 자연수 · [?]는 +, -, × 중 하나",
    },
    secret: {
      sampleAnswer: "9",
      solutionText: "●=6, ▲=3 (6×3=18), ★=9 (9×3=27, 9+6+3=18) → ★ = 9",
      canonical: 9,
    },
  };
}

export function verifyBlindEquationPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  const cleaned = (submission.text ?? "").replace(/[^0-9-]/g, "");
  if (!cleaned) return { correct: false, reason: "★에 해당하는 숫자를 입력해 주세요." };
  if (Number(cleaned) === Number(puzzle.secret.canonical)) {
    return { correct: true, normalizedDisplay: `★ = ${cleaned}` };
  }
  return { correct: false, reason: "연립 수식 조건과 일치하지 않습니다." };
}
