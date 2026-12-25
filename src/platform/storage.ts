import { portalData } from "./crazygames";

/** Saved settings and progress: on CrazyGames they follow the player's account, elsewhere they stay in the browser */
export const storage = {
  getItem(key: string): string | null {
    try {
      const data = portalData();
      if (data) return data.getItem(key);
    } catch {
      // The game was submitted without "Progress Save": use the browser
    }
    return localStorage.getItem(key);
  },
  setItem(key: string, value: string): void {
    try {
      const data = portalData();
      if (data) return data.setItem(key, value);
    } catch {
      // as above
    }
    localStorage.setItem(key, value);
  },
};
