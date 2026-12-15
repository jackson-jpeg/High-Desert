import { describe, it, expect } from "vitest";
import { judgeRevisit, parseArgs, summary, NAVIGATION_NOISE, keepEvidence, KEEP_FAILURES } from "../returning-visitor.mjs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * The returning-visitor check's verdict, without a browser. The browser half
 * was run for real against production on 2026-10-14 in Chromium and WebKit,
 * and its control (`--hold`, a second tab holding a write transaction) failed
 * as it must: the Library showed no rows within 25 s.
 */

const good = {
  browser: "webkit",
  primed: true,
  primedBuild: "aaa1111",
  build: "bbb2222",
  swControlledFirstLoad: true,
  libraryRows: 12,
  libraryMs: 900,
  libraryTimedOut: false,
  statsShown: true,
  statsMs: 400,
  statsTimedOut: false,
  pageErrors: [] as string[],
};

describe("judgeRevisit", () => {
  it("ok: rows, numbers, no timeout, no page error", () => {
    const v = judgeRevisit(good);
    expect(v).toEqual({ ok: true, problems: [] });
    expect(summary(good, v)).toBe("webkit: ok (aaa1111 -> bbb2222, old worker in control), Library 0.9s, Stats 0.4s");
  });

  it.each([
    [{ libraryRows: 0 }, /Library showed no rows/],
    [{ libraryTimedOut: true }, /Library said it was taking too long/],
    [{ statsShown: false }, /Stats showed no numbers/],
    [{ statsTimedOut: true }, /Stats said it was taking too long/],
    [{ pageErrors: ["TypeError: x is undefined"] }, /page errors: TypeError/],
    [{ primed: false }, /never primed/],
  ])("fails on %o", (change, problem) => {
    const v = judgeRevisit({ ...good, ...change });
    expect(v.ok).toBe(false);
    expect(v.problems.join("; ")).toMatch(problem);
  });

  it("WebKit's cut-off unload beacon is navigation noise, any other error is not", () => {
    const beacon = "Fetch API cannot load http://127.0.0.1:3003/api/stats/stop due to access control checks.";
    expect(NAVIGATION_NOISE.test(beacon)).toBe(true);
    expect(judgeRevisit({ ...good, pageErrors: [beacon] }).ok).toBe(true);
    expect(judgeRevisit({ ...good, pageErrors: [beacon, "ChunkLoadError"] }).ok).toBe(false);
  });

  it("the clock sync cut off by the navigation is noise; another live route is not", () => {
    const clock = "Fetch API cannot load http://127.0.0.1:3003/api/live/time due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [clock] }).ok).toBe(true);
    const vote = "Fetch API cannot load http://127.0.0.1:3003/api/live/guest-down due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [vote] }).ok).toBe(false);
  });

  it("WebKit's closed worker is noise only when everything it cut off is an excused read (e923c18, 2026-12-15)", () => {
    const closed = "Service Worker context closed";
    const read = "http://127.0.0.1:3003/api/stats/community Service Worker context closed";
    expect(judgeRevisit({ ...good, pageErrors: [closed], failedRequests: [read] }).ok).toBe(true);
    const chunk = "http://127.0.0.1:3003/_next/static/chunks/1ktyzvtg3t7zi.js Service Worker context closed";
    expect(judgeRevisit({ ...good, pageErrors: [closed], failedRequests: [read, chunk] }).ok).toBe(false);
    const vote = "http://127.0.0.1:3003/api/live/guest-down Service Worker context closed";
    expect(judgeRevisit({ ...good, pageErrors: [closed], failedRequests: [vote] }).ok).toBe(false);
    expect(judgeRevisit({ ...good, pageErrors: [closed], failedRequests: [] }).ok).toBe(false);
    expect(judgeRevisit({ ...good, pageErrors: [closed] }).ok).toBe(false);
    expect(judgeRevisit({ ...good, pageErrors: [closed, "TypeError: x is undefined"], failedRequests: [read] }).ok).toBe(false);
  });

  it("a Next.js RSC fetch cut off by the navigation is noise; the same page fetched plainly is not", () => {
    const rsc = "Fetch API cannot load http://127.0.0.1:3003/request-line?_rsc=P_aoUsy0Wh8ikTP7 due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [rsc] }).ok).toBe(true);
    const plain = "Fetch API cannot load http://127.0.0.1:3003/request-line due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [plain] }).ok).toBe(false);
    expect(judgeRevisit({ ...good, pageErrors: [rsc, "TypeError: x is undefined"] }).ok).toBe(false);
  });

  it("the Library's Request Line read cut off by the navigation is noise; another chat route is not", () => {
    const requests = "Fetch API cannot load http://127.0.0.1:3003/live-api/requests due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [requests] }).ok).toBe(true);
    const messages = "Fetch API cannot load http://127.0.0.1:3003/live-api/messages due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [messages] }).ok).toBe(false);
  });

  it("the station's schedule and the archive.org probe cut off by the navigation are noise; a past day's read is not (8dedee1, 2026-12-06)", () => {
    const sched = "Fetch API cannot load http://127.0.0.1:3003/api/live/schedule due to access control checks.";
    const health = "Fetch API cannot load http://127.0.0.1:3003/api/archive/health due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [health, sched, sched] }).ok).toBe(true);
    const day = "Fetch API cannot load http://127.0.0.1:3003/api/live/day?day=2026-12-05 due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [day] }).ok).toBe(false);
    const search = "Fetch API cannot load http://127.0.0.1:3003/api/archive/search due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [search] }).ok).toBe(false);
  });

  it("the browser's service-worker update check cut off by the navigation is noise; the worker's other files are not (5e938d5)", () => {
    const sw = "Fetch API cannot load http://127.0.0.1:3003/sw.js?v=5e938d5 due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [sw] }).ok).toBe(true);
    const shell = "Fetch API cannot load http://127.0.0.1:3003/offline.html due to access control checks.";
    expect(judgeRevisit({ ...good, pageErrors: [shell] }).ok).toBe(false);
  });
});

describe("parseArgs", () => {
  it("needs a mode, a browser it knows and a profile", () => {
    expect(parseArgs(["check", "--browser", "webkit", "--profile", "/p", "--hold"])).toMatchObject({
      mode: "check",
      browser: "webkit",
      profile: "/p",
      hold: true,
    });
    expect(() => parseArgs(["look", "--profile", "/p"])).toThrow();
    expect(() => parseArgs(["check", "--browser", "firefox", "--profile", "/p"])).toThrow();
    expect(() => parseArgs(["check"])).toThrow();
  });
});

describe("a failing revisit keeps its evidence (the lead, 2026-12-08)", () => {
  it("writes the result and the screenshot under failures/, and keeps only the newest", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "hd-returning-"));
    try {
      const record = { browser: "chromium", statsShown: false, loadAvg: [3.1, 2.4, 2], slowRequests: ["9000ms /api/stats/community"] };
      const kept = await keepEvidence(dir, record, Buffer.from("png"), new Date("2026-12-07T09:01:00Z"));
      expect(JSON.parse(await readFile(kept, "utf8"))).toMatchObject({ at: "2026-12-07T09:01:00.000Z", ...record });
      expect(await readFile(kept.replace(/\.json$/, ".png"), "utf8")).toBe("png");
      for (let i = 0; i < KEEP_FAILURES + 3; i++) await keepEvidence(dir, record, null, new Date(Date.UTC(2026, 11, 8, 0, i)));
      const files = await readdir(path.join(dir, "failures"));
      expect(files.length).toBe(KEEP_FAILURES);
      expect(files.some((f) => f.startsWith("2026-12-07"))).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
