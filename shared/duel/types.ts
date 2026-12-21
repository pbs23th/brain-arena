export type DuelGameType = "black_white" | "wall_go" | "blind_omok" | "monorail";

export type DuelGameChoice = DuelGameType | "random_deathmatch" | "speed_puzzles";

export interface DuelPlayerRef {
  id: string;
  name: string;
  color: string;
}

export interface DuelBaseState {
  gameType: DuelGameType;
  players: [DuelPlayerRef, DuelPlayerRef]; // index 0 = P1, index 1 = P2
  turnIndex: 0 | 1;
  turnStartedAt: number;
  turnEndsAt: number;
  winnerIndex: 0 | 1 | "draw" | null;
  winReason?: string;
  lastMessage: string;
  /** Consecutive turn timeouts per player (auto-forfeit on 2nd consecutive timeout) */
  consecutiveTimeouts?: [number, number];
  /** Unintentional disconnect 30s grace forfeit tracking */
  disconnectedPlayerId?: string | null;
  disconnectForfeitAt?: number | null;
}

// ---------- 1. 흑과 백 (Black & White · The Genius) ----------
export type TileShade = "black" | "white"; // even = black, odd = white

export interface BlackWhiteRoundRecord {
  round: number;
  leadIndex: 0 | 1;
  shades: [TileShade, TileShade];
  /** Actual numbers only revealed in finished state */
  numbers?: [number, number];
  winnerIndex: 0 | 1 | "draw";
}

export interface BlackWhiteServerState extends DuelBaseState {
  gameType: "black_white";
  round: number; // 1..9
  leadIndex: 0 | 1;
  /** Remaining tile numbers (0..8) for each player */
  hands: [number[], number[]];
  /** Scores (round wins) */
  scores: [number, number];
  /** Tile selected for current round (secret until match end; shade shown to opponent once submitted) */
  currentPicks: [number | null, number | null];
  /** Brief round result pause before next round */
  roundResultUntil?: number;
  history: BlackWhiteRoundRecord[];
}

export interface BlackWhitePublicState extends DuelBaseState {
  gameType: "black_white";
  round: number;
  leadIndex: 0 | 1;
  /** Viewer's own remaining exact tile numbers (empty for spectator) */
  myHand: number[];
  /** Remaining tile counts by shade for each player: [blackCount, whiteCount] */
  remainingShades: [[number, number], [number, number]];
  scores: [number, number];
  /** Current round submitted shade (null if not yet picked) */
  submittedShades: [TileShade | null, TileShade | null];
  /** Viewer's own picked exact number this round (if picked) */
  myCurrentPick: number | null;
  /** Populated ONLY for spectators when Broadcast Spectator Mode is enabled */
  spectatorHands?: [number[], number[]];
  spectatorPicks?: [number | null, number | null];
  roundResultUntil?: number;
  history: BlackWhiteRoundRecord[];
}

// ---------- 2. 벽바둑 (Wall Go · The Devil's Plan S2) ----------
export type WallDir = "N" | "S" | "E" | "W";

export interface WallGoPiece {
  id: string;
  owner: 0 | 1;
  r: number;
  c: number;
}

export interface WallGoState extends DuelBaseState {
  gameType: "wall_go";
  size: number; // 7
  subPhase: "place" | "move" | "wall" | "finished";
  pieces: WallGoPiece[];
  /** Horizontal walls between (r,c) and (r+1,c): (size-1) x size */
  hWalls: boolean[][];
  /** Vertical walls between (r,c) and (r,c+1): size x (size-1) */
  vWalls: boolean[][];
  /** Currently moved piece waiting for wall placement */
  activePieceId: string | null;
  /** Final territory cell ownership (0, 1, or -1 neutral) calculated on finish */
  territoryMap?: number[][];
  scores: [number, number];
  /** Placed wall count (capped at MAX_WALL_GO_WALLS to prevent infinite stalling) */
  wallsPlaced?: number;
  maxWalls?: number;
}

// ---------- 3. 블라인드 오목 (Blind Omok · The Devil's Plan S1) ----------
export interface BlindOmokServerState extends DuelBaseState {
  gameType: "blind_omok";
  size: number; // 9
  /** -1 = empty, 0 = P1 (Black), 1 = P2 (White) */
  board: number[][];
  moveCount: number;
  /** Cells permanently revealed because someone bumped into an occupied hidden cell */
  revealedCells: Array<{ r: number; c: number; owner: 0 | 1 }>;
  /** Most recent stone briefly visible for 2.2s */
  lastPlacement: { r: number; c: number; owner: 0 | 1; visibleUntil: number } | null;
  /** Last foul highlight */
  lastFoul: { r: number; c: number; by: 0 | 1; at: number } | null;
  winningLine?: Array<{ r: number; c: number }>;
}

export interface BlindOmokPublicState extends DuelBaseState {
  gameType: "blind_omok";
  size: number;
  moveCount: number;
  /** Only populated with revealedCells (+ lastPlacement while visible, or full board on finish) */
  visibleBoard: number[][];
  revealedCells: Array<{ r: number; c: number; owner: 0 | 1 }>;
  lastPlacement: { r: number; c: number; owner: 0 | 1; visibleUntil: number } | null;
  lastFoul: { r: number; c: number; by: 0 | 1; at: number } | null;
  winningLine?: Array<{ r: number; c: number }>;
}

// ---------- 4. 모노레일 (Monorail · The Genius) ----------
export type TrackKind = "H" | "V" | "NE" | "NW" | "SE" | "SW";

export interface TrackPlacement {
  r: number;
  c: number;
  kind: TrackKind;
}

export interface MonorailState extends DuelBaseState {
  gameType: "monorail";
  size: number; // 7
  /** null = empty, TrackKind = placed track */
  board: (TrackKind | null)[][];
  remainingTiles: number; // starts at 14 (16 total with 2 initial)
  subPhase: "play" | "challenge_impossible" | "finished";
  /** Player who declared impossible */
  challengerIndex: 0 | 1 | null;
  /** Recent placed coordinates (for highlight) */
  lastTurnTiles: TrackPlacement[];
}

export type DuelServerState =
  | BlackWhiteServerState
  | WallGoState
  | BlindOmokServerState
  | MonorailState;

export type PublicDuelState =
  | BlackWhitePublicState
  | WallGoState
  | BlindOmokPublicState
  | MonorailState;

// ---------- Client -> Server Duel Actions ----------
export type DuelAction =
  | { kind: "bw_pick"; value: number }
  | { kind: "wg_place"; r: number; c: number }
  | { kind: "wg_move"; pieceId: string; toR: number; toC: number }
  | { kind: "wg_wall"; dir: WallDir }
  | { kind: "omok_place"; r: number; c: number }
  | { kind: "mono_commit"; placements: TrackPlacement[] }
  | { kind: "mono_declare_impossible" }
  | { kind: "mono_concede" }
  | { kind: "resign" };

export const DUEL_GAME_METAS: Record<
  DuelGameType,
  { title: string; subtitle: string; source: string; shortRule: string }
> = {
  black_white: {
    title: "흑과 백",
    subtitle: "0~8 타일 색깔만 보고 겨루는 9라운드 심리전",
    source: "심리 전략전",
    shortRule: "짝수=흑(검정), 홀수=백(하양). 선공이 낸 색깔만 보고 숫자를 추리해 더 큰 숫자로 이기세요! 5승 선취.",
  },
  wall_go: {
    title: "벽바둑 (Wall Go)",
    subtitle: "말 이동 + 벽 세우기로 닫힌 영토 넓이 대결",
    source: "영역 전략전",
    shortRule: "말 2개씩 배치 후, 매 턴 말을 0~2칸 이동하고 도착 칸의 한 변에 벽을 세웁니다. 서로 완전히 분리되면 넓은 영토가 승리!",
  },
  blind_omok: {
    title: "블라인드 오목",
    subtitle: "착수 후 사라지는 돌을 기억하는 9×9 기억력 오목",
    source: "기억 수싸움",
    shortRule: "돌을 두면 1.6초 뒤 보이지 않게 됩니다. 숨겨진 돌을 누르면 공개되며 턴이 넘어갑니다. 흑(선공) 3-3 금수, 5목 완성 시 승리!",
  },
  monorail: {
    title: "모노레일",
    subtitle: "선로 16개를 모두 연결해 순환선을 완성하는 두뇌전",
    source: "경로 추리전",
    shortRule: "매 턴 일직선 연속으로 선로 1~3개를 이어 놓아 16개 선로 전체로 닫힌 순환선을 완성하면 승리! 불가능해 보이면 '불가능 선언'으로 반박을 요구하세요.",
  },
};
