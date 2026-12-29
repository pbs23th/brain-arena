import { MAX_NAME_LENGTH } from "../../shared/protocol";
import { tr } from "../i18n";
import { GameIcon, withIcons } from "./GameIcon";
import { apiUrl, IS_PORTAL } from "../platform/env";
import React, { useEffect, useRef, useState } from "react";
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
  /** Enter the invited room, or open a new one, without waiting for a click */
  autoEnter?: "join" | "create" | null;
  onAutoEntered?: () => void;
  /** The name comes from the portal account */
  nameLocked?: boolean;
  /** Pick another ready-made name */
  onRerollName?: () => void;
}

export const MultiplayerMenu: React.FC<Props> = ({
  playerId,
  playerName,
  setPlayerName,
  portrait, onPortrait,
  initialRoomCode,
  onEnterRoom,
  onBack,
  autoEnter = null,
  onAutoEntered,
  nameLocked = false,
  onRerollName,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [matchFormat, setMatchFormat] = useState<MatchFormat>("ffa");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const ensureName = () => {
    if (!playerName.trim()) {
      setErr(tr`먼저 닉네임을 입력해 주세요!`);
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
        body: JSON.stringify({ matchFormat, visibility, safe: IS_PORTAL }),
      });
      if (!res.ok) throw new Error(tr`방 생성에 실패했습니다.`);
      const data = (await res.json()) as { roomCode: string };
      onAutoEntered?.();
      onEnterRoom(data.roomCode);
    } catch (e) {
      setErr(e instanceof Error ? e.message : tr`방 생성 중 오류가 발생했습니다.`);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent | null, overrideCode?: string, listed = false) => {
    e?.preventDefault();
    if (!ensureName()) return;
    const code = (overrideCode ?? joinCode).trim().toUpperCase();
    if (code.length < 4) {
      setErr(tr`올바른 6자리 방 코드를 입력해 주세요.`);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(code)}`));
      if (!res.ok) throw new Error(tr`방 정보를 확인할 수 없습니다.`);
      const info = (await res.json()) as {
        exists: boolean;
        phase: string;
        playerCount: number;
        maxPlayers?: number;
        safe?: boolean;
      };
      if (!info.exists) {
        setErr(tr`방 코드 [${code}]를 찾을 수 없습니다. 코드를 다시 확인해 주세요.`);
        return;
      }
      if (IS_PORTAL && !info.safe) {
        setErr(tr`이 방에는 여기서 들어갈 수 없습니다. 새 방을 만들어 보세요.`);
        return;
      }
      const maxP = info.maxPlayers ?? 8;
      if (info.playerCount >= maxP) {
        setErr(tr`방 정원(최대 ${maxP}명)이 가득 찼습니다.`);
        setRefresh(n => n + 1);
        return;
      }
      if (listed && (info.phase !== "lobby" || info.playerCount < 1)) {
        setErr(tr`이미 시작했거나 참가자가 나간 방입니다.`);
        setRefresh(n => n + 1);
        return;
      }
      onAutoEntered?.();
      onEnterRoom(code);
    } catch (e) {
      setErr(e instanceof Error ? e.message : tr`방 참여 중 오류가 발생했습니다.`);
    } finally {
      setBusy(false);
    }
  };

  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoEnter || autoStarted.current) return;
    autoStarted.current = true;
    void (autoEnter === "join" ? handleJoinRoom(null, initialRoomCode) : handleCreateRoom());
  }, []);

  const [rooms, setRooms] = useState<{ code: string; players: number; matchFormat?: MatchFormat }[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const res = await fetch(apiUrl(IS_PORTAL ? "/api/rooms?safe=1" : "/api/rooms"), { signal: controller.signal, cache: "no-store" });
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
        <button type="button" className="register-back" onClick={onBack}>{tr`← 메뉴로`}</button>
        <section className="register-page register-host">
          <h1>{tr`멀티플레이`}</h1>
          <label className="register-name">{tr`닉네임`}
            <input value={playerName} readOnly={nameLocked} onClick={onRerollName} title={onRerollName && tr`눌러서 다른 이름 고르기`} onChange={e => setPlayerName(e.target.value)} maxLength={MAX_NAME_LENGTH} placeholder={tr`이름 입력`} />
          </label>
        <PortraitPicker portrait={portrait} onPortrait={onPortrait} />
          <div className="register-formats" role="group" aria-label={tr`방 대결 방식 선택`}>
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={matchFormat === opt.value}
                disabled={busy}
                onClick={() => setMatchFormat(opt.value)}
              >
                <span>{tr(opt.label)}</span>
                <small>{tr(opt.sub)}</small>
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
            aria-label={tr`방 공개 설정`}
          >
            {(
              [
                ["private", tr`🔒 비공개 (초대 코드)`],
                ["public", tr`🌐 공개 (방 목록 노출)`],
              ] as const
            ).map(([vis, label]) => (
              <button
                key={vis}
                type="button"
                disabled={busy}
                aria-pressed={visibility === vis}
                onClick={() => setVisibility(vis)}
                className="register-minor"
                style={{ flex: 1, paddingInline: 4 }}
              >
                {withIcons(label)}
              </button>
            ))}
          </div>
          <button className="register-create" disabled={busy} onClick={handleCreateRoom}>
            {tr(FORMAT_OPTIONS.find((o) => o.value === matchFormat)?.createLabel) ?? tr`새 방 만들기`}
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
                <GameIcon e="🔗" />{tr`초대/이전 방 [${initialRoomCode}]`}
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
                {tr`바로 입장 →`}
              </button>
            </div>
          )}
          <header><h2>{tr`대기 중인 방`}</h2><button onClick={() => setRefresh(n => n + 1)} aria-label={tr`방 목록 새로고침`} title={tr`새로고침`}>↻</button></header>
          <div className="register-list">
            {listState === "error" ? <p>{tr`방 목록을 불러오지 못했습니다.`}</p>
              : rooms.length ? rooms.map(room => {
                const cap = room.matchFormat === "duel" ? 2 : 8;
                return (
                <button key={room.code} disabled={busy || room.players >= cap} onClick={e => void handleJoinRoom(e, room.code, true)}>
                  <span className="register-room-id">
                    <b>{room.code}</b>
                    <em className="register-tag">{tr(FORMAT_TAG[room.matchFormat ?? "ffa"])}</em>
                  </span>
                  <span>{tr`${room.players}/${cap}명 · ${room.players >= cap ? tr`만원` : tr`입장 →`}`}</span>
                </button>
                );
              }) : (
                <div style={{ textAlign: "center", padding: "12px 6px" }}>
                  <p style={{ margin: "0 0 8px" }}>
                    {listState === "loading" ? tr`방을 찾는 중…` : tr`공개된 대기 방이 없습니다.`}
                  </p>
                  {listState === "ready" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateRoom()}
                      className="register-minor"
                      style={{ width: "auto", marginInline: "auto" }}
                    >
                      {tr`새 방 만들기`}
                    </button>
                  )}
                </div>
              )}
          </div>
          <form onSubmit={e => void handleJoinRoom(e)}>
            <label htmlFor="register-code">{initialRoomCode ? tr`초대받은 방 코드` : tr`초대 코드로 입장`}</label>

            <div><input id="register-code" value={joinCode} maxLength={8} autoComplete="off" placeholder={tr`방 코드 6자리`}
              onChange={e => setJoinCode(e.target.value.toUpperCase())} />
              <button disabled={busy || !joinCode.trim()}>{tr`입장`}</button></div>
          </form>
        </section>
      </div>
    </main>
  );
};