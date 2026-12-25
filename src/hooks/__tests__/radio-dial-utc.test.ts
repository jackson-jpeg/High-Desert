import { afterEach, describe, expect, it } from "vitest";
import { buildStationIndex, dayIndexToDate } from "@/hooks/useRadioDial";
import { airDateDayIndex } from "@/components/radio/LiveDialLamp";
import type { Episode } from "@/db/schema";

// The dial's days are UTC days, whatever the visitor's time zone (2026-12-25). Asked for 1998
// on highdesert.space in WebKit, Auckland's readout said 1997-12-31; on a machine east of UTC
// with daylight saving, 1 January landed at 23:00 the day before and the dial's year read 1997.
// The server runs in UTC, where the old code passed too, so each case sets the zone itself
// (Node re-reads TZ when it is assigned).

const ep = (id: number, airDate: string) => ({ id, title: `Show ${id}`, airDate, showType: "coast", fileName: `${id}.mp3`, fileHash: `h${id}` }) as unknown as Episode;
// The earliest show in summer, 1 January in winter: the daylight-saving case.
const EPISODES = [ep(1, "1993-07-15"), ep(2, "1996-05-01"), ep(3, "1998-03-02"), ep(4, "1999-08-20")];
const ZONES = ["UTC", "America/Los_Angeles", "Europe/Paris", "Asia/Tokyo", "Pacific/Auckland"];
const saved = process.env.TZ;
afterEach(() => { process.env.TZ = saved; });

describe("the dial's dates are UTC days in every time zone", () => {
  for (const zone of ZONES) {
    it(`in ${zone}: 1 January of each year is that year, and each show sits on its own date`, () => {
      process.env.TZ = zone;
      // Control: the zone really took. Paris and Auckland are never UTC+0 in January.
      if (zone !== "UTC") expect(new Date(Date.UTC(1998, 0, 1)).getTimezoneOffset()).not.toBe(0);
      const index = buildStationIndex(EPISODES)!;
      expect(index.years).toEqual([1993, 1996, 1998, 1999]);
      for (const year of [1994, 1996, 1998]) {
        const day = Math.round((Date.UTC(year, 0, 1) - index.earliest.getTime()) / 86_400_000);
        const d = dayIndexToDate(day, index.earliest);
        expect(d.getUTCFullYear()).toBe(year);
        expect(d.toISOString().slice(0, 10)).toBe(`${year}-01-01`);
      }
      for (const s of index.stations) {
        expect(dayIndexToDate(s.dayIndex, index.earliest).toISOString().slice(0, 10)).toBe(s.dateStr);
      }
    });
  }

  it("a day number is never -0 (an earliest date a few hours late rounds to 0, not -0)", () => {
    // 2026-12-25, New York: a local earliest date was 5 h after the UTC one and gave -0.
    expect(Object.is(airDateDayIndex("1988-01-01", new Date("1988-01-01T05:00:00Z")), 0)).toBe(true);
    expect(Object.is(airDateDayIndex("1988-01-01", new Date("1988-01-01T00:00:00Z")), 0)).toBe(true);
  });

  it("a show's frequency is the same in every zone", () => {
    const freqs = ZONES.map((zone) => { process.env.TZ = zone; return buildStationIndex(EPISODES)!.stations.map((s) => s.frequency); });
    for (const f of freqs) expect(f).toEqual(freqs[0]);
  });
});
