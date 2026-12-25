import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

/** A long press on a phone must not select the puzzle */
const NO_SELECT =
  "<style>body{-webkit-user-select:none;user-select:none}input,textarea{-webkit-user-select:text;user-select:text}</style>";

/** English page title, and no third-party fonts: portals block those requests, so system fonts are used */
function portalPage(): Plugin {
  return {
    name: "portal-page",
    enforce: "pre",
    transformIndexHtml(html) {
      return html
        .replace(`<html lang="ko">`, `<html lang="en">`)
        .replace(/<title>.*<\/title>/, `<title>Brain Arena</title>\n    ${NO_SELECT}`);
    },
    transform(code, id) {
      if (!id.endsWith("/src/index.css")) return;
      return code.replace(/@import url\("https:\/\/fonts\.googleapis\.com[^"]*"\);/, "");
    },
  };
}

/** The SDK script has to come before the game, and the game starts once the SDK is ready */
function sdkPage(portal: "crazygames" | "poki", script: string): Plugin {
  return {
    name: "portal-sdk-page",
    transformIndexHtml: {
      order: "pre",
      handler: (html) =>
        html
          .replace("</title>", `</title>\n    <script src="${script}"></script>`)
          .replace("/src/main.tsx", `/src/main.${portal}.tsx`),
    },
  };
}

export default defineConfig(({ mode }) => {
  if (mode === "crazygames") {
    return {
      base: "./",
      plugins: [react(), portalPage(), sdkPage("crazygames", "https://sdk.crazygames.com/crazygames-sdk-v3.js")],
      build: { outDir: "dist-crazygames" },
      server: { port: 5174 },
    };
  }
  if (mode === "poki") {
    return {
      base: "./",
      plugins: [react(), portalPage(), sdkPage("poki", "https://game-cdn.poki.com/scripts/v2/poki-sdk.js")],
      build: { outDir: "dist-poki" },
      server: { port: 5175 },
    };
  }
  if (mode === "portal") {
    return {
      base: "./",
      plugins: [react(), portalPage()],
      build: { outDir: "dist-portal" },
    };
  }
  return {
    plugins: [react(), cloudflare()],
    server: {
      port: 5173,
    },
  };
});
