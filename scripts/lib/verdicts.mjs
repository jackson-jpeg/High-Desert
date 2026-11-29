/**
 * The nightly mutation run's kept verdicts (the lead, 2026-11-29: "fix it so
 * it finishes nightly").
 *
 * Why: the incremental run re-checked everything changed since the last
 * green run, and no run had finished since 2026-11-18, so the base never
 * moved: 852 mutations a night at about 17 an hour, killed at 16 hours with
 * nothing kept, and the next night started the same 852 again.
 *
 * A mutation's verdict is a function of what its test run can see: the
 * entry itself, the file it breaks, the test's static import closure
 * (scripts/lib/import-closure.mjs), and what every test runs on (the
 * lockfile, package.json, the vitest config and setup files). The key is a
 * digest of exactly those bytes. A red verdict under the same key is still
 * red, so it is kept, and every red verdict is written the moment it is
 * known: a run stopped at the cap keeps all it did, and the next night picks
 * up where it stopped.
 *
 * - Only red is reused across runs. A survivor (GREEN, NO-RUN) is kept for
 *   the run that found it only (its `run` id), so the batches of one night
 *   do not re-run it, and the next night checks it again.
 * - A red verdict older than `keepDays` (30) is checked again: what the
 *   static closure cannot see (a file a test reads as text) is still looked
 *   at every month, a slice of the list each night rather than all at once.
 * - Keys change when any byte they cover changes, so an edit to a shared
 *   helper re-checks exactly the mutations whose tests import it.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import { importsOf } from "./import-closure.mjs";

export const VERDICTS_VERSION = 1;
const DAY_MS = 86_400_000;

/** Every file `test` (relative to `root`) can reach through its imports, the test included: sorted, relative. */
export function closureOf(test, root, edges = new Map()) {
  const start = path.resolve(root, test);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const f = queue.pop();
    if (!edges.has(f)) edges.set(f, importsOf(f, root));
    for (const g of edges.get(f)) {
      if (!seen.has(g)) {
        seen.add(g);
        queue.push(g);
      }
    }
  }
  return [...seen].map((f) => path.relative(root, f)).sort();
}

/**
 * A keyer for one tree: `key(m)` is the digest of the entry, its target, its
 * test's closure and the `shared` files. File digests and import edges are
 * read once per keyer (one run of mutate-check); a missing file digests as
 * "missing", so a deleted helper changes the key too.
 * @param {string} root
 * @param {string[]} shared files every test depends on (relative)
 */
export function keyer(root, shared) {
  const digests = new Map();
  const edges = new Map();
  const digest = (rel) => {
    if (!digests.has(rel)) {
      let d;
      try {
        d = createHash("sha256").update(readFileSync(path.join(root, rel))).digest("hex");
      } catch {
        d = "missing";
      }
      digests.set(rel, d);
    }
    return digests.get(rel);
  };
  const sharedPart = [...shared].sort().map((f) => [f, digest(f)]);
  return (m) => {
    const files = new Set([m.file, ...closureOf(m.test, root, edges)]);
    const parts = [
      [m.id, m.test, m.file, m.find, m.replace, m.needs ?? null],
      [...files].sort().map((f) => [f, digest(f)]),
      sharedPart,
    ];
    return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
  };
}

/** The store at `file`, or an empty one (missing, unreadable or another version). */
export function loadVerdicts(file) {
  try {
    const doc = JSON.parse(readFileSync(file, "utf8"));
    if (doc?.version === VERDICTS_VERSION && doc.entries && typeof doc.entries === "object") return doc;
  } catch {
    /* empty below */
  }
  return { version: VERDICTS_VERSION, entries: {} };
}

/**
 * The verdict to reuse for `key`, or null to run the test.
 * @param {{entries: Record<string, {id: string, verdict: string, at: string, run?: string | null}>}} store
 * @param {string} key
 * @param {{now?: number, keepDays?: number, run?: string | null}} [opts]
 */
export function keptVerdict(store, key, { now = Date.now(), keepDays = 30, run = null } = {}) {
  const e = store.entries[key];
  if (!e) return null;
  if (e.verdict === "red") {
    const age = now - Date.parse(e.at);
    return Number.isFinite(age) && age < keepDays * DAY_MS ? e : null;
  }
  return run !== null && e.run === run ? e : null;
}

/**
 * Record a fresh verdict under `key` (replacing any older one).
 * @param {{entries: Record<string, unknown>}} store
 * @param {string} key
 * @param {{id: string, verdict: string, at?: string, run?: string | null}} v
 */
export function recordVerdict(store, key, { id, verdict, at = new Date().toISOString(), run = null }) {
  store.entries[key] = { id, verdict, at, run };
}

/** Keep only the entries whose key is current (`keys`: every mutation's key now), so the store does not grow with every edit. */
export function pruneVerdicts(store, keys) {
  const keep = new Set(keys);
  for (const k of Object.keys(store.entries)) if (!keep.has(k)) delete store.entries[k];
}

/** Write the store whole (temp + rename), synchronously: a signal never leaves half of it. */
export function saveVerdicts(file, store) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(store) + "\n", "utf8");
  renameSync(tmp, file);
}
