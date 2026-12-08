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

    const maxClues = difficulty === "easy" ? 5 : 4;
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
        hint: `첫 번째 자리 숫자는 [${secret[0]}]입니다! 0S나 2S 단서를 기준으로 위치가 확정되는 숫자를 먼저 골라보세요.`,
        payload,
        secret: {
          sampleAnswer: secret,
          solutionText: `모든 S/B 단서를 동시에 만족하는 유일한 3자리 비밀코드는 [${secret}]입니다!`,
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
    answerHint: `${targetIdxs.length}자리 숫자`,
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
      : `겹치는 기호의 위치를 비교해 보세요! (${symbols[0]}=${map.get(symbols[0])})`,
    payload,
    secret: {
      sampleAnswer: targetRow.encoded,
      solutionText: `기호 대응표: ${legend}${reversed ? " (변환 후 숫자를 거꾸로 뒤집기!)" : ""} → 정답: [${targetRow.encoded}]`,
      canonical: targetRow.encoded,
    },
  };
}

function generateBinaryDotsCipher(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance {
  const bits = difficulty === "hard" ? 5 : 4;
  const maxVal = (1 << bits) - 1;
  const offset = difficulty === "hard" ? rng.pick([0, 1, 2]) : 0;

  const toDots = (n: number): string => {
    const out: string[] = [];
    for (let b = bits - 1; b >= 0; b--) {
      out.push((n & (1 << b)) !== 0 ? "●" : "○");
    }
    return out.join(" ");
  };

  const pickedVals = rng
    .shuffle(Array.from({ length: maxVal - 2 }, (_, i) => i + 2))
    .slice(0, 5);

  const clues = pickedVals.slice(0, 4).map((v) => ({
    raw: toDots(v),
    encoded: String(v + offset),
  }));
  const targetVal = pickedVals[4];
  const ans = targetVal + offset;

  const payload: CipherData = {
    type: "cipher",
    subkind: "binary_dots",
    prompt: "켜진 점(●)과 꺼진 점(○) 패턴이 뜻하는 숫자를 해독하세요!",
    clues,
    targetRaw: toDots(targetVal),
    answerHint: "숫자 입력",
  };

  const weights = Array.from({ length: bits }, (_, i) => 1 << (bits - 1 - i)).join(", ");

  return {
    id: `cipher_bin_${seed}`,
    type: "cipher",
    category: "cipher",
    difficulty,
    title: "도트 이진 코드 해독",
    instruction: "검은 점(●)과 빈 점(○)의 위치 규칙을 파악해 마지막 패턴이 나타내는 숫자를 입력하세요.",
    hint: `이진수 자리값입니다! 왼쪽부터 각 칸은 [${weights}]의 값을 가집니다.${offset > 0 ? ` (마지막에 +${offset} 보정!)` : ""}`,
    payload,
    secret: {
      sampleAnswer: String(ans),
      solutionText: `왼쪽부터 자리값(${weights})의 켜진 점(●) 합${offset > 0 ? ` + ${offset}` : ""} = ${ans}`,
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
