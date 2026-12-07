import { describe, it, expect, vi, afterEach } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * The phone Library at 375 px (the lead, 2026-12-07): the sort row is one line
 * that scrolls sideways, never a wrap that put "Most played · everyone" on
 * three lines and cut Top rated off; and the search hint fits.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const phone = vi.hoisted(() => ({ on: true }));
vi.mock("@/hooks/useMediaQuery", async (orig) => ({
  ...(await orig<typeof import("@/hooks/useMediaQuery")>()),
  useIsMobile: () => phone.on,
}));

const { SortPresets } = await import("../LibraryFilterBars");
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
  it("the sort row is one line that scrolls sideways, every sort on one line", () => {
    const setSortMode = vi.fn();
    render(createElement(SortPresets, { filters: { sortMode: "played", setSortMode } as never }));
    const row = host.querySelector<HTMLElement>('[data-testid="sort-presets"]')!;
    expect(row.className).toMatch(/\bflex-nowrap\b/);
    expect(row.className).toMatch(/\boverflow-x-auto\b/);
    const buttons = [...row.querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toContain("Top rated · everyone");
    for (const b of buttons) {
      expect(b.className, b.textContent!).toMatch(/\bwhitespace-nowrap\b/);
      expect(b.className, b.textContent!).toMatch(/\bshrink-0\b/);
    }
    expect(buttons.find((b) => b.getAttribute("aria-pressed") === "true")!.textContent).toBe("Most played · everyone");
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
