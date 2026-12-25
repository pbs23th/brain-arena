import { tr } from "../i18n";
import { PortraitMic, type LocalMic } from "./PortraitMic";
import React from "react";
import { Crown, Mic, MicOff } from "lucide-react";
import { CharacterAvatar, type CharacterMood } from "./CharacterAvatar";

export interface StudioContestant {
  id: string;
  name: string;
  avatarColor: string;
  score: number;
  isMe?: boolean;
  isHost?: boolean;
  connected?: boolean;
  mood: CharacterMood;
  statusTag?: string;
  speechBubble?: string;
  voiceJoined?: boolean;
  voiceMuted?: boolean;
  isSpeaking?: boolean;
}

interface Props {
  contestants: StudioContestant[];
  localMic?: LocalMic;
}

export const StudioRosterBar: React.FC<Props> = ({ contestants, localMic }) => {
  const sortedScores = [...contestants].map((c) => c.score).sort((a, b) => b - a);

  return (
    <div
      className="roster-strip scroll-thin"
      style={{
        flex: 1,
        minWidth: 0,
        gap: 18,
        padding: "2px 6px 0",
        justifyContent: "space-evenly",
      }}
    >
      {contestants.map((p) => {
        const rank = sortedScores.indexOf(p.score) + 1;
        const isLeader = rank === 1 && p.score > 0;
        const isBuzzing = p.mood === "buzzing";
        const isSolved = p.mood === "solved";
        const isWrong = p.mood === "wrong";
        const digits = String(Math.max(0, Math.floor(p.score)))
          .padStart(3, "0")
          .split("");

        const plaqueBorder = p.isSpeaking
          ? "#6fa257"
          : isBuzzing
            ? "#e0a63c"
            : isSolved
              ? "#8dbb74"
              : isWrong
                ? "#eba390"
                : p.isMe
                  ? "#e7b95a"
                  : "#7c522c";

        return (
          <div
            key={p.id}
            style={{
              position: "relative",
              minWidth: 168,
              flex: "0 1 200px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              paddingTop: 22,
              opacity: p.connected === false ? 0.52 : 1,
            }}
          >
            {/* Warm Spotlight Cone when buzzing */}
            {isBuzzing && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 148,
                  height: 112,
                  background:
                    "linear-gradient(180deg, rgba(251, 207, 102, 0.48), rgba(251, 207, 102, 0))",
                  clipPath: "polygon(26% 0%, 74% 0%, 100% 100%, 0% 100%)",
                  pointerEvents: "none",
                  animation: "buzzSpot 0.8s ease-in-out infinite",
                }}
              />
            )}

            {/* Comic Speech Bubble / Lightbulb / Status Ribbon */}
            {(p.speechBubble || p.statusTag) && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  zIndex: 5,
                  maxWidth: 186,
                  padding: "2px 10px",
                  borderRadius: 12,
                  fontSize: 11,
                  fontWeight: 900,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  background: isBuzzing
                    ? "#f5dda0"
                    : isSolved
                      ? "#dcfce7"
                      : isWrong
                        ? "#ffe4e6"
                        : "#fffdf6",
                  color: isBuzzing
                    ? "#78350f"
                    : isSolved
                      ? "#14532d"
                      : isWrong
                        ? "#881337"
                        : "#231812",
                  border: "2px solid #2b190d",
                  boxShadow: "0 4px 10px rgba(0,0,0,0.45)",
                }}
                title={p.speechBubble || p.statusTag}
              >
                {p.speechBubble || p.statusTag}
              </div>
            )}

            {/* Side-by-Side Row (matches Concept A In-Game!): 2D Character + Standing Flip-Card Scoreboard */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                gap: 6,
                marginBottom: -5,
                zIndex: 2,
              }}
            >
              <div className="portrait-anchor" style={{ filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.55))" }}>
                <CharacterAvatar
                  seedKey={p.id}
                  accentColor={p.avatarColor}
                  mood={p.mood}
                  size={68}
                />
                <PortraitMic local={p.isMe ? localMic : undefined} speaking={Boolean(p.isSpeaking)} />
              </div>

              {/* Mechanical 3-Digit Flip-Card Counter Mounted Right Next to Character */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingBottom: 6 }}>
                {/* Tiny brass binder rings on top of flip-counter */}
                <div style={{ display: "flex", gap: 18, marginBottom: -3, zIndex: 2 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", border: "2px solid #e8bf66", background: "#23160e" }} />
                  <span style={{ width: 7, height: 7, borderRadius: "50%", border: "2px solid #e8bf66", background: "#23160e" }} />
                </div>
                <div className="flip-counter" aria-label={tr`${p.score}점`}>
                  {digits.map((d, idx) => (
                    <span key={idx} className="flip-digit">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Wide Beveled Wooden Nameplate Resting Flush on the Table Horizon */}
            <div
              style={{
                position: "relative",
                zIndex: 3,
                width: "100%",
                borderRadius: 7,
                padding: "5px 9px",
                background: "linear-gradient(180deg, #684126 0%, #3d2413 100%)",
                border: `2.5px solid ${plaqueBorder}`,
                boxShadow: isBuzzing
                  ? "0 0 18px rgba(224, 166, 60, 0.55), 0 6px 12px rgba(0,0,0,0.55)"
                  : isSolved
                    ? "0 0 16px rgba(141, 187, 116, 0.45), 0 6px 12px rgba(0,0,0,0.55)"
                    : "0 6px 14px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 224, 175, 0.28)",
              }}
            >
              <div
                style={{
                  width: "100%",
                  background: p.isMe ? "#fef3c7" : "#f6eedc",
                  border: "1.5px solid #8a6035",
                  borderRadius: 4,
                  padding: "2px 7px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 900,
                  color: "#231812",
                }}
              >
                {isLeader && <Crown size={12} color="#b45309" style={{ flexShrink: 0 }} />}
                <span
                  className="mono"
                  style={{
                    fontSize: 10.5,
                    fontWeight: 900,
                    color: isLeader ? "#b45309" : "#785a3a",
                    flexShrink: 0,
                  }}
                >
                  #{rank}
                </span>
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {p.name}
                </span>
                {p.isMe && (
                  <span style={{ fontSize: 10, color: "#92400e", flexShrink: 0 }}>{tr`(나)`}</span>
                )}
                {p.voiceJoined &&
                  (p.voiceMuted ? (
                    <MicOff size={12} color="#be123c" style={{ flexShrink: 0 }} />
                  ) : (
                    <Mic
                      size={12}
                      color={p.isSpeaking ? "#16a34a" : "#785a3a"}
                      style={{ flexShrink: 0 }}
                    />
                  ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
