import { SeededRNG } from "../prng";
import { generateBalanceScalePuzzle, verifyBalanceScalePuzzle } from "./balanceScale";
import { generateBlindEquationPuzzle, verifyBlindEquationPuzzle } from "./blindEquation";
import { generateCipherPuzzle, verifyCipherPuzzle } from "./cipher";
import { generateCountdownNumbersPuzzle, verifyCountdownNumbersPuzzle } from "./countdownNumbers";
import { generateDiceNetPuzzle, verifyDiceNetPuzzle } from "./diceNet";
import { generateEquationPyramidPuzzle, verifyEquationPyramidPuzzle } from "./equationPyramid";
import { generateGyulHapPuzzle, verifyGyulHapPuzzle } from "./gyulHap";
import { generateHexagonSumPuzzle, verifyHexagonSumPuzzle } from "./hexagonSum";
import { generateLightsOutPuzzle, verifyLightsOutPuzzle } from "./lightsOut";
import { generateLogicMazePuzzle, verifyLogicMazePuzzle } from "./logicMaze";
import { generateMakeTargetPuzzle, verifyMakeTargetPuzzle } from "./makeTarget";
import { generateMatchstickPuzzle, verifyMatchstickPuzzle } from "./matchstick";
import { generateMatchstickShapePuzzle, verifyMatchstickShapePuzzle } from "./matchstickShape";
import { generateMemoryMazePuzzle, verifyMemoryMazePuzzle } from "./memoryMaze";
import { generateMensaMatrixPuzzle, verifyMensaMatrixPuzzle } from "./mensaMatrix";
import { generatePixelNumberPuzzle, verifyPixelNumberPuzzle } from "./pixelNumber";
import { generateSameNumberBoardPuzzle, verifySameNumberBoardPuzzle } from "./sameNumberBoard";
import { generateTenMadePuzzle, verifyTenMadePuzzle } from "./tenMade";
import {
  ALL_PUZZLE_TYPES,
  PUZZLE_METAS,
  type Difficulty,
  type PuzzleCategory,
  type PuzzleInstance,
  type PuzzleSubmission,
  type PuzzleType,
  type VerificationResult,
} from "./types";

export * from "./types";
export { applyLightsOutClick } from "./lightsOut";
export { DIGIT_MASKS, OP_EMPTY, OP_MINUS, OP_PLUS } from "./matchstick";
export { analyzeMatchstickSquares, hEdge, vEdge } from "./matchstickShape";
export { findAllHaps, isValidHap } from "./gyulHap";
export { arePyramidTilesAdjacent } from "./equationPyramid";

export function generatePuzzle(
  type: PuzzleType,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  switch (type) {
    case "matchstick_eq":
      return generateMatchstickPuzzle(seed, difficulty);
    case "matchstick_shape":
      return generateMatchstickShapePuzzle(seed, difficulty);
    case "make_target":
      return generateMakeTargetPuzzle(seed, difficulty);
    case "countdown_numbers":
      return generateCountdownNumbersPuzzle(seed, difficulty);
    case "blind_equation":
      return generateBlindEquationPuzzle(seed, difficulty);
    case "equation_pyramid":
      return generateEquationPyramidPuzzle(seed, difficulty);
    case "mensa_matrix":
      return generateMensaMatrixPuzzle(seed, difficulty);
    case "dice_net":
      return generateDiceNetPuzzle(seed, difficulty);
    case "pixel_number":
      return generatePixelNumberPuzzle(seed, difficulty);
    case "lights_out":
      return generateLightsOutPuzzle(seed, difficulty);
    case "logic_maze":
      return generateLogicMazePuzzle(seed, difficulty);
    case "memory_maze":
      return generateMemoryMazePuzzle(seed, difficulty);
    case "ten_made":
      return generateTenMadePuzzle(seed, difficulty);
    case "gyul_hap":
      return generateGyulHapPuzzle(seed, difficulty);
    case "hexagon_sum":
      return generateHexagonSumPuzzle(seed, difficulty);
    case "same_number_board":
      return generateSameNumberBoardPuzzle(seed, difficulty);
    case "balance_scale":
      return generateBalanceScalePuzzle(seed, difficulty);
    case "cipher":
      return generateCipherPuzzle(seed, difficulty);
  }
}

/**
 * Puzzle for server-authoritative play. Generator ids embed the seed, and generators ship to the
 * client, so a player could regenerate the answer from the id: replace it with an opaque one.
 */
export function generateServerPuzzle(
  type: PuzzleType,
  seed: number,
  difficulty: Difficulty
): PuzzleInstance {
  return { ...generatePuzzle(type, seed, difficulty), id: crypto.randomUUID() };
}

export function verifyPuzzleAnswer(
  puzzle: PuzzleInstance,
  submission: PuzzleSubmission
): VerificationResult {
  switch (puzzle.type) {
    case "matchstick_eq":
      return verifyMatchstickPuzzle(puzzle, submission);
    case "matchstick_shape":
      return verifyMatchstickShapePuzzle(puzzle, submission);
    case "make_target":
      return verifyMakeTargetPuzzle(puzzle, submission);
    case "countdown_numbers":
      return verifyCountdownNumbersPuzzle(puzzle, submission);
    case "blind_equation":
      return verifyBlindEquationPuzzle(puzzle, submission);
    case "equation_pyramid":
      return verifyEquationPyramidPuzzle(puzzle, submission);
    case "mensa_matrix":
      return verifyMensaMatrixPuzzle(puzzle, submission);
    case "dice_net":
      return verifyDiceNetPuzzle(puzzle, submission);
    case "pixel_number":
      return verifyPixelNumberPuzzle(puzzle, submission);
    case "lights_out":
      return verifyLightsOutPuzzle(puzzle, submission);
    case "logic_maze":
      return verifyLogicMazePuzzle(puzzle, submission);
    case "memory_maze":
      return verifyMemoryMazePuzzle(puzzle, submission);
    case "ten_made":
      return verifyTenMadePuzzle(puzzle, submission);
    case "gyul_hap":
      return verifyGyulHapPuzzle(puzzle, submission);
    case "hexagon_sum":
      return verifyHexagonSumPuzzle(puzzle, submission);
    case "same_number_board":
      return verifySameNumberBoardPuzzle(puzzle, submission);
    case "balance_scale":
      return verifyBalanceScalePuzzle(puzzle, submission);
    case "cipher":
      return verifyCipherPuzzle(puzzle, submission);
  }
}

export function getTypesForCategories(categories: PuzzleCategory[]): PuzzleType[] {
  const set = new Set(categories);
  const filtered = ALL_PUZZLE_TYPES.filter((t) => set.has(PUZZLE_METAS[t].category));
  return filtered.length > 0 ? filtered : ALL_PUZZLE_TYPES;
}

export function buildRoundQueue(
  categories: PuzzleCategory[],
  totalRounds: number,
  seed: number
): PuzzleType[] {
  const rng = new SeededRNG(seed);
  const pool = getTypesForCategories(categories);
  const queue: PuzzleType[] = [];
  let bag = rng.shuffle(pool);

  while (queue.length < totalRounds) {
    if (bag.length === 0) {
      bag = rng.shuffle(pool);
    }
    const lastType = queue.length > 0 ? queue[queue.length - 1] : null;
    const lastCat = lastType ? PUZZLE_METAS[lastType].category : null;

    // Prefer a puzzle from a DIFFERENT category (and different type) to prevent cognitive clustering
    let pickIdx = 0;
    if (lastCat) {
      const diffCatIdx = bag.findIndex(
        (t) => PUZZLE_METAS[t].category !== lastCat && t !== lastType
      );
      if (diffCatIdx !== -1) {
        pickIdx = diffCatIdx;
      } else {
        const diffTypeIdx = bag.findIndex((t) => t !== lastType);
        if (diffTypeIdx !== -1) pickIdx = diffTypeIdx;
      }
    }

    const [chosen] = bag.splice(pickIdx, 1);
    queue.push(chosen);
  }
  return queue;
}
