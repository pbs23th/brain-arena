/** Poki SDK v2: https://developers.poki.com/guide/sdk-html5 */
import "./poki.css";
import { connectPortal, wait } from "./portal";

interface PokiSdk {
  init(): Promise<void>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart?: () => void): Promise<void>;
  shareableURL(params: Record<string, string>): Promise<string>;
  /** Place of Poki's own button on phones: percent of the height, then pixels */
  movePill?(topPercent: number, topPx: number): void;
  getURLParam(name: string): string | null | undefined;
}

declare global {
  interface Window {
    PokiSDK?: PokiSdk;
  }
}

const INIT_LIMIT_MS = 4000;

/** Call once, before the game starts */
export async function startPoki(): Promise<void> {
  keepPageStill();
  const sdk = window.PokiSDK;
  if (!sdk) return;
  try {
    await Promise.race([sdk.init(), wait(INIT_LIMIT_MS)]);
  } catch {
    // An ad blocker: Poki asks to start the game anyway
  }
  try {
    sdk.movePill?.(0, 0); // poki.css keeps that corner free
  } catch {
    // The button stays a little lower
  }
  connectPortal({
    // Poki asks for as many chances as possible and decides by itself which of them show an ad.
    // They must come right before play goes on, so never before results.
    adMoments: ["play", "rematch", "online_lobby", "duel_lobby"],
    // The start callback "might not always get called", so an ad may be playing without it
    adStartLimitMs: 60_000,
    showAd: (onStart) => sdk.commercialBreak(onStart),
    loadingFinished: () => sdk.gameLoadingFinished(),
    gameplayStart: () => sdk.gameplayStart(),
    gameplayStop: () => sdk.gameplayStop(),
    invitedRoom: () => sdk.getURLParam("room"),
    inviteLink: (room) => sdk.shareableURL({ room }),
  });
}

/** The game sits inside Poki's page, which must not scroll while someone plays. Lists in the game still do. */
function keepPageStill(): void {
  const scrolls = (target: EventTarget | null) => {
    for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement)
      if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
    return false;
  };
  window.addEventListener("wheel", (e) => void (scrolls(e.target) || e.preventDefault()), { passive: false });
  window.addEventListener("keydown", (e) => {
    if (!["ArrowDown", "ArrowUp", " "].includes(e.key)) return;
    const control = e.target instanceof Element && e.target.closest("input, textarea, select, button, a, iframe");
    if (!control && !scrolls(e.target)) e.preventDefault();
  });
}
