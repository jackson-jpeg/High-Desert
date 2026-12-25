import { describe, it, expect, afterEach, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SEASON_SCRIPT, christmasOn } from "@/lib/season/season";
import { JOSHUA, LIGHTS, SAUCER, TRAY_TREE, XMAS_FILL } from "@/lib/season/christmas-art";
import { spriteRuns } from "@/lib/season/pixel-art";
import { ChristmasLights, layerRuns } from "../ChristmasLights";
import { ChristmasCardTree, ChristmasPanelTree, ChristmasScene, ChristmasTrayTree } from "../Christmas";

/**
 * Christmas on the high desert (the lead for Jackson, 2026-12-25): out from
 * 1 December to 1 January by the visitor's own date, the lights in their own
 * 16 px on every frame, the trees and the saucer only while it is out, and
 * bulbs that breathe slowly and never with reduced motion.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: { root: Root; host: HTMLDivElement }[] = [];
function render(node: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  mounted.push({ root, host });
  return {
    container: host,
    getByTestId: (id: string) => {
      const el = host.querySelector(`[data-testid="${id}"]`);
      if (!el) throw new Error(`no ${id}`);
      return el;
    },
  };
}
function cleanup() {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount());
    host.remove();
  }
}

const SRC = path.resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(path.join(SRC, p), "utf8");
const html = document.documentElement;

afterEach(() => {
  cleanup();
  html.removeAttribute("data-christmas");
  html.removeAttribute("data-season");
  window.history.replaceState(null, "", "/");
});

describe("the dates", () => {
  it("1 December to 1 January, and not a day either side", () => {
    expect(christmasOn(11, 30)).toBe(false);
    for (let d = 1; d <= 31; d++) expect(christmasOn(12, d), `Dec ${d}`).toBe(true);
    expect(christmasOn(1, 1)).toBe(true);
    expect(christmasOn(1, 2)).toBe(false);
    expect(christmasOn(7, 4)).toBe(false);
  });

  const run = (date: Date, search = "") => {
    html.removeAttribute("data-christmas");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(date);
    window.history.replaceState(null, "", `/live${search}`);
    new Function(SEASON_SCRIPT)();
    vi.useRealTimers();
    return html.getAttribute("data-christmas");
  };

  it("the page head turns it on by the visitor's own date, before first paint", () => {
    expect(run(new Date(2026, 11, 25, 6, 0))).toBe("on");
    expect(run(new Date(2026, 11, 1, 0, 5))).toBe("on");
    expect(run(new Date(2027, 0, 1, 23, 55))).toBe("on");
    expect(run(new Date(2026, 10, 30, 23, 55))).toBeNull();
    expect(run(new Date(2027, 0, 2, 0, 5))).toBeNull();
  });

  it("?season=winter previews it; ?season=off and the other seasons do not", () => {
    expect(run(new Date(2026, 6, 4), "?season=winter")).toBe("on");
    expect(run(new Date(2026, 11, 25), "?season=off")).toBeNull();
    expect(run(new Date(2026, 11, 25), "?season=halloween")).toBeNull();
  });
});

describe("the art", () => {
  const size = (s: readonly string[]) => [Math.max(...s.map((r) => r.length)), s.length];
  it("is the size the lead drew it, and every pixel has a colour", () => {
    expect(size(LIGHTS)).toEqual([64, 8]);
    expect(size(TRAY_TREE)).toEqual([16, 16]);
    expect(size(JOSHUA)).toEqual([56, 58]);
    expect(size(SAUCER)).toEqual([132, 26]);
    for (const s of [LIGHTS, TRAY_TREE, JOSHUA, SAUCER]) {
      for (const row of s) expect(row.length, "every row the same width").toBe(s[0].length);
      for (const [, , , c] of spriteRuns(s)) expect(XMAS_FILL[c], `colour for ${c}`).toBeTruthy();
    }
  });

  it("the deer is the lighter brown, so it shows on the night", () => {
    expect(read("app/globals.css")).toMatch(/--hd-xmas-deer:\s*#8F6644;/);
  });
});

describe("the string of lights", () => {
  it("draws every pixel of the repeat exactly once, the wire and glints still, each colour its own layer", () => {
    const { container } = render(<ChristmasLights id="t" />);
    const strip = container.querySelector('[data-xmas="lights"]')!;
    expect(strip.getAttribute("aria-hidden")).toBe("true");
    const layers = ["still", "red", "gold", "green", "blue"];
    expect([...strip.querySelectorAll("svg > rect")].map((r) => r.getAttribute("class"))).toEqual(layers.map((l) => `hd-xmas-bulbs-${l}`));
    const all = spriteRuns(LIGHTS).length;
    const drawn = ["wH", "Rr", "Yy", "Gg", "Bb"].reduce((n, chars) => n + layerRuns(chars).length, 0);
    expect(drawn).toBe(all);
    expect(strip.querySelector("pattern")!.getAttribute("patternTransform")).toBe("scale(2)");
  });

  it("is hidden outside Christmas, 16 px of its own when out, and breathes 5 to 9 s, never with reduced motion", () => {
    const css = read("styles/seasons.css");
    expect(css).toMatch(/\.hd-xmas-lights \{\s*display: none;/);
    expect(css).toMatch(/html\[data-christmas="on"\] \.hd-xmas-lights \{[^}]*display: block;[^}]*height: 16px;/);
    const secs = [...css.matchAll(/hd-xmas-breathe (\d+(?:\.\d+)?)s/g)].map((m) => Number(m[1]));
    expect(secs).toHaveLength(4);
    for (const s of secs) {
      expect(s).toBeGreaterThanOrEqual(5);
      expect(s).toBeLessThanOrEqual(9);
    }
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("hd-xmas-breathe")));
    expect(reduced.slice(0, 300)).toMatch(/animation: none/);
  });

  it("is in every frame: the app's shell under its menu bar, the show pages' bar, the welcome page", () => {
    expect(read("components/desktop/DesktopShell.tsx")).toMatch(/<MenuBar[\s\S]*?\/>\s*\{\/\*[^*]*\*\/\}\s*<ChristmasLights className="hd-xmas-lights-shell"[^>]*\/>\s*<\/header>/);
    expect(read("components/shows/ShowShell.tsx")).toMatch(/<\/header>\s*\{\/\*[^*]*\*\/\}\s*<ChristmasLights className="hd-xmas-lights-show" id="show" \/>/);
    expect(read("app/[look]/page.tsx")).toContain('<ChristmasLights className="hd-xmas-lights-welcome"');
    // No client code in the show pages' frame.
    expect(read("components/desktop/ChristmasLights.tsx")).not.toMatch(/"use client"|useId|useState|useEffect/);
  });
});

describe("the trees and the saucer", () => {
  it("are drawn only while Christmas is out", () => {
    const view = () => render(<><ChristmasScene /><ChristmasTrayTree testId="tray" /><ChristmasPanelTree /><ChristmasCardTree /></>);
    expect(view().container.innerHTML).toBe("");
    cleanup();
    html.setAttribute("data-christmas", "on");
    const { container, getByTestId } = view();
    expect(container.querySelector('[data-xmas-part="joshua"]')).not.toBeNull();
    expect(container.querySelector('[data-xmas-part="saucer"]')).not.toBeNull();
    expect(getByTestId("tray").getAttribute("aria-label")).toBe("Merry Christmas");
    expect(getByTestId("xmas-panel-tree")).not.toBeNull();
    expect(getByTestId("xmas-card-tree").getAttribute("aria-hidden")).toBe("true");
  });

  it("the saucer only from 1200 px wide, in the right column; no desert scene on a phone; the card's tree on phones from 375 px", () => {
    const css = read("styles/seasons.css");
    expect(css).toMatch(/\.hd-xmas-saucer \{\s*right: 60px;[^}]*top: 300px;/);
    expect(css).toMatch(/html:has\(\[data-testid="w98-amp-details"\]\) \.hd-xmas-joshua \{\s*display: none;/);
    expect(css).toMatch(/@media \(max-width: 1199\.98px\) \{\s*\.hd-xmas-saucer \{\s*display: none;/);
    expect(css).toMatch(/@media not \(\(min-width: 768px\)[^{]*\{\s*\.hd-xmas-scene \{\s*display: none;/);
    expect(css).toMatch(/\.hd-xmas-card-tree \{\s*display: none;/);
    expect(css).toMatch(/@media \(min-width: 375px\) and \(not[^{]*\{\s*\.hd-xmas-card-tree \{[^}]*width: 56px;[^}]*height: 58px;[^}]*pointer-events: none;/);
    expect(css).toMatch(/\[data-testid="live-hero"\] > \[data-testid="live-rate"\] \{\s*padding-right: 64px;/);
    expect(read("components/live/LiveStation.tsx")).toMatch(/data-testid="live-hero"[\s\S]{0,600}<ChristmasCardTree \/>/);
  });

  it("sit where the lead put them: the scene beside Halloween's, the tree in both trays, the Joshua tree in Win98's player panel", () => {
    expect(read("app/[look]/layout.tsx")).toMatch(/<HalloweenScene \/>[\s\S]{0,200}<ChristmasScene \/>/);
    expect(read("components/looks/win98/Taskbar.tsx")).toContain('<ChristmasTrayTree className="hd-xmas-tray-tree" testId="w98-tray-tree" />');
    expect(read("components/desktop/StatusBar.tsx")).toContain('testId="xmas-status-tree"');
    expect(read("components/looks/win98/WinampPlayer.tsx")).toMatch(/christmas && "hd-xmas-panel"[\s\S]{0,200}<ChristmasPanelTree \/>/);
  });

  it("the panel's words keep clear of the tree, and a panel too narrow for both draws no tree", () => {
    const css = read("styles/seasons.css");
    expect(css).toMatch(/\.hd-xmas-panel-tree \{\s*display: none;/);
    const q = css.slice(css.indexOf("@container (min-width:"));
    expect(q).toMatch(/\.hd-xmas-panel > :not\(\.hd-xmas-panel-tree\) \{\s*padding-right: 124px;/);
    expect(q).toMatch(/width: 112px;[\s\S]*height: 116px;/);
  });
});
