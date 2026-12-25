import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  CipherData,
  Difficulty,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

// All 3-digit codes with distinct digits from 1..9 (504 codes)
const ALL_3DIGIT_CODES: string[] = [];
for (let a = 1; a <= 9; a++) {
  for (let b = 1; b <= 9; b++) {
    if (b === a) continue;
    for (let c = 1; c <= 9; c++) {
      if (c === a || c === b) continue;
      ALL_3DIGIT_CODES.push(`${a}${b}${c}`);
    }
  }
}

function scoreBaseball(secret: string, guess: string): { s: number; b: number } {
  let s = 0;
  let b = 0;
  for (let i = 0; i < secret.length; i++) {
    if (secret[i] === guess[i]) s++;
    else if (secret.includes(guess[i])) b++;
  }
  return { s, b };
}

function generateBaseballCipher(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance {
  const secret = rng.pick(ALL_3DIGIT_CODES);

  for (let attempt = 0; attempt < 80; attempt++) {
    const clues: Array<{ guess: string; s: number; b: number }> = [];
    let candidates = [...ALL_3DIGIT_CODES];
    const usedGuesses = new Set<string>([secret]);

    const maxClues = difficulty === "easy" ? 5 : difficulty === "normal" ? 4 : 3;
    for (let step = 0; step < maxClues && candidates.length > 1; step++) {
      let bestGuess = "";
      let bestRemaining: string[] = candidates;

      for (let t = 0; t < 35; t++) {
        const g = rng.pick(ALL_3DIGIT_CODES);
        if (usedGuesses.has(g)) continue;
        const sc = scoreBaseball(secret, g);
        if (sc.s === 3) continue;
        if (sc.s + sc.b === 0 && step > 0) continue;

        const filtered = candidates.filter((cand) => {
          const cs = scoreBaseball(cand, g);
          return cs.s === sc.s && cs.b === sc.b;
        });

        if (filtered.length < bestRemaining.length && filtered.length >= 1) {
          bestGuess = g;
          bestRemaining = filtered;
          if (filtered.length === 1 && step >= 2) break;
        }
      }

      if (!bestGuess) break;
      usedGuesses.add(bestGuess);
      const sc = scoreBaseball(secret, bestGuess);
      clues.push({ guess: bestGuess, s: sc.s, b: sc.b });
      candidates = bestRemaining;
    }

    if (candidates.length === 1 && candidates[0] === secret && clues.length >= 3) {
      const formattedClues = clues.map((c) => ({
        raw: c.guess.split("").join(" "),
        encoded: c.s === 0 && c.b === 0 ? "OUT (0S 0B)" : `${c.s}S ${c.b}B`,
      }));

      const payload: CipherData = {
        type: "cipher",
        subkind: "baseball",
        prompt: "서로 다른 숫자(1~9) 3자리 비밀코드를 단서로 해독하세요!",
        clues: formattedClues,
        targetRaw: "? ? ?",
        answerHint: "3자리 숫자 (중복 없음)",
      };

      return {
        id: `cipher_bb_${seed}`,
        type: "cipher",
        category: "cipher",
        difficulty,
        title: "숫자 야구 비밀코드 해독",
        instruction: "S(스트라이크)=숫자·위치 일치, B(볼)=숫자만 일치(위치 다름). 1~9 서로 다른 3자리 비밀번호를 찾으세요!",
        hint: txt`첫 번째 자리 숫자는 [${secret[0]}]입니다! 0S나 2S 단서를 기준으로 위치가 확정되는 숫자를 먼저 골라보세요.`,
        payload,
        secret: {
          sampleAnswer: secret,
          solutionText: txt`모든 S/B 단서를 동시에 만족하는 유일한 3자리 비밀코드는 [${secret}]입니다!`,
          canonical: secret,
        },
      };
    }
  }

  const fbSecret = "472";
  return {
    id: `cipher_bb_${seed}`,
    type: "cipher",
    category: "cipher",
    difficulty,
    title: "숫자 야구 비밀코드 해독",
    instruction: "S=숫자·위치 일치, B=숫자만 일치. 서로 다른 1~9 3자리 비밀번호를 찾으세요!",
    hint: "첫 번째 자리는 4입니다!",
    payload: {
      type: "cipher",
      subkind: "baseball",
      prompt: "서로 다른 숫자(1~9) 3자리 비밀코드를 단서로 해독하세요!",
      clues: [
        { raw: "4 1 8", encoded: "1S 0B" },
        { raw: "7 4 9", encoded: "0S 2B" },
        { raw: "2 7 5", encoded: "1S 1B" },
        { raw: "4 2 6", encoded: "1S 1B" },
      ],
      targetRaw: "? ? ?",
      answerHint: "3자리 숫자",
    },
    secret: {
      sampleAnswer: fbSecret,
      solutionText: "모든 S/B 단서를 만족하는 유일한 3자리 비밀코드는 [472]입니다!",
      canonical: fbSecret,
    },
  };
}

function generateSymbolCodeCipher(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance {
  const symbols = rng.shuffle(["★", "●", "▲", "■", "◆", "✚"]).slice(0, 5);
  const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 5);
  const map = new Map<string, number>();
  symbols.forEach((sym, i) => map.set(sym, digits[i]));

  const reversed = difficulty === "hard";

  const makeRow = (idxs: number[]) => {
    const syms = idxs.map((i) => symbols[i]);
    const nums = idxs.map((i) => map.get(symbols[i])!);
    const outNums = reversed ? [...nums].reverse() : nums;
    return {
      raw: syms.join(" "),
      encoded: outNums.join(""),
    };
  };

  const cluePatterns =
    difficulty === "easy"
      ? [
          [0, 1, 2],
          [2, 3, 4],
          [1, 4, 0],
        ]
      : [
          [0, 1, 2, 3],
          [2, 4, 0, 1],
          [3, 1, 4, 2],
        ];

  const clues = cluePatterns.map(makeRow);
  const targetIdxs =
    difficulty === "easy"
      ? rng.shuffle([0, 1, 2, 3, 4]).slice(0, 3)
      : rng.shuffle([0, 1, 2, 3, 4]).slice(0, 4);
  const targetRow = makeRow(targetIdxs);

  const payload: CipherData = {
    type: "cipher",
    subkind: "symbol_code",
    prompt: reversed
      ? "기호 암호를 숫자로 해독하세요! (순서 함정 주의!)"
      : "각 기호에 대응하는 숫자를 찾아 금고 비밀번호를 해독하세요!",
    clues,
    targetRaw: targetRow.raw,
    answerHint: txt`${targetIdxs.length}자리 숫자`,
  };

  const legend = symbols.map((s) => `${s}=${map.get(s)}`).join(", ");

  return {
    id: `cipher_sym_${seed}`,
    type: "cipher",
    category: "cipher",
    difficulty,
    title: reversed ? "역순 기호 금고 암호" : "기호 치환 금고 암호",
    instruction: "예시에서 각 도형 기호가 뜻하는 숫자와 배열 규칙을 파악해 마지막 암호를 숫자로 변환하세요.",
    hint: reversed
      ? "기호가 그대로 왼쪽→오른쪽이 아니라 '거꾸로(역순)' 숫자로 변환되어 있습니다!"
      : txt`겹치는 기호의 위치를 비교해 보세요! (${symbols[0]}=${map.get(symbols[0])})`,
    payload,
    secret: {
      sampleAnswer: targetRow.encoded,
      solutionText: txt`기호 대응표: ${legend}${reversed ? " (변환 후 숫자를 거꾸로 뒤집기!)" : ""} → 정답: [${targetRow.encoded}]`,
      canonical: targetRow.encoded,
    },
  };
}

function generateBinaryDotsCipher(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance {
  // Dynamic per-position dot weights with guaranteed det=±1 unique deduction (no fixed binary shortcut!)
  const bits = difficulty === "hard" ? 5 : 4;
  const maxWeight = difficulty === "easy" ? 9 : difficulty === "normal" ? 12 : 15;
  const weights = rng
    .shuffle(Array.from({ length: maxWeight }, (_, i) => i + 1))
    .slice(0, bits);

  const order = rng.shuffle(Array.from({ length: bits }, (_, i) => i));
  const maskOf = (indices: number[]) =>
    indices.reduce((acc, idx) => acc | (1 << idx), 0);

  let clueMasks: number[];
  if (difficulty === "easy") {
    // Easy (4 dots): 1-dot anchor + cascading 2-dot differences (det = ±1)
    const [o0, o1, o2, o3] = order;
    clueMasks = [
      maskOf([o0]),
      maskOf([o0, o1]),
      maskOf([o1, o2]),
      maskOf([o2, o3]),
    ];
  } else if (difficulty === "normal") {
    // Normal (4 dots): no 1-dot giveaway; overlapping 2/3-dot difference chain (det = ±1)
    const [o0, o1, o2, o3] = order;
    clueMasks = [
      maskOf([o0, o1]),
      maskOf([o0, o1, o2]),
      maskOf([o1, o2, o3]),
      maskOf([o2, o3]),
    ];
  } else {
    // Hard (5 dots): no 1-dot giveaway; 5-step overlapping difference chain (det = ±1)
    const [o0, o1, o2, o3, o4] = order;
    clueMasks = [
      maskOf([o0, o1]),
      maskOf([o0, o1, o2]),
      maskOf([o2, o3]),
      maskOf([o1, o2, o3, o4]),
      maskOf([o2, o3, o4]),
    ];
  }

  const clueSet = new Set(clueMasks);
  const shuffledClues = rng.shuffle(clueMasks);

  // Pick a target mask not in clues with 2..3 (or 3..4 for Hard) active dots
  const candidateTargets: number[] = [];
  const minDots = difficulty === "hard" ? 3 : 2;
  const maxDots = difficulty === "hard" ? 4 : 3;
  for (let m = 1; m < 1 << bits; m++) {
    if (clueSet.has(m)) continue;
    let pop = 0;
    for (let i = 0; i < bits; i++) if ((m & (1 << i)) !== 0) pop++;
    if (pop >= minDots && pop <= maxDots) candidateTargets.push(m);
  }
  const targetMask = rng.pick(candidateTargets);

  const toDots = (mask: number): string => {
    const out: string[] = [];
    for (let i = 0; i < bits; i++) {
      out.push((mask & (1 << i)) !== 0 ? "●" : "○");
    }
    return out.join(" ");
  };

  const sumMask = (mask: number): number => {
    let total = 0;
    for (let i = 0; i < bits; i++) {
      if ((mask & (1 << i)) !== 0) total += weights[i];
    }
    return total;
  };

  const clues = shuffledClues.map((m) => ({
    raw: toDots(m),
    encoded: String(sumMask(m)),
  }));
  const ans = sumMask(targetMask);

  const payload: CipherData = {
    type: "cipher",
    subkind: "binary_dots",
    prompt: "채워진 점(●)의 칸별 고유 숫자를 추리해 마지막 합을 구하세요!",
    clues,
    targetRaw: toDots(targetMask),
    answerHint: "숫자 입력",
  };

  const activeWeights = weights.filter((_, i) => (targetMask & (1 << i)) !== 0);
  const sumExpr = activeWeights.join("+");

  return {
    id: `cipher_bin_${seed}`,
    type: "cipher",
    category: "cipher",
    difficulty,
    title: "도트 자리값 암호 해독",
    instruction:
      "각 칸의 채워진 점(●)마다 숨겨진 고유 숫자가 있습니다. 예시들의 합을 비교해 자리값을 추리하고 마지막 패턴의 합을 입력하세요.",
    hint:
      difficulty === "easy"
        ? "채워진 점(●)이 1개인 예시에서 첫 자리값을 찾고, 2개인 예시에서 빼며 나머지 칸을 구해 보세요!"
        : "예시 중 채워진 점(●)이 딱 1칸만 다른 두 줄을 찾아 숫자를 빼면 그 칸의 자리값이 바로 드러납니다!",
    payload,
    secret: {
      sampleAnswer: String(ans),
      solutionText: txt`왼쪽부터 각 칸의 자리값(${weights.join(", ")})에서 채워진 점(●) 합: ${sumExpr} = ${ans}`,
      canonical: String(ans),
    },
  };
}

export function generateCipherPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // High-combination 100% language-free codes only (holes removed!)
  const subkind = rng.pick(["baseball", "baseball", "symbol_code", "binary_dots"] as const);
  if (subkind === "baseball") return generateBaseballCipher(rng, seed, difficulty);
  if (subkind === "symbol_code") return generateSymbolCodeCipher(rng, seed, difficulty);
  return generateBinaryDotsCipher(rng, seed, difficulty);
}

export function verifyCipherPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  const raw = (submission.text ?? "").trim().replace(/\s+/g, "");
  if (!raw) return { correct: false, reason: "해독 코드를 입력해 주세요." };
  const expected = String(puzzle.secret.canonical);
  if (raw === expected) {
    return { correct: true, normalizedDisplay: expected };
  }
  return { correct: false, reason: "해독 코드가 일치하지 않습니다." };
}
