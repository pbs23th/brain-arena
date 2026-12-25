import { generatedNameFor, isGeneratedName } from "../shared/generatedName";
import { MAX_NAME_LENGTH } from "../shared/protocol";
import { renderText, stripTextMarks, txt } from "../shared/text";
import { DurableObject } from "cloudflare:workers";
import {
  ALL_DUEL_GAMES,
  applyDuelAction,
  createDuel,
  DUEL_GAME_METAS,
  handleDuelTimeout,
  projectDuelForViewer,
  type DuelAction,
  type DuelGameChoice,
  type DuelGameType,
  type DuelPlayerRef,
  type DuelServerState,
} from "../shared/duel";
import { randomSeed } from "../shared/prng";
import { getRoundArcSpec } from "../shared/roundArc";
import {
  DEFAULT_ROOM_SETTINGS,
  MAX_ROOM_PLAYERS,
  MAX_TEAM_SIZE,
  type ActiveBuzz,
  type ChatMessage,
  type ClientMessage,
  type MatchFormat,
  type RoomInfoResponse,
  type RoomPhase,
  type RoomPlayer,
  type RoomSettings,
  type RoomSnapshot,
  type RoomVisibility,
  type RoundRevealInfo,
  type ServerMessage,
  type TeamId,
  type VoiceSignalPayload,
} from "../shared/protocol";
import {
  buildRoundQueue,
  generateServerPuzzle,
  PUZZLE_METAS,
  stripPuzzleSecrets,
  verifyPuzzleAnswer,
  type PuzzleInstance,
  type PuzzleSubmission,
  type PuzzleType,
} from "../shared/puzzles";

import type { RoomDirectory } from "./directory";

export interface Env {
  DIRECTORY: DurableObjectNamespace<RoomDirectory>;
  ROOMS: DurableObjectNamespace<BrainRoom>;
  ADMIN_PASSWORD?: string;
}

interface PersistedRoom {
  initialized: boolean;
  /** Made on Poki: ready-made names only, and no chat */
  safe?: boolean;
  roomCode: string;
  creatorId?: string;
  /** Short lobby-only grace window so a host who briefly drops while sharing an invite link keeps host if they return immediately */
  hostGrace?: { playerId: string; expiresAt: number } | null;
  phase: RoomPhase;
  settings: RoomSettings;
  players: RoomPlayer[];
  roundQueue: PuzzleType[];
  roundNumber: number;
  briefingEndsAt?: number;
  roundMultiplier?: number;
  roundStageLabel?: string | null;
  roundStartedAt?: number;
  roundEndsAt?: number;
  graceEndsAt?: number;
  buzzPausedAt?: number;
  activeBuzz: ActiveBuzz | null;
  currentPuzzle: PuzzleInstance | null;
  hintRevealed: boolean;
  /** Player IDs who individually unlocked the hint this round (-25pt on solve) */
  hintUnlockedBy?: string[];
  /** Per-player wrong submission counts in the current round (Race escalating cooldown & choice lockout) */
  roundWrongCounts?: Record<string, number>;
  /** Session-scoped kicked player IDs banned from rejoining this room */
  kickedIds?: string[];
  /** Per-round headcount-normalized cumulative team scores */
  teamNormalizedScores?: { red: number; blue: number };
  /** Team-only bonus pool (e.g., +25 sweep bonus) separated from individual MVP scores */
  teamBonus?: { red: number; blue: number };
  roundWinners: RoundRevealInfo["winners"];
  reveal: RoundRevealInfo | null;
  revealPaused?: boolean;
  revealPausedRemainingMs?: number;
  duel: DuelServerState | null;
  duelPairIds?: [string, string];
  lastDuelFirstId?: string;
  chat: ChatMessage[];
}

const AVATAR_COLORS = [
  "#38bdf8",
  "#f59e0b",
  "#f43f5e",
  "#34d399",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#facc15",
];

const BUZZ_DURATION_CHOICE_MS = 8_000;
const BUZZ_DURATION_TEXT_MS = 12_000;
const BUZZ_DURATION_INTERACTIVE_MS = 15_000;
const BUZZ_FAIL_PENALTY = 20;
const BRIEFING_DURATION_MS = 4_000;
const RACE_GRACE_MIN_MS = 15_000;
const RACE_GRACE_FLOOR_FROM_START_MS = 30_000;
const REVEAL_DURATION_MS = 12_000;
const DUEL_DISCONNECT_FORFEIT_MS = 30_000;
const CHAT_RATE_LIMIT_MS = 1_500;
const RACE_WRONG_COOLDOWNS_MS = [3_000, 6_000, 12_000];
const RACE_WRONG_PENALTY = 15;
const GYUL_FALSE_PENALTY = 25;
const GYUL_FALSE_COOLDOWN_MS = 10_000;
const RACE_CHOICE_MAX_WRONGS = 2;
const HINT_UNLOCK_DELAY_MS = 15_000;
const HINT_COST_POINTS = 25;
const HOST_GRACE_MS = 12_000;

export class BrainRoom extends DurableObject<Env> {
  private room: PersistedRoom;
  private listedKey?: string;
  private lastChatAt = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.room = this.createEmptyState("");

    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS kv (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        )
      `);
      const rows = this.ctx.storage.sql
        .exec<{ v: string }>("SELECT v FROM kv WHERE k = 'room'")
        .toArray();
      if (rows.length > 0) {
        try {
          const loaded = JSON.parse(rows[0].v) as Partial<PersistedRoom>;
          this.room = {
            ...this.createEmptyState(loaded.roomCode ?? ""),
            ...loaded,
            settings: {
              ...DEFAULT_ROOM_SETTINGS,
              ...(loaded.settings ?? {}),
            },
            hostGrace: loaded.hostGrace ?? null,
            hintUnlockedBy: loaded.hintUnlockedBy ?? [],
            roundWrongCounts: loaded.roundWrongCounts ?? {},
            kickedIds: loaded.kickedIds ?? [],
            teamNormalizedScores: loaded.teamNormalizedScores ?? { red: 0, blue: 0 },
            teamBonus: loaded.teamBonus ?? { red: 0, blue: 0 },
            duel: loaded.duel ?? null,
          };
        } catch {
          this.room = this.createEmptyState("");
        }
      }
      this.syncConnectedFlags();
    });
  }

  private createEmptyState(roomCode: string): PersistedRoom {
    return {
      initialized: false,
      roomCode,
      hostGrace: null,
      phase: "lobby",
      settings: { ...DEFAULT_ROOM_SETTINGS },
      players: [],
      roundQueue: [],
      roundNumber: 0,
      activeBuzz: null,
      currentPuzzle: null,
      hintRevealed: false,
      hintUnlockedBy: [],
      roundWrongCounts: {},
      kickedIds: [],
      teamNormalizedScores: { red: 0, blue: 0 },
      teamBonus: { red: 0, blue: 0 },
      roundWinners: [],
      reveal: null,
      duel: null,
      chat: [],
    };
  }

  private persist(): void {
    const connectedPlayers = this.room.players.filter((p) => p.connected);
    const isPublic = this.room.settings.visibility === "public";
    const count = this.room.phase === "lobby" && isPublic ? connectedPlayers.length : 0;
    const matchFormat: MatchFormat = this.room.settings.matchFormat ?? "ffa";
    const directory = this.env.DIRECTORY.getByName("lobbies");
    const nextListedKey = `${count}:${matchFormat}:${isPublic ? "pub" : "priv"}`;
    if (this.room.initialized && this.listedKey !== nextListedKey) {
      this.listedKey = nextListedKey;
      this.ctx.waitUntil(
        directory.update(this.room.roomCode, count, matchFormat, Boolean(this.room.safe)).catch((err) => {
          this.listedKey = undefined;
          console.error("Room directory update failed", err);
        })
      );
    }
    if (this.room.initialized && this.room.roomCode) {
      this.ctx.waitUntil(
        directory
          .reportRoom({
            code: this.room.roomCode,
            phase: this.room.phase,
            connectedCount: connectedPlayers.length,
            totalPlayers: this.room.players.length,
            voiceCount: connectedPlayers.filter((p) => p.voiceJoined).length,
            roundNumber: this.room.roundNumber,
            totalRounds: this.room.settings.totalRounds,
            scoringMode: this.room.settings.scoringMode,
            difficulty: this.room.settings.difficulty,
            players: this.room.players.map((p) => ({
              id: p.id,
              name: p.name,
              score: p.score,
              connected: p.connected,
              isHost: p.isHost,
              voiceJoined: Boolean(p.voiceJoined),
              voiceMuted: Boolean(p.voiceMuted),
            })),
          })
          .catch(() => {})
      );
    }
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO kv (k, v) VALUES ('room', ?)",
      JSON.stringify(this.room)
    );
  }

  private syncConnectedFlags(): void {
    const activeIds = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as { playerId?: string } | null;
      if (att?.playerId) activeIds.add(att.playerId);
    }
    for (const p of this.room.players) {
      p.connected = activeIds.has(p.id);
      if (!p.connected) {
        p.voiceJoined = false;
        p.voiceMuted = false;
      }
    }
  }

  // ---------- RPC Methods ----------

  async initRoom(
    roomCode: string,
    matchFormat: MatchFormat = "ffa",
    visibility: RoomVisibility = "private",
    safe = false
  ): Promise<{ roomCode: string }> {
    if (!this.room.initialized) {
      this.room = this.createEmptyState(roomCode);
      this.room.initialized = true;
      this.room.safe = safe;
      this.room.settings.matchFormat = matchFormat;
      this.room.settings.visibility = visibility;
      const formatLabel =
        matchFormat === "team" ? "팀전 (최대 4:4)" : matchFormat === "duel" ? "1:1 대결" : "개인전";
      const visLabel = visibility === "public" ? "공개 방" : "비공개(초대 코드 전용)";
      this.addSystemChat(
        txt`방 [${roomCode}] (${formatLabel} · ${visLabel})이 생성되었습니다! 초대 코드를 공유해 친구를 불러보세요.`
      );
      this.ctx.waitUntil(
        this.env.DIRECTORY.getByName("lobbies")
          .recordEvent("room_created", `새 방 [${roomCode}] 생성 (${formatLabel} · ${visLabel})`)
          .catch(() => {})
      );
      this.persist();
    }
    return { roomCode: this.room.roomCode };
  }

  async getInfo(): Promise<RoomInfoResponse> {
    this.syncConnectedFlags();
    return {
      exists: this.room.initialized,
      roomCode: this.room.roomCode,
      phase: this.room.phase,
      playerCount: this.room.players.filter((p) => p.connected).length,
      maxPlayers: MAX_ROOM_PLAYERS,
      safe: Boolean(this.room.safe),
    };
  }

  // ---------- WebSocket Entry ----------

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const url = new URL(request.url);
    const code = url.searchParams.get("code") || this.room.roomCode;
    if (!this.room.initialized && code) {
      this.room.initialized = true;
      this.room.roomCode = code;
      this.persist();
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: "" });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(message) as ClientMessage;
    } catch {
      this.sendTo(ws, { type: "error", message: "잘못된 메시지 형식입니다." });
      return;
    }

    if (msg.type === "ping") {
      this.sendTo(ws, { type: "pong", t: msg.t, serverTime: Date.now() });
      return;
    }

    if (msg.type === "join") {
      await this.handleJoin(ws, msg.playerId, msg.name, msg.portrait);
      return;
    }

    const att = ws.deserializeAttachment() as { playerId?: string } | null;
    const playerId = att?.playerId;
    if (!playerId) {
      this.sendTo(ws, { type: "error", message: "먼저 방에 입장해 주세요." });
      return;
    }

    switch (msg.type) {
      case "leave":
        await this.handleLeave(ws, playerId);
        break;
      case "transfer_host":
        this.handleTransferHost(playerId, msg.targetPlayerId);
        break;
      case "kick_player":
        await this.handleKickPlayer(playerId, msg.targetPlayerId);
        break;
      case "chat":
        this.handleChat(ws, playerId, msg.text, msg.channel);
        break;
      case "update_settings":
        this.handleUpdateSettings(playerId, msg.settings);
        break;
      case "set_team":
        this.handleSetTeam(playerId, msg.team, msg.targetPlayerId);
        break;
      case "balance_teams":
        this.handleBalanceTeams(playerId);
        break;
      case "start_game":
        await this.handleStartGame(ws, playerId);
        break;
      case "buzz":
        await this.handleBuzz(playerId);
        break;
      case "submit_answer":
        await this.handleSubmitAnswer(ws, playerId, msg.submission);
        break;
      case "duel_action":
        await this.handleDuelAction(ws, playerId, msg.action);
        break;
      case "request_hint":
        this.handleRequestHint(playerId);
        break;
      case "toggle_reveal_pause":
        await this.handleToggleRevealPause(playerId);
        break;
      case "set_duelists":
        this.handleSetDuelists(playerId, msg.p1Id, msg.p2Id);
        break;
      case "next_challenger":
        await this.handleNextChallenger(ws, playerId);
        break;
      case "start_finale_duel":
        await this.handleStartFinaleDuel(ws, playerId, msg.duelGame);
        break;
      case "next_round":
        await this.handleManualNextRound(playerId);
        break;
      case "return_lobby":
        await this.handleReturnLobby(playerId);
        break;
      case "voice_join":
        this.handleVoiceJoin(playerId, Boolean(msg.muted));
        break;
      case "voice_leave":
        this.handleVoiceLeave(playerId);
        break;
      case "voice_state":
        this.handleVoiceState(playerId, Boolean(msg.muted));
        break;
      case "voice_signal":
        this.handleVoiceSignal(playerId, msg.targetId, msg.payload);
        break;
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as { playerId?: string } | null;
    const playerId = att?.playerId;
    if (!playerId) return;

    // Check if another socket still holds this playerId
    const stillOpen = this.ctx.getWebSockets().some((s) => {
      if (s === ws) return false;
      const a = s.deserializeAttachment() as { playerId?: string } | null;
      return a?.playerId === playerId;
    });

    if (!stillOpen) {
      const player = this.room.players.find((p) => p.id === playerId);
      if (player) {
        player.connected = false;
        player.voiceJoined = false;
        player.voiceMuted = false;

        // Release active buzzer immediately if the buzzer holder disconnected
        let roundFinishedByDisconnect = false;
        if (this.room.phase === "playing" && this.room.activeBuzz?.playerId === playerId) {
          this.resumeRoundClockAfterBuzz(Date.now());
          this.room.activeBuzz = null;
          player.lockedOut = true;
          const anyEligible = this.room.players.some(
            (p) => p.connected && !p.spectator && !p.lockedOut
          );
          if (!anyEligible && this.room.players.some((p) => p.connected && !p.spectator)) {
            roundFinishedByDisconnect = true;
          }
        }

        this.addSystemChat(txt`${player.name}님의 연결이 끊어졌습니다.`);

        // 1v1 Deathmatch unintentional disconnect: start 30s reconnect countdown before auto-forfeit
        if (
          this.room.phase === "playing" &&
          this.room.duel &&
          this.room.duel.winnerIndex === null &&
          this.room.duel.players.some((p) => p.id === playerId) &&
          !this.room.duel.disconnectedPlayerId
        ) {
          this.room.duel.disconnectedPlayerId = playerId;
          this.room.duel.disconnectForfeitAt = Date.now() + DUEL_DISCONNECT_FORFEIT_MS;
          this.addSystemChat(
            txt`⚠️ ${player.name}님 연결 끊김 — 30초 내 미복귀 시 자동 기권 처리됩니다.`
          );
        }

        if (player.isHost) {
          if (this.room.phase === "lobby") {
            // Transient disconnect in lobby (e.g., sharing invite link):
            // grant a short grace window, while transferring host immediately if another player is connected.
            this.room.hostGrace = { playerId, expiresAt: Date.now() + HOST_GRACE_MS };
            this.reassignHost(playerId, false);
          } else {
            // Mid-game disconnect: hand off host permanently so match controls never stall.
            this.room.hostGrace = null;
            if (this.room.creatorId === playerId) this.room.creatorId = undefined;
            this.reassignHost(playerId, true);
          }
        }

        if (roundFinishedByDisconnect) {
          await this.finishCurrentRound();
          return;
        }
        this.persist();
        this.broadcastState();
        await this.scheduleNextAlarm();
      }
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  // ---------- Alarm Scheduler ----------

  async alarm(): Promise<void> {
    const now = Date.now();

    if (this.room.phase === "playing") {
      // 0. 1v1 Deathmatch disconnect forfeit & turn timeout
      if (this.room.duel) {
        if (
          this.room.duel.winnerIndex === null &&
          this.room.duel.disconnectedPlayerId &&
          this.room.duel.disconnectForfeitAt &&
          now >= this.room.duel.disconnectForfeitAt
        ) {
          const dcId = this.room.duel.disconnectedPlayerId;
          const dcName = this.room.duel.players.find((p) => p.id === dcId)?.name ?? "플레이어";
          this.room.duel.disconnectedPlayerId = null;
          this.room.duel.disconnectForfeitAt = null;
          applyDuelAction(this.room.duel, dcId, { kind: "resign" }, now);
          this.room.duel.winReason = txt`${dcName}님 연결 끊김 30초 초과 자동 기권`;
          await this.checkDuelCompletion();
          this.persist();
          this.broadcastState();
          await this.scheduleNextAlarm();
          return;
        }
        if (this.room.duel.winnerIndex === null && now >= this.room.duel.turnEndsAt) {
          handleDuelTimeout(this.room.duel, now);
          await this.checkDuelCompletion();
          this.persist();
          this.broadcastState();
          await this.scheduleNextAlarm();
        }
        return;
      }

      // 1. Buzzer timeout check (roundEndsAt is paused while activeBuzz is held!)
      if (this.room.activeBuzz) {
        if (now >= this.room.activeBuzz.expiresAt) {
          const buzzer = this.room.players.find((p) => p.id === this.room.activeBuzz!.playerId);
          if (buzzer) {
            buzzer.lockedOut = true;
            buzzer.score = Math.max(0, buzzer.score - BUZZ_FAIL_PENALTY);
            this.addSystemChat(
              txt`⏰ ${buzzer.name}님의 부저 시간이 초과되었습니다! (-${BUZZ_FAIL_PENALTY}점 · 이번 라운드 기회 종료)`
            );
          }
          this.resumeRoundClockAfterBuzz(now);
          this.room.activeBuzz = null;

          const anyEligible = this.room.players.some(
            (p) => p.connected && !p.spectator && !p.lockedOut
          );
          if (!anyEligible) {
            await this.finishCurrentRound();
            return;
          }
          this.persist();
          this.broadcastState();
          await this.scheduleNextAlarm();
          return;
        }
        await this.scheduleNextAlarm();
        return;
      }

      // 2. Grace period or full round timeout
      const endDeadline = Math.min(
        this.room.roundEndsAt ?? Infinity,
        this.room.graceEndsAt ?? Infinity
      );
      if (now >= endDeadline) {
        await this.finishCurrentRound();
        return;
      }

      await this.scheduleNextAlarm();
      return;
    }

    if (this.room.phase === "reveal" && this.room.reveal && !this.room.revealPaused) {
      if (now >= this.room.reveal.nextRoundAt) {
        await this.advanceFromReveal();
      } else {
        await this.scheduleNextAlarm();
      }
    }
  }

  private async scheduleNextAlarm(): Promise<void> {
    const deadlines: number[] = [];
    if (this.room.phase === "playing") {
      if (this.room.duel) {
        if (this.room.duel.winnerIndex === null) {
          deadlines.push(this.room.duel.turnEndsAt);
          if (this.room.duel.disconnectForfeitAt) {
            deadlines.push(this.room.duel.disconnectForfeitAt);
          }
        }
      } else if (this.room.activeBuzz) {
        // Round clock is paused during active buzz — only wake for buzz expiration!
        deadlines.push(this.room.activeBuzz.expiresAt);
      } else {
        if (this.room.graceEndsAt) deadlines.push(this.room.graceEndsAt);
        if (this.room.roundEndsAt) deadlines.push(this.room.roundEndsAt);
      }
    } else if (this.room.phase === "reveal" && this.room.reveal && !this.room.revealPaused) {
      deadlines.push(this.room.reveal.nextRoundAt);
    }

    if (deadlines.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const nextTs = Math.min(...deadlines);
    await this.ctx.storage.setAlarm(Math.max(nextTs, Date.now() + 250));
  }

  // ---------- Action Handlers ----------

  private async handleJoin(ws: WebSocket, rawId: string, rawName: string, portrait?: number): Promise<void> {
    const choice = typeof portrait === "number" && Number.isInteger(portrait) && portrait >= 0 && portrait < 4 ? portrait : undefined;
    const playerId = rawId.trim().slice(0, 40) || crypto.randomUUID();
    const typedName = stripTextMarks(rawName).trim().slice(0, MAX_NAME_LENGTH) || "Player";
    const cleanName = this.room.safe && !isGeneratedName(typedName) ? generatedNameFor(playerId) : typedName;

    // Block kicked players from rejoining this room session
    if (this.room.kickedIds?.includes(playerId)) {
      ws.serializeAttachment({ playerId: "" });
      this.sendTo(ws, {
        type: "error",
        message: "방장에 의해 퇴장된 방에는 다시 입장할 수 없습니다.",
      });
      try {
        ws.close(4009, "Kicked from room");
      } catch {
        // ignore
      }
      return;
    }

    // Close any stale socket for same playerId
    for (const existingWs of this.ctx.getWebSockets()) {
      if (existingWs === ws) continue;
      const att = existingWs.deserializeAttachment() as { playerId?: string } | null;
      if (att?.playerId === playerId) {
        try {
          existingWs.close(1000, "Reconnected elsewhere");
        } catch {
          // ignore
        }
      }
    }

    ws.serializeAttachment({ playerId });
    this.syncConnectedFlags();

    if (!this.room.creatorId) {
      this.room.creatorId = playerId;
    }

    let player = this.room.players.find((p) => p.id === playerId);
    if (player) {
      player.name = cleanName;
      if (choice !== undefined) player.portrait = choice;
      player.connected = true;
      // Clear 1v1 disconnect auto-forfeit timer if the disconnected duelist returned in time
      if (
        this.room.duel &&
        this.room.duel.winnerIndex === null &&
        this.room.duel.disconnectedPlayerId === playerId
      ) {
        this.room.duel.disconnectedPlayerId = null;
        this.room.duel.disconnectForfeitAt = null;
        this.addSystemChat(txt`✅ ${player.name}님이 1:1 대결에 복귀했습니다!`);
      }
    } else {
      const currentConnected = this.room.players.filter((p) => p.connected).length;
      if (currentConnected >= MAX_ROOM_PLAYERS) {
        ws.serializeAttachment({ playerId: "" });
        this.sendTo(ws, {
          type: "error",
          message: txt`방 정원(최대 ${MAX_ROOM_PLAYERS}명)이 가득 찼습니다.`,
        });
        try {
          ws.close(4008, "Room full");
        } catch {
          // ignore
        }
        return;
      }
      // Enforce mid-game join policy for brand-new players
      const midJoinPolicy = this.room.settings.midGameJoin ?? "spectator";
      if (this.room.phase !== "lobby" && midJoinPolicy === "deny") {
        ws.serializeAttachment({ playerId: "" });
        this.sendTo(ws, {
          type: "error",
          message: "이미 진행 중인 게임은 중간 입장이 차단되어 있습니다.",
        });
        try {
          ws.close(4010, "Mid-game join denied");
        } catch {
          // ignore
        }
        return;
      }
      const color = AVATAR_COLORS[this.room.players.length % AVATAR_COLORS.length];
      const redCount = this.room.players.filter((p) => p.connected && p.team === "red").length;
      const blueCount = this.room.players.filter((p) => p.connected && p.team === "blue").length;
      const autoTeam: TeamId =
        redCount >= MAX_TEAM_SIZE
          ? "blue"
          : blueCount >= MAX_TEAM_SIZE
            ? "red"
            : redCount <= blueCount
              ? "red"
              : "blue";
      const joinAsSpectator =
        this.room.phase !== "lobby" &&
        (this.room.settings.matchFormat === "duel" || midJoinPolicy === "spectator");
      player = {
        id: playerId,
        name: cleanName,
        avatarColor: color, portrait: choice,
        score: 0,
        connected: true,
        isHost: false,
        team: this.room.settings.matchFormat === "team" ? autoTeam : undefined,
        spectator: joinAsSpectator,
      };
      this.room.players.push(player);
      this.addSystemChat(
        joinAsSpectator
          ? txt`${player.name}님이 관전자로 입장했습니다.`
          : txt`${player.name}님이 입장했습니다.`
      );
    }

    this.ensureHost();

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private isBroadcastDuelActive(): boolean {
    return Boolean(
      this.room.phase === "playing" &&
        this.room.duel &&
        this.room.duel.winnerIndex === null &&
        this.room.settings.broadcastSpectator
    );
  }

  private async handleKickPlayer(actorId: string, targetPlayerId: string): Promise<void> {
    if (!targetPlayerId || targetPlayerId === actorId) return;
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor?.isHost) return;
    const target = this.room.players.find((p) => p.id === targetPlayerId);
    if (!target) return;

    const kicked = (this.room.kickedIds ??= []);
    if (!kicked.includes(targetPlayerId)) kicked.push(targetPlayerId);

    // Detach and close target sockets cleanly
    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as { playerId?: string } | null;
      if (att?.playerId === targetPlayerId) {
        sock.serializeAttachment({ playerId: "" });
        this.sendTo(sock, { type: "error", message: "방장에 의해 방에서 퇴장되었습니다." });
        try {
          sock.close(4009, "Kicked by host");
        } catch {
          // ignore
        }
      }
    }

    target.connected = false;
    target.voiceJoined = false;
    target.voiceMuted = false;

    if (
      this.room.phase === "playing" &&
      this.room.duel &&
      this.room.duel.winnerIndex === null &&
      this.room.duel.players.some((p) => p.id === targetPlayerId)
    ) {
      applyDuelAction(this.room.duel, targetPlayerId, { kind: "resign" }, Date.now());
      await this.checkDuelCompletion();
    }

    if (this.room.phase === "playing" && this.room.activeBuzz?.playerId === targetPlayerId) {
      this.resumeRoundClockAfterBuzz(Date.now());
      this.room.activeBuzz = null;
      target.lockedOut = true;
    }

    this.addSystemChat(txt`🚫 ${target.name}님이 방장에 의해 퇴장되었습니다.`);
    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private handleChat(
    ws: WebSocket,
    playerId: string,
    rawText: string,
    channel: "all" | "team" = "all"
  ): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;
    if (this.room.safe) {
      this.sendTo(ws, { type: "error", message: "이 방에서는 채팅을 쓸 수 없습니다." });
      return;
    }
    const text = stripTextMarks(rawText).trim().slice(0, 200);
    if (!text) return;

    const now = Date.now();
    const prevTs = this.lastChatAt.get(playerId) ?? 0;
    if (now - prevTs < CHAT_RATE_LIMIT_MS) {
      this.sendTo(ws, { type: "error", message: "채팅은 잠시 후(1.5초 간격) 다시 보낼 수 있습니다." });
      return;
    }

    const useTeamChannel =
      channel === "team" &&
      this.room.settings.matchFormat === "team" &&
      (player.team === "red" || player.team === "blue");
    const useSpectatorChannel = this.isBroadcastDuelActive() && Boolean(player.spectator);

    // Anti-spoiler guard: during active puzzle rounds, solved players & spectators cannot spoil in public chat
    if (
      this.room.phase === "playing" &&
      !this.room.duel &&
      !useTeamChannel &&
      (player.solvedRank !== undefined || player.spectator)
    ) {
      this.sendTo(ws, {
        type: "error",
        message: "정답자·관전자는 라운드 해설 시간부터 전체 채팅할 수 있습니다. (정답 스포일러 방지)",
      });
      return;
    }

    this.lastChatAt.set(playerId, now);

    const msg: ChatMessage = {
      id: `${now}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: player.id,
      senderName: player.name,
      senderColor: player.avatarColor,
      text,
      kind: "user",
      channel: useSpectatorChannel ? "spectator" : useTeamChannel ? "team" : "all",
      team: useTeamChannel ? player.team : undefined,
      timestamp: now,
    };
    this.pushChat(msg);
    this.persist();

    if (useSpectatorChannel) {
      const payload = JSON.stringify({ type: "chat", message: msg } satisfies ServerMessage);
      for (const sock of this.ctx.getWebSockets()) {
        const att = sock.deserializeAttachment() as { playerId?: string } | null;
        const recipient = att?.playerId
          ? this.room.players.find((p) => p.id === att.playerId)
          : undefined;
        if (recipient?.spectator) {
          try {
            sock.send(payload);
          } catch {
            // ignore
          }
        }
      }
      return;
    }

    if (useTeamChannel) {
      const payload = JSON.stringify({ type: "chat", message: msg } satisfies ServerMessage);
      for (const sock of this.ctx.getWebSockets()) {
        const att = sock.deserializeAttachment() as { playerId?: string } | null;
        const recipient = att?.playerId
          ? this.room.players.find((p) => p.id === att.playerId)
          : undefined;
        if (recipient && recipient.team === player.team) {
          try {
            sock.send(payload);
          } catch {
            // ignore
          }
        }
      }
      return;
    }

    this.broadcast({ type: "chat", message: msg });
  }

  private handleUpdateSettings(playerId: string, patch: Partial<RoomSettings>): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost || this.room.phase !== "lobby") return;

    if (patch.matchFormat === "ffa" || patch.matchFormat === "team" || patch.matchFormat === "duel") {
      this.room.settings.matchFormat = patch.matchFormat;
      if (patch.matchFormat === "team") {
        this.assignMissingTeams();
      }
    }
    const validDuelGames: DuelGameChoice[] = [
      "random_deathmatch",
      "black_white",
      "wall_go",
      "blind_omok",
      "monorail",
      "speed_puzzles",
    ];
    if (patch.duelGame && validDuelGames.includes(patch.duelGame)) {
      this.room.settings.duelGame = patch.duelGame;
    }
    if (patch.scoringMode === "race" || patch.scoringMode === "buzzer") {
      this.room.settings.scoringMode = patch.scoringMode;
    }
    if (typeof patch.totalRounds === "number") {
      this.room.settings.totalRounds = Math.min(15, Math.max(3, Math.round(patch.totalRounds)));
    }
    if (typeof patch.roundTimeSec === "number") {
      this.room.settings.roundTimeSec = Math.min(120, Math.max(25, Math.round(patch.roundTimeSec)));
    }
    if (patch.difficulty === "easy" || patch.difficulty === "normal" || patch.difficulty === "hard") {
      this.room.settings.difficulty = patch.difficulty;
    }
    if (Array.isArray(patch.enabledCategories) && patch.enabledCategories.length > 0) {
      this.room.settings.enabledCategories = patch.enabledCategories;
    }
    if (patch.visibility === "private" || patch.visibility === "public") {
      this.room.settings.visibility = patch.visibility;
    }
    if (patch.midGameJoin === "spectator" || patch.midGameJoin === "deny" || patch.midGameJoin === "play") {
      this.room.settings.midGameJoin = patch.midGameJoin;
    }
    if (typeof patch.broadcastSpectator === "boolean") {
      this.room.settings.broadcastSpectator = patch.broadcastSpectator;
    }

    this.persist();
    this.broadcastState();
  }

  private handleSetDuelists(actorId: string, p1Id: string, p2Id: string): void {
    if (this.room.phase !== "lobby" && this.room.phase !== "finished") return;
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor?.isHost) return;
    if (!p1Id || !p2Id || p1Id === p2Id) return;
    const p1 = this.room.players.find((p) => p.id === p1Id && p.connected);
    const p2 = this.room.players.find((p) => p.id === p2Id && p.connected);
    if (!p1 || !p2) return;

    this.room.duelPairIds = [p1.id, p2.id];
    this.addSystemChat(txt`⚔️ 1:1 출전자 지정: ${p1.name} vs ${p2.name}`);
    this.persist();
    this.broadcastState();
  }

  private async handleNextChallenger(ws: WebSocket, actorId: string): Promise<void> {
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor?.isHost) return;
    if (this.room.settings.matchFormat !== "duel" || !this.room.duel || this.room.duel.winnerIndex === null) {
      return;
    }
    this.syncConnectedFlags();
    const connected = this.room.players.filter((p) => p.connected);
    if (connected.length < 2) return;

    const stayRef =
      this.room.duel.winnerIndex === "draw"
        ? this.room.duel.players[0]
        : this.room.duel.players[this.room.duel.winnerIndex];
    const stayPlayer = connected.find((p) => p.id === stayRef.id) ?? connected[0];
    const prevIds = new Set(this.room.duel.players.map((p) => p.id));

    const waiting = connected.filter((p) => p.id !== stayPlayer.id && !prevIds.has(p.id));
    const nextOpponent = waiting[0] ?? connected.find((p) => p.id !== stayPlayer.id);
    if (!nextOpponent) return;

    this.room.duelPairIds = [stayPlayer.id, nextOpponent.id];
    this.addHighlightChat(txt`🏆 승자 유지 로테이션: ${stayPlayer.name} vs 새 도전자 ${nextOpponent.name}!`);
    await this.handleStartGame(ws, actorId);
  }

  private async handleStartFinaleDuel(
    ws: WebSocket,
    actorId: string,
    duelGameChoice?: DuelGameChoice
  ): Promise<void> {
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor?.isHost) return;
    if (this.room.phase !== "finished" || this.room.duel) return;

    this.syncConnectedFlags();
    const ranked = this.room.players
      .filter((p) => p.connected)
      .sort((a, b) => b.score - a.score);
    if (ranked.length < 2) {
      this.sendTo(ws, {
        type: "error",
        message: "결승 1:1 데스매치는 접속 중인 참가자가 2명 이상 필요합니다.",
      });
      return;
    }

    const [top1, top2] = ranked;
    const duelIds = new Set([top1.id, top2.id]);
    for (const p of this.room.players) {
      p.spectator = !duelIds.has(p.id);
      p.solvedRank = undefined;
      p.solvedTimeMs = undefined;
      p.lockedOut = false;
      p.cooldownUntil = undefined;
    }

    const chosen: DuelGameType =
      duelGameChoice &&
      duelGameChoice !== "random_deathmatch" &&
      duelGameChoice !== "speed_puzzles"
        ? duelGameChoice
        : ALL_DUEL_GAMES[Math.floor(Math.random() * ALL_DUEL_GAMES.length)];

    const first = randomSeed() % 2 === 0 ? top1 : top2;
    const second = first.id === top1.id ? top2 : top1;
    const refs: [DuelPlayerRef, DuelPlayerRef] = [
      { id: first.id, name: first.name, color: first.avatarColor },
      { id: second.id, name: second.name, color: second.avatarColor },
    ];

    const now = Date.now();
    this.room.duel = createDuel(chosen, refs, now, 0);
    this.room.duelPairIds = [top1.id, top2.id];
    this.room.phase = "playing";
    this.room.currentPuzzle = null;
    this.room.reveal = null;
    this.room.revealPaused = false;
    this.room.activeBuzz = null;
    this.room.hintRevealed = false;
    this.room.roundStartedAt = now;
    this.room.roundEndsAt = undefined;
    this.room.graceEndsAt = undefined;

    const meta = DUEL_GAME_METAS[chosen];
    this.addHighlightChat(
      txt`🔥 상위 2인 결승 1:1 데스매치 [${meta.title}] 돌입! 1위 ${top1.name}(${top1.score}점) vs 2위 ${top2.name}(${top2.score}점)!`
    );
    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private assignMissingTeams(): void {
    let redCount = this.room.players.filter((p) => p.connected && p.team === "red").length;
    let blueCount = this.room.players.filter((p) => p.connected && p.team === "blue").length;
    for (const p of this.room.players) {
      if (p.team === "red" || p.team === "blue") continue;
      if (redCount <= blueCount) {
        p.team = "red";
        redCount++;
      } else {
        p.team = "blue";
        blueCount++;
      }
    }
  }

  private handleSetTeam(actorId: string, team: TeamId, targetPlayerId?: string): void {
    if (this.room.phase !== "lobby") return;
    if (team !== "red" && team !== "blue") return;
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor) return;
    const targetId = targetPlayerId && actor.isHost ? targetPlayerId : actorId;
    const target = this.room.players.find((p) => p.id === targetId);
    if (!target) return;
    if (target.team === team) return;
    const targetTeamCount = this.room.players.filter(
      (p) => p.connected && p.id !== target.id && p.team === team
    ).length;
    if (targetTeamCount >= MAX_TEAM_SIZE) return;
    target.team = team;
    this.persist();
    this.broadcastState();
  }

  private handleBalanceTeams(actorId: string): void {
    if (this.room.phase !== "lobby") return;
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor?.isHost) return;
    const connected = this.room.players.filter((p) => p.connected);
    connected.forEach((p, idx) => {
      p.team = idx % 2 === 0 ? "red" : "blue";
    });
    this.addSystemChat("⚖️ 팀이 레드 / 블루로 균등 배정되었습니다.");
    this.persist();
    this.broadcastState();
  }

  private async handleStartGame(ws: WebSocket, playerId: string): Promise<void> {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost) return;
    if (this.room.phase !== "lobby" && this.room.phase !== "finished") return;

    this.syncConnectedFlags();
    const connectedPlayers = this.room.players.filter((p) => p.connected);
    const format = this.room.settings.matchFormat ?? "ffa";

    // Reset scores & per-match flags
    for (const p of this.room.players) {
      p.score = 0;
      p.solvedRank = undefined;
      p.solvedTimeMs = undefined;
      p.lockedOut = false;
      p.cooldownUntil = undefined;
      p.spectator = false;
    }
    this.room.duel = null;
    this.room.hostGrace = null;
    this.room.teamNormalizedScores = { red: 0, blue: 0 };
    this.room.teamBonus = { red: 0, blue: 0 };

    if (format === "team") {
      this.assignMissingTeams();
      const redActive = connectedPlayers.filter((p) => p.team === "red").length;
      const blueActive = connectedPlayers.filter((p) => p.team === "blue").length;
      if (redActive === 0 || blueActive === 0) {
        this.sendTo(ws, {
          type: "error",
          message: "팀전은 레드·블루 양 팀에 최소 1명씩 있어야 시작할 수 있습니다!",
        });
        this.addSystemChat("⚠️ 팀전은 레드·블루 양 팀에 1명 이상 필요합니다.");
        this.persist();
        this.broadcastState();
        return;
      }
    }

    // 1v1 Duel Mode
    if (format === "duel") {
      const hostP = connectedPlayers.find((p) => p.id === playerId) ?? connectedPlayers[0];
      const pairedP1 = this.room.duelPairIds
        ? connectedPlayers.find((p) => p.id === this.room.duelPairIds![0])
        : undefined;
      const pairedP2 = this.room.duelPairIds
        ? connectedPlayers.find((p) => p.id === this.room.duelPairIds![1])
        : undefined;
      let duelists: RoomPlayer[];
      if (pairedP1 && pairedP2 && pairedP1.id !== pairedP2.id) {
        duelists = [pairedP1, pairedP2];
      } else {
        const opponent = connectedPlayers.find((p) => p.id !== hostP?.id);
        duelists = [hostP, opponent].filter((p): p is RoomPlayer => Boolean(p));
      }
      if (duelists.length === 2) {
        this.room.duelPairIds = [duelists[0].id, duelists[1].id];
      }

      if (this.room.settings.duelGame !== "speed_puzzles" && duelists.length < 2) {
        this.sendTo(ws, {
          type: "error",
          message: "1:1 데스매치는 2명 이상 접속해야 시작할 수 있습니다! (혼자 테스트하려면 18종 스피드전을 선택하세요)",
        });
        this.addSystemChat("⚠️ 1:1 데스매치는 2명이 필요합니다! 친구를 초대해 주세요.");
        this.persist();
        this.broadcastState();
        return;
      }

      const duelistIds = new Set(duelists.map((p) => p.id));
      for (const p of this.room.players) {
        if (!duelistIds.has(p.id)) p.spectator = true;
      }

      if (this.room.settings.duelGame !== "speed_puzzles" && duelists.length === 2) {
        const chosen: DuelGameType =
          this.room.settings.duelGame === "random_deathmatch"
            ? ALL_DUEL_GAMES[Math.floor(Math.random() * ALL_DUEL_GAMES.length)]
            : this.room.settings.duelGame;

        // Fair first-player assignment: alternate on rematches, random 50/50 on first match
        let first = duelists[0];
        let second = duelists[1];
        if (this.room.lastDuelFirstId === duelists[0].id) {
          first = duelists[1];
          second = duelists[0];
        } else if (this.room.lastDuelFirstId === duelists[1].id) {
          first = duelists[0];
          second = duelists[1];
        } else if (randomSeed() % 2 === 1) {
          first = duelists[1];
          second = duelists[0];
        }
        this.room.lastDuelFirstId = first.id;

        const refs: [DuelPlayerRef, DuelPlayerRef] = [
          { id: first.id, name: first.name, color: first.avatarColor },
          { id: second.id, name: second.name, color: second.avatarColor },
        ];
        const now = Date.now();
        this.room.duel = createDuel(chosen, refs, now, 0);
        this.room.phase = "playing";
        this.room.roundNumber = 1;
        this.room.currentPuzzle = null;
        this.room.reveal = null;
        this.room.activeBuzz = null;
        this.room.hintRevealed = false;
        this.room.roundStartedAt = now;
        this.room.roundEndsAt = undefined;
        this.room.graceEndsAt = undefined;

        const meta = DUEL_GAME_METAS[chosen];
        this.addHighlightChat(
          txt`⚔️ 1:1 데스매치 [${meta.title}] 시작! (${refs[0].name} vs ${refs[1].name})`
        );
        this.ctx.waitUntil(
          this.env.DIRECTORY.getByName("lobbies")
            .recordEvent(
              "game_started",
              `방 [${this.room.roomCode}] 1:1 데스매치 [${meta.title}] 시작 (${refs[0].name} vs ${refs[1].name})`
            )
            .catch(() => {})
        );
        this.persist();
        this.broadcastState();
        await this.scheduleNextAlarm();
        return;
      }
    }

    this.room.roundQueue = buildRoundQueue(
      this.room.settings.enabledCategories,
      this.room.settings.totalRounds,
      randomSeed()
    );
    this.room.roundNumber = 0;
    const formatLabel = format === "team" ? "팀전" : format === "duel" ? "1:1 스피드전" : "개인전";
    this.addHighlightChat(
      txt`🎬 ${formatLabel} 시작! (${this.room.settings.scoringMode === "race" ? "선착순 레이스" : "예능식 부저 독점"} · 총 ${this.room.settings.totalRounds}라운드)`
    );
    const connectedCount = connectedPlayers.length;
    this.ctx.waitUntil(
      this.env.DIRECTORY.getByName("lobbies")
        .recordEvent(
          "game_started",
          `방 [${this.room.roomCode}] ${formatLabel} 시작 (${connectedCount}명 · ${this.room.settings.scoringMode === "race" ? "레이스" : "부저"} · ${this.room.settings.totalRounds}R)`
        )
        .catch(() => {})
    );

    await this.startNextRound();
  }

  private async handleDuelAction(
    ws: WebSocket,
    playerId: string,
    action: DuelAction
  ): Promise<void> {
    if (this.room.phase !== "playing" || !this.room.duel) return;

    const now = Date.now();
    const res = applyDuelAction(this.room.duel, playerId, action, now);
    if (!res.ok) {
      this.sendTo(ws, {
        type: "answer_result",
        correct: false,
        reason: res.error ?? "처리할 수 없는 행동입니다.",
      });
      return;
    }

    if (res.foul) {
      this.sendTo(ws, {
        type: "answer_result",
        correct: false,
        reason: "중복 착수 파울! 숨겨진 돌이 공개되고 턴이 넘어갑니다.",
      });
    }

    await this.checkDuelCompletion();
    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private async checkDuelCompletion(): Promise<void> {
    const duel = this.room.duel;
    if (!duel || duel.winnerIndex === null) return;

    this.room.phase = "finished";
    if (duel.winnerIndex === "draw") {
      for (const ref of duel.players) {
        const p = this.room.players.find((pl) => pl.id === ref.id);
        if (p) p.score += 50;
      }
      this.addHighlightChat(txt`🤝 1:1 데스매치 무승부! (${duel.winReason ?? ""})`);
    } else {
      const winnerRef = duel.players[duel.winnerIndex];
      const winnerPlayer = this.room.players.find((pl) => pl.id === winnerRef.id);
      if (winnerPlayer) winnerPlayer.score += 100;
      this.addHighlightChat(txt`👑 1:1 데스매치 우승: ${winnerRef.name}님! (${duel.winReason ?? ""})`);
    }

    this.ctx.waitUntil(
      this.env.DIRECTORY.getByName("lobbies")
        .recordEvent(
          "game_finished",
          `방 [${this.room.roomCode}] 1:1 [${DUEL_GAME_METAS[duel.gameType].title}] 종료 · ${renderText(duel.winReason ?? "")}`
        )
        .catch(() => {})
    );
    await this.ctx.storage.deleteAlarm();
  }

  private async startNextRound(): Promise<void> {
    this.room.roundNumber += 1;
    const puzzleType = this.room.roundQueue[this.room.roundNumber - 1] ?? "matchstick_eq";
    const arc = getRoundArcSpec(
      this.room.roundNumber,
      this.room.settings.totalRounds,
      this.room.settings.difficulty
    );
    const puzzle = generateServerPuzzle(puzzleType, randomSeed(), arc.effectiveDifficulty);

    const now = Date.now();
    const playStart = now + BRIEFING_DURATION_MS;
    this.room.phase = "playing";
    this.room.currentPuzzle = puzzle;
    this.room.hintRevealed = false;
    this.room.hintUnlockedBy = [];
    this.room.roundWrongCounts = {};
    this.room.activeBuzz = null;
    this.room.buzzPausedAt = undefined;
    this.room.roundWinners = [];
    this.room.reveal = null;
    this.room.revealPaused = false;
    this.room.revealPausedRemainingMs = undefined;
    this.room.briefingEndsAt = playStart;
    this.room.roundMultiplier = arc.multiplier;
    this.room.roundStageLabel = arc.stageLabel;
    this.room.roundStartedAt = playStart;
    this.room.roundEndsAt = playStart + this.room.settings.roundTimeSec * 1000;
    this.room.graceEndsAt = undefined;

    for (const p of this.room.players) {
      p.solvedRank = undefined;
      p.solvedTimeMs = undefined;
      p.lockedOut = false;
      p.cooldownUntil = undefined;
    }

    if (arc.stageLabel) {
      this.addHighlightChat(
        txt`🎬 ROUND ${this.room.roundNumber}/${this.room.settings.totalRounds} · ${arc.stageLabel}!`
      );
    }

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private getBuzzDurationMs(): number {
    const puzzleType = this.room.currentPuzzle?.type;
    const inputKind = puzzleType ? PUZZLE_METAS[puzzleType]?.inputKind : "text";
    if (inputKind === "choice") return BUZZ_DURATION_CHOICE_MS;
    if (inputKind === "interactive") return BUZZ_DURATION_INTERACTIVE_MS;
    return BUZZ_DURATION_TEXT_MS;
  }

  private resumeRoundClockAfterBuzz(now: number): void {
    if (this.room.buzzPausedAt) {
      const pausedMs = Math.max(0, now - this.room.buzzPausedAt);
      if (this.room.roundEndsAt) this.room.roundEndsAt += pausedMs;
      if (this.room.roundStartedAt) this.room.roundStartedAt += pausedMs;
      this.room.buzzPausedAt = undefined;
    }
  }

  private async handleBuzz(playerId: string): Promise<void> {
    if (this.room.phase !== "playing" || this.room.settings.scoringMode !== "buzzer") return;
    if (this.room.activeBuzz) return;
    if (this.room.briefingEndsAt && Date.now() < this.room.briefingEndsAt) return;

    const player = this.room.players.find((p) => p.id === playerId);
    if (!player || player.spectator || player.lockedOut || player.solvedRank) return;

    const now = Date.now();
    const buzzMs = this.getBuzzDurationMs();
    const buzzSec = Math.round(buzzMs / 1000);
    this.room.buzzPausedAt = now;
    this.room.activeBuzz = {
      playerId: player.id,
      playerName: player.name,
      expiresAt: now + buzzMs,
    };
    this.addHighlightChat(txt`🔔 ${player.name}님이 정답 부저를 눌렀습니다! (${buzzSec}초 안에 제출 · 전체 시계 일시정지)`);
    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private async handleSubmitAnswer(
    ws: WebSocket,
    playerId: string,
    submission: PuzzleSubmission
  ): Promise<void> {
    if (this.room.phase !== "playing" || !this.room.currentPuzzle) return;
    if (this.room.briefingEndsAt && Date.now() < this.room.briefingEndsAt) return;

    const player = this.room.players.find((p) => p.id === playerId);
    if (!player || player.spectator) return;

    const now = Date.now();
    const mode = this.room.settings.scoringMode;

    if (player.solvedRank) {
      this.sendTo(ws, { type: "answer_result", correct: true, reason: "이미 정답을 맞혔습니다!" });
      return;
    }

    if (mode === "buzzer") {
      if (player.lockedOut) {
        this.sendTo(ws, { type: "answer_result", correct: false, reason: "이번 라운드는 이미 기회를 사용했습니다." });
        return;
      }
      if (!this.room.activeBuzz || this.room.activeBuzz.playerId !== playerId) {
        this.sendTo(ws, { type: "answer_result", correct: false, reason: "먼저 [정답!] 부저를 눌러야 합니다." });
        return;
      }
    } else {
      if (player.lockedOut) {
        this.sendTo(ws, {
          type: "answer_result",
          correct: false,
          reason: "객관식 오답 횟수를 초과해 이번 라운드 기회가 종료되었습니다.",
        });
        return;
      }
      if (player.cooldownUntil && now < player.cooldownUntil) {
        this.sendTo(ws, {
          type: "answer_result",
          correct: false,
          reason: "오답 쿨타임 중입니다. 잠시 후 다시 시도하세요.",
          cooldownUntil: player.cooldownUntil,
        });
        return;
      }
    }

    const result = verifyPuzzleAnswer(this.room.currentPuzzle, submission);

    if (!result.correct) {
      if (mode === "buzzer") {
        player.lockedOut = true;
        player.score = Math.max(0, player.score - BUZZ_FAIL_PENALTY);
        this.resumeRoundClockAfterBuzz(now);
        this.room.activeBuzz = null;
        this.addSystemChat(
          txt`❌ ${player.name}님 오답! (-${BUZZ_FAIL_PENALTY}점 · ${result.reason ?? "틀렸습니다"}) 다른 도전자에게 기회가 넘어갑니다!`
        );
        this.sendTo(ws, {
          type: "answer_result",
          correct: false,
          reason: txt`${result.reason ?? "오답입니다."} (-${BUZZ_FAIL_PENALTY}점)`,
        });

        const anyEligible = this.room.players.some(
          (p) => p.connected && !p.spectator && !p.lockedOut
        );
        if (!anyEligible) {
          await this.finishCurrentRound();
          return;
        }
        this.persist();
        this.broadcastState();
        await this.scheduleNextAlarm();
        return;
      } else {
        const wrongCounts = (this.room.roundWrongCounts ??= {});
        const wrongNum = (wrongCounts[playerId] ?? 0) + 1;
        wrongCounts[playerId] = wrongNum;

        const isFalseGyul = this.room.currentPuzzle.type === "gyul_hap" && Boolean(submission.gyul);
        const isChoicePuzzle = PUZZLE_METAS[this.room.currentPuzzle.type]?.inputKind === "choice";
        const penalty = isFalseGyul ? GYUL_FALSE_PENALTY : RACE_WRONG_PENALTY;
        player.score = Math.max(0, player.score - penalty);

        if (isChoicePuzzle && wrongNum >= RACE_CHOICE_MAX_WRONGS) {
          player.lockedOut = true;
          player.cooldownUntil = undefined;
          this.sendTo(ws, {
            type: "answer_result",
            correct: false,
            reason: txt`${result.reason ?? "오답입니다."} (-${penalty}점 · 객관식 ${RACE_CHOICE_MAX_WRONGS}회 오답으로 이번 라운드 종료)`,
          });

          const anyRemaining = this.room.players.some(
            (p) => p.connected && !p.spectator && !p.lockedOut && p.solvedRank === undefined
          );
          if (!anyRemaining) {
            await this.finishCurrentRound();
            return;
          }
          this.persist();
          this.broadcastState();
          return;
        }

        const cooldownMs = isFalseGyul
          ? GYUL_FALSE_COOLDOWN_MS
          : RACE_WRONG_COOLDOWNS_MS[Math.min(wrongNum - 1, RACE_WRONG_COOLDOWNS_MS.length - 1)];
        const cooldownSec = Math.round(cooldownMs / 1000);
        player.cooldownUntil = now + cooldownMs;
        const suffix = isFalseGyul
          ? txt` (거짓 결! -${penalty}점 · ${cooldownSec}초 쿨타임)`
          : isChoicePuzzle
            ? txt` (-${penalty}점 · ${cooldownSec}초 쿨타임 · 남은 기회 ${RACE_CHOICE_MAX_WRONGS - wrongNum}회)`
            : txt` (-${penalty}점 · ${cooldownSec}초 쿨타임)`;
        this.sendTo(ws, {
          type: "answer_result",
          correct: false,
          reason: `${result.reason ?? "오답입니다."}${suffix}`,
          cooldownUntil: player.cooldownUntil,
        });
        this.persist();
        this.broadcastState();
        return;
      }
    }

    // CORRECT!
    const effectiveNow = this.room.buzzPausedAt ?? now;
    const elapsedMs = Math.max(0, effectiveNow - (this.room.roundStartedAt ?? effectiveNow));
    const totalMs = this.room.settings.roundTimeSec * 1000;
    const speedRatio = Math.max(0, 1 - elapsedMs / totalMs);
    const speedBonus = Math.round(speedRatio * 30);

    const rank = this.room.roundWinners.length + 1;
    const basePoints =
      mode === "buzzer"
        ? 120
        : rank === 1
          ? 100
          : rank === 2
            ? 70
            : rank === 3
              ? 50
              : 30;
    const usedPersonalHint = Boolean(this.room.hintUnlockedBy?.includes(playerId));
    const mult = this.room.roundMultiplier ?? 1;
    const rawPoints = Math.round((basePoints + speedBonus) * mult);
    const points = usedPersonalHint ? Math.max(20, rawPoints - HINT_COST_POINTS) : rawPoints;

    player.score += points;
    player.solvedRank = rank;
    player.solvedTimeMs = elapsedMs;
    player.cooldownUntil = undefined;

    this.room.roundWinners.push({
      playerId: player.id,
      playerName: player.name,
      rank,
      points,
      timeMs: elapsedMs,
      answerDisplay: result.normalizedDisplay,
    });

    this.sendTo(ws, { type: "answer_result", correct: true, points });
    this.addHighlightChat(
      txt`🏆 ${player.name}님 ${rank}등 정답! (+${points}점${mult > 1 ? ` · ×${mult}` : ""}${usedPersonalHint ? txt` · 힌트 -${HINT_COST_POINTS}` : ""} · ${(elapsedMs / 1000).toFixed(1)}초)`
    );

    if (mode === "buzzer") {
      this.room.activeBuzz = null;
      this.room.buzzPausedAt = undefined;
      await this.finishCurrentRound();
      return;
    }

    // Team mode: credit +25 Team Sweep Bonus to team-only bonus pool (not individual MVP score)
    if (this.room.settings.matchFormat === "team" && mode === "race" && player.team) {
      const teamMembers = this.room.players.filter(
        (p) => p.connected && !p.spectator && p.team === player.team
      );
      if (teamMembers.length >= 2 && teamMembers.every((p) => p.solvedRank !== undefined)) {
        const bonus = (this.room.teamBonus ??= { red: 0, blue: 0 });
        bonus[player.team] += 25;
        this.addHighlightChat(
          txt`🔥 ${player.team === "red" ? "레드 팀" : "블루 팀"} 전원 정답 보너스 +25점!`
        );
      }
    }

    // Race mode: check if all active non-locked players solved, else start 10s grace countdown on 1st solve
    const allDone = this.room.players
      .filter((p) => p.connected && !p.spectator && !p.lockedOut)
      .every((p) => p.solvedRank !== undefined);

    if (allDone) {
      await this.finishCurrentRound();
      return;
    }

    if (rank === 1 && !this.room.graceEndsAt) {
      const startTs = this.room.roundStartedAt ?? now;
      const targetGrace = Math.max(
        now + RACE_GRACE_MIN_MS,
        startTs + RACE_GRACE_FLOOR_FROM_START_MS
      );
      this.room.graceEndsAt = Math.min(this.room.roundEndsAt ?? targetGrace, targetGrace);
      const graceSec = Math.max(1, Math.round((this.room.graceEndsAt - now) / 1000));
      this.addSystemChat(
        txt`⚡ 첫 정답자 탄생! 남은 도전자들은 ${graceSec}초 안에 추가 득점이 가능합니다!`
      );
    }

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private handleRequestHint(playerId: string): void {
    if (this.room.phase !== "playing" || !this.room.currentPuzzle) return;
    if (this.room.briefingEndsAt && Date.now() < this.room.briefingEndsAt) return;
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player || player.spectator || player.solvedRank) return;

    const unlocked = (this.room.hintUnlockedBy ??= []);
    if (unlocked.includes(playerId)) return;

    const effectiveNow = this.room.buzzPausedAt ?? Date.now();
    const elapsed = effectiveNow - (this.room.roundStartedAt ?? effectiveNow);
    if (elapsed < HINT_UNLOCK_DELAY_MS) return;

    unlocked.push(playerId);
    this.persist();
    this.broadcastState();
  }

  private async finishCurrentRound(): Promise<void> {
    if (this.room.phase !== "playing" || !this.room.currentPuzzle) return;

    // Team mode: accumulate headcount-normalized round score so 3v2 / disconnects stay fair!
    if (this.room.settings.matchFormat === "team") {
      const norm = (this.room.teamNormalizedScores ??= { red: 0, blue: 0 });
      for (const team of ["red", "blue"] as const) {
        const activeMembers = this.room.players.filter(
          (p) => p.connected && !p.spectator && p.team === team
        );
        const memberIds = new Set(
          this.room.players.filter((p) => p.team === team).map((p) => p.id)
        );
        const rawRoundSum = this.room.roundWinners
          .filter((w) => memberIds.has(w.playerId))
          .reduce((acc, w) => acc + w.points, 0);
        const denom = Math.max(1, activeMembers.length);
        norm[team] += Math.round(rawRoundSum / denom);
      }
    }

    const now = Date.now();
    this.room.phase = "reveal";
    this.room.activeBuzz = null;
    this.room.buzzPausedAt = undefined;
    this.room.briefingEndsAt = undefined;
    this.room.graceEndsAt = undefined;
    this.room.revealPaused = false;
    this.room.revealPausedRemainingMs = undefined;
    this.room.reveal = {
      sampleAnswer: this.room.currentPuzzle.secret.sampleAnswer,
      solutionText: this.room.currentPuzzle.secret.solutionText,
      canonical: this.room.currentPuzzle.secret.canonical,
      winners: this.room.roundWinners,
      nextRoundAt: now + REVEAL_DURATION_MS,
    };

    if (this.room.roundWinners.length === 0) {
      this.addSystemChat(txt`⏱️ 시간 종료! 이번 라운드는 정답자가 없었습니다. (예시 정답: ${this.room.reveal.sampleAnswer})`);
    }

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private async handleToggleRevealPause(playerId: string): Promise<void> {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost || this.room.phase !== "reveal" || !this.room.reveal) return;
    const now = Date.now();
    if (!this.room.revealPaused) {
      this.room.revealPaused = true;
      this.room.revealPausedRemainingMs = Math.max(3_000, this.room.reveal.nextRoundAt - now);
      this.addSystemChat("⏸️ 방장이 해설 화면을 일시정지했습니다.");
      this.persist();
      this.broadcastState();
      await this.ctx.storage.deleteAlarm();
    } else {
      this.room.revealPaused = false;
      this.room.reveal.nextRoundAt = now + (this.room.revealPausedRemainingMs ?? 8_000);
      this.room.revealPausedRemainingMs = undefined;
      this.addSystemChat("▶️ 해설 카운트다운을 재개합니다.");
      this.persist();
      this.broadcastState();
      await this.scheduleNextAlarm();
    }
  }

  private async handleManualNextRound(playerId: string): Promise<void> {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost || this.room.phase !== "reveal") return;
    await this.advanceFromReveal();
  }

  private async advanceFromReveal(): Promise<void> {
    this.room.revealPaused = false;
    this.room.revealPausedRemainingMs = undefined;
    if (this.room.roundNumber >= this.room.settings.totalRounds) {
      this.room.phase = "finished";
      this.room.currentPuzzle = null;
      this.room.reveal = null;
      const top = [...this.room.players].sort((a, b) => b.score - a.score)[0];
      const teamScores = this.computeTeamScores();
      if (this.room.settings.matchFormat === "team" && teamScores) {
        const teamMsg =
          teamScores.red > teamScores.blue
            ? txt`👑 최종 우승: 레드 팀 (${teamScores.red}점 vs ${teamScores.blue}점)!`
            : teamScores.blue > teamScores.red
              ? txt`👑 최종 우승: 블루 팀 (${teamScores.blue}점 vs ${teamScores.red}점)!`
              : txt`🤝 레드 팀 vs 블루 팀 무승부 (${teamScores.red}점 : ${teamScores.blue}점)!`;
        this.addHighlightChat(teamMsg);
      } else if (top) {
        this.addHighlightChat(txt`👑 최종 우승: ${top.name}님 (${top.score}점)! 수고하셨습니다!`);
      }
      this.ctx.waitUntil(
        this.env.DIRECTORY.getByName("lobbies")
          .recordEvent(
            "game_finished",
            `방 [${this.room.roomCode}] 게임 종료${top ? ` · 우승 ${top.name}(${top.score}점)` : ""}`
          )
          .catch(() => {})
      );
      this.persist();
      this.broadcastState();
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.startNextRound();
  }

  private async handleReturnLobby(playerId: string): Promise<void> {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost) return;
    this.room.phase = "lobby";
    this.room.currentPuzzle = null;
    this.room.reveal = null;
    this.room.revealPaused = false;
    this.room.revealPausedRemainingMs = undefined;
    this.room.duel = null;
    this.room.hostGrace = null;
    this.room.activeBuzz = null;
    this.room.buzzPausedAt = undefined;
    this.room.hintUnlockedBy = [];
    this.room.roundWrongCounts = {};
    this.room.roundNumber = 0;
    for (const p of this.room.players) {
      p.spectator = false;
    }
    this.persist();
    this.broadcastState();
    await this.ctx.storage.deleteAlarm();
  }

  private handleVoiceJoin(playerId: string, muted: boolean): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;
    player.voiceJoined = true;
    player.voiceMuted = muted;
    this.persist();
    this.broadcastState();
  }

  private handleVoiceLeave(playerId: string): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player || !player.voiceJoined) return;
    player.voiceJoined = false;
    player.voiceMuted = false;
    this.persist();
    this.broadcastState();
  }

  private handleVoiceState(playerId: string, muted: boolean): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player || !player.voiceJoined) return;
    if (player.voiceMuted === muted) return;
    player.voiceMuted = muted;
    this.persist();
    this.broadcastState();
  }

  private handleVoiceSignal(
    fromId: string,
    targetId: string,
    payload: VoiceSignalPayload
  ): void {
    if (!targetId || targetId === fromId) return;
    const sender = this.room.players.find((p) => p.id === fromId);
    const target = this.room.players.find((p) => p.id === targetId);
    if (!sender?.voiceJoined || !target?.connected || !target?.voiceJoined) return;

    // Broadcast Spectator Mode: isolate voice between spectators and active duelists during 1v1
    if (this.isBroadcastDuelActive() && Boolean(sender.spectator) !== Boolean(target.spectator)) {
      return;
    }

    for (const targetWs of this.ctx.getWebSockets()) {
      const att = targetWs.deserializeAttachment() as { playerId?: string } | null;
      if (att?.playerId === targetId) {
        this.sendTo(targetWs, { type: "voice_signal", fromId, payload });
      }
    }
  }

  private async handleLeave(ws: WebSocket, playerId: string): Promise<void> {
    // Detach socket first so the subsequent webSocketClose is a no-op
    ws.serializeAttachment({ playerId: "" });

    const player = this.room.players.find((p) => p.id === playerId);
    if (player) {
      player.connected = false;
      player.voiceJoined = false;
      player.voiceMuted = false;

      // Intentional exit permanently relinquishes creator/grace claim
      if (this.room.creatorId === playerId) {
        this.room.creatorId = undefined;
      }
      if (this.room.hostGrace?.playerId === playerId) {
        this.room.hostGrace = null;
      }

      // If leaving an active 1v1 Deathmatch as a duelist, forfeit immediately
      if (
        this.room.phase === "playing" &&
        this.room.duel &&
        this.room.duel.winnerIndex === null &&
        this.room.duel.players.some((p) => p.id === playerId)
      ) {
        applyDuelAction(this.room.duel, playerId, { kind: "resign" }, Date.now());
        await this.checkDuelCompletion();
      }

      // Release active buzzer if the leaving player held it
      let roundFinishedByLeave = false;
      if (this.room.phase === "playing" && this.room.activeBuzz?.playerId === playerId) {
        this.resumeRoundClockAfterBuzz(Date.now());
        this.room.activeBuzz = null;
        player.lockedOut = true;
        const anyEligible = this.room.players.some(
          (p) => p.connected && !p.spectator && !p.lockedOut
        );
        if (!anyEligible && this.room.players.some((p) => p.connected && !p.spectator)) {
          roundFinishedByLeave = true;
        }
      }

      this.addSystemChat(txt`${player.name}님이 방을 나갔습니다.`);

      if (player.isHost) {
        player.isHost = false;
        this.reassignHost(playerId, true);
      }

      if (roundFinishedByLeave) {
        await this.finishCurrentRound();
      } else {
        this.persist();
        this.broadcastState();
        await this.scheduleNextAlarm();
      }
    }

    try {
      ws.close(1000, "Left room");
    } catch {
      // ignore
    }
  }

  private handleTransferHost(actorId: string, targetPlayerId: string): void {
    if (!targetPlayerId || targetPlayerId === actorId) return;
    const actor = this.room.players.find((p) => p.id === actorId);
    if (!actor?.isHost) return;
    const target = this.room.players.find((p) => p.id === targetPlayerId && p.connected);
    if (!target) return;

    for (const p of this.room.players) p.isHost = false;
    target.isHost = true;
    this.room.hostGrace = null;
    this.room.creatorId = target.id;
    this.addSystemChat(txt`👑 ${actor.name}님이 ${target.name}님에게 방장을 위임했습니다.`);
    this.persist();
    this.broadcastState();
  }

  private ensureHost(): void {
    const now = Date.now();
    if (
      this.room.hostGrace &&
      (this.room.phase !== "lobby" || now > this.room.hostGrace.expiresAt)
    ) {
      this.room.hostGrace = null;
    }

    // Only restore host in lobby within the short transient-disconnect grace window
    if (this.room.phase === "lobby" && this.room.hostGrace) {
      const gracePlayer = this.room.players.find(
        (p) => p.id === this.room.hostGrace!.playerId && p.connected
      );
      if (gracePlayer) {
        const hadOtherHost = this.room.players.some(
          (p) => p.id !== gracePlayer.id && p.isHost
        );
        for (const p of this.room.players) p.isHost = false;
        gracePlayer.isHost = true;
        this.room.hostGrace = null;
        if (hadOtherHost) {
          this.addSystemChat(txt`👑 ${gracePlayer.name}님이 복귀하여 방장 권한을 유지합니다.`);
        }
        return;
      }
    }

    // Keep any existing connected host intact — never steal host back
    const currentConnectedHost = this.room.players.find((p) => p.connected && p.isHost);
    if (currentConnectedHost) return;

    // No connected host exists: promote earliest-joined connected player
    const nextHost = this.room.players.find((p) => p.connected);
    if (!nextHost) return;

    for (const p of this.room.players) p.isHost = false;
    nextHost.isHost = true;
  }

  private reassignHost(leavingId?: string, permanent = false): void {
    const nextHost = this.room.players.find((p) => p.connected && p.id !== leavingId);
    if (!nextHost) {
      if (permanent) {
        for (const p of this.room.players) p.isHost = false;
      }
      return;
    }
    for (const p of this.room.players) p.isHost = false;
    nextHost.isHost = true;
    if (permanent) {
      this.room.creatorId = nextHost.id;
    }
    this.addSystemChat(txt`👑 방장이 ${nextHost.name}님으로 변경되었습니다.`);
  }

  // ---------- Chat & Broadcast Helpers ----------

  private pushChat(msg: ChatMessage): void {
    this.room.chat.push(msg);
    if (this.room.chat.length > 60) {
      this.room.chat = this.room.chat.slice(-60);
    }
  }

  private addSystemChat(text: string): void {
    this.pushChat({
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: "system",
      senderName: "스튜디오",
      senderColor: "#94a3b8",
      text,
      kind: "system",
      timestamp: Date.now(),
    });
  }

  private addHighlightChat(text: string): void {
    this.pushChat({
      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: "system",
      senderName: "스튜디오",
      senderColor: "#f59e0b",
      text,
      kind: "highlight",
      timestamp: Date.now(),
    });
  }

  private computeTeamScores(): { red: number; blue: number } | undefined {
    if (this.room.settings.matchFormat !== "team") return undefined;
    const norm = this.room.teamNormalizedScores ?? { red: 0, blue: 0 };
    const bonus = this.room.teamBonus ?? { red: 0, blue: 0 };
    // While a round is actively playing, preview live normalized points for this round too
    let liveRed = 0;
    let liveBlue = 0;
    if (this.room.phase === "playing" && this.room.roundWinners.length > 0) {
      for (const team of ["red", "blue"] as const) {
        const activeMembers = this.room.players.filter(
          (p) => p.connected && !p.spectator && p.team === team
        );
        const memberIds = new Set(
          this.room.players.filter((p) => p.team === team).map((p) => p.id)
        );
        const rawRoundSum = this.room.roundWinners
          .filter((w) => memberIds.has(w.playerId))
          .reduce((acc, w) => acc + w.points, 0);
        const avg = Math.round(rawRoundSum / Math.max(1, activeMembers.length));
        if (team === "red") liveRed = avg;
        else liveBlue = avg;
      }
    }
    return {
      red: norm.red + bonus.red + liveRed,
      blue: norm.blue + bonus.blue + liveBlue,
    };
  }

  private buildSnapshot(viewerId = ""): RoomSnapshot {
    this.syncConnectedFlags();
    const now = Date.now();
    const viewer = viewerId ? this.room.players.find((p) => p.id === viewerId) : undefined;
    const viewerUnlockedHint = Boolean(
      viewerId && this.room.hintUnlockedBy?.includes(viewerId)
    );
    const includeHint =
      this.room.phase === "reveal" || this.room.hintRevealed || viewerUnlockedHint;
    const pausedShiftMs =
      this.room.activeBuzz && this.room.buzzPausedAt
        ? Math.max(0, now - this.room.buzzPausedAt)
        : 0;
    // Filter team-only & broadcast-spectator-isolated chat messages
    const isActiveBroadcastDuel = this.isBroadcastDuelActive();
    const viewerIsActiveDuelist = Boolean(
      isActiveBroadcastDuel &&
        this.room.duel?.players.some((p) => p.id === viewerId)
    );
    const visibleChat = this.room.chat.filter((m) => {
      if (m.channel === "team") {
        return Boolean(viewer?.team && m.team === viewer.team);
      }
      if (m.channel === "spectator" && viewerIsActiveDuelist) {
        return false;
      }
      return true;
    });
    return {
      roomCode: this.room.roomCode,
      phase: this.room.phase,
      settings: this.room.settings,
      players: this.room.players,
      roundNumber: this.room.roundNumber,
      totalRounds: this.room.settings.totalRounds,
      briefingEndsAt: this.room.briefingEndsAt,
      roundMultiplier: this.room.roundMultiplier ?? 1,
      roundStageLabel: this.room.roundStageLabel ?? null,
      roundStartedAt: this.room.roundStartedAt ? this.room.roundStartedAt + pausedShiftMs : undefined,
      roundEndsAt: this.room.roundEndsAt ? this.room.roundEndsAt + pausedShiftMs : undefined,
      graceEndsAt: this.room.graceEndsAt,
      activeBuzz: this.room.activeBuzz,
      puzzle: this.room.currentPuzzle
        ? stripPuzzleSecrets(this.room.currentPuzzle, includeHint)
        : null,
      hintRevealed: viewerUnlockedHint || this.room.hintRevealed,
      reveal: this.room.reveal,
      revealPaused: Boolean(this.room.revealPaused),
      duelPairIds: this.room.duelPairIds,
      duel: this.room.duel
        ? projectDuelForViewer(
            this.room.duel,
            viewerId,
            now,
            Boolean(this.room.settings.broadcastSpectator)
          )
        : null,
      teamScores: this.computeTeamScores(),
      chat: visibleChat,
      serverTime: now,
    };
  }

  private sendTo(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket
    }
  }

  private broadcast(msg: ServerMessage): void {
    const raw = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(raw);
      } catch {
        // ignore closed socket
      }
    }
  }

  private broadcastState(): void {
    if (
      this.room.duel ||
      this.room.currentPuzzle ||
      this.room.settings.matchFormat === "team"
    ) {
      // Per-viewer projection keeps duel secrets, personal hints, and team-only chat private!
      for (const ws of this.ctx.getWebSockets()) {
        const att = ws.deserializeAttachment() as { playerId?: string } | null;
        const viewerId = att?.playerId ?? "";
        this.sendTo(ws, { type: "state", state: this.buildSnapshot(viewerId) });
      }
      return;
    }
    this.broadcast({ type: "state", state: this.buildSnapshot() });
  }
}
