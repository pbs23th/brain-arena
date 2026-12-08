import { SeededRNG } from "../prng";
import type {
  Difficulty,
  LightsOutData,
  PuzzleInstance,
  PuzzleSubmission,
  VerificationResult,
} from "./types";

export function applyLightsOutClick(board: boolean[], size: number, idx: number): boolean[] {
  const next = [...board];
  const r = Math.floor(idx / size);
  const c = idx % size;
  const dirs = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      const ni = nr * size + nc;
      next[ni] = !next[ni];
    }
  }
  return next;
}

export function generateLightsOutPuzzle(seed: number, difficulty: Difficulty): PuzzleInstance {
  const rng = new SeededRNG(seed);
  // Upgraded: 4x4 for easy/normal, 5x5 for hard!
  const size = difficulty === "hard" ? 5 : 4;
  const total = size * size;
  const clickCount =
    difficulty === "easy" ? 4 : difficulty === "normal" ? rng.int(5, 6) : rng.int(6, 7);
  // Strict click budget to prevent random button-mashing!
  const maxMoves = difficulty === "easy" ? clickCount + 2 : difficulty === "normal" ? clickCount + 1 : clickCount;

  let board = Array<boolean>(total).fill(true);
  let chosenClicks: number[] = [];

  for (let attempt = 0; attempt < 80; attempt++) {
    board = Array<boolean>(total).fill(true);
    const indices = rng.shuffle(Array.from({ length: total }, (_, i) => i));
    chosenClicks = indices.slice(0, clickCount);
    for (const c of chosenClicks) {
      board = applyLightsOutClick(board, size, c);
    }
    const offCount = board.filter((v) => !v).length;
    if (offCount >= Math.max(4, size)) break;
  }

  const coordsText = chosenClicks
    .map((idx) => `(${Math.floor(idx / size) + 1}행 ${(idx % size) + 1}열)`)
    .join(", ");

  const payload: LightsOutData = {
    type: "lights_out",
    size,
    initial: board,
    parMoves: chosenClicks.length,
    maxMoves,
  };

  return {
    id: `lights_out_${seed}`,
    type: "lights_out",
    category: "grid",
    difficulty,
    title: `전구 스위치 ${size}×${size} (${maxMoves}회 제한)`,
    instruction: `칸을 누르면 본인+상하좌우가 반전됩니다. 최대 ${maxMoves}번 클릭 안에 모든 전구를 켜세요! (무작정 클릭 방지 제한 적용)`,
    hint: `같은 칸을 2번 누르면 원상 복귀됩니다! 반드시 눌러야 하는 핵심 스위치 2곳: (${Math.floor(chosenClicks[0] / size) + 1}행 ${(chosenClicks[0] % size) + 1}열), (${Math.floor(chosenClicks[1] / size) + 1}행 ${(chosenClicks[1] % size) + 1}열)`,
    payload,
    secret: {
      sampleAnswer: `${chosenClicks.length}수 해결`,
      solutionText: `최적 풀이 (${chosenClicks.length}수): ${coordsText} 스위치를 순서 상관없이 1번씩 누르면 전체 점등됩니다.`,
      canonical: chosenClicks,
    },
  };
}

export function verifyLightsOutPuzzle(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  if (puzzle.payload.type !== "lights_out") {
    return { correct: false, reason: "잘못된 퍼즐 유형입니다." };
  }
  const clicks = submission.lightsClicks;
  if (!Array.isArray(clicks) || clicks.length === 0) {
    return { correct: false, reason: "스위치를 눌러 모든 전구를 켜주세요." };
  }
  const { size, initial, maxMoves } = puzzle.payload;
  if (clicks.length > maxMoves) {
    return {
      correct: false,
      reason: `최대 클릭 횟수(${maxMoves}회)를 초과했습니다! 초기화 후 다시 도전하세요.`,
    };
  }
  const total = size * size;
  let board = [...initial];
  for (const idx of clicks) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= total) {
      return { correct: false, reason: "잘못된 스위치 위치입니다." };
    }
    board = applyLightsOutClick(board, size, idx);
  }
  if (board.every(Boolean)) {
    return { correct: true, normalizedDisplay: `${clicks.length}수 만에 전체 점등!` };
  }
  const offCount = board.filter((v) => !v).length;
  return { correct: false, reason: `아직 꺼진 전구가 ${offCount}개 남아 있습니다.` };
}
