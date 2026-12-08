import React, { useEffect, useState } from "react";
import "./MultiplayerMenu.css";

interface Props {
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
  initialRoomCode,
  onEnterRoom,
  onBack,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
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
      const res = await fetch("/api/rooms", { method: "POST" });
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
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
      if (!res.ok) throw new Error("방 정보를 확인할 수 없습니다.");
      const info = (await res.json()) as { exists: boolean; phase: string; playerCount: number };
      if (!info.exists) {
        setErr(`방 코드 [${code}]를 찾을 수 없습니다. 코드를 다시 확인해 주세요.`);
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

  const [rooms, setRooms] = useState<{ code: string; players: number }[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const res = await fetch("/api/rooms", { signal: controller.signal, cache: "no-store" });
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
        <button type="button" className="register-back" onClick={onBack}>← 첫 화면</button>
        <section className="register-page register-host">
          <h1>멀티플레이</h1>
          <label className="register-name">닉네임
            <input value={playerName} onChange={e => setPlayerName(e.target.value)} maxLength={16} placeholder="이름 입력" />
          </label>
          <button className="register-create" disabled={busy} onClick={handleCreateRoom}>새 방 만들기</button>
          {err && <p role="alert" className="register-error">{err}</p>}
        </section>
        <section className="register-page register-guest">
          <header><h2>대기 중인 방</h2><button onClick={() => setRefresh(n => n + 1)} aria-label="방 목록 새로고침" title="새로고침">↻</button></header>
          <div className="register-list">
            {listState === "error" ? <p>방 목록을 불러오지 못했습니다.</p>
              : rooms.length ? rooms.map(room => (
                <button key={room.code} disabled={busy} onClick={e => void handleJoinRoom(e, room.code, true)}>
                  <b>{room.code}</b><span>{room.players}명 · 입장 →</span>
                </button>
              )) : <p>{listState === "loading" ? "방을 찾는 중…" : "현재 대기 중인 방이 없습니다."}</p>}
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