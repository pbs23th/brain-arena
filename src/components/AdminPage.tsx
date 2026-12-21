import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Crown,
  Headphones,
  Lock,
  LogOut,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import type { AdminOverviewResponse } from "../../worker/directory";

const ADMIN_KEY_STORAGE = "brain_arena_admin_key";

const SCREEN_LABELS: Record<string, string> = {
  home: "첫 화면",
  multi_menu: "멀티 메뉴",
  solo_menu: "싱글 메뉴",
  solo_play: "싱글 플레이",
  room_lobby: "멀티 대기실",
  room_playing: "멀티 게임 중",
};

const PHASE_LABELS: Record<string, { label: string; bg: string; color: string }> = {
  lobby: { label: "대기실", bg: "#1e3a5f", color: "#93c5fd" },
  playing: { label: "게임 중", bg: "#14532d", color: "#86efac" },
  reveal: { label: "해설 중", bg: "#713f12", color: "#fde047" },
  finished: { label: "종료", bg: "#3f3f46", color: "#d4d4d8" },
};

const EVENT_BADGE: Record<string, { label: string; color: string }> = {
  visit: { label: "접속", color: "#38bdf8" },
  room_created: { label: "방 생성", color: "#f59e0b" },
  game_started: { label: "게임 시작", color: "#34d399" },
  game_finished: { label: "게임 종료", color: "#a78bfa" },
  admin: { label: "관리", color: "#fb7185" },
};

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 60) return `${sec}초`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 ${sec % 60}초`;
  const hr = Math.floor(min / 60);
  return `${hr}시간 ${min % 60}분`;
}

function formatKstTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("ko-KR", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Seoul",
  });
}

export const AdminPage: React.FC = () => {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(ADMIN_KEY_STORAGE) || "");
  const [keyInput, setKeyInput] = useState("");
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  const fetchOverview = useCallback(async (keyToUse: string, silent = false) => {
    if (!keyToUse.trim()) return;
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", {
        headers: { Authorization: `Bearer ${keyToUse.trim()}` },
      });
      if (res.status === 401 || res.status === 503) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        sessionStorage.removeItem(ADMIN_KEY_STORAGE);
        setAuthed(false);
        setData(null);
        setError(body.error || "관리자 비밀번호가 올바르지 않습니다.");
        return;
      }
      if (!res.ok) throw new Error(`서버 응답 오류 (${res.status})`);
      const json = (await res.json()) as AdminOverviewResponse;
      sessionStorage.setItem(ADMIN_KEY_STORAGE, keyToUse.trim());
      setAdminKey(keyToUse.trim());
      setAuthed(true);
      setError(null);
      setData(json);
      setLastUpdatedAt(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : "데이터를 불러오지 못했습니다.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Auto-login if sessionStorage already holds key
  useEffect(() => {
    if (adminKey) {
      void fetchOverview(adminKey);
    }
  }, []);

  // Auto-refresh every 5 seconds while logged in
  useEffect(() => {
    if (!authed || !autoRefresh || !adminKey) return;
    const id = window.setInterval(() => {
      void fetchOverview(adminKey, true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [authed, autoRefresh, adminKey, fetchOverview]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchOverview(keyInput);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    setAdminKey("");
    setKeyInput("");
    setAuthed(false);
    setData(null);
    setError(null);
  };

  const handlePruneEmpty = async () => {
    if (!adminKey) return;
    await fetch("/api/admin/rooms/prune", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminKey}` },
    });
    void fetchOverview(adminKey, true);
  };

  const handleDeleteRoom = async (code: string) => {
    if (!adminKey) return;
    await fetch(`/api/admin/rooms/${encodeURIComponent(code)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminKey}` },
    });
    void fetchOverview(adminKey, true);
  };

  const goHome = () => {
    window.location.href = "/";
  };

  if (!authed) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "linear-gradient(160deg, #0f172a 0%, #1e293b 100%)",
          color: "#f8fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          fontFamily: '"Noto Sans KR", -apple-system, sans-serif',
        }}
      >
        <form
          onSubmit={handleLogin}
          style={{
            width: "100%",
            maxWidth: 400,
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: 16,
            padding: "32px 28px",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldCheck size={28} color="#38bdf8" />
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>뇌섹 아레나 관리자</h1>
              <div style={{ fontSize: 12.5, color: "#94a3b8" }}>실시간 접속자 · 방 현황 모니터링</div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700, color: "#cbd5e1" }}>관리자 비밀번호</label>
            <div style={{ position: "relative" }}>
              <Lock
                size={15}
                color="#64748b"
                style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
              />
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="비밀번호 입력"
                autoFocus
                style={{
                  width: "100%",
                  padding: "11px 12px 11px 36px",
                  borderRadius: 8,
                  border: "1px solid #475569",
                  background: "#0f172a",
                  color: "#f8fafc",
                  fontSize: 15,
                  outline: "none",
                }}
              />
            </div>
          </div>

          {error && (
            <div
              style={{
                padding: "9px 12px",
                borderRadius: 8,
                background: "rgba(225, 29, 72, 0.18)",
                border: "1px solid #e11d48",
                color: "#fda4af",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !keyInput.trim()}
            style={{
              padding: "12px 16px",
              borderRadius: 8,
              border: "none",
              background: "#0284c7",
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 800,
              cursor: loading ? "wait" : "pointer",
              fontFamily: "inherit",
            }}
          >
            {loading ? "확인 중..." : "관리자 로그인"}
          </button>

          <button
            type="button"
            onClick={goHome}
            style={{
              padding: "9px 12px",
              borderRadius: 8,
              border: "1px solid #334155",
              background: "transparent",
              color: "#94a3b8",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              fontFamily: "inherit",
            }}
          >
            <ArrowLeft size={14} /> 게임으로 돌아가기
          </button>
        </form>
      </div>
    );
  }

  const s = data?.summary;
  const maxDailyVisits = Math.max(1, ...(data?.dailyStats.map((d) => d.visits) ?? [1]));

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0b1120",
        color: "#e2e8f0",
        fontFamily: '"Noto Sans KR", -apple-system, sans-serif',
        padding: "20px 24px 48px",
        overflowY: "auto",
      }}
    >
      <div style={{ maxWidth: 1360, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Header Bar */}
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            paddingBottom: 14,
            borderBottom: "1px solid #1e293b",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <ShieldCheck size={28} color="#38bdf8" />
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: "#f8fafc" }}>
                뇌섹 아레나 실시간 관제실
              </h1>
              <div style={{ fontSize: 12.5, color: "#94a3b8" }}>
                기준일(KST): {s?.todayDateKst ?? "-"}
                {lastUpdatedAt && ` · 마지막 갱신 ${formatKstTime(lastUpdatedAt)}`}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 11px",
                borderRadius: 8,
                background: "#1e293b",
                border: "1px solid #334155",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
              5초 자동 갱신
            </label>

            <button
              type="button"
              onClick={() => void fetchOverview(adminKey)}
              disabled={loading}
              style={headerBtnStyle}
            >
              <RefreshCw size={14} /> 새로고침
            </button>

            <button type="button" onClick={goHome} style={headerBtnStyle}>
              <ArrowLeft size={14} /> 게임 화면
            </button>

            <button
              type="button"
              onClick={handleLogout}
              style={{ ...headerBtnStyle, borderColor: "#7f1d1d", color: "#fda4af" }}
            >
              <LogOut size={14} /> 로그아웃
            </button>
          </div>
        </header>

        {error && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: 8,
              background: "rgba(225, 29, 72, 0.16)",
              border: "1px solid #e11d48",
              color: "#fda4af",
              fontSize: 13.5,
              fontWeight: 700,
            }}
          >
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
          }}
        >
          <KpiCard
            title="현재 동시 접속자"
            value={`${s?.onlineCount ?? 0}명`}
            accent="#38bdf8"
            sub={
              s && Object.keys(s.byScreen).length > 0
                ? Object.entries(s.byScreen)
                    .map(([k, v]) => `${SCREEN_LABELS[k] ?? k} ${v}`)
                    .join(" · ")
                : "접속 중인 사용자 없음"
            }
          />
          <KpiCard
            title="활성 방 / 음성 통화"
            value={`${s?.activeRoomsCount ?? 0}방`}
            accent="#34d399"
            sub={`게임 중 ${s?.playingRoomsCount ?? 0}방 · 음성 통화 ${s?.voiceActiveCount ?? 0}명`}
          />
          <KpiCard
            title="오늘 방문 / 고유 접속"
            value={`${s?.todayVisits ?? 0}회`}
            accent="#f59e0b"
            sub={`오늘 고유 세션 ${s?.todayUnique ?? 0}명`}
          />
          <KpiCard
            title="오늘 방 생성 / 게임 시작"
            value={`${s?.todayRoomsCreated ?? 0} / ${s?.todayGamesStarted ?? 0}`}
            accent="#a78bfa"
            sub={`오늘 완료 게임 ${s?.todayGamesFinished ?? 0}판`}
          />
          <KpiCard
            title="누적 통계 (전체)"
            value={`${s?.totalVisits ?? 0}방문`}
            accent="#fb7185"
            sub={`방 ${s?.totalRoomsCreated ?? 0} · 시작 ${s?.totalGamesStarted ?? 0} · 완료 ${s?.totalGamesFinished ?? 0}`}
          />
        </section>

        {/* Main 2-Column Grid: Online Sessions + Live Rooms */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(460px, 1fr))",
            gap: 18,
          }}
        >
          {/* Online Sessions Table */}
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Users size={16} color="#38bdf8" /> 실시간 접속자 ({data?.onlineSessions.length ?? 0}명)
              </span>
              <span style={{ fontSize: 11.5, color: "#64748b" }}>최근 65초 이내 활동</span>
            </div>

            <div style={{ overflowX: "auto", maxHeight: 360, overflowY: "auto" }}>
              {!data || data.onlineSessions.length === 0 ? (
                <div style={emptyStyle}>현재 접속 중인 플레이어가 없습니다.</div>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ color: "#94a3b8", textAlign: "left", borderBottom: "1px solid #1e293b" }}>
                      <th style={thStyle}>닉네임</th>
                      <th style={thStyle}>현재 위치</th>
                      <th style={thStyle}>지역 / 기기</th>
                      <th style={thStyle}>체류 / 최근</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.onlineSessions.map((u) => (
                      <tr key={u.sessionId} style={{ borderBottom: "1px solid #1e293b" }}>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: 800, color: "#f8fafc" }}>{u.name}</div>
                          <div className="mono" style={{ fontSize: 11, color: "#64748b" }}>
                            {u.ipMasked}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "2px 8px",
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 800,
                              background: u.screen.startsWith("room") ? "#1e3a5f" : "#1e293b",
                              color: u.screen.startsWith("room") ? "#93c5fd" : "#cbd5e1",
                            }}
                          >
                            {SCREEN_LABELS[u.screen] ?? u.screen}
                            {u.roomCode ? ` [${u.roomCode}]` : ""}
                            {u.soloMode ? ` (${u.soloMode === "ai_duel" ? "AI대결" : "연습"})` : ""}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ color: "#cbd5e1" }}>
                            {u.country}
                            {u.city ? ` · ${u.city}` : ""}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748b" }}>{u.device}</div>
                        </td>
                        <td style={tdStyle} className="mono">
                          <div style={{ color: "#e2e8f0" }}>
                            {formatDuration(data.serverTime - u.firstSeenAt)}
                          </div>
                          <div style={{ fontSize: 11, color: "#34d399" }}>
                            {Math.max(0, Math.round((data.serverTime - u.lastSeenAt) / 1000))}초 전
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Live Rooms Monitor */}
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Activity size={16} color="#34d399" /> 멀티플레이 방 현황 ({data?.rooms.length ?? 0}개)
              </span>
              <button
                type="button"
                onClick={() => void handlePruneEmpty()}
                style={{
                  padding: "4px 9px",
                  borderRadius: 6,
                  border: "1px solid #475569",
                  background: "#0f172a",
                  color: "#cbd5e1",
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                빈 방 정리
              </button>
            </div>

            <div style={{ maxHeight: 360, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
              {!data || data.rooms.length === 0 ? (
                <div style={emptyStyle}>최근 생성된 방이 없습니다.</div>
              ) : (
                data.rooms.map((r) => {
                  const badge = PHASE_LABELS[r.phase] ?? PHASE_LABELS.lobby;
                  return (
                    <div
                      key={r.code}
                      style={{
                        padding: "11px 13px",
                        borderRadius: 10,
                        background: "#0f172a",
                        border: `1px solid ${r.connectedCount > 0 ? "#334155" : "#1e293b"}`,
                        opacity: r.connectedCount > 0 ? 1 : 0.6,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span className="mono" style={{ fontSize: 15, fontWeight: 900, color: "#f8fafc" }}>
                            {r.code}
                          </span>
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 800,
                              background: badge.bg,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span style={{ fontSize: 12, color: "#94a3b8" }}>
                            {r.scoringMode === "race" ? "레이스" : "부저"} · {r.difficulty} · {r.roundNumber}/
                            {r.totalRounds}R
                          </span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span className="mono" style={{ fontSize: 12.5, fontWeight: 800, color: "#38bdf8" }}>
                            {r.connectedCount}명
                          </span>
                          {r.voiceCount > 0 && (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                                fontSize: 11.5,
                                color: "#34d399",
                                fontWeight: 800,
                              }}
                            >
                              <Headphones size={12} /> {r.voiceCount}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteRoom(r.code)}
                            title="목록에서 제거"
                            style={{
                              background: "transparent",
                              border: "none",
                              color: "#64748b",
                              cursor: "pointer",
                              padding: 3,
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {r.players.length > 0 && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {r.players.map((p) => (
                            <span
                              key={p.id}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "3px 8px",
                                borderRadius: 6,
                                fontSize: 11.5,
                                background: p.connected ? "#1e293b" : "#111827",
                                color: p.connected ? "#e2e8f0" : "#64748b",
                                border: "1px solid #334155",
                              }}
                            >
                              {p.isHost && <Crown size={11} color="#f59e0b" />}
                              <span>{p.name}</span>
                              <span className="mono" style={{ color: "#94a3b8" }}>
                                {p.score}pt
                              </span>
                              {p.voiceJoined &&
                                (p.voiceMuted ? (
                                  <MicOff size={11} color="#fb7185" />
                                ) : (
                                  <Headphones size={11} color="#34d399" />
                                ))}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Bottom 2-Column Grid: 14-Day Daily Stats + Live Event Feed */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(460px, 1fr))",
            gap: 18,
          }}
        >
          {/* Daily Traffic Bar Chart */}
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span>📊 최근 14일 일별 접속 추이 (KST)</span>
              <span style={{ fontSize: 11.5, color: "#64748b" }}>파랑: 방문 / 초록: 고유 접속자</span>
            </div>

            {!data || data.dailyStats.length === 0 ? (
              <div style={emptyStyle}>아직 집계된 일별 데이터가 없습니다.</div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 8,
                  height: 210,
                  paddingTop: 18,
                  overflowX: "auto",
                }}
              >
                {data.dailyStats.map((d) => {
                  const visitPct = Math.max(6, Math.round((d.visits / maxDailyVisits) * 100));
                  const uniqPct = Math.max(4, Math.round((d.uniqueSessions / maxDailyVisits) * 100));
                  return (
                    <div
                      key={d.date}
                      style={{
                        flex: "1 0 38px",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: 6,
                      }}
                      title={`${d.date} | 방문 ${d.visits} · 고유 ${d.uniqueSessions} · 방 ${d.roomsCreated} · 게임 ${d.gamesStarted}`}
                    >
                      <span className="mono" style={{ fontSize: 10.5, color: "#94a3b8" }}>
                        {d.visits}
                      </span>
                      <div
                        style={{
                          width: "100%",
                          height: 135,
                          display: "flex",
                          alignItems: "flex-end",
                          justifyContent: "center",
                          gap: 3,
                        }}
                      >
                        <div
                          style={{
                            width: 12,
                            height: `${visitPct}%`,
                            borderRadius: "4px 4px 0 0",
                            background: "#38bdf8",
                          }}
                        />
                        <div
                          style={{
                            width: 10,
                            height: `${uniqPct}%`,
                            borderRadius: "4px 4px 0 0",
                            background: "#34d399",
                          }}
                        />
                      </div>
                      <span className="mono" style={{ fontSize: 10, color: "#64748b" }}>
                        {d.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Event Log */}
          <div style={panelStyle}>
            <div style={panelHeaderStyle}>
              <span>📜 최근 접속 · 게임 로그 ({data?.recentEvents.length ?? 0}건)</span>
              <span style={{ fontSize: 11.5, color: "#64748b" }}>최신순</span>
            </div>

            <div style={{ maxHeight: 240, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
              {!data || data.recentEvents.length === 0 ? (
                <div style={emptyStyle}>아직 기록된 이벤트가 없습니다.</div>
              ) : (
                data.recentEvents.map((ev) => {
                  const tag = EVENT_BADGE[ev.kind] ?? { label: ev.kind, color: "#94a3b8" };
                  return (
                    <div
                      key={ev.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 9px",
                        borderRadius: 6,
                        background: "#0f172a",
                        fontSize: 12.5,
                      }}
                    >
                      <span className="mono" style={{ fontSize: 11, color: "#64748b", flexShrink: 0 }}>
                        {formatKstTime(ev.ts)}
                      </span>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          color: tag.color,
                          border: `1px solid ${tag.color}55`,
                          borderRadius: 4,
                          padding: "1px 6px",
                          flexShrink: 0,
                        }}
                      >
                        {tag.label}
                      </span>
                      <span style={{ color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {ev.detail}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{ title: string; value: string; sub: string; accent: string }> = ({
  title,
  value,
  sub,
  accent,
}) => (
  <div
    style={{
      background: "#111827",
      border: "1px solid #1e293b",
      borderTop: `3px solid ${accent}`,
      borderRadius: 12,
      padding: "16px 18px",
      display: "flex",
      flexDirection: "column",
      gap: 6,
    }}
  >
    <div style={{ fontSize: 12.5, fontWeight: 700, color: "#94a3b8" }}>{title}</div>
    <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: "#f8fafc" }}>
      {value}
    </div>
    <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.4 }}>{sub}</div>
  </div>
);

const headerBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "7px 12px",
  borderRadius: 8,
  border: "1px solid #334155",
  background: "#1e293b",
  color: "#e2e8f0",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: "inherit",
};

const panelStyle: React.CSSProperties = {
  background: "#111827",
  border: "1px solid #1e293b",
  borderRadius: 14,
  padding: "16px 18px",
  display: "flex",
  flexDirection: "column",
  gap: 12,
};

const panelHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  fontSize: 14.5,
  fontWeight: 800,
  color: "#f8fafc",
  paddingBottom: 8,
  borderBottom: "1px solid #1e293b",
};

const thStyle: React.CSSProperties = {
  padding: "6px 8px",
  fontWeight: 700,
  fontSize: 12,
};

const tdStyle: React.CSSProperties = {
  padding: "8px 8px",
  verticalAlign: "middle",
};

const emptyStyle: React.CSSProperties = {
  padding: "32px 12px",
  textAlign: "center",
  color: "#64748b",
  fontSize: 13.5,
};
