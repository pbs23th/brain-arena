/** "SingingCheese.TLNU" -> "Singing", "Cheese.", "TLNU": where a name without spaces may go to a new line */
function nameParts(name: string): string[] {
  // No lookbehind: Safari before 16.4 cannot parse it
  return name.replace(/([._])(?=[^._])|([a-z])(?=[A-Z])/g, "$&\n").split("\n");
}

/** True when one unbreakable part is too long for a narrow card at the normal size */
export function hasLongPart(name: string): boolean {
  return name.split(" ").flatMap(nameParts).some((part) => part.length > 8);
}

/** A player name that breaks at its natural joints instead of in the middle of a word */
export function PlayerName({ name }: { name: string }) {
  // A zero-width space, because <wbr> would also break names in one-line rows
  return <>{nameParts(name).join("\u200b")}</>;
}
