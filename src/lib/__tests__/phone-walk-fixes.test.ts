// The 2026-12-22 phone walk (e2e/phone-walk.spec.ts) at 375/390/430, both looks,
// light and dark: what it found cut off, too small or unreadable, held here.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("the phone walk's fixes", () => {
  it("Stats' hints wrap instead of cutting off", () => {
    const stats = read("src/app/[look]/(desktop)/stats/page.tsx");
    expect(stats).toContain("text-bevel-dark max-w-full text-center leading-snug text-balance");
    expect(stats).not.toContain("text-bevel-dark truncate max-w-full text-center");
  });
  it("the resume line and report titles are not cut to one line", () => {
    expect(read("src/components/library/ContinueListening.tsx")).toContain(
      '<span className="text-hd-micro text-bevel-dark leading-snug" data-testid="continue-at">',
    );
    const report = read("src/components/stats/RatingsReport.tsx");
    expect(report.match(/line-clamp-2/g)?.length).toBe(2);
    expect(report).not.toContain("flex-1 truncate");
  });
  it("the mini player's Play and Next are 44 px", () => {
    const player = read("src/components/player/AudioPlayer.tsx");
    expect(player).toContain('"Pause" : "Play"} className="min-w-touch min-h-touch">');
    expect(player).toContain('aria-label="Next track" className="min-w-touch min-h-touch">');
  });
  it("About's privacy link answers a 44 px touch", () => {
    expect(read("src/components/desktop/AboutDialog.tsx")).toContain('className="hd-hit-inline text-desert-amber/85');
  });
  it("the sync code box stacks over its button on a phone", () => {
    expect(read("src/components/desktop/SyncDialog.tsx")).toContain('<div className="flex flex-col sm:flex-row gap-2">');
  });
  it("Win98's sound switch text is dark on the phone player's gray", () => {
    const css = read("src/styles/look-win98.css");
    const phone = css.slice(css.indexOf("/* A phone: real touch targets. */"));
    expect(phone).toMatch(/\.hd-dsp-explainer,\s*html\[data-look="win98"\] \.hd-dsp-win98 \.hd-dsp-title \{\s*color: var\(--hd-ink\);/);
  });
});
