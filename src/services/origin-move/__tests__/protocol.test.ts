import { describe, it, expect } from "vitest";
import { bareOriginFor, carriedLocal, mergeLocal, needsMove, newestStamp, wwwOriginFor, MOVE_DONE_KEY, MOVE_RECORD_VERSION } from "../protocol";
const rec = (at: number, v: unknown = MOVE_RECORD_VERSION) => JSON.stringify({ v, at });
import type { UserDataFile } from "@/services/user-data/portable";

const loc = (hostname: string, port = "", protocol = "https:") => ({ hostname, port, protocol });

function storage(init: Record<string, string>) {
  const map = new Map(Object.entries(init));
  const keys = () => [...map.keys()];
  return {
    get length() { return map.size; },
    key: (i: number) => keys()[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

const data = (over: Partial<UserDataFile> = {}): UserDataFile => ({
  format: "high-desert-user-data", version: 1, exportedAt: "", episodes: [], history: [], bookmarks: [], playlists: [], prefs: {}, ...over,
});

describe("origins", () => {
  it("www moves to bare; anywhere else does not move", () => {
    expect(bareOriginFor(loc("www.highdesert.space"))).toBe("https://highdesert.space");
    expect(bareOriginFor(loc("www.localhost", "3000", "http:"))).toBe("http://localhost:3000");
    expect(bareOriginFor(loc("highdesert.space"))).toBeNull();
  });
  it("bare accepts only its own www", () => {
    expect(wwwOriginFor(loc("highdesert.space"))).toBe("https://www.highdesert.space");
  });
});

describe("localStorage", () => {
  it("carries hd-* keys only, never the move's marker", () => {
    expect(carriedLocal(storage({ "hd-visitor": "a", [MOVE_DONE_KEY]: "x", theme: "y" }))).toEqual({ "hd-visitor": "a" });
  });
  it("merge writes only what the target lacks", () => {
    const t = storage({ "hd-a": "bare" });
    expect(mergeLocal(t, { "hd-a": "www", "hd-b": "www", other: "z", [MOVE_DONE_KEY]: "m" })).toBe(1);
    expect(Object.fromEntries(t.map)).toEqual({ "hd-a": "bare", "hd-b": "www" });
  });
});

describe("needsMove", () => {
  const d = data({ history: [{ fileHash: "h", timestamp: 1_000, duration: 10 }] });
  it("moves with no record, or a record older than www's newest write", () => {
    expect(newestStamp(d)).toBe(11_000);
    expect(needsMove(null, d)).toBe(true);
    expect(needsMove(rec(10_999), d)).toBe(true);
    expect(needsMove("not json", d)).toBe(true);
  });
  it("does not move while the record is newer than everything", () => {
    expect(needsMove(rec(11_000), d)).toBe(false);
  });
  it("a record from before the partition check (no version) proves nothing: move again", () => {
    // WebKit wrote these 2026-12-04 after merging into a partitioned frame.
    expect(needsMove(JSON.stringify({ at: 99_999 }), d)).toBe(true);
    expect(needsMove(rec(99_999, 1), d)).toBe(true);
  });
});
