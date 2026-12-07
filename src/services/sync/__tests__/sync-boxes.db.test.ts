// @vitest-environment node
import { beforeAll, afterAll, afterEach, it, expect } from "vitest";
import { TEST_DATABASE_URL, describeDb } from "@/test-support/test-db";

/** Sync boxes against real Postgres: versions, races, the 180-day prune, delete. */

type Mod = typeof import("@/services/stats/db/sync-boxes");
type Pool = typeof import("@/services/stats/db/pool");
let sb: Mod;
let poolMod: Pool;

const id = (n: number) => "e".repeat(60) + n.toString(16).padStart(4, "0");
const box = (data: string) => ({ iv: "AAAAAAAAAAAAAAAA", enc: "gzip" as const, data });

beforeAll(async () => {
  if (!TEST_DATABASE_URL) return;
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  sb = await import("@/services/stats/db/sync-boxes");
  poolMod = await import("@/services/stats/db/pool");
});
afterAll(async () => {
  if (poolMod) await poolMod.pool().end();
});
afterEach(async () => {
  await poolMod.pool().query("DELETE FROM sync_boxes WHERE id LIKE 'eeeeeeeeeeee%'");
});

describeDb("sync boxes (Postgres)", () => {
  it("a new box is version 1; each upload on the current version moves it on; one on an old version is a conflict that changes nothing", async () => {
    expect(await sb.writeSyncBox(id(1), 0, box("AAAA"))).toEqual({ version: 1 });
    expect(await sb.writeSyncBox(id(1), 0, box("BBBB"))).toEqual({ conflict: 1 });
    expect(await sb.writeSyncBox(id(1), 1, box("CCCC"))).toEqual({ version: 2 });
    expect(await sb.writeSyncBox(id(1), 1, box("DDDD"))).toEqual({ conflict: 2 });
    expect(await sb.readSyncBox(id(1))).toEqual({ version: 2, ...box("CCCC") });
    // A box that is gone is a conflict at 0: the browser starts it again.
    expect(await sb.writeSyncBox(id(2), 3, box("EEEE"))).toEqual({ conflict: 0 });
    expect(await sb.readSyncBox(id(2))).toBeNull();
  });

  it("a box not synced for 180 days is not read and is deleted by the next write; a recent one stays", async () => {
    await sb.writeSyncBox(id(3), 0, box("OLD0"));
    await sb.writeSyncBox(id(4), 0, box("NEW0"));
    await poolMod.pool().query("UPDATE sync_boxes SET updated_at = now() - interval '181 days' WHERE id = $1", [id(3)]);
    expect(await sb.readSyncBox(id(3))).toBeNull();
    await sb.writeSyncBox(id(5), 0, box("ANY0"));
    const { rows } = await poolMod.pool().query("SELECT id FROM sync_boxes WHERE id = ANY($1) ORDER BY id", [[id(3), id(4)]]);
    expect(rows.map((r) => r.id)).toEqual([id(4)]);
  });

  it("delete removes the box", async () => {
    await sb.writeSyncBox(id(6), 0, box("AAAA"));
    await sb.deleteSyncBox(id(6));
    expect(await sb.readSyncBox(id(6))).toBeNull();
  });

  it("the table refuses what is not a hash, an IV or base64-sized data", async () => {
    await expect(poolMod.pool().query("INSERT INTO sync_boxes (id, version, iv, enc, data) VALUES ('nothex', 1, 'AAAAAAAAAAAAAAAA', 'gzip', 'x')")).rejects.toThrow();
    await expect(poolMod.pool().query("INSERT INTO sync_boxes (id, version, iv, enc, data) VALUES ($1, 1, 'short', 'gzip', 'x')", [id(7)])).rejects.toThrow();
  });
});
