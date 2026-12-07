import { describe, it, expect } from "vitest";
import { resolveSources, fallbacksFor, isFailoverKind, isRepaired, mirrorUrl, planStart, betterCopyUrl } from "@/audio/sources";
import betterCopies from "@/data/better-copies.json";
import repairedEpisodes from "@/data/repaired-episodes.json";
import { readFileSync } from "node:fs";
import type { FailureKind } from "@/audio/playback-watchdog";

const ep = {
  fileHash: "archive:coll:1997-09-11 - Coast to Coast AM #1: Area 51?.mp3",
  sourceUrl: "https://archive.org/download/coll/x.mp3",
};

describe("resolveSources", () => {
  it("archive first, then the mirror", () => {
    expect(resolveSources(ep).map((s) => s.kind)).toEqual(["archive", "mirror"]);
  });
  it("only the mirror while archive.org is known down", () => {
    expect(resolveSources(ep, { archiveDown: true })).toEqual([{ kind: "mirror", url: mirrorUrl(ep) }]);
  });
  it("the mirror URL encodes the whole fileHash as one path segment", () => {
    expect(mirrorUrl(ep)).toBe(`/mirror/${encodeURIComponent(ep.fileHash)}`);
    expect(decodeURIComponent(mirrorUrl(ep)!.slice("/mirror/".length))).toBe(ep.fileHash);
  });
  it("an episode that is not in the catalog has no mirror", () => {
    const local = { fileHash: "md5:abc", sourceUrl: undefined };
    expect(resolveSources(local)).toEqual([]);
    expect(resolveSources(local, { archiveDown: true })).toEqual([]);
    expect(fallbacksFor(local, "local")).toEqual([]);
  });
  it("fallbacks: the mirror behind archive.org, nothing behind the mirror", () => {
    expect(fallbacksFor(ep, "archive").map((s) => s.kind)).toEqual(["mirror"]);
    expect(fallbacksFor(ep, "mirror")).toEqual([]);
    expect(fallbacksFor(ep, "cache")).toEqual([]);
  });
});

describe("a repaired episode plays from the mirror only (docs/broken-episodes.md)", () => {
  const catalog = JSON.parse(readFileSync("public/seed/library.json", "utf8")) as { fileHash: string; sourceUrl: string; airDate: string }[];
  const egypt = catalog.find((r) => r.airDate === "2001-11-26" && /Egypt/.test(r.fileHash))!;

  it("the 2001-11-26 Egyptian Cave show is in the catalog and repaired", () => {
    expect(egypt).toBeTruthy();
    expect(isRepaired(egypt)).toBe(true);
    expect(isRepaired(ep)).toBe(false);
  });

  it("its archive.org file, which changes stereo to mono at 43:59, is never offered: not first, not as a fallback", () => {
    expect(resolveSources(egypt)).toEqual([{ kind: "mirror", url: mirrorUrl(egypt) }]);
    expect(resolveSources(egypt, { archiveDown: true })).toEqual([{ kind: "mirror", url: mirrorUrl(egypt) }]);
    expect(fallbacksFor(egypt, "mirror")).toEqual([]);
    expect(planStart(egypt, { archiveDown: false, playable: null })).toEqual({ kind: "play", source: { kind: "mirror", url: mirrorUrl(egypt) } });
  });

  it("every repaired record is a catalog episode with one configuration, and the original it replaces had more", () => {
    const hashes = new Set(catalog.map((r) => r.fileHash));
    for (const r of repairedEpisodes) {
      expect(hashes.has(r.fileHash), r.fileHash).toBe(true);
      expect(r.original.segments.length, r.fileHash).toBeGreaterThan(1);
      expect(r.repaired.bytes).toBeGreaterThan(0);
      expect(r.repaired.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(Math.abs(r.repaired.seconds - r.original.seconds)).toBeLessThanOrEqual(2);
    }
  });
});

describe("a show with a better-quality copy plays it first, the rip behind it (docs/better-copies.md)", () => {
  const catalog = JSON.parse(readFileSync("public/seed/library.json", "utf8")) as {
    fileHash: string; sourceUrl: string; airDate: string; duration: number; fileSize: number;
  }[];
  const mars = catalog.find((r) => r.airDate === "1994-06-07" && /Hoagland/i.test(r.fileHash))!;
  const copy = betterCopies.find((c) => c.fileHash === mars?.fileHash)!;

  it("1994-06-07 (Hoagland, Mars) has a listed copy: 48 kHz stereo against a 22 kHz mono rip", () => {
    expect(mars).toBeTruthy();
    expect(copy).toBeTruthy();
    expect(copy.sampleRate).toBe(48000);
    expect(copy.channels).toBe("stereo");
  });

  it("the copy is first, the mirror (the rip) is the fallback", () => {
    expect(resolveSources(mars)).toEqual([
      { kind: "archive", url: copy.url },
      { kind: "mirror", url: mirrorUrl(mars) },
    ]);
    expect(fallbacksFor(mars, "archive")).toEqual([{ kind: "mirror", url: mirrorUrl(mars) }]);
    expect(planStart(mars, { archiveDown: false, playable: null })).toEqual({ kind: "play", source: { kind: "archive", url: copy.url } });
  });

  it("with archive.org down, the mirror only, as for any show", () => {
    expect(resolveSources(mars, { archiveDown: true })).toEqual([{ kind: "mirror", url: mirrorUrl(mars) }]);
  });

  it("control: a show with no listed copy plays the catalog's own file", () => {
    expect(betterCopyUrl(ep)).toBeNull();
    expect(resolveSources(ep)[0]).toEqual({ kind: "archive", url: ep.sourceUrl });
  });

  it("every listed copy is a catalog show's: on archive.org, not the rip itself, higher bitrate and bandwidth, the rip's timeline to 2 s or a checked map", () => {
    const byHash = new Map(catalog.map((r) => [r.fileHash, r]));
    expect(betterCopies.length).toBeGreaterThan(0);
    for (const c of betterCopies as (typeof betterCopies[number] & { map?: number[][]; ripSeconds?: number; checks?: { at: number; lagSec: number; ncc: number; why: string }[] })[]) {
      const row = byHash.get(c.fileHash);
      expect(row, c.fileHash).toBeTruthy();
      expect(c.url).toMatch(/^https:\/\/archive\.org\/download\//);
      expect(c.url).not.toBe(row!.sourceUrl);
      expect(c.kbps).toBeGreaterThan(c.ripKbps);
      expect(c.bandwidthHz).toBeGreaterThan(c.ripBandwidthHz);
      expect(isRepaired(row!), c.fileHash).toBe(false);
      if (!c.map) {
        expect(Math.abs(c.seconds - row!.duration), c.fileHash).toBeLessThanOrEqual(2);
        continue;
      }
      // An edited copy: a map onto the rip's clock (the rip is the catalog's
      // length), in order, covering most of it, and spot-checked against the
      // audio at 4+ points, every one within a quarter second.
      expect(Math.abs(c.ripSeconds! - row!.duration), c.fileHash).toBeLessThanOrEqual(2);
      let covered = 0;
      c.map.forEach(([cs, rs, len], i) => {
        covered += len;
        expect(cs + len, c.fileHash).toBeLessThanOrEqual(c.seconds + 1);
        expect(rs + len, c.fileHash).toBeLessThanOrEqual(c.ripSeconds! + 1);
        if (i > 0) {
          const [pc, pr, pl] = c.map![i - 1];
          expect(cs, c.fileHash).toBeGreaterThanOrEqual(pc + pl - 0.05);
          expect(rs, c.fileHash).toBeGreaterThanOrEqual(pr + pl - 0.05);
        }
      });
      expect(covered / c.ripSeconds!, c.fileHash).toBeGreaterThanOrEqual(0.85);
      expect(c.checks!.length, c.fileHash).toBeGreaterThanOrEqual(4);
      for (const k of c.checks!) {
        expect(Math.abs(k.lagSec), `${c.fileHash} at ${k.at}`).toBeLessThanOrEqual(0.25);
        expect(k.ncc, `${c.fileHash} at ${k.at}`).toBeGreaterThanOrEqual(0.8);
      }
    }
  });
});

describe("isFailoverKind", () => {
  it.each<[FailureKind, boolean]>([
    ["network-error", true],
    ["stall", true],
    ["timeout", true],
    ["play-rejected", false],
    ["decode-error", false],
    ["empty-media", false],
    ["empty-media-suspected", false],
  ])("%s → %s", (k, want) => expect(isFailoverKind(k)).toBe(want));
});

describe("planStart", () => {
  const pinned = new Set([ep.fileHash]);
  const other = { ...ep, fileHash: "archive:coll:1998-01-01 Other.mp3" };

  it("up: archive.org, whatever the manifest says", () => {
    expect(planStart(other, { archiveDown: false, playable: pinned })).toEqual({
      kind: "play",
      source: { kind: "archive", url: ep.sourceUrl },
    });
  });
  it("down: the mirror for a show it holds", () => {
    expect(planStart(ep, { archiveDown: true, playable: pinned })).toEqual({
      kind: "play",
      source: { kind: "mirror", url: mirrorUrl(ep) },
    });
  });
  it("down: unavailable for a show it does not hold", () => {
    expect(planStart(other, { archiveDown: true, playable: pinned })).toEqual({ kind: "unavailable" });
  });
  it("down with no manifest: try the mirror, never refuse on a guess", () => {
    expect(planStart(other, { archiveDown: true, playable: null })).toMatchObject({ kind: "play", source: { kind: "mirror" } });
  });
  it("no source at all is 'none', not 'unavailable'", () => {
    expect(planStart({ fileHash: "md5:abc", sourceUrl: undefined }, { archiveDown: true, playable: pinned })).toEqual({ kind: "none" });
  });
});
