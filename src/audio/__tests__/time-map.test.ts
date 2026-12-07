import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The player reads and sets an edited copy's clock through its time map, so
 * every second it keeps stays the rip's (the lead for Jackson, 2026-12-07,
 * Inbox 3386fb4d; docs/better-copies.md, "Edited copies").
 */

const COPY = "https://archive.org/download/art-bell-episodes/1994-04-03-Dreamland-Budd Hopkins-Alien Abductions.mp3";
const SAME = "https://archive.org/download/art-bell-1990-2000/1994-06-07%20Mars.mp3";
vi.mock("@/data/better-copies.json", () => ({
  default: [
    {
      fileHash: "archive:x:edited.mp3",
      url: "https://archive.org/download/art-bell-episodes/1994-04-03-Dreamland-Budd%20Hopkins-Alien%20Abductions.mp3",
      ripSeconds: 900,
      // Rip 120-165 and 500-530 are not in the copy.
      map: [
        [0, 0, 120],
        [120, 165, 335],
        [455, 530, 370],
      ],
    },
    { fileHash: "archive:x:same.mp3", url: SAME },
  ],
}));

const { elementTimeOf, showDurationOf, showTimeOf, isMappedUrl } = await import("@/audio/time-map");
const { resolveSources } = await import("@/audio/sources");
const { initEngine, seekEngine, engineState } = await import("@/audio/engine");

const EDITED = { fileHash: "archive:x:edited.mp3", sourceUrl: "https://archive.org/download/x/edited.mp3" };

describe("the copy's clock and the show's", () => {
  it("converts for the copy, however its URL is spelled (the element's, a retry's)", () => {
    expect(showTimeOf(COPY, 155)).toBe(200);
    expect(showTimeOf(encodeURI(COPY), 155)).toBe(200);
    expect(showTimeOf(`${encodeURI(COPY)}?hd_retry=1`, 155)).toBe(200);
    expect(elementTimeOf(COPY, 200)).toBe(155);
    expect(showDurationOf(COPY, 825)).toBe(900);
    expect(isMappedUrl(COPY)).toBe(true);
  });

  it("control: the rip, the mirror and a same-timeline copy are their own clock", () => {
    for (const url of [EDITED.sourceUrl, "/mirror/archive%3Ax%3Aedited.mp3", SAME, "", null]) {
      expect(showTimeOf(url, 155)).toBe(155);
      expect(elementTimeOf(url, 200)).toBe(200);
      expect(showDurationOf(url, 825)).toBe(825);
    }
  });
});

describe("which source plays", () => {
  it("off the station: the edited copy first, the mirror (the rip) behind it", () => {
    expect(resolveSources(EDITED).map((s) => s.kind + " " + s.url)).toEqual([
      `archive ${encodeURI(COPY)}`,
      "mirror /mirror/archive%3Ax%3Aedited.mp3",
    ]);
  });

  it("on the station: the rip, so every listener stays on the station's second", () => {
    expect(resolveSources(EDITED, { live: true })[0].url).toBe(EDITED.sourceUrl);
  });

  it("control: a same-timeline copy still plays on the station", () => {
    expect(resolveSources({ fileHash: "archive:x:same.mp3", sourceUrl: "https://archive.org/download/x/same.mp3" }, { live: true })[0].url).toBe(SAME);
  });
});

describe("the engine speaks the show's seconds", () => {
  let el: HTMLAudioElement;
  let t = 0;
  beforeEach(() => {
    el = new Audio();
    t = 0;
    Object.defineProperty(el, "readyState", { configurable: true, get: () => 4 });
    Object.defineProperty(el, "duration", { configurable: true, get: () => 825 });
    Object.defineProperty(el, "currentTime", { configurable: true, get: () => t, set: (v: number) => { t = v; } });
    initEngine(el);
  });

  it("a seek to the show's second puts the copy at its own, and says where the show is", () => {
    el.src = encodeURI(COPY);
    expect(seekEngine(200)).toBe(200);
    expect(t).toBe(155);
    expect(engineState()!.currentTime).toBe(200);
    expect(engineState()!.duration).toBe(900);
  });

  it("a seek into a cut lands where the copy resumes", () => {
    el.src = encodeURI(COPY);
    expect(seekEngine(140)).toBe(165);
    expect(t).toBe(120);
  });

  it("control: on the rip a seek is the second asked for", () => {
    el.src = EDITED.sourceUrl;
    expect(seekEngine(200)).toBe(200);
    expect(t).toBe(200);
    expect(engineState()!.duration).toBe(825);
  });
});

describe("what the player keeps is the show's second", () => {
  it("the position tick stores the show's second while the copy plays (control: the rip's own)", async () => {
    vi.useFakeTimers();
    try {
      const { installPositionTimer } = await import("@/hooks/player/persistence");
      const { usePlayerStore } = await import("@/stores/player-store");
      const el = new Audio();
      Object.defineProperty(el, "paused", { configurable: true, get: () => false });
      Object.defineProperty(el, "currentTime", { configurable: true, get: () => 155, set: () => {} });
      initEngine(el);
      usePlayerStore.getState().setPlaying(true);
      const stop = installPositionTimer();
      el.src = encodeURI(COPY);
      vi.advanceTimersByTime(300);
      expect(usePlayerStore.getState().position).toBe(200);
      el.src = EDITED.sourceUrl;
      vi.advanceTimersByTime(300);
      expect(usePlayerStore.getState().position).toBe(155);
      stop();
      usePlayerStore.getState().setPlaying(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the duration is the show's: the rip's length while the copy plays (control: the rip's own)", async () => {
    const { installMediaEvents } = await import("@/hooks/player/media-events");
    const el = new Audio();
    Object.defineProperty(el, "duration", { configurable: true, get: () => 825 });
    const setDuration = vi.fn();
    const stop = installMediaEvents(el, { setPlaying: () => {}, setDuration, setError: () => {} });
    el.src = encodeURI(COPY);
    el.dispatchEvent(new Event("loadedmetadata"));
    el.src = EDITED.sourceUrl;
    el.dispatchEvent(new Event("loadedmetadata"));
    expect(setDuration.mock.calls.map((c) => c[0])).toEqual([900, 825]);
    stop();
  });
});
