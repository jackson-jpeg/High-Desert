import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShowShell } from "@/components/shows/ShowShell";
import { SHOW_MORE_LINKS, SHOW_START_LINKS } from "@/components/shows/ShowTaskbar";
import { tasksFor } from "@/components/looks/win98/tasks";

/**
 * One site (views plan item 4, Jackson 2026-11-30): the server-rendered pages
 * (show, year, guest, topic, Tonight...) open inside the app's Win98 desktop
 * and taskbar, and stay server HTML a crawler and a reader without
 * JavaScript can use.
 */

function page(): Document {
  const html = renderToStaticMarkup(createElement(ShowShell, null, createElement("p", null, "a show")));
  return new DOMParser().parseFromString(`<!doctype html><html><head></head><body>${html}</body></html>`, "text/html");
}

const css = readFileSync(join(process.cwd(), "src/styles/show-pages.css"), "utf8");
const night = readFileSync(join(process.cwd(), "src/styles/look-night.css"), "utf8");

/** The declarations of one exact selector's rule. */
function rule(text: string, selector: string): string | null {
  const at = text.indexOf(`${selector} {`);
  if (at < 0) return null;
  return text.slice(at, text.indexOf("}", at));
}

/** A path this site serves: an app route or a server-rendered page. */
function routeExists(href: string): boolean {
  const seg = new URL(href, "https://highdesert.space").pathname.split("/")[1];
  return ["src/app/[look]", "src/app/[look]/(desktop)"].some((d) => existsSync(join(process.cwd(), d, seg)));
}

describe("one site: the server pages over the app's taskbar", () => {
  it("the page carries the taskbar, with the app's own task buttons, in order, as links", () => {
    const bar = page().querySelector('[data-testid="show-taskbar"]');
    expect(bar).not.toBeNull();
    // The task buttons are the group's own links; More (a phone's, 2026-12-21) follows them.
    const tasks = [...bar!.querySelectorAll<HTMLAnchorElement>('[role="group"] > a')];
    expect(tasks.map((a) => [a.textContent, a.getAttribute("href")])).toEqual(tasksFor().map((t) => [t.label, t.path]));
    expect(tasks.length).toBe(4);
  });

  it("Start is a <details> menu, so it opens with no script, and lists every place these pages link to", () => {
    const doc = page();
    const start = doc.querySelector('[data-testid="show-start"]');
    expect(start?.tagName).toBe("SUMMARY");
    expect(start?.parentElement?.tagName).toBe("DETAILS");
    const items = [...doc.querySelectorAll<HTMLAnchorElement>('[data-testid="show-start-menu"] a')];
    expect(items.map((a) => [a.textContent, a.getAttribute("href")])).toEqual(SHOW_START_LINKS.map((l) => [l.label, l.href]));
    // The header's links all live on in Start (or the four tasks), so hiding the header loses none.
    // Not "anywhere in the bar": More is a phone's only, and a desktop must keep every way in.
    const header = [...doc.querySelectorAll<HTMLAnchorElement>(".hd-show-nav a")].map((a) => a.getAttribute("href"));
    const desktopBar = '[data-testid="show-start-menu"] a, [data-testid="show-taskbar"] [role="group"] > a';
    const bar = new Set([...doc.querySelectorAll<HTMLAnchorElement>(desktopBar)].map((a) => a.getAttribute("href")));
    expect(header.length).toBeGreaterThan(0);
    for (const h of header) expect(bar.has(h), h!).toBe(true);
  });

  it("every link in the bar goes somewhere this site has", () => {
    const hrefs = [...page().querySelectorAll<HTMLAnchorElement>('[data-testid="show-taskbar"] a')].map((a) => a.getAttribute("href")!);
    // Start's places, the four tasks, and More's sheet (a phone's, 2026-12-21).
    expect(hrefs.length).toBe(SHOW_START_LINKS.length + 4 + SHOW_MORE_LINKS.length);
    for (const h of hrefs) expect(routeExists(h), h).toBe(true);
    expect(routeExists("/no-such-place"), "control").toBe(false);
  });

  it("the shell stays server HTML: no script in it", () => {
    const html = renderToStaticMarkup(createElement(ShowShell, null, "x"));
    expect(html).not.toContain("<script");
    expect(html).toContain("hd-show-taskbar");
  });

  it("Win98 draws the bar at the bottom and drops the menu bar header; nothing else draws the bar", () => {
    expect(rule(css, ".hd-show-taskbar")).toMatch(/display: none;/);
    const on = rule(css, 'html[data-look="win98"] .hd-show-taskbar');
    expect(on).toMatch(/display: block;/);
    expect(on).toMatch(/position: fixed;/);
    expect(on).toMatch(/bottom: 0;/);
    expect(rule(css, 'html[data-look="win98"] .hd-show-header')).toMatch(/display: none;/);
    // The page scrolls clear of it.
    expect(rule(css, 'html[data-look="win98"] .hd-show-page')).toMatch(/padding-bottom: calc\(var\(--hd-phone-bar\)/);
    // Night keeps its header and draws no bar.
    expect(night).not.toMatch(/\.hd-show-taskbar/);
    expect(rule(night, ".hd-show-header")).not.toMatch(/display: none/);
  });
});
