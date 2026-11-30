import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, createElement, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DEFAULT_LIBRARY_STATE, type LibraryIntent, type LibraryUrlState } from "@/lib/library/intents";

/**
 * The Library's state in the address bar, end to end in jsdom's real
 * history: the real LibraryIntentReader and useLibraryUrlState, a page that
 * is plain state. The address a page loads with is taken in and not erased;
 * a discrete change is a push; typing is one replace after a pause; Back
 * (a real popstate) restores the whole state the entry describes.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/library",
  // What Next's router does for native pushState/replaceState: the hook reads
  // the address as it stands at each render.
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const { LibraryIntentReader } = await import("@/components/library/LibraryIntentReader");
const { useLibraryUrlState, SEARCH_URL_DEBOUNCE_MS } = await import("@/hooks/library/useLibraryUrlState");

let root: Root | null = null;
let container: HTMLDivElement;
const probe: { state: LibraryUrlState; set: (patch: Partial<LibraryUrlState>) => void } = {
  state: DEFAULT_LIBRARY_STATE,
  set: () => {},
};

function Page() {
  const [state, setState] = useState<LibraryUrlState>(DEFAULT_LIBRARY_STATE);
  useEffect(() => {
    probe.state = state;
    probe.set = (patch) => setState((s) => ({ ...s, ...patch }));
  });
  const applyFull = useCallback((s: LibraryUrlState) => setState(s), []);
  const url = useLibraryUrlState({ state, applyFull });
  const { noteExternal } = url;
  const onIntent = useCallback((i: LibraryIntent) => {
    noteExternal();
    setState((s) => ({
      ...s,
      ...(i.view ? { view: i.view } : {}),
      ...(i.q ? { q: i.q } : {}),
      ...(i.sort ? { sort: i.sort } : {}),
      ...(i.tab ? { tab: i.tab } : {}),
      ...(i.year ? { year: i.year } : {}),
      ...(i.guest ? { guest: i.guest } : {}),
    }));
  }, [noteExternal]);
  return createElement(LibraryIntentReader, { onIntent, isOwnSearch: url.isOwnSearch, onRead: url.markRead });
}

const sleep = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const qs = () => window.location.search.replace(/^\?/, "");

function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(createElement(Page)));
}

beforeEach(() => {
  window.history.replaceState(null, "", "/library");
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  container?.remove();
});

describe("the Library's state in the address bar", () => {
  it("takes in the address it loaded with, and does not erase it", async () => {
    window.history.replaceState(null, "", "/library?view=dial&year=1997&q=mel");
    const before = window.history.length;
    mount();
    await sleep(0);
    expect(probe.state).toMatchObject({ view: "dial", year: 1997, q: "mel" });
    // Rewritten in its canonical order, as a replace: no new entry.
    expect(qs()).toBe("view=dial&q=mel&year=1997");
    expect(window.history.length).toBe(before);
  });

  it("pushes a discrete change, replaces typing once after a pause, and Back restores the entry's whole state", async () => {
    window.history.replaceState(null, "", "/library?q=mel");
    mount();
    await sleep(0);
    const start = window.history.length;

    act(() => probe.set({ tab: "coast" }));
    await sleep(0);
    expect(qs()).toBe("q=mel&tab=coast");
    expect(window.history.length).toBe(start + 1);

    // Typing: nothing until the pause, then one replace (no new entry).
    act(() => probe.set({ q: "mel h" }));
    await sleep(0);
    expect(qs()).toBe("q=mel&tab=coast");
    act(() => probe.set({ q: "mel ho" }));
    await sleep(SEARCH_URL_DEBOUNCE_MS + 100);
    expect(qs()).toBe("q=mel+ho&tab=coast");
    expect(window.history.length).toBe(start + 1);
    // The reader saw the Library's own write and handed nothing back: what
    // was typed is still what was typed.
    expect(probe.state.q).toBe("mel ho");

    act(() => probe.set({ view: "dial", year: 1994 }));
    await sleep(0);
    expect(qs()).toBe("view=dial&q=mel+ho&tab=coast&year=1994");

    // Back: a real popstate, the whole state of the entry before.
    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(qs()).toBe("q=mel+ho&tab=coast");
    expect(probe.state).toEqual({ ...DEFAULT_LIBRARY_STATE, q: "mel ho", tab: "coast" });

    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(qs()).toBe("q=mel");
    // Control for the restore: the state had moved on, and Back brought the
    // tab back to its default because the entry names none.
    expect(probe.state).toEqual({ ...DEFAULT_LIBRARY_STATE, q: "mel" });
    // Applying an entry is not a change to push.
    expect(window.history.length).toBe(start + 2);

    await act(async () => {
      window.history.forward();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(probe.state).toMatchObject({ tab: "coast", q: "mel ho" });
  });
});
