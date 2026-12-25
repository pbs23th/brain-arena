/**
 * CrazyGames SDK v3 (https://docs.crazygames.com/sdk/intro/). Every function here is safe to call on any
 * site: without the SDK, or when CrazyGames switches a feature off, it does nothing.
 */
import { useEffect, useSyncExternalStore } from "react";

interface CrazyUser {
  username: string;
  profilePictureUrl: string;
}
type InviteParams = Record<string, string | number>;
interface CrazySettings {
  muteAudio?: boolean;
}
interface CrazySdk {
  environment: "uninitialized" | "local" | "crazygames" | "disabled";
  init(): Promise<void>;
  ad: {
    requestAd(
      type: "midgame" | "rewarded",
      callbacks: { adStarted: () => void; adFinished: () => void; adError: (error: unknown) => void }
    ): void;
  };
  game: {
    settings?: CrazySettings;
    inviteParams?: InviteParams | null;
    isInstantMultiplayer?: boolean;
    addSettingsChangeListener(fn: (settings: CrazySettings) => void): void;
    addJoinRoomListener(fn: (params: InviteParams) => void): void;
    gameplayStart(): void;
    gameplayStop(): void;
    loadingStart(): void;
    loadingStop(): void;
    happytime(): void;
    inviteLink(params: InviteParams): string;
    updateRoom(room: { roomId: string; isJoinable: boolean; inviteParams: InviteParams }): void;
    leftRoom(): void;
  };
  user: {
    isUserAccountAvailable: boolean;
    systemInfo?: { locale?: string };
    getUser(): Promise<CrazyUser | null>;
    addAuthListener(fn: (user: CrazyUser | null) => void): void;
  };
  data: Pick<Storage, "getItem" | "setItem">;
}

declare global {
  interface Window {
    CrazyGames?: { SDK: CrazySdk };
  }
}

/** Off CrazyGames the SDK waits 7 seconds for an answer; the game does not */
const INIT_LIMIT_MS = 4000;
/** An ad that never starts must not keep the game waiting */
const AD_START_LIMIT_MS = 10_000;

let sdk: CrazySdk | null = null;
let username: string | null = null;
let adPlaying = false;
let adBreak: Promise<void> | null = null;
let inGameplay = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const mutedBy = new Set<"portal" | "ad">();
let onMute: (muted: boolean) => void = () => {};

function setMuted(reason: "portal" | "ad", muted: boolean): void {
  if (muted) mutedBy.add(reason);
  else mutedBy.delete(reason);
  onMute(mutedBy.size > 0);
}

/** The sound engine follows the mute button on the CrazyGames page, and stays silent during ads */
export function followMute(fn: (muted: boolean) => void): void {
  onMute = fn;
  fn(mutedBy.size > 0);
}

/** SDK calls may throw (feature disabled, embedded elsewhere). The game goes on without them. */
function attempt<T>(call: (active: CrazySdk) => T): T | undefined {
  if (!sdk) return undefined;
  try {
    return call(sdk);
  } catch (e) {
    console.warn("[CrazyGames]", e);
    return undefined;
  }
}

function setUser(user: CrazyUser | null): void {
  username = user?.username || null;
  emit();
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Call once, before the game reads saved data */
export async function startCrazyGames(): Promise<void> {
  const found = window.CrazyGames?.SDK;
  if (!found) return;
  try {
    await Promise.race([found.init(), wait(INIT_LIMIT_MS)]);
  } catch (e) {
    console.warn("[CrazyGames]", e);
  }
  if (found.environment !== "local" && found.environment !== "crazygames") return;
  sdk = found;
  attempt((s) => s.game.loadingStart());

  const applySettings = (settings?: CrazySettings) => setMuted("portal", Boolean(settings?.muteAudio));
  attempt((s) => {
    applySettings(s.game.settings);
    s.game.addSettingsChangeListener(applySettings);
  });
  if (attempt((s) => s.user.isUserAccountAvailable)) {
    attempt((s) => s.user.addAuthListener(setUser));
    try {
      const user = await Promise.race([found.user.getUser(), wait(INIT_LIMIT_MS)]);
      if (user) setUser(user);
    } catch (e) {
      console.warn("[CrazyGames]", e);
    }
  }
}

export function finishLoading(): void {
  attempt((s) => s.game.loadingStop());
}

/** Saved progress that follows the player's CrazyGames account; null without the SDK */
export function portalData(): CrazySdk["data"] | null {
  return attempt((s) => s.data) ?? null;
}

export function portalLocale(): string | null {
  return attempt((s) => s.user.systemInfo?.locale) ?? null;
}

/** The signed-in player's CrazyGames name, or null for a guest */
export function usePortalUsername(): string | null {
  return useSyncExternalStore(subscribe, () => username);
}

/** Tells CrazyGames when the player is really playing, not in menus or between rounds */
export function useGameplay(active: boolean): void {
  useEffect(() => {
    if (!active || inGameplay) return;
    inGameplay = true;
    attempt((s) => s.game.gameplayStart());
    return () => {
      inGameplay = false;
      attempt((s) => s.game.gameplayStop());
    };
  }, [active]);
}

export function celebrate(): void {
  attempt((s) => s.game.happytime());
}

/**
 * Video ad between two matches. Resolves when the game may go on: after the ad, or at once when there is
 * none. CrazyGames itself keeps ads at least 3 minutes apart and shows none during Basic Launch.
 */
export function playAdBreak(): Promise<void> {
  if (!sdk) return Promise.resolve();
  if (adBreak) return adBreak;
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
    const timer = window.setTimeout(done, AD_START_LIMIT_MS);
    const requested = attempt((s) => {
      s.ad.requestAd("midgame", {
        adStarted: () => {
          window.clearTimeout(timer);
          setMuted("ad", true);
        },
        adFinished: done,
        adError: done,
      });
      return true;
    });
    if (!requested) done();
  });
  // Not in done(): the SDK may answer before the promise is even stored
  void adBreak.then(() => (adBreak = null));
  return adBreak;
}

export function useAdPlaying(): boolean {
  return useSyncExternalStore(subscribe, () => adPlaying);
}

// ---------- Rooms and invitations ----------

const ROOM_KEY = "room";
const roomOf = (params?: InviteParams | null) =>
  String(params?.[ROOM_KEY] ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

/** Room from the invitation that opened the game, or "" */
export function invitedRoom(): string {
  return roomOf(attempt((s) => s.game.inviteParams));
}

/** The player chose to play with friends on CrazyGames, so a room should open at once */
export function wantsInstantRoom(): boolean {
  return Boolean(attempt((s) => s.game.isInstantMultiplayer));
}

/** The player accepted an invitation while the game was already open */
export function onInvitation(fn: (roomCode: string) => void): void {
  attempt((s) =>
    s.game.addJoinRoomListener((params) => {
      const code = roomOf(params);
      if (code) fn(code);
    })
  );
}

export function inviteLinkFor(roomCode: string): string | null {
  return attempt((s) => s.game.inviteLink({ [ROOM_KEY]: roomCode })) ?? null;
}

export function reportRoom(roomCode: string, isJoinable: boolean): void {
  attempt((s) => s.game.updateRoom({ roomId: roomCode, isJoinable, inviteParams: { [ROOM_KEY]: roomCode } }));
}

export function reportLeftRoom(): void {
  attempt((s) => s.game.leftRoom());
}
