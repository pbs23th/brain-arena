import { PlayerName } from "../PlayerName";
import { tr } from "../../i18n";
import { GameIcon, withIcons } from "../GameIcon";
import React from "react";
import type { BlackWhitePublicState, DuelAction } from "../../../shared/duel/types";

interface Props {
  duel: BlackWhitePublicState;
  playerId: string;
  onAction: (action: DuelAction) => void;
}

export const BlackWhiteView: React.FC<Props> = ({ duel, playerId, onAction }) => {
  const myIndex: 0 | 1 | -1 =
    duel.players[0].id === playerId ? 0 : duel.players[1].id === playerId ? 1 : -1;
  const isMyTurn = myIndex !== -1 && duel.turnIndex === myIndex && duel.winnerIndex === null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", maxWidth: 640, margin: "0 auto" }}>
      {/* Scoreboard & Remaining Shade Counts */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 10, alignItems: "center" }}>
        {[0, 1].map((idx) => {
          const p = duel.players[idx];
          const [blk, wht] = duel.remainingShades[idx];
          const isTurn = duel.winnerIndex === null && duel.turnIndex === idx;
          const isLead = duel.leadIndex === idx;
          const submitted = duel.submittedShades[idx];
          return (
            <React.Fragment key={p.id}>
              {idx === 1 && (
                <div className="mono" style={{ textAlign: "center", fontWeight: 900, fontSize: "max(18px, var(--min-text, 11px))", color: "#f5dda0" }}>
                  R{duel.round}/9
                </div>
              )}
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: isTurn ? "rgba(224, 166, 60, 0.18)" : "rgba(35, 36, 30, 0.55)",
                  border: `2px solid ${isTurn ? "#e0a63c" : "rgba(181, 169, 140, 0.28)"}`,
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "max(13px, var(--min-text, 11px))", fontWeight: 900, marginBottom: 4 }}>
                  {isLead && <span style={{ color: "#f2d184", marginRight: 4 }}>{tr`★선공`}</span>}
                  <PlayerName name={p.name} />
                  {myIndex === idx && <span style={{ fontSize: "max(11px, var(--min-text, 11px))", color: "#b5a98c" }}>{tr` (나)`}</span>}
                </div>
                <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: "#fffbeb", lineHeight: 1.1 }}>
                  {duel.scores[idx]}
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 6, fontSize: "max(11.5px, var(--min-text, 11px))" }}>
                  <span style={{ padding: "1px 7px", borderRadius: 4, background: "#111827", border: "1px solid #857a63", color: "#eae0c8" }}>
                    {tr`흑 ${blk}`}
                  </span>
                  <span style={{ padding: "1px 7px", borderRadius: 4, background: "#fbf4e1", color: "#1d1912", fontWeight: 800 }}>
                    {tr`백 ${wht}`}
                  </span>
                </div>
                {submitted && (
                  <div
                    style={{
                      marginTop: 7,
                      display: "inline-block",
                      padding: "3px 10px",
                      borderRadius: 6,
                      fontSize: "max(12px, var(--min-text, 11px))",
                      fontWeight: 900,
                      background: submitted === "black" ? "#09090b" : "#fbf4e1",
                      color: submitted === "black" ? "#f5dda0" : "#18181b",
                      border: "1.5px solid #d4a03c",
                    }}
                  >
                    {tr`제출됨: ${submitted === "black" ? tr`흑(짝수) ?` : tr`백(홀수) ?`}`}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Status Message */}
      <div className="duel-message"
        style={{
          textAlign: "center",
          padding: "8px 12px",
          borderRadius: 8,
          background: "rgba(35, 36, 30, 0.72)",
          border: "1px solid rgba(212, 160, 60, 0.35)",
          fontSize: "max(13.5px, var(--min-text, 11px))",
          fontWeight: 700,
          color: "#fef3c7",
        }}
      >
        {withIcons(duel.lastMessage)}
      </div>

      {/* My 0..8 Tile Hand */}
      {myIndex !== -1 && duel.winnerIndex === null && (
        <div>
          <div style={{ fontSize: "max(12px, var(--min-text, 11px))", fontWeight: 800, color: "#d8ccb0", marginBottom: 8, textAlign: "center" }}>
            {isMyTurn
              ? tr`낼 타일을 선택하세요 (짝수=흑, 홀수=백)`
              : duel.myCurrentPick !== null
                ? tr`내가 낸 타일: [${duel.myCurrentPick}] — 상대 선택 대기 중...`
                : tr`상대가 타일을 고르는 중...`}
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((num) => {
              const has = duel.myHand.includes(num);
              const isBlack = num % 2 === 0;
              const isPicked = duel.myCurrentPick === num;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={!has || !isMyTurn}
                  onClick={() => onAction({ kind: "bw_pick", value: num })}
                  className="mono"
                  style={{
                    width: 54,
                    height: 74,
                    borderRadius: 9,
                    border: isPicked
                      ? "3px solid #e0a63c"
                      : isBlack
                        ? "2px solid #b5a98c"
                        : "2px solid #334155",
                    background: isBlack
                      ? "linear-gradient(180deg, #27272a, #09090b)"
                      : "linear-gradient(180deg, #ffffff, #e7e5e4)",
                    color: isBlack ? "#fef3c7" : "#18181b",
                    fontSize: "max(24px, var(--min-text, 11px))",
                    fontWeight: 900,
                    cursor: has && isMyTurn ? "pointer" : "not-allowed",
                    opacity: has ? (isMyTurn ? 1 : 0.72) : 0.16,
                    transform: isPicked ? "translateY(-6px)" : undefined,
                    boxShadow: has ? "0 6px 12px rgba(0,0,0,0.4)" : "none",
                    transition: "transform 0.12s ease, opacity 0.15s ease",
                  }}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Broadcast Spectator Mode: Reveal both hands & current secret picks to spectators only */}
      {myIndex === -1 && duel.spectatorHands && (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            background: "rgba(90, 58, 92, 0.22)",
            border: "1.5px solid rgba(183, 154, 200, 0.45)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ fontSize: "max(11.5px, var(--min-text, 11px))", fontWeight: 900, color: "#e9d5ff", textAlign: "center" }}>
            <GameIcon e="📺" />{tr`방송 관전 시점 (양측 패 실시간 공개 · 출전자와 채팅/음성 격리 중)`}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[0, 1].map((idx) => {
              const p = duel.players[idx];
              const hand = duel.spectatorHands![idx];
              const curPick = duel.spectatorPicks?.[idx] ?? null;
              return (
                <div
                  key={p.id}
                  style={{
                    padding: "7px 9px",
                    borderRadius: 8,
                    background: "rgba(35, 36, 30, 0.65)",
                    border: "1px solid rgba(183, 154, 200, 0.25)",
                  }}
                >
                  <div style={{ fontSize: "max(11.5px, var(--min-text, 11px))", fontWeight: 800, color: "#f3e8ff", marginBottom: 5 }}>
                    <PlayerName name={p.name} />
                    {curPick !== null && (
                      <span style={{ marginLeft: 6, color: "#f5dda0" }}>{tr`· 이번 패 [${curPick}]`}</span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((num) => {
                      const has = hand.includes(num);
                      const isBlack = num % 2 === 0;
                      const picked = curPick === num;
                      return (
                        <span
                          key={num}
                          className="mono"
                          style={{
                            width: 24,
                            height: 30,
                            borderRadius: 5,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "max(13px, var(--min-text, 11px))",
                            fontWeight: 900,
                            background: isBlack ? "#09090b" : "#fbf4e1",
                            color: isBlack ? "#fef3c7" : "#18181b",
                            border: picked ? "2px solid #e0a63c" : "1px solid #857a63",
                            opacity: has ? 1 : 0.16,
                          }}
                        >
                          {num}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Round History Strip */}
      {duel.history.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 6,
            justifyContent: "center",
            flexWrap: "wrap",
            paddingTop: 6,
            borderTop: "1px dashed rgba(181, 169, 140, 0.25)",
          }}
        >
          {duel.history.map((h) => (
            <div
              key={h.round}
              style={{
                padding: "5px 8px",
                borderRadius: 7,
                background: "rgba(35, 36, 30, 0.72)",
                border: "1px solid rgba(181, 169, 140, 0.25)",
                fontSize: "max(11.5px, var(--min-text, 11px))",
                textAlign: "center",
                minWidth: 66,
              }}
            >
              <div className="mono" style={{ fontSize: "max(10px, var(--min-text, 11px))", color: "#b5a98c", marginBottom: 3 }}>
                R{h.round}
              </div>
              <div style={{ display: "flex", justifyContent: "center", gap: 4, marginBottom: 3 }}>
                {h.shades.map((sh, i) => (
                  <span
                    key={i}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 4,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 900,
                      background: sh === "black" ? "#09090b" : "#fbf4e1",
                      color: sh === "black" ? "#fef3c7" : "#18181b",
                      border: h.winnerIndex === i ? "2px solid #6fa257" : "1px solid #857a63",
                    }}
                  >
                    {h.numbers ? h.numbers[i] : sh === "black" ? tr`흑` : tr`백`}
                  </span>
                ))}
              </div>
              <div style={{ fontSize: "max(10px, var(--min-text, 11px))", fontWeight: 800, color: h.winnerIndex === "draw" ? "#b5a98c" : "#b0d49b" }}>
                {h.winnerIndex === "draw" ? tr`무승부` : duel.players[h.winnerIndex].name.slice(0, 4)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
