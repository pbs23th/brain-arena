import type { RoomSnapshot } from "../../shared/protocol";

/**
 * Every room update brings the puzzle again as a new object. The puzzle boards start over when their data
 * changes, so while the puzzle is the same one, keep the object they already have. Otherwise a rival's answer
 * would wipe what this player has done so far.
 */
export function keepPuzzle(prev: RoomSnapshot | null, next: RoomSnapshot): RoomSnapshot {
  const before = prev?.puzzle;
  const now = next.puzzle;
  if (!before || !now || before.id !== now.id) return next;
  if (JSON.stringify(before.payload) !== JSON.stringify(now.payload)) return next;
  return { ...next, puzzle: { ...now, payload: before.payload } };
}
