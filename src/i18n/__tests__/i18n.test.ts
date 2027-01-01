import { describe, expect, it } from "vitest";
import { DUEL_GAME_METAS, ALL_DUEL_GAMES, createDuel, applyDuelAction, chooseDuelAiAction } from "../../../shared/duel";
import { generatePuzzle } from "../../../shared/puzzles";
import { ALL_PUZZLE_TYPES, PUZZLE_METAS, type Difficulty } from "../../../shared/puzzles/types";
import { renderText, stripTextMarks, txt } from "../../../shared/text";
import { EN } from "../en";
import { JA } from "../ja";
import { setLocale, tr } from "../index";
import { collectSourceTexts } from "./sourceTexts";

const KOREAN = /[가-힣]|\b1:1\b/;
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]))].sort().join();

/** Every string inside a value, as an English player reads it */
function englishTexts(value: unknown): string[] {
  if (typeof value === "string") return [tr(value)];
  return value && typeof value === "object" ? Object.values(value).flatMap(englishTexts) : [];
}
const notEnglish = (value: unknown) => englishTexts(value).filter((s) => KOREAN.test(s) || /[\u0001-\u0003]|\{\d/.test(s));

describe("dictionary", () => {
  const { keys, untranslated } = collectSourceTexts();

  it("has an English sentence for every Korean one, with the same values", () => {
    expect(untranslated).toEqual([]);
    const problems = [...keys].filter(
      ([ko]) => !EN[ko] || KOREAN.test(EN[ko]) || placeholders(ko) !== placeholders(EN[ko])
    );
    expect(problems).toEqual([]);
  });

  it("holds no sentence that the game no longer uses", () => {
    expect([...Object.keys(EN), ...Object.keys(JA)].filter((ko) => !keys.has(ko))).toEqual([]);
  });
});

describe("text rendering", () => {
  it("keeps the source sentence, and translates nested sentences", () => {
    const team = "레드 팀";
    const packed = txt`🔥 ${team} 전원 정답 보너스 +25점!`;
    expect(renderText(packed)).toBe("🔥 레드 팀 전원 정답 보너스 +25점!");
    setLocale("en");
    expect(tr(packed)).toBe("🔥 Everyone on Red Team solved it! Bonus +25 pts!");
    expect(tr(txt`${"오답입니다."}${txt` (-${5}점 · ${3}초 쿨타임)`}`)).toBe("Wrong answer. (-5 pts · 3s cooldown)");
    expect(tr(txt`${1}수 해결`)).toBe("Solved in 1 click");
    expect(tr(txt`${2}수 해결`)).toBe("Solved in 2 clicks");
  });

  it("uses Japanese names and falls back to English", () => {
    setLocale("ja");
    expect(tr("기억의 미로")).toBe("記憶の迷路");
    expect(tr("난이도")).toBe("Difficulty");
    expect(tr("오늘의 챌린지 중단 확인")).toBe("今日のチャレンジを中断しますか？");
    expect(tr("AI 대결 중단 확인")).toBe("AI対戦を中断しますか？");
    expect(tr("취소")).toBe("キャンセル");
    expect(tr("경기 중단")).toBe("中断");
    expect(tr("확인")).toBe("確認");
    expect(tr("방 나가기")).toBe("退出");
    expect(tr("기권 확정")).toBe("棄権する");
    setLocale("en");
    expect(tr("오늘의 챌린지 중단 확인")).toBe("Leave today's challenge?");
    expect(tr("AI 대결 중단 확인")).toBe("Leave the match?");
  });

  it("does not let a player forge packed text", () => {
    expect(stripTextMarks("a\u0001b\u0002c\u0003")).toBe("abc");
    expect(tr("\u0001broken")).toBe("broken");
  });
});

describe("an English player never sees Korean", () => {
  setLocale("en");

  it("in puzzle and duel names", () => {
    expect(notEnglish([PUZZLE_METAS, DUEL_GAME_METAS])).toEqual([]);
  });

  it.each(ALL_PUZZLE_TYPES)("in %s puzzles", (type) => {
    for (const difficulty of ["easy", "normal", "hard"] as Difficulty[])
      for (let seed = 1; seed <= 15; seed++) expect(notEnglish(generatePuzzle(type, seed, difficulty))).toEqual([]);
  });

  it.each(ALL_DUEL_GAMES)("in a game of %s", (game) => {
    const state = createDuel(game, [
      { id: "a", name: "Ann", color: "#fff" },
      { id: "b", name: "Bob", color: "#000" },
    ], 0);
    for (let turn = 0; turn < 40 && state.winnerIndex === null; turn++) {
      const actor = (["a", "b"] as const)[state.turnIndex];
      const action = chooseDuelAiAction(state, state.turnIndex);
      if (!action) break;
      applyDuelAction(state, actor, action, turn * 1000);
      expect(notEnglish(state)).toEqual([]);
    }
  });
});
