import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * The Win98 taskbar on a phone: Radio's old place is the Phone Lines, between
 * Live and Stats, and it goes to /live?lines=1 (src/lib/live/phone-lines.ts).
 * A desktop has them too since 2026-11-30 (Jackson: on every route).
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn();
const mobile = vi.hoisted(() => ({ value: true }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/live" }));
vi.mock("@/hooks/useMediaQuery", () => ({ useIsMobile: () => mobile.value, useMediaQuery: () => mobile.value }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

const { Taskbar } = await import("../Taskbar");

let root: Root;
let container: HTMLDivElement;

function mount() {
  act(() =>
    root.render(
      createElement(Taskbar, {
        isAdmin: false,
        presence: { online: 3, listening: 1, poll: 0 },
        onAbout: vi.fn(),
        onShortcuts: vi.fn(),
        onSettings: vi.fn(),
        onDisplay: vi.fn(),
      }),
    ),
  );
}

const tasks = () =>
  [...container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Places"] button')].map((b) => b.textContent);

beforeEach(() => {
  push.mockClear();
  mobile.value = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the Win98 taskbar on a phone", () => {
  it("has the Phone Lines where Radio was, and it opens them", () => {
    mount();
    expect(tasks()).toEqual(["Library", "Live", "Phone Lines", "Stats"]);
    const lines = container.querySelector<HTMLButtonElement>('[data-testid="w98-task-phone-lines"]')!;
    // One line under its icon, never "Phone L…" or two lines, and a 44 px target.
    // Every place is as wide as its word: equal quarters of 375 px truncated
    // Library and wrapped Phone Lines (the lead, 2026-12-07).
    expect(lines.className).toMatch(/\bmin-h-touch\b/);
    for (const b of container.querySelectorAll<HTMLButtonElement>('[data-testid^="w98-task-"]')) {
      expect(b.className, b.dataset.testid).toMatch(/\bwhitespace-nowrap\b/);
      expect(b.className, b.dataset.testid).toMatch(/\bflex-auto\b/);
      expect(b.className, b.dataset.testid).not.toMatch(/\b(truncate|flex-1|whitespace-normal)\b/);
      expect(b.querySelector("span")!.className, b.dataset.testid).not.toMatch(/\btruncate\b/);
    }
    // Slimmer, with icons (views plan batch 3, 2026-12-17): every place draws
    // its icon over its word, in a bar of --hd-phone-bar, the one figure the
    // mini player sits on (phone-bar.test.ts holds the CSS to it).
    const bar = container.querySelector<HTMLElement>('[data-testid="w98-taskbar"]')!;
    // Less the slot's 1 px top edge (look-win98.css), so the whole bar is that figure.
    expect(bar.className).toContain("h-[calc(var(--hd-phone-bar)-1px)]");
    for (const b of container.querySelectorAll<HTMLButtonElement>('[data-testid^="w98-task-"]')) {
      const icon = b.querySelector("svg[data-icon]");
      expect(icon, b.dataset.testid).not.toBeNull();
      expect(b.firstElementChild, b.dataset.testid).toBe(icon);
      expect(b.className, b.dataset.testid).toMatch(/\bflex-col\b/);
    }
    // On /live, Live is the current place; the lines are not a place of their own.
    expect(lines.getAttribute("aria-current")).toBeNull();
    act(() => lines.click());
    expect(push).toHaveBeenCalledWith("/live?lines=1");
  });

  it("a desktop has the Phone Lines too, and they open the call box", () => {
    mobile.value = false;
    mount();
    expect(tasks()).toEqual(["Library", "Live", "Phone Lines", "Stats"]);
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="w98-task-phone-lines"]')!.click());
    expect(push).toHaveBeenCalledWith("/live?lines=1");
  });

  it("the Start menu's Phone Lines goes to the same place", () => {
    mount();
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="w98-start"]')!.click());
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="w98-start-phone-lines"]')!.click());
    expect(push).toHaveBeenCalledWith("/live?lines=1");
  });
});
