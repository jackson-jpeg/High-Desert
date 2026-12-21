import { describe, it, expect, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { YearTabs } from "@/components/radio/YearTabs";

/**
 * The dial's year strip on a phone (2026-12-21): wider than the screen, so it
 * keeps the tuned year in the middle and fades at its edges rather than
 * reading as a row cut at the right. The arc meter is not drawn on a phone.
 */
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const YEARS = Array.from({ length: 24 }, (_, i) => 1992 + i);

function mount(isMobile: boolean, currentYear: number) {
  // jsdom has no layout: give every tab 44 px in a 366 px strip.
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get() { return this.getAttribute("role") === "tab" ? 44 : 0; } });
  Object.defineProperty(HTMLElement.prototype, "offsetLeft", { configurable: true, get() { const y = Number(this.getAttribute("data-year")); return y ? (y - 1992) * 44 : 0; } });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get() { return this.getAttribute("role") === "tablist" ? 366 : 0; } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<YearTabs years={YEARS} currentYear={currentYear} isMobile={isMobile} onSelect={() => {}} />));
  return host.querySelector<HTMLDivElement>('[role="tablist"]')!;
}

describe("the dial's year strip on a phone", () => {
  it("scrolls the tuned year into the middle", () => {
    const list = mount(true, 2004);
    expect(list.scrollLeft).toBe((2004 - 1992) * 44 - (366 - 44) / 2);
    expect(list.className).toContain("hd-year-strip");
  });

  it("leaves a desktop's strip where it is", () => {
    const list = mount(false, 2004);
    expect(list.scrollLeft).toBe(0);
  });

  it("fades its edges on a phone, and the phone dial draws no arc meter", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const rule = css.slice(css.indexOf(".hd-year-strip {"), css.indexOf("}", css.indexOf(".hd-year-strip {")));
    expect(rule).toMatch(/mask-image: linear-gradient\(to right, transparent/);
    const dial = readFileSync(join(process.cwd(), "src/components/library/LibraryDial.tsx"), "utf8");
    expect(dial).toContain('className="hd-dial-signal max-md:hidden');
    // Its show titles wrap on a phone, the Live card's included (2026-12-21:
    // "Travis Walton Abduction with Travis Walton and Mik" cut at 390).
    expect(dial).toContain('className="hd-dial hd-wrap-titles ');
  });
});
