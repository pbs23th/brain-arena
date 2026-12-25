// Records the CrazyGames preview videos from the real game, played by scripted players on the local server.
//   1. npm run dev                      (local server; pass its address in API if it is not :5173)
//   2. node art-source/video/record.mjs landscape    (or portrait)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build as bundle } from "esbuild";
import { build } from "vite";

const shape = process.argv[2] ?? "landscape";
const [w, h, dpr] = { landscape: [1280, 720, 1.5], portrait: [540, 810, 2] }[shape];
const [W, H] = [w * dpr, h * dpr];
const API = process.env.API ?? "http://localhost:5173";
const root = resolve(import.meta.dirname, "../..");
const tmp = mkdtempSync(join(tmpdir(), "video-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, ms = 15_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(60)) {
    const value = await fn();
    if (value) return value;
  }
  throw new Error("Timed out: " + what);
};

// ---------- The game (portal build on the local server) and its own AI for the scripted players ----------
process.env.VITE_API_ORIGIN = API;
await build({ root, mode: "portal", logLevel: "error", build: { outDir: join(tmp, "game"), emptyOutDir: true } });
await bundle({
  stdin: { contents: 'export * from "./shared/duel/ai";export * from "./shared/puzzles/lightsOut";', resolveDir: root },
  bundle: true, format: "esm", platform: "node", outfile: join(tmp, "logic.mjs"), logLevel: "error",
});
const { chooseDuelAiAction, applyLightsOutClick, findMinimalLightsOutSolution } = await import(pathToFileURL(join(tmp, "logic.mjs")));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" };
const web = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path === "/cover.png" ? cover : join(tmp, path.startsWith("/frames/") ? path : "/game" + (path === "/" ? "/index.html" : path));
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
const cover = join(root, "store/crazygames", shape === "landscape" ? "cover-landscape-1920x1080.png" : "cover-portrait-800x1200.png");
await new Promise((r) => web.listen(0, "127.0.0.1", r));
const site = `http://127.0.0.1:${web.address().port}/`;

// ---------- Chrome ----------
const chrome = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(tmp, "profile")}`, `--window-size=${W},${H}`,
  "--hide-scrollbars", "--mute-audio", "--no-first-run", "--lang=en-US", "--autoplay-policy=no-user-gesture-required", "about:blank",
], { stdio: "ignore" });
let recording = null;
try {
  const portFile = join(tmp, "profile/DevToolsActivePort");
  await until("Chrome", () => existsSync(portFile) && readFileSync(portFile, "utf8").includes("\n"));
  const port = readFileSync(portFile, "utf8").split("\n")[0];
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const cdp = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (cdp.onopen = r));
  let id = 0;
  const calls = new Map(), frames = [];
  mkdirSync(join(tmp, "frames"));
  cdp.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) return m.error ? calls.get(m.id).no(new Error(m.error.message)) : calls.get(m.id).ok(m.result);
    if (m.method !== "Page.screencastFrame") return;
    void send("Page.screencastFrameAck", { sessionId: m.params.sessionId });
    last = Buffer.from(m.params.data, "base64");
    if (recording) keep(recording.offset + Math.max(0, m.params.metadata.timestamp * 1000 - recording.start));
  };
  let last = null, saved = 0;
  const keep = (t) => {
    const name = `${saved++}.jpg`;
    writeFileSync(join(tmp, "frames", name), last);
    frames.push({ name, t });
  };
  const send = (method, params = {}) => new Promise((ok, no) => {
    calls.set(++id, { ok, no });
    cdp.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "page error");
    return r.result.value;
  };
  const press = (text) => until(`button "${text}"`, () => run(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>!b.disabled&&(b.textContent.trim().includes(${JSON.stringify(text)})||b.getAttribute("aria-label")===${JSON.stringify(text)}));b?.click();return !!b})()`));

  let length = 0;
  const record = () => {
    recording = { start: Date.now(), offset: length };
    if (last) keep(length); // Chrome sends a frame only when the page changes: open with what is on screen now
  };
  const cut = () => {
    length += Date.now() - recording.start;
    recording = null;
    console.log("scene ends at", (length / 1000).toFixed(1) + "s,", frames.length, "frames");
  };

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    const Socket=WebSocket;window.WebSocket=class extends Socket{constructor(...a){super(...a);window.__ws=this}};
    localStorage.setItem("brain_arena_name","Alex");localStorage.setItem("brain_arena_played","1");` });
  await send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

  // ---------- Scripted players ----------
  const NAMES = ["Mia", "Leo", "Zoe", "Max", "Ruby", "Finn", "Ivy"];
  let bots = [];
  const join_ = async (room, i) => {
    const ws = new WebSocket(`${API.replace("http", "ws")}/api/rooms/${room}/ws`);
    const bot = { id: "p_video" + i, state: null, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close() };
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === "state") bot.state = m.state; };
    await new Promise((r) => (ws.onopen = r));
    bot.send({ type: "join", playerId: bot.id, name: NAMES[i], portrait: (i + 1) % 4 });
    bots.push(bot);
    return bot;
  };
  const openRoom = async (format) => {
    bots.forEach((b) => b.close());
    bots = [];
    await send("Page.navigate", { url: site });
    await press("Multiplayer");
    await press(format);
    await press("Create");
    await until("lobby", () => run(`!!document.querySelector(".ink-start")`));
    const room = await until("room code", () => run(`document.body.innerText.match(/ROOM: ([A-Z0-9]{6})/)?.[1]`));
    await run(`document.fonts.ready.then(()=>1)`);
    return room;
  };
  const say = (message) => run(`window.__ws.send(${JSON.stringify(JSON.stringify(message))})`);

  // Scenes 1 and 2: a lobby fills up, then everyone races to light the grid
  for (let tries = 0; ; tries++) {
    const room = await openRoom("Free-for-All");
    await say({ type: "update_settings", settings: { totalRounds: 3, difficulty: "easy", enabledCategories: ["grid"] } });
    await wait(700);
    const mark = { frames: frames.length, length };
    record();
    await wait(350);
    for (let i = 0; i < NAMES.length; i++) { await join_(room, i); await wait(230); }
    await wait(500);
    cut();
    await say({ type: "start_game" });
    await until("round", () => bots[0].state?.puzzle);
    if (bots[0].state.puzzle.type === "lights_out") break;
    frames.length = mark.frames;
    length = mark.length;
    if (tries > 25) throw new Error("No lights puzzle");
  }
  await until("start of play", () => bots[0].state.serverTime && Date.now() >= (bots[0].state.briefingEndsAt ?? 0) + 150, 9000);
  const { size, initial } = bots[0].state.puzzle.payload;
  let answer = null;
  for (let mask = 0; mask < 1 << (size * size) && !answer; mask++) {
    let bits = 0; for (let m = mask; m; m &= m - 1) bits++;
    if (bits > 6) continue;
    const clicks = [...Array(size * size).keys()].filter((i) => mask & (1 << i));
    if (clicks.reduce((b, i) => applyLightsOutClick(b, size, i), initial).every(Boolean)) answer = findMinimalLightsOutSolution(size, clicks);
  }
  record();
  await wait(450);
  for (const [n, cell] of answer.entries()) {
    await run(`document.querySelectorAll(".lights-grid button")[${cell}].click()`);
    if (n === 1) bots[1].send({ type: "submit_answer", submission: { lightsClicks: answer } });
    await wait(620);
  }
  await wait(350);
  bots[3].send({ type: "submit_answer", submission: { lightsClicks: answer } });
  await wait(900);
  cut();

  // Scene 3: a 1v1 duel
  const room = await openRoom("1v1");
  const rival = await join_(room, 0);
  await wait(400);
  await say({ type: "update_settings", settings: { duelGame: "wall_go" } });
  await wait(300);
  await say({ type: "start_game" });
  await until("duel", () => rival.state?.duel?.gameType === "wall_go");
  const act = async () => {
    const d = rival.state.duel, me = d.players[d.turnIndex].id !== rival.id;
    const action = d.winnerIndex === null && chooseDuelAiAction(structuredClone(d), d.turnIndex);
    if (!action) return false;
    const message = { type: "duel_action", action }, before = JSON.stringify(d);
    if (me) await say(message); else rival.send(message);
    await until("move", () => JSON.stringify(rival.state.duel) !== before, 5000);
    return true;
  };
  for (let i = 0; i < 14; i++) if (!(await act())) break;
  await wait(500);
  record();
  for (const end = Date.now() + 5600; Date.now() < end; await wait(500)) if (!(await act())) break;
  cut();
  for (let i = 0; i < 200 && rival.state.duel.winnerIndex === null; i++) if (!(await act())) break;
  if (rival.state.duel.winnerIndex === null) rival.send({ type: "duel_action", action: { kind: "resign" } });
  await wait(250);
  record();
  await wait(1700);
  cut();
  await send("Page.stopScreencast");

  // ---------- Cover, then the scenes, into one silent MP4 ----------
  const OPENING = 900;
  frames.sort((a, b) => a.t - b.t);
  await send("Page.navigate", { url: site + "cover.png" });
  await wait(400);
  const video = await run(`(async()=>{
    const frames=${JSON.stringify(frames)},OPENING=${OPENING},total=OPENING+${length};
    const load=(src)=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src});
    const c=document.createElement("canvas");c.width=${W};c.height=${H};const g=c.getContext("2d");
    const cover=await load("/cover.png");const paint=(i)=>g.drawImage(i,0,0,${W},${H});paint(cover);
    const bitmaps=new Map();let loaded=0;
    const fill=async(to)=>{while(loaded<Math.min(to,frames.length)){const f=frames[loaded++];bitmaps.set(f.name,load("/frames/"+f.name))}};
    await fill(60);await Promise.all(bitmaps.values());
    const rec=new MediaRecorder(c.captureStream(30),{mimeType:"video/mp4;codecs=avc1.640028",videoBitsPerSecond:12e6});
    const parts=[];rec.ondataavailable=e=>parts.push(e.data);const done=new Promise(r=>rec.onstop=r);
    rec.start();const start=performance.now();let shown=-1;
    await new Promise(end=>{const tick=async()=>{const t=performance.now()-start;if(t>=total)return end();
      let n=shown;while(n+1<frames.length&&frames[n+1].t+OPENING<=t)n++;
      if(t<OPENING)paint(cover);else if(n>=0){paint(await bitmaps.get(frames[n].name));for(;shown<n;)if(shown>=0)bitmaps.delete(frames[shown++].name);else shown++;}
      void fill(n+60);setTimeout(tick,1000/60)};tick()});
    rec.stop();await done;const blob=new Blob(parts);
    const v=document.createElement("video");v.src=URL.createObjectURL(new Blob(parts,{type:"video/mp4"}));await new Promise((ok,no)=>{v.onloadedmetadata=ok;v.onerror=()=>no(new Error("unplayable"))});
    window.__size=[v.videoWidth,v.videoHeight,v.duration,blob.size];
    return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(",")[1]);f.readAsDataURL(blob)});
  })()`);
  const out = join(root, "store/crazygames", `preview-${shape}-${W}x${H}.mp4`);
  writeFileSync(out, Buffer.from(video, "base64"));
  console.log(out, "width, height, seconds, bytes:", await run("window.__size"));
  bots.forEach((b) => b.close());
} finally {
  chrome.kill();
  web.close();
  await wait(800);
  rmSync(tmp, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 });
}
process.exit();
