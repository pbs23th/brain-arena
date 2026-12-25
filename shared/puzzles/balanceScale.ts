import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  BalanceScaleData,
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  ScaleEquation,
  VerificationResult,
} from "./types";

export function generateBalanceScalePuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);

  const items: BalanceScaleData["items"] = [
    { id: "A", label: "●", color: "#7fb3c8", shape: "circle" },
    { id: "B", label: "▲", color: "#e0a63c", shape: "triangle" },
    { id: "C", label: "■", color: "#d8573f", shape: "square" },
  ];

  // Pick distinct integer weights
  const wA = rng.int(3, 12);
  let wB = rng.int(2, 13);
  while (wB === wA) wB = rng.int(2, 13);
  let wC = rng.int(2, 14);
  while (wC === wA || wC === wB) wC = rng.int(2, 14);

  let scales: ScaleEquation[];
  let questionItems: Array<{ item: string; count: number }>;
  let ans: number;
  let hint: string;
  let explain: string;

  if (difficulty === "easy") {
    if (rng.chance(0.5)) {
      // 2A = 2*wA; A + B = wA+wB; B + C = wB+wC; Q: A + C
      scales = [
        { left: [{ item: "A", count: 2 }], rightWeight: wA * 2 },
        {
          left: [
            { item: "A", count: 1 },
            { item: "B", count: 1 },
          ],
          rightWeight: wA + wB,
        },
        {
          left: [
            { item: "B", count: 1 },
            { item: "C", count: 1 },
          ],
          rightWeight: wB + wC,
        },
      ];
      questionItems = [
        { item: "A", count: 1 },
        { item: "C", count: 1 },
      ];
      ans = wA + wC;
      hint = "첫 번째 저울에서 파란 원(●) 하나의 무게를 바로 구할 수 있습니다!";
      explain = `● = ${wA}, ▲ = ${wB}, ■ = ${wC} → ● + ■ = ${ans}g`;
    } else {
      // 2B = 2*wB; A + B = wA+wB; A + C = wA+wC; Q: B + C
      scales = [
        { left: [{ item: "B", count: 2 }], rightWeight: wB * 2 },
        {
          left: [
            { item: "A", count: 1 },
            { item: "B", count: 1 },
          ],
          rightWeight: wA + wB,
        },
        {
          left: [
            { item: "A", count: 1 },
            { item: "C", count: 1 },
          ],
          rightWeight: wA + wC,
        },
      ];
      questionItems = [
        { item: "B", count: 1 },
        { item: "C", count: 1 },
      ];
      ans = wB + wC;
      hint = "첫 번째 저울에서 노란 세모(▲) 하나의 무게를 먼저 구해 보세요!";
      explain = `● = ${wA}, ▲ = ${wB}, ■ = ${wC} → ▲ + ■ = ${ans}g`;
    }
  } else if (difficulty === "normal") {
    // Coupled pairwise sums: A+B, B+C, A+C -> find A+B+C, 2B+C, or 2A+B
    scales = [
      {
        left: [
          { item: "A", count: 1 },
          { item: "B", count: 1 },
        ],
        rightWeight: wA + wB,
      },
      {
        left: [
          { item: "B", count: 1 },
          { item: "C", count: 1 },
        ],
        rightWeight: wB + wC,
      },
      {
        left: [
          { item: "A", count: 1 },
          { item: "C", count: 1 },
        ],
        rightWeight: wA + wC,
      },
    ];
    const variant = rng.int(0, 2);
    if (variant === 0) {
      questionItems = [
        { item: "A", count: 1 },
        { item: "B", count: 1 },
        { item: "C", count: 1 },
      ];
      ans = wA + wB + wC;
      hint = "세 저울의 무게를 모두 더하면 (●+▲+■)가 정확히 2세트씩 나옵니다!";
      explain = txt`세 식의 합 ÷ 2 = ●+▲+■ = ${ans}g (●=${wA}, ▲=${wB}, ■=${wC})`;
    } else if (variant === 1) {
      questionItems = [
        { item: "B", count: 2 },
        { item: "C", count: 1 },
      ];
      ans = wB * 2 + wC;
      hint = "세 저울을 모두 더해 2로 나누면 세 도형의 합을 먼저 알 수 있어요!";
      explain = `● = ${wA}, ▲ = ${wB}, ■ = ${wC} → ▲×2 + ■ = ${ans}g`;
    } else {
      questionItems = [
        { item: "A", count: 2 },
        { item: "B", count: 1 },
      ];
      ans = wA * 2 + wB;
      hint = "세 저울의 합을 2로 나눈 뒤, 두 번째 저울을 빼면 ● 무게가 바로 나옵니다!";
      explain = `● = ${wA}, ▲ = ${wB}, ■ = ${wC} → ●×2 + ▲ = ${ans}g`;
    }
  } else {
    // Hard: relative scales (shapes on BOTH sides!) with 3 distinct full-rank templates
    // Always guarantee distinct weights (A, B, C) and ans !== any printed scale weight!
    const template = rng.int(0, 2);
    if (template === 0) {
      // A + B = 2C, 2A + C = w2, B + 2C = w3 -> Q: 2A + B
      const evenA = rng.int(2, 10) * 2;
      let evenB = rng.int(1, 9) * 2;
      while (evenB === evenA) evenB = rng.int(1, 9) * 2;
      const midC = (evenA + evenB) / 2;
      scales = [
        {
          left: [
            { item: "A", count: 1 },
            { item: "B", count: 1 },
          ],
          rightItems: [{ item: "C", count: 2 }],
        },
        {
          left: [
            { item: "A", count: 2 },
            { item: "C", count: 1 },
          ],
          rightWeight: evenA * 2 + midC,
        },
        {
          left: [
            { item: "B", count: 1 },
            { item: "C", count: 2 },
          ],
          rightWeight: evenB + midC * 2,
        },
      ];
      questionItems = [
        { item: "A", count: 2 },
        { item: "B", count: 1 },
      ];
      ans = evenA * 2 + evenB;
      hint = "두 번째와 세 번째 저울을 더한 뒤, 첫 번째 저울(● + ▲ = ■■)을 활용해 각 무게를 구해 보세요!";
      explain = `● = ${evenA}, ▲ = ${evenB}, ■ = ${midC} → ●×2 + ▲ = ${ans}g`;
    } else if (template === 1) {
      // A + C = 2B, 2A + B = w2, C + 2B = w3 -> Q: 2A + C
      const evenA = rng.int(2, 10) * 2;
      let evenC = rng.int(1, 9) * 2;
      while (evenC === evenA) evenC = rng.int(1, 9) * 2;
      const midB = (evenA + evenC) / 2;
      scales = [
        {
          left: [
            { item: "A", count: 1 },
            { item: "C", count: 1 },
          ],
          rightItems: [{ item: "B", count: 2 }],
        },
        {
          left: [
            { item: "A", count: 2 },
            { item: "B", count: 1 },
          ],
          rightWeight: evenA * 2 + midB,
        },
        {
          left: [
            { item: "C", count: 1 },
            { item: "B", count: 2 },
          ],
          rightWeight: evenC + midB * 2,
        },
      ];
      questionItems = [
        { item: "A", count: 2 },
        { item: "C", count: 1 },
      ];
      ans = evenA * 2 + evenC;
      hint = "첫 번째 저울(● + ■ = ▲▲)을 이용해 ▲를 소거하거나 두·세 번째 저울을 연립해 보세요!";
      explain = `● = ${evenA}, ▲ = ${midB}, ■ = ${evenC} → ●×2 + ■ = ${ans}g`;
    } else {
      // A = B + C, 2B + C = w2, A + 2C = w3 -> Q: 2A + B (ensure wC !== 2*wB so ans !== w3)
      const hB = rng.int(3, 10);
      let hC = rng.int(3, 11);
      while (hC === hB || hC === hB * 2) hC = rng.int(3, 11);
      const hA = hB + hC;
      scales = [
        {
          left: [{ item: "A", count: 1 }],
          rightItems: [
            { item: "B", count: 1 },
            { item: "C", count: 1 },
          ],
        },
        {
          left: [
            { item: "B", count: 2 },
            { item: "C", count: 1 },
          ],
          rightWeight: hB * 2 + hC,
        },
        {
          left: [
            { item: "A", count: 1 },
            { item: "C", count: 2 },
          ],
          rightWeight: hA + hC * 2,
        },
      ];
      questionItems = [
        { item: "A", count: 2 },
        { item: "B", count: 1 },
      ];
      ans = hA * 2 + hB;
      hint = "첫 번째 저울(● = ▲ + ■)을 세 번째 저울에 대입해 ▲와 ■의 연립방정식을 풀어 보세요!";
      explain = `● = ${hA}, ▲ = ${hB}, ■ = ${hC} → ●×2 + ▲ = ${ans}g`;
    }
  }

  const payload: BalanceScaleData = {
    type: "balance_scale",
    items,
    scales,
    questionItems,
  };

  return {
    id: `balance_${seed}`,
    type: "balance_scale",
    category: "physics",
    difficulty,
    title: "양팔저울 무게 추리",
    instruction: "수평을 이룬 양팔저울을 분석하여 마지막 물음표(?) 저울에 필요한 무게(숫자)를 입력하세요.",
    hint,
    payload,
    secret: {
      sampleAnswer: `${ans}`,
      solutionText: explain,
      canonical: ans,
    },
  };
}

export function verifyBalanceScalePuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  const cleaned = (submission.text ?? "").replace(/[^0-9-]/g, "");
  if (!cleaned) return { correct: false, reason: "숫자(무게)를 입력해 주세요." };
  if (Number(cleaned) === Number(puzzle.secret.canonical)) {
    return { correct: true, normalizedDisplay: `${cleaned}g` };
  }
  return { correct: false, reason: "저울의 균형과 맞지 않는 무게입니다." };
}
