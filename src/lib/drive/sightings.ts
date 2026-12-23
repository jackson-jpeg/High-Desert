/**
 * Night Drive's sightings (docs/night-drive.md): something strange in the
 * night, at the same second for everyone on the road. Pure and seeded by the
 * UTC date and hour, so every browser and the server agree on what happens
 * when without asking anyone. A few an hour, never announced.
 */

export const SIGHTING_KINDS = ["hover", "man", "fire", "booth", "moon", "eyes"] as const;
export type SightingKind = (typeof SIGHTING_KINDS)[number];

/** How long each one lasts on screen, seconds (the engine's own timings). */
export const SIGHTING_SECONDS: Record<SightingKind, number> = {
  hover: 9.5,
  man: 12,
  fire: 7,
  booth: 11,
  moon: 9,
  eyes: 10,
};

/** Three an hour. */
export const PER_HOUR = 3;

export interface Sighting {
  /** "2026-12-23T16:1": the hour and which of its three. What "I saw it" names. */
  key: string;
  kind: SightingKind;
  /** Epoch ms it starts. */
  at: number;
  /** Epoch ms it is over (and "I saw it" closes a little after). */
  ends: number;
}

function hash(n: number): number {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The sightings of the UTC hour that contains `ms`. */
export function sightingsOfHour(ms: number): Sighting[] {
  const hourStart = Math.floor(ms / 3_600_000) * 3_600_000;
  const hourNo = hourStart / 3_600_000;
  const stamp = new Date(hourStart).toISOString().slice(0, 13);
  const out: Sighting[] = [];
  for (let i = 0; i < PER_HOUR; i++) {
    // Each in its own third of the hour, never in its first or last two minutes.
    const third = 20 * 60_000;
    const at = hourStart + i * third + 120_000 + Math.floor(hash(hourNo * 7 + i * 131 + 17) * (third - 240_000));
    const kind = SIGHTING_KINDS[Math.floor(hash(hourNo * 13 + i * 71 + 5) * SIGHTING_KINDS.length)];
    out.push({ key: `${stamp}:${i}`, kind, at, ends: at + SIGHTING_SECONDS[kind] * 1000 });
  }
  return out;
}

/** The sighting on now, if any. */
export function sightingAt(ms: number): Sighting | null {
  return sightingsOfHour(ms).find((s) => ms >= s.at && ms < s.ends) ?? null;
}

/** The next sighting at or after `ms`. */
export function nextSighting(ms: number): Sighting {
  for (const h of [0, 1]) {
    const s = sightingsOfHour(ms + h * 3_600_000).find((x) => x.at >= ms);
    if (s) return s;
  }
  return sightingsOfHour(ms + 2 * 3_600_000)[0];
}

/** "I saw it" stays open this long after the sighting ends. */
export const SAW_GRACE_MS = 20_000;

/** Whether a key names a real sighting that is on now or just ended (what the server accepts). */
export function sawWindowOpen(key: string, ms: number): boolean {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}):([0-2])$/.exec(key);
  if (!m) return false;
  const hourStart = Date.parse(`${m[1]}:00:00Z`);
  if (!Number.isFinite(hourStart)) return false;
  const s = sightingsOfHour(hourStart)[Number(m[2])];
  return !!s && s.key === key && ms >= s.at && ms <= s.ends + SAW_GRACE_MS;
}

/** What the dash says once the count is back. Zero is its own line, and a better one. */
export function sawLine(others: number): string {
  if (others <= 0) return "Nobody else saw it.";
  if (others === 1) return "One other porch saw it too.";
  return `${others} porches saw it too.`;
}
