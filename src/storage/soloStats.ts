import { storage } from "../platform/storage";
import type { PuzzleType } from "../../shared/puzzles/types";

export interface PuzzleMasteryEntry {
  attempts: number;
  solves: number;
  bestSec: number | null;
}

export interface DailyChallengeRecord {
  score: number;
  solved: number;
  totalSec: number;
}

export interface SoloMasteryLedger {
  puzzles: Partial<Record<PuzzleType, PuzzleMasteryEntry>>;
  duelPlayed: number;
  duelWins: number;
  duelStreak: number;
  duelBestStreak: number;
  dailyChallenges: Record<string, DailyChallengeRecord>;
}

const STORAGE_KEY = "brain_arena_solo_mastery_v1";

function emptyLedger(): SoloMasteryLedger {
  return {
    puzzles: {},
    duelPlayed: 0,
    duelWins: 0,
    duelStreak: 0,
    duelBestStreak: 0,
    dailyChallenges: {},
  };
}

export function loadSoloMastery(): SoloMasteryLedger {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyLedger();
    const parsed = JSON.parse(raw) as Partial<SoloMasteryLedger>;
    return {
      puzzles: parsed.puzzles && typeof parsed.puzzles === "object" ? parsed.puzzles : {},
      duelPlayed: Number(parsed.duelPlayed) || 0,
      duelWins: Number(parsed.duelWins) || 0,
      duelStreak: Number(parsed.duelStreak) || 0,
      duelBestStreak: Number(parsed.duelBestStreak) || 0,
      dailyChallenges:
        parsed.dailyChallenges && typeof parsed.dailyChallenges === "object"
          ? parsed.dailyChallenges
          : {},
    };
  } catch {
    return emptyLedger();
  }
}

function saveSoloMastery(ledger: SoloMasteryLedger): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // ignore storage quota errors
  }
}

export function recordSoloPuzzleResult(
  type: PuzzleType,
  solved: boolean,
  solveSec?: number
): SoloMasteryLedger {
  const ledger = loadSoloMastery();
  const prev = ledger.puzzles[type] ?? { attempts: 0, solves: 0, bestSec: null };
  const nextBest =
    solved && typeof solveSec === "number"
      ? prev.bestSec === null
        ? Number(solveSec.toFixed(1))
        : Math.min(prev.bestSec, Number(solveSec.toFixed(1)))
      : prev.bestSec;

  ledger.puzzles[type] = {
    attempts: prev.attempts + 1,
    solves: prev.solves + (solved ? 1 : 0),
    bestSec: nextBest,
  };
  saveSoloMastery(ledger);
  return ledger;
}

export function recordSoloDuelOutcome(won: boolean): SoloMasteryLedger {
  const ledger = loadSoloMastery();
  ledger.duelPlayed += 1;
  if (won) {
    ledger.duelWins += 1;
    ledger.duelStreak += 1;
    ledger.duelBestStreak = Math.max(ledger.duelBestStreak, ledger.duelStreak);
  } else {
    ledger.duelStreak = 0;
  }
  saveSoloMastery(ledger);
  return ledger;
}

export function countMasteredPuzzles(ledger: SoloMasteryLedger): number {
  return Object.values(ledger.puzzles).filter((e) => e && e.solves > 0).length;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDailyChallengeSeed(dateKey: string): number {
  const str = `brain-arena-daily:${dateKey}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 900_000 + 100_000;
}

export function recordDailyChallengeResult(
  dateKey: string,
  score: number,
  solved: number,
  totalSec: number
): SoloMasteryLedger {
  const ledger = loadSoloMastery();
  const prev = ledger.dailyChallenges[dateKey];
  if (!prev || score > prev.score || (score === prev.score && totalSec < prev.totalSec)) {
    ledger.dailyChallenges[dateKey] = {
      score,
      solved,
      totalSec: Number(totalSec.toFixed(1)),
    };
    saveSoloMastery(ledger);
  }
  return ledger;
}
