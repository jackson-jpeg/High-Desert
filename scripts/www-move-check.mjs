#!/usr/bin/env node
/**
 * The www to bare move, proven on a real browser profile (src/services/origin-move/).
 *
 *   node scripts/www-move-check.mjs prime --dir D [--browser chromium|webkit] [--base https://highdesert.space]
 *   node scripts/www-move-check.mjs check --dir D [--browser ...] [--base ...]
 *
 * prime: a profile on disk visits www, waits for its library, and writes a
 *   listener's data the way the app stores it (history, a favourite, an hd-*
 *   key), plus a listen of its own on bare (the days spent there since the
 *   redirect). Run it against a build WITHOUT the move, before deploying one.
 * check: the same profile visits www again on the build WITH the move, waits
 *   for www to mark itself moved (a v 2 marker; in WebKit after the top-level
 *   hand-off, which waits for 2 minutes without input), then opens bare and asserts every one of
 *   www's writes is there, bare's own listen is still there, and www still
 *   holds all of its own data. Exit 1 on any miss.
 *
 * Kept out of the counts: hd-not-counted before any page script, and the
 * stats writes answered in the page (CLAUDE.md, e2e fixture rules).
 */
import { chromium, webkit } from "playwright";

const args = process.argv.slice(2);
const mode = args[0];
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const dir = opt("dir");
const browserName = opt("browser", "chromium");
const base = new URL(opt("base", "https://highdesert.space"));
const BARE = base.origin;
const WWW = `${base.protocol}//www.${base.host}`;
const STAMP = 1_700_000_000_000; // the primed rows' timestamps: far in the past, recognisable
if (!dir || !["prime", "check"].includes(mode)) {
  console.error("usage: www-move-check.mjs prime|check --dir D [--browser chromium|webkit] [--base URL]");
  process.exit(2);
}

const ctx = await (browserName === "webkit" ? webkit : chromium).launchPersistentContext(dir, {
  viewport: { width: 390, height: 844 },
});
await ctx.addInitScript(() => {
  try {
    localStorage.setItem("hd-not-counted", "1");
  } catch {}
});
await ctx.route(/\/api\/stats\/(play|heartbeat|view|funnel|visitor|ui|dsp|stop|finish|sponsor)/, (r) =>
  r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }),
);

/** In the page: open HighDesertDB at its current version, run fn(db), close. */
const IDB = `(fn) => new Promise((res, rej) => { const q = indexedDB.open("HighDesertDB"); q.onerror = () => rej(q.error);
  q.onsuccess = async () => { const db = q.result; try { res(await fn(db)); } catch (e) { rej(e); } finally { db.close(); } }; })`;

async function openLibrary(origin) {
  const page = await ctx.newPage();
  await page.goto(`${origin}/library`, { waitUntil: "load" });
  // The seed: wait until the library has rows. Polled here: waitForFunction
  // would take the promise itself as truthy and never wait.
  const deadline = Date.now() + 90_000;
  for (;;) {
    // Never open it first: that would create an empty database under the app.
    const exists = await page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === "HighDesertDB")).catch(() => false);
    const n = !exists ? 0 : await page.evaluate(
      `(${IDB})((db) => new Promise((r) => { if (!db.objectStoreNames.contains("episodes")) return r(0);
        const c = db.transaction("episodes").objectStore("episodes").count(); c.onsuccess = () => r(c.result); }))`,
    ).catch(() => 0);
    if (n > 1000) break;
    if (Date.now() > deadline) throw new Error(`${origin}: library never seeded (${n} rows)`);
    await page.waitForTimeout(1000);
  }
  return page;
}

/** First N episodes' {id, fileHash}, by id. */
const firstEpisodes = async (page, n) => {
  const rows = await page.evaluate(
    `(${IDB})((db) => new Promise((r, j) => { const q = db.transaction("episodes").objectStore("episodes").getAll(null, ${n});
      q.onsuccess = () => r(q.result.map((e) => ({ id: e.id, fileHash: e.fileHash }))); q.onerror = () => j(q.error); }))`,
  );
  if (!Array.isArray(rows) || rows.length < n) throw new Error(`expected ${n} episodes, got ${JSON.stringify(rows)}`);
  return rows;
};

/** Everything the check compares, keyed by fileHash so ids may differ per origin. */
const snapshot = (page) =>
  page.evaluate(
    `(${IDB})((db) => new Promise((r) => { const t = db.transaction(["episodes", "history"]);
      const eps = t.objectStore("episodes").getAll(); const hist = t.objectStore("history").getAll();
      t.oncomplete = () => { const hashOf = new Map(eps.result.map((e) => [e.id, e.fileHash]));
        r({ favourites: eps.result.filter((e) => e.favoritedAt).map((e) => e.fileHash),
            history: hist.result.map((h) => hashOf.get(h.episodeId) + "@" + h.timestamp + "+" + h.duration),
            local: Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("hd-")).map((k) => [k, localStorage.getItem(k)])) }); }; }))`,
  );

if (mode === "prime") {
  const www = await openLibrary(WWW);
  const [a, b] = await firstEpisodes(www, 2);
  await www.evaluate(
    `(${IDB})((db) => new Promise((r, j) => { const t = db.transaction(["episodes", "history"], "readwrite");
      const eps = t.objectStore("episodes"); const g = eps.get(${a.id});
      g.onsuccess = () => eps.put({ ...g.result, favoritedAt: ${STAMP} });
      t.objectStore("history").add({ episodeId: ${a.id}, timestamp: ${STAMP}, duration: 150 * 3600 });
      t.objectStore("history").add({ episodeId: ${b.id}, timestamp: ${STAMP + 1000}, duration: 49 * 3600 });
      t.oncomplete = () => r(); t.onerror = () => j(t.error); }))`,
  );
  await www.evaluate(() => localStorage.setItem("hd-move-check", "from-www"));
  const bare = await openLibrary(BARE);
  const [, , c] = await firstEpisodes(bare, 3);
  await bare.evaluate(
    `(${IDB})((db) => new Promise((r) => { const t = db.transaction("history", "readwrite");
      t.objectStore("history").add({ episodeId: ${c.id}, timestamp: ${STAMP + 2000}, duration: 3600 }); t.oncomplete = () => r(); }))`,
  );
  console.log(JSON.stringify({ mode, browser: browserName, www: await snapshot(www), bare: await snapshot(bare) }));
  await ctx.close();
  process.exit(0);
}

// check
const www = await openLibrary(WWW);
const wwwBefore = await snapshot(www);
// A proven move only: a marker with v 2 (an older one predates the partition
// check). WebKit goes top level at a break (idle 2 min here, no input), so the
// page navigates away and back meanwhile: poll, and ride out the navigations.
const proven = () => { try { return JSON.parse(localStorage.getItem("hd-moved-to-bare") ?? "null")?.v === 2; } catch { return false; } };
const markerDeadline = Date.now() + 300_000;
for (;;) {
  if (await www.evaluate(proven).catch(() => false)) break;
  if (Date.now() > markerDeadline) { console.log(JSON.stringify({ mode, browser: browserName, misses: ["www never marked a proven move (v 2)"], url: www.url() })); await ctx.close(); process.exit(1); }
  await www.waitForTimeout(2000);
}
const marker = await www.evaluate(() => localStorage.getItem("hd-moved-to-bare"));
const handedOff = marker.includes('"handoff"');
const wwwAfter = await snapshot(www);
const bare = await openLibrary(BARE);
const bareAfter = await snapshot(bare);
await ctx.close();

const misses = [];
const ours = (xs) => xs.filter((x) => x.includes(`@${String(STAMP).slice(0, 6)}`));
for (const h of ours(wwwBefore.history)) if (!bareAfter.history.includes(h)) misses.push(`bare lacks www history ${h}`);
for (const f of wwwBefore.favourites) if (!bareAfter.favourites.includes(f)) misses.push(`bare lacks favourite ${f}`);
if (bareAfter.local["hd-move-check"] !== "from-www") misses.push("bare lacks the hd-move-check key");
if (!bareAfter.history.some((h) => h.includes(`@${STAMP + 2000}+`))) misses.push("bare lost its own listen");
for (const h of wwwBefore.history) if (!wwwAfter.history.includes(h)) misses.push(`www lost ${h}`);
for (const f of wwwBefore.favourites) if (!wwwAfter.favourites.includes(f)) misses.push(`www lost favourite ${f}`);
console.log(JSON.stringify({ mode, browser: browserName, handedOff, marker, misses, wwwHistory: ours(wwwBefore.history), bareHistory: ours(bareAfter.history) }));
process.exit(misses.length ? 1 : 0);
