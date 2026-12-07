import { describe, expect, it } from "vitest";
import { buildMap, cover, FPS, ordered, spotCheck, toCopy, toRip } from "../lib/time-map.mjs";
import { toCopy as clientToCopy, toRip as clientToRip, type TimeMap } from "@/audio/time-map";
import { onRipClock } from "../level-envelopes.mjs";
import { ENVELOPE_HOP_SEC, ENVELOPE_OFFSET_SEC } from "@/lib/audio/level-envelope";

/**
 * Edited better copies play only with a time map checked against the audio
 * (the lead for Jackson, 2026-12-07, Inbox 3386fb4d; docs/better-copies.md).
 * These build maps from synthetic contours whose cuts are known, and prove
 * the spot checks fail a wrong map and an unrelated recording.
 */

/** A seeded speech-like contour: phrases and pauses, in dB, 100 frames a second. */
function contour(seconds: number, seed: number): Float32Array {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const out = new Float32Array(seconds * FPS);
  let level = -30;
  let pause = 0;
  for (let i = 0; i < out.length; i++) {
    if (pause > 0) pause--;
    else if (rnd() < 0.006) pause = 20 + Math.floor(rnd() * 80);
    level += (rnd() - 0.5) * 3;
    level = Math.max(-45, Math.min(-15, level));
    out[i] = pause > 0 ? -70 + rnd() * 3 : level + (rnd() - 0.5) * 8;
  }
  return out;
}

/** The copy: another encoding of the rip (a gain, a little noise) with spans cut. */
function edited(rip: Float32Array, cuts: [number, number][], seed: number, gainDb = 4): Float32Array {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const keep: number[] = [];
  let at = 0;
  for (const [from, to] of cuts) {
    for (let i = at * FPS; i < from * FPS; i++) keep.push(rip[i] + gainDb + (rnd() - 0.5) * 1.5);
    at = to;
  }
  for (let i = at * FPS; i < rip.length; i++) keep.push(rip[i] + gainDb + (rnd() - 0.5) * 1.5);
  return Float32Array.from(keep);
}

const RIP = contour(900, 7);
// Two breaks cut from the copy: 120-165 s and 500-530 s of the rip.
const COPY = edited(RIP, [[120, 165], [500, 530]], 11);

describe("a time map built from the audio", () => {
  const m = buildMap(COPY, RIP);

  it("finds the cuts: copy 0-120 is rip 0-120, then rip 165-500, then rip 530 on", () => {
    expect(m.ok).toBe(true);
    expect(m.map).toHaveLength(3);
    const [a, b, c] = m.map;
    expect(a[0]).toBeCloseTo(0, 0);
    expect(a[1]).toBeCloseTo(0, 0);
    expect(a[0] + a[2]).toBeGreaterThan(119.5);
    expect(b[1]).toBeGreaterThan(164.5);
    expect(b[1]).toBeLessThan(165.5);
    expect(b[1] - b[0]).toBeCloseTo(45, 1); // the first cut's length
    expect(c[1] - c[0]).toBeCloseTo(75, 1); // both cuts
    expect(c[1] + c[2]).toBeGreaterThan(899);
    expect(ordered(m.map)).toBe(true);
    expect(cover(m.map, 900)).toBeGreaterThan(0.9);
  });

  it("is spot-checked at points across the show and just after each cut, every one on the map", () => {
    expect(m.checks.length).toBeGreaterThanOrEqual(6);
    expect(m.checks.filter((c: { why: string }) => c.why === "after-cut")).toHaveLength(2);
    for (const c of m.checks) {
      expect(c.ok).toBe(true);
      expect(Math.abs(c.lagSec)).toBeLessThanOrEqual(0.25);
    }
  });

  it("a map off by a second fails its spot checks (control: the right one passes)", () => {
    const wrong = m.map.map(([c, r, len]: number[], i: number) => (i === 1 ? [c, r + 1, len] : [c, r, len]));
    const at = m.map[1][1] + 100;
    expect(spotCheck(COPY, RIP, m.map, at).ok).toBe(true);
    const bad = spotCheck(COPY, RIP, wrong, at);
    expect(bad.ok).toBe(false);
    expect(Math.abs(bad.lagSec)).toBeGreaterThan(0.5);
  });

  it("an unrelated recording of about the same length gets no map", () => {
    const other = buildMap(contour(860, 99), RIP);
    expect(other.ok).toBe(false);
  });
});

describe("the two clocks", () => {
  const MAP: TimeMap = [
    [0, 0, 120],
    [120, 165, 335],
    [455, 530, 370],
  ];

  it("a rip second inside a segment is exact; in a cut, the copy resumes after it", () => {
    expect(toCopy(MAP, 60)).toBe(60);
    expect(toCopy(MAP, 200)).toBe(155);
    expect(toCopy(MAP, 140)).toBe(120); // inside the first cut
    expect(toCopy(MAP, 600)).toBe(525);
    expect(toCopy(MAP, 2000)).toBe(825); // past the end: the copy's end
  });

  it("there and back inside a segment is the same second", () => {
    for (const r of [5, 119, 170, 499, 531, 899]) expect(toRip(MAP, toCopy(MAP, r))).toBeCloseTo(r, 6);
  });

  it("the player's functions and the generator's agree everywhere", () => {
    for (let x = -5; x < 950; x += 0.7) {
      expect(clientToCopy(MAP, x)).toBe(toCopy(MAP, x));
      expect(clientToRip(MAP, x)).toBe(toRip(MAP, x));
    }
  });
});

describe("the level envelope of an edited copy is on the rip's clock", () => {
  it("each rip frame takes the copy's gain at the mapped second; a cut takes where the copy resumes", () => {
    const MAP = [
      [0, 0, 10],
      [10, 20, 10],
    ];
    const copyFrames = Math.round((20 - ENVELOPE_OFFSET_SEC) / ENVELOPE_HOP_SEC) + 1;
    const g = Float64Array.from({ length: copyFrames }, (_, i) => i); // gain = copy frame index
    const out = onRipClock(g, MAP, 30);
    const frame = (sec: number) => Math.round((sec - ENVELOPE_OFFSET_SEC) / ENVELOPE_HOP_SEC);
    expect(out.length).toBe(frame(30) + 1);
    expect(out[frame(5)]).toBe(frame(5)); // same second
    expect(out[frame(25)]).toBe(frame(15)); // rip 25 is copy 15
    expect(out[frame(15)]).toBe(frame(10)); // in the cut: where the copy resumes
  });
});
