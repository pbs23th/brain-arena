import "./MultiplayerMenu.css";
import "./SoloDesk.css";
import { SolveTimeSelect } from "./SolveTimeSelect";
import React, { useState } from "react";
import {
  ALL_PUZZLE_TYPES,
  PUZZLE_METAS,
  type Difficulty,
  type PuzzleType,
} from "../../shared/puzzles/types";

export interface SoloLaunchConfig {
  mode: "ai_duel" | "practice";
  difficulty: Difficulty;
  totalRounds: number;
  roundTimeSec: number;
  selectedType: PuzzleType | "all";
}

interface Props {
  playerId: string;
  playerName: string;
  onStartSolo: (config: SoloLaunchConfig) => void;
  onBack: () => void;
}

export const SingleplayerMenu: React.FC<Props> = ({
  playerId,
  playerName,
  onStartSolo,
  onBack,
}) => {
  const [duelTime, setDuelTime] = useState(60);
  const [practiceTime, setPracticeTime] = useState(0);
  const [duelDiff, setDuelDiff] = useState<Difficulty>("normal");
  const [duelRounds, setDuelRounds] = useState(7);

  const [practiceDiff, setPracticeDiff] = useState<Difficulty>("normal");
  const [practiceType, setPracticeType] = useState<PuzzleType | "all">("all");

  const difficulties = <><option value="easy">쉬움</option><option value="normal">보통</option><option value="hard">어려움</option></>;
  return (
    <main className="register-screen" aria-label="싱글플레이">
      <div className="register-book solo-register">
        <button className="register-back" onClick={onBack}>← 첫 화면</button>
        <section className="register-page register-host">
          <h1>AI 대결</h1>
          <label>난이도<select value={duelDiff} onChange={e => setDuelDiff(e.target.value as Difficulty)}>{difficulties}</select></label>
          <label>라운드 수<select value={duelRounds} onChange={e => setDuelRounds(Number(e.target.value))}>{[5,7,10].map(n => <option key={n} value={n}>{n}라운드</option>)}</select></label>
          <SolveTimeSelect seconds={duelTime} onChange={setDuelTime} />
          <button className="register-create" onClick={() => onStartSolo({mode:"ai_duel", difficulty:duelDiff, totalRounds:duelRounds, roundTimeSec:duelTime, selectedType:"all"})}>대결 시작</button>
        </section>
        <section className="register-page register-guest">
          <h2>자유 연습</h2>
          <label>연습 종목<select value={practiceType} onChange={e => setPracticeType(e.target.value as PuzzleType | "all")}>
            <option value="all">전체 랜덤</option>{ALL_PUZZLE_TYPES.map(t => <option key={t} value={t}>{PUZZLE_METAS[t].categoryLabel} · {PUZZLE_METAS[t].title}</option>)}
          </select></label>
          <label>난이도<select value={practiceDiff} onChange={e => setPracticeDiff(e.target.value as Difficulty)}>{difficulties}</select></label>
          <SolveTimeSelect seconds={practiceTime} onChange={setPracticeTime} unlimited />
          <button className="register-create" onClick={() => onStartSolo({mode:"practice", difficulty:practiceDiff, totalRounds:7, roundTimeSec:practiceTime, selectedType:practiceType})}>연습 시작</button>
        </section>
      </div>
    </main>
  );
};
