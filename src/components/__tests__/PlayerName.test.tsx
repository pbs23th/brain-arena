import { isValidElement } from "react";
import { describe, expect, it } from "vitest";
import { hasLongPart, PlayerName } from "../PlayerName";

const shown = (name: string) => {
  const node = PlayerName({ name });
  return isValidElement<{ children: string }>(node) ? node.props.children.split("\u200b") : [];
};

describe("PlayerName", () => {
  it("lets portal usernames break at their joints only", () => {
    expect(shown("SingingCheese.TLNU")).toEqual(["Singing", "Cheese.", "TLNU"]);
    expect(shown("rusty_cake__9")).toEqual(["rusty_", "cake__", "9"]);
  });

  it("leaves ordinary names as they are", () => {
    for (const name of ["Montgomery Lee", "홍길동", "PLAYER1", "", "."]) expect(shown(name)).toEqual([name]);
  });

  it("knows which names need smaller text", () => {
    expect(hasLongPart("Montgomery Lee")).toBe(true);
    expect(hasLongPart("SingingCheese.TLNU")).toBe(false);
  });
});
