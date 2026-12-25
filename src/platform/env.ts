interface PortalEnv {
  BASE_URL: string;
  VITE_PORTAL?: string;
  VITE_PORTAL_SDK?: string;
  VITE_API_ORIGIN?: string;
}

const env = (import.meta as unknown as { env: PortalEnv }).env;

/** True in the static build uploaded to web game portals (`npm run build:portal`) */
export const IS_PORTAL = env.VITE_PORTAL === "1";

/** True in the builds for one portal (`npm run build:crazygames`, `npm run build:poki`) */
export const HAS_PORTAL_SDK = Boolean(env.VITE_PORTAL_SDK);

/** Poki allows neither chat nor names that players typed themselves */
export const IS_POKI = env.VITE_PORTAL_SDK === "poki";

/** Esc also ends full screen, which portals provide themselves, so the game leaves that key alone there */
export const isCloseKey = (e: KeyboardEvent) => !IS_PORTAL && e.key === "Escape";

/** Empty on our own site, where the page and the API share an origin */
const API_ORIGIN = env.VITE_API_ORIGIN ?? "";

/** `path` starts with "/api/" */
export function apiUrl(path: string): string {
  return API_ORIGIN + path;
}

export function wsUrl(path: string): string {
  const url = new URL(path, API_ORIGIN || window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

/** File in `public/`; `path` has no leading slash. Portals host the game in a subfolder. */
export function assetUrl(path: string): string {
  return env.BASE_URL + path;
}
