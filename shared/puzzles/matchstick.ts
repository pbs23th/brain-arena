import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  MatchstickData,
  MatchstickSlot,
  MatchstickSubmode,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

// 7-segment bitmask: a=1(top), b=2(tr), c=4(br), d=8(bot), e=16(bl), f=32(tl), g=64(mid)
export const DIGIT_MASKS: Record<number, number> = {
  0: 0b0111111, // 63
  1: 0b0000110, // 6
  2: 0b1011011, // 91
  3: 0b1001111, // 79
  4: 0b1100110, // 102
  5: 0b1101101, // 109
  6: 0b1111101, // 125
  7: 0b0000111, // 7
  8: 0b1111111, // 127
  9: 0b1101111, // 111
};

export const MASK_TO_DIGIT: Record<number, number> = Object.fromEntries(
  Object.entries(DIGIT_MASKS).map(([k, v]) => [v, Number(k)])
);

const ALL_DIGIT_MASKS = Object.values(DIGIT_MASKS);

// Operator masks: 0 = empty, 1 = minus (horizontal), 3 = plus (horizontal + vertical)
export const OP_EMPTY = 0;
export const OP_MINUS = 1;
export const OP_PLUS = 3;

function popcount(n: number): number {
  let c = 0;
  let x = n;
  while (x > 0) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
}

function diffSticks(a: number[], b: number[]): { removed: number; added: number } {
  let removed = 0;
  let added = 0;
  for (let i = 0; i < a.length; i++) {
    removed += popcount(a[i] & ~b[i]);
    added += popcount(b[i] & ~a[i]);
  }
  return { removed, added };
}

/** Precompute digits obtainable by adding exactly 1 stick to digit d */
const ADD_ONE_STICK_DIGITS: Record<number, number[]> = {};
for (let d = 0; d <= 9; d++) {
  ADD_ONE_STICK_DIGITS[d] = [];
  for (let t = 0; t <= 9; t++) {
    const dm = DIGIT_MASKS[d];
    const tm = DIGIT_MASKS[t];
    if (popcount(tm & ~dm) === 1 && popcount(dm & ~tm) === 0) {
      ADD_ONE_STICK_DIGITS[d].push(t);
    }
  }
}

function evalExpressionTokens(tokens: string[]): number | null {
  let total = 0;
  let sign = 1;
  let cur = "";
  for (const t of tokens) {
    if (t === "+" || t === "-") {
      if (cur === "") return null;
      if (cur.length > 1 && cur.startsWith("0")) return null;
      total += sign * Number(cur);
      cur = "";
      sign = t === "+" ? 1 : -1;
    } else {
      cur += t;
    }
  }
  if (cur === "") return null;
  if (cur.length > 1 && cur.startsWith("0")) return null;
  total += sign * Number(cur);
  return total;
}

export function evaluateMatchstickEquation(
  slots: MatchstickSlot[],
  equalsAfterIndex: number
): { valid: boolean; isTrue: boolean; formatted: string } {
  const tokens: string[] = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (s.kind === "digit") {
      const d = MASK_TO_DIGIT[s.mask];
      if (d === undefined) return { valid: false, isTrue: false, formatted: "" };
      tokens.push(String(d));
    } else {
      if (s.mask === OP_PLUS) tokens.push("+");
      else if (s.mask === OP_MINUS) tokens.push("-");
      else return { valid: false, isTrue: false, formatted: "" };
    }
    if (i === equalsAfterIndex) tokens.push("=");
  }

  const eqIdx = tokens.indexOf("=");
  const lhs = evalExpressionTokens(tokens.slice(0, eqIdx));
  const rhs = evalExpressionTokens(tokens.slice(eqIdx + 1));
  if (lhs === null || rhs === null) return { valid: false, isTrue: false, formatted: "" };

  const formatted = tokens.join(" ").replace(/(\d) (\d)/g, "$1$2");
  return { valid: true, isTrue: lhs === rhs, formatted };
}

export function evaluateMatchstickExpr(
  slots: MatchstickSlot[]
): { valid: boolean; value: number; formatted: string } {
  const tokens: string[] = [];
  for (const s of slots) {
    if (s.kind === "digit") {
      if (s.mask === 0 && s.optionalEmpty) continue;
      const d = MASK_TO_DIGIT[s.mask];
      if (d === undefined) return { valid: false, value: 0, formatted: "" };
      tokens.push(String(d));
    } else {
      if (s.mask === OP_EMPTY) continue; // adjacent digits merge
      if (s.mask === OP_PLUS) tokens.push("+");
      else if (s.mask === OP_MINUS) tokens.push("-");
      else return { valid: false, value: 0, formatted: "" };
    }
  }
  const value = evalExpressionTokens(tokens);
  if (value === null) return { valid: false, value: 0, formatted: "" };
  const formatted = tokens.join(" ").replace(/(\d) (\d)/g, "$1$2");
  return { valid: true, value, formatted };
}

function evaluateNumberSlots(
  masks: number[],
  requireFullLength: boolean
): { valid: boolean; value: number; formatted: string } {
  const digits: Array<number | null> = [];
  for (const m of masks) {
    if (m === 0) {
      digits.push(null);
    } else {
      const d = MASK_TO_DIGIT[m];
      if (d === undefined) return { valid: false, value: 0, formatted: "" };
      digits.push(d);
    }
  }

  // Must be contiguous non-null digits
  const firstIdx = digits.findIndex((d) => d !== null);
  if (firstIdx === -1) return { valid: false, value: 0, formatted: "" };
  let lastIdx = firstIdx;
  for (let i = firstIdx; i < digits.length; i++) {
    if (digits[i] !== null) lastIdx = i;
  }
  for (let i = firstIdx; i <= lastIdx; i++) {
    if (digits[i] === null) return { valid: false, value: 0, formatted: "" };
  }

  const active = digits.slice(firstIdx, lastIdx + 1) as number[];
  if (requireFullLength && active.length !== masks.length) {
    return { valid: false, value: 0, formatted: "" };
  }
  if (active.length > 1 && active[0] === 0) {
    return { valid: false, value: 0, formatted: "" };
  }

  const formatted = active.join("");
  return { valid: true, value: Number(formatted), formatted };
}

function getValidMasksForKind(kind: "digit" | "op"): number[] {
  return kind === "digit" ? ALL_DIGIT_MASKS : [OP_MINUS, OP_PLUS];
}

function findOneStickPerturbations(
  slots: MatchstickSlot[],
  equalsAfterIndex: number,
  allowTrue = false
): MatchstickSlot[][] {
  const results: MatchstickSlot[][] = [];

  for (let i = 0; i < slots.length; i++) {
    const validI = getValidMasksForKind(slots[i].kind);
    const maxBitI = slots[i].kind === "digit" ? 7 : 2;
    for (let bi = 0; bi < maxBitI; bi++) {
      const bitI = 1 << bi;
      if ((slots[i].mask & bitI) === 0) continue;

      // Move within same slot
      for (let bj = 0; bj < maxBitI; bj++) {
        if (bi === bj) continue;
        const bitJ = 1 << bj;
        if ((slots[i].mask & bitJ) !== 0) continue;
        const nextMask = (slots[i].mask & ~bitI) | bitJ;
        if (!validI.includes(nextMask)) continue;

        const cand = slots.map((s, idx) => (idx === i ? { ...s, mask: nextMask } : s));
        const ev = evaluateMatchstickEquation(cand, equalsAfterIndex);
        if (ev.valid && (allowTrue || !ev.isTrue)) results.push(cand);
      }

      // Move to another slot j
      const removedMaskI = slots[i].mask & ~bitI;
      if (!validI.includes(removedMaskI)) continue;

      for (let j = 0; j < slots.length; j++) {
        if (i === j) continue;
        const validJ = getValidMasksForKind(slots[j].kind);
        const maxBitJ = slots[j].kind === "digit" ? 7 : 2;
        for (let bj = 0; bj < maxBitJ; bj++) {
          const bitJ = 1 << bj;
          if ((slots[j].mask & bitJ) !== 0) continue;
          const addedMaskJ = slots[j].mask | bitJ;
          if (!validJ.includes(addedMaskJ)) continue;

          const cand = slots.map((s, idx) => {
            if (idx === i) return { ...s, mask: removedMaskI };
            if (idx === j) return { ...s, mask: addedMaskJ };
            return s;
          });
          const ev = evaluateMatchstickEquation(cand, equalsAfterIndex);
          if (ev.valid && (allowTrue || !ev.isTrue)) results.push(cand);
        }
      }
    }
  }
  return results;
}

// ---------- Mode 1: Equation (1 or 2 moves) ----------
function generateEquationMode(rng: SeededRNG, seed: number, difficulty: Difficulty): PuzzleInstance | null {
  const movesAllowed = difficulty === "hard" ? 2 : difficulty === "normal" && rng.chance(0.45) ? 2 : 1;

  for (let attempt = 0; attempt < 150; attempt++) {
    let trueSlots: MatchstickSlot[];
    let equalsAfterIndex: number;

    if (difficulty !== "easy" && rng.chance(0.45)) {
      if (rng.chance(0.5)) {
        const a = rng.int(3, 9);
        const b = rng.int(3, 9);
        const sum = a + b;
        if (sum < 10 || sum > 18) continue;
        trueSlots = [
          { kind: "digit", mask: DIGIT_MASKS[a] },
          { kind: "op", mask: OP_PLUS },
          { kind: "digit", mask: DIGIT_MASKS[b] },
          { kind: "digit", mask: DIGIT_MASKS[Math.floor(sum / 10)] },
          { kind: "digit", mask: DIGIT_MASKS[sum % 10] },
        ];
        equalsAfterIndex = 2;
      } else {
        const c = rng.int(2, 9);
        const d = rng.int(1, 9);
        const ab = c + d;
        if (ab < 10 || ab > 18) continue;
        trueSlots = [
          { kind: "digit", mask: DIGIT_MASKS[Math.floor(ab / 10)] },
          { kind: "digit", mask: DIGIT_MASKS[ab % 10] },
          { kind: "op", mask: OP_MINUS },
          { kind: "digit", mask: DIGIT_MASKS[c] },
          { kind: "digit", mask: DIGIT_MASKS[d] },
        ];
        equalsAfterIndex = 3;
      }
    } else {
      const isPlus = rng.chance(0.5);
      const a = isPlus ? rng.int(0, 9) : rng.int(1, 9);
      const b = isPlus ? rng.int(0, 9 - a) : rng.int(0, a);
      const c = isPlus ? a + b : a - b;
      trueSlots = [
        { kind: "digit", mask: DIGIT_MASKS[a] },
        { kind: "op", mask: isPlus ? OP_PLUS : OP_MINUS },
        { kind: "digit", mask: DIGIT_MASKS[b] },
        { kind: "digit", mask: DIGIT_MASKS[c] },
      ];
      equalsAfterIndex = 2;
    }

    const step1 = findOneStickPerturbations(trueSlots, equalsAfterIndex, false);
    if (step1.length === 0) continue;

    let chosen: MatchstickSlot[] | null = null;
    const trueMasks = trueSlots.map((s) => s.mask);

    if (movesAllowed === 1) {
      const cross = step1.filter((p) => p.filter((s, k) => s.mask !== trueSlots[k].mask).length >= 2);
      chosen = rng.pick(difficulty === "easy" || cross.length === 0 ? step1 : cross);
    } else {
      const mid = rng.pick(step1);
      const step2 = findOneStickPerturbations(mid, equalsAfterIndex, false).filter((cand) => {
        const d = diffSticks(cand.map((s) => s.mask), trueMasks);
        return d.removed === 2 && d.added === 2;
      });
      if (step2.length === 0) continue;
      chosen = rng.pick(step2);
    }

    const trueEval = evaluateMatchstickEquation(trueSlots, equalsAfterIndex);
    const startEval = evaluateMatchstickEquation(chosen, equalsAfterIndex);

    const payload: MatchstickData = {
      type: "matchstick_eq",
      submode: "equation",
      slots: chosen,
      equalsAfterIndex,
      movesAllowed,
    };

    const opChanged = chosen.some((s, i) => s.kind === "op" && s.mask !== trueSlots[i].mask);
    const hint = opChanged
      ? txt`연산 기호(+ 또는 -)의 성냥개비를 활용해 총 ${movesAllowed}개를 옮겨보세요!`
      : txt`숫자 모양(6↔9, 5↔3, 8↔9↔0)을 바꿔 총 ${movesAllowed}개를 옮겨보세요!`;

    return {
      id: `matchstick_eq_${seed}`,
      type: "matchstick_eq",
      category: "matchstick",
      difficulty,
      title: txt`성냥개비 등식 (${movesAllowed}개 이동)`,
      instruction: txt`성냥개비 딱 ${movesAllowed}개를 옮겨서 올바른 등식으로 만드세요. (다중 정답 자동 인정)`,
      hint,
      payload,
      secret: {
        sampleAnswer: trueEval.formatted,
        solutionText: txt`${startEval.formatted} 에서 성냥개비 ${movesAllowed}개를 옮겨 ${trueEval.formatted} (또는 동등한 참인 등식)으로 만들 수 있습니다.`,
        canonical: trueMasks,
      },
    };
  }
  return null;
}

// ---------- Mode 2: Hidden Operator Target (e.g. "8 9 3" -> move 2 sticks -> make 1!) ----------
function generateExprTargetMode(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance | null {
  const targetPool = difficulty === "easy" ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 10];
  const target = rng.pick(targetPool);

  for (let attempt = 0; attempt < 200; attempt++) {
    // Variant A (3 digits: d0 - d1 - d2 = target -> move 2 minus sticks into 2 digits!)
    if (target <= 5) {
      const d0 = rng.int(4, 9);
      const d1 = rng.int(1, d0 - target);
      const d2 = d0 - d1 - target;
      if (d2 < 0 || d2 > 9) continue;

      const upgradeableIdx = [0, 1, 2].filter((idx) => {
        const val = idx === 0 ? d0 : idx === 1 ? d1 : d2;
        return ADD_ONE_STICK_DIGITS[val].length > 0;
      });
      if (upgradeableIdx.length < 2) continue;

      const pickedUp = rng.shuffle(upgradeableIdx).slice(0, 2);
      const startDigits = [d0, d1, d2];
      for (const idx of pickedUp) {
        startDigits[idx] = rng.pick(ADD_ONE_STICK_DIGITS[startDigits[idx]]);
      }

      const startSlots: MatchstickSlot[] = [
        { kind: "digit", mask: DIGIT_MASKS[startDigits[0]] },
        { kind: "op", mask: OP_EMPTY, optionalEmpty: true },
        { kind: "digit", mask: DIGIT_MASKS[startDigits[1]] },
        { kind: "op", mask: OP_EMPTY, optionalEmpty: true },
        { kind: "digit", mask: DIGIT_MASKS[startDigits[2]] },
      ];
      const trueSlots: MatchstickSlot[] = [
        { kind: "digit", mask: DIGIT_MASKS[d0] },
        { kind: "op", mask: OP_MINUS, optionalEmpty: true },
        { kind: "digit", mask: DIGIT_MASKS[d1] },
        { kind: "op", mask: OP_MINUS, optionalEmpty: true },
        { kind: "digit", mask: DIGIT_MASKS[d2] },
      ];

      const d = diffSticks(
        startSlots.map((s) => s.mask),
        trueSlots.map((s) => s.mask)
      );
      if (d.removed !== 2 || d.added !== 2) continue;

      const startNumStr = startDigits.join("");
      const solStr = `${d0} - ${d1} - ${d2} = ${target}`;
      const payload: MatchstickData = {
        type: "matchstick_eq",
        submode: "expr_target",
        slots: startSlots,
        equalsAfterIndex: -1,
        movesAllowed: 2,
        targetValue: target,
      };

      return {
        id: `matchstick_expr_${seed}`,
        type: "matchstick_eq",
        category: "matchstick",
        difficulty,
        title: txt`성냥개비 발상 전환 (${startNumStr} → ${target})`,
        instruction: txt`숫자 ${startNumStr}에서 성냥개비 딱 2개를 움직여 결과값이 [${target}]이 되게 만드세요! (숫자 사이 빈칸에 연산자 생성 가능!)`,
        hint: "숫자만으로 만들려 하지 말고, 숫자에서 뺀 성냥개비를 숫자 사이 빈칸에 놓아 빼기(-) 기호를 만들어 보세요!",
        payload,
        secret: {
          sampleAnswer: solStr,
          solutionText: txt`${startNumStr}의 숫자에서 성냥개비 2개를 빼서 숫자 사이에 '-' 기호를 넣으면 [${solStr}]이 됩니다! (다른 유효한 식도 자동 정답 인정)`,
          canonical: trueSlots.map((s) => s.mask),
        },
      };
    }

    // Variant B (2 digits: d0 + d1 = target -> move 2 sticks of '+' into d0 and d1!)
    const d0 = rng.int(1, 9);
    const d1 = target - d0;
    if (d1 < 1 || d1 > 9) continue;
    if (ADD_ONE_STICK_DIGITS[d0].length === 0 || ADD_ONE_STICK_DIGITS[d1].length === 0) continue;

    const s0 = rng.pick(ADD_ONE_STICK_DIGITS[d0]);
    const s1 = rng.pick(ADD_ONE_STICK_DIGITS[d1]);
    const startSlots: MatchstickSlot[] = [
      { kind: "digit", mask: DIGIT_MASKS[s0] },
      { kind: "op", mask: OP_EMPTY, optionalEmpty: true },
      { kind: "digit", mask: DIGIT_MASKS[s1] },
    ];
    const trueSlots: MatchstickSlot[] = [
      { kind: "digit", mask: DIGIT_MASKS[d0] },
      { kind: "op", mask: OP_PLUS, optionalEmpty: true },
      { kind: "digit", mask: DIGIT_MASKS[d1] },
    ];

    const startNumStr = `${s0}${s1}`;
    const solStr = `${d0} + ${d1} = ${target}`;
    return {
      id: `matchstick_expr_${seed}`,
      type: "matchstick_eq",
      category: "matchstick",
      difficulty,
      title: txt`성냥개비 발상 전환 (${startNumStr} → ${target})`,
      instruction: txt`숫자 ${startNumStr}에서 성냥개비 딱 2개를 움직여 결과값이 [${target}]이 되게 만드세요! (숫자 사이 빈칸에 연산자 생성 가능!)`,
      hint: "두 숫자에서 성냥개비를 1개씩 빼서 가운데 빈칸에 '+' 기호를 만들어 보세요!",
      payload: {
        type: "matchstick_eq",
        submode: "expr_target",
        slots: startSlots,
        equalsAfterIndex: -1,
        movesAllowed: 2,
        targetValue: target,
      },
      secret: {
        sampleAnswer: solStr,
        solutionText: txt`${startNumStr}의 두 숫자에서 1개씩 빼서 가운데 '+' 기호를 만들면 [${solStr}]이 됩니다!`,
        canonical: trueSlots.map((s) => s.mask),
      },
    };
  }
  return null;
}

// ---------- Mode 3: Make Largest / Smallest Number (Global Exact Solver!) ----------
function generateMaxMinMode(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance | null {
  const isMax = rng.chance(0.68);
  const movesAllowed = 2;

  // For max_num, include a 4th optional empty slot so moving 2 sticks to form '1' creates a 4-digit number!
  if (isMax) {
    const allowedPerSlot = [0, ...ALL_DIGIT_MASKS]; // 11 options per slot

    for (let attempt = 0; attempt < 40; attempt++) {
      const d0 = rng.int(2, 9);
      const d1 = rng.int(0, 9);
      const d2 = rng.int(0, 9);
      const startMasks = [DIGIT_MASKS[d0], DIGIT_MASKS[d1], DIGIT_MASKS[d2], 0];
      const startStr = `${d0}${d1}${d2}`;

      let bestVal = -1;
      let bestMasks: number[] | null = null;

      // Exact global search over all 11^4 = 14,641 states (< 2ms!)
      for (const m0 of allowedPerSlot) {
        const r0 = popcount(startMasks[0] & ~m0);
        const a0 = popcount(m0 & ~startMasks[0]);
        if (r0 > movesAllowed || a0 > movesAllowed) continue;

        for (const m1 of allowedPerSlot) {
          const r1 = r0 + popcount(startMasks[1] & ~m1);
          const a1 = a0 + popcount(m1 & ~startMasks[1]);
          if (r1 > movesAllowed || a1 > movesAllowed) continue;

          for (const m2 of allowedPerSlot) {
            const r2 = r1 + popcount(startMasks[2] & ~m2);
            const a2 = a1 + popcount(m2 & ~startMasks[2]);
            if (r2 > movesAllowed || a2 > movesAllowed) continue;

            for (const m3 of allowedPerSlot) {
              const r3 = r2 + popcount(startMasks[3] & ~m3);
              const a3 = a2 + popcount(m3 & ~startMasks[3]);
              if (r3 !== movesAllowed || a3 !== movesAllowed) continue;

              const ev = evaluateNumberSlots([m0, m1, m2, m3], false);
              if (ev.valid && ev.value > bestVal) {
                bestVal = ev.value;
                bestMasks = [m0, m1, m2, m3];
              }
            }
          }
        }
      }

      if (!bestMasks || bestVal <= Number(startStr)) continue;
      // On normal/hard, require a mind-blowing 4-digit answer (using the extra empty slot!)
      if (difficulty !== "easy" && bestVal < 1000) continue;

      const slots: MatchstickSlot[] = [
        { kind: "digit", mask: startMasks[0], optionalEmpty: true },
        { kind: "digit", mask: startMasks[1], optionalEmpty: true },
        { kind: "digit", mask: startMasks[2], optionalEmpty: true },
        { kind: "digit", mask: 0, optionalEmpty: true },
      ];

      return {
        id: `matchstick_max_${seed}`,
        type: "matchstick_eq",
        category: "matchstick",
        difficulty,
        title: txt`성냥개비 최대수 만들기 (${startStr})`,
        instruction: `성냥개비 딱 2개를 움직여 만들 수 있는 [가장 큰 수]를 완성하세요! (오른쪽 빈 자리 슬롯도 활용 가능!)`,
        hint:
          bestVal >= 1000
            ? "3자리 숫자로만 생각하지 마세요! 성냥개비 2개로 오른쪽 빈 자리에 '1'을 만들면 4자리 수가 됩니다!"
            : "맨 앞자리를 최대한 큰 숫자(9 또는 8)로 만드는 데 집중해 보세요!",
        payload: {
          type: "matchstick_eq",
          submode: "max_num",
          slots,
          equalsAfterIndex: -1,
          movesAllowed: 2,
        },
        secret: {
          sampleAnswer: String(bestVal),
          solutionText: txt`${startStr}에서 성냥개비 2개를 옮겨 만들 수 있는 수학적 최댓값은 [${bestVal}]입니다!`,
          canonical: { masks: bestMasks, optimalValue: bestVal },
        },
      };
    }
  } else {
    // min_num: 3-digit exact global minimum (100..999)
    for (let attempt = 0; attempt < 40; attempt++) {
      const d0 = rng.int(4, 9);
      const d1 = rng.int(3, 9);
      const d2 = rng.int(3, 9);
      const startMasks = [DIGIT_MASKS[d0], DIGIT_MASKS[d1], DIGIT_MASKS[d2]];
      const startVal = d0 * 100 + d1 * 10 + d2;

      let bestVal = 1000;
      let bestMasks: number[] | null = null;

      for (let n = 100; n <= 999; n++) {
        const cand = [
          DIGIT_MASKS[Math.floor(n / 100)],
          DIGIT_MASKS[Math.floor((n % 100) / 10)],
          DIGIT_MASKS[n % 10],
        ];
        const diff = diffSticks(startMasks, cand);
        if (diff.removed === movesAllowed && diff.added === movesAllowed && n < bestVal) {
          bestVal = n;
          bestMasks = cand;
        }
      }

      if (!bestMasks || bestVal >= startVal) continue;

      return {
        id: `matchstick_min_${seed}`,
        type: "matchstick_eq",
        category: "matchstick",
        difficulty,
        title: txt`성냥개비 최소 3자리 수 (${startVal})`,
        instruction: `성냥개비 딱 2개를 움직여 만들 수 있는 [가장 작은 3자리 수]를 완성하세요! (맨 앞자리는 0 불가)`,
        hint: "백의 자리 숫자를 최대한 작게 줄이고, 남는 성냥개비는 일의 자리나 십의 자리에 채워 넣어 보세요!",
        payload: {
          type: "matchstick_eq",
          submode: "min_num",
          slots: startMasks.map((m) => ({ kind: "digit", mask: m })),
          equalsAfterIndex: -1,
          movesAllowed: 2,
        },
        secret: {
          sampleAnswer: String(bestVal),
          solutionText: txt`${startVal}에서 성냥개비 2개를 옮겨 만들 수 있는 가장 작은 3자리 수는 [${bestVal}]입니다!`,
          canonical: { masks: bestMasks, optimalValue: bestVal },
        },
      };
    }
  }
  return null;
}

export function generateMatchstickPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);

  // Pick richly across all 3 matchstick numeric modes!
  const modeOrder: MatchstickSubmode[] = rng.shuffle(["expr_target", "max_num", "equation"]);
  for (const mode of modeOrder) {
    let p: PuzzleInstance | null = null;
    if (mode === "expr_target") p = generateExprTargetMode(rng, seed, difficulty);
    else if (mode === "max_num") p = generateMaxMinMode(rng, seed, difficulty);
    else p = generateEquationMode(rng, seed, difficulty);
    if (p) return p;
  }

  // Fallback
  const fallback = generateEquationMode(new SeededRNG(seed + 77), seed, "easy");
  if (fallback) return fallback;

  const fallbackSlots: MatchstickSlot[] = [
    { kind: "digit", mask: DIGIT_MASKS[6] },
    { kind: "op", mask: OP_PLUS },
    { kind: "digit", mask: DIGIT_MASKS[4] },
    { kind: "digit", mask: DIGIT_MASKS[4] },
  ];
  return {
    id: `matchstick_${seed}`,
    type: "matchstick_eq",
    category: "matchstick",
    difficulty,
    title: "성냥개비 등식 만들기",
    instruction: "성냥개비 딱 1개만 옮겨서 올바른 등식으로 만드세요. (다중 정답 자동 인정)",
    hint: "더하기(+) 기호의 세로 성냥개비를 숫자 6으로 옮겨보세요!",
    payload: {
      type: "matchstick_eq",
      submode: "equation",
      slots: fallbackSlots,
      equalsAfterIndex: 2,
      movesAllowed: 1,
    },
    secret: {
      sampleAnswer: "8 - 4 = 4",
      solutionText: "6 + 4 = 4 에서 +의 세로 획을 6으로 옮겨 8 - 4 = 4 로 만들 수 있습니다.",
      canonical: [DIGIT_MASKS[8], OP_MINUS, DIGIT_MASKS[4], DIGIT_MASKS[4]],
    },
  };
}

export function verifyMatchstickPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "matchstick_eq") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const masks = submission.matchstickMasks;
  const orig = puzzle.payload.slots;
  if (!Array.isArray(masks) || masks.length !== orig.length) {
    return { correct: false, reason: "성냥개비 상태가 올바르지 않습니다." };
  }

  const origMasks = orig.map((s) => s.mask);
  const cleanMasks = masks.map((m) => m | 0);
  const { removed, added } = diffSticks(origMasks, cleanMasks);
  const allowed = puzzle.payload.movesAllowed;

  if (removed !== allowed || added !== allowed) {
    return {
      correct: false,
      reason: txt`성냥개비를 정확히 ${allowed}개만 옮겨야 합니다. (현재 제거 ${removed}개, 추가 ${added}개)`,
    };
  }

  const nextSlots: MatchstickSlot[] = orig.map((s, i) => ({
    ...s,
    mask: cleanMasks[i],
  }));

  if (puzzle.payload.submode === "equation") {
    const ev = evaluateMatchstickEquation(nextSlots, puzzle.payload.equalsAfterIndex);
    if (!ev.valid) return { correct: false, reason: "올바른 숫자나 연산 기호 모양이 아닙니다." };
    if (!ev.isTrue) return { correct: false, reason: txt`식(${ev.formatted})이 참이 아닙니다.` };
    return { correct: true, normalizedDisplay: ev.formatted };
  }

  if (puzzle.payload.submode === "expr_target") {
    const ev = evaluateMatchstickExpr(nextSlots);
    if (!ev.valid) return { correct: false, reason: "올바른 숫자나 연산식 형태가 아닙니다." };
    const target = puzzle.payload.targetValue ?? 0;
    if (ev.value !== target) {
      return {
        correct: false,
        reason: txt`현재 식(${ev.formatted})의 값은 ${ev.value}입니다. 목표값은 ${target}입니다!`,
      };
    }
    return { correct: true, normalizedDisplay: `${ev.formatted} = ${target}` };
  }

  // max_num or min_num
  const isMin = puzzle.payload.submode === "min_num";
  const ev = evaluateNumberSlots(cleanMasks, isMin);
  if (!ev.valid) {
    return {
      correct: false,
      reason: isMin
        ? "올바른 3자리 숫자가 아닙니다. (맨 앞자리 0 불가)"
        : "올바른 연속된 숫자 모양이 아닙니다.",
    };
  }
  const canonical = puzzle.secret.canonical as { masks: number[]; optimalValue: number };
  if (ev.value !== canonical.optimalValue) {
    return {
      correct: false,
      reason: isMin
        ? txt`${ev.formatted}보다 더 작은 3자리 수를 만들 수 있습니다!`
        : txt`${ev.formatted}보다 더 큰 수를 만들 수 있습니다!`,
    };
  }
  return { correct: true, normalizedDisplay: ev.formatted };
}
