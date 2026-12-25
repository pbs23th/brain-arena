/**
 * Game text that every player reads in their own language.
 *
 * The engine and the server write Korean source sentences. A sentence with values is written as
 * txt`${name}님이 입장했습니다.` and travels as its pattern ("{0}님이 입장했습니다.") plus the values, so each
 * client can look the pattern up in its dictionary (src/i18n). Sentences without values are their own key.
 */

const OPEN = "\u0001";
const NEXT = "\u0002";
const CLOSE = "\u0003";

/** {0} is a value; {0|move|moves} is the word that fits that value */
const PLACEHOLDER = /\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g;

export type TextParam = string | number | boolean | null | undefined;

/** Pattern of a tagged template: `a${x}b${y}` -> "a{0}b{1}" */
export function patternOf(strings: readonly string[]): string {
  return strings.reduce((out, s, i) => (i === 0 ? s : `${out}{${i - 1}}${s}`), "");
}

const asText = (p: TextParam): string => (p === null || p === undefined || typeof p === "boolean" ? "" : String(p));

/** Packs a sentence and its values into one string. The values may be packed sentences themselves. */
export function txt(strings: TemplateStringsArray, ...params: TextParam[]): string {
  return OPEN + [patternOf(strings), ...params.map(asText)].join(NEXT) + CLOSE;
}

/** Player input must not contain the packing marks */
export function stripTextMarks(input: string): string {
  return input.replace(/[\u0001-\u0003]/g, "");
}

/** Turns packed or plain text into a sentence. `lookup` returns the translation of a pattern, if any. */
export function renderText(text: string, lookup: (pattern: string) => string | undefined = () => undefined): string {
  let pos = 0;

  // Reads up to one of `stops`; packed sentences inside are rendered on the way
  function read(stops: string): string {
    let out = "";
    let plain = "";
    const flush = () => {
      out += plain && (lookup(plain) ?? plain);
      plain = "";
    };
    while (pos < text.length && !stops.includes(text[pos])) {
      if (text[pos] !== OPEN) {
        plain += text[pos++];
        continue;
      }
      flush();
      pos++;
      let pattern = "";
      while (pos < text.length && text[pos] !== NEXT && text[pos] !== CLOSE) pattern += text[pos++];
      const params: string[] = [];
      while (text[pos] === NEXT) {
        pos++;
        params.push(read(NEXT + CLOSE));
      }
      pos++; // CLOSE
      out += (lookup(pattern) ?? pattern).replace(PLACEHOLDER, (_, i, one, many) =>
        one === undefined ? params[Number(i)] ?? "" : params[Number(i)] === "1" ? one : many
      );
    }
    flush();
    return out;
  }

  return read("");
}
