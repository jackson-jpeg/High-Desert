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
  const at = text.search(new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{`));
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return text.slice(at, text.indexOf("}", at));
}

/** The selector list of type.css's pixel rule, flattened to its names. */
function pixelSelectors(): string[] {
  const at = type.indexOf("font-family: var(--font-w95)");
  expect(at).toBeGreaterThan(0);
  const head = type.slice(type.lastIndexOf("*/", at) + 2, type.lastIndexOf("{", at));
  return head.match(/h1|h2|\.[a-z0-9-]+/g) ?? [];
}

describe("one type system", () => {
  it("the page reads in the clean font: the body, .w98-font and the button", () => {
    expect(rule(globals, "body")).toMatch(/font-family: var\(--font-sans\);/);
    expect(rule(win98, ".w98-font")).toMatch(/font-family: var\(--font-sans\);/);
    expect(rule(win98, ".w98-button")).toMatch(/font-family: var\(--font-sans\);/);
    // Control: the pixel font is still defined and loaded for the titles.
    expect(globals).toMatch(/--font-w95:/);
  });

  it("titles and window bars, and only those, take the pixel font", () => {
    const sel = new Set(pixelSelectors());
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
    ]) {
      expect(sel.has(s), s).toBe(true);
    }
    // Reading text is not a title: no body copy, buttons or lists in the list.
    for (const s of [".w98-font", ".w98-button", "p", "li"]) expect(sel.has(s), s).toBe(false);
  });

  it("type.css comes right after win98.css, so a title bar's .w98-font span is still drawn in pixels", () => {
    const imports = [...globals.matchAll(/@import "\.\.\/styles\/([a-z0-9-]+)\.css";/g)].map((m) => m[1]);
    expect(imports.indexOf("type")).toBe(imports.indexOf("win98") + 1);
  });

  it("small text is never dimmed: 11 and 12 px at /85 read at the full secondary tier", () => {
    const at = type.indexOf(".text-bevel-dark\\/85 {");
    expect(at).toBeGreaterThan(0);
    const head = type.slice(type.lastIndexOf("*/", at), at);
    for (const s of [".text-hd-micro", ".text-hd-caption", ".text-hd-10", ".text-hd-11"]) expect(head, s).toContain(s);
    expect(type.slice(at, type.indexOf("}", at))).toMatch(/color: var\(--color-bevel-dark\);/);
  });
});
