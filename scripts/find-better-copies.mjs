#!/usr/bin/env node
/**
 * Finds a better-quality copy of a catalog show elsewhere on archive.org and
 * writes the ones that pass to src/data/better-copies.json, which the player
 * and the station prefer (src/audio/sources.ts; docs/better-copies.md).
 *
 * Why (the lead for Jackson, 2026-12-07, Inbox 25291924): 57% of the catalog
 * is a 32 kbps rip or worse, and listeners called it terrible. The station
 * should prefer a better copy where one exists and keep the rip as the fallback.
 *
 * A copy is listed only when all of these hold:
 *
 *   1. Same broadcast: the show's air date is in the file name, in one of the
 *      Art Bell collections below.
 *   2. Same timeline: its length is within 2 s of the catalog's. Every saved
 *      position, bookmark, shared moment, station offset and level envelope is
 *      a second into the show, and the mirror (the rip) must be able to take
 *      over at the same second. An edited copy (breaks cut, an intro missing)
 *      is not listed, however good it sounds.
 *   3. Plays everywhere: walked frame by frame (scripts/measure-duration.mjs),
 *      it passes the station's own rule (`audioVerdict`) with one sample rate
 *      and channel layout throughout, and its frames add up to the catalog's
 *      length within 2 s.
 *   4. Really better: its audible bandwidth reaches a higher band than the
 *      rip's, and it is at least BAND_MARGIN_DB louder than the rip there
 *      (ffmpeg, a 40 s slice from the middle of each). A higher bitrate
 *      alone is not enough: 16 of the first 18 candidates were the same rip
 *      encoded again at a higher bitrate, with the same bandwidth.
 *
 *   node scripts/find-better-copies.mjs            # report only
 *   node scripts/find-better-copies.mjs --write    # also write the JSON
 *
 * Network: archive.org only, one request at a time, a pause between. Needs
 * ffmpeg. Run it niced; it streams whole candidate files through the walker
 * and stores no audio.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createWalker, audioVerdict } from "./measure-duration.mjs";
import { buildMap, energyFrames, FPS } from "./lib/time-map.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src/data/better-copies.json");
const UA = "high-desert-catalog/1.0";

/** Art Bell collections searched (archive.org identifiers). */
export const COLLECTIONS = [
  "art-bell-episodes",
  "art-bell-1990-2000",
  "art-bell-2001-to-2010",
  "art-bell-archive",
  "the-ultimate-art-bell-collection_202201",
  "coast-to-coast-am-w-art-bell-open-lines-collection",
  "art-bell-dreamland",
  "art-bell-area-2000-12-hour-binge-2",
  "ArtBell_Somewhere_In_Time",
  "ultimate-ultimate-art-bell-collection",
  "Art-Bell_Midnight_In_the_Desert",
  "coast-to-coast-am-2006-to-2010",
];

export const SAME_TIMELINE_SEC = 2;
/** Bands, in Hz, a copy's audio is tested for (relative level above each). */
export const BANDS = [5000, 7000, 11000, 15000];
/** A band counts as reached when the audio above it is no quieter than this, relative to the whole. */
export const BAND_FLOOR_DB = -58;

/** Every yyyy-mm-dd a file name carries (2001-11-27, 2001.11.27, 20011127, 11-27-2001, 11-27-01). */
export function datesIn(name) {
  const out = new Set();
  for (const m of name.matchAll(/(19\d\d|20[0-2]\d)[-._ ]?([01]\d)[-._ ]?([0-3]\d)/g)) out.add(`${m[1]}-${m[2]}-${m[3]}`);
  for (const m of name.matchAll(/\b([01]?\d)[-._]([0-3]?\d)[-._](19\d\d|20[0-2]\d)\b/g)) out.add(`${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`);
  for (const m of name.matchAll(/\b([01]?\d)[-._]([0-3]?\d)[-._](\d\d)\b/g)) {
    const y = +m[3] < 30 ? 2000 + +m[3] : 1900 + +m[3];
    out.add(`${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`);
  }
  return out;
}

export const kbpsOf = (bytes, seconds) => (bytes && seconds ? Math.round((bytes * 8) / seconds / 1000) : 0);

/**
 * The highest band of BANDS whose level clears BAND_FLOOR_DB, or 0 for none.
 * A band at or near the file's Nyquist frequency never counts: a 22,050 Hz
 * file holds nothing above 11,025 Hz, and ffmpeg's highpass asked for a cutoff
 * past Nyquist passes noise that reads as content (the first run credited a
 * 22 kHz rip with 15 kHz of bandwidth).
 */
export function bandwidthOf(levels, sampleRate) {
  let top = 0;
  for (const b of BANDS) {
    if (!(b < (sampleRate / 2) * 0.9)) continue;
    if (typeof levels[b] === "number" && levels[b] >= BAND_FLOOR_DB) top = b;
  }
  return top;
}

/** How far above the rip a copy must be in its own top band (a 3 dB edge is noise between two slices). */
export const BAND_MARGIN_DB = 6;

/**
 * The copy is better when it reaches a higher band than the rip, and in that
 * band it is clearly louder than the rip (the rip past its own Nyquist has
 * nothing there at all).
 */
export function clearlyBetter(rip, copy) {
  const ripBand = bandwidthOf(rip, rip.sampleRate);
  const copyBand = bandwidthOf(copy, copy.sampleRate);
  if (copyBand <= ripBand) return false;
  const ripThere = copyBand < (rip.sampleRate / 2) * 0.9 && typeof rip[copyBand] === "number" ? rip[copyBand] : -Infinity;
  return copy[copyBand] - ripThere >= BAND_MARGIN_DB;
}

/** Edited copies: same date, a clearly higher bitrate, its length off the rip's by more than 2 s and at most 10%. */
export const EDITED_MAX_SHARE = 0.1;
export function editedFor(row, files) {
  const mine = kbpsOf(row.fileSize, row.duration);
  return files
    .filter((f) => !(f.identifier === row.archiveIdentifier && f.name === row.fileName))
    .filter((f) => f.length && Math.abs(f.length - row.duration) > SAME_TIMELINE_SEC && Math.abs(f.length - row.duration) <= row.duration * EDITED_MAX_SHARE)
    .filter((f) => f.kbps >= Math.max(48, mine + 16))
    .sort((a, b) => b.kbps - a.kbps);
}

/** Same date, same timeline, a clearly higher bitrate: worth walking and measuring. */
export function candidatesFor(row, files) {
  const mine = kbpsOf(row.fileSize, row.duration);
  return files
    .filter((f) => !(f.identifier === row.archiveIdentifier && f.name === row.fileName))
    .filter((f) => f.length && Math.abs(f.length - row.duration) <= SAME_TIMELINE_SEC)
    .filter((f) => f.kbps >= Math.max(48, mine + 16))
    .sort((a, b) => b.kbps - a.kbps);
}

const enc = (s) => s.split("/").map(encodeURIComponent).join("/");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const downloadUrl = (identifier, name) => `https://archive.org/download/${identifier}/${enc(name)}`;

async function walk(url) {
  const w = createWalker();
  const r = await fetch(url, { headers: { "user-agent": UA } });
  if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  for await (const chunk of r.body) w.push(Buffer.from(chunk));
  return w.end();
}

/**
 * One download: the frame walk and the speech-band energy contour (10 ms
 * frames, time-map.mjs) together. ffmpeg decodes to 8 kHz mono, 200 to
 * 3,400 Hz, so a 16 kbps rip and a 128 kbps copy are compared on what both
 * carry. Only the contour is kept (cached by URL, loudness numbers, no audio).
 */
async function walkAndFeatures(url, cacheDir, { walkIt = true } = {}) {
  const key = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);
  const fPath = path.join(cacheDir, `${key}.f32`), wPath = path.join(cacheDir, `${key}.walk.json`);
  if (fs.existsSync(fPath) && (!walkIt || fs.existsSync(wPath))) {
    const b = fs.readFileSync(fPath);
    return { features: new Float32Array(b.buffer, b.byteOffset, b.length / 4), walked: walkIt ? JSON.parse(fs.readFileSync(wPath, "utf8")) : null };
  }
  const w = walkIt ? createWalker() : null;
  const ff = spawn("nice", ["-n", "19", "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-af", "highpass=f=200,lowpass=f=3400", "-ar", "8000", "-f", "s16le", "pipe:1"], { stdio: ["pipe", "pipe", "inherit"] });
  const pcm = [];
  ff.stdout.on("data", (d) => pcm.push(d));
  const done = new Promise((res) => ff.on("close", res));
  ff.stdin.on("error", () => {});
  const r = await fetch(url, { headers: { "user-agent": UA } });
  if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  for await (const chunk of r.body) {
    const b = Buffer.from(chunk);
    w?.push(b);
    if (!ff.stdin.write(b)) await new Promise((res) => ff.stdin.once("drain", res));
  }
  ff.stdin.end();
  await done;
  const all = Buffer.concat(pcm);
  const samples = new Int16Array(all.buffer, all.byteOffset, Math.floor(all.length / 2));
  const features = energyFrames(samples, 8000);
  fs.writeFileSync(fPath, Buffer.from(features.buffer));
  let walked = null;
  if (w) {
    const res = w.end();
    walked = { seconds: res.seconds, segments: res.segments, error: res.error ?? null };
    fs.writeFileSync(wPath, JSON.stringify(walked));
  }
  return { features, walked };
}

async function levels(url, bytes, tmp) {
  const start = Math.floor(bytes * 0.45);
  const r = await fetch(url, { headers: { "user-agent": UA, range: `bytes=${start}-${start + 1_500_000}` } });
  fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
  const sampleRate = Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", tmp]).toString().trim()) || 0;
  const all = meanVolume(tmp, "");
  const out = { sampleRate };
  for (const b of BANDS) {
    const v = meanVolume(tmp, `highpass=f=${b},highpass=f=${b},`);
    out[b] = v == null || all == null ? null : Math.round((v - all) * 10) / 10;
  }
  return out;
}

function meanVolume(file, af) {
  const r = execFileSync("sh", ["-c", `nice -n 19 ffmpeg -hide_banner -i "$0" -t 40 -af "$1volumedetect" -f null - 2>&1 || true`, file, af]).toString();
  const m = r.match(/mean_volume: (-?[\d.]+) dB/);
  return m ? +m[1] : null;
}

const argValue = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const write = process.argv.includes("--write");
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "public/seed/library.json"), "utf8"));
  const byDate = new Map();
  for (const id of COLLECTIONS) {
    const r = await fetch(`https://archive.org/metadata/${id}`, { headers: { "user-agent": UA } });
    const j = await r.json();
    for (const f of j.files ?? []) {
      if (!/\.mp3$/i.test(f.name) || f.source === "derivative") continue;
      const length = parseFloat(f.length) || 0;
      const size = +f.size || 0;
      const file = { identifier: id, name: f.name, size, length, kbps: kbpsOf(size, length) };
      for (const d of datesIn(f.name)) byDate.set(d, [...(byDate.get(d) ?? []), file]);
    }
    await pause(700);
  }

  if (process.argv.includes("--list")) {
    for (const row of catalog) {
      const e = row.airDate && row.duration ? editedFor(row, byDate.get(row.airDate) ?? []) : [];
      if (e.length) console.log(`${row.airDate} rip ${Math.round(row.duration)}s ${kbpsOf(row.fileSize, row.duration)} kbps: ${e.map((f) => `${f.identifier} ${Math.round(f.length)}s ${f.kbps}k`).join(", ")}`);
    }
    return;
  }
  if (write && argValue("--only")) throw new Error("--write writes the whole list: not with --only");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hd-better-"));
  const cacheDir = argValue("--cache") ?? path.join(tmp, "cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const only = argValue("--only");
  const edited = process.argv.includes("--edited");
  const repaired = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/repaired-episodes.json"), "utf8")).map((e) => e.fileHash));
  const listed = [];
  const report = { candidates: 0, sameRip: 0, failedWalk: 0, listed: 0, edited: 0, mapFailed: 0, mapped: 0 };
  const better = async (row, c) => {
    const url = downloadUrl(c.identifier, c.name);
    const ripLevels = await levels(row.sourceUrl, row.fileSize, path.join(tmp, "rip.mp3"));
    await pause(500);
    const copyLevels = await levels(url, c.size, path.join(tmp, "copy.mp3"));
    await pause(500);
    const ripBand = bandwidthOf(ripLevels, ripLevels.sampleRate), copyBand = bandwidthOf(copyLevels, copyLevels.sampleRate);
    const ok = clearlyBetter(ripLevels, copyLevels);
    if (!ok) {
      report.sameRip++;
      console.log(`same rip  ${row.airDate} ${c.kbps} kbps ${c.identifier}/${c.name} (bands ${ripBand} vs ${copyBand})`);
    }
    return { ok, url, ripBand, copyBand };
  };
  const entry = (row, c, url, walked, ripBand, copyBand) => {
    const seg = walked.segments[0];
    return {
      fileHash: row.fileHash,
      url,
      identifier: c.identifier,
      file: c.name,
      kbps: c.kbps,
      ripKbps: kbpsOf(row.fileSize, row.duration),
      seconds: walked.seconds,
      sampleRate: seg.sampleRate,
      channels: seg.mono ? "mono" : "stereo",
      bandwidthHz: copyBand,
      ripBandwidthHz: ripBand,
    };
  };
  try {
    for (const row of catalog) {
      if (!row.airDate || !row.duration || repaired.has(row.fileHash)) continue;
      if (only && row.airDate !== only) continue;
      let done = false;
      for (const c of candidatesFor(row, byDate.get(row.airDate) ?? [])) {
        report.candidates++;
        const b = await better(row, c);
        if (!b.ok) continue;
        const walked = await walk(b.url);
        await pause(500);
        const verdict = audioVerdict(walked, row.duration);
        const fits = Math.abs(walked.seconds - row.duration) <= SAME_TIMELINE_SEC;
        if (!verdict.ok || walked.segments.length !== 1 || !fits) {
          report.failedWalk++;
          console.log(`walk fail ${row.airDate} ${c.identifier}/${c.name}: ${verdict.reason ?? ""} segments ${walked.segments.length} ${walked.seconds}s vs ${row.duration}s`);
          continue;
        }
        listed.push(entry(row, c, b.url, walked, b.ripBand, b.copyBand));
        report.listed++;
        console.log(`LISTED    ${row.airDate} ${c.kbps} kbps, bands ${b.ripBand} -> ${b.copyBand}: ${c.identifier}/${c.name}`);
        done = true;
        break;
      }
      if (done || !edited) continue;
      // An edited copy: playable only with a time map checked against the audio.
      for (const c of editedFor(row, byDate.get(row.airDate) ?? [])) {
        report.edited++;
        const b = await better(row, c);
        if (!b.ok) continue;
        const copy = await walkAndFeatures(b.url, cacheDir);
        await pause(500);
        const verdict = audioVerdict(copy.walked, c.length);
        if (!verdict.ok || copy.walked.segments.length !== 1) {
          report.failedWalk++;
          console.log(`walk fail ${row.airDate} ${c.identifier}/${c.name}: ${verdict.reason ?? ""} segments ${copy.walked.segments.length}`);
          continue;
        }
        const rip = await walkAndFeatures(row.sourceUrl, cacheDir, { walkIt: false });
        await pause(500);
        const m = buildMap(copy.features, rip.features);
        const fails = m.checks.filter((x) => !x.ok).map((x) => `${x.at}s lag ${x.lagSec} ncc ${x.ncc}`).join("; ");
        if (!m.ok) {
          report.mapFailed++;
          console.log(`map fail  ${row.airDate} ${c.identifier}/${c.name}: ${m.why} (${m.map.length} segments, cover ${m.cover}, anchors ${m.matched}/${m.anchors}) ${fails}`);
          continue;
        }
        const e = entry(row, c, b.url, copy.walked, b.ripBand, b.copyBand);
        e.ripSeconds = Math.round((rip.features.length / FPS) * 100) / 100;
        e.map = m.map;
        e.checks = m.checks.map(({ at, lagSec, ncc, why }) => ({ at, lagSec, ncc, why }));
        listed.push(e);
        report.mapped++;
        console.log(`MAPPED    ${row.airDate} ${c.kbps} kbps, bands ${b.ripBand} -> ${b.copyBand}, ${m.map.length} segments, cover ${m.cover}, ${m.checks.length} checks ok: ${c.identifier}/${c.name}`);
        break;
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(JSON.stringify(report));
  if (write) {
    listed.sort((a, b) => a.fileHash.localeCompare(b.fileHash));
    fs.writeFileSync(OUT, JSON.stringify(listed, null, 2) + "\n");
    console.log(`wrote ${listed.length} to ${path.relative(ROOT, OUT)}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
