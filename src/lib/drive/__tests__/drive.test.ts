import { beforeEach, describe, expect, it } from "vitest";
import { nightCode, parseNightCode, nightHeadline } from "@/lib/drive/share";
import { sawLine, sawWindowOpen, sightingAt, sightingsOfHour } from "@/lib/drive/sightings";
import { daylight, sunTimes } from "@/lib/drive/sun";
import { flash, pulse, resetPulse, sawIt } from "@/services/drive/pulse";

/** Night Drive (docs/night-drive.md): what every driver must agree on, and what must be true. */

describe("sightings: the same second for everyone", () => {
  const hour = Date.UTC(2026, 11, 24, 7);
  it("three an hour, one in each third, the same from any instant of the hour", () => {
    const a = sightingsOfHour(hour);
    const b = sightingsOfHour(hour + 59 * 60_000);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    a.forEach((s, i) => {
      expect(s.at).toBeGreaterThanOrEqual(hour + i * 20 * 60_000);
      expect(s.ends).toBeLessThanOrEqual(hour + (i + 1) * 20 * 60_000);
    });
  });
  it("a different hour is a different night sky", () => {
    const keys = (h: number) => sightingsOfHour(h).map((s) => `${s.kind}@${s.at % 3_600_000}`);
    expect(keys(hour)).not.toEqual(keys(hour + 3_600_000));
  });
  it("sightingAt and the press window name the same sighting", () => {
    const s = sightingsOfHour(hour)[1];
    expect(sightingAt(s.at + 1000)?.key).toBe(s.key);
    expect(sightingAt(s.at - 1000)).toBeNull();
    expect(sawWindowOpen(s.key, s.at + 1000)).toBe(true);
    expect(sawWindowOpen(s.key, s.ends + 60_000)).toBe(false);
    expect(sawWindowOpen("2026-12-24T07:3", s.at)).toBe(false);
  });
  it("zero is its own line", () => {
    expect(sawLine(0)).toBe("Nobody else saw it.");
    expect(sawLine(11)).toBe("11 porches saw it too.");
  });
});

describe("the road between drivers counts only real people", () => {
  beforeEach(() => resetPulse());
  it("you are never one of the others", () => {
    const t = 1_000_000;
    expect(pulse("a", 0, null, t).drivers).toBe(0);
    pulse("b", 0, null, t);
    expect(pulse("a", 0, null, t + 1).drivers).toBe(1);
  });
  it("a flash reaches the others, not its sender", () => {
    const t = 2_000_000;
    pulse("a", 0, null, t);
    pulse("b", 0, null, t);
    flash("a", t + 10);
    expect(pulse("b", t, null, t + 20).flashes).toEqual([t + 10]);
    expect(pulse("a", t, null, t + 20).flashes).toEqual([]);
  });
  it("I saw it counts each other driver once", () => {
    expect(sawIt("a", "k")).toBe(0);
    expect(sawIt("b", "k")).toBe(1);
    expect(sawIt("b", "k")).toBe(1);
    expect(pulse("a", 0, "k").saw).toBe(1);
  });
  it("a driver gone quiet leaves the road", () => {
    pulse("b", 0, null, 0);
    expect(pulse("a", 0, null, 60_000).drivers).toBe(0);
  });
});

describe("a shared night", () => {
  it("round-trips, road included", () => {
    const n = { lights: 41, hour: 2, minute: 13, miles: 88, night: 3, road: 20811 };
    expect(parseNightCode(nightCode(n))).toEqual(n);
    expect(parseNightCode("41-2513-88-3-1")).toBeNull();
    expect(nightHeadline(n)).toBe("41 porch lights were on in the desert at 2:13 AM.");
  });
});

describe("dawn at the listener's own sunrise", () => {
  it("Pahrump, 23 December: sunrise near 06:52 Pacific", () => {
    const { rise } = sunTimes(Date.UTC(2026, 11, 23, 20), 36.2, -116);
    expect(Math.abs(rise - Date.UTC(2026, 11, 23, 14, 52))).toBeLessThan(10 * 60_000);
  });
  it("night at 3 AM Pacific, day at noon", () => {
    expect(daylight(Date.UTC(2026, 11, 23, 11), -120)).toBe(0);
    expect(daylight(Date.UTC(2026, 11, 23, 20), -120)).toBe(1);
  });
});
