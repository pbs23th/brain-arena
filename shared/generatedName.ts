/**
 * Ready-made player names. Web game portals (CrazyGames, Poki) use these for guests (and Poki for everyone)
 * so unmoderated typed names cannot enter safe rooms; rooms created there turn any other name into one of these.
 */
const FIRST = [
  "Brave", "Bright", "Calm", "Clever", "Cosmic", "Curious", "Daring", "Eager", "Gentle", "Golden", "Happy",
  "Jolly", "Lucky", "Mighty", "Nimble", "Noble", "Quick", "Quiet", "Sharp", "Silver", "Sunny", "Swift", "Witty", "Wise",
];
const SECOND = [
  "Badger", "Bear", "Crane", "Dolphin", "Eagle", "Falcon", "Fox", "Hare", "Hawk", "Heron", "Koala", "Lion", "Lynx",
  "Otter", "Owl", "Panda", "Penguin", "Raven", "Robin", "Seal", "Tiger", "Turtle", "Whale", "Wolf",
];
const FORMAT = new RegExp(`^(${FIRST.join("|")})(${SECOND.join("|")})[1-9][0-9]$`);

/** `pick(n)` returns a whole number from 0 to n - 1 */
function build(pick: (n: number) => number): string {
  return `${FIRST[pick(FIRST.length)]}${SECOND[pick(SECOND.length)]}${10 + pick(90)}`;
}

export const randomName = () => build((n) => Math.floor(Math.random() * n));

export const isGeneratedName = (name: string) => FORMAT.test(name);

/** Keeps a saved preset name or assigns a fresh one for portal guests. */
export const resolveGuestName = (saved: string | null): string =>
  saved && isGeneratedName(saved) ? saved : randomName();

/** Enforces preset names inside safe portal rooms regardless of client input. */
export const sanitizeRoomName = (typedName: string, playerId: string, safe: boolean): string =>
  safe && !isGeneratedName(typedName) ? generatedNameFor(playerId) : typedName;

/** The same player keeps the same name when they come back */
export function generatedNameFor(playerId: string): string {
  let hash = 2166136261;
  for (let i = 0; i < playerId.length; i++) hash = Math.imul(hash ^ playerId.charCodeAt(i), 16777619) >>> 0;
  return build((n) => {
    const value = hash % n;
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
    return value;
  });
}
