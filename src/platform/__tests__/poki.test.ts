import { afterEach, describe, expect, it, vi } from "vitest";

async function load(sdk?: unknown) {
  vi.resetModules();
  vi.stubGlobal("window", Object.assign(Object.create(globalThis), { PokiSDK: sdk, addEventListener() {} }));
  const portal = await import("../portal");
  await (await import("../poki")).startPoki();
  return portal;
}

const fakeSdk = (over = {}) => ({
  init: async () => {},
  commercialBreak: vi.fn(async (_onStart?: () => void) => {}),
  shareableURL: async (p: { room: string }) => `https://poki.com/game?gdroom=${p.room}`,
  getURLParam: () => "ab12cd",
  ...over,
});

afterEach(() => void vi.unstubAllGlobals());

describe("Poki", () => {
  it("offers an ad before play goes on, but not before the results of a match", async () => {
    const sdk = fakeSdk();
    const portal = await load(sdk);
    await portal.playAdBreak("results");
    expect(sdk.commercialBreak).not.toHaveBeenCalled();
    await portal.playAdBreak("play");
    await portal.playAdBreak("play");
    expect(sdk.commercialBreak).toHaveBeenCalledTimes(2);
  });

  it("goes on when an ad blocker stops the SDK", async () => {
    await (await load()).playAdBreak("play");
    const blocked = fakeSdk({
      init: async () => { throw new Error("blocked"); },
      commercialBreak: async () => { throw new Error("blocked"); },
    });
    await (await load(blocked)).playAdBreak("play");
  });

  it("makes and reads invitations", async () => {
    const portal = await load(fakeSdk());
    expect(await portal.inviteLinkFor("AB12CD")).toBe("https://poki.com/game?gdroom=AB12CD");
    expect(portal.invitedRoom()).toBe("AB12CD");
    expect(await (await load()).inviteLinkFor("AB12CD")).toBeNull();
  });
});
