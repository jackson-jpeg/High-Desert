import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { BADGE_CHIP, BADGE_PIXEL_FILL, BADGE_SPRITES, type BadgeTier } from "@/lib/support/badge-art";
import { CallerBadge } from "@/components/live/CallerBadge";

/**
 * The supporters' badges (Jackson, 2026-12-15: the outlined word "was kinda
 * boring"): a pixel icon on a filled chip. Every colour is a palette token,
 * the word passes on its chip, the chip stands off both looks' grounds, and
 * the icon stands off its chip.
 */

const src = path.resolve(import.meta.dirname, "../../..");
const globals = readFileSync(path.join(src, "app/globals.css"), "utf8");
const hexOf = (token: string) => {
  const name = token.replace(/^var\((.*)\)$/, "$1");
  const m = new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(globals);
  expect(m, name).not.toBeNull();
  return m![1];
};
function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const TIERS: BadgeTier[] = ["mels-hole", "area51"];

describe("the supporters' badge art", () => {
  it("each icon is a whole grid drawn only in its own palette", () => {
    for (const tier of TIERS) {
      const sprite = BADGE_SPRITES[tier];
      expect(new Set(sprite.map((r) => r.length)).size, tier).toBe(1);
      for (const c of sprite.join("")) if (c !== ".") expect(BADGE_PIXEL_FILL[c], `${tier} ${c}`).toBeDefined();
    }
    for (const fill of Object.values(BADGE_PIXEL_FILL)) hexOf(fill);
  });

  it("the word passes on its chip, and the chip stands off Notepad's white and Night's dark", () => {
    for (const tier of TIERS) {
      const { fill, text, edge } = BADGE_CHIP[tier];
      expect(contrast(hexOf(text), hexOf(fill)), `${tier} word`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hexOf(fill), hexOf("--hd-chrome-lighter")), `${tier} on white`).toBeGreaterThanOrEqual(3);
      expect(contrast(hexOf(edge), hexOf("--hd-midnight")), `${tier} edge on midnight`).toBeGreaterThanOrEqual(3);
    }
  });

  it("uses only tokens no look stylesheet redefines, so the chip is the same in Win98 and Night", () => {
    const styles = path.join(src, "styles");
    const css = readdirSync(styles).filter((f) => f.endsWith(".css")).map((f) => readFileSync(path.join(styles, f), "utf8")).join("\n");
    const used = [...Object.values(BADGE_PIXEL_FILL), ...TIERS.flatMap((t) => Object.values(BADGE_CHIP[t]))].map((v) => v.replace(/^var\((.*)\)$/, "$1"));
    for (const name of new Set(used)) expect(new RegExp(`${name}\\s*:`).test(css), `${name} is redefined by a look`).toBe(false);
  });

  it("the icon stands off its chip: the hole's lit rim, the saucer's hull", () => {
    expect(contrast(hexOf(BADGE_PIXEL_FILL.E), hexOf(BADGE_CHIP["mels-hole"].fill))).toBeGreaterThanOrEqual(3);
    expect(contrast(hexOf(BADGE_PIXEL_FILL.H), hexOf(BADGE_CHIP.area51.fill))).toBeGreaterThanOrEqual(3);
  });

  it("a badge is the icon and the tier's word on the tier's chip; anything else draws nothing", () => {
    for (const tier of TIERS) {
      const host = document.createElement("div");
      host.innerHTML = renderToStaticMarkup(<CallerBadge badge={tier} />);
      const badge = host.querySelector('[data-testid="caller-badge"]') as HTMLElement;
      const icon = badge.querySelector('[data-testid="caller-badge-icon"]')!;
      expect(icon.tagName.toLowerCase()).toBe("svg");
      expect(icon.querySelectorAll("rect").length).toBeGreaterThan(5);
      const fills = [...icon.querySelectorAll("rect")].map((r) => r.getAttribute("fill"));
      expect(fills.every((f) => f !== null && Object.values(BADGE_PIXEL_FILL).includes(f)), `${tier} fills ${fills.join(",")}`).toBe(true);
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(badge.textContent).toBe(tier === "area51" ? "Area 51" : "Mel's Hole");
      expect(badge.style.background).toBe(`var(${BADGE_CHIP[tier].fill})`);
      expect(badge.style.color).toBe(`var(${BADGE_CHIP[tier].text})`);
    }
    expect(renderToStaticMarkup(<CallerBadge badge={null} />)).toBe("");
  });
});
