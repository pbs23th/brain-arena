import { describe, expect, it } from "vitest";
import {
  ALL_PUZZLE_TYPES,
  DIGIT_MASKS,
  OP_EMPTY,
  OP_MINUS,
  OP_PLUS,
  generatePuzzle,
  verifyPuzzleAnswer,
  type Difficulty,
  type PuzzleSubmission,
  type TenMadeRect,
} from "../index";

const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];

describe("All 18 Global High-Combination Puzzle Engines", () => {
  it("has 18 active types and excludes gears, liar_deduction, and hidden_op", () => {
    expect(ALL_PUZZLE_TYPES.length).toBe(18);
    expect((ALL_PUZZLE_TYPES as string[]).includes("gears")).toBe(false);
    expect((ALL_PUZZLE_TYPES as string[]).includes("liar_deduction")).toBe(false);
    expect((ALL_PUZZLE_TYPES as string[]).includes("hidden_op")).toBe(false);
  });

  for (const type of ALL_PUZZLE_TYPES) {
    it(`generates valid, verifiable puzzles across difficulties & seeds for [${type}]`, () => {
      for (const diff of DIFFICULTIES) {
        for (let seed = 101; seed <= 125; seed++) {
          const p = generatePuzzle(type, seed, diff);
          expect(p.type).toBe(type);
          expect(p.title.length).toBeGreaterThan(0);
          expect(p.secret.sampleAnswer.length).toBeGreaterThan(0);

          let validSub: PuzzleSubmission;
          switch (p.payload.type) {
            case "matchstick_eq": {
              const can = p.secret.canonical as number[] | { masks: number[]; optimalValue: number };
              validSub = { matchstickMasks: Array.isArray(can) ? can : can.masks };
              break;
            }
            case "matchstick_shape":
              validSub = { matchstickEdges: p.secret.canonical as boolean[] };
              break;
            case "balance_scale":
            case "cipher":
            case "pixel_number":
            case "blind_equation":
              validSub = { text: String(p.secret.canonical) };
              break;
            case "make_target":
            case "countdown_numbers":
              validSub = { text: p.secret.sampleAnswer };
              break;
            case "mensa_matrix":
            case "dice_net":
              validSub = { choice: p.secret.canonical as string | number };
              break;
            case "lights_out":
              validSub = { lightsClicks: p.secret.canonical as number[] };
              break;
            case "logic_maze":
            case "memory_maze":
              validSub = { mazePath: p.secret.canonical as Array<[number, number]> };
              break;
            case "ten_made":
              validSub = { tenMadeRects: p.secret.canonical as TenMadeRect[] };
              break;
            case "gyul_hap": {
              const can = p.secret.canonical as { gyul?: boolean; indices?: number[] };
              validSub = can.gyul ? { gyul: true } : { selectedIndices: can.indices };
              break;
            }
            case "hexagon_sum":
            case "same_number_board":
            case "equation_pyramid":
              validSub = { selectedIndices: p.secret.canonical as number[] };
              break;
          }

          const ok = verifyPuzzleAnswer(p, validSub);
          expect(ok.correct, `Failed for ${type} (${diff}, seed=${seed}): ${ok.reason}`).toBe(true);

          const bad = verifyPuzzleAnswer(p, {});
          expect(bad.correct).toBe(false);
        }
      }
    });
  }

  it("Cipher never generates holes subkind", () => {
    for (let seed = 1; seed <= 80; seed++) {
      const p = generatePuzzle("cipher", seed, "normal");
      expect(p.payload.type).toBe("cipher");
      if (p.payload.type === "cipher") {
        expect(["baseball", "symbol_code", "binary_dots"]).toContain(p.payload.subkind);
      }
    }
  });

  it("Gyul! Hap! generates both valid Hap boards and zero-Hap Gyul boards", () => {
    let sawGyul = false;
    let sawHap = false;
    for (let seed = 1; seed <= 80; seed++) {
      const p = generatePuzzle("gyul_hap", seed, "normal");
      const can = p.secret.canonical as { gyul?: boolean; indices?: number[] };
      if (can.gyul) sawGyul = true;
      else sawHap = true;
    }
    expect(sawGyul).toBe(true);
    expect(sawHap).toBe(true);
  });

  it("Matchstick expr_target & equation accept alternate valid solutions", () => {
    const p = generatePuzzle("matchstick_eq", 1, "normal");
    if (p.payload.type !== "matchstick_eq") throw new Error("unexpected");
    const exprCustom = {
      ...p,
      payload: {
        type: "matchstick_eq" as const,
        submode: "expr_target" as const,
        slots: [
          { kind: "digit" as const, mask: DIGIT_MASKS[8] },
          { kind: "op" as const, mask: OP_EMPTY, optionalEmpty: true },
          { kind: "digit" as const, mask: DIGIT_MASKS[9] },
          { kind: "op" as const, mask: OP_EMPTY, optionalEmpty: true },
          { kind: "digit" as const, mask: DIGIT_MASKS[3] },
        ],
        equalsAfterIndex: -1,
        movesAllowed: 2,
        targetValue: 1,
      },
    };
    expect(
      verifyPuzzleAnswer(exprCustom, {
        matchstickMasks: [DIGIT_MASKS[9], OP_MINUS, DIGIT_MASKS[5], OP_MINUS, DIGIT_MASKS[3]],
      }).correct
    ).toBe(true);

    const eqCustom = {
      ...p,
      payload: {
        type: "matchstick_eq" as const,
        submode: "equation" as const,
        slots: [
          { kind: "digit" as const, mask: DIGIT_MASKS[6] },
          { kind: "op" as const, mask: OP_PLUS },
          { kind: "digit" as const, mask: DIGIT_MASKS[4] },
          { kind: "digit" as const, mask: DIGIT_MASKS[4] },
        ],
        equalsAfterIndex: 2,
        movesAllowed: 1,
      },
    };
    expect(
      verifyPuzzleAnswer(eqCustom, {
        matchstickMasks: [DIGIT_MASKS[8], OP_MINUS, DIGIT_MASKS[4], DIGIT_MASKS[4]],
      }).correct
    ).toBe(true);
    expect(
      verifyPuzzleAnswer(eqCustom, {
        matchstickMasks: [DIGIT_MASKS[0], OP_PLUS, DIGIT_MASKS[4], DIGIT_MASKS[4]],
      }).correct
    ).toBe(true);
  });
});
