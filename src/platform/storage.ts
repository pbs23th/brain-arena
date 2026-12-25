import { portalData } from "./portal";

/** Private windows can refuse storage: then things are remembered until the page closes */
const memory = new Map<string, string>();

/** Saved settings and progress: on CrazyGames they follow the player's account, elsewhere they stay in the browser */
export const storage = {
  getItem(key: string): string | null {
    try {
      const data = portalData();
      if (data) return data.getItem(key);
    } catch {
      // The game was submitted without "Progress Save": use the browser
    }
    try {
      return localStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      const data = portalData();
      if (data) return data.setItem(key, value);
    } catch {
      // as above
    }
    try {
      localStorage.setItem(key, value);
    } catch {
      memory.set(key, value);
    }
  },
};
