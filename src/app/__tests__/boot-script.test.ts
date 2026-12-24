import { DESKTOP_QUERY } from "@/hooks/useMediaQuery";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BOOT_SCRIPT } from "../boot-script";

/**
 * Executes the exact string the root layout inlines, against a jsdom copy of
 * the boot screen's markup. A test that re-implemented dismiss() would agree
 * with itself (docs/disconnected-checks.md).
 *
 * The bug: dismiss() faded #app-loading to opacity 0 but left it hit-testable
 * until display:none 400ms later, so a tap on the visibly-revealed page landed
 * on the overlay and was lost.
 */

function mountBootScreen() {
  document.body.innerHTML = `
    <div id="app-loading">
      <div id="boot-container" style="display:none"><div data-boot="0"></div></div>
      <div id="quick-splash" style="display:none"></div>
    </div>`;
  return document.getElementById("app-loading") as HTMLElement;
}

/** What React's first commit does: an element carrying data-hydrated appears. */
function hydrate() {
  const el = document.createElement("div");
  el.setAttribute("data-hydrated", "");
  document.body.appendChild(el);
}

function runBootScript() {
  new Function(BOOT_SCRIPT)();
}

describe("boot screen dismissal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("stops intercepting pointers the moment the fade starts (input dismiss)", () => {
    const el = mountBootScreen();
    runBootScript();
    expect(el.style.pointerEvents).toBe("");

    window.dispatchEvent(new Event("keydown"));

    expect(el.style.opacity).toBe("0");
    expect(el.style.pointerEvents).toBe("none");
    // Still in the tree for the fade: this is exactly the window a tap was lost in.
    expect(el.style.display).not.toBe("none");

    vi.advanceTimersByTime(400);
    expect(el.style.display).toBe("none");
  });

  it("a desktop's first visit gets the boot sequence, held after the app is up", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === DESKTOP_QUERY }));
    try {
      const el = mountBootScreen();
      runBootScript();
      expect(document.getElementById("boot-container")!.style.display).toBe("flex");
      hydrate();
      await Promise.resolve(); // the MutationObserver's callback
      vi.advanceTimersByTime(0);
      expect(el.style.opacity).not.toBe("0");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("a phone's first visit gets the quick splash, gone as soon as the app is up", async () => {
    // Narrower than 768px, and no reduced-motion preference: every query is false.
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    // On the station: the welcome page itself is the case below.
    history.replaceState(null, "", "/live");
    try {
      const el = mountBootScreen();
      runBootScript();
      expect(document.getElementById("boot-container")!.style.display).toBe("none");
      expect(document.getElementById("quick-splash")!.style.display).toBe("block");
      hydrate();
      await Promise.resolve(); // the MutationObserver's callback
      vi.advanceTimersByTime(0);
      expect(el.style.opacity).toBe("0");
      expect(el.style.pointerEvents).toBe("none");
    } finally {
      vi.unstubAllGlobals();
      history.replaceState(null, "", "/");
    }
  });

  // 2026-12-24, the lead: a link to a phone showed Loading, then the welcome
  // window's "Redirecting", then the station. jsdom cannot navigate, so the
  // leaving is seen as the script stopping before it draws anything.
  it("a phone's first visit to the welcome page leaves for the station before drawing anything", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    try {
      mountBootScreen();
      runBootScript();
      expect(localStorage.getItem("hd-visited")).toBe("1");
      expect(document.getElementById("quick-splash")!.style.display).toBe("none");
      expect(localStorage.getItem("hd-booted")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("a phone back on the welcome page, and a desktop's first visit, stay on it (control)", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    try {
      localStorage.setItem("hd-visited", "1");
      mountBootScreen();
      runBootScript();
      expect(document.getElementById("quick-splash")!.style.display).toBe("block");
    } finally {
      vi.unstubAllGlobals();
    }
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === DESKTOP_QUERY }));
    try {
      mountBootScreen();
      runBootScript();
      expect(localStorage.getItem("hd-visited")).toBeNull();
      expect(document.getElementById("boot-container")!.style.display).toBe("flex");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("stops intercepting pointers the moment the fade starts (timed dismiss)", () => {
    const el = mountBootScreen();
    runBootScript();

    vi.advanceTimersByTime(6000);

    expect(el.style.opacity).toBe("0");
    expect(el.style.pointerEvents).toBe("none");
    expect(el.style.display).not.toBe("none");
  });

  it("later in the same session: no boot sequence and no splash (2026-11-30)", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === DESKTOP_QUERY }));
    try {
      mountBootScreen();
      runBootScript();
      expect(document.getElementById("boot-container")!.style.display).toBe("flex");
      // The next page load in this tab: hd-booted cleared to prove it is the session that decides.
      localStorage.clear();
      mountBootScreen();
      runBootScript();
      expect(document.getElementById("boot-container")!.style.display).toBe("none");
      expect(document.getElementById("quick-splash")!.style.display).toBe("none");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("counts a visitor who leaves while the boot screen is up, once, and not after it is gone", () => {
    // Earlier cases ran the script too, each leaving a once-only pagehide
    // listener: fire them now, with no sendBeacon, so only this case's counts.
    Object.defineProperty(navigator, "sendBeacon", { value: undefined, configurable: true });
    window.dispatchEvent(new Event("pagehide"));
    const beacon = vi.fn(() => true);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === DESKTOP_QUERY }));
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
    try {
      mountBootScreen();
      runBootScript();
      expect((window as unknown as { __hdBootShown?: boolean }).__hdBootShown).toBe(true);
      window.dispatchEvent(new Event("pagehide"));
      expect(beacon).toHaveBeenCalledTimes(1);
      expect((beacon.mock.calls[0] as unknown[])[0]).toBe("/api/stats/ui");

      // Control: the boot screen was dismissed before the page went.
      beacon.mockClear();
      sessionStorage.clear();
      localStorage.clear();
      mountBootScreen();
      runBootScript();
      window.dispatchEvent(new Event("keydown"));
      window.dispatchEvent(new Event("pagehide"));
      expect(beacon).not.toHaveBeenCalled();

      // Kept out: a not-counted browser sends nothing.
      sessionStorage.clear();
      localStorage.clear();
      localStorage.setItem("hd-not-counted", "1");
      mountBootScreen();
      runBootScript();
      window.dispatchEvent(new Event("pagehide"));
      expect(beacon).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(navigator, "sendBeacon");
    }
  });
});
