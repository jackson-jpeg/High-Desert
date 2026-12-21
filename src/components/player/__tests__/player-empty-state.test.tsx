import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRoot, type Root } from "react-dom/client";
import type { LiveSchedule, ProgramSlot } from "@/lib/live/schedule";

/**
 * The player with nothing loaded used to draw nothing. It now shows what is on
 * the station and one tap to tune in, in both looks, read from the shared live
 * store (the program the controller fetches), and the tap is `tuneIn()`
 * itself, so audio starts inside the gesture. Never on the Live screen, whose
 * own Listen card is the phone's one tune-in control.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const live = vi.hoisted(() => ({ tuneIn: vi.fn(), warmLiveStation: vi.fn(async () => {}) }));
vi.mock("@/audio/live-controller", async () => {
  const actual = await vi.importActual<typeof import("@/audio/live-controller")>("@/audio/live-controller");
  return { ...actual, tuneIn: live.tuneIn, warmLiveStation: live.warmLiveStation };
});
const nav = vi.hoisted(() => ({ pathname: "/library" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: vi.fn() }) }));

vi.mock("@/hooks/useAudioPlayer", () => ({
  useAudioPlayer: () => ({ togglePlay: vi.fn(), seek: vi.fn(), stopPlayback: vi.fn(), playNext: vi.fn(), playPrevious: vi.fn() }),
}));
vi.mock("@/hooks/useMediaQuery", () => ({ useIsMobile: () => false, useMediaQuery: () => false }));

const pick = vi.hoisted(() => ({ next: null as unknown, calls: 0 }));
vi.mock("@/lib/library/random-show", () => ({
  pickRandomShow: async () => {
    pick.calls += 1;
    return pick.next;
  },
}));
const ui = vi.hoisted(() => ({ countUi: vi.fn() }));
vi.mock("@/services/stats/ui-client", () => ui);

const { PlayerEmptyState } = await import("../PlayerEmptyState");
const { onHdEvent } = await import("@/lib/events");
const { AudioPlayer } = await import("../AudioPlayer");
const { usePlayerStore } = await import("@/stores/player-store");
const { LookProvider } = await import("@/hooks/useLook");
const { useLiveStore } = await import("@/stores/live-store");

function slot(over: Partial<ProgramSlot> = {}): ProgramSlot {
  const now = Date.now();
  return {
    fileHash: "archive:coll:a.mp3",
    episodeId: "coll--a",
    title: "Coast to Coast AM - Area 51",
    airDate: "1996-11-02",
    guestName: "Bob Lazar",
    showType: "coast",
    duration: 3 * 3600,
    sourceUrl: null,
    kind: "on-this-date",
    start: now - 600_000,
    end: now + 3_000_000,
    ...over,
  };
}

function schedule(slots: ProgramSlot[]): LiveSchedule {
  return { day: "2026-10-12", tz: "America/Los_Angeles", serverNow: Date.now(), stationIdSec: 8, now: null, upNext: [], rest: [], guide: slots, outage: false } as unknown as LiveSchedule;
}

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  live.tuneIn.mockClear();
  ui.countUi.mockClear();
  pick.next = null;
  pick.calls = 0;
  nav.pathname = "/library";
  useLiveStore.setState({ schedule: null, clockOffsetMs: 0 });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(look: "win98" | "night") {
  act(() => root.render(createElement(LookProvider, { look }, createElement(PlayerEmptyState))));
}
const q = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe("the empty player", () => {
  for (const look of ["win98", "night"] as const) {
    it(`${look}: shows the show on the air and tunes in on one tap`, () => {
      useLiveStore.getState().setSchedule(schedule([slot()]));
      render(look);
      expect(q("player-empty")?.dataset.lookVariant).toBe(look);
      expect(q("player-empty-title")?.textContent).toBe("Coast to Coast AM - Area 51 with Bob Lazar");
      expect(live.tuneIn).not.toHaveBeenCalled();
      act(() => q("player-empty-tune")!.click());
      expect(live.tuneIn).toHaveBeenCalledTimes(1);
    });
  }

  it("between shows it still offers the station", () => {
    useLiveStore.getState().setSchedule(schedule([slot({ start: Date.now() - 7_200_000, end: Date.now() - 4_000 })]));
    render("win98");
    expect(q("player-empty-title")?.textContent).toMatch(/^Between shows/);
    expect(q("player-empty-tune")).not.toBeNull();
  });

  it("with no program yet it says so, and Play Live waits (a tap could not start)", () => {
    render("night");
    expect(q("player-empty-title")?.textContent).toMatch(/^Nothing playing/);
    expect(host.textContent).not.toContain("Pick a show from the Library");
    expect((q("player-empty-tune") as HTMLButtonElement).disabled).toBe(true);
    act(() => q("player-empty-tune")!.click());
    expect(live.tuneIn).not.toHaveBeenCalled();
  });

  for (const look of ["win98", "night"] as const) {
    it(`${look}: Random Show starts a show from the library inside the tap, and counts it`, async () => {
      const ep = { id: 7, fileHash: "archive:coll:b.mp3", title: "Dreamland - Ghosts" };
      pick.next = ep;
      render(look);
      await act(async () => {});
      // Its name; a phone shows the shuffle mark in its place (2026-12-21).
      expect(q("player-empty-random")?.getAttribute("aria-label")).toBe("Random Show");
      expect(q("player-empty-tune")?.textContent).toBe("Play Live");
      const started: unknown[] = [];
      const off = onHdEvent("play-episode", (e) => started.push(e));
      act(() => q("player-empty-random")!.click());
      off();
      expect(started).toEqual([ep]);
      expect(ui.countUi).toHaveBeenCalledWith("random-show");
      // A fresh pick is made for the next tap.
      await act(async () => {});
      expect(pick.calls).toBe(2);
    });
  }

  it("Random Show waits while the library has nothing to pick", async () => {
    render("win98");
    await act(async () => {});
    expect((q("player-empty-random") as HTMLButtonElement).disabled).toBe(true);
    const started: unknown[] = [];
    const off = onHdEvent("play-episode", (e) => started.push(e));
    act(() => q("player-empty-random")!.click());
    off();
    expect(started).toEqual([]);
  });

  it("Play Live counts its tap", () => {
    useLiveStore.getState().setSchedule(schedule([slot()]));
    render("night");
    act(() => q("player-empty-tune")!.click());
    expect(ui.countUi).toHaveBeenCalledWith("play-live");
  });

  it("is not drawn on the Live screen", () => {
    nav.pathname = "/live";
    useLiveStore.getState().setSchedule(schedule([slot()]));
    render("win98");
    expect(q("player-empty")).toBeNull();
  });

  it("uses no em dash", () => {
    useLiveStore.getState().setSchedule(schedule([slot()]));
    render("night");
    expect(host.textContent).not.toContain("—");
  });

  it("is what the player draws, in either look, when nothing is loaded", () => {
    usePlayerStore.setState({ currentEpisode: null });
    useLiveStore.getState().setSchedule(schedule([slot()]));
    for (const look of ["win98", "night"] as const) {
      act(() => root.render(createElement(LookProvider, { look }, createElement(AudioPlayer))));
      expect(q("player-empty")?.dataset.lookVariant).toBe(look);
    }
  });

  it("lights the ON AIR lamp and gives the show's year while a show airs, and neither between shows", () => {
    useLiveStore.getState().setSchedule(schedule([slot()]));
    render("win98");
    const lamp = () => host.querySelector<HTMLElement>(".hd-ticker-lamp");
    expect(lamp()?.hasAttribute("data-on-air")).toBe(true);
    expect(host.querySelector(".hd-ticker-year")?.textContent).toBe(" · 1996");
    useLiveStore.getState().setSchedule(schedule([slot({ start: Date.now() - 7_200_000, end: Date.now() - 4_000 })]));
    render("win98");
    expect(lamp()?.hasAttribute("data-on-air")).toBe(false);
    expect(host.querySelector(".hd-ticker-year")).toBeNull();
  });

  describe("the marquee", () => {
    const widths = (line: number, win: number) => {
      const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
      const cw = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
      Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get() { return this.classList.contains("hd-ticker-track") ? line : 0; } });
      Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get() { return (this as Element).classList.contains("hd-ticker-window") ? win : 0; } });
      return () => {
        if (sw) Object.defineProperty(HTMLElement.prototype, "scrollWidth", sw);
        else delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
        if (cw) Object.defineProperty(Element.prototype, "clientWidth", cw);
      };
    };

    it("runs only when the line is wider than its window, with a second copy hidden from screen readers", () => {
      const restore = widths(600, 300);
      try {
        useLiveStore.getState().setSchedule(schedule([slot()]));
        render("night");
        expect(host.querySelector(".hd-ticker-window")?.hasAttribute("data-overflows")).toBe(true);
        const copy = host.querySelector(".hd-ticker-copy");
        expect(copy?.getAttribute("aria-hidden")).toBe("true");
        expect(copy?.textContent).toBe("Coast to Coast AM - Area 51 with Bob Lazar · 1996");
        // A screen reader hears the line once.
        expect(host.querySelectorAll('[data-testid="player-empty-title"]').length).toBe(1);
      } finally {
        restore();
      }
    });

    it("starts when the line grows after the first measure (a web font landing), with the window unchanged", () => {
      let line = 200;
      const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
      const cw = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
      Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get() { return this.classList.contains("hd-ticker-track") ? line : 0; } });
      Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get() { return (this as Element).classList.contains("hd-ticker-window") ? 300 : 0; } });
      const observed: Element[] = [];
      let fire: () => void = () => {};
      const RO = globalThis.ResizeObserver;
      globalThis.ResizeObserver = class {
        constructor(cb: () => void) { fire = cb; }
        observe(el: Element) { observed.push(el); }
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
      try {
        useLiveStore.getState().setSchedule(schedule([slot()]));
        render("night");
        expect(host.querySelector(".hd-ticker-window")?.hasAttribute("data-overflows")).toBe(false);
        // Only the line changes size; the observer must be watching it.
        expect(observed.some((el) => el.classList.contains("hd-ticker-track"))).toBe(true);
        line = 600;
        act(() => fire());
        expect(host.querySelector(".hd-ticker-window")?.hasAttribute("data-overflows")).toBe(true);
      } finally {
        globalThis.ResizeObserver = RO;
        if (sw) Object.defineProperty(HTMLElement.prototype, "scrollWidth", sw);
        else delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
        if (cw) Object.defineProperty(Element.prototype, "clientWidth", cw);
      }
    });

    it("control: a line that fits stays still, with no copy", () => {
      const restore = widths(200, 300);
      try {
        useLiveStore.getState().setSchedule(schedule([slot()]));
        render("night");
        expect(host.querySelector(".hd-ticker-window")?.hasAttribute("data-overflows")).toBe(false);
        expect(host.querySelector(".hd-ticker-copy")).toBeNull();
      } finally {
        restore();
      }
    });
  });

  it("the marquee and the lamp stand still with reduced motion, and the marquee stops for hover and focus", () => {
    const css = readFileSync(path.resolve(import.meta.dirname, "../../../styles/ticker.css"), "utf8");
    const gate = css.indexOf("@media (prefers-reduced-motion: no-preference)");
    expect(css.slice(0, gate)).not.toMatch(/animation:/);
    const moving = css.slice(gate);
    expect(moving).toMatch(/\.hd-ticker-window\[data-overflows\] \.hd-ticker-track \{\s*animation: hd-ticker-marquee/);
    expect(moving).toMatch(/\.hd-ticker:hover \.hd-ticker-track,\s*\.hd-ticker:focus-within \.hd-ticker-track \{\s*animation-play-state: paused/);
    // Still, a long line wraps to two lines rather than sitting cut (2026-12-21).
    const still = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(still).toMatch(/\.hd-ticker-window\[data-overflows\] \{\s*white-space: normal;/);
    expect(still).toMatch(/-webkit-line-clamp: 2;/);
  });
});
