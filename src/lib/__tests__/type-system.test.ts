import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

/**
 * One type system (views plan item 5, Jackson 2026-11-30): the pixel font for
 * titles and window bars only, one clean font for the rest, small text at
 * full strength. Read from the stylesheets themselves.
 */

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const globals = read("src/app/globals.css");
const win98 = read("src/styles/win98.css");
const type = read("src/styles/type.css");

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(text: string, selector: string): string {
  const at = text.search(
    new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{`),
  );
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return text.slice(at, text.indexOf("}", at));
}

/**
 * The pixel rule's two selector lists, each flattened to its names: the
 * elements themselves, then everything inside them (`:is(...) *`). Each list
 * is checked on its own: a bar missing from one is a bar drawn half in pixels.
 */
function pixelLists(): string[][] {
  const at = type.indexOf("font-family: var(--font-w95)");
  expect(at).toBeGreaterThan(0);
  const head = type.slice(
    type.lastIndexOf("*/", at) + 2,
    type.lastIndexOf("{", at),
  );
  const lists = head.split(/\)\s*\*?\s*,\s*:is\(/);
  expect(lists).toHaveLength(2);
  expect(
    head.trim().endsWith(") *"),
    "the second list is the bars' insides",
  ).toBe(true);
  return lists.map((l) => l.match(/h1|h2|\.[a-z0-9-]+/g) ?? []);
}

describe("one type system", () => {
  it("the page reads in the clean font: the body, .w98-font and the button", () => {
    expect(rule(globals, "body")).toMatch(/font-family: var\(--font-sans\);/);
    expect(rule(win98, ".w98-font")).toMatch(
      /font-family: var\(--font-sans\);/,
    );
    expect(rule(win98, ".w98-button")).toMatch(
      /font-family: var\(--font-sans\);/,
    );
    // Control: the pixel font is still defined and loaded for the titles.
    expect(globals).toMatch(/--font-w95:/);
  });

  it("titles and window bars, and only those, take the pixel font", () => {
    for (const list of pixelLists()) {
      const sel = new Set(list);
      for (const s of [
        "h1",
        "h2",
        ".w98-titlebar-gradient",
        ".w98-titlebar-inactive-gradient",
        ".w98-menubar",
        ".w98-menubar-dark",
        ".w98-statusbar",
        ".w98-statusbar-dark",
        ".hd-w98-taskbar",
        ".hd-pixel",
        ".hd-show-brand",
      ]) {
        expect(sel.has(s), s).toBe(true);
      }
      // Reading text is not a title: no body copy, buttons or lists in the list.
      for (const s of [".w98-font", ".w98-button", "p", "li"])
        expect(sel.has(s), s).toBe(false);
    }
  });

  it("every window title bar drawn by CSS (a ::before with the window's name) is in the pixel font too", () => {
    const at = type.indexOf(")::before {");
    expect(at).toBeGreaterThan(0);
    const head = type.slice(type.lastIndexOf("*/", at), at);
    expect(type.slice(at, type.indexOf("}", at))).toMatch(/font-family: var\(--font-w95\);/);
    // Every title bar the looks draw with a name: its element is in the list.
    const named = ["src/styles/look-win98.css", "src/styles/show-pages.css"].flatMap((f) => {
      const css = read(f);
      return [...css.matchAll(/([^{}]+)\{[^}]*content: "High Desert[^"]*"|([^{}]+)\{[^}]*content: "(?:Welcome to High Desert|Display Properties)"/g)].map((m) =>
        (m[1] ?? m[2]).trim(),
      );
    });
    expect(named.length).toBeGreaterThanOrEqual(8);
    for (const sel of named) {
      const covered = [".hd-show-article", "div[data-hydrated] > main", ".min-h-screen.bg-midnight > .glass-heavy.p-8", ".hd-look-page > *"].some(
        (k) => sel.includes(k) && head.includes(k),
      );
      expect(covered, sel).toBe(true);
    }
  });

  it("type.css comes right after win98.css, so a title bar's .w98-font span is still drawn in pixels", () => {
    const imports = [
      ...globals.matchAll(/@import "\.\.\/styles\/([a-z0-9-]+)\.css";/g),
    ].map((m) => m[1]);
    expect(imports.indexOf("type")).toBe(imports.indexOf("win98") + 1);
  });

  it("small text is never dimmed: 11 and 12 px at /85 read at the full secondary tier", () => {
    const at = type.indexOf(".text-bevel-dark\\/85 {");
    expect(at).toBeGreaterThan(0);
    const head = type.slice(type.lastIndexOf("*/", at), at);
    for (const s of [
      ".text-hd-micro",
      ".text-hd-caption",
      ".text-hd-10",
      ".text-hd-11",
    ])
      expect(head, s).toContain(s);
    expect(type.slice(at, type.indexOf("}", at))).toMatch(
      /color: var\(--color-bevel-dark\);/,
    );
  });

  it("Stats speaks the semantic steps: no legacy hd-8 hint, nothing small at /85 (2026-12-21)", () => {
    const stats = read("src/app/[look]/(desktop)/stats/page.tsx");
    expect(stats).not.toMatch(/text-hd-8\b/);
    expect(stats).toContain('"text-hd-caption md:text-hd-micro text-bevel-dark max-w-full text-center leading-snug text-balance"');
  });
});
