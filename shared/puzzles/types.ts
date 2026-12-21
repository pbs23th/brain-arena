export type Difficulty = "easy" | "normal" | "hard";

export type PuzzleCategory =
  | "matchstick"
  | "math"
  | "spatial"
  | "grid"
  | "survival"
  | "physics"
  | "cipher";

export type PuzzleType =
  | "matchstick_eq"
  | "matchstick_shape"
  | "make_target"
  | "countdown_numbers"
  | "blind_equation"
  | "equation_pyramid"
  | "mensa_matrix"
  | "dice_net"
  | "pixel_number"
  | "lights_out"
  | "logic_maze"
  | "memory_maze"
  | "ten_made"
  | "gyul_hap"
  | "hexagon_sum"
  | "same_number_board"
  | "balance_scale"
  | "cipher";

export interface PuzzleMeta {
  type: PuzzleType;
  category: PuzzleCategory;
  categoryLabel: string;
  title: string;
  shortDesc: string;
  inputKind: "interactive" | "text" | "choice";
}

export const CATEGORY_LABELS: Record<PuzzleCategory, string> = {
  matchstick: "성냥개비",
  math: "수리·연산",
  spatial: "도형·공간",
  grid: "격자·논리",
  survival: "서바이벌 보드",
  physics: "물리·도구",
  cipher: "비언어 암호",
};

export const PUZZLE_METAS: Record<PuzzleType, PuzzleMeta> = {
  matchstick_eq: {
    type: "matchstick_eq",
    category: "matchstick",
    categoryLabel: CATEGORY_LABELS.matchstick,
    title: "성냥개비 숫자·수식",
    shortDesc: "성냥개비를 옮겨 등식·목표값·최대수를 만드세요",
    inputKind: "interactive",
  },
  matchstick_shape: {
    type: "matchstick_shape",
    category: "matchstick",
    categoryLabel: CATEGORY_LABELS.matchstick,
    title: "성냥개비 정사각형",
    shortDesc: "성냥개비를 옮겨 남는 막대 없이 정사각형을 만드세요",
    inputKind: "interactive",
  },
  make_target: {
    type: "make_target",
    category: "math",
    categoryLabel: CATEGORY_LABELS.math,
    title: "타겟 수식 만들기",
    shortDesc: "숫자 카드를 모두 1번씩 사용해 목표 숫자를 만드세요",
    inputKind: "interactive",
  },
  countdown_numbers: {
    type: "countdown_numbers",
    category: "math",
    categoryLabel: CATEGORY_LABELS.math,
    title: "카운트다운 넘버스",
    shortDesc: "6장 카드 중 원하는 카드를 조합해 3자리 목표 숫자를 만드세요",
    inputKind: "interactive",
  },
  blind_equation: {
    type: "blind_equation",
    category: "math",
    categoryLabel: CATEGORY_LABELS.math,
    title: "블라인드 수식",
    shortDesc: "가려진 숫자와 연산 기호를 연립 결과로 역추론하세요",
    inputKind: "text",
  },
  equation_pyramid: {
    type: "equation_pyramid",
    category: "math",
    categoryLabel: CATEGORY_LABELS.math,
    title: "수식 피라미드",
    shortDesc: "피라미드에서 인접한 숫자·기호 타일을 연결해 목표 숫자를 만드세요",
    inputKind: "interactive",
  },
  mensa_matrix: {
    type: "mensa_matrix",
    category: "spatial",
    categoryLabel: CATEGORY_LABELS.spatial,
    title: "3×3 패턴 매트릭스",
    shortDesc: "행과 열의 패턴 연산·회전 규칙을 파악해 빈칸을 채우세요",
    inputKind: "choice",
  },
  dice_net: {
    type: "dice_net",
    category: "spatial",
    categoryLabel: CATEGORY_LABELS.spatial,
    title: "3D 주사위 추리",
    shortDesc: "전개도를 3D로 접거나 굴려 올바른 주사위 면을 찾으세요",
    inputKind: "choice",
  },
  pixel_number: {
    type: "pixel_number",
    category: "spatial",
    categoryLabel: CATEGORY_LABELS.spatial,
    title: "픽셀 넘버 (XOR)",
    shortDesc: "두 픽셀 패턴을 겹쳤을 때(XOR) 나타나는 숨겨진 두 자리 숫자를 읽으세요",
    inputKind: "text",
  },
  lights_out: {
    type: "lights_out",
    category: "grid",
    categoryLabel: CATEGORY_LABELS.grid,
    title: "전구 스위치 (Lights Out)",
    shortDesc: "제한 횟수 안에 스위치를 눌러 모든 전구를 켜세요",
    inputKind: "interactive",
  },
  logic_maze: {
    type: "logic_maze",
    category: "grid",
    categoryLabel: CATEGORY_LABELS.grid,
    title: "숫자 점프 · 4색 미로",
    shortDesc: "숫자 점프 또는 4색 순환 규칙을 지켜 도착점에 도달하세요",
    inputKind: "interactive",
  },
  memory_maze: {
    type: "memory_maze",
    category: "grid",
    categoryLabel: CATEGORY_LABELS.grid,
    title: "기억의 미로",
    shortDesc: "5초간 벽 위치를 암기한 뒤 보이지 않는 미로를 탈출하세요",
    inputKind: "interactive",
  },
  ten_made: {
    type: "ten_made",
    category: "grid",
    categoryLabel: CATEGORY_LABELS.grid,
    title: "텐메이드 (Ten Made)",
    shortDesc: "숫자 격자에서 합이 정확히 10이 되는 직사각형 영역을 찾아내세요",
    inputKind: "interactive",
  },
  gyul_hap: {
    type: "gyul_hap",
    category: "survival",
    categoryLabel: CATEGORY_LABELS.survival,
    title: "결! 합! (Gyul! Hap!)",
    shortDesc: "3속성이 모두 같거나 다른 3장(합!)을 찾거나, 없으면 결!을 외치세요",
    inputKind: "interactive",
  },
  hexagon_sum: {
    type: "hexagon_sum",
    category: "survival",
    categoryLabel: CATEGORY_LABELS.survival,
    title: "헥사곤 (Hexagon)",
    shortDesc: "육각형 보드에서 일직선 3칸의 합이 목표 숫자가 되는 조합을 찾으세요",
    inputKind: "interactive",
  },
  same_number_board: {
    type: "same_number_board",
    category: "survival",
    categoryLabel: CATEGORY_LABELS.survival,
    title: "같은 숫자 찾기 (4×4)",
    shortDesc: "4×4 숫자·연산자 보드에서 인접 타일을 이어 목표 숫자를 완성하세요",
    inputKind: "interactive",
  },
  balance_scale: {
    type: "balance_scale",
    category: "physics",
    categoryLabel: CATEGORY_LABELS.physics,
    title: "양팔저울 무게 추리",
    shortDesc: "저울의 균형을 분석해 물음표의 무게를 구하세요",
    inputKind: "text",
  },
  cipher: {
    type: "cipher",
    category: "cipher",
    categoryLabel: CATEGORY_LABELS.cipher,
    title: "비언어 암호·코드",
    shortDesc: "숫자 야구·기호 금고·도트 이진수 코드를 해독하세요",
    inputKind: "text",
  },
};

export const ALL_PUZZLE_TYPES = Object.keys(PUZZLE_METAS) as PuzzleType[];
export const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as PuzzleCategory[];

// ---------- Specific Puzzle Payloads ----------

export interface MatchstickSlot {
  kind: "digit" | "op";
  mask: number;
  optionalEmpty?: boolean;
}

export type MatchstickSubmode = "equation" | "expr_target" | "max_num" | "min_num";

export interface MatchstickData {
  type: "matchstick_eq";
  submode: MatchstickSubmode;
  slots: MatchstickSlot[];
  equalsAfterIndex: number;
  movesAllowed: number;
  targetValue?: number;
}

export interface MatchstickShapeData {
  type: "matchstick_shape";
  gridSize: number;
  initialEdges: boolean[];
  movesAllowed: number;
  targetSquares: number;
  startSquares: number;
}

export interface MakeTargetData {
  type: "make_target";
  numbers: number[];
  target: number;
}

export interface CountdownNumbersData {
  type: "countdown_numbers";
  numbers: number[]; // 6 cards
  target: number; // 101..999
}

export interface BlindEquationRow {
  tokens: string[]; // e.g. ["A", "?", "B", "=", "19"]
}

export interface BlindEquationData {
  type: "blind_equation";
  rows: BlindEquationRow[];
  questionLabel: string; // e.g. "★ = ?"
  legendNote: string;
}

export interface PyramidTile {
  id: number;
  row: number;
  col: number;
  kind: "num" | "op";
  value: string; // "1".."9" or "+", "-", "×"
}

export interface EquationPyramidData {
  type: "equation_pyramid";
  rows: number; // 5 rows: 0(num), 1(op), 2(num), 3(op), 4(num) -> 15 tiles
  tiles: PyramidTile[];
  target: number;
  chainLength: number; // 5 (num-op-num-op-num)
}

export type MensaShape = "circle" | "square" | "triangle" | "diamond" | "cross" | "pentagon";

export interface MensaCell {
  shape: MensaShape;
  rotation: number;
  fill: "solid" | "outline" | "striped";
  count: number;
  color: string;
  dotPos?: number;
}

export interface MensaMatrixData {
  type: "mensa_matrix";
  subkind: "pattern_logic" | "multi_attr";
  grid?: MensaCell[];
  options?: MensaCell[];
  patternGrid?: number[];
  patternOptions?: number[];
  patternColor?: string;
}

export interface DiceNetCell {
  r: number;
  c: number;
  label: string;
  color: string;
}

export interface DiceCubeChoice {
  id: string;
  top: string;
  front: string;
  right: string;
  topColor: string;
  frontColor: string;
  rightColor: string;
}

export interface DiceNetData {
  type: "dice_net";
  subkind: "match_3d" | "roll_path";
  cells: DiceNetCell[];
  cubeChoices?: DiceCubeChoice[];
  rollStartTop?: string;
  rollStartFront?: string;
  rollMoves?: Array<"U" | "D" | "L" | "R">;
  rollChoices?: string[];
}

export interface PixelNumberData {
  type: "pixel_number";
  /** Two 5x5 pairs -> tens digit = maskA1 ^ maskB1, ones digit = maskA2 ^ maskB2 */
  leftA: number;
  leftB: number;
  rightA: number;
  rightB: number;
  /** Seconds to memorize before hiding (0 = stay visible for pure mental XOR) */
  memorizeSec: number;
}

export interface LightsOutData {
  type: "lights_out";
  size: number;
  initial: boolean[];
  parMoves: number;
  maxMoves: number;
}

export interface LogicMazeData {
  type: "logic_maze";
  rows: number;
  cols: number;
  ruleKind: "number_jump" | "color_cycle4";
  ruleDesc: string;
  cells: number[];
  start: [number, number];
  end: [number, number];
  maxSteps: number;
  minSteps: number;
}

export interface MemoryMazeData {
  type: "memory_maze";
  rows: number;
  cols: number;
  /** true = wall, false = open path */
  walls: boolean[];
  start: [number, number];
  end: [number, number];
  memorizeSec: number;
  minSteps: number;
}

export interface TenMadeData {
  type: "ten_made";
  rows: number;
  cols: number;
  cells: number[]; // digits 1..9
  requiredRects: number; // 2, 3, or 4 non-overlapping sum=10 rectangles
}

export interface GyulHapCard {
  index: number; // 0..8
  shape: 0 | 1 | 2; // 0: circle, 1: triangle, 2: square
  color: 0 | 1 | 2; // 0: cyan, 1: amber, 2: rose
  bg: 0 | 1 | 2; // 0: dark, 1: slate, 2: light
}

export interface GyulHapData {
  type: "gyul_hap";
  cards: GyulHapCard[]; // 9 cards
}

export interface HexCell {
  id: number;
  q: number; // axial q (-2..2)
  r: number; // axial r (-2..2)
  value: number;
}

export interface HexagonSumData {
  type: "hexagon_sum";
  cells: HexCell[]; // 19 cells
  target: number;
}

export interface SameNumberCell {
  r: number;
  c: number;
  kind: "num" | "op";
  value: string;
}

export interface SameNumberBoardData {
  type: "same_number_board";
  size: number; // 4
  cells: SameNumberCell[]; // 16 cells (checkerboard num/op)
  target: number;
  pathLength: number; // 5 (num-op-num-op-num)
}

export interface ScaleEquation {
  left: Array<{ item: string; count: number }>;
  rightItems?: Array<{ item: string; count: number }>;
  rightWeight?: number;
}

export interface BalanceScaleData {
  type: "balance_scale";
  items: Array<{ id: string; label: string; color: string; shape: "circle" | "square" | "triangle" | "star" }>;
  scales: ScaleEquation[];
  questionItems: Array<{ item: string; count: number }>;
}

export interface CipherData {
  type: "cipher";
  subkind: "baseball" | "symbol_code" | "binary_dots";
  prompt: string;
  clues: Array<{ raw: string; encoded: string }>;
  targetRaw: string;
  answerHint: string;
}

export type PuzzlePayload =
  | MatchstickData
  | MatchstickShapeData
  | MakeTargetData
  | CountdownNumbersData
  | BlindEquationData
  | EquationPyramidData
  | MensaMatrixData
  | DiceNetData
  | PixelNumberData
  | LightsOutData
  | LogicMazeData
  | MemoryMazeData
  | TenMadeData
  | GyulHapData
  | HexagonSumData
  | SameNumberBoardData
  | BalanceScaleData
  | CipherData;

export interface PuzzleInstance {
  id: string;
  type: PuzzleType;
  category: PuzzleCategory;
  difficulty: Difficulty;
  title: string;
  instruction: string;
  hint: string;
  payload: PuzzlePayload;
  secret: {
    sampleAnswer: string;
    solutionText: string;
    canonical?: unknown;
  };
}

export type PublicPuzzle = Omit<PuzzleInstance, "secret">;

export interface TenMadeRect {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface PuzzleSubmission {
  text?: string;
  choice?: string | number;
  matchstickMasks?: number[];
  matchstickEdges?: boolean[];
  lightsClicks?: number[];
  mazePath?: Array<[number, number]>;
  /** Gyul! Hap!: either gyul: true, or 3 card indices */
  gyul?: boolean;
  selectedIndices?: number[];
  /** Ten Made: list of non-overlapping sum=10 rectangles */
  tenMadeRects?: TenMadeRect[];
}

export interface VerificationResult {
  correct: boolean;
  reason?: string;
  normalizedDisplay?: string;
}

export function stripPuzzleSecrets(puzzle: PuzzleInstance, includeHint = true): PublicPuzzle {
  const { secret: _secret, ...pub } = puzzle;
  return includeHint ? pub : { ...pub, hint: "" };
}
