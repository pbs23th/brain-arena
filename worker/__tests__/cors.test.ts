import { describe, expect, it } from "vitest";
import { corsPreflight, isPublicApi, withCors } from "../cors";

describe("cross-origin access for portal builds", () => {
  it("opens room endpoints only, never admin", () => {
    expect(isPublicApi("/api/rooms")).toBe(true);
    expect(isPublicApi("/api/rooms/ABC234")).toBe(true);
    expect(isPublicApi("/api/admin/overview")).toBe(false);
    expect(isPublicApi("/api/admin/rooms/ABC234")).toBe(false);
    expect(isPublicApi("/api/presence")).toBe(false);
  });

  it("allows the JSON POST that creates a room", () => {
    const res = corsPreflight();
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type");
  });

  it("keeps the original status and headers", () => {
    const res = withCors(new Response("x", { status: 404, headers: { "Cache-Control": "no-store" } }));
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });
});
