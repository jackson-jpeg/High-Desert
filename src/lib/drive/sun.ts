/**
 * Dawn at the listener's own sunrise (docs/night-drive.md), worked out from
 * the browser's time zone only: never a location, never an address. The
 * zone's standard offset gives a longitude (15 degrees an hour); the latitude
 * is a fixed 37 N (the high desert's own), which is within half an hour of
 * the real sunrise for most of the people who listen.
 */

const RAD = Math.PI / 180;
export const ASSUMED_LATITUDE = 37;

/** The longitude a time zone's standard offset implies (west negative). */
export function longitudeFromOffset(standardOffsetMinutes: number): number {
  // getTimezoneOffset() is minutes *behind* UTC: Pacific standard is +480.
  return Math.max(-180, Math.min(180, (-standardOffsetMinutes / 60) * 15));
}

/** This browser's standard (winter) offset, so summer time does not move the longitude. */
export function standardOffset(now = new Date()): number {
  const y = now.getFullYear();
  return Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
}

/** Sunrise and sunset (epoch ms) for the UTC day containing `ms` (NOAA's short formula). */
export function sunTimes(ms: number, lat: number, lon: number): { rise: number; set: number } {
  const day = Math.floor(ms / 86_400_000);
  const n = day - 10957; // days since 2000-01-01
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jTransit = jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const dec = Math.asin(Math.sin(lambda * RAD) * Math.sin(23.44 * RAD));
  const cosW = (Math.sin(-0.83 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec));
  const w = Math.acos(Math.max(-1, Math.min(1, cosW))) / RAD;
  const transitMs = (10957 + jTransit + 0.5) * 86_400_000;
  return { rise: transitMs - (w / 360) * 86_400_000, set: transitMs + (w / 360) * 86_400_000 };
}

const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How much daylight there is, 0 (night) to 1 (day): it climbs over the hour
 * before sunrise and falls over the hour after sunset.
 */
export function daylight(ms: number, lon: number, lat = ASSUMED_LATITUDE): number {
  // The sun times of this day and its neighbours, so a late night still finds its morning.
  let best = 0;
  for (const d of [-1, 0, 1]) {
    const { rise, set } = sunTimes(ms + d * 86_400_000, lat, lon);
    const morning = ss(rise - 60 * 60_000, rise + 10 * 60_000, ms);
    const evening = 1 - ss(set - 10 * 60_000, set + 60 * 60_000, ms);
    best = Math.max(best, Math.min(morning, evening));
  }
  return best;
}

/** The listener's own clock, "2:13 AM". */
export function localClock(ms: number): { label: string; hour: number; minute: number } {
  const d = new Date(ms);
  const hour = d.getHours();
  const minute = d.getMinutes();
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return { label: `${h12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`, hour, minute };
}
