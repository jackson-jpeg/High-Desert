import { describe, it, expect } from "vitest";
import { judgeRevisit, parseArgs, summary, NAV_SLACK_MS, keepEvidence, KEEP_FAILURES } from "../returning-visitor.mjs";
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

  // The general rule (the lead, 2026-12-20): a same-origin read the check's
  // own navigation cut off is noise; nothing else is.
  const origin = "http://127.0.0.1:3003";
  const nav = { origin, navigations: [{ from: 1_000, to: 2_000 }] };
  const cut = (pathAndQuery: string) => `Fetch API cannot load ${origin}${pathAndQuery} due to access control checks.`;
  const during = (errors: string[], at = 1_500) => ({ ...good, ...nav, pageErrors: errors, pageErrorTimes: errors.map(() => at) });

  it("a same-origin read cut off while the check navigates is noise, whatever its path (every one that rolled back a deploy)", () => {
    for (const p of [
      "/api/stats/stop",
      "/api/live/time",
      "/api/live/schedule",
      "/api/archive/health",
      "/live-api/requests",
      "/request-line?_rsc=abc12",
      "/sw.js?v=e923c18",
      "/api/live/day?day=2026-12-01",
    ]) {
      expect(judgeRevisit(during([cut(p)])).ok, p).toBe(true);
    }
    expect(judgeRevisit(during([cut("/api/stats/now"), cut("/api/stats/community")])).ok).toBe(true);
  });

  it("the same error outside a navigation fails: the page lost a read while it sat still", () => {
    expect(judgeRevisit(during([cut("/api/stats/now")], 5_000)).ok).toBe(false);
    expect(judgeRevisit(during([cut("/api/stats/now")], 500)).ok).toBe(false);
    // Just after the load, inside the slack for event delivery; past it, judged.
    expect(judgeRevisit(during([cut("/api/stats/now")], 2_000 + NAV_SLACK_MS)).ok).toBe(true);
    expect(judgeRevisit(during([cut("/api/stats/now")], 2_001 + NAV_SLACK_MS)).ok).toBe(false);
  });

  it("a real failure still fails: a 4xx or 5xx answer, or a load that failed for any reason but a cancellation", () => {
    const url = `${origin}/api/stats/now`;
    for (const status of [500, 503, 404, 429]) {
      expect(judgeRevisit({ ...during([cut("/api/stats/now")]), badResponses: [`${status} ${url}`] }).ok, String(status)).toBe(false);
    }
    expect(judgeRevisit({ ...during([cut("/api/stats/now")]), failedRequests: [`${url} Could not connect to the server.`] }).ok).toBe(false);
    expect(judgeRevisit({ ...during([cut("/api/stats/now")]), failedRequests: [`${url} net::ERR_CONNECTION_REFUSED`] }).ok).toBe(false);
    // Control: the browser's own cancellation, and another URL's 500, leave it noise.
    expect(judgeRevisit({ ...during([cut("/api/stats/now")]), failedRequests: [`${url} cancelled`] }).ok).toBe(true);
    expect(judgeRevisit({ ...during([cut("/api/stats/now")]), failedRequests: [`${url} net::ERR_ABORTED`] }).ok).toBe(true);
    expect(judgeRevisit({ ...during([cut("/api/stats/now")]), badResponses: [`500 ${origin}/api/stats/community`] }).ok).toBe(true);
  });

  it("WebKit's own wording, the scheme dropped, is read the same (the check's run on production, 2026-12-20)", () => {
    const webkit = (p: string) => `/127.0.0.1:3003${p} due to access control checks.`;
    expect(judgeRevisit(during([webkit("/api/live/time"), webkit("/api/stats/stop")])).ok).toBe(true);
    expect(judgeRevisit({ ...during([webkit("/api/stats/now")]), badResponses: [`503 ${origin}/api/stats/now`] }).ok).toBe(false);
    expect(judgeRevisit(during(["/archive.org/metadata/x due to access control checks."])).ok).toBe(false);
    expect(judgeRevisit(during(["/127.0.0.1:3003.evil.example/x due to access control checks."])).ok).toBe(false);
  });

  it("another origin, another message, or no timing at all is judged", () => {
    expect(judgeRevisit(during(["Fetch API cannot load https://archive.org/metadata/x due to access control checks."])).ok).toBe(false);
    expect(judgeRevisit(during(["TypeError: x is undefined"])).ok).toBe(false);
    expect(judgeRevisit(during([cut("/api/stats/now"), "ChunkLoadError"])).ok).toBe(false);
    // A record without times (or without navigations) excuses nothing.
    expect(judgeRevisit({ ...good, ...nav, pageErrors: [cut("/api/stats/now")] }).ok).toBe(false);
    expect(judgeRevisit({ ...good, origin, pageErrors: [cut("/api/stats/now")], pageErrorTimes: [1_500] }).ok).toBe(false);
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
