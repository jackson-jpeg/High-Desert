import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
// @ts-expect-error plain ESM script, no types
import { findings } from "../owner-name-check.mjs";

const SCRIPT = path.join(process.cwd(), "scripts/owner-name-check.mjs");
const dirs: string[] = [];
const build = (files: Record<string, string>) => {
  const d = mkdtempSync(path.join(tmpdir(), "hd-owner-"));
  dirs.push(d);
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    writeFileSync(path.join(d, f), body);
  }
  return d;
};
const run = (d: string) => spawnSync(process.execPath, [SCRIPT, d], { encoding: "utf8" }).status;
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe("owner-name-check", () => {
  it("passes the donation links, in a bundle and in a page", () => {
    expect(findings('let i="sanger",s=`https://venmo.com/u/${i}`,n="JacksonSanger",o=`https://www.paypal.me/${n}`', "x")).toEqual([]);
    expect(findings('Chip in on Venmo: @<!-- -->sanger</a><a href="https://www.paypal.me/JacksonSanger">PayPal: paypal.me/<!-- -->JacksonSanger</a>', "x")).toEqual([]);
  });

  it("fails the name anywhere else, any case", () => {
    expect(findings("// and no splash at all (2026-11-30, Jackson): sessionStorage", "boot")).toHaveLength(1);
    expect(findings("<p>Made by J. SANGER</p>", "page")).toHaveLength(1);
  });

  it("reads a build's served files: a bundle, CSS, a page and its flight data", () => {
    const clean = build({
      "static/chunks/a.js": 'var v="https://venmo.com/u/sanger";',
      "static/css/a.css": "a{color:red}",
      "server/app/win98.html": "<p>From the station</p>",
      "server/app/win98.rsc": '["$","p",null,{"children":"From the station"}]',
    });
    expect(run(clean)).toBe(0);
    // Control: the same build with the name in each served kind fails.
    for (const f of ["static/chunks/b.js", "static/css/b.css", "server/app/live.html", "server/app/live.rsc"]) {
      expect(run(build({ "static/chunks/a.js": "var a=1;", [f]: "/* Jackson */" }))).toBe(1);
    }
  });

  it("does not read server code, which no browser gets", () => {
    expect(run(build({ "static/chunks/a.js": "var a=1;", "server/app/page.js": "// Jackson" }))).toBe(0);
  });

  it("says it could not look when there is nothing served (exit 2), never clean", () => {
    expect(run(build({ "other/x.txt": "x" }))).toBe(2);
  });
});
