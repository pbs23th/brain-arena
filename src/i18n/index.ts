import { storage } from "../platform/storage";
import { IS_PORTAL } from "../platform/env";
import { useEffect, useState } from "react";
import { renderText, txt, type TextParam } from "../../shared/text";
import { EN } from "./en";
import { JA } from "./ja";
import { DUEL_GAME_METAS, type DuelGameType } from "../../shared/duel/types";
import { CATEGORY_LABELS, PUZZLE_METAS, type PuzzleCategory, type PuzzleType } from "../../shared/puzzles/types";

export type Locale = "ko" | "en" | "ja";

export const LOCALE_LABELS: Record<Locale, string> = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
};

/** Languages the player can choose. Portal builds leave Korean out: they are not aimed at players in Korea. */
export const LOCALES: Locale[] = IS_PORTAL ? ["en", "ja"] : ["ko", "en", "ja"];

const STORAGE_KEY = "brain_arena_locale";

let currentLocale: Locale = (() => {
  try {
    const saved = storage.getItem(STORAGE_KEY);
    if (LOCALES.includes(saved as Locale)) return saved as Locale;
  } catch {
    // ignore
  }
  return LOCALES[0];
})();

const listeners = new Set<(loc: Locale) => void>();

export function getLocale(): Locale {
  return currentLocale;
}

function showLocaleOnPage(locale: Locale): void {
  document.documentElement.lang = locale;
  document.title = locale === "ko" ? "뇌섹 아레나 | 문제적 두뇌 대결" : "Brain Arena";
}

export function setLocale(next: Locale): void {
  if (currentLocale === next) return;
  currentLocale = next;
  try {
    storage.setItem(STORAGE_KEY, next);
    if (typeof document !== "undefined") {
      showLocaleOnPage(next);
    }
  } catch {
    // ignore
  }
  listeners.forEach((fn) => fn(next));
}

/** Languages without their own dictionary entry fall back to English, never to Korean */
function lookup(pattern: string): string | undefined {
  if (currentLocale === "ko") return undefined;
  const key = pattern.trim();
  const found = (currentLocale === "ja" ? JA[key] : undefined) ?? EN[key];
  return found && pattern.replace(key, () => found); // keeps the spaces around a sentence fragment
}

/**
 * Text in the player's language: tr`${n}초 남음` for interface text, tr(value) for text from the engine
 * or the server (see shared/text.ts).
 */
export function tr(strings: TemplateStringsArray, ...params: TextParam[]): string;
export function tr<T extends string | null | undefined>(text: T): T;
export function tr(first: TemplateStringsArray | string | null | undefined, ...params: TextParam[]) {
  if (first === null || first === undefined) return first;
  return keepTogether(renderText(typeof first === "string" ? first : txt(first, ...params), lookup));
}

/** "0 / 4" and "+ - × ÷" never break across two lines */
function keepTogether(text: string): string {
  return text.replace(/(\d) \/ (?=\d)/g, "$1\u00a0/\u00a0").replace(/([+\-×÷]) (?=[+\-×÷](?:\s|$|[,)]))/g, "$1\u00a0")
    // A line may break after a hyphen even before a no-break space
    .replace(/-\u00a0/g, "-\u2060\u00a0");
}

export function useI18n() {
  const [locale, setLocState] = useState<Locale>(currentLocale);

  useEffect(() => {
    const fn = (l: Locale) => setLocState(l);
    listeners.add(fn);
    if (typeof document !== "undefined") {
      showLocaleOnPage(currentLocale);
    }
    return () => {
      listeners.delete(fn);
    };
  }, []);

  return {
    locale,
    setLocale,
    t: IS_PORTAL ? portalStrings(UI_STRINGS[locale]) : UI_STRINGS[locale],
    categoryLabel: (cat: PuzzleCategory) => tr(CATEGORY_LABELS[cat]),
    puzzleTitle: (type: PuzzleType) => tr(PUZZLE_METAS[type].title),
    duelTitle: (game: DuelGameType) => tr(DUEL_GAME_METAS[game].title),
  };
}

/** Portals have no Esc shortcut (it ends full screen) and no voice chat */
function portalStrings(t: UiDict): UiDict {
  return {
    ...t,
    closeEsc: t.closeEsc.replace(" (Esc)", ""),
    shortcuts: t.shortcuts.filter(([key]) => key !== "Esc" && key !== "M / V"),
  };
}

interface UiDict {
  rulesGuide: string;
  settingsShortcuts: string;
  closeEsc: string;
  multiplayer: string;
  singleplayer: string;
  nameLabel: string;
  nicknamePlaceholder: string;
  nicknameRequired: string;
  guideModalTitle: string;
  settingsModalTitle: string;
  duelSectionTitle: string;
  puzzleSectionTitle: string;
  languageLabel: string;
  audioVolume: string;
  bgm: string;
  sfx: string;
  shortcutsTitle: string;
  quitDesktop: string;
  shortcuts: Array<[string, string]>;
}

const UI_STRINGS: Record<Locale, UiDict> = {
  ko: {
    rulesGuide: "규칙 도감",
    settingsShortcuts: "설정 · 단축키",
    closeEsc: "닫기 (Esc)",
    multiplayer: "멀티플레이",
    singleplayer: "싱글플레이",
    nameLabel: "닉네임",
    nicknamePlaceholder: "닉네임 입력",
    nicknameRequired: "⚠️ 먼저 닉네임을 입력해 주세요!",
    guideModalTitle: "📖 규칙 도감 (18종 퍼즐 · 4종 1:1 데스매치)",
    settingsModalTitle: "⚙️ 설정 · 단축키",
    duelSectionTitle: "⚔️ 1:1 데스매치 4종",
    puzzleSectionTitle: "🧩 두뇌 퍼즐 18종 (7개 분야)",
    languageLabel: "🌐 표시 언어 (Language)",
    audioVolume: "🎵 오디오 볼륨",
    bgm: "배경음악 (BGM)",
    sfx: "효과음 (SFX)",
    shortcutsTitle: "⌨️ 키보드 단축키",
    quitDesktop: "게임 종료",
    shortcuts: [
      ["SPACE", "부저 모드 정답 부저 누르기"],
      ["1 ~ 6", "객관식 보기 즉시 선택 (패턴 매트릭스 · 3D 주사위)"],
      ["W", "유리 칠판 메모 켜기 / 끄기"],
      ["H", "개인 힌트 열기 / 닫기"],
      ["Enter", "정답 해설 화면에서 다음 라운드 진행"],
      ["M / V", "음성 채팅 음소거 전환 (M) / 눌러서 말하기 PTT (V 홀드)"],
      ["Esc", "열린 창·메모 닫기 / 경기 중단 확인"],
    ],
  },
  en: {
    rulesGuide: "Rulebook",
    settingsShortcuts: "Settings & Keys",
    closeEsc: "Close (Esc)",
    multiplayer: "Multiplayer",
    singleplayer: "Singleplayer",
    nameLabel: "Name",
    nicknamePlaceholder: "Enter Nickname",
    nicknameRequired: "⚠️ Please enter a nickname first!",
    guideModalTitle: "📖 Rulebook (18 Puzzles · 4 Duels)",
    settingsModalTitle: "⚙️ Settings & Shortcuts",
    duelSectionTitle: "⚔️ 1v1 Duels (4 games)",
    puzzleSectionTitle: "🧩 Brain Puzzles (18 types in 7 categories)",
    languageLabel: "🌐 Display Language",
    audioVolume: "🎵 Audio Volume",
    bgm: "Background Music (BGM)",
    sfx: "Sound Effects (SFX)",
    shortcutsTitle: "⌨️ Keyboard Shortcuts",
    quitDesktop: "Quit Game",
    shortcuts: [
      ["SPACE", "Buzz in (Buzzer mode)"],
      ["1 ~ 6", "Choose an answer in multiple-choice puzzles"],
      ["W", "Turn glass board notes on / off"],
      ["H", "Show / hide your hint"],
      ["Enter", "Go to the next round from the solution"],
      ["M / V", "Mute / unmute mic (M) · push to talk (hold V)"],
      ["Esc", "Close windows and notes / leave the match"],
    ],
  },
  ja: {
    rulesGuide: "ルール図鑑",
    settingsShortcuts: "設定・操作",
    closeEsc: "閉じる (Esc)",
    multiplayer: "マルチプレイ",
    singleplayer: "シングルプレイ",
    nameLabel: "名前",
    nicknamePlaceholder: "ニックネーム入力",
    nicknameRequired: "⚠️ 先にニックネームを入力してください！",
    guideModalTitle: "📖 ルール図鑑 (18種パズル・4種1対1デスマッチ)",
    settingsModalTitle: "⚙️ 設定・ショートカット",
    duelSectionTitle: "⚔️ 1対1 デスマッチ 4種",
    puzzleSectionTitle: "🧩 頭脳パズル 18種 (7分野)",
    languageLabel: "🌐 表示言語 (Language)",
    audioVolume: "🎵 オーディオ音量",
    bgm: "BGM",
    sfx: "効果音 (SFX)",
    shortcutsTitle: "⌨️ キーボード操作",
    quitDesktop: "ゲーム終了",
    shortcuts: [
      ["SPACE", "早押しモードでブザーを押す"],
      ["1 ~ 6", "選択問題の選択肢を即決定"],
      ["W", "ガラス黒板メモ ON / OFF"],
      ["H", "個人ヒント表示 / 切替"],
      ["Enter", "解説画面から次のラウンドへ進む"],
      ["M / V", "マイクミュート切替 (M) / プッシュトゥトーク (V長押し)"],
      ["Esc", "ウィンドウ・メモを閉じる / 試合中断確認"],
    ],
  },
};
