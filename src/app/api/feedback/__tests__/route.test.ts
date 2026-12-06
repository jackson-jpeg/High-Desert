// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/** POST /api/feedback: what reaches the store, and what never does. */

const stored = vi.hoisted(() => [] as unknown[]);
vi.mock("@/services/stats/db/feedback", () => ({
  FEEDBACK_MAX: 1000,
  recordFeedback: vi.fn(async (f: unknown) => void stored.push(f)),
}));

const { POST } = await import("../route");

let n = 0;
const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
function req(body: unknown, ua = BROWSER): NextRequest {
  n++;
  return new NextRequest("http://localhost/api/feedback", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": ua, "x-forwarded-for": `198.51.100.${n % 250}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  stored.length = 0;
});

describe("POST /api/feedback", () => {
  it("stores the trimmed words with the route, look and device: nothing else", async () => {
    const res = await POST(req({ body: "  More Dreamland please  ", route: "live", look: "night", device: "phone", extra: "x" }));
    expect(res.status).toBe(201);
    expect(stored).toEqual([{ body: "More Dreamland please", route: "live", look: "night", device: "phone" }]);
  });

  it("an unknown route, look or device is stored as nothing, never refused", async () => {
    expect((await POST(req({ body: "hi", route: "/secret", look: "aero", device: "tv" }))).status).toBe(201);
    expect(stored).toEqual([{ body: "hi", route: null, look: null, device: null }]);
  });

  it("empty, blank or too long: 400, nothing stored", async () => {
    for (const body of ["", "   ", "x".repeat(1001), 42]) expect((await POST(req({ body }))).status).toBe(400);
    expect(stored).toHaveLength(0);
  });

  it("an agent (curl, a headless browser) is answered the same and stores nothing", async () => {
    expect((await POST(req({ body: "test" }, "curl/8.5.0"))).status).toBe(201);
    expect(stored).toHaveLength(0);
  });
});
