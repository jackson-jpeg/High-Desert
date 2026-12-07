import "fake-indexeddb/auto";
import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

/**
 * Sync against an in-memory station (docs/sync.md): two devices end with the
 * union of what each had, a typed code must name a box that exists, a race
 * with another device is merged again rather than overwritten, and what the
 * station holds is only ciphertext.
 */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);

vi.mock("@/stores/toast-store", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), caller: vi.fn() },
  useToastStore: { getState: () => ({ toasts: [] }) },
}));
vi.mock("@/audio/cache", () => ({ removeCachedAudio: () => Promise.resolve(), isOPFSSupported: () => false }));

const { db } = await import("@/db");
const { toEpisodeRow } = await import("@/db/seed");
const m = await import("@/services/episodes/management");
const { syncNow, savedSyncCode, SYNC_CODE_KEY } = await import("../sync-client");
const { open, syncKeys } = await import("../sync-code");
const { parseUserData } = await import("@/services/user-data/portable");

const SEED = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../../public/seed/library.json"), "utf8")) as Record<string, unknown>[];
const SMALL = SEED.slice(0, 40);
const H = SMALL.map((r) => r.fileHash as string);
const CODE = "7K3M0Q1ZZ8ABCDEFGH1J";

/** A fresh device: its own profile with the same catalog. */
async function device(): Promise<void> {
  db.close();
  await db.delete();
  await db.open();
  await db.episodes.bulkAdd(SMALL.map((r) => toEpisodeRow(r, 1)) as never);
  localStorage.clear();
}
const idOf = async (h: string) => (await db.episodes.where("fileHash").equals(h).first())!.id!;
const favorites = async () => (await db.episodes.toArray()).filter((e) => e.favoritedAt).map((e) => e.fileHash).sort();

type Box = { version: number; iv: string; enc: "gzip" | "none"; data: string };
let boxes: Map<string, Box>;
let beforePut: ((id: string) => Promise<void>) | null;
let puts: number;

beforeEach(() => {
  boxes = new Map();
  beforePut = null;
  puts = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "GET") {
        const id = new URL(url, "http://x").searchParams.get("id")!;
        const b = boxes.get(id);
        return b ? new Response(JSON.stringify(b), { status: 200 }) : new Response(JSON.stringify({ error: "no-box" }), { status: 404 });
      }
      const body = JSON.parse(String(init!.body));
      if (method === "PUT") {
        puts++;
        if (beforePut) await beforePut(body.id);
        const cur = boxes.get(body.id)?.version ?? 0;
        if (cur !== body.base) return new Response(JSON.stringify({ error: "stale", version: cur }), { status: 409 });
        boxes.set(body.id, { version: cur + 1, iv: body.iv, enc: body.enc, data: body.data });
        return new Response(JSON.stringify({ version: cur + 1 }), { status: 200 });
      }
      boxes.delete(body.id);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

async function boxFavorites(): Promise<string[]> {
  const keys = await syncKeys(CODE);
  const text = await open(keys, boxes.get(keys.id)!);
  const parsed = parseUserData(text!);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.data.episodes.filter((e) => e.favoritedAt).map((e) => e.fileHash).sort();
}

describe("sync with another device", () => {
  it("two devices end with the union of their libraries; the station holds ciphertext only", async () => {
    await device();
    await m.toggleFavorite(await idOf(H[1]));
    await m.rateEpisode(await idOf(H[2]), 4);
    const a = await syncNow(CODE);
    expect(a).toMatchObject({ ok: true, merged: null });
    expect(savedSyncCode()).toBe(CODE);
    const keys = await syncKeys(CODE);
    expect([...boxes.keys()]).toEqual([keys.id]);
    expect(boxes.get(keys.id)!.data).not.toContain("archive:");

    // The phone: its own favorite, then the code typed in.
    await device();
    await m.toggleFavorite(await idOf(H[3]));
    const b = await syncNow(CODE, { mustExist: true });
    expect(b.ok).toBe(true);
    if (b.ok) expect(b.merged?.favourites).toBe(1);
    expect(await favorites()).toEqual([H[1], H[3]].sort());
    expect((await db.episodes.get(await idOf(H[2])))!.rating).toBe(4);
    expect(boxes.get(keys.id)!.version).toBe(2);
    expect(await boxFavorites()).toEqual([H[1], H[3]].sort());
  });

  it("a typed code with no box is a mistake, never a new box; this browser keeps no code", async () => {
    await device();
    expect(await syncNow(CODE, { mustExist: true })).toEqual({ ok: false, reason: "no-box" });
    expect(boxes.size).toBe(0);
    expect(puts).toBe(0);
    expect(localStorage.getItem(SYNC_CODE_KEY)).toBeNull();
    // Control: a code made here does start a box.
    expect((await syncNow(CODE)).ok).toBe(true);
    expect(boxes.size).toBe(1);
  });

  it("another device writing in between is merged again, never overwritten", async () => {
    await device();
    await m.toggleFavorite(await idOf(H[5]));
    expect((await syncNow(CODE)).ok).toBe(true);
    // Device B's upload lands while device C is mid-sync: C's first PUT is stale.
    await device();
    await m.toggleFavorite(await idOf(H[6]));
    const keys = await syncKeys(CODE);
    const { seal } = await import("../sync-code");
    let raced = false;
    puts = 0;
    beforePut = async (id) => {
      if (raced) return;
      raced = true;
      const cur = boxes.get(id)!;
      const text = (await open(keys, cur))!;
      const data = JSON.parse(text);
      data.episodes.push({ fileHash: H[7], favoritedAt: 1_700_000_000_000 });
      boxes.set(id, { version: cur.version + 1, ...(await seal(keys, JSON.stringify(data))) });
    };
    const r = await syncNow(CODE);
    expect(r.ok).toBe(true);
    expect(puts).toBe(2);
    expect(await favorites()).toEqual([H[5], H[6], H[7]].sort());
    expect(await boxFavorites()).toEqual([H[5], H[6], H[7]].sort());
  });

  it("a box that does not open is refused and nothing is merged", async () => {
    await device();
    const keys = await syncKeys(CODE);
    const { seal } = await import("../sync-code");
    const other = await syncKeys("7K3M0Q1ZZ8ABCDEFGH1K");
    boxes.set(keys.id, { version: 1, ...(await seal(other, "{}")) });
    expect(await syncNow(CODE, { mustExist: true })).toEqual({ ok: false, reason: "bad-box" });
    expect(puts).toBe(0);
  });
});
