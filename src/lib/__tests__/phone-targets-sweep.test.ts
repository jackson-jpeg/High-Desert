import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The last targets under 44 px from the phone sweep (2026-12-21): the
 * listeners' period buttons (32), the geo credit (15) and Tonight's shows
 * (37 and 16). Prose links inside a sentence are WCAG's inline exception.
 */
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("phone targets, the sweep's last few", () => {
  it("Stats' listener periods and the DB-IP credit are 44 px on a phone", () => {
    const src = read("src/components/library/Listeners.tsx");
    expect(src).not.toContain("min-h-[32px]");
    expect(src).toMatch(/transition-colors-fast min-h-touch md:min-h-0/);
    expect(src).toMatch(/inline-flex items-center min-h-touch md:min-h-0" data-geo-credit/);
  });

  it("Tonight's show links are 44 px rows on a phone", () => {
    const css = read("src/styles/show-pages.css");
    const at = css.lastIndexOf(".hd-tonight-show {");
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf("}", at))).toContain("min-height: 44px;");
    // A block: as a flex box its subject, guest and date stood in three columns.
    expect(css.slice(at, css.indexOf("}", at))).toContain("display: block;");
  });

  it("links inside a line of text carry a 44 px hit area (the lead, 2026-12-21: zero under 44 px)", () => {
    const css = read("src/app/globals.css");
    const own = css.slice(css.indexOf(".hd-hit-inline {"), css.indexOf("}", css.indexOf(".hd-hit-inline {")));
    expect(own).toContain("position: relative;");
    const after = css.slice(css.indexOf(".hd-hit-inline::after {"), css.indexOf("}", css.indexOf(".hd-hit-inline::after {")));
    expect(after).toContain("position: absolute;");
    expect(after).toContain("height: max(100%, 44px);");
    const show = read("src/components/shows/ShowView.tsx");
    expect(show).toContain("hd-show-guest-link hd-hit-inline");
    expect(show).toContain("hd-show-next-link hd-hit-inline");
    expect(read("src/components/tonight/TonightView.tsx")).toMatch(/href="\/request-line" className=\{`hd-hit-inline /);
    expect(read("src/components/request-line/RequestLineView.tsx")).toMatch(/href="\/library" className=\{`hd-hit-inline /);
  });

  it("Clear search and Explore's On this date rows are 44 px on a phone", () => {
    expect(read("src/components/library/LibraryListStates.tsx")).toMatch(/inline-flex items-center min-h-touch md:min-h-0 text-hd-11 text-signal-blue/);
    expect(read("src/components/library/OnThisDay.tsx")).toMatch(/flex items-center gap-1\.5 min-h-touch md:min-h-0 text-left/);
  });
  it("the outage and slow banners' Dismiss carry a 44 px hit area (was 12 x 21 on a phone)", () => {
    const banner = read("src/components/OfflineIndicator.tsx");
    expect(banner).toContain("hd-outage-dismiss hd-hit-inline");
    expect(banner).toContain("hd-slow-dismiss hd-hit-inline");
  });
});
