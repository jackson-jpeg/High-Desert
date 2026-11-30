import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * A slow time API must not move a good clock (2026-11-30: the box ran out of
 * memory, and a listener asked about skipping). The offset from a sync is only
 * good to half its round trip: five answers at 6 s each put the clock up to
 * 3 s out, past the 2 s drift limit, and the next drift check seeks a listener
 * who was in sync. The real controller, a fake clock, a server that answers
 * slowly; the control proves a fast re-sync still moves the clock.
 */

vi.mock("@/audio/engine", () => ({
  isBridging: () => false,
  playBridge: () => Promise.resolve(),
  endBridge: () => {},
  stopBridge: () => {},
  engineState: () => null,
  onEngineEvent: () => () => {},
  pauseEngine: () => {},
  seekEngine: () => {},
}));

const { createLiveStation } = await import("../live-controller");
const { useLiveStore } = await import("@/stores/live-store");
const { MAX_RESYNC_RTT_MS, adoptClock } = await import("@/lib/live/time-sync");

/** A fake wall clock, and a server whose clock is `skewMs` ahead that takes `rttMs` to answer, all of it on the way back. */
function world(skewMs: number) {
  let t = 1_000_000;
  const server = { rttMs: 40 };
  const now = () => t;
  const fetchServerNow = vi.fn(async () => {
    const answer = t + skewMs; // read on arrival, then the slow trip back
    t += server.rttMs;
    return answer;
  });
  return { now, fetchServerNow, server };
}

function station(w: ReturnType<typeof world>) {
  return createLiveStation({
    now: w.now,
    fetchServerNow: w.fetchServerNow,
    fetchSchedule: vi.fn(async () => null),
    startEpisode: vi.fn(),
    resolveEpisode: vi.fn(),
    stationId: { start: vi.fn(() => Promise.resolve()), stop: vi.fn(), release: vi.fn() },
  } as never);
}

beforeEach(() => useLiveStore.setState({ clockOffsetMs: null, clockRttMs: null }));

describe("a slow time API", () => {
  it("keeps the clock already held when every sample is slow", async () => {
    const w = world(0);
    const s = station(w);
    await s.refreshClock();
    const good = useLiveStore.getState().clockOffsetMs!;
    expect(Math.abs(good)).toBeLessThan(50);

    w.server.rttMs = 6000; // overloaded: each answer takes 6 s to come back
    await s.refreshClock();
    expect(w.fetchServerNow).toHaveBeenCalledTimes(10);
    // Adopted, this would be about -3000 ms: past the drift limit, a seek.
    expect(useLiveStore.getState().clockOffsetMs).toBe(good);
  });

  it("control: a fast re-sync still moves the clock", async () => {
    const w = world(0);
    const s = station(w);
    await s.refreshClock();
    useLiveStore.setState({ clockOffsetMs: 2500, clockRttMs: 40 }); // a clock gone wrong
    await s.refreshClock();
    expect(Math.abs(useLiveStore.getState().clockOffsetMs!)).toBeLessThan(50);
  });

  it("the first sync is taken however slow (some clock beats none)", async () => {
    const w = world(0);
    w.server.rttMs = 6000;
    await station(w).refreshClock();
    expect(useLiveStore.getState().clockOffsetMs).not.toBeNull();
  });
});

describe("adoptClock", () => {
  it("takes a fast sync, or one no slower than the clock held", () => {
    expect(adoptClock(null, { offsetMs: 0, rttMs: 9000 })).toBe(true);
    expect(adoptClock(40, { offsetMs: 0, rttMs: MAX_RESYNC_RTT_MS })).toBe(true);
    expect(adoptClock(40, { offsetMs: 0, rttMs: MAX_RESYNC_RTT_MS + 1 })).toBe(false);
    expect(adoptClock(3000, { offsetMs: 0, rttMs: 2000 })).toBe(true);
  });
});
