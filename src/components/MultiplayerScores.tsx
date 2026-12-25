import { PlayerName } from "./PlayerName";
import { tr } from "../i18n";
import { withIcons, withoutIcons } from "./GameIcon";
import { assetUrl, IS_PORTAL } from "../platform/env";
import React from "react";
import { Mic, MicOff } from "lucide-react";
import type { MatchFormat, TeamId, RoomSnapshot } from "../../shared/protocol";
import { PortraitMic, type LocalMic } from "./PortraitMic";
import type { StudioContestant } from "./StudioRosterBar";
import "./MultiplayerScores.css";

type Player = StudioContestant & { seat: number; team?: TeamId };
interface Props {
  players: Player[];
  format: MatchFormat;
  totals?: RoomSnapshot["teamScores"];
  turnId?: string;
  localMic?: LocalMic;
}

export function MultiplayerScores({ players, format, totals, turnId, localMic }: Props) {
  function card(p: Player, rank?: number) {
    const speaking = Boolean(p.connected && p.isSpeaking);
    const local = p.isMe ? localMic : undefined;
    const status = p.id === turnId ? tr`현재 차례` : p.statusTag || p.speechBubble;
    const MicIcon = p.voiceMuted || !p.voiceJoined ? MicOff : Mic;
    return (
      <div className="mp-card" key={p.id} data-mood={p.mood} data-turn={p.id === turnId}
        data-me={p.isMe} data-speaking={speaking} title={withoutIcons([p.name, status].filter(Boolean).join(" · "))}>
        {rank !== undefined && <b className="mp-rank">{rank}</b>}
        <img alt="" src={assetUrl(`lobby-art/portrait-${p.seat % 4}.png`)} />
        <strong><PlayerName name={p.name} /></strong>
        {!IS_PORTAL && (p.voiceJoined || speaking) && <div className="portrait-anchor">
          {local || speaking ? <PortraitMic local={local} speaking={speaking} /> :
            <span className="portrait-mic" aria-label={p.voiceMuted || !p.voiceJoined ? tr`음소거` : tr`마이크 켜짐`} role="img"><MicIcon /></span>}
        </div>}
        <b className="mp-points">{p.score}</b>
        {status && <small>{withIcons(status)}</small>}
      </div>
    );
  }

  if (format === "team") return (
    <div className="mp-teams">
      {(["red", "blue"] as const).map(team => {
        const members = players.filter(p => p.team === team);
        return <section key={team} data-team={team}>
          <h3>{team.toUpperCase()} <b>{totals?.[team] ?? members.reduce((sum,p) => sum + p.score, 0)}</b></h3>
          {members.map(p => card(p))}
        </section>;
      })}
    </div>
  );
  if (format === "duel") return (
    <div className="mp-duel">
      {players.slice(0, 2).map(p => card(p))}
      <b className="mp-vs">VS</b>
    </div>
  );
  const ranking = [...players].sort((a,b) => b.score - a.score);
  return <div className="mp-ranking">{ranking.map(p => card(p, ranking.findIndex(q => q.score === p.score) + 1))}</div>;
}
