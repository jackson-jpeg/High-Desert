import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Episode } from "@/db/schema";
import { EpisodeCard, EPISODE_GRID_COLS } from "@/components/library/EpisodeCard";
import { YearNavigator } from "@/components/library/YearNavigator";
import { LookProvider } from "@/hooks/useLook";

/**
 * The Library rebuilt around the list (views plan batch 1, Jackson
 * 2026-11-30): the list right under the toolbar, no "On the air now" window
 * above it, no Size column, the show's full name, the plays rail labelled.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const src = path.resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(path.join(src, p), "utf8");

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const ep = {
  id: 7,
  fileHash: "archive:coll:7.mp3",
  fileName: "7.mp3",
  archiveIdentifier: "coll",
  title: "Coast to Coast AM - Area 51",
  airDate: "1996-11-02",
  guestName: "Bob Lazar",
  showType: "coast",
  duration: 3 * 3600,
  fileSize: 190_000_000,
  playCount: 0,
} as unknown as Episode;

describe("the Library page's order", () => {
  const page = read("app/[look]/(desktop)/library/page.tsx");
  const at = (s: string) => page.indexOf(s);

  it("puts the list right under the toolbar: Tonight's request and Explore come after it", () => {
    const toolbar = at("<LibraryToolbar");
    const list = at("<TimelineView\n              episodes={visibleEpisodes}");
    expect(toolbar).toBeGreaterThan(0);
    expect(list).toBeGreaterThan(toolbar);
    const request = at("<LibraryRequestLine />");
    // Explore is built once and drawn after the list: under it on a desktop,
    // as the list's last section on a phone (2026-12-21).
    const explore = at("{showExplore && !isMobile && explore}");
    expect(request, "Tonight's request is still in the Library").toBeGreaterThan(list);
    expect(explore, "Explore is still in the Library").toBeGreaterThan(list);
    expect(page).toContain("footer={isMobile && showExplore ? explore : undefined}");
    // One Explore, for every width (it used to be above the list on a desktop).
    expect(page.split("<ExploreBand").length - 1).toBe(1);
  });

  it("opens with Explore closed at every width, so it never takes the list's room", () => {
    const panels = read("hooks/library/useLibraryPanels.ts");
    const firstVisit = panels.slice(panels.indexOf('getPreference("explore-collapsed")'));
    expect(firstVisit).toMatch(/if \(val === null \|\| val === undefined\) \{\s*setDiscoveryOpen\(false\);/);
  });

  it("has no On the air now window over the list (the player bar offers the station)", () => {
    expect(page).not.toMatch(/StationWelcome/);
  });

  it("gives the toolbar the sort and topics, the list's own state", () => {
    expect(page).toContain("sortMode={dialMode ? undefined : sortMode}");
    expect(page).toContain("onSortChange={filters.setSortMode}");
    expect(page).toContain("topic={filters}");
    expect(page).toContain("topicSetters={filters}");
  });
});

describe("the desktop row", () => {
  it("has no Size column, in the header or the row", () => {
    expect(read("components/library/TimelineView.tsx")).not.toMatch(/>Size</);
    act(() => root.render(createElement(LookProvider, { look: "night" }, createElement(EpisodeCard, { episode: ep, onClick: () => {} }) as ReactNode)));
    const row = host.querySelector<HTMLElement>('[role="option"]')!;
    expect(row.textContent).not.toMatch(/\d+(\.\d+)?\s?MB/);
    // Eight tracks at lg: date, title, guest, category, show, length, metric, star.
    const lg = EPISODE_GRID_COLS.split(" ").find((c) => c.startsWith("lg:"))!;
    expect(lg.slice(lg.indexOf("[") + 1, lg.lastIndexOf("]")).split("_")).toHaveLength(8);
  });

  it("names the show in full, in a column wide enough for Coast to Coast AM", () => {
    act(() => root.render(createElement(LookProvider, { look: "win98" }, createElement(EpisodeCard, { episode: ep, onClick: () => {} }) as ReactNode)));
    const show = host.querySelector<HTMLElement>('[data-col="show"]')!;
    expect(show.textContent).toBe("Coast to Coast AM");
    expect(show.className).not.toMatch(/\btruncate\b/);
    // The show track, at md and at lg: 17 characters of 11 px type need about 100 px.
    for (const cols of EPISODE_GRID_COLS.split(" ").filter(Boolean)) {
      const tracks = cols.slice(cols.indexOf("[") + 1, cols.lastIndexOf("]")).split("_");
      const showTrack = tracks[tracks.length - 3 - (cols.startsWith("lg:") ? 1 : 0)];
      expect(parseInt(showTrack, 10), cols).toBeGreaterThanOrEqual(110);
    }
  });
});

describe("the rail", () => {
  it("says what its entries are above them", () => {
    const groups = [
      { key: "100+", label: "100+", title: "100+ plays by listeners", firstIndex: 0, count: 3 },
      { key: "50-99", label: "50–99", title: "50–99 plays by listeners", firstIndex: 3, count: 9 },
    ];
    act(() => root.render(createElement(YearNavigator, { groups, activeIndex: 0, onSelect: () => {}, heading: "Plays" })));
    const rail = host.querySelector<HTMLElement>('[data-testid="year-rail"]')!;
    expect(rail.querySelector('[data-testid="year-rail-heading"]')!.textContent).toBe("Plays");
    expect(rail.getAttribute("aria-label")).toBe("Jump to, by plays");
    // The heading is not an entry.
    expect(rail.querySelectorAll("button")).toHaveLength(2);
  });

  it("is given its heading by the list", () => {
    expect(read("components/library/TimelineView.tsx")).toContain("heading={railHeading(sortMode, seriesFilter ?? null)}");
  });
});
