// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { GET, UP_MEMO_MS, DOWN_MEMO_MS, __testing } from "../route";
import { PROBE_URL } from "@/services/archive/server-verdict";

/** One probe of archive.org serves every tab that polls within the memo. */

let status = 200;
let hang = false;
const upstream = vi.fn(() =>
  hang ? new Promise<Response>(() => {}) : Promise.resolve(new Response(null, { status })),
);

beforeEach(() => {
  __testing.reset();
  vi.useFakeTimers();
  status = 200;
  hang = false;
  upstream.mockClear();
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const up = async () => (await (await GET()).json()).up as boolean;

describe("/api/archive/health", () => {
  it("reuses an up verdict for its memo, then probes again", async () => {
    expect(await up()).toBe(true);
    expect(await up()).toBe(true);
    expect(upstream).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(UP_MEMO_MS + 1);
    await up();
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("reuses a down verdict only briefly — never longer than a client's 30 s", async () => {
    status = 503;
    expect(await up()).toBe(false);
    vi.advanceTimersByTime(DOWN_MEMO_MS + 1);
    status = 200;
    expect(await up()).toBe(true);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(DOWN_MEMO_MS).toBeLessThan(30_000);
  });

  it("concurrent requests share the probe in flight", async () => {
    const all = Promise.all([GET(), GET(), GET()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(upstream).toHaveBeenCalledTimes(1);
    await all;
  });

  it("an archive.org that never answers is down after the timeout, and that verdict is shared", async () => {
    hang = true;
    upstream.mockImplementationOnce(
      (_u?: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const first = GET();
    await vi.advanceTimersByTimeAsync(8_001);
    expect((await (await first).json()).up).toBe(false);
    expect(await up()).toBe(false);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("asks for a real catalog file and calls a 404 down, not up", async () => {
    // It asked https://archive.org/metadata/, which archive.org answers 404,
    // and called anything under 500 up: {up: true, status: 404} on every poll.
    const catalog = JSON.parse(readFileSync("public/seed/library.json", "utf8")) as { sourceUrl?: string }[];
    expect(catalog.some((e) => e.sourceUrl === PROBE_URL)).toBe(true);
    expect(await up()).toBe(true);
    expect((upstream.mock.calls[0] as unknown[])[0]).toBe(PROBE_URL);
    __testing.reset();
    status = 404;
    const v = await (await GET()).json();
    expect(v).toMatchObject({ up: false, status: 404 });
  });
});
