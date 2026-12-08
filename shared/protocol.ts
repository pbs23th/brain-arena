import type {
  Difficulty,
  PublicPuzzle,
  PuzzleCategory,
  PuzzleSubmission,
  PuzzleType,
} from "./puzzles/types";

export type ScoringMode = "race" | "buzzer";

export type RoomPhase = "lobby" | "playing" | "reveal" | "finished";

export interface RoomSettings {
  scoringMode: ScoringMode;
  totalRounds: number;
  roundTimeSec: number;
  difficulty: Difficulty;
  enabledCategories: PuzzleCategory[];
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatarColor: string;
  score: number;
  connected: boolean;
  isHost: boolean;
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
  roundStartedAt?: number;
  roundEndsAt?: number;
  graceEndsAt?: number;
  activeBuzz?: ActiveBuzz | null;
  puzzle?: PublicPuzzle | null;
  hintRevealed?: boolean;
  reveal?: RoundRevealInfo | null;
  chat: ChatMessage[];
  serverTime: number;
}

// ---------- Client -> Server WS Messages ----------
export type ClientMessage =
  | { type: "join"; playerId: string; name: string }
  | { type: "chat"; text: string }
  | { type: "update_settings"; settings: Partial<RoomSettings> }
  | { type: "start_game" }
  | { type: "buzz" }
  | { type: "submit_answer"; submission: PuzzleSubmission }
  | { type: "request_hint" }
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
  scoringMode: "race",
  totalRounds: 7,
  roundTimeSec: 60,
  difficulty: "normal",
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

export interface RoomInfoResponse {
  exists: boolean;
  roomCode: string;
  phase?: RoomPhase;
  playerCount?: number;
}

export type SelectedTypes = PuzzleType[];
