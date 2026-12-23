/**
 * Night Drive's road between drivers (docs/night-drive.md): who else is
 * driving right now, the brights they flash, and how many pressed "I saw it"
 * for a sighting. In memory only, in the one long-lived server process (like
 * the rate limiter): nothing is written to the database, a restart forgets
 * it, and nothing here is ever about who anyone is.
 *
 * A driver is the random id its browser made for the drive (never the
 * presence session, never the caller), kept only as an HMAC under a
 * per-process salt. No address, no place, no name.
 */

import { createHmac, randomBytes } from "node:crypto";

const SALT = randomBytes(32);

export function driverRef(raw: string): string {
  return createHmac("sha256", SALT).update(raw).digest("hex").slice(0, 32);
}

/** A driver id as the browser makes it: 16 to 64 of A-Z a-z 0-9 _ -. */
export const DRIVER_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** A driver counts as on the road this long after its last pulse. */
export const ON_ROAD_MS = 45_000;
/** Flashes are kept this long (a pulse every few seconds picks them up). */
export const FLASH_KEEP_MS = 30_000;
/** Sighting counts are kept two hours. */
export const SAW_KEEP_MS = 2 * 3_600_000;
/** At most this many drivers are tracked; past it the oldest go first. */
export const MAX_DRIVERS = 5_000;

interface Flash {
  at: number;
  from: string;
}

const drivers = new Map<string, number>();
let flashes: Flash[] = [];
const saw = new Map<string, { at: number; who: Set<string> }>();

function prune(now: number) {
  for (const [d, at] of drivers) if (now - at > ON_ROAD_MS) drivers.delete(d);
  while (drivers.size > MAX_DRIVERS) {
    const first = drivers.keys().next().value;
    if (first === undefined) break;
    drivers.delete(first);
  }
  flashes = flashes.filter((f) => now - f.at <= FLASH_KEEP_MS);
  for (const [k, v] of saw) if (now - v.at > SAW_KEEP_MS) saw.delete(k);
}

export interface Pulse {
  /** Other drivers on the road now (not you). */
  drivers: number;
  /** Others' flashes after `since`, oldest first: when, and nothing else. */
  flashes: number[];
  /** For the sighting asked about: how many others pressed "I saw it". */
  saw: number | null;
  now: number;
}

/** A driver checks in: marks it on the road, and answers what it asked. */
export function pulse(ref: string, since: number, sawKey: string | null, now = Date.now(), counted = true): Pulse {
  prune(now);
  if (counted) {
    drivers.delete(ref);
    drivers.set(ref, now);
  }
  const others = drivers.size - (drivers.has(ref) ? 1 : 0);
  const seen = sawKey ? saw.get(sawKey) : undefined;
  return {
    drivers: Math.max(0, others),
    flashes: flashes.filter((f) => f.from !== ref && f.at > since).map((f) => f.at),
    saw: sawKey ? (seen ? seen.who.size - (seen.who.has(ref) ? 1 : 0) : 0) : null,
    now,
  };
}

export function flash(ref: string, now = Date.now()): void {
  prune(now);
  flashes.push({ at: now, from: ref });
}

/** "I saw it": once per driver per sighting. Returns how many others did. */
export function sawIt(ref: string, key: string, now = Date.now()): number {
  prune(now);
  let v = saw.get(key);
  if (!v) {
    v = { at: now, who: new Set() };
    saw.set(key, v);
  }
  v.who.add(ref);
  return v.who.size - 1;
}

/** For tests. */
export function resetPulse(): void {
  drivers.clear();
  flashes = [];
  saw.clear();
}
