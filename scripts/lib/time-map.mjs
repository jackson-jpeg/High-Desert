/**
 * A time map from an edited better copy to the catalog's rip (the lead for
 * Jackson, 2026-12-07, Inbox 3386fb4d; docs/better-copies.md).
 *
 * Every second the app keeps (a saved position, a bookmark, a shared moment,
 * the station's offset, the level envelope, the failover's seek) is a second
 * into the RIP, the catalog's file. An edited copy (breaks cut, an intro
 * missing) runs on its own clock. The map is a list of segments
 * `[c, r, len]`: copy seconds c..c+len are rip seconds r..r+len. Rip time in
 * no segment was cut from the copy; copy time in none is not in the rip.
 *
 * It is built and checked from the audio itself: both files decoded to a
 * speech-band energy contour (100 frames a second), matched window by window
 * (normalised cross-correlation), cut points found between windows that
 * disagree, then spot-checked at points the matching never chose.
 *
 * Pure functions only; the network and ffmpeg are in find-better-copies.mjs.
 * `toCopy`/`toRip` here and in src/audio/time-map.ts are held equal by
 * scripts/__tests__/time-map.test.ts.
 */

/** Feature frames a second (10 ms frames of speech-band energy). */
export const FPS = 100;
/** Coarse frames a second, for the first search. */
export const COARSE_FPS = 10;

/** Anchor windows: 30 s of copy, every 20 s. */
export const ANCHOR_SEC = 30;
export const ANCHOR_STEP_SEC = 20;
/** An anchor counts at or above this correlation. */
export const ANCHOR_MIN_NCC = 0.75;
/** Anchors whose offsets agree this closely are one segment. */
export const SAME_OFFSET_SEC = 0.15;

/** The spot checks: a point passes when its best lag is this close to the map and correlates at least this well. */
export const CHECK_SEC = 15;
export const CHECK_MAX_LAG_SEC = 0.25;
export const CHECK_MIN_NCC = 0.8;
/** Rip fractions checked, plus a point just after every cut. */
export const CHECK_AT = [0.08, 0.24, 0.4, 0.56, 0.72, 0.88];
/** The map must cover this share of the rip. */
export const MIN_COVER = 0.85;

/** 10 ms frames of log energy (dB) from mono PCM samples (any rate). */
export function energyFrames(samples, rate) {
  const n = Math.round(rate / FPS);
  const out = new Float32Array(Math.floor(samples.length / n));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let j = i * n; j < (i + 1) * n; j++) s += samples[j] * samples[j];
    out[i] = 10 * Math.log10(s / n + 1e-9);
  }
  return out;
}

/** Average 10 ms frames into 100 ms ones (in dB, which is what the contour is). */
export function coarse(frames) {
  const k = FPS / COARSE_FPS;
  const out = new Float32Array(Math.floor(frames.length / k));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += frames[i * k + j];
    out[i] = s / k;
  }
  return out;
}

/** Normalised cross-correlation of a[ai..ai+n) and b[bi..bi+n). */
export function ncc(a, ai, b, bi, n) {
  if (ai < 0 || bi < 0 || ai + n > a.length || bi + n > b.length || n < 2) return -1;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[ai + i]; sb += b[bi + i]; }
  const ma = sa / n, mb = sb / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[ai + i] - ma, y = b[bi + i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : -1;
}

/** The best offset (rip frame minus copy frame) for copy[ci..ci+n) over [lo, hi]. */
export function bestOffset(copy, ci, rip, n, lo, hi) {
  let best = { offset: 0, ncc: -1 };
  for (let o = lo; o <= hi; o++) {
    const v = ncc(copy, ci, rip, ci + o, n);
    if (v > best.ncc) best = { offset: o, ncc: v };
  }
  return best;
}

/**
 * Anchors: every ANCHOR_STEP_SEC of copy, the offset (seconds, rip minus
 * copy) where its window matches the rip best, found coarse then refined to
 * 10 ms. `search` bounds the offset in seconds.
 */
export function anchors(copyF, ripF, { search }) {
  const cc = coarse(copyF), rc = coarse(ripF);
  const n = ANCHOR_SEC * COARSE_FPS, step = ANCHOR_STEP_SEC * COARSE_FPS;
  const out = [];
  for (let ci = 0; ci + n <= cc.length; ci += step) {
    const lo = Math.max(Math.round(search[0] * COARSE_FPS), -ci);
    const hi = Math.min(Math.round(search[1] * COARSE_FPS), rc.length - n - ci);
    if (hi < lo) continue;
    const c = bestOffset(cc, ci, rc, n, lo, hi);
    if (c.ncc < ANCHOR_MIN_NCC) {
      out.push({ at: ci / COARSE_FPS, offset: null, ncc: c.ncc });
      continue;
    }
    const k = FPS / COARSE_FPS;
    const fi = ci * k, fn = n * k;
    const f = bestOffset(copyF, fi, ripF, fn, c.offset * k - 2 * k, c.offset * k + 2 * k);
    out.push({ at: ci / COARSE_FPS, offset: f.offset / FPS, ncc: f.ncc });
  }
  return out;
}

/** Runs of consecutive matched anchors with one offset. */
export function runs(list) {
  const out = [];
  for (const a of list) {
    if (a.offset == null) continue;
    const last = out[out.length - 1];
    if (last && last.lastIndex === list.indexOf(a) - 1 && Math.abs(a.offset - last.offset) <= SAME_OFFSET_SEC) {
      last.to = a.at + ANCHOR_SEC;
      last.lastIndex = list.indexOf(a);
      last.offsets.push(a.offset);
    } else {
      out.push({ from: a.at, to: a.at + ANCHOR_SEC, offset: a.offset, offsets: [a.offset], lastIndex: list.indexOf(a) });
    }
  }
  for (const r of out) {
    const s = [...r.offsets].sort((x, y) => x - y);
    r.offset = s[Math.floor(s.length / 2)];
    delete r.offsets;
    delete r.lastIndex;
  }
  return out;
}

/** How well copy second t..t+win matches the rip at `offset` seconds. */
function matchAt(copyF, ripF, t, offset, win) {
  const ci = Math.round(t * FPS);
  return ncc(copyF, ci, ripF, ci + Math.round(offset * FPS), Math.round(win * FPS));
}

const EDGE_WIN = 3;
const EDGE_MIN = 0.6;

/**
 * Where a run really ends and the next really starts: walk out from each
 * run's anchors in 0.1 s steps while a 3 s window still matches its offset.
 * When the two meet or cross (a cut, nothing inserted), the cut is where the
 * next run's offset first matches better.
 */
export function edges(copyF, ripF, list, copySec) {
  const out = list.map((r) => ({ ...r }));
  for (let i = 0; i < out.length; i++) {
    const r = out[i];
    const floor = i > 0 ? out[i - 1].from : 0;
    const ceil = i + 1 < out.length ? out[i + 1].to : copySec;
    let from = r.from;
    while (from - 0.1 >= floor && matchAt(copyF, ripF, from - 0.1, r.offset, EDGE_WIN) >= EDGE_MIN && from - 0.1 + r.offset >= 0) from -= 0.1;
    let to = r.to;
    while (to + 0.1 <= ceil && matchAt(copyF, ripF, to + 0.1 - EDGE_WIN, r.offset, EDGE_WIN) >= EDGE_MIN) to += 0.1;
    r.from = from;
    r.to = to;
  }
  for (let i = 0; i + 1 < out.length; i++) {
    const a = out[i], b = out[i + 1];
    if (a.to <= b.from) continue;
    // Overlap: choose the crossover inside it.
    let cut = b.from, bestScore = -Infinity;
    for (let p = b.from; p <= a.to; p += 0.1) {
      const s = matchAt(copyF, ripF, p - EDGE_WIN, a.offset, EDGE_WIN) + matchAt(copyF, ripF, p, b.offset, EDGE_WIN);
      if (s > bestScore) { bestScore = s; cut = p; }
    }
    a.to = cut;
    b.from = cut;
  }
  return out;
}

const round = (x) => Math.round(x * 100) / 100;

/** The segments `[c, r, len]` from runs with edges, in copy order. */
export function toSegments(list, ripSec) {
  const out = [];
  for (const r of list) {
    let c = r.from, len = r.to - r.from;
    let rr = c + r.offset;
    if (rr < 0) { c -= rr; len += rr; rr = 0; }
    if (rr + len > ripSec) len = ripSec - rr;
    if (len > 1) out.push([round(c), round(rr), round(len)]);
  }
  return out;
}

/** Copy second for a rip second: inside a segment exactly; in a cut, where the copy resumes. Segments are half-open: a boundary belongs to the next one. */
export function toCopy(map, r) {
  for (const [c, rr, len] of map) {
    if (r < rr) return c;
    if (r < rr + len) return c + (r - rr);
  }
  const [c, , len] = map[map.length - 1];
  return c + len;
}

/** Rip second for a copy second: inside a segment exactly; between segments, the next one's start. */
export function toRip(map, t) {
  for (const [c, rr, len] of map) {
    if (t < c) return rr;
    if (t < c + len) return rr + (t - c);
  }
  const [, rr, len] = map[map.length - 1];
  return rr + len;
}

/** Share of the rip the map covers. */
export function cover(map, ripSec) {
  return map.reduce((s, [, , len]) => s + len, 0) / ripSec;
}

/** A map is usable only in rip order, never overlapping in either clock. */
export function ordered(map) {
  for (let i = 1; i < map.length; i++) {
    const [pc, pr, pl] = map[i - 1], [c, r] = map[i];
    if (c < pc + pl - 0.05 || r < pr + pl - 0.05) return false;
  }
  return true;
}

/** Rip seconds to check: the spread points, and 5 s after each cut, all inside a segment. */
export function checkPoints(map, ripSec) {
  const inside = (r) => map.some(([, rr, len]) => r >= rr + 1 && r + CHECK_SEC <= rr + len - 1);
  const pts = [];
  for (const f of CHECK_AT) {
    let r = f * ripSec;
    for (let k = 0; k < 120 && !inside(r); k++) r += 10;
    if (inside(r)) pts.push({ at: round(r), why: "spread" });
  }
  for (let i = 1; i < map.length; i++) {
    const r = map[i][1] + 5;
    if (inside(r)) pts.push({ at: round(r), why: "after-cut" });
  }
  return pts;
}

/**
 * One spot check: the rip's CHECK_SEC from `at`, against the copy where the
 * map says it is, at every lag within 2 s. It passes when the best lag is
 * within CHECK_MAX_LAG_SEC of the map and correlates at CHECK_MIN_NCC.
 */
export function spotCheck(copyF, ripF, map, at) {
  const ri = Math.round(at * FPS), ci = Math.round(toCopy(map, at) * FPS), n = CHECK_SEC * FPS;
  let best = { lag: 0, ncc: -1 };
  for (let lag = -2 * FPS; lag <= 2 * FPS; lag++) {
    const v = ncc(ripF, ri, copyF, ci + lag, n);
    if (v > best.ncc) best = { lag, ncc: v };
  }
  const lagSec = best.lag / FPS;
  return { at, lagSec: round(lagSec), ncc: round(best.ncc), ok: Math.abs(lagSec) <= CHECK_MAX_LAG_SEC && best.ncc >= CHECK_MIN_NCC };
}

/** Build and check a map. `ok` only when it is ordered, covers MIN_COVER of the rip and every spot check passes. */
export function buildMap(copyF, ripF) {
  const copySec = copyF.length / FPS, ripSec = ripF.length / FPS;
  const diff = ripSec - copySec;
  const search = [Math.min(0, diff) - 90, Math.max(0, diff) + 90];
  const a = anchors(copyF, ripF, { search });
  const map = toSegments(edges(copyF, ripF, runs(a), copySec), ripSec);
  if (!map.length) return { ok: false, why: "no match", map, checks: [] };
  const checks = checkPoints(map, ripSec).map((p) => ({ ...spotCheck(copyF, ripF, map, p.at), why: p.why }));
  const cov = cover(map, ripSec);
  const why = !ordered(map) ? "out of order" : cov < MIN_COVER ? `covers ${Math.round(cov * 100)}%` : checks.length < 4 ? "too few checks" : checks.find((c) => !c.ok) ? "a spot check failed" : null;
  return { ok: !why, why, map, checks, cover: round(cov), anchors: a.length, matched: a.filter((x) => x.offset != null).length };
}
