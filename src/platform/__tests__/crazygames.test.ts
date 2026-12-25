import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AdCallbacks = { adStarted: () => void; adFinished: () => void; adError: (e: unknown) => void };

function fakeSdk(requestAd: (type: string, callbacks: AdCallbacks) => void, environment = "crazygames") {
  const saved = new Map<string, string>();
  return {
    environment,
    init: async () => {},
    ad: { requestAd },
    game: { settings: { muteAudio: false }, inviteParams: { room: "ab-12cd" }, addSettingsChangeListener() {}, loadingStart() {} },
    user: { isUserAccountAvailable: true, addAuthListener() {}, getUser: async () => null },
    data: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) },
  };
}

/** A fresh copy of the module, as after a page load */
async function load(sdk?: unknown) {
  vi.resetModules();
  vi.stubGlobal("window", Object.assign(Object.create(globalThis), { CrazyGames: sdk && { SDK: sdk } }));
  const portal = await import("../portal");
  await (await import("../crazygames")).startCrazyGames();
  return portal;
}

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ad break", () => {
  it("does not hold up the game without the SDK, or on a site CrazyGames does not serve", async () => {
    await (await load()).playAdBreak("results");
    const requestAd = vi.fn();
    await (await load(fakeSdk(requestAd, "disabled"))).playAdBreak("results");
    expect(requestAd).not.toHaveBeenCalled();
  });

  it("goes on when ads are switched off (Basic Launch), and can ask again later", async () => {
    const requestAd = vi.fn((_type: string, cb: AdCallbacks) => cb.adError({ code: "adsDisabled" }));
    const portal = await load(fakeSdk(requestAd));
    await portal.playAdBreak("results");
    await portal.playAdBreak("results");
    expect(requestAd).toHaveBeenCalledTimes(2);
  });

  it("goes on when the SDK throws or never answers", async () => {
    await (await load(fakeSdk(() => { throw new Error("off"); }))).playAdBreak("results");
    const portal = await load(fakeSdk(() => {}));
    vi.useFakeTimers();
    const pause = portal.playAdBreak("results");
    await vi.advanceTimersByTimeAsync(10_000);
    await pause;
  });

  it("mutes only while the ad plays, and waits for its end", async () => {
    let ad!: AdCallbacks;
    const portal = await load(fakeSdk((_type, cb) => void (ad = cb)));
    const muted = vi.fn();
    portal.followMute(muted);
    let over = false;
    const pause = portal.playAdBreak("results").then(() => (over = true));
    ad.adStarted();
    expect(muted).toHaveBeenLastCalledWith(true);
    await Promise.resolve();
    expect(over).toBe(false);
    ad.adFinished();
    await pause;
    expect(muted).toHaveBeenLastCalledWith(false);
  });
});

describe("invitations and saved data", () => {
  it("reads the room code from the invitation", async () => {
    expect((await load(fakeSdk(() => {}))).invitedRoom()).toBe("AB12CD");
    expect((await load()).invitedRoom()).toBe("");
  });

  it("uses the browser when the account storage is switched off", async () => {
    const browser = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => browser.get(k) ?? null,
      setItem: (k: string, v: string) => void browser.set(k, v),
    });
    const sdk = fakeSdk(() => {});
    sdk.data.setItem = sdk.data.getItem = () => { throw { code: "dataModuleDisabled" }; };
    await load(sdk);
    const { storage } = await import("../storage");
    storage.setItem("name", "Ann");
    expect(storage.getItem("name")).toBe("Ann");
    expect(browser.get("name")).toBe("Ann");
  });
});
