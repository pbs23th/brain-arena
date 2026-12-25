import type { MatchFormat } from "../shared/protocol";
import { corsPreflight, isPublicApi, withCors } from "./cors";
import { BrainRoom, type Env } from "./room";

export { BrainRoom };
export { RoomDirectory } from "./directory";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

function maskIp(ip: string): string {
  const clean = ip.trim();
  if (!clean) return "unknown";
  if (clean.includes(".")) {
    const parts = clean.split(".");
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.x.x`;
  }
  if (clean.includes(":")) {
    const parts = clean.split(":");
    return `${parts.slice(0, 3).join(":")}:*`;
  }
  return clean.slice(0, 16);
}

function summarizeDevice(ua: string): string {
  const os = /Windows/i.test(ua)
    ? "Windows"
    : /Macintosh|Mac OS/i.test(ua)
      ? "macOS"
      : /Android/i.test(ua)
        ? "Android"
        : /iPhone|iPad|iOS/i.test(ua)
          ? "iOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Other";

  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
      ? "Chrome"
      : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
        ? "Safari"
        : /Firefox\//i.test(ua)
          ? "Firefox"
          : "Web";

  return `${os} · ${browser}`;
}

function getAdminAuthStatus(request: Request, env: Env): "ok" | "unconfigured" | "unauthorized" {
  const expected = (env.ADMIN_PASSWORD ?? "").trim();
  if (!expected) return "unconfigured";
  const auth = request.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ")
    ? auth.slice(7).trim()
    : (request.headers.get("x-admin-key") ?? "").trim();

  if (!token || token.length !== expected.length) return "unauthorized";
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0 ? "ok" : "unauthorized";
}

async function handleRequest(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // ---------- Presence Heartbeat (for Admin live connection monitor) ----------
    if (pathname === "/api/presence" && request.method === "POST") {
      try {
        const body = (await request.json()) as {
          sessionId?: string;
          name?: string;
          screen?: string;
          roomCode?: string | null;
          soloMode?: string | null;
        };
        if (body.sessionId) {
          const cf = (request as Request & { cf?: { country?: string; city?: string } }).cf;
          const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "";
          const ua = request.headers.get("User-Agent") || "";
          await env.DIRECTORY.getByName("lobbies").heartbeat({
            sessionId: body.sessionId,
            name: body.name || "방문자",
            screen: body.screen || "home",
            roomCode: body.roomCode ?? null,
            soloMode: body.soloMode ?? null,
            country: cf?.country || "LOCAL",
            city: "",
            device: summarizeDevice(ua),
            ipMasked: maskIp(ip),
          });
        }
      } catch {
        // ignore malformed telemetry
      }
      return new Response(null, { status: 204 });
    }

    if (pathname === "/api/presence/leave" && request.method === "POST") {
      try {
        const raw = await request.text();
        const body = JSON.parse(raw) as { sessionId?: string };
        if (body.sessionId) {
          await env.DIRECTORY.getByName("lobbies").leavePresence(body.sessionId);
        }
      } catch {
        // ignore
      }
      return new Response(null, { status: 204 });
    }

    // ---------- Protected Admin Endpoints ----------
    if (pathname.startsWith("/api/admin/")) {
      const authStatus = getAdminAuthStatus(request, env);
      if (authStatus === "unconfigured") {
        return Response.json(
          { error: "관리자 비밀번호(ADMIN_PASSWORD 시크릿)가 설정되지 않았습니다. wrangler secret put ADMIN_PASSWORD로 먼저 설정해 주세요." },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (authStatus !== "ok") {
        return Response.json(
          { error: "관리자 비밀번호가 올바르지 않습니다." },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        );
      }

      const directory = env.DIRECTORY.getByName("lobbies");

      if (pathname === "/api/admin/overview" && request.method === "GET") {
        const data = await directory.getAdminOverview();
        return Response.json(data, { headers: { "Cache-Control": "no-store" } });
      }

      if (pathname === "/api/admin/rooms/prune" && request.method === "POST") {
        const removed = await directory.pruneEmptyRooms();
        return Response.json({ removed }, { headers: { "Cache-Control": "no-store" } });
      }

      const delRoomMatch = pathname.match(/^\/api\/admin\/rooms\/([A-Za-z0-9]{4,10})$/);
      if (delRoomMatch && request.method === "DELETE") {
        const code = delRoomMatch[1].toUpperCase();
        await directory.removeAdminRoom(code);
        return Response.json({ ok: true, code }, { headers: { "Cache-Control": "no-store" } });
      }

      return Response.json({ error: "Not Found" }, { status: 404 });
    }

    // ---------- Public Room APIs ----------
    if (pathname === "/api/rooms" && request.method === "GET") {
      const rooms = await env.DIRECTORY.getByName("lobbies").list(url.searchParams.get("safe") === "1");
      return Response.json({ rooms }, { headers: { "Cache-Control": "no-store" } });
    }

    // POST /api/rooms -> create a new room (optionally with initial matchFormat & visibility)
    if (pathname === "/api/rooms" && request.method === "POST") {
      let matchFormat: MatchFormat = "ffa";
      let visibility: "private" | "public" = "private";
      let safe = false;
      try {
        const text = await request.text();
        if (text) {
          const body = JSON.parse(text) as { matchFormat?: string; visibility?: string; safe?: boolean };
          safe = body.safe === true;
          if (body.matchFormat === "team" || body.matchFormat === "duel" || body.matchFormat === "ffa") {
            matchFormat = body.matchFormat;
          }
          if (body.visibility === "public" || body.visibility === "private") {
            visibility = body.visibility;
          }
        }
      } catch {
        // default to "ffa" / "private"
      }
      const code = generateRoomCode();
      const stub = env.ROOMS.getByName(code);
      await stub.initRoom(code, matchFormat, visibility, safe);
      return Response.json({ roomCode: code, matchFormat, visibility });
    }

    // GET /api/rooms/:code -> check room info
    const infoMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{4,10})$/);
    if (infoMatch && request.method === "GET") {
      const code = infoMatch[1].toUpperCase();
      const stub = env.ROOMS.getByName(code);
      const info = await stub.getInfo();
      return Response.json(info);
    }

    // GET /api/rooms/:code/ws -> upgrade WebSocket to Durable Object
    const wsMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{4,10})\/ws$/);
    if (wsMatch) {
      const code = wsMatch[1].toUpperCase();
      const stub = env.ROOMS.getByName(code);
      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set("code", code);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    return new Response("Not Found", { status: 404 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!isPublicApi(new URL(request.url).pathname)) return handleRequest(request, env);
    if (request.method === "OPTIONS") return corsPreflight();
    return withCors(await handleRequest(request, env));
  },
};
