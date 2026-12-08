import { SolveTimeSelect } from "./SolveTimeSelect";
import { PortraitMic, type LocalMic } from "./PortraitMic";
import React, { useState } from "react";
import "./RoomLobby.css";
import type { RoomSettings, RoomSnapshot } from "../../shared/protocol";
import { ALL_CATEGORIES, CATEGORY_LABELS, type PuzzleCategory } from "../../shared/puzzles/types";

import { ChatPanel } from "./ChatPanel";


interface Props {
  snapshot: RoomSnapshot;
  playerId: string;
  connected: boolean;
  localMic: LocalMic;
  speakingIds?: ReadonlySet<string>;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onStartGame: () => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
}

const POLAROID_TILTS = [-2.4, 1.7, -1.3, 2.2, -1.9, 1.4, -2.0, 1.8];

export const RoomLobby: React.FC<Props> = ({
  snapshot,
  playerId,
  connected,
  speakingIds,
  localMic,
  onUpdateSettings,
  onStartGame,
  onSendChat,
  onLeave,
}) => {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const me = snapshot.players.find((p) => p.id === playerId);
  const isHost = Boolean(me?.isHost);

  const inviteUrl = `${window.location.origin}/?room=${snapshot.roomCode}`;

  const copyText = async (text: string, kind: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const toggleCategory = (cat: PuzzleCategory) => {
    if (!isHost) return;
    const cur = snapshot.settings.enabledCategories;
    const has = cur.includes(cat);
    if (has && cur.length <= 1) return;
    const next = has ? cur.filter((c) => c !== cat) : [...cur, cat];
    onUpdateSettings({ enabledCategories: next });
  };

  const [settingsOpen, setSettingsOpen] = useState(false);
  const settings = snapshot.settings;
  const seats = Array.from({ length: Math.max(4, snapshot.players.length) }, (_, i) => snapshot.players[i]);
  return (
    <main className="ink-lobby" aria-label="Brain Arena 멀티 로비">
      <div className="ink-desk">
        <header className="ink-tools">
          <span>{connected ? "● 연결됨" : "○ 재연결 중"}</span>
          <button onClick={() => copyText(inviteUrl, "link")}>{copied === "link" ? "복사됨" : "초대 링크"}</button>
          <button onClick={onLeave}>나가기</button>
        </header>
        <button className="ink-code" title="방 코드 복사" onClick={() => copyText(snapshot.roomCode, "code")}>
          {copied === "code" ? "복사됨" : "ROOM: " + snapshot.roomCode}
        </button>
        <section className="ink-seats" aria-label="참가자">
          {seats.map((p, i) => (
            <article
              className="ink-card"
              key={p?.id ?? i}
              style={{
                transform: 'rotate(' + POLAROID_TILTS[i % 8] + 'deg)',
                boxShadow: p && speakingIds?.has(p.id) ? "0 0 0 2.5px #22c55e, 0 0 14px #22c55e99" : undefined,
              }}
            >
              <div className="ink-photo portrait-anchor">{p ? <img src={'/lobby-art/portrait-' + i % 4 + '.png'} alt="" /> : <span>빈자리</span>}{p && <PortraitMic local={p.id === playerId ? localMic : undefined} speaking={Boolean(p.connected && speakingIds?.has(p.id))} />}</div>
              <strong title={p?.name}>
                {p
                  ? (p.isHost ? "♛ " : "") +
                    p.name +
                    (p.voiceJoined ? (speakingIds?.has(p.id) ? " 🎙️" : p.voiceMuted ? " 🔇" : " 🎧") : "")
                  : "초대 대기"}
              </strong>
              {p && <small>{p.connected ? "READY" : "OFFLINE"}{p.id === playerId ? " · 나" : ""}</small>}
            </article>
          ))}
        </section>
        <section className="ink-console" aria-label="게임 설정">
          {(["race","buzzer"] as const).map(mode => <button key={mode} aria-label={mode === "race" ? "선착순 레이스" : "부저 독점"} aria-pressed={settings.scoringMode === mode} disabled={!isHost} onClick={() => onUpdateSettings({scoringMode:mode})}><span>{mode.toUpperCase()}</span><i /></button>)}
          <label className="ink-round-setting"><span aria-hidden="true">{settings.totalRounds}</span><select aria-label="라운드 수" disabled={!isHost} value={settings.totalRounds} onChange={e => onUpdateSettings({totalRounds:Number(e.target.value)})}>
            {[...new Set([3,5,7,10,settings.totalRounds])].map(n => <option key={n} value={n}>{n} ROUNDS</option>)}
          </select></label>
        </section>
        <div className="ink-solve-time"><SolveTimeSelect seconds={settings.roundTimeSec} disabled={!isHost} onChange={roundTimeSec => onUpdateSettings({ roundTimeSec })} /></div>
        <button className="ink-options" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>세부 설정</button>
        {settingsOpen && <section className="ink-sheet" aria-label="세부 설정">
          <button className="ink-close" onClick={() => setSettingsOpen(false)}>닫기 ×</button>
          <label>난이도 <select disabled={!isHost} value={settings.difficulty} onChange={e => onUpdateSettings({difficulty:e.target.value as RoomSettings["difficulty"]})}>{(["easy","normal","hard"] as const).map((d,i) => <option key={d} value={d}>{["쉬움","보통","어려움"][i]}</option>)}</select></label>

          <fieldset><legend>출제 분야</legend>{ALL_CATEGORIES.map(c => <label key={c}><input type="checkbox" checked={settings.enabledCategories.includes(c)} disabled={!isHost} onChange={() => toggleCategory(c)} />{CATEGORY_LABELS[c]}</label>)}</fieldset>
        </section>}
        <button className="ink-start" disabled={!isHost} onClick={onStartGame} aria-label={isHost ? "게임 시작" : "방장 시작 대기"}>{!isHost && <span>방장 시작 대기</span>}</button>
        <aside className="ink-chat"><ChatPanel messages={snapshot.chat} onSend={onSendChat} disabled={!connected} title="NOTES & CHAT" /></aside>
      </div>
    </main>
  );
};
