import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SWIPE_TIP_KEY, markSwipeTipSeen, shouldShowSwipeTip, swipeTipSeen } from "@/lib/library/swipe-tip";

/**
 * The phone Library's swipe tip, once ever (the lead, 2026-12-21): shown once
 * or dismissed, never again; never over an empty list.
 */
function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("the swipe tip, once ever", () => {
  it("is unseen in a new browser and seen for good once marked", () => {
    const s = memory();
    expect(swipeTipSeen(s)).toBe(false);
    markSwipeTipSeen(s);
    expect(swipeTipSeen(s)).toBe(true);
    expect(s.m.get(SWIPE_TIP_KEY)).toBe("1");
  });

  it("storage that cannot be read counts as seen: never nag", () => {
    expect(swipeTipSeen(null)).toBe(true);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(swipeTipSeen(broken)).toBe(true);
    expect(() => markSwipeTipSeen(broken)).not.toThrow();
  });

  it("shows only on a phone, over a list with shows, never seen and never dismissed before", () => {
    const base = { isMobile: true, rows: 12, seen: false, legacyDismissed: false };
    expect(shouldShowSwipeTip(base)).toBe(true);
    expect(shouldShowSwipeTip({ ...base, rows: 0 })).toBe(false);
    expect(shouldShowSwipeTip({ ...base, seen: true })).toBe(false);
    expect(shouldShowSwipeTip({ ...base, legacyDismissed: true })).toBe(false);
    expect(shouldShowSwipeTip({ ...base, isMobile: false })).toBe(false);
  });

  it("the Library marks it seen the moment it shows, and on dismiss, and hides it over an empty list", () => {
    const hook = readFileSync(path.resolve(process.cwd(), "src/hooks/library/useLibraryPanels.ts"), "utf8");
    expect(hook).toMatch(/markSwipeTipSeen\(\);\s*setSwipeTip\(true\);/);
    expect(hook).toMatch(/setSwipeTip\(false\);\s*markSwipeTipSeen\(\);/);
    const page = readFileSync(path.resolve(process.cwd(), "src/app/[look]/(desktop)/library/page.tsx"), "utf8");
    expect(page).toContain("panels.swipeTip && !dialMode && visibleEpisodes.length > 0 &&");
  });
});
