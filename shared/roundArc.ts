import type { Difficulty } from "./puzzles/types";

export interface RoundArcSpec {
  effectiveDifficulty: Difficulty;
  multiplier: number;
  stageLabel: string | null;
}

/**
 * 3-Act Escalating Match Arc for 5+ round matches (default 7 rounds):
 * - R1..2 (normal base): warm-up (easy, 1x)
 * - Middle rounds: main stage (base difficulty, 1x)
 * - Penultimate (totalRounds >= 6): pressure round (harder, 1.5x)
 * - Final round: climax round (harder, 2x)
 */
export function getRoundArcSpec(
  roundNumber: number,
  totalRounds: number,
  baseDifficulty: Difficulty
): RoundArcSpec {
  if (totalRounds < 5) {
    return { effectiveDifficulty: baseDifficulty, multiplier: 1, stageLabel: null };
  }
  if (roundNumber === totalRounds) {
    return {
      effectiveDifficulty: baseDifficulty === "easy" ? "normal" : "hard",
      multiplier: 2,
      stageLabel: "🔥 파이널 ×2",
    };
  }
  if (totalRounds >= 6 && roundNumber === totalRounds - 1) {
    return {
      effectiveDifficulty: baseDifficulty === "easy" ? "normal" : "hard",
      multiplier: 1.5,
      stageLabel: "⚡ 압박 ×1.5",
    };
  }
  if (roundNumber <= 2 && baseDifficulty === "normal") {
    return {
      effectiveDifficulty: "easy",
      multiplier: 1,
      stageLabel: "워밍업",
    };
  }
  return { effectiveDifficulty: baseDifficulty, multiplier: 1, stageLabel: null };
}
