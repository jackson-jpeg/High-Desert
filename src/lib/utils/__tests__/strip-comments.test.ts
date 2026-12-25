import { describe, expect, it } from "vitest";
import { stripCssComments, stripJsComments } from "../strip-comments";
import { BOOT_SCRIPT } from "@/app/boot-script";
import { SEASON_SCRIPT } from "@/lib/season/season";
import { NO_SCRIPT_PLAY_CSS } from "@/components/shows/ShowView";
import { NO_BOOT_CSS } from "@/components/shows/ShowShell";
import { readFileSync } from "node:fs";
import path from "node:path";

const OWNER = /jackson|sanger/i;
// Any comment left in code: a line comment, or a block comment.
const hasJsComment = (s: string) => stripJsComments(s) !== s.replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n");

describe("stripJsComments", () => {
  it("removes line and block comments and keeps the code", () => {
    const src = 'var a = 1; // one\n/* two\n three */ var b = a + 1;\nvar c = 2; /* x */ var d = 3;';
    const out = stripJsComments(src);
    expect(out).not.toMatch(/one|two|three|\/\*|\/\//);
    // eslint-disable-next-line no-new-func
    expect(new Function(`${out}; return [a, b, c, d];`)()).toEqual([1, 2, 2, 3]);
  });

  it("keeps // inside strings, template literals and regex literals", () => {
    const src = 'var u = "https://example.org/a"; var t = `//x ${1}`; var r = /[?&]a=([a-z]+)\\/\\//.exec("?a=b//"); // gone';
    const out = stripJsComments(src);
    expect(out).toContain('"https://example.org/a"');
    expect(out).toContain("`//x ${1}`");
    expect(out).toContain("/[?&]a=([a-z]+)\\/\\//");
    expect(out).not.toContain("gone");
    // eslint-disable-next-line no-new-func
    expect(new Function(`${out}; return [u, r && r[1]];`)()).toEqual(["https://example.org/a", "b"]);
  });

  it("control: a comment is detected before stripping", () => {
    expect(hasJsComment("var a = 1; // Jackson")).toBe(true);
    expect(hasJsComment("var a = 1;")).toBe(false);
  });
});

describe("stripCssComments", () => {
  it("removes comments and keeps strings", () => {
    expect(stripCssComments('a{b:c}/* x */d{content:"/* y */"}')).toBe('a{b:c}d{content:"/* y */"}');
  });
});

describe("what ships inline carries no comment and no name", () => {
  it("the boot and season scripts", () => {
    for (const s of [BOOT_SCRIPT, SEASON_SCRIPT]) {
      expect(hasJsComment(s)).toBe(false);
      expect(s).not.toMatch(OWNER);
    }
  });

  it("the inline styles", () => {
    for (const s of [NO_SCRIPT_PLAY_CSS, NO_BOOT_CSS]) {
      expect(s).not.toMatch(/\/\*/);
      expect(s).not.toMatch(OWNER);
    }
    // The root layout's boot-screen style goes through the stripper.
    const layout = readFileSync(path.join(process.cwd(), "src/app/[look]/layout.tsx"), "utf8");
    expect(layout).toMatch(/<style\s+dangerouslySetInnerHTML=\{\{\s*__html: stripCssComments\(`/);
  });

  it("every inline <script> or <style> in src takes one of the known strings", () => {
    // A new inline script must be added here, stripped, or this fails.
    const KNOWN = /__html: (SEASON_SCRIPT|BOOT_SCRIPT|JSON\.stringify\(jsonLd\)|jsonLdScript\(|stripCssComments\(|`<style>\$\{NO_SCRIPT_PLAY_CSS)/;
    const root = path.join(process.cwd(), "src");
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of require("node:fs").readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) { if (f.name !== "__tests__") walk(p); }
        else if (/\.tsx?$/.test(f.name)) files.push(p);
      }
    };
    walk(root);
    const bad: string[] = [];
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      for (const m of s.matchAll(/dangerouslySetInnerHTML=\{\{\s*([^}]{0,80})/g)) if (!KNOWN.test(m[1])) bad.push(`${path.relative(root, f)}: ${m[1].slice(0, 60)}`);
    }
    expect(bad).toEqual([]);
  });
});
