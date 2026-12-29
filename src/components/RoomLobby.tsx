import { inviteLinkFor } from "../platform/portal";
import { FitName } from "./FitName";
import { hasLongPart, PlayerName } from "./PlayerName";
import { tr } from "../i18n";
import { GameIcon, withIcons } from "./GameIcon";
import { assetUrl, IS_PORTAL, isCloseKey } from "../platform/env";
import { SolveTimeSelect } from "./SolveTimeSelect";
import { PortraitMic, type LocalMic } from "./PortraitMic";
import React, { useEffect, useState } from "react";
import "./RoomLobby.css";
import { DUEL_GAME_METAS, type DuelGameChoice } from "../../shared/duel/types";
import type { MatchFormat, RoomSettings, RoomSnapshot, TeamId } from "../../shared/protocol";
import { ALL_CATEGORIES, CATEGORY_LABELS, type PuzzleCategory } from "../../shared/puzzles/types";

import { ChatPanel } from "./ChatPanel";
import { ConfirmModal } from "./ConfirmModal";


interface Props {
  snapshot: RoomSnapshot;
  playerId: string;
  connected: boolean;
  roomError?: string | null;
  localMic?: LocalMic;
  speakingIds?: ReadonlySet<string>;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onSetTeam: (team: TeamId, targetPlayerId?: string) => void;
  onBalanceTeams: () => void;
  onStartGame: () => void;
  onTransferHost?: (targetPlayerId: string) => void;
  onKickPlayer?: (targetPlayerId: string) => void;
  onSetDuelists?: (p1Id: string, p2Id: string) => void;
  onSendChat: (text: string, channel?: "all" | "team") => void;
  onLeave: () => void;
}

const POLAROID_TILTS = [-2.4, 1.7, -1.3, 2.2, -1.9, 1.4, -2.0, 1.8];

const DUEL_GAME_OPTIONS: Array<{ value: DuelGameChoice; label: string }> = [
  { value: "black_white", label: "흑과 백 (심리 전략전)" },
  { value: "wall_go", label: "벽바둑 (영역 전략전)" },
  { value: "blind_omok", label: "블라인드 오목 (기억 수싸움)" },
  { value: "monorail", label: "모노레일 (경로 추리전)" },
  { value: "random_deathmatch", label: "1:1 데스매치 4종 랜덤" },
  { value: "speed_puzzles", label: "기존 18종 퍼즐 1:1 스피드전" },
];

export const RoomLobby: React.FC<Props> = ({
  snapshot,
  playerId,
  connected,
  roomError,
  speakingIds,
  localMic,
  onUpdateSettings,
  onSetTeam,
  onBalanceTeams,
  onStartGame,
  onTransferHost,
  onKickPlayer,
  onSetDuelists,
  onSendChat,
  onLeave,
}) => {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [copyFallback, setCopyFallback] = useState<string | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const me = snapshot.players.find((p) => p.id === playerId);
  const isHost = Boolean(me?.isHost);

  // Our own link cannot open a portal page: the portal makes one, or players share the room code
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!IS_PORTAL) return setInviteUrl(`${window.location.origin}/?room=${snapshot.roomCode}`);
    let current = true;
    void inviteLinkFor(snapshot.roomCode).then((url) => current && setInviteUrl(url));
    return () => { current = false; };
  }, [snapshot.roomCode]);

  const copyText = async (text: string, kind: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setCopyFallback(null);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // Clipboard API blocked/unavailable fallback (F22)
      setCopyFallback(text);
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

  // Close settings sheet or fallback toast on Escape (F4)
  useEffect(() => {
    if (!settingsOpen && !copyFallback) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCloseKey(e)) {
        e.preventDefault();
        if (copyFallback) setCopyFallback(null);
        else setSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen, copyFallback]);

  const settings = snapshot.settings;
  const matchFormat: MatchFormat = settings.matchFormat ?? "ffa";
  const duelGame: DuelGameChoice = settings.duelGame ?? "black_white";
  const formatBadge =
    matchFormat === "team"
      ? tr`⚔️ 팀전`
      : matchFormat === "duel"
        ? duelGame === "speed_puzzles"
          ? tr`⚡ 1:1 스피드`
          : duelGame === "random_deathmatch"
            ? tr`🎲 1:1 랜덤`
            : tr`⚔️ 1:1 ${DUEL_GAME_METAS[duelGame].title}`
        : tr`👤 개인전`;
  const active = snapshot.players.filter(p => p.connected);
  const host = active.find(p => p.isHost) ?? active[0];
  const pairedP1 = snapshot.duelPairIds
    ? active.find((p) => p.id === snapshot.duelPairIds![0])
    : undefined;
  const pairedP2 = snapshot.duelPairIds
    ? active.find((p) => p.id === snapshot.duelPairIds![1])
    : undefined;
  const duelP1 = pairedP1 && pairedP2 && pairedP1.id !== pairedP2.id ? pairedP1 : host;
  const duelP2 =
    pairedP1 && pairedP2 && pairedP1.id !== pairedP2.id
      ? pairedP2
      : active.find((p) => p.id !== duelP1?.id);
  const duelBench = active.filter((p) => p.id !== duelP1?.id && p.id !== duelP2?.id);
  const deathmatch = matchFormat === "duel" && duelGame !== "speed_puzzles";
  const redCount = active.filter((p) => p.team === "red").length;
  const blueCount = active.filter((p) => p.team === "blue").length;
  const startBlockReason =
    deathmatch && active.length < 2
      ? tr`1:1 데스매치는 2명 이상 필요합니다`
      : matchFormat === "team" && (redCount === 0 || blueCount === 0)
        ? tr`레드·블루 팀에 최소 1명씩 필요합니다`
        : null;
  const canStart = isHost && !startBlockReason;

  const requestLeave = () => {
    if (active.length >= 2) {
      setLeaveConfirmOpen(true);
    } else {
      onLeave();
    }
  };
  const renderSeat = (p: RoomSnapshot["players"][number] | undefined, i: number) => {
    const mine = p?.id === playerId;
    const speaking = Boolean(p && speakingIds?.has(p.id));
    const destination = p?.team === "red" ? "blue" : "red";
    const canMove = active.filter(other => other.team === destination).length < 4;
    return (
      <article className="ink-card" key={p?.id ?? i} data-speaking={speaking}
        data-empty={!p} style={{ transform: `rotate(${POLAROID_TILTS[i] * (matchFormat === "duel" ? 1 : .35)}deg)` }}>
        <div className="ink-photo portrait-anchor">
          {p ? <img src={assetUrl(`lobby-art/portrait-${p.portrait ?? snapshot.players.indexOf(p) % 4}.png`)} alt="" /> :
            <span aria-hidden="true">＋</span>}
          {p && <PortraitMic local={mine ? localMic : undefined} speaking={speaking} />}
        </div>
        <strong title={p?.name} data-long={p ? hasLongPart(p.name) : undefined}>{p ? <>{p.isHost && <span className="ink-crown">♛ </span>}<FitName name={p.name} /></> : tr`초대 대기`}</strong>
        {p && <small>{mine ? tr`✓ 나` : "READY"}</small>}
        {p && matchFormat === "team" && canMove && (isHost || mine) &&
          <button className="ink-move" type="button" title={tr`${p.name} 팀 변경`}
            aria-label={tr`${p.name} 팀 변경`} onClick={() => onSetTeam(destination, p.id)}>⇄</button>}
      </article>
    );
  };
  const vs = <b className="ink-versus">VS</b>;
  return (
    <main className="ink-lobby" aria-label={tr`Brain Arena 멀티 로비`}>
      <div className="ink-desk" data-duel={matchFormat === "duel"}>
        <span className="ink-lobby-tag" aria-hidden="true">{tr`로비`}</span>
        <header className="ink-tools">
          <span className="ink-connection" data-ok={connected}>{connected ? tr`● 연결됨` : tr`○ 재연결 중`}</span>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            style={{
              background: "rgba(212, 160, 60, 0.22)",
              border: "1px solid #c59b57",
              borderRadius: 4,
              padding: "1px 7px",
              fontWeight: 800,
              color: "#f5dda0",
            }}
            title={tr`대결 방식 및 세부 설정 열기`}
          >
            {withIcons(formatBadge)}
          </button>
          {inviteUrl && <button onClick={() => copyText(inviteUrl, "link")}>{copied === "link" ? tr`복사됨` : tr`초대 링크`}</button>}
          <button onClick={requestLeave}>{tr`← 방 나가기`}</button>
        </header>
        {roomError && (
          <div
            role="alert"
            style={{
              position: "absolute",
              top: "8.2%",
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 25,
              padding: "6px 14px",
              borderRadius: 6,
              background: "rgba(153, 27, 27, 0.94)",
              border: "1.5px solid #fca5a5",
              color: "#fff5f5",
              fontSize: 12.5,
              fontWeight: 800,
              boxShadow: "0 8px 20px rgba(0,0,0,0.45)",
              whiteSpace: "nowrap",
            }}
          >
            <GameIcon e="⚠" />{roomError}
          </div>
        )}
        {copyFallback && (
          <div
            role="dialog"
            aria-label={tr`초대 코드 직접 복사`}
            style={{
              position: "absolute",
              top: "14%",
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 28,
              padding: "10px 14px",
              borderRadius: 8,
              background: "rgba(35, 22, 13, 0.96)",
              border: "2px solid #d4a03c",
              color: "#fef3c7",
              display: "flex",
              alignItems: "center",
              gap: 8,
              boxShadow: "0 12px 28px rgba(0,0,0,0.6)",
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 800 }}>{tr`직접 복사 (Ctrl+C):`}</span>
            <input
              type="text"
              readOnly
              value={copyFallback}
              onFocus={(e) => e.currentTarget.select()}
              style={{
                padding: "4px 8px",
                borderRadius: 4,
                border: "1px solid #c59b57",
                background: "#fffdf6",
                color: "#231812",
                fontSize: 12.5,
                width: 240,
              }}
            />
            <button
              type="button"
              onClick={() => setCopyFallback(null)}
              style={{
                padding: "4px 8px",
                borderRadius: 4,
                border: "1px solid #c59b57",
                background: "#5e3d1e",
                color: "#fef3c7",
                fontSize: 12,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              {tr`닫기`}
            </button>
          </div>
        )}
        <button className="ink-code" title={tr`방 코드 복사`} onClick={() => copyText(snapshot.roomCode, "code")}>
          {copied === "code" ? tr`복사됨` : "ROOM: " + snapshot.roomCode}
        </button>
        <section className="ink-seats" data-format={matchFormat} aria-label={tr`참가자`}>
          {matchFormat === "duel" ? <>
            {renderSeat(duelP1, 0)}{vs}{renderSeat(duelP2, 1)}
          </> : matchFormat === "team" ? (
            (["red", "blue"] as const).map(team => {
              const members = active.filter(p => p.team === team);
              const label = team === "red" ? "RED" : "BLUE";
              return <React.Fragment key={team}>
                {team === "blue" && vs}
                <div className="ink-team" data-team={team}>
                  <button type="button" aria-pressed={me?.team === team}
                    disabled={me?.team === team || members.length >= 4}
                    onClick={() => onSetTeam(team)}>
                    {label} · {members.length}/4 {me?.team === team ? tr`✓ 내 팀` : members.length === 4 ? tr`정원 마감` : tr`팀 선택`}
                  </button>
                  {Array.from({length:4}, (_,i) => renderSeat(members[i], i))}
                </div>
              </React.Fragment>;
            })
          ) : Array.from({length:8}, (_,i) => renderSeat(active[i], i))}
        </section>
        {matchFormat === "duel" && <section className="ink-duel-games" aria-label={tr`1:1 종목`}>
          {DUEL_GAME_OPTIONS.map(({value}) => <button type="button" key={value}
            disabled={!isHost} aria-pressed={duelGame === value}
            onClick={() => onUpdateSettings({duelGame:value})}>
            {value === "speed_puzzles" ? tr`18종 스피드전` : value === "random_deathmatch" ? tr`랜덤 대결` : tr(DUEL_GAME_METAS[value].title).split(" (")[0]}
          </button>)}
        </section>}
        {matchFormat !== "duel" && <>
        <section className="ink-console" aria-label={tr`게임 설정`}>
          {(["race","buzzer"] as const).map(mode => <button key={mode} aria-label={mode === "race" ? tr`선착순 레이스` : tr`부저 독점`} aria-pressed={settings.scoringMode === mode} disabled={!isHost} onClick={() => onUpdateSettings({scoringMode:mode})}><span>{mode === "race" ? tr`레이스` : tr`부저`}</span><i /></button>)}
          <label className="ink-round-setting"><span aria-hidden="true">{tr`${settings.totalRounds}라운드`}</span><select aria-label={tr`라운드 수`} disabled={!isHost} value={settings.totalRounds} onChange={e => onUpdateSettings({totalRounds:Number(e.target.value)})}>
            {[...new Set([3,5,7,10,settings.totalRounds])].map(n => <option key={n} value={n}>{tr`${n}라운드`}</option>)}
          </select></label>
        </section>
        <div className="ink-solve-time"><SolveTimeSelect seconds={settings.roundTimeSec} disabled={!isHost} onChange={roundTimeSec => onUpdateSettings({ roundTimeSec })} /></div>
        </>}
        <button className="ink-options" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>{tr`모드 / 설정`}</button>
        {settingsOpen && <section className="ink-sheet" aria-label={tr`세부 설정`} style={{ maxHeight: "52%", overflowY: "auto" }}>
          <button className="ink-close" onClick={() => setSettingsOpen(false)}>{tr`닫기 ×`}</button>

          {/* Match Format Selector: FFA / Team / 1v1 Duel */}
          <div style={{ marginBottom: 8 }}>
            <strong style={{ display: "block", marginBottom: 4 }}>{tr`대결 방식`}</strong>
            <div style={{ display: "flex", gap: 6 }}>
              {(
                [
                  ["ffa", tr`개인전`],
                  ["team", tr`팀전 (레드 vs 블루)`],
                  ["duel", tr`1:1 데스매치`],
                ] as const
              ).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ matchFormat: fmt })}
                  style={{
                    flex: 1,
                    padding: "5px 6px",
                    borderRadius: 4,
                    border: `1.5px solid ${matchFormat === fmt ? "#7c2d12" : "#9d8766"}`,
                    background: matchFormat === fmt ? "#d9a441" : "#efe1be",
                    fontWeight: 900,
                    fontSize: "0.9em",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {matchFormat === "team" && (
            <div style={{ marginBottom: 8, padding: "6px 8px", borderRadius: 5, background: "#ebd9b3", border: "1px solid #b59a72" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 800 }}>{tr`내 팀 선택:`}</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => onSetTeam("red")}
                    style={{
                      padding: "3px 10px",
                      borderRadius: 4,
                      border: "1.5px solid #991b1b",
                      background: me?.team === "red" ? "#dc2626" : "#fee2e2",
                      color: me?.team === "red" ? "#fff" : "#991b1b",
                      fontWeight: 900,
                    }}
                  >
                    {tr`레드 팀`}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTeam("blue")}
                    style={{
                      padding: "3px 10px",
                      borderRadius: 4,
                      border: "1.5px solid #1e40af",
                      background: me?.team === "blue" ? "#2563eb" : "#dbeafe",
                      color: me?.team === "blue" ? "#fff" : "#1e40af",
                      fontWeight: 900,
                    }}
                  >
                    {tr`블루 팀`}
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onBalanceTeams}
                      style={{
                        padding: "3px 8px",
                        borderRadius: 4,
                        border: "1px solid #785535",
                        background: "#f7ecd2",
                        fontWeight: 800,
                      }}
                    >
                      <GameIcon e="⚖" />{tr`자동 배정`}
                    </button>
                  )}
                </div>
              </div>
              <div style={{ fontSize: "0.82em", color: "#5e4933", marginTop: 4 }}>
                {tr`팀 이름을 누르면 내 팀을 선택하고, 사진의 ⇄ 버튼으로 팀을 바꿀 수 있습니다.`}
              </div>
            </div>
          )}

          {matchFormat === "duel" && (
            <div style={{ marginBottom: 8, padding: "6px 8px", borderRadius: 5, background: "#ebd9b3", border: "1px solid #b59a72" }}>
              <label style={{ display: "block", margin: 0, fontWeight: 800 }}>
                {tr`1:1 종목 `}
                <select
                  disabled={!isHost}
                  value={duelGame}
                  onChange={(e) => onUpdateSettings({ duelGame: e.target.value as DuelGameChoice })}
                  style={{ marginLeft: 4, padding: "3px 6px", fontWeight: 800 }}
                >
                  {DUEL_GAME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {tr(opt.label)}
                    </option>
                  ))}
                </select>
              </label>
              <div style={{ fontSize: "0.82em", color: "#4e3b2e", marginTop: 5, lineHeight: 1.4 }}>
                {duelGame === "speed_puzzles"
                  ? tr`기존 18종 퍼즐로 1:1 속도 대결을 진행합니다.`
                  : duelGame === "random_deathmatch"
                    ? tr`흑과 백 · 벽바둑 · 블라인드 오목 · 모노레일 중 1종이 랜덤 선택됩니다. (2명 필수)`
                    : tr(DUEL_GAME_METAS[duelGame].shortRule)}
              </div>
              {duelGame !== "speed_puzzles" && (
                <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, fontSize: "0.85em", fontWeight: 800 }}>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={Boolean(settings.broadcastSpectator)}
                    onChange={(e) => onUpdateSettings({ broadcastSpectator: e.target.checked })}
                  />
                  <GameIcon e="📺" />{tr`방송 관전 모드 (관전자에게 패·오목판 공개 · 출전자와 채팅/음성 격리)`}
                </label>
              )}
              {active.length >= 3 && (
                <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px dashed #b59a72" }}>
                  <div style={{ fontSize: "0.84em", fontWeight: 900, marginBottom: 4 }}>
                    <GameIcon e="⚔" />{tr`1:1 출전자 선택 (대기 관전자 ${duelBench.length}명: ${duelBench.map((p) => p.name).join(", ")})`}
                  </div>
                  {isHost && onSetDuelists && duelP1 && duelP2 && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <select
                        value={duelP1.id}
                        onChange={(e) => {
                          const next1 = e.target.value;
                          const next2 =
                            next1 === duelP2.id
                              ? active.find((p) => p.id !== next1)?.id ?? duelP2.id
                              : duelP2.id;
                          onSetDuelists(next1, next2);
                        }}
                        style={{ padding: "2px 6px", fontWeight: 800 }}
                      >
                        {active.map((p) => (
                          <option key={p.id} value={p.id}>
                            P1: {p.name}
                          </option>
                        ))}
                      </select>
                      <strong>VS</strong>
                      <select
                        value={duelP2.id}
                        onChange={(e) => {
                          const next2 = e.target.value;
                          const next1 =
                            next2 === duelP1.id
                              ? active.find((p) => p.id !== next2)?.id ?? duelP1.id
                              : duelP1.id;
                          onSetDuelists(next1, next2);
                        }}
                        style={{ padding: "2px 6px", fontWeight: 800 }}
                      >
                        {active.map((p) => (
                          <option key={p.id} value={p.id}>
                            P2: {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {matchFormat === "duel" && !deathmatch && <div className="ink-speed-options">
            <SolveTimeSelect seconds={settings.roundTimeSec} disabled={!isHost} onChange={roundTimeSec => onUpdateSettings({roundTimeSec})} />
            <label>{tr`라운드 `}<select disabled={!isHost} value={settings.totalRounds} onChange={e => onUpdateSettings({totalRounds:Number(e.target.value)})}>
              {[...new Set([3,5,7,10,settings.totalRounds])].map(n => <option key={n}>{n}</option>)}
            </select></label>
            <label>{tr`채점 `}<select disabled={!isHost} value={settings.scoringMode} onChange={e => onUpdateSettings({scoringMode:e.target.value as RoomSettings["scoringMode"]})}>
              <option value="race">{tr`레이스`}</option><option value="buzzer">{tr`부저`}</option>
            </select></label>
          </div>}
          {!deathmatch && (
            <>
              <label>{tr`난이도 `}<select disabled={!isHost} value={settings.difficulty} onChange={e => onUpdateSettings({difficulty:e.target.value as RoomSettings["difficulty"]})}>{(["easy","normal","hard"] as const).map((d,i) => <option key={d} value={d}>{[tr`쉬움`,tr`보통`,tr`어려움`][i]}</option>)}</select></label>
              <fieldset><legend>{tr`출제 분야`}</legend>{ALL_CATEGORIES.map(c => <label key={c}><input type="checkbox" checked={settings.enabledCategories.includes(c)} disabled={!isHost} onChange={() => toggleCategory(c)} />{tr(CATEGORY_LABELS[c])}</label>)}</fieldset>
            </>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8, paddingTop: 6, borderTop: "1px dashed #b59a72" }}>
            <label style={{ fontSize: "0.9em", display: "inline-flex", alignItems: "center", gap: 6 }}>
              {tr`방 공개`}
              <select
                disabled={!isHost}
                value={settings.visibility ?? "private"}
                onChange={(e) =>
                  onUpdateSettings({ visibility: e.target.value as RoomSettings["visibility"] })
                }
              >
                <option value="private">{tr`비공개 (초대 코드 전용)`}</option>
                <option value="public">{tr`공개 (방 목록 노출)`}</option>
              </select>
            </label>
            <label style={{ fontSize: "0.9em", display: "inline-flex", alignItems: "center", gap: 6 }}>
              {tr`중간 난입`}
              <select
                disabled={!isHost}
                value={settings.midGameJoin ?? "spectator"}
                onChange={(e) =>
                  onUpdateSettings({ midGameJoin: e.target.value as RoomSettings["midGameJoin"] })
                }
              >
                <option value="spectator">{tr`관전자로 입장`}</option>
                <option value="deny">{tr`진행 중 입장 차단`}</option>
                <option value="play">{tr`즉시 참전 허용`}</option>
              </select>
            </label>
          </div>

          {isHost && (onKickPlayer || onTransferHost) && active.filter((p) => p.id !== playerId).length > 0 && (
            <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px dashed #b59a72" }}>
              <strong style={{ display: "block", marginBottom: 4, fontSize: "0.88em" }}>{tr`참가자 관리 (방장 위임 · 강퇴)`}</strong>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {active
                  .filter((p) => p.id !== playerId)
                  .map((p) => (
                    <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <span style={{ fontSize: "0.86em", fontWeight: 800, minWidth: 0, overflowWrap: "anywhere" }}><PlayerName name={p.name} /></span>
                      <div style={{ display: "flex", gap: 5 }}>
                        {onTransferHost && (
                          <button
                            type="button"
                            onClick={() => onTransferHost(p.id)}
                            style={{
                              padding: "3px 8px",
                              borderRadius: 4,
                              border: "1px solid #92400e",
                              background: "#fef3c7",
                              color: "#78350f",
                              fontSize: "0.82em",
                              fontWeight: 800,
                            }}
                          >
                            <GameIcon e="👑" />{tr`방장 위임`}
                          </button>
                        )}
                        {onKickPlayer && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(p.id)}
                            style={{
                              padding: "3px 8px",
                              borderRadius: 4,
                              border: "1px solid #b91c1c",
                              background: "#fee2e2",
                              color: "#991b1b",
                              fontSize: "0.82em",
                              fontWeight: 800,
                            }}
                          >
                            <GameIcon e="🚫" />{tr`강퇴`}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>}
        <button
          className="ink-start"
          data-label={tr`시작`}
          disabled={!canStart}
          onClick={onStartGame}
          title={startBlockReason ?? (isHost ? tr`게임 시작` : tr`방장 시작 대기`)}
          aria-label={startBlockReason ?? (isHost ? tr`게임 시작` : tr`방장 시작 대기`)}
        >
        </button>
        {(!isHost || startBlockReason) && <p className="ink-start-note" role="status">{isHost ? startBlockReason : tr`방장 시작 대기`}</p>}
        <aside className="ink-chat" data-no-chat={IS_PORTAL}><div className="ink-chat-title" aria-hidden="true">{IS_PORTAL ? tr`메모` : tr`메모 · 채팅`}</div><ChatPanel messages={snapshot.chat} onSend={onSendChat} disabled={!connected} title={IS_PORTAL ? tr`메모` : tr`메모 · 채팅`} teamMode={matchFormat === "team"} myTeam={me?.team} /></aside>
      </div>
      <ConfirmModal
        open={leaveConfirmOpen}
        title={tr`방 나가기`}
        message={
          isHost
            ? tr`방장이 나가면 다른 참가자에게 방장 권한이 이관됩니다. 대기실에서 나가시겠습니까?`
            : tr`현재 대기실에서 나가시겠습니까?`
        }
        confirmLabel={tr`방 나가기`}
        danger
        onCancel={() => setLeaveConfirmOpen(false)}
        onConfirm={() => {
          setLeaveConfirmOpen(false);
          onLeave();
        }}
      />
    </main>
  );
};
