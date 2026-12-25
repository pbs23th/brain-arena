import { txt } from "../text";
import type {
  BlackWhitePublicState,
  BlackWhiteServerState,
  DuelPlayerRef,
  TileShade,
} from "./types";

export const BW_TURN_MS = 35_000;
const ROUND_RESULT_BANNER_MS = 2_400;

export function tileShade(value: number): TileShade {
  return value % 2 === 0 ? "black" : "white";
}

export function createBlackWhiteDuel(
  players: [DuelPlayerRef, DuelPlayerRef],
  firstLead: 0 | 1,
  now: number
): BlackWhiteServerState {
  const fullHand = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return {
    gameType: "black_white",
    players,
    turnIndex: firstLead,
    turnStartedAt: now,
    turnEndsAt: now + BW_TURN_MS,
    winnerIndex: null,
    lastMessage: txt`1라운드 시작! ${players[firstLead].name}님이 선공으로 타일을 선택합니다.`,
    round: 1,
    leadIndex: firstLead,
    hands: [[...fullHand], [...fullHand]],
    scores: [0, 0],
    currentPicks: [null, null],
    history: [],
  };
}

export function applyBlackWhitePick(
  state: BlackWhiteServerState,
  actorIndex: 0 | 1,
  value: number,
  now: number,
  fromTimeout = false
): { ok: boolean; error?: string } {
  if (state.winnerIndex !== null) {
    return { ok: false, error: "이미 종료된 대결입니다." };
  }
  if (state.turnIndex !== actorIndex) {
    return { ok: false, error: "지금은 상대 차례입니다." };
  }
  if (!Number.isInteger(value) || !state.hands[actorIndex].includes(value)) {
    return { ok: false, error: "보유하고 있지 않은 타일입니다." };
  }

  if (!fromTimeout) {
    const ct = (state.consecutiveTimeouts ??= [0, 0]);
    ct[actorIndex] = 0;
  }

  state.currentPicks[actorIndex] = value;

  const otherIndex: 0 | 1 = actorIndex === 0 ? 1 : 0;
  if (state.currentPicks[otherIndex] === null) {
    // Lead just picked -> reveal ONLY shade to follower
    const shadeLabel = tileShade(value) === "black" ? "흑(짝수)" : "백(홀수)";
    state.turnIndex = otherIndex;
    state.turnStartedAt = now;
    state.turnEndsAt = now + BW_TURN_MS;
    state.lastMessage = txt`${state.players[actorIndex].name}님이 [${shadeLabel}] 타일을 냈습니다! ${state.players[otherIndex].name}님 차례입니다.`;
    return { ok: true };
  }

  // Both players picked -> resolve round!
  const v0 = state.currentPicks[0]!;
  const v1 = state.currentPicks[1]!;
  state.hands[0] = state.hands[0].filter((x) => x !== v0);
  state.hands[1] = state.hands[1].filter((x) => x !== v1);

  const roundWinner: 0 | 1 | "draw" = v0 > v1 ? 0 : v1 > v0 ? 1 : "draw";
  if (roundWinner === 0) state.scores[0] += 1;
  else if (roundWinner === 1) state.scores[1] += 1;

  state.history.push({
    round: state.round,
    leadIndex: state.leadIndex,
    shades: [tileShade(v0), tileShade(v1)],
    numbers: [v0, v1],
    winnerIndex: roundWinner,
  });

  state.currentPicks = [null, null];
  state.roundResultUntil = now + ROUND_RESULT_BANNER_MS;

  const roundMsg =
    roundWinner === "draw"
      ? txt`${state.round}라운드 무승부! (점수 변화 없음)`
      : txt`${state.round}라운드 ${state.players[roundWinner].name}님 승리! (${state.scores[0]} : ${state.scores[1]})`;

  // Check match end: first to 5, after 9 rounds, OR mathematical clinch (leader ahead by more than remaining rounds!)
  const remainingRounds = 9 - state.round;
  const clinched = Math.abs(state.scores[0] - state.scores[1]) > remainingRounds;
  if (state.scores[0] >= 5 || state.scores[1] >= 5 || state.round >= 9 || clinched) {
    state.winnerIndex =
      state.scores[0] > state.scores[1]
        ? 0
        : state.scores[1] > state.scores[0]
          ? 1
          : "draw";
    state.winReason =
      state.winnerIndex === "draw"
        ? txt`9라운드 최종 동점 (${state.scores[0]} : ${state.scores[1]})`
        : txt`${state.players[state.winnerIndex].name}님 최종 승리! (${state.scores[0]} : ${state.scores[1]}${clinched && state.round < 9 && state.scores[state.winnerIndex] < 5 ? " · 조기 확정" : ""})`;
    state.lastMessage = txt`🏁 ${state.winReason}`;
    return { ok: true };
  }

  // Advance to next round (winner leads; on draw keep lead)
  const nextLead: 0 | 1 = roundWinner === "draw" ? state.leadIndex : roundWinner;
  state.round += 1;
  state.leadIndex = nextLead;
  state.turnIndex = nextLead;
  state.turnStartedAt = now;
  state.turnEndsAt = now + BW_TURN_MS;
  state.lastMessage = txt`${roundMsg} → ${state.round}라운드 선공: ${state.players[nextLead].name}님`;
  return { ok: true };
}

export function handleBlackWhiteTimeout(state: BlackWhiteServerState, now: number): void {
  if (state.winnerIndex !== null) return;
  const actor = state.turnIndex;
  const ct = (state.consecutiveTimeouts ??= [0, 0]);
  ct[actor] += 1;
  if (ct[actor] >= 2) {
    const winner: 0 | 1 = actor === 0 ? 1 : 0;
    state.winnerIndex = winner;
    state.winReason = txt`${state.players[actor].name}님 2연속 시간 초과 기권! ${state.players[winner].name}님 승리!`;
    state.lastMessage = txt`⏰ ${state.winReason}`;
    state.turnEndsAt = now;
    return;
  }
  const hand = state.hands[actor];
  if (hand.length === 0) return;
  // Auto-play a pseudo-random remaining tile (prevents opponent from free-sniping smallest tile)
  const pickIdx = Math.abs(Math.floor(now / 17) + state.round * 7 + actor * 3) % hand.length;
  applyBlackWhitePick(state, actor, hand[pickIdx], now, true);
}

export function projectBlackWhite(
  state: BlackWhiteServerState,
  viewerId: string,
  broadcastSpectator = false
): BlackWhitePublicState {
  const viewerIndex: 0 | 1 | -1 =
    state.players[0].id === viewerId ? 0 : state.players[1].id === viewerId ? 1 : -1;
  const isFinished = state.winnerIndex !== null;
  const revealForSpectator = viewerIndex === -1 && broadcastSpectator;

  const countShades = (hand: number[]): [number, number] => {
    let black = 0;
    let white = 0;
    for (const v of hand) {
      if (v % 2 === 0) black++;
      else white++;
    }
    return [black, white];
  };

  return {
    gameType: "black_white",
    players: state.players,
    turnIndex: state.turnIndex,
    turnStartedAt: state.turnStartedAt,
    turnEndsAt: state.turnEndsAt,
    winnerIndex: state.winnerIndex,
    winReason: state.winReason,
    lastMessage: state.lastMessage,
    disconnectedPlayerId: state.disconnectedPlayerId,
    disconnectForfeitAt: state.disconnectForfeitAt,
    round: state.round,
    leadIndex: state.leadIndex,
    myHand: viewerIndex === -1 ? [] : [...state.hands[viewerIndex]],
    remainingShades: [countShades(state.hands[0]), countShades(state.hands[1])],
    scores: [...state.scores] as [number, number],
    submittedShades: [
      state.currentPicks[0] !== null ? tileShade(state.currentPicks[0]) : null,
      state.currentPicks[1] !== null ? tileShade(state.currentPicks[1]) : null,
    ],
    myCurrentPick: viewerIndex === -1 ? null : state.currentPicks[viewerIndex],
    spectatorHands: revealForSpectator
      ? [[...state.hands[0]], [...state.hands[1]]]
      : undefined,
    spectatorPicks: revealForSpectator
      ? [state.currentPicks[0], state.currentPicks[1]]
      : undefined,
    roundResultUntil: state.roundResultUntil,
    history: state.history.map((h) => ({
      round: h.round,
      leadIndex: h.leadIndex,
      shades: h.shades,
      numbers: isFinished || revealForSpectator ? h.numbers : undefined,
      winnerIndex: h.winnerIndex,
    })),
  };
}
