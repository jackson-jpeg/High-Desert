// @vitest-environment node
import { beforeAll, afterAll, afterEach, it, expect } from "vitest";
import { TEST_DATABASE_URL, describeDb } from "@/test-support/test-db";
import { communityKey } from "@/lib/utils/community-key";

/**
 * "Less of this guest" against real Postgres: the threshold is distinct
 * voters, a vote taken back stops counting, an old vote ages out, and a day
 * frozen after the votes reads them (the guest's favorites go to the back).
 */

type Mod = typeof import("../guest-downs");
type Days = typeof import("../days");
type Pool = typeof import("@/services/stats/db/pool");
let gd: Mod;
let days: Days;
let poolMod: Pool;

const voter = (n: number) => n.toString(16).padStart(64, "0");
const G = "zz test guest";

beforeAll(async () => {
  if (!TEST_DATABASE_URL) return;
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  gd = await import("../guest-downs");
  days = await import("../days");
  poolMod = await import("@/services/stats/db/pool");
});

afterAll(async () => {
  if (poolMod) await poolMod.pool().end();
});

afterEach(async () => {
  await poolMod.pool().query("DELETE FROM guest_downs WHERE guest LIKE 'zz test%' OR voter LIKE '00000000000000000000000000000000000000000000000000000000000000%'");
  await poolMod.pool().query("DELETE FROM live_days WHERE day >= '2099-01-01'::date");
  days.forgetFrozenDaysForTests();
});

describeDb("guest thumbs-down (Postgres)", () => {
  it("three distinct voters put a guest at the back; the same voter twice is one; a vote taken back stops counting", async () => {
    await gd.recordGuestDown(G, voter(1), true);
    await gd.recordGuestDown(G, voter(1), true);
    await gd.recordGuestDown(G, voter(2), true);
    expect((await gd.loadDownedGuests()).has(G)).toBe(false);
    await gd.recordGuestDown(G, voter(3), true);
    expect((await gd.loadDownedGuests()).has(G)).toBe(true);
    await gd.recordGuestDown(G, voter(3), false);
    expect((await gd.loadDownedGuests()).has(G)).toBe(false);
  });

  it("a vote older than the window ages out (and is pruned on the next write)", async () => {
    for (const n of [1, 2, 3]) await gd.recordGuestDown(G, voter(n), true);
    await poolMod.pool().query("UPDATE guest_downs SET at = now() - interval '91 days' WHERE guest = $1 AND voter = $2", [G, voter(1)]);
    expect((await gd.loadDownedGuests()).has(G)).toBe(false);
    await gd.recordGuestDown("zz test other", voter(9), true);
    const { rows } = await poolMod.pool().query("SELECT count(*)::int AS n FROM guest_downs WHERE guest = $1", [G]);
    expect(rows[0].n).toBe(2);
  });

  it("refuses a voter that is not an HMAC", async () => {
    await expect(gd.recordGuestDown(G, "203.0.113.7", true)).rejects.toThrow();
  });

  it("a day frozen after the votes reads them: that guest's favorites wait behind the rest", async () => {
    const catalog = await days.loadCatalog();
    const plays = new Map(catalog.map((r, i) => [communityKey(r)!, i + 1]));
    const day = "2099-07-15";
    const control = await days.frozenDay(day, { loadPlays: async () => plays, loadDownedGuests: async () => new Set() });
    const favs = (p: typeof control) => p.slots.filter((s) => s.kind === "fan-favorite").map((s) => s.fileHash);
    // The day's first favorite with a guest: the one the votes will move.
    const target = control.slots.find((s) => s.kind === "fan-favorite" && s.guestName)!;
    expect(target).toBeTruthy();
    const key = target.guestName!.split(/\s*(?:&|,|;|\band\b)\s*/i)[0].trim().toLowerCase();
    await poolMod.pool().query("DELETE FROM live_days WHERE day >= '2099-01-01'::date");
    days.forgetFrozenDaysForTests();
    for (const n of [1, 2, 3]) await gd.recordGuestDown(key, voter(n), true);
    const after = await days.frozenDay(day, { loadPlays: async () => plays });
    expect(favs(after).indexOf(target.fileHash)).not.toBe(favs(control).indexOf(target.fileHash));
    expect(favs(after).slice(0, 3)).not.toContain(target.fileHash);
  });
});
