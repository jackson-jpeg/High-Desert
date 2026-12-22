import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Jackson's iPhone, 2026-12-22 (Safari, 10:05 ET): the Now Playing sheet was
// see-through, the Live page reading through every part of it; Level showed a
// black bar, "Not on iPhone or iPad yet"; the scope was a black box with a
// flat line. The sheet's fill was bg-midnight/90 over a blur, and Night's
// phone sheets (More, the row menu, Display, the guest and show sheets) were
// glass at 72% over a blur. The real check is e2e/phone-sheet-webkit.spec.ts
// (WebKit and Chromium, both looks, 375, 390, 430); this holds the lines.
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const player = read("src/components/player/AudioPlayer.tsx");
const sheet = player.slice(player.indexOf("if (isMobile && mobileExpanded) {"), player.indexOf("// ─── Mobile mini player ───"));
const night = read("src/styles/look-night.css");
const more = read("src/components/mobile/MobileMenuSheet.tsx");

describe("phone sheets are solid", () => {
  it("the Now Playing sheet's fill has no transparency and no blur", () => {
    const cls = sheet.match(/className="(outline-none fixed inset-0[^"]*)"/)?.[1] ?? "";
    expect(cls).toContain("bg-midnight");
    expect(cls).not.toMatch(/bg-[a-z-]+\/\d+/);
    expect(cls).not.toContain("backdrop-blur");
  });

  it("Night's glass is solid on a phone", () => {
    const at = night.indexOf("Every phone sheet and overlay is solid");
    expect(at).toBeGreaterThan(-1);
    const block = night.slice(at, night.indexOf("\n}\n", at));
    expect(block).toContain('html[data-look="night"] .glass-heavy');
    expect(block).toContain("background: var(--hd-raised);");
    expect(block).toContain("backdrop-filter: none;");
  });

  it("the sheets' slide-up leaves no blur behind (it ran \"forwards\")", () => {
    const css = read("src/styles/animations.css");
    const at = css.indexOf("@keyframes glass-sheet {");
    const block = css.slice(at, css.indexOf("\n  }\n", css.indexOf("to {", at)));
    expect(at).toBeGreaterThan(-1);
    expect(block).not.toContain("backdrop-filter");
  });

  it("the More sheet has a Close a listener can see", () => {
    expect(more).toContain('aria-label="Close menu"');
  });
});

describe("the phone player on an iPhone or iPad", () => {
  it("draws no Level switch and no scope there", () => {
    expect(sheet).toContain("const ios = isIOSDevice();");
    expect(sheet).toMatch(/\{!ios && <ProcessingSwitches /);
    expect(sheet).toMatch(/\{!ios && <Oscilloscope /);
  });
});
