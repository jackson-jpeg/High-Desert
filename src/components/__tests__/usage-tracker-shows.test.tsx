import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * /shows and /shows/<year> get their own interface counter (route_daily files
 * them under "other"): the real tracker and the real client, fetch stubbed.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

const { UsageTracker, VIEW_SETTLE_MS, isShowsPage } = await import("@/components/UsageTracker");
const { resetUiCountsForTest } = await import("@/services/stats/ui-client");

let root: Root;
let ui: Record<string, unknown>[];

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  resetUiCountsForTest();
  ui = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (url === "/api/stats/ui") ui.push(JSON.parse(String(init.body)));
      return new Response("{}");
    }),
  );
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function visit(pathname: string) {
  nav.pathname = pathname;
  act(() => root.render(<UsageTracker />));
  act(() => vi.advanceTimersByTime(VIEW_SETTLE_MS));
}

describe("the /shows counter", () => {
  it("counts a view of /shows/<year>, once per page load", () => {
    visit("/shows/1997");
    visit("/shows");
    expect(ui).toEqual([{ event: "shows-page", device: "desktop" }]);
  });

  it("control: other pages send no shows-page", () => {
    visit("/library");
    visit("/show/1992-12-12-area-51");
    expect(ui).toEqual([]);
  });

  it("knows /shows from /show and /showsy", () => {
    expect(isShowsPage("/shows")).toBe(true);
    expect(isShowsPage("/shows/2001")).toBe(true);
    expect(isShowsPage("/show/x")).toBe(false);
    expect(isShowsPage("/showsy")).toBe(false);
  });
});
