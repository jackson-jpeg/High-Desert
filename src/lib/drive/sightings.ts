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

/** Long enough for the longest of them: when "I saw it" may be pressed does not depend on which one it is. */
export const SIGHTING_MAX_MS = Math.max(...Object.values(SIGHTING_SECONDS)) * 1000;

/**
 * What a show on the station is about, as one of the sightings, from its
 * title and guest (the lead, 2026-12-23: one sighting an hour ties to what is
 * on the air). Only words in the catalog's own title and guest, never a guess
 * at what anyone said; null when nothing matches.
 */
const ON_AIR_KINDS: [RegExp, SightingKind][] = [
  [/\b(ufos?|aliens?|area 51|roswell|abduct\w*|flying saucers?|extraterrestrials?|phoenix lights|disclosure)\b/i, "hover"],
  [/\b(moon|lunar|nasa|apollo|mars|hale-?bopp)\b/i, "moon"],
  [/\b(bigfoot|sasquatch|cryptids?|chupacabras?|yeti|mothman|skinwalkers?|shadow people)\b/i, "eyes"],
  [/\b(ghosts?|haunt\w*|spirits?|poltergeists?|men in black|time travel\w*)\b/i, "man"],
  [/\b(mel'?s hole|fireballs?|meteors?|comets?|earthquakes?|prophec\w*|nostradamus)\b/i, "fire"],
  [/\bopen lines?\b/i, "booth"],
];

export function onAirKind(text: string | null | undefined): SightingKind | null {
  if (!text) return null;
  for (const [re, kind] of ON_AIR_KINDS) if (re.test(text)) return kind;
  return null;
}

/** The show on the station at an instant: its title (with the guest), or null. */
export type OnAirAt = (at: number) => { title: string; guest?: string | null } | null;

export interface Sighting {
  /** "2026-12-23T16:1": the hour and which of its three. What "I saw it" names. */
  key: string;
  kind: SightingKind;
  /** Epoch ms it starts. */
  at: number;
  /** Epoch ms it is over (and "I saw it" closes a little after): the same for every kind. */
  ends: number;
  /** The show on the air it ties to, when it does. */
  onAir?: string;
}

function hash(n: number): number {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The sightings of the UTC hour that contains `ms`. */
export function sightingsOfHour(ms: number, onAirAt?: OnAirAt): Sighting[] {
  const hourStart = Math.floor(ms / 3_600_000) * 3_600_000;
  const hourNo = hourStart / 3_600_000;
  const stamp = new Date(hourStart).toISOString().slice(0, 13);
  const out: Sighting[] = [];
  for (let i = 0; i < PER_HOUR; i++) {
    // Each in its own third of the hour, never in its first or last two minutes.
    const third = 20 * 60_000;
    const at = hourStart + i * third + 120_000 + Math.floor(hash(hourNo * 7 + i * 131 + 17) * (third - 240_000));
    let kind: SightingKind = SIGHTING_KINDS[Math.floor(hash(hourNo * 13 + i * 71 + 5) * SIGHTING_KINDS.length)];
    let onAir: string | undefined;
    // The middle one of the hour follows the station's show at that second, when it says what it is about.
    const show = i === 1 && onAirAt ? onAirAt(at) : null;
    const tied = show ? onAirKind(`${show.title} ${show.guest ?? ""}`) : null;
    if (show && tied) {
      kind = tied;
      onAir = show.title;
    }
    out.push({ key: `${stamp}:${i}`, kind, at, ends: at + SIGHTING_MAX_MS, ...(onAir ? { onAir } : {}) });
  }
  return out;
}

/** The sighting on now, if any. */
export function sightingAt(ms: number, onAirAt?: OnAirAt): Sighting | null {
  return sightingsOfHour(ms, onAirAt).find((s) => ms >= s.at && ms < s.ends) ?? null;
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
