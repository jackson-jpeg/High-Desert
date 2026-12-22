import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// A Win98 dialog is never taller than the screen (2026-12-21): Display
// Properties on a phone on its side (844 x 390) lost its title bar and OK.
// The real check is e2e/phone-layout.spec.ts's "cut" rule at 844 x 390; this
// holds the two lines that make it pass.
const dialog = readFileSync(join(process.cwd(), "src/components/win98/Dialog.tsx"), "utf8");

describe("a Win98 dialog fits the screen", () => {
  it("caps its height at the screen, safe areas out", () => {
    expect(dialog).toContain('maxHeight: "calc(100dvh - var(--safe-top, 0px) - var(--safe-bottom, 0px) - 16px)"');
    expect(dialog).toContain('"relative flex flex-col animate-dialog"');
  });
  it("lets the window shrink so its body scrolls", () => {
    expect(dialog).toContain('className="hd-dialog-window min-h-0"');
  });
  it("Night's Display sheet scrolls rather than run off a phone on its side", () => {
    const night = readFileSync(join(process.cwd(), "src/components/looks/NightDisplay.tsx"), "utf8");
    expect(night).toContain("hd-night-display-fit max-h-[calc(100dvh-var(--safe-top,0px)-8px)] overflow-y-auto");
  });
});
