/** CrazyGames SDK v3: https://docs.crazygames.com/sdk/intro/ */
import { connectPortal, setMuted, setPortalUsername, wait } from "./portal";

interface CrazyUser {
  username: string;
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

/** Call once, before the game reads saved data */
export async function startCrazyGames(): Promise<void> {
  const sdk = window.CrazyGames?.SDK;
  if (!sdk) return;
  const quietly = async (step: () => unknown) => {
    try {
      await step();
    } catch (e) {
      console.warn("[CrazyGames]", e);
    }
  };
  await quietly(() => Promise.race([sdk.init(), wait(INIT_LIMIT_MS)]));
  if (sdk.environment !== "local" && sdk.environment !== "crazygames") return;

  connectPortal({
    // CrazyGames itself keeps ads at least 3 minutes apart, and shows none during Basic Launch
    adMoments: ["results", "rematch", "online_results", "duel_lobby"],
    adStartLimitMs: 10_000,
    showAd: (onStart) =>
      new Promise<void>((resolve) =>
        sdk.ad.requestAd("midgame", { adStarted: onStart, adFinished: resolve, adError: () => resolve() })
      ),
    loadingFinished: () => sdk.game.loadingStop(),
    gameplayStart: () => sdk.game.gameplayStart(),
    gameplayStop: () => sdk.game.gameplayStop(),
    celebrate: () => sdk.game.happytime(),
    data: () => sdk.data,
    invitedRoom: () => sdk.game.inviteParams?.room as string | undefined,
    inviteLink: (room) => sdk.game.inviteLink({ room }),
    wantsInstantRoom: () => Boolean(sdk.game.isInstantMultiplayer),
    onInvitation: (fn) => sdk.game.addJoinRoomListener((params) => fn(String(params.room ?? ""))),
    reportRoom: (roomId, isJoinable) => sdk.game.updateRoom({ roomId, isJoinable, inviteParams: { room: roomId } }),
    reportLeftRoom: () => sdk.game.leftRoom(),
  });

  await quietly(() => sdk.game.loadingStart());
  await quietly(() => {
    const apply = (settings?: CrazySettings) => setMuted("portal", Boolean(settings?.muteAudio));
    apply(sdk.game.settings);
    sdk.game.addSettingsChangeListener(apply);
  });
  await quietly(async () => {
    if (!sdk.user.isUserAccountAvailable) return;
    const apply = (user?: CrazyUser | null | void) => setPortalUsername(user?.username || null);
    sdk.user.addAuthListener(apply);
    const user = await Promise.race([sdk.user.getUser(), wait(INIT_LIMIT_MS)]);
    if (user) apply(user);
  });
}
