import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * The Request Line in Night's More menu on a phone (2026-10-14,
 * docs/request-line.md): one tap from anywhere to tonight's picks, at the
 * top under Quick Actions, where a phone sees it without scrolling the sheet
 * (under Navigate it sat below eight sort options).
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn();
const router = { push, replace: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/live",
}));

const { MobileMenuSheet } = await import("@/components/mobile/MobileMenuSheet");
const { uiSoundsOn, setUiSounds } = await import("@/audio/ui-sounds");

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  push.mockReset();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("More > Request Line", () => {
  it("is at the top, under Quick Actions, and goes to /request-line", async () => {
    act(() => root.render(createElement(MobileMenuSheet, { open: true, onClose: () => {}, isAdmin: false, onAbout: () => {} })));
    const item = host.querySelector<HTMLButtonElement>('[data-testid="more-request-line"]');
    expect(item?.textContent).toContain("Request Line");
    // Above Navigate (the sorts left More on 2026-12-22: the Library's menu is the one sort control).
    const all = Array.from(host.querySelectorAll("button, span")).map((el) => el.textContent?.trim());
    expect(all.indexOf("Quick Actions")).toBeGreaterThan(-1);
    expect(all.indexOf("Quick Actions")).toBeLessThan(all.indexOf("Request Line"));
    expect(all.indexOf("Request Line")).toBeLessThan(all.indexOf("Navigate"));
    expect(all).not.toContain("Sort Episodes");
    act(() => item!.click());
    expect(push).toHaveBeenCalledWith("/request-line");
  });
});

describe("More > Sounds (docs/UI-PLAN.md)", () => {
  const sheet = () => createElement(MobileMenuSheet, { open: true, onClose: () => {}, isAdmin: false, onAbout: () => {} });
  afterEach(() => {
    vi.unstubAllGlobals();
    setUiSounds(false);
  });

  it("where Web Audio exists, the switch is drawn and turns the sounds on and off", () => {
    vi.stubGlobal("AudioContext", function AudioContext() {});
    act(() => root.render(sheet()));
    const sw = host.querySelector<HTMLButtonElement>('[data-testid="more-sounds"]');
    expect(sw?.textContent).toContain("Sounds");
    expect(sw?.getAttribute("aria-pressed")).toBe("false");
    act(() => sw!.click());
    expect(uiSoundsOn()).toBe(true);
    expect(host.querySelector('[data-testid="more-sounds"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("control: without Web Audio there is no switch to offer", () => {
    vi.stubGlobal("AudioContext", undefined);
    act(() => root.render(sheet()));
    expect(host.querySelector('[data-testid="more-sounds"]')).toBeNull();
  });
});
