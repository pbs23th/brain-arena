import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  GyulHapCard,
  GyulHapData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

function isAttrValid(a: number, b: number, c: number): boolean {
  // All same (0+0+0, 1+1+1, 2+2+2) or all different (0+1+2) iff (a+b+c) % 3 === 0!
  return (a + b + c) % 3 === 0;
}

export function isValidHap(c1: GyulHapCard, c2: GyulHapCard, c3: GyulHapCard): boolean {
  return (
    isAttrValid(c1.shape, c2.shape, c3.shape) &&
    isAttrValid(c1.color, c2.color, c3.color) &&
    isAttrValid(c1.bg, c2.bg, c3.bg)
  );
}

export function findAllHaps(cards: GyulHapCard[]): Array<[number, number, number]> {
  const haps: Array<[number, number, number]> = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      for (let k = j + 1; k < cards.length; k++) {
        if (isValidHap(cards[i], cards[j], cards[k])) {
          haps.push([i, j, k]);
        }
      }
    }
  }
  return haps;
}

// Build all 27 unique cards
const DECK_27: Array<{ shape: 0 | 1 | 2; color: 0 | 1 | 2; bg: 0 | 1 | 2 }> = [];
for (let s = 0 as 0 | 1 | 2; s < 3; s++) {
  for (let c = 0 as 0 | 1 | 2; c < 3; c++) {
    for (let b = 0 as 0 | 1 | 2; b < 3; b++) {
      DECK_27.push({ shape: s as 0 | 1 | 2, color: c as 0 | 1 | 2, bg: b as 0 | 1 | 2 });
    }
  }
}

export function generateGyulHapPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // ~22% chance of true "결!" (zero valid Haps!) so players MUST verify and can't ignore the 결 button!
  const wantGyul = rng.chance(0.22);

  let chosenCards: GyulHapCard[] = [];
  let haps: Array<[number, number, number]> = [];

  for (let attempt = 0; attempt < 300; attempt++) {
    const picked = rng.shuffle(DECK_27).slice(0, 9);
    const cards: GyulHapCard[] = picked.map((item, idx) => ({ index: idx, ...item }));
    const found = findAllHaps(cards);

    if (wantGyul) {
      if (found.length === 0) {
        chosenCards = cards;
        haps = found;
        break;
      }
    } else {
      const okCount =
        difficulty === "easy"
          ? found.length >= 2 && found.length <= 5
          : difficulty === "normal"
            ? found.length >= 1 && found.length <= 3
            : found.length === 1 || found.length === 2;
      if (okCount) {
        chosenCards = cards;
        haps = found;
        break;
      }
    }
  }

  if (chosenCards.length === 0) {
    const picked = rng.shuffle(DECK_27).slice(0, 9);
    chosenCards = picked.map((item, idx) => ({ index: idx, ...item }));
    haps = findAllHaps(chosenCards);
  }

  const isGyul = haps.length === 0;
  const sampleHap = haps[0];
  const sampleText = isGyul
    ? "결! (유효한 합 없음)"
    : txt`합! [${sampleHap[0] + 1}, ${sampleHap[1] + 1}, ${sampleHap[2] + 1}]`;

  const allHapsDisplay = haps.map(([a, b, c]) => `(${a + 1}-${b + 1}-${c + 1})`).join(", ");

  const pivotCard = isGyul ? rng.int(0, 8) : sampleHap[0];

  const payload: GyulHapData = {
    type: "gyul_hap",
    cards: chosenCards,
  };

  return {
    id: `gyul_hap_${seed}`,
    type: "gyul_hap",
    category: "survival",
    difficulty,
    title: "결! 합! (Gyul! Hap!)",
    instruction:
      "모양·도형색·배경색 3가지 속성이 각각 '모두 같거나 모두 다른' 3장(합!)을 골라 제출하세요! 유효한 합이 하나도 없다면 [결!]을 외치세요.",
    hint: txt`${pivotCard + 1}번 카드를 기준 삼아 모양·도형색·배경색이 모두 같거나 모두 다른 짝 2장을 먼저 찾아보세요. 가능한 조합이 단 하나도 없다면 [결!]입니다.`,
    payload,
    secret: {
      sampleAnswer: sampleText,
      solutionText: isGyul
        ? "이 9장에는 유효한 '합'이 단 하나도 없어 [결!]이 정답입니다!"
        : txt`이 판의 유효한 합(총 ${haps.length}개): ${allHapsDisplay} (어느 1개를 찾아도 정답 인정!)`,
      canonical: isGyul ? { gyul: true } : { indices: sampleHap },
    },
  };
}

export function verifyGyulHapPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "gyul_hap") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const cards = puzzle.payload.cards;
  const haps = findAllHaps(cards);

  if (submission.gyul) {
    if (haps.length === 0) {
      return { correct: true, normalizedDisplay: "결! (완벽한 판단!)" };
    }
    return {
      correct: false,
      reason: "아직 유효한 '합'이 남아 있습니다! [결!]이 아닙니다.",
    };
  }

  const sel = submission.selectedIndices;
  if (!Array.isArray(sel) || sel.length !== 3) {
    return { correct: false, reason: "카드 3장을 선택하거나 [결!]을 눌러주세요." };
  }
  const uniq = new Set(sel);
  if (uniq.size !== 3 || sel.some((i) => !Number.isInteger(i) || i < 0 || i >= 9)) {
    return { correct: false, reason: "서로 다른 3장의 카드를 선택해 주세요." };
  }

  const [a, b, c] = sel;
  if (isValidHap(cards[a], cards[b], cards[c])) {
    const sorted = [a + 1, b + 1, c + 1].sort((x, y) => x - y);
    return { correct: true, normalizedDisplay: txt`합! [${sorted.join(", ")}]` };
  }

  return {
    correct: false,
    reason: "모양·도형색·배경색 중 하나 이상이 '2개 같고 1개 다름' 상태입니다!",
  };
}
