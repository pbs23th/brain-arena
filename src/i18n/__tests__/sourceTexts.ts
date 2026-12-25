import fs from "node:fs";
import ts from "typescript";
import { patternOf } from "../../../shared/text";

/** Korean, or the Korean way to write 1v1 */
const KOREAN = /[가-힣]|1:1/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Every Korean text a player can see, as dictionary keys, plus Korean that bypasses the dictionary */
export function collectSourceTexts() {
  // The admin page and the event log it shows stay in Korean
  const files = [...sourceFiles("shared"), "worker/room.ts", ...sourceFiles("src")].filter(
    (f) => !/AdminPage|src\/i18n/.test(f)
  );
  const keys = new Map<string, string>();
  const untranslated: string[] = [];

  for (const file of files) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const where = (n: ts.Node) => `${file}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const add = (text: string, n: ts.Node) => KOREAN.test(text) && keys.set(text.trim(), where(n));

    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && /recordEvent$/.test(n.expression.getText())) return;
      if (ts.isTaggedTemplateExpression(n) && /^(tr|txt)$/.test(n.tag.getText())) {
        const t = n.template;
        if (ts.isNoSubstitutionTemplateLiteral(t)) return void add(t.text, n);
        add(patternOf([t.head.text, ...t.templateSpans.map((s) => s.literal.text)]), n);
        return t.templateSpans.forEach((s) => visit(s.expression));
      }
      if (ts.isStringLiteralLike(n)) return void add(n.text, n);
      const bypasses =
        (ts.isTemplateExpression(n) &&
          [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].some((s) => KOREAN.test(s))) ||
        (ts.isJsxText(n) && KOREAN.test(n.text));
      if (bypasses) untranslated.push(`${where(n)} ${n.getText().trim()}`);
      ts.forEachChild(n, visit);
    };
    visit(source);
  }
  return { keys, untranslated };
}
