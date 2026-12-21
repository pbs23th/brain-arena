import "./MultiplayerMenu.css";
import "./SoloDesk.css";
import { SolveTimeSelect } from "./SolveTimeSelect";
import React, { useState } from "react";
import { ALL_DUEL_GAMES, DUEL_GAME_METAS, type DuelGameType } from "../../shared/duel";
import {
  ALL_PUZZLE_TYPES,
  PUZZLE_METAS,
  type Difficulty,
  type PuzzleType,
} from "../../shared/puzzles/types";
import { getTodayDateKey, loadSoloMastery } from "../storage/soloStats";

export interface SoloLaunchConfig {
  mode: "ai_duel" | "practice" | "daily" | "solo_duel";
  difficulty: Difficulty;
  totalRounds: number;
  roundTimeSec: number;
  selectedType: PuzzleType | "all";
  duelGame?: DuelGameType;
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
  const [soloDuelGame, setSoloDuelGame] = useState<DuelGameType>("black_white");

  const todayKey = getTodayDateKey();
  const todayBest = loadSoloMastery().dailyChallenges[todayKey];

  const difficulties = <><option value="easy">쉬움</option><option value="normal">보통</option><option value="hard">어려움</option></>;
  return (
    <main className="register-screen" aria-label="싱글플레이">
      <div className="register-book solo-register">
        <button type="button" className="register-back" onClick={onBack}>← 메뉴로</button>
        <section className="register-page register-host">
          <h1>AI 대결</h1>
          <label>난이도<select value={duelDiff} onChange={e => setDuelDiff(e.target.value as Difficulty)}>{difficulties}</select></label>
          <label>라운드 수<select value={duelRounds} onChange={e => setDuelRounds(Number(e.target.value))}>{[5,7,10].map(n => <option key={n} value={n}>{n}라운드</option>)}</select></label>
          <SolveTimeSelect seconds={duelTime} onChange={setDuelTime} />
          <button className="register-create" onClick={() => onStartSolo({mode:"ai_duel", difficulty:duelDiff, totalRounds:duelRounds, roundTimeSec:duelTime, selectedType:"all"})}>대결 시작</button>
          <button
            type="button"
            onClick={() =>
              onStartSolo({
                mode: "daily",
                difficulty: "normal",
                totalRounds: 5,
                roundTimeSec: 60,
                selectedType: "all",
              })
            }
            style={{
              marginTop: 4,
              padding: "6px 12px",
              borderRadius: 5,
              border: "1.5px solid #92400e",
              background: "#fef3c7",
              color: "#78350f",
              fontWeight: 900,
              fontSize: "clamp(11.5px, 0.95cqw, 13.5px)",
              cursor: "pointer",
            }}
          >
            📅 오늘의 챌린지 ({todayKey.slice(5)}){todayBest ? ` · 최고 ${todayBest.score}점` : ""}
          </button>
        </section>
        <section className="register-page register-guest">
          <h2>자유 연습</h2>
          <label>연습 종목<select value={practiceType} onChange={e => setPracticeType(e.target.value as PuzzleType | "all")}>
            <option value="all">전체 랜덤</option>{ALL_PUZZLE_TYPES.map(t => <option key={t} value={t}>{PUZZLE_METAS[t].categoryLabel} · {PUZZLE_METAS[t].title}</option>)}
          </select></label>
          <label>난이도<select value={practiceDiff} onChange={e => setPracticeDiff(e.target.value as Difficulty)}>{difficulties}</select></label>
          <SolveTimeSelect seconds={practiceTime} onChange={setPracticeTime} unlimited />
          <button className="register-create" onClick={() => onStartSolo({mode:"practice", difficulty:practiceDiff, totalRounds:7, roundTimeSec:practiceTime, selectedType:practiceType})}>연습 시작</button>
          <div
            style={{
              marginTop: 6,
              paddingTop: 6,
              borderTop: "1px dashed #b59a72",
              width: "min(100%, 19em)",
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
          >
            <div style={{ fontSize: "clamp(11.5px, 0.95cqw, 13.5px)", fontWeight: 900, color: "#4a3728" }}>
              ⚔️ 1:1 데스매치 vs AI
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <select
                aria-label="1:1 AI 데스매치 종목"
                value={soloDuelGame}
                onChange={(e) => setSoloDuelGame(e.target.value as DuelGameType)}
                style={{ flex: 1, padding: "4px 6px", fontSize: "clamp(11.5px, 0.9cqw, 13px)", fontWeight: 800 }}
              >
                {ALL_DUEL_GAMES.map((g) => (
                  <option key={g} value={g}>
                    {DUEL_GAME_METAS[g].title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  onStartSolo({
                    mode: "solo_duel",
                    difficulty: "normal",
                    totalRounds: 1,
                    roundTimeSec: 0,
                    selectedType: "all",
                    duelGame: soloDuelGame,
                  })
                }
                style={{
                  padding: "4px 10px",
                  borderRadius: 4,
                  border: "1.5px solid #7c2d12",
                  background: "#d9a441",
                  color: "#231812",
                  fontWeight: 900,
                  fontSize: "clamp(11.5px, 0.9cqw, 13px)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                AI 대결
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
