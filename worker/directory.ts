import { MAX_NAME_LENGTH } from "../shared/protocol";
import { DurableObject } from "cloudflare:workers";
import type { MatchFormat, RoomPhase, ScoringMode } from "../shared/protocol";
import type { Difficulty } from "../shared/puzzles/types";
import type { Env } from "./room";

export interface AdminPlayerSummary {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  isHost: boolean;
  voiceJoined: boolean;
  voiceMuted: boolean;
}

export interface AdminRoomReport {
  code: string;
  phase: RoomPhase;
  connectedCount: number;
  totalPlayers: number;
  voiceCount: number;
  roundNumber: number;
  totalRounds: number;
  scoringMode: ScoringMode;
  difficulty: Difficulty;
  players: AdminPlayerSummary[];
}

export interface PresenceHeartbeatInput {
  sessionId: string;
  name: string;
  screen: string;
  roomCode?: string | null;
  soloMode?: string | null;
  country: string;
  city: string;
  device: string;
  ipMasked: string;
}

export interface AdminOverviewResponse {
  serverTime: number;
  summary: {
    onlineCount: number;
    activeRoomsCount: number;
    playingRoomsCount: number;
    voiceActiveCount: number;
    todayDateKst: string;
    todayVisits: number;
    todayUnique: number;
    todayRoomsCreated: number;
    todayGamesStarted: number;
    todayGamesFinished: number;
    totalVisits: number;
    totalRoomsCreated: number;
    totalGamesStarted: number;
    totalGamesFinished: number;
    byScreen: Record<string, number>;
  };
  onlineSessions: Array<{
    sessionId: string;
    name: string;
    screen: string;
    roomCode: string | null;
    soloMode: string | null;
    country: string;
    city: string;
    device: string;
    ipMasked: string;
    firstSeenAt: number;
    lastSeenAt: number;
  }>;
  rooms: Array<
    AdminRoomReport & {
      createdAt: number;
      updatedAt: number;
    }
  >;
  dailyStats: Array<{
    date: string;
    visits: number;
    uniqueSessions: number;
    roomsCreated: number;
    gamesStarted: number;
    gamesFinished: number;
  }>;
  recentEvents: Array<{
    id: number;
    ts: number;
    kind: string;
    detail: string;
  }>;
}

const ONLINE_TTL_MS = 65_000;
const ROOM_RETENTION_MS = 1000 * 60 * 60 * 6; // keep idle/empty rooms visible for 6h in admin

function getKstDateString(ts = Date.now()): string {
  const kst = new Date(ts + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export class RoomDirectory extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        players INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_rooms (
        code TEXT PRIMARY KEY,
        phase TEXT NOT NULL,
        connected_count INTEGER NOT NULL,
        total_players INTEGER NOT NULL,
        voice_count INTEGER NOT NULL,
        round_number INTEGER NOT NULL,
        total_rounds INTEGER NOT NULL,
        scoring_mode TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        players_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS active_sessions (
        session_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        screen TEXT NOT NULL,
        room_code TEXT,
        solo_mode TEXT,
        country TEXT NOT NULL,
        city TEXT NOT NULL,
        device TEXT NOT NULL,
        ip_masked TEXT NOT NULL,
        first_seen_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_stats (
        date TEXT PRIMARY KEY,
        visits INTEGER NOT NULL DEFAULT 0,
        unique_sessions INTEGER NOT NULL DEFAULT 0,
        rooms_created INTEGER NOT NULL DEFAULT 0,
        games_started INTEGER NOT NULL DEFAULT 0,
        games_finished INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS daily_uniques (
        date TEXT NOT NULL,
        session_id TEXT NOT NULL,
        PRIMARY KEY (date, session_id)
      );

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts INTEGER NOT NULL,
        kind TEXT NOT NULL,
        detail TEXT NOT NULL
      );
    `);

    try {
      ctx.storage.sql.exec("ALTER TABLE rooms ADD COLUMN match_format TEXT NOT NULL DEFAULT 'ffa'");
    } catch {
      // column already exists
    }
    try {
      ctx.storage.sql.exec("ALTER TABLE rooms ADD COLUMN safe INTEGER NOT NULL DEFAULT 0");
    } catch {
      // column already exists
    }
  }

  // ---------- Public Lobby Directory (existing API preserved) ----------

  update(code: string, players: number, matchFormat: MatchFormat = "ffa", safe = false) {
    if (players > 0) {
      this.ctx.storage.sql.exec(
        "INSERT OR REPLACE INTO rooms (code, players, match_format, safe) VALUES (?, ?, ?, ?)",
        code,
        players,
        matchFormat,
        safe ? 1 : 0
      );
    } else {
      this.ctx.storage.sql.exec("DELETE FROM rooms WHERE code = ?", code);
    }
  }

  /** `safeOnly`: only rooms without chat and typed names, for players on web game portals (CrazyGames, Poki) */
  list(safeOnly = false) {
    return this.ctx.storage.sql
      .exec<{ code: string; players: number; matchFormat: MatchFormat }>(
        "SELECT code, players, COALESCE(match_format, 'ffa') AS matchFormat FROM rooms WHERE safe >= ? ORDER BY players DESC, code",
        safeOnly ? 1 : 0
      )
      .toArray();
  }

  // ---------- Admin Telemetry & Monitoring ----------

  private ensureTodayRow(date: string): void {
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO daily_stats (date, visits, unique_sessions, rooms_created, games_started, games_finished)
       VALUES (?, 0, 0, 0, 0, 0)`,
      date
    );
  }

  recordEvent(kind: string, detail: string): void {
    const now = Date.now();
    const today = getKstDateString(now);
    this.ensureTodayRow(today);

    if (kind === "room_created") {
      this.ctx.storage.sql.exec(
        "UPDATE daily_stats SET rooms_created = rooms_created + 1 WHERE date = ?",
        today
      );
    } else if (kind === "game_started") {
      this.ctx.storage.sql.exec(
        "UPDATE daily_stats SET games_started = games_started + 1 WHERE date = ?",
        today
      );
    } else if (kind === "game_finished") {
      this.ctx.storage.sql.exec(
        "UPDATE daily_stats SET games_finished = games_finished + 1 WHERE date = ?",
        today
      );
    }

    this.ctx.storage.sql.exec(
      "INSERT INTO events (ts, kind, detail) VALUES (?, ?, ?)",
      now,
      kind,
      detail.slice(0, 200)
    );
    this.ctx.storage.sql.exec(
      "DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY id DESC LIMIT 120)"
    );
  }

  reportRoom(report: AdminRoomReport): void {
    const now = Date.now();
    const existing = this.ctx.storage.sql
      .exec<{ created_at: number }>("SELECT created_at FROM admin_rooms WHERE code = ?", report.code)
      .toArray();
    const createdAt = existing[0]?.created_at ?? now;

    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO admin_rooms
       (code, phase, connected_count, total_players, voice_count, round_number, total_rounds, scoring_mode, difficulty, players_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      report.code,
      report.phase,
      report.connectedCount,
      report.totalPlayers,
      report.voiceCount,
      report.roundNumber,
      report.totalRounds,
      report.scoringMode,
      report.difficulty,
      JSON.stringify(report.players),
      createdAt,
      now
    );
  }

  heartbeat(input: PresenceHeartbeatInput): void {
    const now = Date.now();
    const today = getKstDateString(now);
    const sid = input.sessionId.trim().slice(0, 48);
    if (!sid) return;

    this.ensureTodayRow(today);

    const existing = this.ctx.storage.sql
      .exec<{ first_seen_at: number; last_seen_at: number }>(
        "SELECT first_seen_at, last_seen_at FROM active_sessions WHERE session_id = ?",
        sid
      )
      .toArray();

    const isNewVisit = existing.length === 0 || now - existing[0].last_seen_at > 10 * 60_000;
    const firstSeenAt = existing[0]?.first_seen_at ?? now;

    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO active_sessions
       (session_id, name, screen, room_code, solo_mode, country, city, device, ip_masked, first_seen_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      sid,
      (input.name || "방문자").trim().slice(0, 24),
      input.screen.slice(0, 24),
      input.roomCode ? input.roomCode.toUpperCase().slice(0, 10) : null,
      input.soloMode ? input.soloMode.slice(0, 20) : null,
      input.country.slice(0, 12),
      input.city.slice(0, 40),
      input.device.slice(0, 48),
      input.ipMasked.slice(0, 48),
      firstSeenAt,
      now
    );

    if (isNewVisit) {
      this.ctx.storage.sql.exec("UPDATE daily_stats SET visits = visits + 1 WHERE date = ?", today);
      const seenToday = this.ctx.storage.sql
        .exec<{ c: number }>(
          "SELECT COUNT(*) as c FROM daily_uniques WHERE date = ? AND session_id = ?",
          today,
          sid
        )
        .toArray()[0]?.c;

      if (!seenToday) {
        this.ctx.storage.sql.exec(
          "INSERT OR IGNORE INTO daily_uniques (date, session_id) VALUES (?, ?)",
          today,
          sid
        );
        this.ctx.storage.sql.exec(
          "UPDATE daily_stats SET unique_sessions = unique_sessions + 1 WHERE date = ?",
          today
        );
      }
      this.recordEvent(
        "visit",
        `${(input.name || "방문자").slice(0, MAX_NAME_LENGTH)} 접속 (${input.country}${input.city ? "/" + input.city : ""} · ${input.device})`
      );
    }

    // Prune stale sessions (> 5 minutes old) & old daily_uniques (> 30 days)
    this.ctx.storage.sql.exec("DELETE FROM active_sessions WHERE last_seen_at < ?", now - 300_000);
    const cutoffDate = getKstDateString(now - 30 * 24 * 60 * 60 * 1000);
    this.ctx.storage.sql.exec("DELETE FROM daily_uniques WHERE date < ?", cutoffDate);
  }

  leavePresence(sessionId: string): void {
    const sid = sessionId.trim().slice(0, 48);
    if (!sid) return;
    this.ctx.storage.sql.exec("DELETE FROM active_sessions WHERE session_id = ?", sid);
  }

  removeAdminRoom(code: string): void {
    const clean = code.toUpperCase().trim();
    this.ctx.storage.sql.exec("DELETE FROM admin_rooms WHERE code = ?", clean);
    this.ctx.storage.sql.exec("DELETE FROM rooms WHERE code = ?", clean);
    this.recordEvent("admin", `방 [${clean}] 목록에서 정리됨`);
  }

  pruneEmptyRooms(): number {
    const rows = this.ctx.storage.sql
      .exec<{ code: string }>("SELECT code FROM admin_rooms WHERE connected_count <= 0")
      .toArray();
    this.ctx.storage.sql.exec("DELETE FROM admin_rooms WHERE connected_count <= 0");
    if (rows.length > 0) {
      this.recordEvent("admin", `빈 방 ${rows.length}개 일괄 정리`);
    }
    return rows.length;
  }

  getAdminOverview(): AdminOverviewResponse {
    const now = Date.now();
    const today = getKstDateString(now);
    const onlineCutoff = now - ONLINE_TTL_MS;

    // Clean expired rooms (empty & older than retention)
    this.ctx.storage.sql.exec(
      "DELETE FROM admin_rooms WHERE connected_count <= 0 AND updated_at < ?",
      now - ROOM_RETENTION_MS
    );

    const onlineRows = this.ctx.storage.sql
      .exec<{
        session_id: string;
        name: string;
        screen: string;
        room_code: string | null;
        solo_mode: string | null;
        country: string;
        city: string;
        device: string;
        ip_masked: string;
        first_seen_at: number;
        last_seen_at: number;
      }>(
        "SELECT * FROM active_sessions WHERE last_seen_at >= ? ORDER BY last_seen_at DESC",
        onlineCutoff
      )
      .toArray();

    const byScreen: Record<string, number> = {};
    for (const r of onlineRows) {
      byScreen[r.screen] = (byScreen[r.screen] ?? 0) + 1;
    }

    const roomRows = this.ctx.storage.sql
      .exec<{
        code: string;
        phase: RoomPhase;
        connected_count: number;
        total_players: number;
        voice_count: number;
        round_number: number;
        total_rounds: number;
        scoring_mode: ScoringMode;
        difficulty: Difficulty;
        players_json: string;
        created_at: number;
        updated_at: number;
      }>("SELECT * FROM admin_rooms ORDER BY connected_count DESC, updated_at DESC LIMIT 60")
      .toArray();

    const rooms = roomRows.map((r) => {
      let players: AdminPlayerSummary[] = [];
      try {
        players = JSON.parse(r.players_json) as AdminPlayerSummary[];
      } catch {
        players = [];
      }
      return {
        code: r.code,
        phase: r.phase,
        connectedCount: r.connected_count,
        totalPlayers: r.total_players,
        voiceCount: r.voice_count,
        roundNumber: r.round_number,
        totalRounds: r.total_rounds,
        scoringMode: r.scoring_mode,
        difficulty: r.difficulty,
        players,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });

    const dailyRows = this.ctx.storage.sql
      .exec<{
        date: string;
        visits: number;
        unique_sessions: number;
        rooms_created: number;
        games_started: number;
        games_finished: number;
      }>("SELECT * FROM daily_stats ORDER BY date DESC LIMIT 14")
      .toArray()
      .reverse();

    const totals = this.ctx.storage.sql
      .exec<{
        visits: number | null;
        rooms_created: number | null;
        games_started: number | null;
        games_finished: number | null;
      }>(
        "SELECT SUM(visits) as visits, SUM(rooms_created) as rooms_created, SUM(games_started) as games_started, SUM(games_finished) as games_finished FROM daily_stats"
      )
      .toArray()[0];

    const todayRow = dailyRows.find((d) => d.date === today);

    const recentEvents = this.ctx.storage.sql
      .exec<{ id: number; ts: number; kind: string; detail: string }>(
        "SELECT id, ts, kind, detail FROM events ORDER BY id DESC LIMIT 80"
      )
      .toArray();

    const activeRooms = rooms.filter((r) => r.connectedCount > 0);
    const playingRooms = activeRooms.filter((r) => r.phase === "playing" || r.phase === "reveal");
    const voiceActiveCount = rooms.reduce((acc, r) => acc + r.voiceCount, 0);

    return {
      serverTime: now,
      summary: {
        onlineCount: onlineRows.length,
        activeRoomsCount: activeRooms.length,
        playingRoomsCount: playingRooms.length,
        voiceActiveCount,
        todayDateKst: today,
        todayVisits: todayRow?.visits ?? 0,
        todayUnique: todayRow?.unique_sessions ?? 0,
        todayRoomsCreated: todayRow?.rooms_created ?? 0,
        todayGamesStarted: todayRow?.games_started ?? 0,
        todayGamesFinished: todayRow?.games_finished ?? 0,
        totalVisits: totals?.visits ?? 0,
        totalRoomsCreated: totals?.rooms_created ?? 0,
        totalGamesStarted: totals?.games_started ?? 0,
        totalGamesFinished: totals?.games_finished ?? 0,
        byScreen,
      },
      onlineSessions: onlineRows.map((r) => ({
        sessionId: r.session_id,
        name: r.name,
        screen: r.screen,
        roomCode: r.room_code,
        soloMode: r.solo_mode,
        country: r.country,
        city: r.city,
        device: r.device,
        ipMasked: r.ip_masked,
        firstSeenAt: r.first_seen_at,
        lastSeenAt: r.last_seen_at,
      })),
      rooms,
      dailyStats: dailyRows.map((d) => ({
        date: d.date,
        visits: d.visits,
        uniqueSessions: d.unique_sessions,
        roomsCreated: d.rooms_created,
        gamesStarted: d.games_started,
        gamesFinished: d.games_finished,
      })),
      recentEvents,
    };
  }
}
