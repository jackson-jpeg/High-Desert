import betterCopies from "@/data/better-copies.json";

/**
 * The show's clock and the element's (the lead for Jackson, 2026-12-07,
 * Inbox 3386fb4d; docs/better-copies.md, "Edited copies").
 *
 * Every second the app keeps is a second into the catalog's file, the rip: a
 * saved position, a bookmark, a shared moment (`?t=`), the station's offset,
 * the level envelope, the failover's seek. An edited better copy (breaks cut)
 * plays on its own clock. Its time map, built from the audio and spot-checked
 * against it (scripts/lib/time-map.mjs), converts between the two, and the
 * conversion happens only where the app meets the element: `seekEngine`, the
 * position tick, the duration, the end checks, the envelope's clock. Any other
 * source (the rip, the mirror, a same-timeline copy, the station's bridge)
 * has no map, and both functions are the identity.
 *
 * Segments `[c, r, len]`: copy seconds c..c+len are rip seconds r..r+len.
 * `toCopy`/`toRip` are held equal to the generator's by
 * scripts/__tests__/time-map.test.ts.
 */
export type TimeMap = ReadonlyArray<readonly [number, number, number]>;

interface Mapped {
  map: TimeMap;
  /** The rip's length: the show's duration while the copy plays. */
  ripSeconds: number;
}

type Entry = { url: string; map?: number[][]; ripSeconds?: number };

/**
 * One spelling per URL: the element's `src` is the resolved, re-encoded URL,
 * and the watchdog's retry adds `hd_retry` (playback-watchdog.ts). Both must
 * still find the map, or a retried copy would read its own clock as the show's.
 */
export function urlKey(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete("hd_retry");
    return decodeURIComponent(u.origin + u.pathname) + u.search;
  } catch {
    return url;
  }
}

const BY_URL: ReadonlyMap<string, Mapped> = new Map(
  (betterCopies as Entry[])
    .filter((e) => e.map && e.map.length)
    .map((e) => [urlKey(e.url), { map: e.map as unknown as TimeMap, ripSeconds: e.ripSeconds ?? 0 }]),
);

/** Copy second for a rip second: inside a segment exactly; in a cut, where the copy resumes. Segments are half-open: a boundary belongs to the next one. */
export function toCopy(map: TimeMap, r: number): number {
  for (const [c, rr, len] of map) {
    if (r < rr) return c;
    if (r < rr + len) return c + (r - rr);
  }
  const [c, , len] = map[map.length - 1];
  return c + len;
}

/** Rip second for a copy second: inside a segment exactly; between segments, the next one's start. */
export function toRip(map: TimeMap, t: number): number {
  for (const [c, rr, len] of map) {
    if (t < c) return rr;
    if (t < c + len) return rr + (t - c);
  }
  const [, rr, len] = map[map.length - 1];
  return rr + len;
}

/** The map for a source URL, or null (no conversion). */
export function mappedFor(src: string | null | undefined): Mapped | null {
  if (!src || BY_URL.size === 0) return null;
  return BY_URL.get(urlKey(src)) ?? null;
}

/** Is this URL an edited copy (one that needs a map)? */
export function isMappedUrl(url: string | null | undefined): boolean {
  return mappedFor(url) !== null;
}

/** The show's second for the element's. */
export function showTimeOf(src: string | null | undefined, elementSeconds: number): number {
  const m = mappedFor(src);
  return m && Number.isFinite(elementSeconds) ? toRip(m.map, elementSeconds) : elementSeconds;
}

/** The element's second for the show's. */
export function elementTimeOf(src: string | null | undefined, showSeconds: number): number {
  const m = mappedFor(src);
  return m && Number.isFinite(showSeconds) ? toCopy(m.map, showSeconds) : showSeconds;
}

/** The show's length while this source plays: the rip's, for an edited copy. */
export function showDurationOf(src: string | null | undefined, elementDuration: number): number {
  const m = mappedFor(src);
  return m && Number.isFinite(elementDuration) && m.ripSeconds > 0 ? m.ripSeconds : elementDuration;
}

/** The element's clock read as the show's (null element: 0). */
export function showTime(el: Pick<HTMLMediaElement, "src" | "currentTime"> | null | undefined): number {
  return el ? showTimeOf(el.src, el.currentTime) : 0;
}
