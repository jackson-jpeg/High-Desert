// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * "Less of this guest" (2026-12-06). The route takes only a catalog guest,
 * stores an HMAC for the voter (never the address), refuses without the
 * secret, and takes a vote back. The store is replaced; the question here is
 * what reaches it.
 */

const store = vi.hoisted(() => ({ calls: [] as [string, string, boolean][] }));
vi.mock("@/services/live/guest-downs", () => ({
  recordGuestDown: vi.fn(async (g: string, v: string, d: boolean) => void store.calls.push([g, v, d])),
}));
vi.mock("@/services/live/days", () => ({
  loadCatalog: async () => [
    { fileHash: "a", fileName: "a.mp3", title: "A", guestName: "Linda Moulton Howe" },
    { fileHash: "b", fileName: "b.mp3", title: "B", guestName: "Sean David Morton & Whitley Strieber" },
  ],
}));

const { POST } = await import("../guest-down/route");

let n = 0;
function req(body: unknown): NextRequest {
  n++;
  return new NextRequest("http://localhost/api/live/guest-down", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${n % 250}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  store.calls.length = 0;
  vi.stubEnv("RATING_VOTER_SECRET", "test-secret-test-secret");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/live/guest-down", () => {
  it("a catalog guest, any case: stored under the guest's key and an HMAC voter, never the address", async () => {
    const res = await POST(req({ guest: "linda moulton HOWE", down: true }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(store.calls).toHaveLength(1);
    const [guest, voter, down] = store.calls[0];
    expect(guest).toBe("linda moulton howe");
    expect(voter).toMatch(/^[0-9a-f]{64}$/);
    expect(voter).not.toContain("203.0.113");
    expect(down).toBe(true);
  });

  it("one of two guests on a show counts; taking it back is down: false", async () => {
    expect((await POST(req({ guest: "Whitley Strieber", down: false }))).status).toBe(200);
    expect(store.calls[0]).toEqual(["whitley strieber", expect.any(String), false]);
  });

  it("anything but one catalog guest is refused and nothing is stored", async () => {
    for (const body of [
      { guest: "Nobody Here", down: true },
      { guest: "Linda Moulton Howe & Sean David Morton", down: true },
      { guest: "Linda Moulton Howe", down: "yes" },
      { guest: 7, down: true },
      { down: true },
    ]) {
      expect((await POST(req(body))).status, JSON.stringify(body)).toBe(400);
    }
    expect(store.calls).toHaveLength(0);
  });

  it("without the secret: 503, nothing stored", async () => {
    vi.stubEnv("RATING_VOTER_SECRET", "");
    expect((await POST(req({ guest: "Linda Moulton Howe", down: true }))).status).toBe(503);
    expect(store.calls).toHaveLength(0);
  });
});
