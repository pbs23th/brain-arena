import React from "react";
import { Lightbulb, MousePointerClick, Play, Trophy } from "lucide-react";
import { tr } from "../i18n";
import "./QuickStartCard.css";

/** The whole tutorial: one card over the first puzzle, gone with one click anywhere */
export const QuickStartCard: React.FC<{ onStart: () => void }> = ({ onStart }) => (
  <div className="quick-start" role="dialog" aria-modal="true" aria-label={tr`게임 방법`} onClick={onStart}>
    <div className="quick-start-card">
      <ol>
        <li><MousePointerClick />{tr`전구를 눌러 모두 켜세요`}</li>
        <li><Trophy />{tr`AI보다 먼저 풀면 더 높은 점수`}</li>
        <li><Lightbulb />{tr`막히면 힌트를 여세요`}</li>
      </ol>
      <button type="button" className="btn btn-primary" autoFocus><Play size={16} fill="currentColor" /> {tr`시작`}</button>
    </div>
  </div>
);
