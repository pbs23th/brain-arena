import { describe, expect, it } from "vitest";
import { toggleLightsOutSelection } from "../lightsOut";
import { renderText } from "../../text";
import { getRoundArcSpec } from "../../roundArc";
import {
  ALL_CATEGORIES,
  ALL_PUZZLE_TYPES,
  DIGIT_MASKS,
  OP_EMPTY,
  OP_MINUS,
  OP_PLUS,
  PUZZLE_METAS,
  buildRoundQueue,
  generatePuzzle,
  generateServerPuzzle,
  stripPuzzleSecrets,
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

  it("server puzzles never expose the seed to clients", () => {
    const seed = 1234567891;
    for (const type of ALL_PUZZLE_TYPES) {
      const pub = stripPuzzleSecrets(generateServerPuzzle(type, seed, "normal"), false);
      expect(JSON.stringify(pub)).not.toContain(String(seed));
      expect("secret" in pub).toBe(false);
    }
  });

  it("Equation pyramid re-rolls boards that have no valid target", () => {
    // Seeds that used to throw because every chain fell outside the target range
    const cases = [["easy", 87], ["easy", 201], ["normal", 433], ["normal", 750], ["hard", 433]] as const;
    for (const [diff, seed] of cases) {
      const p = generatePuzzle("equation_pyramid", seed, diff);
      const res = verifyPuzzleAnswer(p, { selectedIndices: p.secret.canonical as number[] });
      expect(res.correct).toBe(true);
    }
  });

  it("Cipher never generates holes subkind and binary_dots uses varied non-fixed dot weights", () => {
    const seenWeightStrings = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) {
      const p = generatePuzzle("cipher", seed, "normal");
      expect(p.payload.type).toBe("cipher");
      if (p.payload.type === "cipher") {
        const cipherPayload = p.payload;
        expect(["baseball", "symbol_code", "binary_dots"]).toContain(cipherPayload.subkind);
        if (cipherPayload.subkind === "binary_dots") {
          seenWeightStrings.add(renderText(p.secret.solutionText).split("에서")[0]);
          expect(cipherPayload.clues.some((c) => c.raw === cipherPayload.targetRaw)).toBe(false);
        }
      }
    }
    expect(seenWeightStrings.size).toBeGreaterThan(5);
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

  it("balance_scale Hard never equals any printed scale weight across 200 seeds", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const p = generatePuzzle("balance_scale", seed * 17, "hard");
      expect(p.payload.type).toBe("balance_scale");
      if (p.payload.type !== "balance_scale") continue;
      const ans = Number(p.secret.canonical);
      for (const scale of p.payload.scales) {
        if (typeof scale.rightWeight === "number") {
          expect(ans).not.toBe(scale.rightWeight);
        }
      }
      expect(verifyPuzzleAnswer(p, { text: String(ans) }).correct).toBe(true);
    }
  });

  it("lights_out refunds mod-2 duplicate undo clicks and computes true minimal parMoves", () => {
    for (const diff of DIFFICULTIES) {
      const p = generatePuzzle("lights_out", 9001, diff);
      expect(p.payload.type).toBe("lights_out");
      if (p.payload.type !== "lights_out") continue;
      const canonical = p.secret.canonical as number[];
      expect(p.payload.parMoves).toBe(canonical.length);
      // Toggling an extra cell twice (undo) must still pass even when maxMoves === parMoves (Hard)
      const spareCell = canonical.includes(0) ? 1 : 0;
      const withUndo = [spareCell, spareCell, ...canonical];
      expect(verifyPuzzleAnswer(p, { lightsClicks: withUndo }).correct).toBe(true);
    }
    expect(toggleLightsOutSelection([0, 2], 5, 3)).toEqual([0, 2, 5]);
    expect(toggleLightsOutSelection([0, 2, 5], 7, 3)).toBeNull();
    expect(toggleLightsOutSelection([0, 2, 5], 2, 3)).toEqual([0, 5]);
  });

  it("stripPuzzleSecrets omits hint when includeHint=false and gyul_hap does not leak remaining hap count", () => {
    const p = generatePuzzle("gyul_hap", 4242, "normal");
    const hidden = stripPuzzleSecrets(p, false);
    expect(hidden.hint).toBe("");
    const shown = stripPuzzleSecrets(p, true);
    expect(shown.hint.length).toBeGreaterThan(0);
    expect(shown.hint).not.toContain("과감하게 [결!]");

    // Find a non-gyul gyul_hap puzzle and confirm false [결!] does not leak remaining count digits
    for (let s = 1; s <= 50; s++) {
      const gh = generatePuzzle("gyul_hap", s * 31, "normal");
      const can = gh.secret.canonical as { gyul?: boolean };
      if (!can.gyul) {
        const res = verifyPuzzleAnswer(gh, { gyul: true });
        expect(res.correct).toBe(false);
        expect(res.reason ?? "").not.toMatch(/\d+개/);
        break;
      }
    }
  });

  it("getRoundArcSpec produces 3-act escalating 7-round arc (warm-up -> 1.5x -> 2x finale)", () => {
    expect(getRoundArcSpec(1, 7, "normal")).toEqual({
      effectiveDifficulty: "easy",
      multiplier: 1,
      stageLabel: "워밍업",
    });
    expect(getRoundArcSpec(4, 7, "normal")).toEqual({
      effectiveDifficulty: "normal",
      multiplier: 1,
      stageLabel: null,
    });
    expect(getRoundArcSpec(6, 7, "normal")).toEqual({
      effectiveDifficulty: "hard",
      multiplier: 1.5,
      stageLabel: "⚡ 압박 ×1.5",
    });
    expect(getRoundArcSpec(7, 7, "normal")).toEqual({
      effectiveDifficulty: "hard",
      multiplier: 2,
      stageLabel: "🔥 파이널 ×2",
    });
    // Short 3-round matches stay flat 1x
    expect(getRoundArcSpec(3, 3, "normal").multiplier).toBe(1);
  });

  it("G14 & G17: buildRoundQueue avoids consecutive same categories and memory_maze rejects revisited cells", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = buildRoundQueue(ALL_CATEGORIES, 10, seed * 97);
      expect(q.length).toBe(10);
      for (let i = 1; i < q.length; i++) {
        expect(PUZZLE_METAS[q[i]].category).not.toBe(PUZZLE_METAS[q[i - 1]].category);
      }
    }

    const mm = generatePuzzle("memory_maze", 777, "normal");
    const validPath = mm.secret.canonical as Array<[number, number]>;
    // Loop back to the first cell and forward again -> must be rejected as revisited cell
    if (validPath.length >= 2) {
      const looped: Array<[number, number]> = [
        validPath[0],
        validPath[1],
        validPath[0],
        ...validPath.slice(1),
      ];
      expect(verifyPuzzleAnswer(mm, { mazePath: looped }).correct).toBe(false);
    }
  });
});
