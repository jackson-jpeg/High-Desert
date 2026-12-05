// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchNowPlaying } from "@/services/stats/client";
import { getNowSnapshot, refreshNow, resetNowFeedForTests } from "@/services/stats/now-feed";

/**
 * A presence read that fails is "unknown", never "nobody here" (2026-12-05:
 * Jackson saw "0 online" with 13 people on the site, his own polls refused or
 * dropped). The feed keeps the last good answer; before any answer it keeps
 * waiting, and every surface keeps its placeholder.
 */

const answer = (online: number) =>
  new Response(JSON.stringify({ online, listening: 2, live: 1, onAir: [], recent: [] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetNowFeedForTests();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchNowPlaying", () => {
  it("reads the snapshot when the server answers", async () => {
    fetchMock.mockResolvedValueOnce(answer(13));
    expect(await fetchNowPlaying()).toMatchObject({ online: 13, listening: 2, live: 1 });
  });

  it("a refused or failed read is null, not zeros", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 404 }));
    expect(await fetchNowPlaying()).toBeNull();
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(new Response("slow down", { status: 429 }));
    const p = fetchNowPlaying();
    await vi.runAllTimersAsync();
    expect(await p).toBeNull();
  });
});

describe("the presence feed", () => {
  it("keeps the last good answer when a poll fails: never 0 online on a dropped read", async () => {
    fetchMock.mockResolvedValueOnce(answer(13));
    await refreshNow();
    expect(getNowSnapshot()).toMatchObject({ online: 13, loading: false, poll: 1 });

    fetchMock.mockResolvedValueOnce(new Response("gone", { status: 404 }));
    await refreshNow();
    expect(getNowSnapshot()).toMatchObject({ online: 13, live: 1, loading: false, poll: 1 });

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    vi.useFakeTimers();
    const p = refreshNow();
    await vi.runAllTimersAsync();
    await p;
    expect(getNowSnapshot().online).toBe(13);
  });

  it("control: a real answer of nobody does read 0", async () => {
    fetchMock.mockResolvedValueOnce(answer(13));
    await refreshNow();
    fetchMock.mockResolvedValueOnce(answer(0));
    await refreshNow();
    expect(getNowSnapshot()).toMatchObject({ online: 0, loading: false, poll: 2 });
  });

  it("before any answer, a failed read leaves the feed waiting (loading), not at 0 as an answer", async () => {
    fetchMock.mockResolvedValueOnce(new Response("gone", { status: 404 }));
    await refreshNow();
    expect(getNowSnapshot()).toMatchObject({ loading: true, poll: 0 });
  });
});
