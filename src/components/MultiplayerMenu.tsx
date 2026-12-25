import { apiUrl } from "../platform/env";
import React, { useEffect, useState } from "react";
import type { MatchFormat } from "../../shared/protocol";
import "./MultiplayerMenu.css";

import { PortraitPicker, type PortraitProps } from "./PortraitPicker";

const FORMAT_OPTIONS: Array<{ value: MatchFormat; label: string; sub: string; createLabel: string }> = [
  { value: "ffa", label: "개인전", sub: "최대 8명", createLabel: "개인전 방 만들기" },
  { value: "team", label: "팀전", sub: "최대 4:4", createLabel: "팀전 방 만들기" },
  { value: "duel", label: "1:1", sub: "데스매치", createLabel: "1:1 방 만들기" },
];

const FORMAT_TAG: Record<MatchFormat, string> = {
  ffa: "개인전",
  team: "팀전",
  duel: "1:1",
};

interface Props extends PortraitProps {
  playerId: string;
  playerName: string;
  setPlayerName: (name: string) => void;
  initialRoomCode: string;
  onEnterRoom: (roomCode: string) => void;
  onBack: () => void;
}

export const MultiplayerMenu: React.FC<Props> = ({
  playerId,
  playerName,
  setPlayerName,
  portrait, onPortrait,
  initialRoomCode,
  onEnterRoom,
  onBack,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [matchFormat, setMatchFormat] = useState<MatchFormat>("ffa");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const ensureName = () => {
    if (!playerName.trim()) {
      setErr("먼저 닉네임을 입력해 주세요!");
      return false;
    }
    setErr(null);
    return true;
  };

  const handleCreateRoom = async () => {
    if (!ensureName()) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(apiUrl("/api/rooms"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchFormat, visibility }),
      });
      if (!res.ok) throw new Error("방 생성에 실패했습니다.");
      const data = (await res.json()) as { roomCode: string };
      onEnterRoom(data.roomCode);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "방 생성 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent, overrideCode?: string, listed = false) => {
    e.preventDefault();
    if (!ensureName()) return;
    const code = (overrideCode ?? joinCode).trim().toUpperCase();
    if (code.length < 4) {
      setErr("올바른 6자리 방 코드를 입력해 주세요.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(code)}`));
      if (!res.ok) throw new Error("방 정보를 확인할 수 없습니다.");
      const info = (await res.json()) as {
        exists: boolean;
        phase: string;
        playerCount: number;
        maxPlayers?: number;
      };
      if (!info.exists) {
        setErr(`방 코드 [${code}]를 찾을 수 없습니다. 코드를 다시 확인해 주세요.`);
        return;
      }
      const maxP = info.maxPlayers ?? 8;
      if (info.playerCount >= maxP) {
        setErr(`방 정원(최대 ${maxP}명)이 가득 찼습니다.`);
        setRefresh(n => n + 1);
        return;
      }
      if (listed && (info.phase !== "lobby" || info.playerCount < 1)) {
        setErr("이미 시작했거나 참가자가 나간 방입니다.");
        setRefresh(n => n + 1);
        return;
      }
      onEnterRoom(code);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "방 참여 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const [rooms, setRooms] = useState<{ code: string; players: number; matchFormat?: MatchFormat }[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const res = await fetch(apiUrl("/api/rooms"), { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = await res.json() as { rooms: typeof rooms };
        if (!controller.signal.aborted) { setRooms(data.rooms); setListState("ready"); }
      } catch {
        if (!controller.signal.aborted) setListState("error");
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(load, 5000);
      }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [refresh]);

  return (
    <main className="register-screen">
      <div className="register-book">
        <button type="button" className="register-back" onClick={onBack}>← 메뉴로</button>
        <section className="register-page register-host">
          <h1>멀티플레이</h1>
          <label className="register-name">닉네임
            <input value={playerName} onChange={e => setPlayerName(e.target.value)} maxLength={16} placeholder="이름 입력" />
          </label>
        <PortraitPicker portrait={portrait} onPortrait={onPortrait} />
          <div className="register-formats" role="group" aria-label="방 대전 방식 선택">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={matchFormat === opt.value}
                disabled={busy}
                onClick={() => setMatchFormat(opt.value)}
              >
                <span>{opt.label}</span>
                <small>{opt.sub}</small>
              </button>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              gap: 6,
              width: "min(100%, 19em)",
              justifyContent: "center",
            }}
            role="group"
            aria-label="방 공개 설정"
          >
            {(
              [
                ["private", "🔒 비공개 (초대코드)"],
                ["public", "🌐 공개 (방 목록 노출)"],
              ] as const
            ).map(([vis, label]) => (
              <button
                key={vis}
                type="button"
                disabled={busy}
                aria-pressed={visibility === vis}
                onClick={() => setVisibility(vis)}
                style={{
                  flex: 1,
                  padding: "4px 6px",
                  borderRadius: 4,
                  fontSize: "clamp(11px, 0.9cqw, 13px)",
                  fontWeight: 800,
                  border: `1.5px solid ${visibility === vis ? "#bf9b5c" : "#9e8052"}`,
                  background: visibility === vis ? "#354437" : "#fff6de77",
                  color: visibility === vis ? "#fff1cd" : "#352517",
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="register-create" disabled={busy} onClick={handleCreateRoom}>
            {FORMAT_OPTIONS.find((o) => o.value === matchFormat)?.createLabel ?? "새 방 만들기"}
          </button>
          {err && <p role="alert" className="register-error">{err}</p>}
        </section>
        <section className="register-page register-guest">
          {initialRoomCode && (
            <div
              style={{
                width: "100%",
                padding: "8px 10px",
                marginBottom: 8,
                borderRadius: 6,
                background: "#fef3c7",
                border: "1.5px solid #b45309",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 900, color: "#78350f" }}>
                🔗 초대/이전 방 [{initialRoomCode}]
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => void handleJoinRoom(e, initialRoomCode, false)}
                style={{
                  padding: "4px 10px",
                  borderRadius: 4,
                  border: "1px solid #78350f",
                  background: "#b45309",
                  color: "#fffbeb",
                  fontSize: 12,
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                바로 입장 →
              </button>
            </div>
          )}
          <header><h2>대기 중인 방</h2><button onClick={() => setRefresh(n => n + 1)} aria-label="방 목록 새로고침" title="새로고침">↻</button></header>
          <div className="register-list">
            {listState === "error" ? <p>방 목록을 불러오지 못했습니다.</p>
              : rooms.length ? rooms.map(room => {
                const cap = room.matchFormat === "duel" ? 2 : 8;
                return (
                <button key={room.code} disabled={busy || room.players >= cap} onClick={e => void handleJoinRoom(e, room.code, true)}>
                  <span className="register-room-id">
                    <b>{room.code}</b>
                    <em className="register-tag">{FORMAT_TAG[room.matchFormat ?? "ffa"]}</em>
                  </span>
                  <span>{room.players}/{cap}명 · {room.players >= cap ? "만원" : "입장 →"}</span>
                </button>
                );
              }) : (
                <div style={{ textAlign: "center", padding: "12px 6px" }}>
                  <p style={{ margin: "0 0 8px" }}>
                    {listState === "loading" ? "방을 찾는 중…" : "공개된 대기 방이 없습니다."}
                  </p>
                  {listState === "ready" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateRoom()}
                      style={{
                        padding: "5px 12px",
                        borderRadius: 5,
                        border: "1.5px solid #8a6436",
                        background: "#efe1be",
                        color: "#2b1d14",
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      + 지금 바로 새 방 만들기
                    </button>
                  )}
                </div>
              )}
          </div>
          <form onSubmit={e => void handleJoinRoom(e)}>
            <label htmlFor="register-code">{initialRoomCode ? "초대받은 방 코드" : "초대 코드로 입장"}</label>

            <div><input id="register-code" value={joinCode} maxLength={8} autoComplete="off" placeholder="방 코드 6자리"
              onChange={e => setJoinCode(e.target.value.toUpperCase())} />
              <button disabled={busy || !joinCode.trim()}>입장</button></div>
          </form>
        </section>
      </div>
    </main>
  );
};