import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The sleep timer on a phone (2026-12-22, a listener in the phone lines: "What
// happened to sleep timer feature on playback!?"). From 2026-12-21 both looks
// share the phone player, whose sheet centred a column taller than the screen
// with nothing to scroll it: the row with the sleep timer, at its foot under
// Level, was drawn below the bottom of every phone. The real check is
// e2e/sleep-timer.spec.ts (the button on screen and working at 375, 390 and
// 430, both looks); this holds the lines that make it pass.
const src = readFileSync(join(process.cwd(), "src/components/player/AudioPlayer.tsx"), "utf8");
const start = src.indexOf("if (isMobile && mobileExpanded) {");
const end = src.indexOf("// ─── Mobile mini player ───");
const sheet = src.slice(start, end);

describe("the phone player's sleep timer", () => {
  it("is in the expanded player at all", () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(sheet).toContain("mobileVolumeOnly");
  });

  it("sits right under the transport, above Level and the share row", () => {
    const controls = sheet.indexOf("mobileVolumeOnly");
    expect(controls).toBeLessThan(sheet.indexOf("<ShareMomentButton"));
    expect(controls).toBeLessThan(sheet.indexOf("<ProcessingSwitches"));
    expect(controls).toBeGreaterThan(sheet.indexOf('aria-label="Seek forward 30 seconds"'));
  });

  it("the sheet's body scrolls, and centres only while it fits", () => {
    const body = sheet.slice(sheet.indexOf('data-testid="mobile-player-body"'));
    const cls = body.slice(0, body.indexOf(">"));
    expect(cls).toContain("overflow-y-auto");
    expect(cls).toContain("min-h-0");
    expect(cls).toContain("justify-center-safe");
    expect(cls).not.toMatch(/justify-center[" ]/);
  });

  it("its presets wrap onto their own line on a phone, never off the side", () => {
    const timer = readFileSync(join(process.cwd(), "src/components/player/SleepTimer.tsx"), "utf8");
    expect(timer).toContain('isMobile ? "gap-2 basis-full flex-wrap justify-center" : ""');
    const controls = readFileSync(join(process.cwd(), "src/components/player/PlaybackControls.tsx"), "utf8");
    expect(controls).toContain('<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">');
  });

  it("the sheet stops above the tab bar, which is drawn over the player's layer", () => {
    expect(sheet).toContain("pb-[calc(var(--hd-phone-bar)+var(--safe-bottom))]");
  });

  it("the open presets are brought into view on a phone", () => {
    const timer = readFileSync(join(process.cwd(), "src/components/player/SleepTimer.tsx"), "utf8");
    expect(timer).toContain('if (el && isMobile) el.scrollIntoView?.({ block: "nearest" });');
  });
});
