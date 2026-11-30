import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { onHdEvent } from "@/lib/events";
import type { Episode } from "@/db/schema";
import { firstScreenRows, FIRST_SCREEN_ROWS, type SeedRow } from "@/lib/library/first-screen";

/**
 * The Library's first screen (2026-11-30): the catalog's newest shows, from
 * the server, drawn in place of "Tuning in to the archive…" while the
 * library's own read is out (on a first visit, while the seed imports). The
 * real page against a real (fake-indexeddb) Dexie with an empty table and no
 * seed settled, which is exactly the state the skeleton used to show for.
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
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/useMediaQuery", () => ({
  useIsMobile: () => false,
  useMediaQuery: () => false,
}));
vi.mock("@/audio/cache", () => ({
  removeCachedAudio: () => Promise.resolve(),
  isOPFSSupported: () => false,
}));

const { db } = await import("@/db");
const { usePlayerStore } = await import("@/stores/player-store");
const { FirstScreenProvider } = await import("@/components/library/FirstScreenContext");
const { default: LibraryPage } = await import("@/app/[look]/(desktop)/library/page");

const CATALOG: SeedRow[] = [
  { fileHash: "archive:c:1996-05-01.mp3", fileName: "1996-05-01.mp3", title: "Older Show", airDate: "1996-05-01", showType: "coast", sourceUrl: "https://archive.org/download/c/1996-05-01.mp3", archiveIdentifier: "c" },
  { fileHash: "archive:c:1998-09-10.mp3", fileName: "1998-09-10.mp3", title: "Newest Show", airDate: "1998-09-10", showType: "coast", sourceUrl: "https://archive.org/download/c/1998-09-10.mp3", archiveIdentifier: "c", guestName: "Ed Dames" },
  { fileHash: "archive:c:undated.mp3", fileName: "undated.mp3", title: "Undated", showType: "special" },
];

let root: Root;
let container: HTMLDivElement;
let plays: Episode[];
let offPlay = () => {};

function rows(): string[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[role="option"]')).map((r) => r.getAttribute("aria-label") ?? "");
}

async function settle() {
  for (let i = 0; i < 10; i++) {
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  }
}

beforeEach(async () => {
  plays = [];
  offPlay = onHdEvent("play-episode", (ep) => plays.push(ep));
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  if (!db.isOpen()) await db.open();
  await Promise.all([db.episodes.clear(), db.history.clear(), db.bookmarks.clear(), db.playlists.clear(), db.userPrefs.clear()]);
  usePlayerStore.setState({ currentEpisode: null });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  offPlay();
  vi.unstubAllGlobals();
});

describe("firstScreenRows", () => {
  it("is the newest dated shows first, at most a screen, only the drawn fields", () => {
    const many: SeedRow[] = Array.from({ length: 50 }, (_, i) => ({
      fileHash: `archive:c:${i}.mp3`,
      fileName: `${i}.mp3`,
      airDate: `1990-01-${String((i % 28) + 1).padStart(2, "0")}`,
      aiSummary: "not drawn",
      aiTags: ["not", "drawn"],
    } as SeedRow));
    const out = firstScreenRows(many);
    expect(out).toHaveLength(FIRST_SCREEN_ROWS);
    expect(out[0].airDate! >= out[out.length - 1].airDate!).toBe(true);
    expect(Object.keys(out[0])).not.toContain("aiSummary");
    expect(Object.keys(out[0])).not.toContain("aiTags");
    expect(firstScreenRows(CATALOG).map((r) => r.title)).toEqual(["Newest Show", "Older Show"]);
  });
});

describe("the Library's first screen", () => {
  it("control: without it, an empty table before the seed settles shows the skeleton", async () => {
    act(() => { root.render(createElement(LibraryPage)); });
    await settle();
    expect(container.querySelector('[data-testid="library-tuning"]')).not.toBeNull();
    expect(rows()).toEqual([]);
  });

  it("draws the catalog's newest shows instead of the skeleton, and a tap plays one with no id", async () => {
    act(() => {
      root.render(createElement(FirstScreenProvider, { rows: firstScreenRows(CATALOG) }, createElement(LibraryPage)));
    });
    await settle();
    expect(container.querySelector('[data-testid="library-tuning"]')).toBeNull();
    expect(container.querySelector('[data-testid="library-first-screen"]')).not.toBeNull();
    const labels = rows();
    expect(labels[0]).toMatch(/^Newest Show/);
    expect(labels[1]).toMatch(/^Older Show/);
    // Nothing is drawn as playing or selected (no id to match).
    expect(container.querySelector('[aria-selected="true"]')).toBeNull();

    const first = container.querySelector<HTMLElement>('[role="option"]')!;
    act(() => { first.click(); });
    expect(plays).toHaveLength(1);
    expect(plays[0].fileHash).toBe("archive:c:1998-09-10.mp3");
    expect(plays[0].id).toBeUndefined();
    expect(plays[0].sourceUrl).toBe("https://archive.org/download/c/1998-09-10.mp3");
    // Nothing was written to the library.
    expect(await db.episodes.count()).toBe(0);
  });

  it("gives way to the library's own rows the moment they arrive, and the player adopts the real row", async () => {
    act(() => {
      root.render(createElement(FirstScreenProvider, { rows: firstScreenRows(CATALOG) }, createElement(LibraryPage)));
    });
    await settle();
    act(() => { container.querySelector<HTMLElement>('[role="option"]')!.click(); });
    // The layout's handler would put it on the player; stand in for it.
    usePlayerStore.setState({ currentEpisode: plays[0] });

    const id = (await db.episodes.add({
      fileHash: "archive:c:1998-09-10.mp3",
      fileName: "1998-09-10.mp3",
      filePath: "",
      fileSize: 0,
      title: "Real Row",
      airDate: "1998-09-10",
      showType: "coast",
      source: "archive",
      createdAt: 0,
      updatedAt: 0,
    } as Episode)) as number;
    await settle();
    expect(container.querySelector('[data-testid="library-first-screen"]')).toBeNull();
    expect(rows()[0]).toMatch(/^Real Row/);
    expect(usePlayerStore.getState().currentEpisode?.id).toBe(id);
  });
});
