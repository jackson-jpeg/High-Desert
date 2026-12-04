// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.highdesert.space/library?view=dial"}
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  HANDOFF_AT,
  HANDOFF_PARAM,
  HANDOFF_PENDING,
  MAX_FRAGMENT,
  decodePayload,
  encodePayload,
  fragmentParam,
  handoffBreak,
  handoffDue,
  leaveForBare,
  receiveHandoff,
  safeReturnPath,
  takeReturn,
  type Payload,
} from "../handoff";
import type { ToReceiver } from "../protocol";

/**
 * WebKit's top-level hand-off (handoff.ts): the payload survives the trip,
 * bare takes it only from www, www is marked only on its own nonce, and a
 * page is never swapped out with sound on.
 */
const WWW = "https://www.highdesert.space";
const BARE = "https://highdesert.space";
const MOVE: ToReceiver = {
  type: "hd-move",
  data: {
    format: "high-desert-user-data",
    version: 1,
    exportedAt: "2026-12-04T00:00:00.000Z",
    episodes: [],
    history: [{ fileHash: "archive:x:y.mp3", timestamp: 1_000, duration: 3600 }],
    bookmarks: [],
    playlists: [],
    prefs: {},
  },
  local: { "hd-visitor": "v1" },
};

const fakeHistory = () => ({ state: { k: 1 }, replaceState: vi.fn() });

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe("the payload", () => {
  it("round-trips, compressed", async () => {
    const p: Payload = { ...MOVE, nonce: "n1", ret: "/library" };
    const s = await encodePayload(p);
    expect(s.startsWith("z.")).toBe(true);
    expect(s).toMatch(/^[zj]\.[A-Za-z0-9_-]+$/); // safe in a fragment as is
    expect(await decodePayload(s)).toEqual(p);
  });
  it("anything else decodes to null", async () => {
    expect(await decodePayload("z.!!!")).toBeNull();
    expect(await decodePayload("x.abc")).toBeNull();
    expect(await decodePayload("j." + btoa(JSON.stringify({ type: "other" })))).toBeNull();
  });
});

describe("guards", () => {
  it("comes back only to a path on www", () => {
    expect(safeReturnPath("/library?view=dial")).toBe("/library?view=dial");
    for (const bad of ["//evil.example/x", "/\\evil.example", "https://evil.example", "library"]) {
      expect(safeReturnPath(bad)).toBe("/");
    }
  });
  it("never swaps a page with sound, the station or typing; hidden or 2 min idle otherwise", () => {
    const quiet = { playing: false, liveTuned: false, hidden: false, idleMs: 0, typing: false };
    expect(handoffBreak(quiet)).toBe(false);
    expect(handoffBreak({ ...quiet, idleMs: 120_000 })).toBe(true);
    expect(handoffBreak({ ...quiet, hidden: true })).toBe(true);
    expect(handoffBreak({ ...quiet, hidden: true, playing: true })).toBe(false);
    expect(handoffBreak({ ...quiet, hidden: true, liveTuned: true })).toBe(false);
    expect(handoffBreak({ ...quiet, idleMs: 120_000, typing: true })).toBe(false);
  });
  it("one hand-off a day at most", () => {
    expect(handoffDue(null, 1e12)).toBe(true);
    expect(handoffDue(String(1e12 - 3600_000), 1e12)).toBe(false);
    expect(handoffDue(String(1e12 - 25 * 3600_000), 1e12)).toBe(true);
  });
});

/** The whole trip: www leaves, bare receives, www comes back. */
async function trip(opts: { referrer?: string; receiveOk?: boolean; tamper?: (url: string) => string } = {}) {
  const leaveTo = vi.fn<(url: string) => void>();
  expect(await leaveForBare(BARE, MOVE, 4_242, { pathname: "/library", search: "?view=dial", replace: leaveTo }, 7)).toBe(true);
  const out = leaveTo.mock.calls[0][0];
  expect(out.startsWith(`${BARE}/move-receiver#${HANDOFF_PARAM}=`)).toBe(true);
  expect(localStorage.getItem(HANDOFF_AT)).toBe("7");

  const receive = vi.fn(async () => (opts.receiveOk === false ? { ok: false, reason: "not-verified" } : { ok: true }));
  const backTo = vi.fn<(url: string) => void>();
  const verdict = await receiveHandoff(
    { location: { hash: new URL(out).hash, replace: backTo }, document: { referrer: opts.referrer ?? `${WWW}/` } },
    WWW,
    receive,
  );
  const back = new URL((opts.tamper ?? ((u) => u))(backTo.mock.calls[0][0]));
  const h = fakeHistory();
  const returned = takeReturn({ hash: back.hash, pathname: back.pathname, search: back.search }, h);
  return { verdict, receive, back, returned, history: h };
}

describe("the trip", () => {
  it("bare gets www's data and sends the page back to where it was; www is marked on its own nonce", async () => {
    const { verdict, receive, back, returned, history } = await trip();
    expect(verdict).toBe("ok");
    expect(receive).toHaveBeenCalledWith(MOVE);
    expect(back.origin + back.pathname + back.search).toBe(`${WWW}/library?view=dial`);
    expect(returned).toEqual({ ok: true, at: 4_242 });
    expect(history.replaceState).toHaveBeenCalledWith({ k: 1 }, "", "/library?view=dial"); // the fragment goes
    expect(sessionStorage.getItem(HANDOFF_PENDING)).toBeNull();
  });

  it("control: a forged return (a nonce this tab never sent) is not a move", async () => {
    const { returned } = await trip({ tamper: (u) => u.replace(/#hd-moved=.*/, "#hd-moved=forged") });
    expect(returned).toEqual({ ok: false, reason: "nonce" });
  });

  it("a return with no pending hand-off in this tab is not a move", () => {
    expect(takeReturn({ hash: "#hd-moved=abc", pathname: "/", search: "" }, fakeHistory())).toEqual({ ok: false, reason: "nonce" });
  });

  it("a merge bare could not verify comes back as a failure", async () => {
    const { verdict, returned } = await trip({ receiveOk: false });
    expect(verdict).toBe("refused");
    expect(returned).toEqual({ ok: false, reason: "not-verified" });
  });

  it("bare refuses a hand-off that did not come from www, writing nothing", async () => {
    const leaveTo = vi.fn<(url: string) => void>();
    await leaveForBare(BARE, MOVE, 1, { pathname: "/", search: "", replace: leaveTo });
    const receive = vi.fn(async () => ({ ok: true }));
    const backTo = vi.fn<(url: string) => void>();
    for (const referrer of ["https://evil.example/", ""]) {
      const v = await receiveHandoff(
        { location: { hash: new URL(leaveTo.mock.calls[0][0]).hash, replace: backTo }, document: { referrer } },
        WWW,
        receive,
      );
      expect(v).toBe("refused");
    }
    expect(receive).not.toHaveBeenCalled();
    expect(backTo).toHaveBeenLastCalledWith(`${WWW}/`);
  });

  it("no hand-off in the fragment: nothing happens", async () => {
    const replace = vi.fn();
    expect(await receiveHandoff({ location: { hash: "", replace }, document: { referrer: WWW } }, WWW, vi.fn())).toBe("none");
    expect(replace).not.toHaveBeenCalled();
    expect(fragmentParam("#hd-move=x", "hd-moved")).toBeNull();
  });

  it("a payload over the limit does not leave", async () => {
    const big: ToReceiver = { ...MOVE, local: { "hd-big": Array.from({ length: 300_000 }, () => Math.random().toString(36).slice(2, 12)).join("") } };
    const replace = vi.fn();
    expect(await leaveForBare(BARE, big, 1, { pathname: "/", search: "", replace })).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(HANDOFF_PENDING)).toBeNull();
    expect(MAX_FRAGMENT).toBeLessThan(2_000_000);
  });
});
