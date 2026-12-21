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
  });
});
