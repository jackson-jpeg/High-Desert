#!/usr/bin/env node
/**
 * The station speaks; the owner stays anonymous (CLAUDE.md). This fails when
 * anything a browser receives carries his name, except the donation links
 * (Venmo, PayPal), which are his own choice (the lead, 2026-12-25: the boot
 * script shipped a comment naming him to every visitor).
 *
 *   node scripts/owner-name-check.mjs <dir> [<dir> ...]       a build's served files
 *   node scripts/owner-name-check.mjs --base <url> <path> ...  pages and their chunks
 *
 * Served files: static/**.js|css, server/app/**.html|rsc|body (pages and their flight data).
 * Exit 0 clean, 1 with findings (one line each), 2 when it could not look.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const NAME = /jackson|sanger/gi;
// A donation link: the name within this many characters of "venmo" or "paypal".
const NEAR = 120;
const DONATION = /venmo|paypal/i;

export function findings(text, where) {
  const out = [];
  for (const m of text.matchAll(NAME)) {
    const around = text.slice(Math.max(0, m.index - NEAR), m.index + m[0].length + NEAR);
    if (DONATION.test(around)) continue;
    out.push(`${where}: …${text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, " ")}…`);
  }
  return out;
}

const SERVED = /\.(js|css|html|rsc|body)$/;
function* servedFiles(dir) {
  for (const sub of ["static", "server/app"]) {
    const root = path.join(dir, sub);
    let st;
    try { st = statSync(root); } catch { continue; }
    if (!st.isDirectory()) continue;
    const stack = [root];
    while (stack.length) {
      const d = stack.pop();
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (SERVED.test(e.name) && !(sub === "server/app" && e.name.endsWith(".js"))) yield p;
      }
    }
  }
}

async function main(argv) {
  const all = [];
  if (argv[0] === "--base") {
    const base = argv[1];
    const pages = argv.slice(2);
    if (!base || !pages.length) { console.error("usage: --base <url> <path> ..."); return 2; }
    const seen = new Set();
    for (const page of pages) {
      const res = await fetch(base + page).catch(() => null);
      if (!res || !res.ok) { console.error(`could not read ${page}`); return 2; }
      const html = await res.text();
      all.push(...findings(html, page));
      for (const chunk of new Set(html.match(/\/_next\/static\/[a-zA-Z0-9._/-]+\.(?:js|css)/g) ?? [])) {
        if (seen.has(chunk)) continue;
        seen.add(chunk);
        const r = await fetch(base + chunk).catch(() => null);
        if (!r || !r.ok) { console.error(`could not read ${chunk}`); return 2; }
        all.push(...findings(await r.text(), chunk));
      }
    }
  } else {
    if (!argv.length) { console.error("usage: <dir> ... | --base <url> <path> ..."); return 2; }
    let files = 0;
    for (const dir of argv) for (const f of servedFiles(dir)) { files++; all.push(...findings(readFileSync(f, "utf8"), path.relative(dir, f))); }
    if (!files) { console.error(`no served files under ${argv.join(" ")}`); return 2; }
  }
  for (const f of all) console.log(f);
  return all.length ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(2); });
}
