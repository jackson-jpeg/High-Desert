import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * More and More Settings speak one icon style (2026-12-21): text glyphs in
 * the sheet's own colour, never a colour emoji (a calendar, a clock) beside
 * them. A glyph a phone draws as emoji unless told otherwise carries U+FE0E.
 */
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const FILES = ["src/components/mobile/MobileMenuSheet.tsx", "src/components/desktop/DesktopShell.tsx"];
// Glyphs iOS and Android draw as emoji by default.
const EMOJI_BY_DEFAULT = ["2699", "2139", "23FB", "231A", "231B", "23F0", "23F3", "2B50", "2728"];

describe("the More sheet's icons", () => {
  for (const f of FILES) {
    it(`${f}: no colour emoji among the menu's icons`, () => {
      const src = read(f);
      expect(src).not.toMatch(/\\u\{1F[0-9A-Fa-f]{3}\}/);
      expect([...src].filter((c) => c.codePointAt(0)! >= 0x1f000)).toEqual([]);
      for (const cp of EMOJI_BY_DEFAULT) {
        const plain = new RegExp(`\\\\u${cp}(?!\\\\uFE0E)`, "i");
        expect(src, `U+${cp} without U+FE0E`).not.toMatch(plain);
      }
    });
  }
});
