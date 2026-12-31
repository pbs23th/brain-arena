import { isCloseKey } from "../platform/env";
import { hasBlockingDialog } from "../platform/keyboard";
import { tr } from "../i18n";
import { GameIcon } from "./GameIcon";
import React, { useEffect, useRef, useState } from "react";
import { useRestoreFocus } from "../hooks/useRestoreFocus";
import { Music, SlidersHorizontal, Volume2, VolumeX, X } from "lucide-react";
import { soundEngine, type AudioSettings } from "../audio/soundEngine";

interface Props {
  voiceActive?: boolean;
}

export const AudioControlDock: React.FC<Props> = ({ voiceActive = false }) => {
  const [settings, setSettings] = useState<AudioSettings>(() => soundEngine.getSettings());
  const [open, setOpen] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useRestoreFocus(open, closeBtnRef);

  useEffect(() => {
    return soundEngine.subscribe(setSettings);
  }, []);

  // Close audio popover on Escape (F4) without leaking to underlying menus/matches
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCloseKey(e) && !hasBlockingDialog()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  return (
    <div
      className="corner-dock dock-audio"
      data-no-sfx="true"
      style={{
        position: "fixed",
        right: 16,
        bottom: 14,
        zIndex: 44,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 8,
        fontFamily: '"Noto Sans KR", sans-serif',
      }}
    >
      {open && (
        <div
          style={{
            width: 248,
            padding: "11px 13px",
            borderRadius: 10,
            background: "rgba(32, 20, 12, 0.96)",
            border: "2px solid #a78553",
            color: "#f8e7bc",
            boxShadow: "0 14px 32px rgba(0, 0, 0, 0.62)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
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
            <span><GameIcon e="🎵" />{tr`사운드 설정`}</span>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => setOpen(false)}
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

          {/* BGM Slider */}
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
              <span>{tr`배경음악 (BGM)`}</span>
              <span className="mono" style={{ color: "#d6ba91" }}>
                {settings.bgmEnabled ? `${Math.round(settings.bgmVolume * 100)}%` : "OFF"}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.bgmVolume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                soundEngine.unlock();
                soundEngine.updateSettings({ bgmVolume: v, bgmEnabled: v > 0 });
              }}
              style={{ width: "100%", accentColor: "#d4a03c", cursor: "pointer" }}
              aria-label={tr`배경음악 볼륨`}
            />
          </div>

          {/* SFX Slider */}
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
              <span>{tr`효과음 (SFX)`}</span>
              <span className="mono" style={{ color: "#d6ba91" }}>
                {settings.sfxEnabled ? `${Math.round(settings.sfxVolume * 100)}%` : "OFF"}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                soundEngine.unlock();
                soundEngine.updateSettings({ sfxVolume: v, sfxEnabled: v > 0 });
              }}
              onPointerUp={() => soundEngine.playSfx("click")}
              style={{ width: "100%", accentColor: "#d4a03c", cursor: "pointer" }}
              aria-label={tr`효과음 볼륨`}
            />
          </div>

          {voiceActive && (
            <div style={{ fontSize: 11, color: "#cbe3bb", lineHeight: 1.4 }}>
              <GameIcon e="🎧" />{tr`음성 채팅 중이라 BGM 볼륨이 자동으로 낮아져 있습니다.`}
            </div>
          )}
        </div>
      )}

      {/* Compact Floating Audio Pill */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          padding: "5px 7px",
          borderRadius: 999,
          background: "rgba(33, 21, 13, 0.92)",
          border: "2px solid #a78553",
          boxShadow: "0 8px 20px rgba(0, 0, 0, 0.52)",
          color: "#f8e7bc",
        }}
      >
        <button
          type="button"
          onClick={() => {
            soundEngine.unlock();
            const next = !settings.bgmEnabled;
            soundEngine.updateSettings({ bgmEnabled: next });
            soundEngine.playSfx("switch");
          }}
          title={settings.bgmEnabled ? tr`배경음악 끄기` : tr`배경음악 켜기`}
          aria-label={settings.bgmEnabled ? tr`배경음악 끄기` : tr`배경음악 켜기`}
          aria-pressed={settings.bgmEnabled}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "4px 9px",
            borderRadius: 999,
            border: "none",
            background: settings.bgmEnabled ? "#52351b" : "rgba(0,0,0,0.35)",
            color: settings.bgmEnabled ? "#f5dda0" : "#9c8263",
            fontSize: 11.5,
            fontWeight: 800,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          <Music size={13} />
          <span>BGM</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.unlock();
            const next = !settings.sfxEnabled;
            soundEngine.updateSettings({ sfxEnabled: next });
            if (next) soundEngine.playSfx("click");
          }}
          title={settings.sfxEnabled ? tr`효과음 끄기` : tr`효과음 켜기`}
          aria-label={settings.sfxEnabled ? tr`효과음 끄기` : tr`효과음 켜기`}
          aria-pressed={settings.sfxEnabled}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "4px 9px",
            borderRadius: 999,
            border: "none",
            background: settings.sfxEnabled ? "#52351b" : "rgba(0,0,0,0.35)",
            color: settings.sfxEnabled ? "#f5dda0" : "#9c8263",
            fontSize: 11.5,
            fontWeight: 800,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          {settings.sfxEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
          <span>SFX</span>
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={tr`볼륨 세부 조절`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 27,
            height: 27,
            borderRadius: "50%",
            border: `1px solid ${open ? "#f6d584" : "#8a6436"}`,
            background: open ? "#5e3d1e" : "#3d2616",
            color: "#f8e7bc",
            cursor: "pointer",
          }}
          aria-label={tr`볼륨 세부 조절`}
        >
          <SlidersHorizontal size={13} />
        </button>
      </div>
    </div>
  );
};
