import type { DuelAction, DuelGameChoice, PublicDuelState } from "./duel/types";
import type {
  Difficulty,
  PublicPuzzle,
  PuzzleCategory,
  PuzzleSubmission,
  PuzzleType,
} from "./puzzles/types";

/** CrazyGames usernames are 6-20 characters */
export const MAX_NAME_LENGTH = 20;

export type ScoringMode = "race" | "buzzer";

export type MatchFormat = "ffa" | "team" | "duel";

export type TeamId = "red" | "blue";

export type RoomVisibility = "private" | "public";

export type MidGameJoinPolicy = "spectator" | "deny" | "play";

export type RoomPhase = "lobby" | "playing" | "reveal" | "finished";

export interface RoomSettings {
  matchFormat: MatchFormat;
  duelGame: DuelGameChoice;
  scoringMode: ScoringMode;
  totalRounds: number;
  roundTimeSec: number;
  difficulty: Difficulty;
  enabledCategories: PuzzleCategory[];
  /** Private rooms only joinable via invite code; public rooms appear in waiting-room list */
  visibility?: RoomVisibility;
  /** Policy for brand-new players joining after a match has already started */
  midGameJoin?: MidGameJoinPolicy;
  /** Broadcast Spectator Mode for 1v1 duels: reveals hidden duel info to spectators & isolates their chat/voice */
  broadcastSpectator?: boolean;
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatarColor: string;
  portrait?: number;
  score: number;
  connected: boolean;
  isHost: boolean;
  /** Team assignment for team match mode */
  team?: TeamId;
  /** Spectator flag (3rd+ players in 1v1 duel mode) */
  spectator?: boolean;
  /** Solved order in current round (1 = first, etc.) */
  solvedRank?: number;
  solvedTimeMs?: number;
  /** Locked out for remainder of round (e.g. failed buzzer) */
  lockedOut?: boolean;
  /** Cooldown timestamp ms (race mode wrong answer penalty) */
  cooldownUntil?: number;
  /** Whether player is currently connected to room voice chat */
  voiceJoined?: boolean;
  /** Whether player's microphone is muted in voice chat */
  voiceMuted?: boolean;
}

export type VoiceSignalPayload =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | {
      kind: "ice";
      candidate: {
        candidate: string;
        sdpMid?: string | null;
        sdpMLineIndex?: number | null;
      };
    };

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  kind: "user" | "system" | "highlight";
  channel?: "all" | "team" | "spectator";
  team?: TeamId;
  timestamp: number;
}

export interface ActiveBuzz {
  playerId: string;
  playerName: string;
  expiresAt: number;
}

export interface RoundRevealInfo {
  sampleAnswer: string;
  solutionText: string;
  canonical?: unknown;
  winners: Array<{
    playerId: string;
    playerName: string;
    rank: number;
    points: number;
    timeMs: number;
    answerDisplay?: string;
  }>;
  nextRoundAt: number;
}

export interface RoomSnapshot {
  roomCode: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: RoomPlayer[];
  roundNumber: number;
  totalRounds: number;
  /** Pre-round 4s curtain-up briefing deadline (board locked until this timestamp) */
  briefingEndsAt?: number;
  /** Score multiplier for 3-act escalating arc (1, 1.5, or 2 on Final Round) */
  roundMultiplier?: number;
  roundStageLabel?: string | null;
  roundStartedAt?: number;
  roundEndsAt?: number;
  graceEndsAt?: number;
  activeBuzz?: ActiveBuzz | null;
  puzzle?: PublicPuzzle | null;
  hintRevealed?: boolean;
  reveal?: RoundRevealInfo | null;
  /** True when host paused the reveal screen countdown to inspect the explanation */
  revealPaused?: boolean;
  /** Selected [P1, P2] pair for 1v1 duel mode when 3+ players are in the room */
  duelPairIds?: [string, string];
  /** Active 1v1 deathmatch state (personalized per viewer to keep secrets hidden) */
  duel?: PublicDuelState | null;
  /** Team total scores in team match mode */
  teamScores?: { red: number; blue: number };
  chat: ChatMessage[];
  serverTime: number;
}

// ---------- Client -> Server WS Messages ----------
export type ClientMessage =
  | { type: "join"; playerId: string; name: string; portrait?: number }
  | { type: "leave" }
  | { type: "transfer_host"; targetPlayerId: string }
  | { type: "kick_player"; targetPlayerId: string }
  | { type: "chat"; text: string; channel?: "all" | "team" }
  | { type: "update_settings"; settings: Partial<RoomSettings> }
  | { type: "set_team"; team: TeamId; targetPlayerId?: string }
  | { type: "balance_teams" }
  | { type: "start_game" }
  | { type: "buzz" }
  | { type: "submit_answer"; submission: PuzzleSubmission }
  | { type: "duel_action"; action: DuelAction }
  | { type: "request_hint" }
  | { type: "toggle_reveal_pause" }
  | { type: "set_duelists"; p1Id: string; p2Id: string }
  | { type: "next_challenger" }
  | { type: "start_finale_duel"; duelGame?: DuelGameChoice }
  | { type: "next_round" }
  | { type: "return_lobby" }
  | { type: "voice_join"; muted: boolean }
  | { type: "voice_leave" }
  | { type: "voice_state"; muted: boolean }
  | { type: "voice_signal"; targetId: string; payload: VoiceSignalPayload }
  | { type: "ping"; t: number };

// ---------- Server -> Client WS Messages ----------
export type ServerMessage =
  | { type: "state"; state: RoomSnapshot }
  | { type: "chat"; message: ChatMessage }
  | { type: "answer_result"; correct: boolean; reason?: string; points?: number; cooldownUntil?: number }
  | { type: "voice_signal"; fromId: string; payload: VoiceSignalPayload }
  | { type: "error"; message: string }
  | { type: "pong"; t: number; serverTime: number };

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  matchFormat: "ffa",
  duelGame: "black_white",
  scoringMode: "race",
  totalRounds: 7,
  roundTimeSec: 60,
  difficulty: "normal",
  visibility: "private",
  midGameJoin: "spectator",
  broadcastSpectator: false,
  enabledCategories: [
    "matchstick",
    "math",
    "spatial",
    "grid",
    "survival",
    "physics",
    "cipher",
  ],
};

export interface RoomCreateResponse {
  roomCode: string;
}

export const MAX_ROOM_PLAYERS = 8;
export const MAX_TEAM_SIZE = 4;

export interface RoomInfoResponse {
  exists: boolean;
  roomCode: string;
  phase?: RoomPhase;
  playerCount?: number;
  maxPlayers?: number;
  /** Ready-made names only, and no chat: the only rooms open to players on Poki */
  safe?: boolean;
}

export type SelectedTypes = PuzzleType[];
