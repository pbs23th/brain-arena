import { txt } from "../text";
import {
  applyBlackWhitePick,
  createBlackWhiteDuel,
  handleBlackWhiteTimeout,
  projectBlackWhite,
} from "./blackWhite";
import {
  applyBlindOmokPlace,
  createBlindOmokDuel,
  handleBlindOmokTimeout,
  projectBlindOmok,
} from "./blindOmok";
import {
  applyMonorailCommit,
  applyMonorailConcede,
  applyMonorailDeclareImpossible,
  createMonorailDuel,
  handleMonorailTimeout,
} from "./monorail";
import type {
  DuelAction,
  DuelGameType,
  DuelPlayerRef,
  DuelServerState,
  PublicDuelState,
} from "./types";
import {
  applyWallGoMove,
  applyWallGoPlace,
  applyWallGoWall,
  createWallGoDuel,
  handleWallGoTimeout,
} from "./wallGo";

export * from "./types";
export { chooseDuelAiAction } from "./ai";
export { tileShade } from "./blackWhite";
export {
  getReachableWallGoCells,
  getValidWallDirs,
  isWallBlocked,
  evaluateWallGoTerritories,
} from "./wallGo";
export {
  TRACK_OPENINGS,
  isSingleClosedLoop,
  validateMonorailPlacements,
} from "./monorail";

export const ALL_DUEL_GAMES: DuelGameType[] = [
  "black_white",
  "wall_go",
  "blind_omok",
  "monorail",
];

export function createDuel(
  gameType: DuelGameType,
  players: [DuelPlayerRef, DuelPlayerRef],
  now: number,
  leadOverride?: 0 | 1
): DuelServerState {
  switch (gameType) {
    case "black_white": {
      const lead: 0 | 1 = leadOverride ?? (now % 2 === 0 ? 0 : 1);
      return createBlackWhiteDuel(players, lead, now);
    }
    case "wall_go":
      return createWallGoDuel(players, now);
    case "blind_omok":
      return createBlindOmokDuel(players, now);
    case "monorail":
      return createMonorailDuel(players, now);
  }
}

export function applyDuelAction(
  state: DuelServerState,
  actorId: string,
  action: DuelAction,
  now: number
): { ok: boolean; error?: string; foul?: boolean } {
  const actorIndex: 0 | 1 | -1 =
    state.players[0].id === actorId ? 0 : state.players[1].id === actorId ? 1 : -1;
  if (actorIndex === -1) {
    return { ok: false, error: "관전자는 대결에 개입할 수 없습니다." };
  }

  if (action.kind === "resign") {
    if (state.winnerIndex !== null) return { ok: false, error: "이미 종료된 대결입니다." };
    const winner: 0 | 1 = actorIndex === 0 ? 1 : 0;
    state.winnerIndex = winner;
    if (state.gameType === "wall_go" || state.gameType === "monorail") {
      state.subPhase = "finished";
    }
    state.winReason = txt`${state.players[actorIndex].name}님 기권! ${state.players[winner].name}님 승리!`;
    state.lastMessage = txt`🏳️ ${state.winReason}`;
    return { ok: true };
  }

  switch (state.gameType) {
    case "black_white":
      if (action.kind !== "bw_pick") return { ok: false, error: "잘못된 액션입니다." };
      return applyBlackWhitePick(state, actorIndex, action.value, now);

    case "wall_go":
      if (action.kind === "wg_place") return applyWallGoPlace(state, actorIndex, action.r, action.c, now);
      if (action.kind === "wg_move")
        return applyWallGoMove(state, actorIndex, action.pieceId, action.toR, action.toC);
      if (action.kind === "wg_wall") return applyWallGoWall(state, actorIndex, action.dir, now);
      return { ok: false, error: "잘못된 액션입니다." };

    case "blind_omok":
      if (action.kind !== "omok_place") return { ok: false, error: "잘못된 액션입니다." };
      return applyBlindOmokPlace(state, actorIndex, action.r, action.c, now);

    case "monorail":
      if (action.kind === "mono_commit")
        return applyMonorailCommit(state, actorIndex, action.placements, now);
      if (action.kind === "mono_declare_impossible")
        return applyMonorailDeclareImpossible(state, actorIndex, now);
      if (action.kind === "mono_concede") return applyMonorailConcede(state, actorIndex);
      return { ok: false, error: "잘못된 액션입니다." };
  }
}

export function handleDuelTimeout(state: DuelServerState, now: number): void {
  if (state.winnerIndex !== null) return;
  switch (state.gameType) {
    case "black_white":
      handleBlackWhiteTimeout(state, now);
      break;
    case "wall_go":
      handleWallGoTimeout(state, now);
      break;
    case "blind_omok":
      handleBlindOmokTimeout(state, now);
      break;
    case "monorail":
      handleMonorailTimeout(state, now);
      break;
  }
}

export function projectDuelForViewer(
  state: DuelServerState,
  viewerId: string,
  now: number,
  broadcastSpectator = false
): PublicDuelState {
  switch (state.gameType) {
    case "black_white":
      return projectBlackWhite(state, viewerId, broadcastSpectator);
    case "blind_omok":
      return projectBlindOmok(state, now, viewerId, broadcastSpectator);
    case "wall_go":
    case "monorail":
      return state;
  }
}
