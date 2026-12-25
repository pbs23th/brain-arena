import { describe, expect, it } from "vitest";
import type { RoomSnapshot } from "../../../shared/protocol";
import { generatePuzzle, stripPuzzleSecrets } from "../../../shared/puzzles";
import { keepPuzzle } from "../keepPuzzle";

const state = (seed: number, id: string, serverTime = 0) =>
  JSON.parse(
    JSON.stringify({ serverTime, puzzle: { ...stripPuzzleSecrets(generatePuzzle("lights_out", seed, "easy")), id } })
  ) as RoomSnapshot;

describe("keepPuzzle", () => {
  it("keeps the board data while the puzzle is the same, so a rival's answer does not reset it", () => {
    const before = state(1, "a");
    const after = keepPuzzle(before, state(1, "a", 5));
    expect(after.puzzle!.payload).toBe(before.puzzle!.payload);
    expect(after.serverTime).toBe(5);
  });

  it("takes the new data when the puzzle changes", () => {
    const before = state(1, "a");
    const other = state(2, "b");
    const changed = state(2, "a");
    expect(keepPuzzle(before, other)).toBe(other);
    expect(keepPuzzle(before, changed)).toBe(changed);
    expect(keepPuzzle(null, other)).toBe(other);
  });
});
