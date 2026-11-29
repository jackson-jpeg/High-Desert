import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LastNight, lastNightOf, opensAtFirst } from "../LastNight";
import type { ProgramSlot } from "@/lib/live/schedule";

/**
 * "Last night" (2026-11-29). Play from the start (2026-11-28) offered only
 * today's aired shows, so just after midnight Pacific a listener who missed
 * the night before had nothing to tap until the day's first show ended
 * (11:18 UTC on 2026-11-28). The fold under Tonight's log reads the day
 * before and gives every show its Play from the start.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 10, 28, 8);
const slots: ProgramSlot[] = ["Harlot", "Area 51"].map((title, i) => ({
  fileHash: `archive:x:${i}.mp3`,
  episodeId: `e${i}`,
  title: `Coast to Coast AM - ${title}`,
  airDate: "1997-09-25",
  guestName: null,
  showType: "coast",
  duration: (3 * HOUR) / 1000,
  sourceUrl: null,
  kind: "fan-favorite",
  start: T0 + i * 3 * HOUR,
  end: T0 + (i + 1) * 3 * HOUR,
}));
const NOW = T0 + 30 * HOUR; // the next day, early

let root: Root;
let host: HTMLDivElement;
let answer: () => Promise<Response>;
const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => answer());

beforeEach(() => {
  answer = async () => new Response(JSON.stringify({ day: "2026-11-28", guide: slots }), { status: 200 });
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function flush() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

async function render(props: { openAtFirst: boolean; onReplay?: (s: ProgramSlot) => void }) {
  act(() => root.render(createElement(LastNight, { today: "2026-11-29", now: NOW, onReplay: () => {}, readAhead: async () => {}, ...props })));
  await flush();
  return host.querySelector<HTMLDetailsElement>("[data-testid=live-last-night]")!;
}

function toggle(fold: HTMLDetailsElement, open: boolean) {
  act(() => {
    fold.open = open;
    fold.dispatchEvent(new Event("toggle"));
  });
}

const replays = () => [...host.querySelectorAll<HTMLButtonElement>("[data-testid=live-guide-replay]")];

describe("Last night: the station day before, under Tonight's log", () => {
  it("is the day before, across a month and a year", () => {
    expect(lastNightOf("2026-11-29")).toBe("2026-11-28");
    expect(lastNightOf("2026-12-01")).toBe("2026-11-30");
    expect(lastNightOf("2027-01-01")).toBe("2026-12-31");
  });

  it("opens by itself only while nothing of today has aired", () => {
    expect(opensAtFirst(slots, slots[0].start + 1)).toBe(true);
    expect(opensAtFirst(slots, slots[0].end)).toBe(false);
    expect(opensAtFirst([], NOW)).toBe(true);
  });

  it("closed, it reads nothing; opened, it reads that day and every show plays from the start", async () => {
    const onReplay = vi.fn();
    const fold = await render({ openAtFirst: false, onReplay });
    expect(fold.open).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fold.querySelector("summary")!.textContent).toContain("Last night · 2026-11-28");

    toggle(fold, true);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/live/day?day=2026-11-28");
    const buttons = replays();
    expect(buttons).toHaveLength(2);
    act(() => buttons[1].click());
    expect(onReplay).toHaveBeenCalledTimes(1);
    expect(onReplay.mock.calls[0][0]).toEqual(slots[1]);
    expect(host.querySelector("[data-testid=live-last-night-guide]")!.getAttribute("aria-label")).toBe("Last night's program");
  });

  it("once read, the night's rows are read ahead, so a tap finds the listener's own row", async () => {
    const readAhead = vi.fn<(slots: readonly ProgramSlot[]) => Promise<void>>(async () => {});
    act(() => root.render(createElement(LastNight, { today: "2026-11-29", now: NOW, openAtFirst: true, onReplay: () => {}, readAhead })));
    await flush();
    expect(readAhead).toHaveBeenCalledTimes(1);
    expect(readAhead.mock.calls[0][0]).toEqual(slots);
  });

  it("open at first, it reads at once; closed and opened again, it does not read twice", async () => {
    const fold = await render({ openAtFirst: true });
    expect(fold.open).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(replays()).toHaveLength(2);
    toggle(fold, false);
    toggle(fold, true);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a failed read says so, and opening it again reads again", async () => {
    answer = async () => new Response("{}", { status: 503 });
    const fold = await render({ openAtFirst: true });
    expect(fold.textContent).toContain("could not be read");
    expect(replays()).toHaveLength(0);
    answer = async () => new Response(JSON.stringify({ day: "2026-11-28", guide: slots }), { status: 200 });
    toggle(fold, false);
    toggle(fold, true);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(replays()).toHaveLength(2);
  });

  it("a night with no log says so", async () => {
    answer = async () => new Response(JSON.stringify({ day: "2026-11-28", guide: [] }), { status: 200 });
    const fold = await render({ openAtFirst: true });
    expect(fold.textContent).toContain("no log for that night");
  });

  it("no em dash in anything it can say", async () => {
    for (const a of [
      async () => new Response(JSON.stringify({ day: "2026-11-28", guide: slots }), { status: 200 }),
      async () => new Response(JSON.stringify({ day: "2026-11-28", guide: [] }), { status: 200 }),
      async () => new Response("{}", { status: 500 }),
    ]) {
      answer = a;
      act(() => root.render(createElement("div")));
      const fold = await render({ openAtFirst: true });
      expect(fold.textContent).not.toContain("—");
    }
  });
});
