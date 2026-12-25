import { assetUrl, isCloseKey } from "../platform/env";
import { MAX_NAME_LENGTH } from "../../shared/protocol";
import { tr } from "../i18n";
import { withIcons } from "./GameIcon";
import React, { useEffect, useState } from "react";
import { BookOpen, Play, Power, Settings, X } from "lucide-react";
import { ALL_DUEL_GAMES, DUEL_GAME_METAS } from "../../shared/duel";
import { ALL_CATEGORIES, ALL_PUZZLE_TYPES, PUZZLE_METAS } from "../../shared/puzzles/types";
import { soundEngine, type AudioSettings } from "../audio/soundEngine";
import { LOCALE_LABELS, LOCALES, useI18n } from "../i18n";
import "./HomeTitle.css";

import { PortraitPicker, type PortraitProps } from "./PortraitPicker";

interface Props extends PortraitProps {
  playerId: string;
  playerName: string;
  setPlayerName: (name: string) => void;
  onSelectMulti: () => void;
  onSelectSolo: () => void;
  /** The name comes from the portal account */
  nameLocked?: boolean;
  /** Pick another ready-made name */
  onRerollName?: () => void;
  onQuickPlay?: () => void;
}

export const HomeTitle: React.FC<Props> = ({
  playerName,
  setPlayerName,
  portrait, onPortrait,
  onSelectMulti,
  onSelectSolo,
  nameLocked = false,
  onRerollName,
  onQuickPlay,
}) => {
  const [modal, setModal] = useState<"guide" | "settings" | "privacy" | null>(null);
  const [nameWarn, setNameWarn] = useState(false);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => soundEngine.getSettings());
  const { locale, setLocale, t, categoryLabel, puzzleTitle, duelTitle } = useI18n();
  const desktopApi = (window as unknown as { brainArenaDesktop?: { quitApp?: () => void } })
    .brainArenaDesktop;

  useEffect(() => soundEngine.subscribe(setAudioSettings), []);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCloseKey(e)) {
        e.preventDefault();
        setModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal]);

  const guardAndRun = (fn: () => void) => {
    if (!playerName.trim()) {
      setNameWarn(true);
      return;
    }
    setNameWarn(false);
    fn();
  };

  return (
    <main className="title-screen" aria-label="Brain Arena">
      <div className="title-folio">
        {/* Top-Right Compact Steam PC System Menu (F20) */}
        <div
          className="title-tools"
          style={{
            position: "absolute",
            top: "3.2%",
            right: "3.2%",
            zIndex: 12,
            display: "flex",
            gap: 8,
          }}
        >
          {onQuickPlay && (
            <button type="button" className="title-quick" onClick={onQuickPlay}>
              <Play size={14} fill="currentColor" /> {tr`바로 시작`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setModal("guide")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 6,
              border: "1.5px solid #a78553",
              background: "rgba(33, 21, 13, 0.9)",
              color: "#f8e7bc",
              fontSize: 13,
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            <BookOpen size={14} /> {t.rulesGuide}
          </button>
          <button
            type="button"
            onClick={() => setModal("settings")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 6,
              border: "1.5px solid #a78553",
              background: "rgba(33, 21, 13, 0.9)",
              color: "#f8e7bc",
              fontSize: 13,
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            <Settings size={14} /> {t.settingsShortcuts}
          </button>
          {desktopApi?.quitApp && (
            <button
              type="button"
              onClick={() => desktopApi.quitApp?.()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 12px",
                borderRadius: 6,
                border: "1.5px solid #b91c1c",
                background: "rgba(127, 29, 29, 0.9)",
                color: "#ffe4e6",
                fontSize: 13,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              <Power size={14} /> {t.quitDesktop}
            </button>
          )}
        </div>

        <button className="title-key title-key-multi" type="button" onClick={() => guardAndRun(onSelectMulti)} >{t.multiplayer}</button>
        <button className="title-key title-key-solo" type="button" onClick={() => guardAndRun(onSelectSolo)} >{t.singleplayer}</button>
        <label className="title-signature" data-long={playerName.length > 16 ? "max" : playerName.length > 9}>
          <span>{t.nameLabel}</span>
          <input
            aria-label={t.nicknamePlaceholder}
            value={playerName}
            readOnly={nameLocked}
            onClick={onRerollName}
            title={onRerollName && tr`눌러서 다른 이름 고르기`}
            onChange={(event) => {
              setPlayerName(event.target.value);
              if (event.target.value.trim()) setNameWarn(false);
            }}
            maxLength={MAX_NAME_LENGTH}
            placeholder={t.nicknamePlaceholder}
            autoComplete="nickname"
            spellCheck={false}
          />
        </label>
        {nameWarn && (
          <div
            role="alert"
            style={{
              position: "absolute",
              left: "50%",
              bottom: "3.5%",
              transform: "translateX(-50%)",
              zIndex: 15,
              padding: "5px 14px",
              borderRadius: 6,
              background: "rgba(153, 27, 27, 0.94)",
              border: "1.5px solid #fca5a5",
              color: "#fff5f5",
              fontSize: 12.5,
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            {withIcons(t.nicknameRequired)}
          </div>
        )}
        <PortraitPicker portrait={portrait} onPortrait={onPortrait} />
      </div>

      {/* Rules Compendium & Settings Modal (F20) */}
      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modal === "guide" ? tr`뇌섹 아레나 규칙 도감` : modal === "privacy" ? tr`개인정보 처리방침` : tr`설정 및 단축키`}
          onClick={() => setModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(18, 11, 6, 0.76)",
            backdropFilter: "blur(3px)",
            display: "grid",
            placeItems: "center",
            padding: 18,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="scroll-thin"
            style={{
              width: modal !== "settings" ? "min(760px, 92vw)" : "min(480px, 92vw)",
              maxHeight: "84vh",
              overflowY: "auto",
              padding: "22px 24px",
              borderRadius: 10,
              background: "linear-gradient(165deg, #fbf4e4 0%, #efe0c1 100%)",
              border: "2px solid #8a6436",
              boxShadow: "0 20px 44px rgba(0,0,0,0.65)",
              color: "#231812",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1.5px solid #c4aa82", paddingBottom: 10 }}>
              <h2 className="serif-title" style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>
                {modal === "privacy" ? tr`개인정보 처리방침` : withIcons(modal === "guide" ? t.guideModalTitle : t.settingsModalTitle)}
              </h2>
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)} aria-label={t.closeEsc} style={{ padding: "5px 10px" }}>
                <X size={16} /> {t.closeEsc}
              </button>
            </div>

            {modal === "privacy" ? (
              <iframe className="privacy-page" src={assetUrl("privacy.html")} title={tr`개인정보 처리방침`} />
            ) : modal === "guide" ? (
              <>
                <div>
                  <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 900, color: "#7c2d12" }}>
                    {withIcons(t.duelSectionTitle)}
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 8 }}>
                    {ALL_DUEL_GAMES.map((g) => {
                      const m = DUEL_GAME_METAS[g];
                      return (
                        <div key={g} style={{ padding: "9px 11px", borderRadius: 7, background: "#f5e8cc", border: "1px solid #bfa680" }}>
                          <div style={{ fontWeight: 900, fontSize: 14 }}>{duelTitle(g)} <span style={{ fontSize: 11.5, color: "#785535" }}>({tr(m.source)})</span></div>
                          <div style={{ fontSize: 12.5, color: "#4a3728", marginTop: 3, lineHeight: 1.45 }}>{tr(m.shortRule)}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 900, color: "#1e5642" }}>
                    {withIcons(t.puzzleSectionTitle)}
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {ALL_CATEGORIES.map((cat) => (
                      <div key={cat}>
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: "#1e5642", marginBottom: 4 }}>
                          {categoryLabel(cat)}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 6 }}>
                          {ALL_PUZZLE_TYPES.filter((tItem) => PUZZLE_METAS[tItem].category === cat).map((tItem) => (
                            <div key={tItem} style={{ padding: "7px 9px", borderRadius: 6, background: "#fff9ec", border: "1px solid #d4bf98" }}>
                              <div style={{ fontWeight: 800, fontSize: 13 }}>{puzzleTitle(tItem)}</div>
                              <div style={{ fontSize: 12, color: "#5c4632", marginTop: 2 }}>{tr(PUZZLE_METAS[tItem].shortDesc)}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", borderRadius: 8, background: "#f5e8cc", border: "1px solid #bfa680" }}>
                  <strong style={{ fontSize: 14 }}>{withIcons(t.languageLabel)}</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    {LOCALES.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        aria-pressed={locale === loc}
                        onClick={() => setLocale(loc)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 5,
                          border: `1.5px solid ${locale === loc ? "#7c2d12" : "#9d8766"}`,
                          background: locale === loc ? "#d9a441" : "#fff9ec",
                          color: "#231812",
                          fontSize: 12.5,
                          fontWeight: 900,
                          cursor: "pointer",
                        }}
                      >
                        {LOCALE_LABELS[loc]}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "10px 12px", borderRadius: 8, background: "#f5e8cc", border: "1px solid #bfa680" }}>
                  <strong style={{ fontSize: 14 }}>{withIcons(t.audioVolume)}</strong>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, fontSize: 13, fontWeight: 700 }}>
                    <span>{t.bgm}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioSettings.bgmVolume * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        soundEngine.unlock();
                        soundEngine.updateSettings({ bgmVolume: v, bgmEnabled: v > 0 });
                      }}
                      style={{ flex: 1, accentColor: "#b45309" }}
                    />
                    <span className="mono" style={{ width: 38, textAlign: "right" }}>
                      {audioSettings.bgmEnabled ? `${Math.round(audioSettings.bgmVolume * 100)}%` : "OFF"}
                    </span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, fontSize: 13, fontWeight: 700 }}>
                    <span>{t.sfx}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioSettings.sfxVolume * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        soundEngine.unlock();
                        soundEngine.updateSettings({ sfxVolume: v, sfxEnabled: v > 0 });
                      }}
                      onPointerUp={() => soundEngine.playSfx("click")}
                      style={{ flex: 1, accentColor: "#b45309" }}
                    />
                    <span className="mono" style={{ width: 38, textAlign: "right" }}>
                      {audioSettings.sfxEnabled ? `${Math.round(audioSettings.sfxVolume * 100)}%` : "OFF"}
                    </span>
                  </label>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", borderRadius: 8, background: "#fff9ec", border: "1px solid #d4bf98" }}>
                  <strong style={{ fontSize: 14, marginBottom: 2 }}>{withIcons(t.shortcutsTitle)}</strong>
                  {t.shortcuts.map(([key, desc]) => (
                    <div key={key} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5 }}>
                      <kbd style={{ minWidth: 66, textAlign: "center", padding: "2px 6px", borderRadius: 4, background: "#332215", color: "#f5dda0", fontWeight: 900, fontSize: 11.5 }}>
                        {key}
                      </kbd>
                      <span style={{ color: "#3d2d22", fontWeight: 600 }}>{desc}</span>
                    </div>
                  ))}
                </div>
                <button type="button" className="btn btn-ghost" style={{ alignSelf: "center", padding: "6px 12px", fontSize: 13 }} onClick={() => setModal("privacy")}>
                  {tr`개인정보 처리방침`}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
