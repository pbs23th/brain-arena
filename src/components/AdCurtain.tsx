import React, { useEffect } from "react";
import { tr } from "../i18n";
import { useAdPlaying } from "../platform/crazygames";
import "./AdCurtain.css";

/** Blocks the game while an ad is requested or playing */
export const AdCurtain: React.FC = () => {
  const playing = useAdPlaying();
  useEffect(() => {
    if (!playing) return;
    const block = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, [playing]);
  return playing ? <div className="ad-curtain" role="status"><span>{tr`잠시 후 이어집니다…`}</span></div> : null;
};
