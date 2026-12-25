import { txt } from "../text";
import { SeededRNG } from "../prng";
import type {
  Difficulty,
  PixelNumberData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

// Crisp 5x5 pixel-art digits 0..9 as 25-bit masks (row 0..4, col 0..4 -> bit r*5+c)
function parseBitmap(rows: string[]): number {
  let mask = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (rows[r][c] === "#") mask |= 1 << (r * 5 + c);
    }
  }
  return mask;
}

const DIGIT_BITMAPS: number[] = [
  parseBitmap([" ### ", "#   #", "#   #", "#   #", " ### "]), // 0
  parseBitmap(["  #  ", " ##  ", "  #  ", "  #  ", " ### "]), // 1
  parseBitmap([" ### ", "#   #", "  ## ", " #   ", "#####"]), // 2
  parseBitmap(["#### ", "    #", " ### ", "    #", "#### "]), // 3
  parseBitmap(["#  # ", "#  # ", "#####", "   # ", "   # "]), // 4
  parseBitmap(["#####", "#    ", "#### ", "    #", "#### "]), // 5
  parseBitmap([" ### ", "#    ", "#### ", "#   #", " ### "]), // 6
  parseBitmap(["#####", "    #", "   # ", "  #  ", "  #  "]), // 7
  parseBitmap([" ### ", "#   #", " ### ", "#   #", " ### "]), // 8
  parseBitmap([" ### ", "#   #", " ####", "    #", " ### "]), // 9
];

function makeXorPair(rng: SeededRNG, digit: number, noiseRate: number): [number, number] {
  const targetMask = DIGIT_BITMAPS[digit];
  // Scale noise density by difficulty (Easy sparse -> Normal/Hard dense)
  let a = 0;
  for (let i = 0; i < 25; i++) {
    if (rng.chance(noiseRate)) a |= 1 << i;
  }
  const b = a ^ targetMask;
  return [a, b];
}

export function generatePixelNumberPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  const tens = rng.int(1, 9);
  const ones = rng.int(0, 9);
  const answerNum = tens * 10 + ones;

  const noiseRate = difficulty === "easy" ? 0.24 : difficulty === "normal" ? 0.46 : 0.5;
  const [leftA, leftB] = makeXorPair(rng, tens, noiseRate);
  const [rightA, rightB] = makeXorPair(rng, ones, noiseRate);

  // Easy: sparse XOR; Normal: dense XOR; Hard: dense XOR + 9s memorize flash mode!
  const memorizeSec = difficulty === "hard" ? 9 : 0;

  const payload: PixelNumberData = {
    type: "pixel_number",
    leftA,
    leftB,
    rightA,
    rightB,
    memorizeSec,
  };

  return {
    id: `pixel_num_${seed}`,
    type: "pixel_number",
    category: "spatial",
    difficulty,
    title: memorizeSec > 0 ? txt`픽셀 넘버 XOR (${memorizeSec}초 암기)` : "픽셀 넘버 (XOR 겹치기)",
    instruction:
      "각 자리의 위(A)·아래(B) 5×5 픽셀 패턴을 겹쳤을 때 [서로 다른 칸만 켜지고 겹치는 칸은 사라지는(XOR)] 규칙으로 나타나는 두 자리 숫자를 읽으세요!",
    hint: txt`십의 자리는 ${tens >= 5 ? "5~9 사이" : "1~4 사이"} 숫자입니다! 위·아래 패턴에서 '한쪽에만 색칠된 칸'만 맨 윗줄부터 차례로 이어 그려보세요.`,
    payload,
    secret: {
      sampleAnswer: String(answerNum),
      solutionText: txt`A와 B를 XOR(겹치면 소멸, 한쪽만 있으면 점등) 연산하면 왼쪽에서 [${tens}], 오른쪽에서 [${ones}]가 나타나 정답은 [${answerNum}]입니다!`,
      canonical: answerNum,
    },
  };
}

export function verifyPixelNumberPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  const cleaned = (submission.text ?? "").replace(/[^0-9]/g, "");
  if (!cleaned) return { correct: false, reason: "두 자리 숫자를 입력해 주세요." };
  if (Number(cleaned) === Number(puzzle.secret.canonical)) {
    return { correct: true, normalizedDisplay: cleaned };
  }
  return { correct: false, reason: "XOR 겹치기 결과 숫자가 일치하지 않습니다." };
}
