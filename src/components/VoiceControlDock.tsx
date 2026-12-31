import { isCloseKey } from "../platform/env";
import { hasBlockingDialog } from "../platform/keyboard";
import { tr } from "../i18n";
import { GameIcon } from "./GameIcon";
import React, { useEffect, useRef, useState } from "react";
import { useRestoreFocus } from "../hooks/useRestoreFocus";
import {
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  PhoneOff,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { RoomPlayer } from "../../shared/protocol";
import type { VoiceChatController } from "../hooks/useVoiceChat";

interface Props {
  players: RoomPlayer[];
  playerId: string;
  connected: boolean;
  voice: VoiceChatController;
}

export const VoiceControlDock: React.FC<Props> = ({
  players,
  playerId,
  connected,
  voice,
}) => {
  const [mixerOpen, setMixerOpen] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useRestoreFocus(mixerOpen, closeBtnRef);

  // Close voice mixer popover on Escape (F4) without leaking to underlying menus/matches
  useEffect(() => {
    if (!mixerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCloseKey(e) && !hasBlockingDialog()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMixerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [mixerOpen]);

  const voiceMembers = players.filter((p) => p.connected && p.voiceJoined);
  const amSpeaking = voice.speakingIds.has(playerId);

  return (
    <div
      className="corner-dock dock-voice"
      style={{
        position: "fixed",
        left: 16,
        bottom: 14,
        zIndex: 45,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 8,
        fontFamily: '"Noto Sans KR", sans-serif',
      }}
    >
      {/* Mic Error Banner + Listen-Only Fallback */}
      {voice.error && (
        <div
          style={{
            maxWidth: 340,
            padding: "10px 12px",
            borderRadius: 8,
            background: "#2e1713f2",
            border: "1.5px solid #e11d48",
            color: "#ffe4e6",
            fontSize: 12.5,
            lineHeight: 1.5,
            boxShadow: "0 10px 24px rgba(0, 0, 0, 0.55)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
            <span>{voice.error}</span>
            <button
              type="button"
              onClick={voice.clearError}
              style={{
                background: "transparent",
                border: "none",
                color: "#f0b8a8",
                cursor: "pointer",
                padding: 2,
                flexShrink: 0,
              }}
              aria-label={tr`닫기`}
            >
              <X size={14} />
            </button>
          </div>
          {!voice.joined && (
            <button
              type="button"
              onClick={() => void voice.joinVoice({ listenOnly: true })}
              style={{
                alignSelf: "flex-start",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 10px",
                borderRadius: 5,
                border: "1.5px solid #d4a03c",
                background: "#4a2e14",
                color: "#fef3c7",
                fontSize: 12,
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <Headphones size={13} />{tr` 마이크 없이 듣기만 참여`}
            </button>
          )}
        </div>
      )}

      {/* Participant Volume & Mute Mixer Popover */}
      {voice.joined && mixerOpen && (
        <div
          style={{
            width: 300,
            padding: "11px 13px",
            borderRadius: 10,
            background: "rgba(32, 20, 12, 0.96)",
            border: "2px solid #a78553",
            color: "#f8e7bc",
            boxShadow: "0 14px 32px rgba(0, 0, 0, 0.62)",
            display: "flex",
            flexDirection: "column",
            gap: 9,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingBottom: 6,
              borderBottom: "1px solid rgba(212, 160, 60, 0.3)",
              fontSize: 12.5,
              fontWeight: 900,
            }}
          >
            <span><GameIcon e="🎧" />{tr`음성 채널 참여자 (${voiceMembers.length}명)`}</span>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => setMixerOpen(false)}
              style={{
                background: "transparent",
                border: "none",
                color: "#cbb391",
                cursor: "pointer",
                padding: 2,
              }}
              aria-label={tr`닫기`}
            >
              <X size={14} />
            </button>
          </div>

          {!voice.listenOnly && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                paddingBottom: 7,
                borderBottom: "1px solid rgba(212, 160, 60, 0.25)",
                fontSize: 12,
              }}
            >
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={voice.pttMode}
                  onChange={(e) => voice.setPttMode(e.target.checked)}
                />
                <span>{tr`눌러서 말하기 (PTT · V 키 홀드)`}</span>
              </label>
              {voice.audioInputs.length > 0 && (
                <label style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 11.5, color: "#d6ba91" }}>
                  <span>{tr`마이크 입력 장치`}</span>
                  <select
                    value={voice.selectedDeviceId}
                    onChange={(e) => void voice.selectInputDevice(e.target.value)}
                    style={{
                      padding: "4px 6px",
                      borderRadius: 5,
                      border: "1px solid #8a6436",
                      background: "#26170e",
                      color: "#f8e7bc",
                      fontSize: 11.5,
                      fontFamily: "inherit",
                    }}
                  >
                    <option value="">{tr`시스템 기본 마이크`}</option>
                    {voice.audioInputs.map((mic) => (
                      <option key={mic.deviceId} value={mic.deviceId}>
                        {mic.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 240, overflowY: "auto" }}>
            {voiceMembers.map((p) => {
              const isMe = p.id === playerId;
              const isSpeaking = voice.speakingIds.has(p.id);
              const status = voice.peerStatuses[p.id];
              const vol = voice.peerVolumes[p.id] ?? 1;
              const isMutedPeer = Boolean(voice.peerMuted[p.id]);

              return (
                <div
                  key={p.id}
                  style={{
                    padding: "7px 9px",
                    borderRadius: 6,
                    background: isSpeaking ? "rgba(22, 101, 52, 0.35)" : "rgba(255, 245, 220, 0.06)",
                    border: `1px solid ${isSpeaking ? "#8dbb74" : "rgba(167, 133, 83, 0.32)"}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: isSpeaking ? "#8dbb74" : p.voiceMuted ? "#b5a98c" : "#d4a03c",
                          boxShadow: isSpeaking ? "0 0 8px #8dbb74" : "none",
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 800,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {p.name}
                        {isMe ? tr` (나)` : ""}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0, fontSize: 11 }}>
                      {p.voiceMuted && <MicOff size={12} color="#f0b8a8" />}
                      {!isMe && (
                        <span
                          style={{
                            color:
                              status === "connected"
                                ? "#b0d49b"
                                : status === "failed"
                                  ? "#f0b8a8"
                                  : "#f2d184",
                            fontWeight: 700,
                          }}
                        >
                          {status === "connected" ? tr`연결됨` : status === "failed" ? tr`불안정` : tr`연결 중`}
                        </span>
                      )}
                    </div>
                  </div>

                  {!isMe && (
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <button
                        type="button"
                        onClick={() => voice.togglePeerMute(p.id)}
                        title={isMutedPeer ? tr`음소거 해제` : tr`이 참가자 음소거`}
                        aria-label={isMutedPeer ? tr`${p.name} 음소거 해제` : tr`${p.name} 음소거`}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: isMutedPeer ? "#f0b8a8" : "#f6d584",
                          cursor: "pointer",
                          padding: 2,
                          display: "inline-flex",
                        }}
                      >
                        {isMutedPeer ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(vol * 100)}
                        onChange={(e) => voice.setPeerVolume(p.id, Number(e.target.value) / 100)}
                        style={{ flex: 1, accentColor: "#d4a03c", cursor: "pointer" }}
                        aria-label={tr`${p.name} 볼륨`}
                      />
                      <span className="mono" style={{ fontSize: 11, width: 32, textAlign: "right", color: "#d6ba91" }}>
                        {Math.round(vol * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: 11, color: "#bfa680" }}>
            {voice.pttMode ? (
              <>
                {tr`단축키 `}<b style={{ color: "#f6d584" }}>V</b>{tr` 키를 누르는 동안 송출 (PTT 활성)`}
              </>
            ) : (
              <>
                {tr`단축키 `}<b style={{ color: "#f6d584" }}>M</b>{tr`: 마이크 음소거 전환`}
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Compact Tabletop Voice Pill */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 8px",
          borderRadius: 999,
          background: "rgba(33, 21, 13, 0.94)",
          border: `2px solid ${amSpeaking ? "#8dbb74" : "#a78553"}`,
          boxShadow: amSpeaking
            ? "0 0 16px rgba(141, 187, 116, 0.48), 0 8px 20px rgba(0, 0, 0, 0.55)"
            : "0 8px 20px rgba(0, 0, 0, 0.55)",
          color: "#f8e7bc",
        }}
      >
        {!voice.joined ? (
          <button
            type="button"
            disabled={!connected || voice.joining}
            onClick={() => void voice.joinVoice()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              padding: "5px 12px",
              borderRadius: 999,
              border: "none",
              background: "linear-gradient(180deg, #277359, #184e3c)",
              color: "#fff8eb",
              fontSize: 12.5,
              fontWeight: 900,
              cursor: connected && !voice.joining ? "pointer" : "not-allowed",
              opacity: connected && !voice.joining ? 1 : 0.55,
              fontFamily: "inherit",
            }}
          >
            <Headphones size={15} />
            {voice.joining ? tr`마이크 연결 중...` : tr`음성 채팅 참여`}
            {voiceMembers.length > 0 && (
              <span
                style={{
                  padding: "1px 6px",
                  borderRadius: 999,
                  background: "rgba(0, 0, 0, 0.32)",
                  color: "#cbe3bb",
                  fontSize: 11,
                }}
              >
                {tr`${voiceMembers.length}명`}
              </span>
            )}
          </button>
        ) : (
          <>
            {/* Mic Mute / Unmute */}
            <button
              type="button"
              disabled={voice.listenOnly}
              onClick={voice.toggleMute}
              title={
                voice.listenOnly
                  ? tr`듣기 전용 모드 (마이크 없음)`
                  : voice.muted
                    ? tr`마이크 켜기 (M)`
                    : tr`마이크 끄기 (M)`
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 11px",
                borderRadius: 999,
                border: "none",
                background: voice.listenOnly
                  ? "#4b3828"
                  : voice.muted
                    ? "#9f1239"
                    : amSpeaking
                      ? "#15803d"
                      : "#266850",
                color: "#fff8eb",
                fontSize: 12,
                fontWeight: 800,
                cursor: voice.listenOnly ? "default" : "pointer",
                fontFamily: "inherit",
              }}
            >
              {voice.muted || voice.listenOnly ? <MicOff size={14} /> : <Mic size={14} />}
              {voice.listenOnly
                ? tr`듣기 전용`
                : voice.pttMode
                  ? voice.muted
                    ? "PTT (V)"
                    : tr`송출 중 (V)`
                  : voice.muted
                    ? tr`음소거`
                    : tr`마이크 ON`}
            </button>

            {/* Collapsed Failed-Peer Warning Badge (G16) */}
            {voice.failedPeerCount > 0 && (
              <button
                type="button"
                onClick={() => setMixerOpen(true)}
                title={tr`일부 참가자와 P2P 음성 연결이 불안정합니다. 클릭해 상태를 확인하세요.`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 8px",
                  borderRadius: 999,
                  border: "1px solid #eba390",
                  background: "rgba(159, 18, 57, 0.85)",
                  color: "#ffe4e6",
                  fontSize: 11,
                  fontWeight: 900,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <GameIcon e="⚠" />{tr`연결 오류 (${voice.failedPeerCount})`}
              </button>
            )}

            {/* Deafen / Speaker Toggle */}
            <button
              type="button"
              onClick={voice.toggleDeafen}
              title={voice.deafened ? tr`스피커 켜기` : tr`전체 소리 끄기`}
              aria-label={voice.deafened ? tr`스피커 켜기` : tr`전체 소리 끄기`}
              aria-pressed={voice.deafened}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 30,
                height: 30,
                borderRadius: "50%",
                border: "1px solid #8a6436",
                background: voice.deafened ? "#9f1239" : "#3d2616",
                color: "#f8e7bc",
                cursor: "pointer",
              }}
            >
              {voice.deafened ? <HeadphoneOff size={14} /> : <Headphones size={14} />}
            </button>

            {/* Voice Member Mixer Toggle */}
            <button
              type="button"
              onClick={() => setMixerOpen((v) => !v)}
              title={tr`참여자 볼륨 및 음소거 조절`}
              aria-label={tr`참여자 볼륨 및 음성 설정 열기`}
              aria-expanded={mixerOpen}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "5px 9px",
                borderRadius: 999,
                border: `1px solid ${mixerOpen ? "#f6d584" : "#8a6436"}`,
                background: mixerOpen ? "#5e3d1e" : "#3d2616",
                color: "#f8e7bc",
                fontSize: 12,
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <Users size={13} />
              <span>{voiceMembers.length}</span>
            </button>

            {/* Hang Up */}
            <button
              type="button"
              onClick={() => {
                setMixerOpen(false);
                voice.leaveVoice();
              }}
              title={tr`음성 채팅 나가기`}
              aria-label={tr`음성 채팅 나가기`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 30,
                height: 30,
                borderRadius: "50%",
                border: "none",
                background: "#b91c1c",
                color: "#fff5f5",
                cursor: "pointer",
              }}
            >
              <PhoneOff size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
