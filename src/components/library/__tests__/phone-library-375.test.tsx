import { describe, it, expect, vi, afterEach } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * The phone Library at 375 px (the lead, 2026-12-07): the sorts never wrap onto
 * three lines or cut Top rated off (they are one menu now, beside the show and
 * topic menus, views plan batch 1); and the search hint fits.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const phone = vi.hoisted(() => ({ on: true }));
vi.mock("@/hooks/useMediaQuery", async (orig) => ({
  ...(await orig<typeof import("@/hooks/useMediaQuery")>()),
  useIsMobile: () => phone.on,
}));

const { LibraryToolbar } = await import("../LibraryToolbar");
const { SearchBar, SEARCH_HINT, SEARCH_HINT_PHONE } = await import("../SearchBar");

let root: Root | null = null;
let host: HTMLDivElement;
function render(el: ReturnType<typeof createElement>) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

describe("the phone Library at 375 px", () => {
  it("the show, sort and topic menus share one line, each a 44 px touch target, nothing scrolling sideways", () => {
    // The sort row used to be buttons that scrolled sideways (2026-12-07);
    // the views plan made the sorts one menu in the toolbar (2026-12-17).
    const facets = {
      showCounts: new Map([["all", 3], ["coast", 2], ["dreamland", 1]]),
      categoryCounts: new Map(), seriesCounts: new Map(),
      moodFilters: [{ label: "Notable", kind: "notable" }, { label: "UFOs", kind: "category", category: "UFOs & Aliens" }],
      topGuests: [], topTopics: [], searchGuests: [], searchCategories: [], searchSeries: [], searchYears: [],
    };
    const setSortMode = vi.fn();
    render(createElement(LibraryToolbar, {
      searchBarRef: { current: null }, search: "", setSearch: () => {},
      allEpisodes: [{} as never], visibleEpisodes: [], facets: facets as never,
      showFacets: false, toggleFacets: () => {}, showFilter: "all", onShowTab: () => {},
      sortMode: "played", onSortChange: setSortMode,
      topic: { search: "", categoryFilter: null, favoritesOnly: false },
      topicSetters: { setSearch: () => {}, setCategoryFilter: () => {}, setFavoritesOnly: () => {} },
    }));
    const row = host.querySelector<HTMLElement>('[data-testid="library-menus"]')!;
    // Its own line under the search on a phone, and no sideways scroll.
    expect(row.className).toMatch(/(^|\s)basis-full(\s|$)/);
    expect(row.className).not.toMatch(/overflow-x-auto/);
    const selects = [...row.querySelectorAll("select")];
    expect(selects.map((el) => el.dataset.testid)).toEqual(["library-show-menu", "library-sort-menu", "library-topic-menu"]);
    for (const el of selects) {
      const wrap = el.parentElement!;
      // Each takes its share of the line by its face (flex-auto, 2026-12-21:
      // even thirds cut "Most played" to "Most pl..."), allowed to shrink,
      // never a fixed phone width.
      expect(wrap.className, el.dataset.testid).toMatch(/(^|\s)flex-auto(\s|$)/);
      expect(wrap.className, el.dataset.testid).toMatch(/(^|\s)min-w-0(\s|$)/);
      expect(wrap.className, el.dataset.testid).not.toMatch(/(^|\s)(w-\[|flex-none)/);
      // A phone reads a short face, a 44 px target; the native select covers
      // it, see-through, so the tap still opens the system picker.
      const face = wrap.querySelector<HTMLElement>(`[data-testid="${el.dataset.testid}-face"]`)!;
      expect(face.className, el.dataset.testid).toMatch(/(^|\s)min-h-touch(\s|$)/);
      expect(el.className, el.dataset.testid).toMatch(/max-md:absolute max-md:inset-0 max-md:h-full/);
      expect(face.className).toMatch(/(^|\s)md:hidden(\s|$)/);
      expect(face.textContent!.length, face.textContent!).toBeLessThanOrEqual(14);
      expect(el.className).toMatch(/max-md:opacity-0/);
    }
    expect(row.querySelector('[data-testid="library-sort-menu-face"]')!.textContent).toBe("Most played");
    const sort = selects[1];
    expect(sort.value).toBe("played");
    expect([...sort.options].map((o) => o.textContent)).toContain("Top rated · everyone");
    act(() => {
      sort.value = "rated";
      sort.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(setSortMode).toHaveBeenCalledWith("rated");
  });

  it("a phone gets the short search hint; a desktop keeps the long one", () => {
    phone.on = true;
    const props = { value: "", onChange: () => {}, resultCount: 0, guests: [], categories: [], years: [], series: [] } as never;
    render(createElement(SearchBar, props));
    const hint = host.querySelector("input")!.getAttribute("placeholder")!;
    expect(hint).toBe(SEARCH_HINT_PHONE);
    // About 7 px a character at the body size: it fits the ~230 px a 375 px phone leaves the field.
    expect(hint.length * 7).toBeLessThan(230);
    act(() => root!.unmount());
    host.remove();
    phone.on = false;
    render(createElement(SearchBar, props));
    expect(host.querySelector("input")!.getAttribute("placeholder")).toBe(SEARCH_HINT);
  });
});
