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
    { id: "A", label: "●", color: "#38bdf8", shape: "circle" },
    { id: "B", label: "▲", color: "#f59e0b", shape: "triangle" },
    { id: "C", label: "■", color: "#f43f5e", shape: "square" },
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
  } else if (difficulty === "normal") {
    // Coupled pairwise sums: A+B, B+C, A+C -> find A+B+C or 2B+C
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
    if (rng.chance(0.5)) {
      questionItems = [
        { item: "A", count: 1 },
        { item: "B", count: 1 },
        { item: "C", count: 1 },
      ];
      ans = wA + wB + wC;
      hint = "세 저울의 무게를 모두 더하면 (●+▲+■)가 정확히 2세트씩 나옵니다!";
      explain = `세 식의 합 ÷ 2 = ●+▲+■ = ${ans}g (●=${wA}, ▲=${wB}, ■=${wC})`;
    } else {
      questionItems = [
        { item: "B", count: 2 },
        { item: "C", count: 1 },
      ];
      ans = wB * 2 + wC;
      hint = "세 저울을 모두 더해 2로 나누면 세 도형의 합을 먼저 알 수 있어요!";
      explain = `● = ${wA}, ▲ = ${wB}, ■ = ${wC} → ▲×2 + ■ = ${ans}g`;
    }
  } else {
    // Hard: relative scales (shapes on BOTH sides!)
    // Make sure weights satisfy clean balance: e.g. A + B = 2C (ensure wA + wB is even)
    const evenA = rng.int(2, 10) * 2;
    const evenB = rng.int(1, 9) * 2;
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
      { item: "A", count: 1 },
      { item: "B", count: 2 },
    ];
    ans = evenA + evenB * 2;
    hint = "첫 번째 저울(● + ▲ = ■■)을 세 번째 저울에 대입해 보세요!";
    explain = `● = ${evenA}, ▲ = ${evenB}, ■ = ${midC} → ● + ▲×2 = ${ans}g`;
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
