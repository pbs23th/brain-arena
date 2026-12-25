import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  MensaCell,
  MensaMatrixData,
  MensaShape,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

const SHAPES: MensaShape[] = ["circle", "square", "triangle", "diamond", "cross", "pentagon"];
const COLORS = ["#7fb3c8", "#e0a63c", "#d8573f", "#8dbb74", "#b79ac8"];
const FILLS: Array<"solid" | "outline" | "striped"> = ["solid", "outline", "striped"];

function cellKey(c: MensaCell): string {
  return `${c.shape}|${c.rotation}|${c.fill}|${c.count}|${c.color}|${c.dotPos ?? -1}`;
}

function popcount9(m: number): number {
  let c = 0;
  for (let i = 0; i < 9; i++) if ((m & (1 << i)) !== 0) c++;
  return c;
}

function rotateMask90CW(m: number): number {
  // 3x3 index r*3+c -> new (c, 2-r) = c*3 + (2-r)
  let out = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if ((m & (1 << (r * 3 + c))) !== 0) {
        const nr = c;
        const nc = 2 - r;
        out |= 1 << (nr * 3 + nc);
      }
    }
  }
  return out;
}

function flipMaskH(m: number): number {
  let out = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if ((m & (1 << (r * 3 + c))) !== 0) {
        out |= 1 << (r * 3 + (2 - c));
      }
    }
  }
  return out;
}

/** True Mensa Raven's 3x3 Pattern Matrix: XOR / OR / Rotate+XOR / Flip+XOR */
function generatePatternLogicMensa(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  type RuleKind = "xor_row" | "or_row" | "xor_col" | "rot_xor" | "flip_xor";
  const rulePool: RuleKind[] =
    difficulty === "easy"
      ? ["xor_row", "or_row"]
      : difficulty === "normal"
        ? ["xor_row", "xor_col", "rot_xor"]
        : ["rot_xor", "flip_xor", "xor_col"];
  const rule = rng.pick(rulePool);
  const color = rng.pick(["#7fb3c8", "#e0a63c", "#8dbb74", "#b79ac8"]);

  const randMask = (minBits: number, maxBits: number): number => {
    for (let t = 0; t < 100; t++) {
      const m = rng.int(1, 510);
      const pc = popcount9(m);
      if (pc >= minBits && pc <= maxBits) return m;
    }
    return 0b101010101;
  };

  let grid9: number[] = Array(9).fill(0);

  for (let attempt = 0; attempt < 80; attempt++) {
    const g = Array<number>(9).fill(0);
    if (rule === "xor_row" || rule === "or_row" || rule === "rot_xor" || rule === "flip_xor") {
      for (let r = 0; r < 3; r++) {
        const a = randMask(3, 5);
        const b = randMask(3, 5);
        const c =
          rule === "or_row"
            ? a | b
            : rule === "xor_row"
              ? a ^ b
              : rule === "rot_xor"
                ? rotateMask90CW(a) ^ b
                : flipMaskH(a) ^ b;
        g[r * 3] = a;
        g[r * 3 + 1] = b;
        g[r * 3 + 2] = c;
      }
    } else {
      // xor_col: Row0 ^ Row1 = Row2
      for (let c = 0; c < 3; c++) {
        const a = randMask(3, 5);
        const b = randMask(3, 5);
        g[c] = a;
        g[3 + c] = b;
        g[6 + c] = a ^ b;
      }
    }

    const ans = g[8];
    const pc = popcount9(ans);
    if (pc >= 2 && pc <= 7 && ans !== g[6] && ans !== g[7]) {
      grid9 = g;
      break;
    }
  }

  const answer = grid9[8];
  const grid8 = grid9.slice(0, 8);

  // Build 5 razor-close distractors (1-bit flip, rotated, inverted, OR instead of XOR!)
  const seen = new Set<number>([answer]);
  const distractors: number[] = [];

  const smartFakes = [
    grid8[6] | grid8[7],
    grid8[6] ^ grid8[7],
    grid8[6] & grid8[7],
    rotateMask90CW(answer),
    flipMaskH(answer),
  ];
  for (const f of smartFakes) {
    if (distractors.length >= 5) break;
    if (f > 0 && f < 511 && !seen.has(f)) {
      seen.add(f);
      distractors.push(f);
    }
  }
  for (let t = 0; t < 120 && distractors.length < 5; t++) {
    // Flip 1 or 2 bits of the true answer -> super deceptive!
    let cand = answer ^ (1 << rng.int(0, 8));
    if (rng.chance(0.4)) cand ^= 1 << rng.int(0, 8);
    if (cand > 0 && cand < 511 && !seen.has(cand)) {
      seen.add(cand);
      distractors.push(cand);
    }
  }

  const options = rng.shuffle([answer, ...distractors]);
  const correctIndex = options.indexOf(answer);

  const explainMap: Record<RuleKind, { hint: string; explain: string }> = {
    xor_row: {
      hint: "각 가로줄의 1번째 칸과 2번째 칸을 겹쳐보세요! 같은 자리에 겹치면 사라지고, 한쪽에만 있으면 남습니다(XOR).",
      explain: "가로줄 XOR 규칙: 1열과 2열을 겹쳤을 때 겹치는 칸은 소멸하고 안 겹치는 칸만 3열에 남습니다.",
    },
    or_row: {
      hint: "각 가로줄의 1번째 칸과 2번째 칸 패턴을 그대로 합쳐보세요(합집합)!",
      explain: "가로줄 합집합 규칙: 1열과 2열의 켜진 칸을 모두 합치면 3열 패턴이 됩니다.",
    },
    xor_col: {
      hint: "가로가 아니라 '세로줄(위→아래)'로 1행과 2행을 겹쳐보세요! 겹치는 칸은 사라집니다(XOR).",
      explain: "세로줄 XOR 규칙: 각 세로열의 1행과 2행을 겹쳐 중복 칸을 지우면 3행이 됩니다.",
    },
    rot_xor: {
      hint: "1번째 칸을 시계방향 90° 돌린 뒤 2번째 칸과 겹쳐서(겹치면 소멸, XOR) 3번째 칸과 비교해 보세요!",
      explain: "고난도 회전+XOR 규칙: 각 행의 1열을 시계방향 90° 회전한 뒤 2열과 XOR(중복 소멸)하면 3열이 됩니다.",
    },
    flip_xor: {
      hint: "1번째 칸을 좌우 반전한 뒤 2번째 칸과 겹쳐서(겹치면 소멸, XOR) 3번째 칸과 비교해 보세요!",
      explain: "고난도 좌우반전+XOR 규칙: 각 행의 1열을 좌우 대칭 뒤집은 뒤 2열과 XOR하면 3열이 됩니다.",
    },
  };

  const payload: MensaMatrixData = {
    type: "mensa_matrix",
    subkind: "pattern_logic",
    patternGrid: grid8,
    patternOptions: options,
    patternColor: color,
  };

  return {
    id: `mensa_pat_${seed}`,
    type: "mensa_matrix",
    category: "spatial",
    difficulty,
    title: "3×3 패턴 연산 매트릭스",
    instruction: "3×3 격자 패턴들의 숨겨진 연산(겹침·소멸·회전·반전) 규칙을 찾아 9번째 칸(?)에 들어갈 보기를 고르세요.",
    hint: explainMap[rule].hint,
    payload,
    secret: {
      sampleAnswer: txt`${correctIndex + 1}번 보기`,
      solutionText: txt`정답은 ${correctIndex + 1}번 보기입니다. (${explainMap[rule].explain})`,
      canonical: correctIndex,
    },
  };
}

/** Upgraded Multi-Attribute Matrix: ALL 4 rules active + distractors share shape/color to prevent easy elimination! */
function generateMultiAttrMensa(
  rng: SeededRNG,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  const rotShapes: MensaShape[] = ["triangle", "pentagon", "cross"];
  const chosenShapes = rng.shuffle(rotShapes);
  const chosenColors = rng.shuffle(COLORS).slice(0, 3);
  const chosenFills = rng.shuffle(FILLS);

  const shapeMode = rng.pick(["latin_r", "latin_l"] as const);
  const colorMode = rng.pick(["latin_l", "latin_r"] as const);
  const fillMode = rng.pick(["latin_r", "latin_l"] as const);
  const rotStepCol = rng.pick([90, 270]);
  const rotStepRow = difficulty === "easy" ? 0 : rng.pick([90, 180, 270]);
  const rotStart = rng.pick([0, 90, 180, 270]);
  const countMode = rng.pick(["latin_r", "latin_l"] as const);
  const dotStart = rng.int(0, 3);
  const dotStepCol = rng.pick([1, 3]);
  const dotStepRow = rng.pick([1, 2]);

  const grid9: MensaCell[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const shapeIdx = shapeMode === "latin_r" ? (r + c) % 3 : (r + 2 * c) % 3;
      const colorIdx = colorMode === "latin_r" ? (r + c) % 3 : (r + 2 * c) % 3;
      const fillIdx = fillMode === "latin_r" ? (r + c) % 3 : (r + 2 * c) % 3;
      const rotation = (rotStart + c * rotStepCol + r * rotStepRow) % 360;
      const count = (countMode === "latin_r" ? (r + c) % 3 : (r + 2 * c) % 3) + 1;
      const dotPos = (dotStart + c * dotStepCol + r * dotStepRow) % 4;

      grid9.push({
        shape: chosenShapes[shapeIdx],
        color: chosenColors[colorIdx],
        fill: chosenFills[fillIdx],
        rotation,
        count,
        dotPos,
      });
    }
  }

  const answer = grid9[8];
  const grid8 = grid9.slice(0, 8);

  // Deceptive distractors: keep shape & color IDENTICAL to answer, tweak only 1 subtle attribute!
  const seen = new Set<string>([cellKey(answer)]);
  const distractors: MensaCell[] = [];

  const subtleVariants: MensaCell[] = [
    { ...answer, rotation: (answer.rotation + 90) % 360 },
    { ...answer, rotation: (answer.rotation + 180) % 360 },
    { ...answer, dotPos: ((answer.dotPos ?? 0) + 1) % 4 },
    { ...answer, dotPos: ((answer.dotPos ?? 0) + 2) % 4 },
    { ...answer, fill: chosenFills.find((f) => f !== answer.fill) ?? "outline" },
    { ...answer, count: (answer.count % 3) + 1 },
    { ...answer, rotation: (answer.rotation + 270) % 360, dotPos: ((answer.dotPos ?? 0) + 3) % 4 },
  ];

  for (const v of rng.shuffle(subtleVariants)) {
    if (distractors.length >= 5) break;
    const k = cellKey(v);
    if (!seen.has(k)) {
      seen.add(k);
      distractors.push(v);
    }
  }

  for (let t = 0; t < 100 && distractors.length < 5; t++) {
    const d: MensaCell = {
      ...answer,
      rotation: rng.pick([0, 90, 180, 270]),
      dotPos: rng.int(0, 3),
      fill: rng.pick(chosenFills),
    };
    const k = cellKey(d);
    if (!seen.has(k)) {
      seen.add(k);
      distractors.push(d);
    }
  }

  const allOptions = rng.shuffle([answer, ...distractors]);
  const correctIndex = allOptions.findIndex((o) => cellKey(o) === cellKey(answer));

  const payload: MensaMatrixData = {
    type: "mensa_matrix",
    subkind: "multi_attr",
    grid: grid8,
    options: allOptions,
  };

  return {
    id: `mensa_attr_${seed}`,
    type: "mensa_matrix",
    category: "spatial",
    difficulty,
    title: "3×3 다중 규칙 매트릭스",
    instruction: "보기의 도형과 색이 비슷해 보입니다! 회전 각도·모서리 점 이동·채우기·개수 규칙을 모두 정확히 찾아내세요.",
    hint: txt`오른쪽으로 갈수록 ${rotStepCol}° 회전하며, 노란 모서리 점도 매 칸 일정 방향(${dotStepCol === 1 ? "시계" : "반시계"})으로 이동합니다!`,
    payload,
    secret: {
      sampleAnswer: txt`${correctIndex + 1}번 보기`,
      solutionText: txt`정답은 ${correctIndex + 1}번 보기입니다. (가로 ${rotStepCol}°·세로 ${rotStepRow}° 회전, 모서리 점 이동, 도형·색·패턴·개수 라틴 방진 규칙 동시 적용)`,
      canonical: correctIndex,
    },
  };
}

export function generateMensaMatrixPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // 70% authentic Raven 3x3 XOR/Pattern Logic, 30% hard deceptive multi-attribute matrix
  if (rng.chance(0.7)) {
    return generatePatternLogicMensa(rng, seed, difficulty);
  }
  return generateMultiAttrMensa(rng, seed, difficulty);
}

export function verifyMensaMatrixPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  const chosen = Number(submission.choice);
  if (!Number.isInteger(chosen)) return { correct: false, reason: "보기를 선택해 주세요." };
  if (chosen === puzzle.secret.canonical) {
    return { correct: true, normalizedDisplay: txt`${chosen + 1}번 보기` };
  }
  return { correct: false, reason: "규칙에 맞지 않는 보기입니다." };
}
