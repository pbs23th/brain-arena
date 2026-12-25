import { PlayerName } from "./PlayerName";
import { tr } from "../i18n";
import { withIcons, withoutIcons } from "./GameIcon";
import { assetUrl } from "../platform/env";
import React from "react";
import { PortraitMic, type LocalMic } from "./PortraitMic";
import type { StudioContestant } from "./StudioRosterBar";

export function MatchRoster({ players, localMic, portrait }: { portrait?: number; players: StudioContestant[]; localMic?: LocalMic }) {
  return (
          <ul>{players.map((p, i) => (
            <li key={p.id} data-me={p.isMe} data-speaking={p.isSpeaking} data-mood={p.mood}>
              <div className="match-photo portrait-anchor">
                <img src={assetUrl('lobby-art/portrait-' + (p.isMe && portrait !== undefined ? portrait : i % 4) + '.png')} alt="" />
                <PortraitMic local={p.isMe ? localMic : undefined} speaking={Boolean(p.connected && p.isSpeaking)} />
              </div>
              <div className="match-player">
                <strong>{p.isHost && "♛ "}<PlayerName name={p.name} /></strong>
                <span title={p.speechBubble && withoutIcons(p.speechBubble)}>{withIcons(p.speechBubble || p.statusTag || (p.isSpeaking ? tr`말하는 중` : p.voiceJoined && p.voiceMuted ? tr`음소거` : ""))}</span>
              </div>
              <b className="match-score">{p.score}<small>{tr`점`}</small></b>
            </li>
          ))}</ul>
  );
}
