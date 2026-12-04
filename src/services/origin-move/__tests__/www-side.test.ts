// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.highdesert.space/library"}
import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * The www half of the move: the handshake, the marker, and every way it must
 * NOT mark itself moved. The frame is real (jsdom's iframe); its replies are
 * MessageEvents with the origin and source a real bare frame would carry.
 */
const EXPORT = {
  format: "high-desert-user-data",
  version: 1,
  exportedAt: "2026-12-04T00:00:00.000Z",
  episodes: [],
  history: [{ fileHash: "archive:x:y.mp3", timestamp: 1_000, duration: 3600 }],
  bookmarks: [],
  playlists: [],
  prefs: {},
};
vi.mock("@/services/user-data/portable", () => ({ buildUserDataExport: vi.fn(async () => structuredClone(EXPORT)) }));

const { moveToBare } = await import("../www-side");
const { MOVE_DONE_KEY, MOVE_RECORD_VERSION } = await import("../protocol");
const BARE = "https://highdesert.space";

/** Run the move, answering from the frame with `respond` once it is in the page. */
async function run(respond: (frame: HTMLIFrameElement, posted: unknown[]) => void, timeoutMs = 500) {
  const posted: unknown[] = [];
  const obs = new MutationObserver(() => {
    const frame = document.querySelector("iframe");
    if (!frame) return;
    obs.disconnect();
    vi.spyOn(frame.contentWindow!, "postMessage").mockImplementation((msg: unknown) => void posted.push(msg));
    respond(frame, posted);
  });
  obs.observe(document.body, { childList: true });
  const outcome = await moveToBare(timeoutMs);
  return { outcome, posted };
}

function reply(frame: HTMLIFrameElement, data: unknown, origin = BARE) {
  window.dispatchEvent(new MessageEvent("message", { data, origin, source: frame.contentWindow }));
}

const OK = { type: "hd-move-result", ok: true, localCopied: 2, summary: { history: 1, favourites: 0 } };

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("hd-visitor", "v1");
});

describe("moveToBare (on www)", () => {
  it("hands the export and hd-* keys to the bare frame on ready, and marks moved on a verified reply", async () => {
    const { outcome, posted } = await run((frame, sent) => {
      expect(frame.src).toBe(`${BARE}/move-receiver`);
      reply(frame, { type: "hd-move-ready" });
      expect(sent[0]).toMatchObject({ type: "hd-move", data: { history: EXPORT.history }, local: { "hd-visitor": "v1" } });
      reply(frame, OK);
    });
    expect(posted).toHaveLength(1);
    expect(outcome).toEqual({ moved: true, history: 1, favourites: 0, localCopied: 2 });
    expect(JSON.parse(localStorage.getItem(MOVE_DONE_KEY)!)).toMatchObject({ v: MOVE_RECORD_VERSION, at: expect.any(Number) });
    expect(document.querySelector("iframe")).toBeNull(); // the frame is removed
    expect(localStorage.getItem("hd-visitor")).toBe("v1"); // www's own data untouched
  });

  it("ignores a message from any other origin", async () => {
    const { outcome, posted } = await run((frame) => {
      reply(frame, { type: "hd-move-ready" }, "https://evil.example");
      reply(frame, OK, "https://evil.example");
    });
    expect(posted).toHaveLength(0);
    expect(outcome).toEqual({ moved: false, reason: "timeout" });
    expect(localStorage.getItem(MOVE_DONE_KEY)).toBeNull();
  });

  it("a refusal from bare leaves www unmarked, to try again next visit", async () => {
    const { outcome } = await run((frame) => {
      reply(frame, { type: "hd-move-ready" });
      reply(frame, { type: "hd-move-result", ok: false, reason: "not-verified" });
    });
    expect(outcome).toEqual({ moved: false, reason: "not-verified" });
    expect(localStorage.getItem(MOVE_DONE_KEY)).toBeNull();
  });

  it("does not move again while nothing on www is newer than the last move", async () => {
    localStorage.setItem(MOVE_DONE_KEY, JSON.stringify({ v: MOVE_RECORD_VERSION, at: 1_000 + 3600 * 1000 + 1 }));
    expect(await moveToBare(50)).toEqual({ moved: false, reason: "already-moved" });
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("control: moves again once www holds something newer than the last move", async () => {
    localStorage.setItem(MOVE_DONE_KEY, JSON.stringify({ v: MOVE_RECORD_VERSION, at: 500 }));
    const { outcome } = await run((frame) => {
      reply(frame, { type: "hd-move-ready" });
      reply(frame, OK);
    });
    expect(outcome).toMatchObject({ moved: true });
  });
});
