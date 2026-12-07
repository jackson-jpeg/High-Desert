// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/** /api/sync: what reaches the store, what never does, and how a race and a missing box answer. */

const store = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  del: vi.fn(),
}));
vi.mock("@/services/stats/db/sync-boxes", async (orig) => {
  const real = await orig<typeof import("@/services/stats/db/sync-boxes")>();
  return { ...real, readSyncBox: store.read, writeSyncBox: store.write, deleteSyncBox: store.del };
});

const { GET, PUT, DELETE } = await import("../route");

const ID = "a".repeat(64);
const BOX = { iv: "AAAAAAAAAAAAAAAA", enc: "gzip", data: "c2VhbGVk" };
let n = 0;
function req(method: string, body?: unknown, query = ""): NextRequest {
  n++;
  return new NextRequest(`http://localhost/api/sync${query}`, {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${n % 250}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  store.read.mockReset();
  store.write.mockReset();
  store.del.mockReset();
});

describe("/api/sync", () => {
  it("GET answers the box, or 404 no-box; never cached", async () => {
    store.read.mockResolvedValueOnce({ version: 3, ...BOX });
    const res = await GET(req("GET", undefined, `?id=${ID}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 3, ...BOX });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(store.read).toHaveBeenCalledWith(ID);
    store.read.mockResolvedValueOnce(null);
    const none = await GET(req("GET", undefined, `?id=${ID}`));
    expect(none.status).toBe(404);
    expect(await none.json()).toEqual({ error: "no-box" });
  });

  it("PUT stores exactly the id, base and sealed box; a box that moved on is 409 with its version", async () => {
    store.write.mockResolvedValueOnce({ version: 1 });
    const ok = await PUT(req("PUT", { id: ID, base: 0, ...BOX, extra: "nope" }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ version: 1 });
    expect(store.write).toHaveBeenCalledWith(ID, 0, BOX);
    store.write.mockResolvedValueOnce({ conflict: 4 });
    const stale = await PUT(req("PUT", { id: ID, base: 2, ...BOX }));
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: "stale", version: 4 });
  });

  it("refuses a malformed id, base or box before the store, and data past 2 MB as 413", async () => {
    const bads = [
      { id: "A".repeat(64), base: 0, ...BOX },
      { id: ID.slice(1), base: 0, ...BOX },
      { id: ID, base: -1, ...BOX },
      { id: ID, base: 1.5, ...BOX },
      { id: ID, base: 0, ...BOX, iv: "short" },
      { id: ID, base: 0, ...BOX, enc: "brotli" },
      { id: ID, base: 0, ...BOX, data: "not base64!" },
      { id: ID, base: 0, ...BOX, data: "" },
    ];
    for (const b of bads) expect((await PUT(req("PUT", b))).status, JSON.stringify(b).slice(0, 80)).toBe(400);
    expect((await PUT(req("PUT", { id: ID, base: 0, ...BOX, data: "A".repeat(2 * 1024 * 1024 + 4) }))).status).toBe(413);
    expect((await GET(req("GET", undefined, "?id=nope"))).status).toBe(400);
    expect(store.write).not.toHaveBeenCalled();
    expect(store.read).not.toHaveBeenCalled();
  });

  it("DELETE removes the box; 503 when the store is down", async () => {
    store.del.mockResolvedValueOnce(undefined);
    expect((await DELETE(req("DELETE", { id: ID }))).status).toBe(200);
    expect(store.del).toHaveBeenCalledWith(ID);
    store.read.mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await GET(req("GET", undefined, `?id=${ID}`))).status).toBe(503);
  });

  it("writes are limited per client: the 21st in 10 minutes is 429", async () => {
    store.write.mockResolvedValue({ version: 1 });
    const one = () =>
      PUT(new NextRequest("http://localhost/api/sync", {
        method: "PUT",
        headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.77" },
        body: JSON.stringify({ id: ID, base: 0, ...BOX }),
      }));
    for (let i = 0; i < 20; i++) expect((await one()).status).toBe(200);
    expect((await one()).status).toBe(429);
  });
});
