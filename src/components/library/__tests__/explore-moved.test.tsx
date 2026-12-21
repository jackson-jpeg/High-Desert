import "fake-indexeddb/auto";
import { describe, it, expect, afterEach, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Episode } from "@/db/schema";

/**
 * Smart Playlists and the Topic Index moved from /stats to the Library's
 * Explore (UI plan push 6, batch 3): they are ways into the shows.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: push, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/stats",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/library/SmartPlaylists", () => ({ SmartPlaylists: () => <section data-testid="smart-playlists">Smart Playlists</section> }));
vi.mock("@/components/library/OnThisDay", () => ({ OnThisDay: () => null }));

const { ExploreBand } = await import("../ExploreBand");

const ep = (i: number, aiTags: string[]) =>
  ({ id: i, title: `S${i}`, fileName: `${i}.mp3`, fileHash: `archive:c:${i}.mp3`, aiTags }) as unknown as Episode;
const EPISODES = [ep(1, ["ghosts", "ufos"]), ep(2, ["area 51", "ufos"]), ep(3, ["ufos", "area 51"])];

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  const r = root;
  if (r) act(() => r.unmount());
  host?.remove();
  push.mockClear();
});

function render(expanded: boolean) {
  const h = document.createElement("div");
  document.body.appendChild(h);
  const r = createRoot(h);
  host = h;
  root = r;
  act(() => r.render(<ExploreBand expanded={expanded} onToggle={() => {}} recentlyPlayed={[]} onPlay={() => {}} episodes={EPISODES} />));
  return h;
}

describe("the Library's Explore", () => {
  it("expanded, it shows one view at a time: On this date first, then Smart Playlists or Topics", () => {
    const h = render(true);
    expect(h.querySelector('[data-testid="smart-playlists"]')).toBeNull();
    expect(h.querySelector('[data-testid="topic-index"]')).toBeNull();
    act(() => h.querySelector<HTMLButtonElement>('[data-explore-view="playlists"]')!.click());
    expect(h.querySelector('[data-testid="smart-playlists"]')).not.toBeNull();
    expect(h.querySelector('[data-testid="topic-index"]')).toBeNull();
    act(() => h.querySelector<HTMLButtonElement>('[data-explore-view="topics"]')!.click());
    expect(h.querySelector('[data-testid="smart-playlists"]')).toBeNull();
    const tags = [...h.querySelectorAll<HTMLElement>("[data-tag]")].map((b) => b.dataset.tag);
    expect(tags).toEqual(["ufos", "area 51", "ghosts"]);
    expect(h.querySelector('[data-testid="topic-index"]')!.textContent).toContain("3 tags");
  });

  it("a tag opens the Library's search on it", () => {
    const h = render(true);
    act(() => h.querySelector<HTMLButtonElement>('[data-explore-view="topics"]')!.click());
    act(() => h.querySelector<HTMLButtonElement>('[data-tag="ufos"]')!.click());
    expect(push).toHaveBeenCalledWith(expect.stringContaining("q=tag%3Aufos"));
  });

  it("the views share one short, scrolling area, so the list below keeps its room", () => {
    const h = render(true);
    const area = h.querySelector<HTMLElement>('[data-testid="explore-more"]')!;
    expect(area.className).toContain("md:max-h-[100px]");
    expect(area.className).toContain("overflow-auto");
  });

  it("collapsed, neither draws", () => {
    const h = render(false);
    expect(h.querySelector('[data-testid="topic-index"]')).toBeNull();
    expect(h.querySelector('[data-testid="smart-playlists"]')).toBeNull();
  });

  it("/stats has neither any more, and the Library passes its shows to its one Explore", () => {
    const stats = readFileSync(path.join(process.cwd(), "src/app/[look]/(desktop)/stats/page.tsx"), "utf8");
    expect(stats).not.toContain("<SmartPlaylists");
    expect(stats).not.toContain("Topic Index \\u00B7");
    const library = readFileSync(path.join(process.cwd(), "src/app/[look]/(desktop)/library/page.tsx"), "utf8");
    // One Explore band, under the list, at every width (views plan batch 1): it gets the shows.
    expect(library.match(/<ExploreBand\b/g)).toHaveLength(1);
    expect(library.match(/episodes=\{allEpisodes\}/g)).toHaveLength(1);
  });

  it("in the list (a phone, 2026-12-21), an open view takes its own height: no inner scroll box", () => {
    const h = document.createElement("div");
    document.body.appendChild(h);
    const r = createRoot(h);
    host = h;
    root = r;
    act(() => r.render(<ExploreBand expanded inList below onToggle={() => {}} recentlyPlayed={[]} onPlay={() => {}} episodes={EPISODES} />));
    expect(h.querySelector('[data-testid="explore-band"]')!.getAttribute("data-in-list")).toBe("true");
    expect(h.querySelector('[data-testid="explore-more"]')!.className).not.toMatch(/max-h-|overflow-auto/);
  });

  it("on a phone the Library draws Explore inside the scrolling list, not as a band above the player", () => {
    const page = readFileSync(path.resolve(process.cwd(), "src/app/[look]/(desktop)/library/page.tsx"), "utf8");
    expect(page).toContain("footer={isMobile && showExplore ? explore : undefined}");
    expect(page).toContain("{showExplore && !isMobile && explore}");
    const timeline = readFileSync(path.resolve(process.cwd(), "src/components/library/TimelineView.tsx"), "utf8");
    // The footer sits inside the scroller, after the listbox.
    const scroller = timeline.slice(timeline.indexOf("ref={containerRef}"), timeline.indexOf("{isMobile ? ("));
    expect(scroller).toContain('data-testid="list-footer"');
  });
});

