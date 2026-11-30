import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Episode } from "@/db/schema";

/**
 * The real /library page with jsdom's real history: List / Dial is counted
 * (src/lib/usage/ui-events.ts), a view change is a push, Back puts the
 * page back, and a shared address's tab and search are taken in. Only the
 * counter's sender is a spy.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/library",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/hooks/useMediaQuery", () => ({
  useIsMobile: () => false,
  useMediaQuery: () => false,
}));
vi.mock("@/audio/cache", () => ({
  removeCachedAudio: () => Promise.resolve(),
  isOPFSSupported: () => false,
}));
vi.mock("@/audio/radio-static", () => ({
  initRadioStatic: vi.fn(),
  setStaticVolume: vi.fn(),
  muteStatic: vi.fn(),
  playLockTone: vi.fn(),
  destroyRadioStatic: vi.fn(),
  isRadioStaticInitialized: () => true,
}));
vi.mock("@/components/radio/TuningStrip", () => ({ TuningStrip: () => null }));
const counted: string[] = [];
vi.mock("@/services/stats/ui-client", () => ({ countUi: (e: string) => counted.push(e) }));
HTMLCanvasElement.prototype.getContext = (() => null) as never;

const { db } = await import("@/db");
const { default: LibraryPage } = await import("@/app/[look]/(desktop)/library/page");

let root: Root;
let container: HTMLDivElement;

async function settle(n = 10) {
  for (let i = 0; i < n; i++) {
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  }
}

const pressed = (testid: string) => container.querySelector(`[data-testid="${testid}"]`)?.getAttribute("aria-pressed");
const qs = () => window.location.search.replace(/^\?/, "");

async function seed() {
  for (const [i, showType] of (["coast", "dreamland"] as const).entries()) {
    await db.episodes.add({
      fileHash: `archive:c:199${i}-01-01.mp3`,
      fileName: `199${i}-01-01.mp3`,
      filePath: "",
      fileSize: 0,
      title: `Show ${showType}`,
      airDate: `199${i + 5}-01-01`,
      showType,
      source: "archive",
      createdAt: 0,
      updatedAt: 0,
    } as Episode);
  }
}

beforeEach(async () => {
  counted.length = 0;
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  try { sessionStorage.clear(); } catch { /* none */ }
  if (!db.isOpen()) await db.open();
  await Promise.all([db.episodes.clear(), db.history.clear(), db.bookmarks.clear(), db.playlists.clear(), db.userPrefs.clear()]);
  window.history.replaceState(null, "", "/library");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("/library: the view, counted and in the address bar", () => {
  it("counts the list, then the dial; Dial is a push and Back is the list again", async () => {
    await seed();
    act(() => { root.render(createElement(LibraryPage)); });
    await settle();
    expect(counted).toEqual(["library-list"]);
    expect(qs()).toBe("");
    const start = window.history.length;

    act(() => { container.querySelector<HTMLElement>('[data-testid="library-view-dial"]')!.click(); });
    await settle();
    expect(counted).toEqual(["library-list", "library-dial"]);
    expect(pressed("library-view-dial")).toBe("true");
    expect(new URLSearchParams(qs()).get("view")).toBe("dial");
    expect(window.history.length).toBe(start + 1);

    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    });
    await settle();
    expect(qs()).toBe("");
    expect(pressed("library-view-list")).toBe("true");
  });

  it("takes in a shared address's tab and search, and keeps them there", async () => {
    await seed();
    window.history.replaceState(null, "", "/library?tab=dreamland&q=show");
    act(() => { root.render(createElement(LibraryPage)); });
    await settle();
    const search = container.querySelector<HTMLInputElement>('input[type="search"], input[role="combobox"], input')!;
    expect(search.value).toBe("show");
    const options = Array.from(container.querySelectorAll<HTMLElement>('[role="option"]')).map((o) => o.getAttribute("aria-label") ?? "");
    expect(options.some((l) => l.startsWith("Show dreamland"))).toBe(true);
    expect(options.some((l) => l.startsWith("Show coast"))).toBe(false);
    expect(qs()).toBe("q=show&tab=dreamland");
  });
});
