/**
 * "Share this night" (docs/night-drive.md): a night is five numbers in the
 * link, /drive/<lights>-<hhmm>-<miles>-<night>-<road>, so the card says what
 * the sharer saw and the friend drives the same road (the road is the
 * engine's seed). Only a count of people, never who or where.
 */

import { clockLabel } from "./sky";

export interface SharedNight {
  lights: number;
  /** The sharer's own time when it was shared, hours 0 to 23 and minutes. */
  hour: number;
  minute: number;
  /** Whole miles on the sharer's odometer. */
  miles: number;
  /** Which night of driving it was (1 = the first). */
  night: number;
  /** The road: the engine's seed (a day number), so the friend gets the same one. */
  road: number;
}

const CODE = /^(\d{1,4})-(\d{4})-(\d{1,6})-(\d{1,4})-(\d{1,6})$/;

export function nightCode(n: SharedNight): string {
  const hhmm = `${String(n.hour).padStart(2, "0")}${String(n.minute).padStart(2, "0")}`;
  return `${Math.round(n.lights)}-${hhmm}-${Math.floor(n.miles)}-${Math.max(1, Math.round(n.night))}-${Math.round(n.road)}`;
}

/** The code back into a night, or null for anything that is not one. */
export function parseNightCode(code: string): SharedNight | null {
  const m = CODE.exec(code);
  if (!m) return null;
  const hour = Number(m[2].slice(0, 2));
  const minute = Number(m[2].slice(2));
  const night = Number(m[4]);
  if (hour > 23 || minute > 59 || night < 1) return null;
  return { lights: Number(m[1]), hour, minute, miles: Number(m[3]), night, road: Number(m[5]) };
}

export function drivePath(n: SharedNight): string {
  return `/drive/${nightCode(n)}`;
}

/** The card's and the page's big line. */
export function nightHeadline(n: Pick<SharedNight, "lights" | "hour" | "minute">): string {
  const at = clockLabel(n.hour, n.minute);
  // Lights are the other people on the site (the sharer was in the car).
  if (n.lights <= 0) return `Nobody else was on the road at ${at}. Just the voice.`;
  if (n.lights === 1) return `One porch light was on in the desert at ${at}.`;
  return `${n.lights} porch lights were on in the desert at ${at}.`;
}

/** The dare under it. */
export function nightDare(n: Pick<SharedNight, "miles" | "night">): string {
  const miles = n.miles >= 1 ? `I drove ${n.miles.toLocaleString("en-US")} miles with Art Bell on the radio` : "I drove out with Art Bell on the radio";
  return `${miles}. Every light is someone listening. Turn yours on.`;
}

/** What the dash says when a light comes on or goes out (never who, never where). */
export const LIGHT_ON_LINES = [
  "A porch light just came on.",
  "Somebody out there just tuned in.",
  "Another light down in the valley.",
  "Someone else can't sleep either.",
] as const;

export const LIGHT_OFF_LINES = [
  "A light went out. Goodnight, whoever you were.",
  "One less porch light.",
  "Somebody turned in for the night.",
] as const;

export const FLASH_LINES = [
  "You flashed your brights. The desert flashed back.",
  "Every porch light blinked. They saw you.",
] as const;

/** A line from a set, chosen by a counter so it never repeats twice running. */
export function pickLine<T extends readonly string[]>(lines: T, n: number): T[number] {
  return lines[((n % lines.length) + lines.length) % lines.length];
}

/** The dash's first line, from who is out tonight. */
export function openingLine(lights: number, clock: string, daytime: boolean): string {
  const people = lights === 1 ? "One porch light on: yours." : `${lights} porch lights on.`;
  if (daytime) return `${clock} in Nye County. Bright out. ${people}`;
  return `Nye County, ${clock}. ${people}`;
}
