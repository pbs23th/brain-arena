// Draws the store covers with an installed Chrome: node art-source/covers/render.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const chrome = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const page = pathToFileURL(resolve(import.meta.dirname, "cover.html"));
const out = resolve(import.meta.dirname, "../../store/crazygames");
const profile = mkdtempSync(join(tmpdir(), "covers-"));
for (const [shape, w, h] of [["landscape", 1920, 1080], ["portrait", 800, 1200], ["square", 800, 800]]) {
  execFileSync(chrome, [
    "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1", "--virtual-time-budget=3000",
    `--user-data-dir=${profile}`, `--window-size=${w},${h}`, `--screenshot=${join(out, `cover-${shape}-${w}x${h}.png`)}`, `${page}?shape=${shape}`,
  ], { stdio: "ignore", timeout: 40_000 });
}
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
