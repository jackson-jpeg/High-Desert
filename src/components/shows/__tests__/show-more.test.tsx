import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShowShell } from "@/components/shows/ShowShell";
import { SHOW_MORE_LINKS } from "@/components/shows/ShowTaskbar";
import { DISPLAY_HREF, MORE_HREF, moreIntent, withoutMore } from "@/lib/look/more-intent";

/**
 * More on a show page (2026-12-21, the lead): a phone has no Start, so the
 * Win98 show pages' tab bar ends in More like every other page's, a <details>
 * sheet with no script that hands Display and the app's More over by URL.
 */

function page(): Document {
  const html = renderToStaticMarkup(createElement(ShowShell, null, createElement("p", null, "a show")));
  return new DOMParser().parseFromString(`<!doctype html><html><head></head><body>${html}</body></html>`, "text/html");
}

const css = readFileSync(join(process.cwd(), "src/styles/show-pages.css"), "utf8");

describe("a show page's More", () => {
  it("is the tab bar's last tab, a <details> whose sheet lists the places, Display and the app's More", () => {
    const doc = page();
    const places = doc.querySelector('[data-testid="show-taskbar"] [role="group"]')!;
    const more = places.lastElementChild!;
    expect(more.tagName).toBe("DETAILS");
    expect(more.getAttribute("data-testid")).toBe("show-more");
    expect(more.querySelector("summary")!.textContent).toBe("More");
    const hrefs = [...more.querySelectorAll('[data-testid="show-more-sheet"] a')].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(SHOW_MORE_LINKS.map((l) => l.href));
    expect(hrefs).toContain(DISPLAY_HREF);
    expect(hrefs).toContain(MORE_HREF);
    for (const a of more.querySelectorAll('[data-testid="show-more-sheet"] a')) expect(a.className).toContain("min-h-touch");
  });

  it("shows on a Win98 phone only, its sheet full width above the bar", () => {
    expect(css).toMatch(/\.hd-show-more \{\n  display: none;\n\}/);
    const at = css.indexOf('html[data-look="win98"] .hd-show-taskbar .hd-show-more {');
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(0, at).lastIndexOf("@media not ((min-width: 768px)")).toBeGreaterThan(css.slice(0, at).lastIndexOf("}\n\n"));
    expect(css.slice(at, css.indexOf("}", at))).toContain("display: flex;");
    const sheet = css.slice(css.indexOf('html[data-look="win98"] .hd-show-more-sheet {'));
    const decl = sheet.slice(0, sheet.indexOf("}"));
    expect(decl).toContain("position: fixed;");
    expect(decl).toContain("left: 0;");
    expect(decl).toContain("right: 0;");
    expect(decl).toContain("bottom: calc(var(--hd-phone-bar) + var(--safe-bottom));");
    // Closed, out of layout (a closed <details> still lays its links out).
    const closed = css.slice(css.indexOf('html[data-look="win98"] .hd-show-more:not([open]) > .hd-show-more-sheet {'));
    expect(closed.slice(0, closed.indexOf("}"))).toContain("display: none;");
  });
});

describe("?more= (src/lib/look/more-intent.ts)", () => {
  it("reads the sheet and Display, and nothing else", () => {
    expect(moreIntent("?more=1")).toBe("sheet");
    expect(moreIntent("?q=mel&more=display")).toBe("display");
    expect(moreIntent("?more=2")).toBeNull();
    expect(moreIntent("?q=mel")).toBeNull();
    expect(moreIntent("")).toBeNull();
  });

  it("clears `more` and keeps the rest", () => {
    expect(withoutMore("?more=1")).toBe("");
    expect(withoutMore("?q=mel&more=display&view=dial")).toBe("?q=mel&view=dial");
  });
});
