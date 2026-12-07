import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BAND_FLOOR_DB, bandwidthOf, candidatesFor, clearlyBetter, datesIn, kbpsOf } from "../find-better-copies.mjs";
import { doneSet, sourceFor, loadBetter } from "../level-envelopes.mjs";

/**
 * Better-quality copies (the lead for Jackson, 2026-12-07, Inbox 25291924;
 * docs/better-copies.md): what the generator accepts, and the level
 * envelope measured on the copy that plays.
 */

const ROOT = path.resolve(__dirname, "..", "..");

// A 2 h show at 32 kbps (28.8 MB), and copies of it.
const RIP = {
  fileHash: "archive:ultimate-ultimate-art-bell-collection:1994-06-07 x.mp3",
  fileName: "1994-06-07 x.mp3",
  archiveIdentifier: "ultimate-ultimate-art-bell-collection",
  airDate: "1994-06-07",
  duration: 7200,
  fileSize: 28_800_000,
};
const file = (over: Partial<{ identifier: string; name: string; length: number; kbps: number }>) => ({
  identifier: "art-bell-1990-2000",
  name: "1994-06-07 - Coast to Coast AM with Art Bell.mp3",
  size: 0,
  length: 7200,
  kbps: 128,
  ...over,
});

describe("which copies are worth checking", () => {
  it("the rip's bitrate comes from its size and length", () => {
    expect(kbpsOf(RIP.fileSize, RIP.duration)).toBe(32);
  });

  it("a copy with the rip's timeline and a clearly higher bitrate is a candidate", () => {
    expect(candidatesFor(RIP, [file({})])).toHaveLength(1);
    expect(candidatesFor(RIP, [file({ length: 7201.5 })])).toHaveLength(1);
  });

  it("an edited copy (minutes cut, an intro missing) is not, however good its bitrate", () => {
    expect(candidatesFor(RIP, [file({ length: 7200 - 240 })])).toEqual([]);
    expect(candidatesFor(RIP, [file({ length: 7203 })])).toEqual([]);
  });

  it("a copy no better than the rip, or under 48 kbps, is not; nor the catalog's own file", () => {
    expect(candidatesFor(RIP, [file({ kbps: 40 })])).toEqual([]);
    expect(candidatesFor({ ...RIP, fileSize: 43_200_000 }, [file({ kbps: 56 })])).toEqual([]); // a 48 kbps rip, a 56 kbps copy
    expect(candidatesFor(RIP, [file({ identifier: RIP.archiveIdentifier, name: RIP.fileName })])).toEqual([]);
  });

  it("the best bitrate comes first", () => {
    const got = candidatesFor(RIP, [file({ kbps: 64, name: "a" }), file({ kbps: 128, name: "b" })]);
    expect(got.map((f: { name: string }) => f.name)).toEqual(["b", "a"]);
  });

  it("finds the air date in the collections' spellings", () => {
    expect([...datesIn("1994-06-07 - Coast to Coast AM with Art Bell - Mars.mp3")]).toContain("1994-06-07");
    expect([...datesIn("C2CAM 2005-01-08- Parallel Universes- Art Bell- Hour 4.mp3")]).toContain("2005-01-08");
    expect([...datesIn("08-18-2001 - Dreamland with Whitley Strieber.mp3")]).toContain("2001-08-18");
  });
});

describe("a better copy must really be better: its bandwidth, not its bitrate", () => {
  // Relative levels (dB) above each band, as ffmpeg measured them on 1994-06-07.
  const rip = { 5000: -30, 7000: -42.8, 11000: -73.9, 15000: -40 };
  const copy = { 5000: -29, 7000: -40.3, 11000: -54.7, 15000: -70 };

  it("the 48 kHz stereo copy reaches 11 kHz; the 22 kHz rip stops at 7 kHz", () => {
    expect(bandwidthOf(copy, 48000)).toBe(11000);
    expect(bandwidthOf(rip, 22050)).toBe(7000);
  });

  it("a band at or past the file's Nyquist never counts (control: the same levels at 44.1 kHz do)", () => {
    // ffmpeg's highpass past Nyquist passes noise: the rip's -40 dB "at 15 kHz" is not content.
    expect(bandwidthOf(rip, 22050)).toBe(7000);
    expect(bandwidthOf(rip, 44100)).toBe(15000);
    expect(bandwidthOf({ 5000: -20 }, 11025)).toBe(0);
  });

  it("better means a higher band and clearly louder there: 1994-06-07 and 1995-04-09 pass, 2007-03-18's 3 dB edge does not", () => {
    expect(clearlyBetter({ ...rip, sampleRate: 22050 }, { ...copy, sampleRate: 48000 })).toBe(true);
    // 1995-04-09: an 11 kHz rip has nothing at 7 kHz; the copy does.
    expect(clearlyBetter({ 5000: -20, sampleRate: 11025 }, { 5000: -20, 7000: -46.8, 11000: -67.4, sampleRate: 44100 })).toBe(true);
    // 2007-03-18: both 44.1 kHz mono; at 11 kHz the copy -57.3, the rip -60.4.
    expect(clearlyBetter({ 7000: -46.8, 11000: -60.4, sampleRate: 44100 }, { 7000: -44.3, 11000: -57.3, sampleRate: 44100 })).toBe(false);
    // control: the same copy 6 dB clear of the rip passes.
    expect(clearlyBetter({ 7000: -46.8, 11000: -63.3, sampleRate: 44100 }, { 7000: -44.3, 11000: -57.3, sampleRate: 44100 })).toBe(true);
  });

  it("a band counts from the floor up", () => {
    expect(bandwidthOf({ 5000: BAND_FLOOR_DB }, 44100)).toBe(5000);
    expect(bandwidthOf({ 5000: BAND_FLOOR_DB - 0.1 }, 44100)).toBe(0);
  });
});

describe("the level envelope is measured on the copy that plays", () => {
  const better = new Map([[RIP.fileHash, "https://archive.org/download/art-bell-1990-2000/x.mp3"]]);
  const row = (over: object) => ({ file_hash: RIP.fileHash, version: 3, ok: true, source: "archive", ...over });

  it("a listed show's envelope measured on the rip is measured again; one measured on the copy is done", () => {
    expect(doneSet([row({})], better, 3).has(RIP.fileHash)).toBe(false);
    expect(doneSet([row({ source: "better" })], better, 3).has(RIP.fileHash)).toBe(true);
  });

  it("control: an unlisted show's envelope stays done whatever it was measured on", () => {
    expect(doneSet([row({})], new Map(), 3).has(RIP.fileHash)).toBe(true);
    expect(doneSet([row({ source: "pin" })], new Map(), 3).has(RIP.fileHash)).toBe(true);
  });

  it("a listed show is read from its copy, ahead of a pin", () => {
    expect(sourceFor(RIP, "/nonexistent", new Set(), {}, better)).toEqual({ kind: "better", urls: [better.get(RIP.fileHash)] });
  });

  it("the job reads the same list the player does, and the table takes `better`", () => {
    const list = JSON.parse(readFileSync(path.join(ROOT, "src/data/better-copies.json"), "utf8"));
    expect(loadBetter().size).toBe(list.length);
    const schema = readFileSync(path.join(ROOT, "scripts/schema.sql"), "utf8");
    expect(schema).toMatch(/ADD CONSTRAINT level_envelopes_source_check\s+CHECK \(source IS NULL OR source IN \([^)]*'better'/);
  });
});
