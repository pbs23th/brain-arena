import { tr } from "../i18n";
import { withIcons } from "./GameIcon";
import { IS_PORTAL } from "../platform/env";
import React, { useEffect, useRef, useState } from "react";
import { Feather } from "lucide-react";
import type { ChatMessage, TeamId } from "../../shared/protocol";

interface Props {
  messages: ChatMessage[];
  onSend: (text: string, channel?: "all" | "team") => void;
  disabled?: boolean;
  title?: string;
  teamMode?: boolean;
  myTeam?: TeamId;
}

export const ChatPanel: React.FC<Props> = ({
  messages,
  onSend,
  disabled,
  title = "TABLE CHAT",
  teamMode = false,
  myTeam,
}) => {
  // Portals allow no unmoderated chat, also not from players on our own site: only the room's notices show there
  const lines = messages.filter(m => (m.kind === "user") !== IS_PORTAL);
  const [text, setText] = useState("");
  const [channel, setChannel] = useState<"all" | "team">("all");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!teamMode || !myTeam) setChannel("all");
  }, [teamMode, myTeam]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed, teamMode && myTeam ? channel : "all");
    setText("");
  };

  return (
    <div className="notepad-stack" style={{ height: "100%", minHeight: 320 }}>
      {/* Stacked Notepad Header with Sepia Double Rule */}
      <div
        style={{
          padding: "11px 14px 9px",
          background: "#fffdf6",
          borderBottom: "2px solid #c9a77c",
          textAlign: "center",
          flexShrink: 0,
        }}
      >
        <div
          className="serif-title"
          style={{
            fontSize: 15,
            fontWeight: 900,
            letterSpacing: 1.8,
            color: "#2b1b11",
          }}
        >
          {title}
        </div>
        <div
          style={{
            marginTop: 4,
            height: 1,
            background: "rgba(181, 31, 36, 0.35)",
          }}
        />
      </div>

      {/* Ruled Notepad Paper Body — stretches full height! */}
      <div
        className="notepad-lines scroll-thin"
        style={{
          flex: 1,
          minHeight: 180,
          overflowY: "auto",
          padding: "8px 14px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        {lines.length === 0 && (
          <div
            style={{
              color: "#8a7258",
              fontSize: 13,
              textAlign: "center",
              marginTop: 28,
              fontStyle: "italic",
            }}
          >
            {tr`테이블 노트에 첫 메시지를 남겨 보세요...`}
          </div>
        )}
        {lines.map((m) => {
          if (m.kind === "system") {
            return (
              <div
                key={m.id}
                style={{
                  fontSize: 12,
                  color: "#5f4934",
                  background: "rgba(234, 219, 192, 0.72)",
                  borderLeft: "3px solid #a8875b",
                  padding: "4px 9px",
                  borderRadius: 2,
                  lineHeight: 1.45,
                  fontWeight: 600,
                }}
              >
                {withIcons(m.text)}
              </div>
            );
          }
          if (m.kind === "highlight") {
            return (
              <div
                key={m.id}
                style={{
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: "#7c2d12",
                  background: "rgba(254, 243, 199, 0.92)",
                  borderLeft: "3px solid #d97706",
                  padding: "5px 9px",
                  borderRadius: 2,
                  lineHeight: 1.45,
                }}
              >
                {withIcons(m.text)}
              </div>
            );
          }
          const isTeamMsg = m.channel === "team";
          const isSpectatorMsg = m.channel === "spectator";
          return (
            <div
              key={m.id}
              style={{
                fontSize: 13.5,
                lineHeight: "29px",
                wordBreak: "break-word",
                color: "#2b1d14",
                background: isTeamMsg
                  ? m.team === "blue"
                    ? "rgba(37, 99, 235, 0.1)"
                    : "rgba(220, 38, 38, 0.1)"
                  : isSpectatorMsg
                    ? "rgba(124, 58, 237, 0.1)"
                    : undefined,
                padding: isTeamMsg || isSpectatorMsg ? "0 6px" : undefined,
                borderRadius: isTeamMsg || isSpectatorMsg ? 4 : undefined,
              }}
            >
              {isTeamMsg && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 900,
                    marginRight: 5,
                    color: m.team === "blue" ? "#1d4ed8" : "#b91c1c",
                  }}
                >
                  {tr`[팀]`}
                </span>
              )}
              {isSpectatorMsg && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 900,
                    marginRight: 5,
                    color: "#6d28d9",
                  }}
                >
                  {tr`[관전]`}
                </span>
              )}
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontWeight: 900,
                  color: "#231812",
                  marginRight: 6,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: m.senderColor,
                    display: "inline-block",
                    border: "1px solid rgba(35,24,18,0.4)",
                  }}
                />
                {m.senderName}:
              </span>
              <span style={{ fontWeight: 500, color: "#3d2d22" }}>{m.text}</span>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Notepad Bottom Input Line */}
      {/* Portals do not allow unmoderated chat: the panel only shows game messages there */}
      {!IS_PORTAL && <form
        onSubmit={handleSubmit}
        style={{
          padding: "8px 10px",
          borderTop: "1.5px solid #d3bc98",
          display: "flex",
          gap: 6,
          background: "#f7eedb",
          flexShrink: 0,
        }}
      >
        {teamMode && myTeam && (
          <button
            type="button"
            onClick={() => setChannel((c) => (c === "all" ? "team" : "all"))}
            style={{
              padding: "0 8px",
              borderRadius: 4,
              border: "1.5px solid #bfa680",
              background:
                channel === "team"
                  ? myTeam === "blue"
                    ? "#1d4ed8"
                    : "#b91c1c"
                  : "#efe2c6",
              color: channel === "team" ? "#fff" : "#3d2d22",
              fontSize: 12,
              fontWeight: 900,
              flexShrink: 0,
              cursor: "pointer",
            }}
            title={tr`전체 채팅 / 팀 전용 채팅 전환`}
          >
            {channel === "team" ? tr`팀` : tr`전체`}
          </button>
        )}
        <input
          type="text"
          className="studio-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={channel === "team" ? tr`팀에게만` : tr`메시지`}
          maxLength={200}
          disabled={disabled}
          style={{
            padding: "7px 10px",
            fontSize: 16,
            background: "#fffdf8",
            border: "1.5px solid #bfa680",
            borderRadius: 4,
          }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={disabled || !text.trim()}
          style={{ padding: "7px 11px", borderRadius: 5 }}
          aria-label={tr`전송`}
          title={tr`메시지 전송`}
        >
          <Feather size={15} />
        </button>
      </form>}
    </div>
  );
};
