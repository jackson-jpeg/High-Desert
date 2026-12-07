// @vitest-environment node
import { describe, it, expect } from "vitest";
import { CODE_CHARS, formatSyncCode, newSyncCode, normalizeSyncCode, open, seal, syncKeys } from "../sync-code";

/**
 * The sync code (docs/sync.md): a code with enough entropy that the box id
 * cannot be guessed, forgiving to type, and a box only that code opens.
 */

describe("the sync code", () => {
  it("is HD and 20 Crockford characters, from the browser's randomness, every value reachable", () => {
    const c = newSyncCode();
    expect(c).toMatch(/^HD(-[0-9A-HJKMNP-TV-Z]{4}){5}$/);
    expect(newSyncCode()).not.toBe(c);
    // Bytes 0..31 map to all 32 characters, and 32 wraps to the first.
    const all = newSyncCode((n) => Uint8Array.from({ length: n }, (_, i) => i));
    expect(normalizeSyncCode(all)).toBe("0123456789ABCDEFGHJK");
    expect(normalizeSyncCode(newSyncCode((n) => new Uint8Array(n).fill(32 + 31)))).toBe("Z".repeat(CODE_CHARS));
  });

  it("forgives case, dashes, spaces, the HD prefix, O for 0 and I or L for 1; refuses anything else", () => {
    const bare = "7K3M0Q1ZZ8ABCDEFGH1J";
    expect(normalizeSyncCode(formatSyncCode(bare))).toBe(bare);
    expect(normalizeSyncCode("hd 7k3m-oq1z z8ab cdef ghlj")).toBe(bare);
    expect(normalizeSyncCode("7K3MOQIZZ8ABCDEFGH1J")).toBe(bare);
    expect(normalizeSyncCode(bare.slice(1))).toBeNull();
    expect(normalizeSyncCode(bare + "X")).toBeNull();
    expect(normalizeSyncCode(bare.slice(0, -1) + "U")).toBeNull();
    expect(normalizeSyncCode("")).toBeNull();
  });

  it("files a box under a hash of the code, the same for the same code and never the code itself", async () => {
    const a = await syncKeys("7K3M0Q1ZZ8ABCDEFGH1J");
    expect(a.id).toMatch(/^[0-9a-f]{64}$/);
    expect((await syncKeys("7K3M0Q1ZZ8ABCDEFGH1J")).id).toBe(a.id);
    expect((await syncKeys("7K3M0Q1ZZ8ABCDEFGH1K")).id).not.toBe(a.id);
    expect(a.id).not.toContain("7k3m");
  });

  it("seals so only the same code opens it: round trip, another code, another id, a tampered byte", async () => {
    const keys = await syncKeys("7K3M0Q1ZZ8ABCDEFGH1J");
    const text = JSON.stringify({ hello: "Area 51", n: [1, 2, 3] }).repeat(50);
    const box = await seal(keys, text);
    expect(box.enc).toBe("gzip");
    expect(box.iv).toMatch(/^[A-Za-z0-9+/]{16}$/);
    expect(box.data).not.toContain("Area 51");
    expect(await open(keys, box)).toBe(text);
    // Fresh IV each time.
    expect((await seal(keys, text)).iv).not.toBe(box.iv);
    const other = await syncKeys("7K3M0Q1ZZ8ABCDEFGH1K");
    expect(await open(other, box)).toBeNull();
    // The id is bound in: the right key under another id does not open it.
    expect(await open({ ...keys, id: other.id }, box)).toBeNull();
    const bytes = Buffer.from(box.data, "base64");
    bytes[5] ^= 1;
    expect(await open(keys, { ...box, data: bytes.toString("base64") })).toBeNull();
  });
});
