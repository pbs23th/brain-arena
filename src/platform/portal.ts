/**
 * What the game asks of the portal it runs on. Each portal's SDK file (crazygames.ts, poki.ts) connects
 * itself here. Without a portal, or when it switches a feature off, everything here does nothing.
 */
import { useEffect, useSyncExternalStore } from "react";

/**
 * Where an ad may appear. Portals differ: CrazyGames wants ads after a match, Poki right before play goes on.
 * - results: a solo match is over, before its results
 * - play: the player pressed a button that starts the next puzzle or match
 * - rematch: the player asked for another 1:1 game against the AI
 * - online_results: an online match is over, before its results
 * - online_lobby, duel_lobby: back to the lobby after an online match, or after a 1:1 duel
 */
export type AdMoment = "results" | "play" | "rematch" | "online_results" | "online_lobby" | "duel_lobby";

export interface Portal {
  adMoments: AdMoment[];
  /** How long the game waits for an ad that never reports its start */
  adStartLimitMs: number;
  /** Settles when the game may go on, with or without an ad */
  showAd(onStart: () => void): Promise<unknown>;
  loadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  celebrate?(): void;
  /** Saved data that follows the player's portal account */
  data?(): Pick<Storage, "getItem" | "setItem">;
  /** Room from the invitation that opened the game */
  invitedRoom(): string | null | undefined;
  inviteLink(roomCode: string): string | Promise<string>;
  /** The player chose to play with friends, so a room should open at once */
  wantsInstantRoom?(): boolean;
  /** The player accepted an invitation while the game was already open */
  onInvitation?(fn: (room: string) => void): void;
  reportRoom?(roomCode: string, isJoinable: boolean): void;
  reportLeftRoom?(): void;
}

let portal: Portal | null = null;
let username: string | null = null;
let adPlaying = false;
let adBreak: Promise<void> | null = null;
let inGameplay = false;
const mutedBy = new Set<"portal" | "ad">();
let onMute: (muted: boolean) => void = () => {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Portal calls may throw (feature disabled, embedded elsewhere). The game goes on without them. */
function attempt<T>(call: (active: Portal) => T): T | undefined {
  if (!portal) return undefined;
  try {
    return call(portal);
  } catch (e) {
    console.warn("[portal]", e);
    return undefined;
  }
}

// ---------- For the SDK files ----------

export function connectPortal(connected: Portal): void {
  portal = connected;
}

export function setPortalUsername(name: string | null): void {
  username = name;
  emit();
}

export function setMuted(reason: "portal" | "ad", muted: boolean): void {
  if (muted) mutedBy.add(reason);
  else mutedBy.delete(reason);
  onMute(mutedBy.size > 0);
}

// ---------- For the game ----------

/** The sound engine follows the portal's own mute button, and stays silent during ads */
export function followMute(fn: (muted: boolean) => void): void {
  onMute = fn;
  fn(mutedBy.size > 0);
}

export function finishLoading(): void {
  attempt((p) => p.loadingFinished());
}

export function portalData(): Pick<Storage, "getItem" | "setItem"> | null {
  return attempt((p) => p.data?.()) ?? null;
}

/** The signed-in player's portal name, or null for a guest */
export function usePortalUsername(): string | null {
  return useSyncExternalStore(subscribe, () => username);
}

export function useAdPlaying(): boolean {
  return useSyncExternalStore(subscribe, () => adPlaying);
}

/** Tells the portal when the player is really playing: not in menus, between rounds or during an ad */
export function useGameplay(playing: boolean): void {
  const active = !useAdPlaying() && playing;
  useEffect(() => {
    if (!active || inGameplay) return;
    inGameplay = true;
    attempt((p) => p.gameplayStart());
    return () => {
      inGameplay = false;
      attempt((p) => p.gameplayStop());
    };
  }, [active]);
}

export function celebrate(): void {
  attempt((p) => p.celebrate?.());
}

/**
 * Offers the portal a moment for a video ad. Resolves when the game may go on: after the ad, or at once
 * when there is none. How often ads really appear is up to the portal.
 */
export function playAdBreak(moment: AdMoment): Promise<void> {
  if (!portal?.adMoments.includes(moment)) return Promise.resolve();
  if (adBreak) return adBreak;
  const { adStartLimitMs } = portal;
  adBreak = new Promise<void>((resolve) => {
    adPlaying = true;
    emit();
    const done = () => {
      window.clearTimeout(timer);
      setMuted("ad", false);
      adPlaying = false;
      emit();
      resolve();
    };
    const timer = window.setTimeout(done, adStartLimitMs);
    const ad = attempt((p) =>
      p.showAd(() => {
        window.clearTimeout(timer);
        setMuted("ad", true);
      })
    );
    if (ad) ad.then(done, done);
    else done();
  });
  // Not in done(): the portal may answer before the promise is even stored
  void adBreak.then(() => (adBreak = null));
  return adBreak;
}

const roomCodeOf = (raw: unknown) => String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

/** Room from the invitation that opened the game, or "" */
export function invitedRoom(): string {
  return roomCodeOf(attempt((p) => p.invitedRoom()));
}

export function wantsInstantRoom(): boolean {
  return Boolean(attempt((p) => p.wantsInstantRoom?.()));
}

export function onInvitation(fn: (roomCode: string) => void): void {
  attempt((p) =>
    p.onInvitation?.((room) => {
      const code = roomCodeOf(room);
      if (code) fn(code);
    })
  );
}

export async function inviteLinkFor(roomCode: string): Promise<string | null> {
  try {
    return (await portal?.inviteLink(roomCode)) || null;
  } catch {
    return null;
  }
}

export function reportRoom(roomCode: string, isJoinable: boolean): void {
  attempt((p) => p.reportRoom?.(roomCode, isJoinable));
}

export function reportLeftRoom(): void {
  attempt((p) => p.reportLeftRoom?.());
}
