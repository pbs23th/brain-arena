import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

/** English page title, and no third-party fonts: portals block those requests, so system fonts are used */
function portalPage(): Plugin {
  return {
    name: "portal-page",
    enforce: "pre",
    transformIndexHtml(html) {
      return html
        .replace(`<html lang="ko">`, `<html lang="en">`)
        .replace(/<title>.*<\/title>/, "<title>Brain Arena</title>");
    },
    transform(code, id) {
      if (!id.endsWith("/src/index.css")) return;
      return code.replace(/@import url\("https:\/\/fonts\.googleapis\.com[^"]*"\);/, "");
    },
  };
}

export default defineConfig(({ mode }) => {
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
