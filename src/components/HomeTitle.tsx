import { assetUrl, isCloseKey } from "../platform/env";
import { MAX_NAME_LENGTH } from "../../shared/protocol";
import { tr } from "../i18n";
import { withIcons } from "./GameIcon";
import React, { useEffect, useRef, useState } from "react";
import { useRestoreFocus } from "../hooks/useRestoreFocus";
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
  const modalCloseRef = useRef<HTMLButtonElement>(null);
  useRestoreFocus(modal !== null, modalCloseRef);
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
        <div className="title-tools">
          {onQuickPlay && (
            <button type="button" className="title-quick" onClick={onQuickPlay}>
              <Play size={14} fill="currentColor" /> {tr`바로 시작`}
            </button>
          )}
          <button type="button" className="title-tool-btn" onClick={() => setModal("guide")}>
            <BookOpen size={14} /> {t.rulesGuide}
          </button>
          <button type="button" className="title-tool-btn" onClick={() => setModal("settings")}>
            <Settings size={14} /> {t.settingsShortcuts}
          </button>
          {desktopApi?.quitApp && (
            <button type="button" className="title-tool-btn title-tool-btn-danger" onClick={() => desktopApi.quitApp?.()}>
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
          <div role="alert" className="title-name-warn">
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
          className="title-modal-backdrop"
          onClick={() => setModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`scroll-thin title-modal${modal !== "settings" ? " title-modal-wide" : ""}`}
          >
            <div className="title-modal-header">
              <h2 className="serif-title title-modal-title">
                {modal === "privacy" ? tr`개인정보 처리방침` : withIcons(modal === "guide" ? t.guideModalTitle : t.settingsModalTitle)}
              </h2>
              <button ref={modalCloseRef} type="button" className="btn btn-ghost title-modal-close" onClick={() => setModal(null)} aria-label={t.closeEsc}>
                <X size={16} /> {t.closeEsc}
              </button>
            </div>

            {modal === "privacy" ? (
              <iframe className="privacy-page" src={assetUrl("privacy.html")} title={tr`개인정보 처리방침`} />
            ) : modal === "guide" ? (
              <>
                <div>
                  <h3 className="title-guide-heading">
                    {withIcons(t.duelSectionTitle)}
                  </h3>
                  <div className="title-guide-duel-grid">
                    {ALL_DUEL_GAMES.map((g) => {
                      const m = DUEL_GAME_METAS[g];
                      return (
                        <div key={g} className="title-guide-card">
                          <div className="title-guide-duel-title">{duelTitle(g)} <span className="title-guide-source">({tr(m.source)})</span></div>
                          <div className="title-guide-desc">{tr(m.shortRule)}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h3 className="title-guide-heading title-guide-heading-puzzle">
                    {withIcons(t.puzzleSectionTitle)}
                  </h3>
                  <div className="title-guide-cat-list">
                    {ALL_CATEGORIES.map((cat) => (
                      <div key={cat}>
                        <div className="title-guide-cat-title">
                          {categoryLabel(cat)}
                        </div>
                        <div className="title-guide-puzzle-grid">
                          {ALL_PUZZLE_TYPES.filter((tItem) => PUZZLE_METAS[tItem].category === cat).map((tItem) => (
                            <div key={tItem} className="title-guide-card-alt">
                              <div className="title-guide-puzzle-title">{puzzleTitle(tItem)}</div>
                              <div className="title-guide-puzzle-desc">{tr(PUZZLE_METAS[tItem].shortDesc)}</div>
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
                <div className="title-setting-row">
                  <strong className="title-setting-label">{withIcons(t.languageLabel)}</strong>
                  <div className="title-locale-group">
                    {LOCALES.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        className="title-locale-btn"
                        aria-pressed={locale === loc}
                        onClick={() => setLocale(loc)}
                      >
                        {LOCALE_LABELS[loc]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="title-setting-card">
                  <strong className="title-setting-label">{withIcons(t.audioVolume)}</strong>
                  <label className="title-slider-row">
                    <span>{t.bgm}</span>
                    <input
                      type="range"
                      className="title-slider"
                      min={0}
                      max={100}
                      value={Math.round(audioSettings.bgmVolume * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        soundEngine.unlock();
                        soundEngine.updateSettings({ bgmVolume: v, bgmEnabled: v > 0 });
                      }}
                    />
                    <span className="mono title-slider-value">
                      {audioSettings.bgmEnabled ? `${Math.round(audioSettings.bgmVolume * 100)}%` : "OFF"}
                    </span>
                  </label>
                  <label className="title-slider-row">
                    <span>{t.sfx}</span>
                    <input
                      type="range"
                      className="title-slider"
                      min={0}
                      max={100}
                      value={Math.round(audioSettings.sfxVolume * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        soundEngine.unlock();
                        soundEngine.updateSettings({ sfxVolume: v, sfxEnabled: v > 0 });
                      }}
                      onPointerUp={() => soundEngine.playSfx("click")}
                    />
                    <span className="mono title-slider-value">
                      {audioSettings.sfxEnabled ? `${Math.round(audioSettings.sfxVolume * 100)}%` : "OFF"}
                    </span>
                  </label>
                </div>

                <div className="title-setting-card-alt">
                  <strong className="title-setting-label-spaced">{withIcons(t.shortcutsTitle)}</strong>
                  {t.shortcuts.map(([key, desc]) => (
                    <div key={key} className="title-shortcut-row">
                      <kbd className="title-shortcut-key">
                        {key}
                      </kbd>
                      <span className="title-shortcut-desc">{desc}</span>
                    </div>
                  ))}
                </div>
                <button type="button" className="btn btn-ghost title-privacy-btn" onClick={() => setModal("privacy")}>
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
