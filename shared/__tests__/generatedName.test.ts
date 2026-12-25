import { describe, expect, it } from "vitest";
import { generatedNameFor, isGeneratedName, randomName } from "../generatedName";
import { MAX_NAME_LENGTH } from "../protocol";

describe("ready-made names", () => {
  it("are recognised and fit the name limit", () => {
    for (let i = 0; i < 2000; i++) {
      for (const name of [randomName(), generatedNameFor(`p_${i}`)]) {
        expect(isGeneratedName(name)).toBe(true);
        expect(name.length).toBeLessThanOrEqual(MAX_NAME_LENGTH);
      }
    }
  });

  it("stay the same for the same player", () => {
    expect(generatedNameFor("p_1")).toBe(generatedNameFor("p_1"));
    expect(new Set(Array.from({ length: 50 }, (_, i) => generatedNameFor(`p_${i}`))).size).toBeGreaterThan(40);
  });

  it("let nothing else through", () => {
    for (const name of ["Player", "BraveFox", "BraveFox123", "xBraveFox12", "BraveFox12 hi", "BraveRude12"])
      expect(isGeneratedName(name)).toBe(false);
  });
});
