import type { Sprite } from "@/lib/season/pixel-art";

/**
 * The supporters' badges in the phone lines (Jackson, 2026-12-15: the
 * outlined word "was kinda boring"): a pixel icon on a filled chip, in the
 * Halloween scene's manner (src/lib/season/pixel-art.ts): text grids, one
 * character a pixel, whole pixels, a handful of palette colours, nothing
 * that moves.
 *
 * Mel's Hole is the hole itself, seen from above at an angle: a rim of lit
 * earth around a black that has no bottom. Area 51 is a saucer: a green dome, a
 * pale hull, and a row of red running lights.
 *
 * Characters: "." nothing; "E" lit earth, "D" earth in shade, "K" the dark
 * of the hole; "C" the saucer's dome, "H" its hull, "L" its lights.
 */

export type BadgeTier = "area51" | "mels-hole";

/**
 * Palette tokens per pixel (src/app/globals.css); no colour of its own. Only
 * tokens no look redefines: Win98 maps --hd-chrome, --hd-green and
 * --hd-amber-phosphor onto its own, which turned the first saucer to mud
 * (badge-art.test.ts holds it).
 */
export const BADGE_PIXEL_FILL: Readonly<Record<string, string>> = {
  E: "var(--hd-season-harvest-glow)",
  D: "var(--hd-season-harvest)",
  K: "var(--hd-season-bat)",
  C: "var(--hd-era-return)",
  H: "var(--hd-season-moon)",
  L: "var(--hd-needle)",
};

const MELS_HOLE: Sprite = [
  "...EEEEE...",
  ".EEDDDDDEE.",
  "EDKKKKKKKDE",
  "EDKKKKKKKDE",
  ".EDDKKKDDE.",
  "...EEEEE...",
];

const SAUCER: Sprite = [
  "....CCC....",
  "...CCCCC...",
  ".HHHHHHHHH.",
  "HHLHHLHHLHH",
  ".HHHHHHHHH.",
  "...HH.HH...",
];

export const BADGE_SPRITES: Readonly<Record<BadgeTier, Sprite>> = {
  "mels-hole": MELS_HOLE,
  area51: SAUCER,
};

/**
 * Each chip's fill and its word's colour, as palette tokens. The pair is
 * held to 4.5:1 by badge-art.test.ts, read from globals.css; the fill is
 * dark enough to carry the icon in both looks, on Notepad's white and on
 * Night's dark.
 */
export const BADGE_CHIP: Readonly<Record<BadgeTier, { fill: string; text: string; edge: string }>> = {
  "mels-hole": { fill: "--hd-season-bark", text: "--hd-season-moon", edge: "--hd-season-harvest-glow" },
  area51: { fill: "--hd-season-bat", text: "--hd-season-glow", edge: "--hd-era-return" },
};
