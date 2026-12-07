import { describe, it, expect, vi, afterEach } from "vitest";
import { act, createElement, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LibraryFacets } from "@/lib/library/facets";

/**
 * The browse-panel toggle says "Filters" (2026-11-30, Jackson): a bare ☰ read
 * as a menu. Its accessible name is that word, so "click Filters" finds it,
 * and it still toggles the panel with aria-pressed saying which.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// The search field picks its hint by breakpoint; jsdom has no matchMedia.
vi.mock("@/hooks/useMediaQuery", () => ({ useIsMobile: () => false, useMediaQuery: () => false }));

const { LibraryToolbar } = await import("@/components/library/LibraryToolbar");

const facets: LibraryFacets = {
  showCounts: new Map(),
  categoryCounts: new Map(),
  seriesCounts: new Map(),
  moodFilters: [],
  topGuests: [],
  topTopics: [],
  searchGuests: [],
  searchCategories: [],
  searchSeries: [],
  searchYears: [],
};

let root: Root | null = null;
let container: HTMLDivElement;

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  container?.remove();
});

function mount(showFacets: boolean, toggleFacets = vi.fn()) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      createElement(LibraryToolbar, {
        searchBarRef: createRef<HTMLInputElement>(),
        search: "",
        setSearch: () => {},
        allEpisodes: [],
        visibleEpisodes: [],
        facets,
        showFacets,
        toggleFacets,
        showFilter: "all",
        onShowTab: () => {},
      }),
    ),
  );
  return toggleFacets;
}

const toggle = () => container.querySelector<HTMLButtonElement>('[data-testid="library-filters-toggle"]');

describe("the Library's Filters button", () => {
  it("reads Filters, is named Filters, and toggles the panel", () => {
    const onToggle = mount(false);
    const btn = toggle()!;
    expect(btn).not.toBeNull();
    expect(btn.textContent?.trim()).toBe("Filters");
    // The name is the visible word (no aria-label overriding it).
    expect(btn.getAttribute("aria-label")).toBeNull();
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    act(() => btn.click());
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("no ☰ glyph is left in the toolbar", () => {
    mount(true);
    expect(container.textContent).not.toContain("☰");
    expect(toggle()!.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the 44 px floor for a phone (min-h-touch), dropped from md up", () => {
    mount(false);
    const cls = toggle()!.className;
    expect(cls).toContain("min-h-touch");
    expect(cls).toContain("md:min-h-0");
  });
});
