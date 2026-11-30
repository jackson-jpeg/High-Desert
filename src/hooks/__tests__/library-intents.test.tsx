import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, createElement, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Episode } from "@/db/schema";
import type { LibraryIntent } from "@/lib/library/intents";

/**
 * The library's side of HD-013: reading an intent from the URL, applying it
 * once the data it needs exists, and owning `/`, Ctrl/Cmd+F and Q only while
 * the library is mounted. These mount the real reader and hooks; only the
 * router is a fake.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let search = "";
const replaceState = vi.spyOn(window.history, "replaceState");
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/library",
  useSearchParams: () => new URLSearchParams(search),
}));

const { LibraryIntentReader } = await import("@/components/library/LibraryIntentReader");
const { useLibraryIntents } = await import("@/hooks/library/useLibraryIntents");
const { useLibrarySearchShortcuts } = await import("@/hooks/library/useLibrarySearchShortcuts");

let root: Root | null = null;
let container: HTMLDivElement;

function render(node: React.ReactNode) {
  if (!root) {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  }
  act(() => root!.render(node));
}

beforeEach(() => {
  vi.clearAllMocks();
  replaceState.mockImplementation(() => {});
  search = "";
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  container?.remove();
});

const ep = (id: number, showType: Episode["showType"] = "coast") =>
  ({ id, title: `Show ${id}`, fileName: `${id}.mp3`, fileHash: `archive:x:${id}.mp3`, showType } as Episode);

describe("LibraryIntentReader", () => {
  it("hands over the intent and clears the one-shot from the URL, without a history entry; the state stays", () => {
    const onIntent = vi.fn();
    search = "shuffle=coast&sort=played";
    render(createElement(LibraryIntentReader, { onIntent }));
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith({ shuffle: "coast", sort: "played" } satisfies LibraryIntent);
    // The sort is state (shareable, src/lib/library/intents.ts); the shuffle is not.
    expect(replaceState).toHaveBeenCalledWith(null, "", "/library?sort=played");
  });

  it("leaves a state-only address in place and hands its state over", () => {
    const onIntent = vi.fn();
    search = "view=dial&year=1997&q=mel";
    render(createElement(LibraryIntentReader, { onIntent }));
    expect(onIntent).toHaveBeenCalledWith({ view: "dial", year: 1997, q: "mel" } satisfies LibraryIntent);
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("does not hand back the Library's own write, and says once that it has read the address", () => {
    const onIntent = vi.fn();
    const onRead = vi.fn();
    const own = new Set(["tab=coast"]);
    const isOwnSearch = (s: string) => own.has(s);
    search = "";
    render(createElement(LibraryIntentReader, { onIntent, onRead, isOwnSearch }));
    expect(onRead).toHaveBeenCalledTimes(1);
    search = "tab=coast";
    render(createElement(LibraryIntentReader, { onIntent, onRead, isOwnSearch }));
    expect(onIntent).not.toHaveBeenCalled();
    // Control: an address the Library did not write is handed over.
    search = "tab=dreamland";
    render(createElement(LibraryIntentReader, { onIntent, onRead, isOwnSearch }));
    expect(onIntent).toHaveBeenCalledWith({ tab: "dreamland" } satisfies LibraryIntent);
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it("clears an invalid intent without acting on it", () => {
    const onIntent = vi.fn();
    search = "shuffle=everything";
    render(createElement(LibraryIntentReader, { onIntent }));
    expect(onIntent).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledWith(null, "", "/library");
  });

  it("leaves a URL with no intent alone", () => {
    const onIntent = vi.fn();
    search = "viewer";
    render(createElement(LibraryIntentReader, { onIntent }));
    expect(onIntent).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("acts once under StrictMode's double effect, and again when the same intent comes back", () => {
    const onIntent = vi.fn();
    search = "shuffle=dreamland";
    render(createElement(StrictMode, null, createElement(LibraryIntentReader, { onIntent })));
    expect(onIntent).toHaveBeenCalledTimes(1);
    // The replace lands: the params are gone.
    search = "";
    render(createElement(StrictMode, null, createElement(LibraryIntentReader, { onIntent })));
    expect(onIntent).toHaveBeenCalledTimes(1);
    // A second "Shuffle Dreamland" from the menu, on an already-mounted library.
    search = "shuffle=dreamland";
    render(createElement(StrictMode, null, createElement(LibraryIntentReader, { onIntent })));
    expect(onIntent).toHaveBeenCalledTimes(2);
  });
});

type IntentsProps = Parameters<typeof useLibraryIntents>[0];

function mountIntents(initial: Partial<IntentsProps> = {}) {
  let api: ReturnType<typeof useLibraryIntents> | null = null;
  const props: IntentsProps = {
    allEpisodes: undefined,
    visibleEpisodes: [],
    seedSettled: false,
    currentEpisodeId: undefined,
    setSortMode: vi.fn(),
    setSearch: vi.fn(),
    setSelectedEpisode: vi.fn(),
    setFocusedIndex: vi.fn(),
    onShuffle: vi.fn(),
    ...initial,
  };
  const capture = (a: ReturnType<typeof useLibraryIntents>) => { api = a; };
  function Probe({ onApi, ...p }: IntentsProps & { onApi: typeof capture }) {
    onApi(useLibraryIntents(p));
    return null;
  }
  const update = (next: Partial<IntentsProps>) => {
    Object.assign(props, next);
    render(createElement(Probe, { ...props, onApi: capture }));
  };
  update({});
  return { props, update, apply: (i: LibraryIntent) => act(() => api!.applyIntent(i)), api: () => api! };
}

describe("useLibraryIntents", () => {
  it("applies sort and search at once, and deselects for a search", () => {
    const m = mountIntents();
    m.apply({ sort: "guest", q: "tag:ufo" });
    expect(m.props.setSortMode).toHaveBeenCalledWith("guest");
    expect(m.props.setSearch).toHaveBeenCalledWith("tag:ufo");
    expect(m.props.setSelectedEpisode).toHaveBeenCalledWith(null);
    expect(m.props.onShuffle).not.toHaveBeenCalled();
  });

  it("holds a shuffle until the catalog has loaded, then shuffles exactly once", () => {
    const m = mountIntents();
    m.apply({ shuffle: "coast" });
    expect(m.props.onShuffle).not.toHaveBeenCalled();
    // Live query resolved, but seeding has not: an empty table is ambiguous.
    m.update({ allEpisodes: [] });
    expect(m.props.onShuffle).not.toHaveBeenCalled();
    const all = [ep(1), ep(2, "dreamland")];
    m.update({ allEpisodes: all, visibleEpisodes: all });
    expect(m.props.onShuffle).toHaveBeenCalledTimes(1);
    expect(m.props.onShuffle).toHaveBeenCalledWith("coast");
    m.update({ allEpisodes: [...all], seedSettled: true });
    expect(m.props.onShuffle).toHaveBeenCalledTimes(1);
  });

  it("lets a shuffle on an empty, settled library answer rather than wait forever", () => {
    const m = mountIntents({ allEpisodes: [] });
    m.apply({ shuffle: "all" });
    expect(m.props.onShuffle).not.toHaveBeenCalled();
    m.update({ seedSettled: true });
    expect(m.props.onShuffle).toHaveBeenCalledWith("all");
  });

  it("scrolls to the playing show once the list has rows, and selects it", () => {
    const list = [ep(1), ep(2), ep(3)];
    const m = mountIntents({ currentEpisodeId: 3 });
    m.apply({ scroll: "current" });
    expect(m.props.setFocusedIndex).not.toHaveBeenCalled();
    m.update({ allEpisodes: list, visibleEpisodes: list });
    expect(m.props.setSelectedEpisode).toHaveBeenCalledWith(list[2]);
    expect(m.props.setFocusedIndex).toHaveBeenCalledWith(2);
    m.update({ visibleEpisodes: [...list] });
    expect(m.props.setFocusedIndex).toHaveBeenCalledTimes(1);
  });

  describe("a show (?show=<communityKey>, from a show page)", () => {
    const show = (id: number) =>
      ({
        id,
        title: `Coast to Coast AM - Show ${id}`,
        fileName: `1999-01-0${id} - Show ${id}.mp3`,
        fileHash: `archive:coll:1999-01-0${id} - Show ${id}.mp3`,
        archiveIdentifier: "coll",
        showType: "coast",
      }) as Episode;
    const KEY_2 = "coll--1999-01-02_-_Show_2";

    it("waits for the library, then selects the show and brings its row into view, once", () => {
      const list = [show(1), show(2), show(3)];
      const m = mountIntents();
      m.apply({ show: KEY_2 });
      expect(m.props.setSelectedEpisode).not.toHaveBeenCalled();
      m.update({ allEpisodes: list, visibleEpisodes: list });
      expect(m.props.setSelectedEpisode).toHaveBeenCalledWith(list[1]);
      expect(m.props.setFocusedIndex).toHaveBeenCalledWith(1);
      m.update({ visibleEpisodes: [...list], seedSettled: true });
      expect(m.props.setSelectedEpisode).toHaveBeenCalledTimes(1);
    });

    it("selects it even when a filter hides its row", () => {
      const list = [show(1), show(2)];
      const m = mountIntents();
      m.apply({ show: KEY_2 });
      m.update({ allEpisodes: list, visibleEpisodes: [list[0]] });
      expect(m.props.setSelectedEpisode).toHaveBeenCalledWith(list[1]);
      expect(m.props.setFocusedIndex).not.toHaveBeenCalled();
    });

    it("a moment: once the show is here, its next start is asked to begin at t, and it plays", async () => {
      const { peekRequestedStart, resetRequestedStartForTests } = await import("@/audio/requested-start");
      const { onHdEvent } = await import("@/lib/events");
      resetRequestedStartForTests();
      const played: Episode[] = [];
      const off = onHdEvent("play-episode", (e) => played.push(e as Episode));
      const list = [show(1), show(2)];
      const m = mountIntents();
      m.apply({ show: KEY_2, t: 5025 });
      expect(played).toEqual([]);
      m.update({ allEpisodes: list, visibleEpisodes: list });
      expect(m.props.setSelectedEpisode).toHaveBeenCalledWith(list[1]);
      expect(peekRequestedStart()).toEqual({ fileHash: list[1].fileHash, at: 5025 });
      expect(played).toEqual([list[1]]);
      // A plain show intent afterwards starts nothing.
      m.apply({ show: KEY_2 });
      m.update({ visibleEpisodes: [...list] });
      expect(played).toHaveLength(1);
      off();
      resetRequestedStartForTests();
    });

    it("a first visit: the seed settles before its rows arrive, and the show is still found", async () => {
      const { toast } = await import("@/stores/toast-store");
      const error = vi.spyOn(toast, "error").mockImplementation(() => {});
      const m = mountIntents({ allEpisodes: [], visibleEpisodes: [] });
      m.apply({ show: KEY_2 });
      m.update({ seedSettled: true });
      expect(error).not.toHaveBeenCalled();
      const list = [show(1), show(2)];
      m.update({ allEpisodes: list, visibleEpisodes: list });
      expect(m.props.setSelectedEpisode).toHaveBeenCalledWith(list[1]);
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
    });

    it("keeps waiting while seeding may still bring it, then says it is not here", async () => {
      const { toast } = await import("@/stores/toast-store");
      const error = vi.spyOn(toast, "error").mockImplementation(() => {});
      const m = mountIntents({ allEpisodes: [show(1)], visibleEpisodes: [show(1)] });
      m.apply({ show: KEY_2 });
      expect(error).not.toHaveBeenCalled();
      m.update({ seedSettled: true });
      expect(error).toHaveBeenCalledTimes(1);
      expect(m.props.setSelectedEpisode).not.toHaveBeenCalled();
      m.update({ allEpisodes: [show(1)] });
      expect(error).toHaveBeenCalledTimes(1);
      error.mockRestore();
    });
  });

  describe("resume (?resume=<communityKey>, the welcome page's Continue listening)", () => {
    const show = (id: number) =>
      ({
        id,
        title: `Coast to Coast AM - Show ${id}`,
        fileName: `1999-01-0${id} - Show ${id}.mp3`,
        fileHash: `archive:coll:1999-01-0${id} - Show ${id}.mp3`,
        archiveIdentifier: "coll",
        showType: "coast",
      }) as Episode;
    const KEY_2 = "coll--1999-01-02_-_Show_2";

    it("waits for the library, then plays that show through the library's play, once", () => {
      const onPlay = vi.fn();
      const list = [show(1), show(2), show(3)];
      const m = mountIntents({ onPlay });
      m.apply({ resume: KEY_2 });
      expect(onPlay).not.toHaveBeenCalled();
      m.update({ allEpisodes: list, visibleEpisodes: list });
      expect(onPlay).toHaveBeenCalledTimes(1);
      expect(onPlay).toHaveBeenCalledWith(list[1]);
      // Not selected and not a shuffle: only started.
      expect(m.props.setSelectedEpisode).not.toHaveBeenCalled();
      m.update({ visibleEpisodes: [...list], seedSettled: true });
      expect(onPlay).toHaveBeenCalledTimes(1);
    });

    it("says so when the show is not in this library once seeding has settled", async () => {
      const { toast } = await import("@/stores/toast-store");
      const error = vi.spyOn(toast, "error").mockImplementation(() => {});
      const onPlay = vi.fn();
      const m = mountIntents({ onPlay, allEpisodes: [show(1)], visibleEpisodes: [show(1)] });
      m.apply({ resume: KEY_2 });
      // Seeding may still bring it: no verdict yet, and the intent is kept.
      expect(error).not.toHaveBeenCalled();
      m.update({ seedSettled: true });
      expect(error).toHaveBeenCalledTimes(1);
      expect(onPlay).not.toHaveBeenCalled();
      error.mockRestore();
    });
  });

  it("scrollToCurrent is callable directly (the floating now-playing button)", () => {
    const list = [ep(1), ep(2)];
    const m = mountIntents({ allEpisodes: list, visibleEpisodes: list, currentEpisodeId: 2 });
    act(() => m.api().scrollToCurrent());
    expect(m.props.setFocusedIndex).toHaveBeenCalledWith(1);
  });
});

describe("useLibrarySearchShortcuts", () => {
  function mountShortcuts() {
    const focusSearch = vi.fn();
    const queueSelected = vi.fn();
    function Probe() {
      useLibrarySearchShortcuts({ focusSearch, queueSelected });
      return null;
    }
    render(createElement(Probe));
    return { focusSearch, queueSelected };
  }

  const press = (init: KeyboardEventInit, target: EventTarget = document.body) => {
    const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(e);
    return e;
  };

  it("/ and Ctrl/Cmd+F focus the search box, Q queues the selection", () => {
    const s = mountShortcuts();
    expect(press({ code: "Slash", key: "/" }).defaultPrevented).toBe(true);
    expect(press({ code: "KeyF", key: "f", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(press({ code: "KeyF", key: "f", metaKey: true }).defaultPrevented).toBe(true);
    expect(s.focusSearch).toHaveBeenCalledTimes(3);
    expect(press({ code: "KeyQ", key: "q" }).defaultPrevented).toBe(true);
    expect(s.queueSelected).toHaveBeenCalledTimes(1);
  });

  it("leaves ? , a bare F and keys typed into a field alone", () => {
    const s = mountShortcuts();
    expect(press({ code: "Slash", key: "?", shiftKey: true }).defaultPrevented).toBe(false);
    expect(press({ code: "KeyF", key: "f" }).defaultPrevented).toBe(false);
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(press({ code: "KeyF", key: "f", ctrlKey: true }, input).defaultPrevented).toBe(false);
    expect(press({ code: "KeyQ", key: "q" }, input).defaultPrevented).toBe(false);
    input.remove();
    expect(s.focusSearch).not.toHaveBeenCalled();
    expect(s.queueSelected).not.toHaveBeenCalled();
  });

  it("defers to whatever owns the key: buttons, dialogs, menus, contenteditable — not the list's rows", () => {
    const s = mountShortcuts();
    const host = document.createElement("div");
    host.innerHTML =
      '<button id="b">x</button>' +
      '<div role="dialog"><span id="in-dialog" tabindex="0">d</span></div>' +
      '<div role="menu"><span id="in-menu" role="menuitem" tabindex="0">m</span></div>' +
      '<div id="ce" contenteditable="true">e</div>' +
      '<div role="listbox"><div id="row" role="option" tabindex="-1">r</div></div>';
    document.body.appendChild(host);
    const el = (id: string) => host.querySelector(`#${id}`)!;
    for (const id of ["b", "in-dialog", "in-menu", "ce"]) {
      expect(press({ code: "Slash", key: "/" }, el(id)).defaultPrevented, id).toBe(false);
      expect(press({ code: "KeyQ", key: "q" }, el(id)).defaultPrevented, id).toBe(false);
    }
    expect(s.focusSearch).not.toHaveBeenCalled();
    expect(s.queueSelected).not.toHaveBeenCalled();
    // A focused row is the library's own: Q queues it.
    expect(press({ code: "KeyQ", key: "q" }, el("row")).defaultPrevented).toBe(true);
    expect(s.queueSelected).toHaveBeenCalledTimes(1);
    host.remove();
  });

  it("gives the browser its find back once the library unmounts (HD-013)", () => {
    const s = mountShortcuts();
    act(() => root!.unmount());
    root = null;
    expect(press({ code: "KeyF", key: "f", ctrlKey: true }).defaultPrevented).toBe(false);
    expect(press({ code: "Slash", key: "/" }).defaultPrevented).toBe(false);
    expect(s.focusSearch).not.toHaveBeenCalled();
  });
});
