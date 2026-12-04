import "fake-indexeddb/auto";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";

/**
 * The bare half of the www to bare move, on real Dexie (2026-12, after the
 * redirect of 2026-11-30 made www listeners' stats look wiped).
 *
 * "www" is a profile with a listener's evening in it; its export goes through
 * structured data, as postMessage carries it. "bare" is a fresh profile seeded
 * in the reverse order (every show under a different id) that has a listen of
 * its own since the redirect. The move must add www's data, keep bare's, and
 * say verified; a merge that did not land must say so instead.
 */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
vi.mock("@/stores/toast-store", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), caller: vi.fn() },
  useToastStore: { getState: () => ({ toasts: [] }) },
}));
vi.mock("@/audio/cache", () => ({ removeCachedAudio: () => Promise.resolve(), isOPFSSupported: () => false }));

const { db } = await import("@/db");
const { toEpisodeRow } = await import("@/db/seed");
const m = await import("@/services/episodes/management");
const { writeProgress } = await import("@/services/episodes/progress");
const portable = await import("@/services/user-data/portable");
const { receiveMove } = await import("../receiver");

const SEED = (JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../../public/seed/library.json"), "utf8"),
) as Record<string, unknown>[]).slice(0, 60);
const H = SEED.map((r) => r.fileHash as string);

async function profile(order: "catalog" | "reversed") {
  await db.delete();
  await db.open();
  const rows = order === "catalog" ? SEED : [...SEED].reverse();
  await db.episodes.bulkAdd(rows.map((r) => toEpisodeRow(r, 1)) as never);
}
const idOf = async (h: string) => (await db.episodes.where("fileHash").equals(h).first())!.id!;

function memoryStorage(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}

const deps = {
  storageAccess: () => Promise.resolve(true),
  seed: () => Promise.resolve(false),
  libraryCount: () => db.episodes.count(),
  importData: portable.importUserData,
  preview: portable.previewUserDataImport,
};

/** www: 199 hours across two shows, a favourite, a position. Returns its export. */
async function wwwEvening() {
  await profile("catalog");
  await m.toggleFavorite(await idOf(H[3]));
  await writeProgress(H[3], { playbackPosition: 1234, lastPlayedAt: 5_000 });
  await db.history.add({ episodeId: await idOf(H[3]), timestamp: 1_000, duration: 150 * 3600 });
  await db.history.add({ episodeId: await idOf(H[7]), timestamp: 2_000, duration: 49 * 3600 });
  return structuredClone(await portable.buildUserDataExport());
}

const listenedHours = async () => (await db.history.toArray()).reduce((s, h) => s + h.duration, 0) / 3600;

describe("receiveMove", () => {
  it("adds www's history, favourite and position to bare, keeps bare's own listen, and verifies", async () => {
    const data = await wwwEvening();
    await profile("reversed");
    await db.history.add({ episodeId: await idOf(H[9]), timestamp: 9_000, duration: 3600 }); // since the redirect
    const storage = memoryStorage({ "hd-look-offered": "bare" });

    const reply = await receiveMove(
      { type: "hd-move", data, local: { "hd-visitor": "abc", "hd-look-offered": "www", "hd-moved-to-bare": "x", other: "y" } },
      storage,
      deps,
    );

    expect(reply).toMatchObject({ type: "hd-move-result", ok: true, localCopied: 1 });
    expect(await listenedHours()).toBe(150 + 49 + 1);
    expect((await db.episodes.get(await idOf(H[3])))!.favoritedAt).toBeTruthy();
    expect((await db.progress.get(H[3]))!.playbackPosition).toBe(1234);
    // localStorage: only what bare lacked, only hd-*, never the move's marker.
    expect(storage.map.get("hd-visitor")).toBe("abc");
    expect(storage.map.get("hd-look-offered")).toBe("bare");
    expect(storage.map.has("hd-moved-to-bare")).toBe(false);
    expect(storage.map.has("other")).toBe(false);
  });

  it("a second move of the same data changes nothing (add-only, repeatable)", async () => {
    const data = await wwwEvening();
    await profile("reversed");
    await receiveMove({ type: "hd-move", data, local: {} }, memoryStorage(), deps);
    const once = await listenedHours();
    const again = await receiveMove({ type: "hd-move", data, local: {} }, memoryStorage(), deps);
    expect(again).toMatchObject({ ok: true });
    expect(await listenedHours()).toBe(once);
  });

  it("control: a merge that did not land is not verified", async () => {
    const data = await wwwEvening();
    await profile("reversed");
    const reply = await receiveMove({ type: "hd-move", data, local: {} }, memoryStorage(), {
      ...deps,
      importData: async () => ({ favourites: 0, ratings: 0, flags: 0, positions: 0, history: 0, bookmarks: 0, playlistsCreated: 0, playlistsExtended: 0, prefs: 0, unmatched: 0 }),
    });
    expect(reply).toEqual({ type: "hd-move-result", ok: false, reason: "not-verified" });
  });

  it("refuses in a partitioned frame (WebKit) before writing anything", async () => {
    const data = await wwwEvening();
    await profile("reversed");
    const seed = vi.fn(() => Promise.resolve(false));
    const storage = memoryStorage();
    const reply = await receiveMove({ type: "hd-move", data, local: { "hd-visitor": "abc" } }, storage, {
      ...deps,
      seed,
      storageAccess: () => Promise.resolve(false),
    });
    expect(reply).toEqual({ type: "hd-move-result", ok: false, reason: "partitioned" });
    expect(seed).not.toHaveBeenCalled();
    expect(await db.history.count()).toBe(0);
    expect(storage.map.size).toBe(0);
  });

  it("refuses with no library (nothing could match, which would read as verified)", async () => {
    const data = await wwwEvening();
    await db.delete();
    await db.open();
    const reply = await receiveMove({ type: "hd-move", data, local: {} }, memoryStorage(), deps);
    expect(reply).toEqual({ type: "hd-move-result", ok: false, reason: "no-library" });
    expect(await db.history.count()).toBe(0);
  });

  it("refuses malformed data whole, before writing anything", async () => {
    await profile("reversed");
    const reply = await receiveMove({ type: "hd-move", data: { format: "nope" }, local: {} }, memoryStorage(), deps);
    expect(reply).toMatchObject({ ok: false });
    expect((reply as { reason: string }).reason).toMatch(/^invalid/);
    expect(await db.history.count()).toBe(0);
  });
});
