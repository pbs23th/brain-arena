import { DurableObject } from "cloudflare:workers";
import { randomSeed } from "../shared/prng";
import {
  DEFAULT_ROOM_SETTINGS,
  type ActiveBuzz,
  type ChatMessage,
  type ClientMessage,
  type RoomInfoResponse,
  type RoomPhase,
  type RoomPlayer,
  type RoomSettings,
  type RoomSnapshot,
  type RoundRevealInfo,
  type ServerMessage,
  type VoiceSignalPayload,
} from "../shared/protocol";
import {
  buildRoundQueue,
  generatePuzzle,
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
  roomCode: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: RoomPlayer[];
  roundQueue: PuzzleType[];
  roundNumber: number;
  roundStartedAt?: number;
  roundEndsAt?: number;
  graceEndsAt?: number;
  activeBuzz: ActiveBuzz | null;
  currentPuzzle: PuzzleInstance | null;
  hintRevealed: boolean;
  roundWinners: RoundRevealInfo["winners"];
  reveal: RoundRevealInfo | null;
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

const BUZZ_DURATION_MS = 10_000;
const RACE_GRACE_MS = 10_000;
const REVEAL_DURATION_MS = 7_500;
const WRONG_COOLDOWN_MS = 3_000;

export class BrainRoom extends DurableObject<Env> {
  private room: PersistedRoom;
  private listedCount?: number;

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
          this.room = JSON.parse(rows[0].v) as PersistedRoom;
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
      phase: "lobby",
      settings: { ...DEFAULT_ROOM_SETTINGS },
      players: [],
      roundQueue: [],
      roundNumber: 0,
      activeBuzz: null,
      currentPuzzle: null,
      hintRevealed: false,
      roundWinners: [],
      reveal: null,
      chat: [],
    };
  }

  private persist(): void {
    const connectedPlayers = this.room.players.filter((p) => p.connected);
    const count = this.room.phase === "lobby" ? connectedPlayers.length : 0;
    const directory = this.env.DIRECTORY.getByName("lobbies");
    if (this.room.initialized && this.listedCount !== count) {
      this.listedCount = count;
      this.ctx.waitUntil(
        directory.update(this.room.roomCode, count).catch((err) => {
          this.listedCount = undefined;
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

  async initRoom(roomCode: string): Promise<{ roomCode: string }> {
    if (!this.room.initialized) {
      this.room = this.createEmptyState(roomCode);
      this.room.initialized = true;
      this.addSystemChat(`방 [${roomCode}]이 생성되었습니다! 초대 코드를 공유해 친구를 불러보세요.`);
      this.ctx.waitUntil(
        this.env.DIRECTORY.getByName("lobbies")
          .recordEvent("room_created", `새 방 [${roomCode}] 생성`)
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
      await this.handleJoin(ws, msg.playerId, msg.name);
      return;
    }

    const att = ws.deserializeAttachment() as { playerId?: string } | null;
    const playerId = att?.playerId;
    if (!playerId) {
      this.sendTo(ws, { type: "error", message: "먼저 방에 입장해 주세요." });
      return;
    }

    switch (msg.type) {
      case "chat":
        this.handleChat(playerId, msg.text);
        break;
      case "update_settings":
        this.handleUpdateSettings(playerId, msg.settings);
        break;
      case "start_game":
        await this.handleStartGame(playerId);
        break;
      case "buzz":
        await this.handleBuzz(playerId);
        break;
      case "submit_answer":
        await this.handleSubmitAnswer(ws, playerId, msg.submission);
        break;
      case "request_hint":
        this.handleRequestHint(playerId);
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
        this.addSystemChat(`${player.name}님이 퇴장했습니다.`);
        if (player.isHost) {
          this.reassignHost();
        }
        this.persist();
        this.broadcastState();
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
      // 1. Buzzer timeout check
      if (this.room.activeBuzz && now >= this.room.activeBuzz.expiresAt) {
        const buzzer = this.room.players.find((p) => p.id === this.room.activeBuzz!.playerId);
        if (buzzer) {
          buzzer.lockedOut = true;
          this.addSystemChat(`⏰ ${buzzer.name}님의 부저 시간이 초과되어 이번 라운드 기회가 종료되었습니다.`);
        }
        this.room.activeBuzz = null;

        const anyEligible = this.room.players.some((p) => p.connected && !p.lockedOut);
        if (!anyEligible) {
          await this.finishCurrentRound();
          return;
        }
        this.persist();
        this.broadcastState();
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

    if (this.room.phase === "reveal" && this.room.reveal) {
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
      if (this.room.activeBuzz) deadlines.push(this.room.activeBuzz.expiresAt);
      if (this.room.graceEndsAt) deadlines.push(this.room.graceEndsAt);
      if (this.room.roundEndsAt) deadlines.push(this.room.roundEndsAt);
    } else if (this.room.phase === "reveal" && this.room.reveal) {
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

  private async handleJoin(ws: WebSocket, rawId: string, rawName: string): Promise<void> {
    const playerId = rawId.trim().slice(0, 40) || crypto.randomUUID();
    const cleanName = rawName.trim().slice(0, 16) || "뇌섹플레이어";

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

    let player = this.room.players.find((p) => p.id === playerId);
    if (player) {
      player.name = cleanName;
      player.connected = true;
    } else {
      const hasConnectedHost = this.room.players.some((p) => p.connected && p.isHost);
      if (!hasConnectedHost) {
        for (const p of this.room.players) p.isHost = false;
      }
      const color = AVATAR_COLORS[this.room.players.length % AVATAR_COLORS.length];
      player = {
        id: playerId,
        name: cleanName,
        avatarColor: color,
        score: 0,
        connected: true,
        isHost: !hasConnectedHost,
      };
      this.room.players.push(player);
      this.addSystemChat(`${player.name}님이 입장했습니다.`);
    }

    this.persist();
    this.broadcastState();
  }

  private handleChat(playerId: string, rawText: string): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;
    const text = rawText.trim().slice(0, 200);
    if (!text) return;

    const msg: ChatMessage = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: player.id,
      senderName: player.name,
      senderColor: player.avatarColor,
      text,
      kind: "user",
      timestamp: Date.now(),
    };
    this.pushChat(msg);
    this.persist();
    this.broadcast({ type: "chat", message: msg });
  }

  private handleUpdateSettings(playerId: string, patch: Partial<RoomSettings>): void {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost || this.room.phase !== "lobby") return;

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

    this.persist();
    this.broadcastState();
  }

  private async handleStartGame(playerId: string): Promise<void> {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost) return;
    if (this.room.phase !== "lobby" && this.room.phase !== "finished") return;

    // Reset scores & build fresh randomized round queue
    for (const p of this.room.players) {
      p.score = 0;
      p.solvedRank = undefined;
      p.solvedTimeMs = undefined;
      p.lockedOut = false;
      p.cooldownUntil = undefined;
    }

    this.room.roundQueue = buildRoundQueue(
      this.room.settings.enabledCategories,
      this.room.settings.totalRounds,
      randomSeed()
    );
    this.room.roundNumber = 0;
    this.addHighlightChat(
      `🎬 게임 시작! (${this.room.settings.scoringMode === "race" ? "선착순 레이스" : "예능식 부저 독점"} · 총 ${this.room.settings.totalRounds}라운드)`
    );
    const connectedCount = this.room.players.filter((p) => p.connected).length;
    this.ctx.waitUntil(
      this.env.DIRECTORY.getByName("lobbies")
        .recordEvent(
          "game_started",
          `방 [${this.room.roomCode}] 게임 시작 (${connectedCount}명 · ${this.room.settings.scoringMode === "race" ? "레이스" : "부저"} · ${this.room.settings.totalRounds}R)`
        )
        .catch(() => {})
    );

    await this.startNextRound();
  }

  private async startNextRound(): Promise<void> {
    this.room.roundNumber += 1;
    const puzzleType = this.room.roundQueue[this.room.roundNumber - 1] ?? "matchstick_eq";
    const puzzle = generatePuzzle(puzzleType, randomSeed(), this.room.settings.difficulty);

    const now = Date.now();
    this.room.phase = "playing";
    this.room.currentPuzzle = puzzle;
    this.room.hintRevealed = false;
    this.room.activeBuzz = null;
    this.room.roundWinners = [];
    this.room.reveal = null;
    this.room.roundStartedAt = now;
    this.room.roundEndsAt = now + this.room.settings.roundTimeSec * 1000;
    this.room.graceEndsAt = undefined;

    for (const p of this.room.players) {
      p.solvedRank = undefined;
      p.solvedTimeMs = undefined;
      p.lockedOut = false;
      p.cooldownUntil = undefined;
    }

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private async handleBuzz(playerId: string): Promise<void> {
    if (this.room.phase !== "playing" || this.room.settings.scoringMode !== "buzzer") return;
    if (this.room.activeBuzz) return;

    const player = this.room.players.find((p) => p.id === playerId);
    if (!player || player.lockedOut || player.solvedRank) return;

    const now = Date.now();
    this.room.activeBuzz = {
      playerId: player.id,
      playerName: player.name,
      expiresAt: now + BUZZ_DURATION_MS,
    };
    this.addHighlightChat(`🔔 ${player.name}님이 정답 부저를 눌렀습니다! (10초 안에 제출)`);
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

    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;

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
        this.room.activeBuzz = null;
        this.addSystemChat(`❌ ${player.name}님 오답! (${result.reason ?? "틀렸습니다"}) 다른 도전자에게 기회가 넘어갑니다!`);
        this.sendTo(ws, { type: "answer_result", correct: false, reason: result.reason });

        const anyEligible = this.room.players.some((p) => p.connected && !p.lockedOut);
        if (!anyEligible) {
          await this.finishCurrentRound();
          return;
        }
        this.persist();
        this.broadcastState();
        await this.scheduleNextAlarm();
        return;
      } else {
        player.cooldownUntil = now + WRONG_COOLDOWN_MS;
        this.sendTo(ws, {
          type: "answer_result",
          correct: false,
          reason: result.reason,
          cooldownUntil: player.cooldownUntil,
        });
        this.persist();
        this.broadcastState();
        return;
      }
    }

    // CORRECT!
    const elapsedMs = Math.max(0, now - (this.room.roundStartedAt ?? now));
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
    const points = basePoints + speedBonus;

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
      `🏆 ${player.name}님 ${rank}등 정답! (+${points}점 · ${(elapsedMs / 1000).toFixed(1)}초)`
    );

    if (mode === "buzzer") {
      this.room.activeBuzz = null;
      await this.finishCurrentRound();
      return;
    }

    // Race mode: check if all connected players solved, else start 10s grace countdown on 1st solve
    const allSolved = this.room.players
      .filter((p) => p.connected)
      .every((p) => p.solvedRank !== undefined);

    if (allSolved) {
      await this.finishCurrentRound();
      return;
    }

    if (rank === 1 && !this.room.graceEndsAt) {
      this.room.graceEndsAt = Math.min(this.room.roundEndsAt ?? now + RACE_GRACE_MS, now + RACE_GRACE_MS);
      this.addSystemChat(`⚡ 첫 정답자 탄생! 남은 도전자들은 10초 안에 추가 득점이 가능합니다!`);
    }

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private handleRequestHint(playerId: string): void {
    if (this.room.phase !== "playing" || this.room.hintRevealed) return;
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;

    const elapsed = Date.now() - (this.room.roundStartedAt ?? Date.now());
    if (!player.isHost && elapsed < 15_000) return;

    this.room.hintRevealed = true;
    this.addSystemChat(`💡 ${player.name}님이 힌트를 공개했습니다!`);
    this.persist();
    this.broadcastState();
  }

  private async finishCurrentRound(): Promise<void> {
    if (this.room.phase !== "playing" || !this.room.currentPuzzle) return;

    const now = Date.now();
    this.room.phase = "reveal";
    this.room.activeBuzz = null;
    this.room.graceEndsAt = undefined;
    this.room.reveal = {
      sampleAnswer: this.room.currentPuzzle.secret.sampleAnswer,
      solutionText: this.room.currentPuzzle.secret.solutionText,
      canonical: this.room.currentPuzzle.secret.canonical,
      winners: this.room.roundWinners,
      nextRoundAt: now + REVEAL_DURATION_MS,
    };

    if (this.room.roundWinners.length === 0) {
      this.addSystemChat(`⏱️ 시간 종료! 이번 라운드는 정답자가 없었습니다. (예시 정답: ${this.room.reveal.sampleAnswer})`);
    }

    this.persist();
    this.broadcastState();
    await this.scheduleNextAlarm();
  }

  private async handleManualNextRound(playerId: string): Promise<void> {
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player?.isHost || this.room.phase !== "reveal") return;
    await this.advanceFromReveal();
  }

  private async advanceFromReveal(): Promise<void> {
    if (this.room.roundNumber >= this.room.settings.totalRounds) {
      this.room.phase = "finished";
      this.room.currentPuzzle = null;
      this.room.reveal = null;
      const top = [...this.room.players].sort((a, b) => b.score - a.score)[0];
      if (top) {
        this.addHighlightChat(`👑 최종 우승: ${top.name}님 (${top.score}점)! 수고하셨습니다!`);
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
    this.room.activeBuzz = null;
    this.room.roundNumber = 0;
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

    for (const targetWs of this.ctx.getWebSockets()) {
      const att = targetWs.deserializeAttachment() as { playerId?: string } | null;
      if (att?.playerId === targetId) {
        this.sendTo(targetWs, { type: "voice_signal", fromId, payload });
      }
    }
  }

  private reassignHost(): void {
    for (const p of this.room.players) p.isHost = false;
    const nextHost = this.room.players.find((p) => p.connected);
    if (nextHost) {
      nextHost.isHost = true;
      this.addSystemChat(`👑 방장이 ${nextHost.name}님으로 변경되었습니다.`);
    }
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

  private buildSnapshot(): RoomSnapshot {
    this.syncConnectedFlags();
    return {
      roomCode: this.room.roomCode,
      phase: this.room.phase,
      settings: this.room.settings,
      players: this.room.players,
      roundNumber: this.room.roundNumber,
      totalRounds: this.room.settings.totalRounds,
      roundStartedAt: this.room.roundStartedAt,
      roundEndsAt: this.room.roundEndsAt,
      graceEndsAt: this.room.graceEndsAt,
      activeBuzz: this.room.activeBuzz,
      puzzle: this.room.currentPuzzle ? stripPuzzleSecrets(this.room.currentPuzzle) : null,
      hintRevealed: this.room.hintRevealed,
      reveal: this.room.reveal,
      chat: this.room.chat,
      serverTime: Date.now(),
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
    this.broadcast({ type: "state", state: this.buildSnapshot() });
  }
}
