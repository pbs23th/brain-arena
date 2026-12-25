import { IS_PORTAL } from "../platform/env";
import { useEffect, useState } from "react";
import type { DuelGameType } from "../../shared/duel/types";
import type { PuzzleCategory, PuzzleType } from "../../shared/puzzles/types";

export type Locale = "ko" | "en" | "ja";

export const LOCALE_LABELS: Record<Locale, string> = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
};

const STORAGE_KEY = "brain_arena_locale";

let currentLocale: Locale = (() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "ko" || saved === "en" || saved === "ja") return saved;
  } catch {
    // ignore
  }
  return IS_PORTAL ? "en" : "ko";
})();

const listeners = new Set<(loc: Locale) => void>();

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(next: Locale): void {
  if (currentLocale === next) return;
  currentLocale = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  } catch {
    // ignore
  }
  listeners.forEach((fn) => fn(next));
}

export function useI18n() {
  const [locale, setLocState] = useState<Locale>(currentLocale);

  useEffect(() => {
    const fn = (l: Locale) => setLocState(l);
    listeners.add(fn);
    if (typeof document !== "undefined") {
      document.documentElement.lang = currentLocale;
    }
    return () => {
      listeners.delete(fn);
    };
  }, []);

  return {
    locale,
    setLocale,
    t: UI_STRINGS[locale],
    categoryLabel: (cat: PuzzleCategory) => CATEGORY_I18N[locale][cat],
    puzzleTitle: (type: PuzzleType) => PUZZLE_TITLE_I18N[locale][type],
    duelTitle: (game: DuelGameType) => DUEL_TITLE_I18N[locale][game],
  };
}

interface UiDict {
  rulesGuide: string;
  settingsShortcuts: string;
  closeEsc: string;
  multiplayer: string;
  singleplayer: string;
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
    nicknamePlaceholder: "닉네임 입력",
    nicknameRequired: "⚠️ 먼저 닉네임을 입력해 주세요!",
    guideModalTitle: "📖 규칙 도감 (18종 퍼즐 · 4종 1:1 데스매치)",
    settingsModalTitle: "⚙️ 설정 & PC 단축키",
    duelSectionTitle: "⚔️ 1:1 데스매치 4종",
    puzzleSectionTitle: "🧩 두뇌 퍼즐 18종 (7개 분야)",
    languageLabel: "🌐 표시 언어 (Language)",
    audioVolume: "🎵 오디오 볼륨",
    bgm: "배경음악 (BGM)",
    sfx: "효과음 (SFX)",
    shortcutsTitle: "⌨️ Steam PC 키보드 단축키",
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
    nicknamePlaceholder: "Enter Nickname",
    nicknameRequired: "⚠️ Please enter a nickname first!",
    guideModalTitle: "📖 Rulebook (18 Puzzles · 4 1v1 Deathmatches)",
    settingsModalTitle: "⚙️ Settings & PC Shortcuts",
    duelSectionTitle: "⚔️ 4 1v1 Deathmatches",
    puzzleSectionTitle: "🧩 18 Non-Verbal Brain Puzzles (7 Categories)",
    languageLabel: "🌐 Display Language",
    audioVolume: "🎵 Audio Volume",
    bgm: "Background Music (BGM)",
    sfx: "Sound Effects (SFX)",
    shortcutsTitle: "⌨️ Steam PC Keyboard Shortcuts",
    quitDesktop: "Quit Game",
    shortcuts: [
      ["SPACE", "Buzz in during Buzzer mode"],
      ["1 ~ 6", "Quick-pick multiple choice answers"],
      ["W", "Toggle Glass Whiteboard overlay"],
      ["H", "Open / toggle personal hint"],
      ["Enter", "Advance to next round on Reveal screen"],
      ["M / V", "Toggle mic mute (M) / Push-to-Talk (Hold V)"],
      ["Esc", "Close modals & whiteboard / Quit match prompt"],
    ],
  },
  ja: {
    rulesGuide: "ルール図鑑",
    settingsShortcuts: "設定・操作",
    closeEsc: "閉じる (Esc)",
    multiplayer: "マルチプレイ",
    singleplayer: "シングルプレイ",
    nicknamePlaceholder: "ニックネーム入力",
    nicknameRequired: "⚠️ 先にニックネームを入力してください！",
    guideModalTitle: "📖 ルール図鑑 (18種パズル・4種1対1デスマッチ)",
    settingsModalTitle: "⚙️ 設定 & PCショートカット",
    duelSectionTitle: "⚔️ 1対1 デスマッチ 4種",
    puzzleSectionTitle: "🧩 頭脳パズル 18種 (7分野)",
    languageLabel: "🌐 表示言語 (Language)",
    audioVolume: "🎵 オーディオ音量",
    bgm: "BGM",
    sfx: "効果音 (SFX)",
    shortcutsTitle: "⌨️ Steam PC キーボード操作",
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

const CATEGORY_I18N: Record<Locale, Record<PuzzleCategory, string>> = {
  ko: {
    matchstick: "성냥개비",
    math: "수리·연산",
    spatial: "도형·공간",
    grid: "격자·논리",
    survival: "서바이벌 보드",
    physics: "물리·도구",
    cipher: "비언어 암호",
  },
  en: {
    matchstick: "Matchsticks",
    math: "Arithmetic",
    spatial: "Spatial & 3D",
    grid: "Grid Logic",
    survival: "Survival Board",
    physics: "Scales & Balance",
    cipher: "Non-Verbal Cipher",
  },
  ja: {
    matchstick: "マッチ棒",
    math: "数理・計算",
    spatial: "図形・空間",
    grid: "グリッド論理",
    survival: "サバイバル盤",
    physics: "天秤・物理",
    cipher: "非言語暗号",
  },
};

const PUZZLE_TITLE_I18N: Record<Locale, Record<PuzzleType, string>> = {
  ko: {
    matchstick_eq: "성냥개비 숫자·수식",
    matchstick_shape: "성냥개비 정사각형",
    make_target: "타겟 수식 만들기",
    countdown_numbers: "카운트다운 넘버스",
    blind_equation: "블라인드 수식",
    equation_pyramid: "수식 피라미드",
    mensa_matrix: "3×3 패턴 매트릭스",
    dice_net: "3D 주사위 추리",
    pixel_number: "픽셀 넘버 (XOR)",
    lights_out: "라이츠 아웃",
    logic_maze: "순환 컬러 미로",
    memory_maze: "기억의 미로",
    ten_made: "텐 메이드 (10 만들기)",
    gyul_hap: "결! 합!",
    hexagon_sum: "육각 수식 보드",
    same_number_board: "수식 길찾기",
    balance_scale: "양팔 저울 추론",
    cipher: "비언어 암호 해독",
  },
  en: {
    matchstick_eq: "Matchstick Equations",
    matchstick_shape: "Matchstick Squares",
    make_target: "Target Equation",
    countdown_numbers: "Countdown Numbers",
    blind_equation: "Blind Equation",
    equation_pyramid: "Equation Pyramid",
    mensa_matrix: "3×3 Pattern Matrix",
    dice_net: "3D Cube Deduction",
    pixel_number: "Pixel Number (XOR)",
    lights_out: "Lights Out",
    logic_maze: "Cyclic Color Maze",
    memory_maze: "Memory Maze",
    ten_made: "Ten Made (Rectangles)",
    gyul_hap: "Set Trio (Gyul! Hap!)",
    hexagon_sum: "Hexagon Equation",
    same_number_board: "Equation Path",
    balance_scale: "Balance Scale Logic",
    cipher: "Non-Verbal Cipher",
  },
  ja: {
    matchstick_eq: "マッチ棒数式",
    matchstick_shape: "マッチ棒正方形",
    make_target: "ターゲット数式",
    countdown_numbers: "カウントダウン数字",
    blind_equation: "ブラインド数式",
    equation_pyramid: "数式ピラミッド",
    mensa_matrix: "3×3 パターン行列",
    dice_net: "3D サイコロ推理",
    pixel_number: "ピクセル数字 (XOR)",
    lights_out: "ライツアウト",
    logic_maze: "循環カラー迷路",
    memory_maze: "記憶の迷路",
    ten_made: "テンメイド (合計10)",
    gyul_hap: "ギョル！ハプ！",
    hexagon_sum: "六角数式ボード",
    same_number_board: "数式ルート探索",
    balance_scale: "天秤推理",
    cipher: "非言語暗号解読",
  },
};

const DUEL_TITLE_I18N: Record<Locale, Record<DuelGameType, string>> = {
  ko: {
    black_white: "흑과 백",
    wall_go: "벽바둑 (Wall Go)",
    blind_omok: "블라인드 오목",
    monorail: "모노레일",
  },
  en: {
    black_white: "Black & White",
    wall_go: "Wall Go",
    blind_omok: "Blind Five-in-a-Row",
    monorail: "Monorail Loop",
  },
  ja: {
    black_white: "黒と白",
    wall_go: "壁囲碁 (Wall Go)",
    blind_omok: "ブラインド五目並べ",
    monorail: "モノレール",
  },
};
