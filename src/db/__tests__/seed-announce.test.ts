import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import Dexie from "dexie";

/**
 * A first seed says nothing (views plan, item 7, Jackson 2026-11-30): the
 * "Loaded N episodes from catalog" toast is gone everywhere; on the station
 * it once sat on a phone's one Listen live tap. A failed seed still says so.
 * Driven through the real seed against fake-indexeddb, with the real catalog.
 */

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), caller: vi.fn() }));
vi.mock("@/stores/toast-store", () => ({ toast, useToastStore: { getState: () => ({ toasts: [] }) } }));

const catalogJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../public/seed/library.json"), "utf8"));

beforeEach(async () => {
  toast.success.mockClear();
  toast.info.mockClear();
  toast.error.mockClear();
  await Dexie.delete("HighDesertDB");
  vi.resetModules();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: () => Promise.resolve(catalogJson) }) as Response));
});

afterEach(async () => {
  const { db } = await import("../index");
  db.close();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

async function seedAt(pathname: string) {
  window.history.replaceState({}, "", pathname);
  const { seedLibraryIfEmpty } = await import("../seed");
  expect(await seedLibraryIfEmpty()).toBe(true);
}

describe("the first seed's toast", () => {
  it.each(["/library", "/live", "/", "/stats"])("is not shown on %s", async (pathname) => {
    await seedAt(pathname);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("a seed that fails still says so", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: () => Promise.reject(new Error("no")) }) as unknown as Response));
    const { seedLibraryIfEmpty } = await import("../seed");
    expect(await seedLibraryIfEmpty()).toBe(false);
    expect(toast.error).toHaveBeenCalled();
  });
});
