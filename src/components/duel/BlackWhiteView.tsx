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
                <div className="mono" style={{ textAlign: "center", fontWeight: 900, fontSize: 18, color: "#fde68a" }}>
                  R{duel.round}/9
                </div>
              )}
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: isTurn ? "rgba(245, 158, 11, 0.18)" : "rgba(15, 23, 42, 0.55)",
                  border: `2px solid ${isTurn ? "#f59e0b" : "rgba(148, 163, 184, 0.28)"}`,
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 900, marginBottom: 4 }}>
                  {isLead && <span style={{ color: "#fcd34d", marginRight: 4 }}>★선공</span>}
                  {p.name}
                  {myIndex === idx && <span style={{ fontSize: 11, color: "#94a3b8" }}> (나)</span>}
                </div>
                <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: "#fffbeb", lineHeight: 1.1 }}>
                  {duel.scores[idx]}
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 6, fontSize: 11.5 }}>
                  <span style={{ padding: "1px 7px", borderRadius: 4, background: "#111827", border: "1px solid #64748b", color: "#e2e8f0" }}>
                    흑 {blk}
                  </span>
                  <span style={{ padding: "1px 7px", borderRadius: 4, background: "#f8fafc", color: "#0f172a", fontWeight: 800 }}>
                    백 {wht}
                  </span>
                </div>
                {submitted && (
                  <div
                    style={{
                      marginTop: 7,
                      display: "inline-block",
                      padding: "3px 10px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 900,
                      background: submitted === "black" ? "#09090b" : "#fafaf9",
                      color: submitted === "black" ? "#fde68a" : "#18181b",
                      border: "1.5px solid #d4a03c",
                    }}
                  >
                    제출됨: {submitted === "black" ? "흑(짝수) ?" : "백(홀수) ?"}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Status Message */}
      <div
        style={{
          textAlign: "center",
          padding: "8px 12px",
          borderRadius: 8,
          background: "rgba(30, 41, 59, 0.72)",
          border: "1px solid rgba(212, 160, 60, 0.35)",
          fontSize: 13.5,
          fontWeight: 700,
          color: "#fef3c7",
        }}
      >
        {duel.lastMessage}
      </div>

      {/* My 0..8 Tile Hand */}
      {myIndex !== -1 && duel.winnerIndex === null && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, color: "#cbd5e1", marginBottom: 8, textAlign: "center" }}>
            {isMyTurn
              ? "낼 타일을 선택하세요 (짝수=흑, 홀수=백)"
              : duel.myCurrentPick !== null
                ? `내가 낸 타일: [${duel.myCurrentPick}] — 상대 선택 대기 중...`
                : "상대가 타일을 고르는 중..."}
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
                      ? "3px solid #f59e0b"
                      : isBlack
                        ? "2px solid #94a3b8"
                        : "2px solid #334155",
                    background: isBlack
                      ? "linear-gradient(180deg, #27272a, #09090b)"
                      : "linear-gradient(180deg, #ffffff, #e7e5e4)",
                    color: isBlack ? "#fef3c7" : "#18181b",
                    fontSize: 24,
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
            background: "rgba(88, 28, 135, 0.22)",
            border: "1.5px solid rgba(192, 132, 252, 0.45)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 11.5, fontWeight: 900, color: "#e9d5ff", textAlign: "center" }}>
            📺 방송 관전 시점 (양측 패 실시간 공개 · 대전자와 채팅/음성 격리 중)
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
                    background: "rgba(15, 23, 42, 0.65)",
                    border: "1px solid rgba(192, 132, 252, 0.25)",
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: "#f3e8ff", marginBottom: 5 }}>
                    {p.name}
                    {curPick !== null && (
                      <span style={{ marginLeft: 6, color: "#fde68a" }}>· 이번 패 [{curPick}]</span>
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
                            fontSize: 13,
                            fontWeight: 900,
                            background: isBlack ? "#09090b" : "#fafaf9",
                            color: isBlack ? "#fef3c7" : "#18181b",
                            border: picked ? "2px solid #f59e0b" : "1px solid #64748b",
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
            borderTop: "1px dashed rgba(148, 163, 184, 0.25)",
          }}
        >
          {duel.history.map((h) => (
            <div
              key={h.round}
              style={{
                padding: "5px 8px",
                borderRadius: 7,
                background: "rgba(15, 23, 42, 0.72)",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                fontSize: 11.5,
                textAlign: "center",
                minWidth: 66,
              }}
            >
              <div className="mono" style={{ fontSize: 10, color: "#94a3b8", marginBottom: 3 }}>
                R{h.round}
              </div>
              <div style={{ display: "flex", justifyContent: "center", gap: 4, marginBottom: 3 }}>
                {h.shades.map((sh, i) => (
                  <span
                    key={i}
                    className="mono"
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 4,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 900,
                      background: sh === "black" ? "#09090b" : "#fafaf9",
                      color: sh === "black" ? "#fef3c7" : "#18181b",
                      border: h.winnerIndex === i ? "2px solid #22c55e" : "1px solid #64748b",
                    }}
                  >
                    {h.numbers ? h.numbers[i] : sh === "black" ? "흑" : "백"}
                  </span>
                ))}
              </div>
              <div style={{ fontSize: 10, fontWeight: 800, color: h.winnerIndex === "draw" ? "#94a3b8" : "#6ee7b7" }}>
                {h.winnerIndex === "draw" ? "무승부" : duel.players[h.winnerIndex].name.slice(0, 4)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
