// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { UI_EVENTS } from "@/lib/usage/ui-events";

/** /api/stats/ui: only the vocabulary is counted, agents never, and the schema agrees. */

const recordUiEvent = vi.fn(async () => {});
const uiTotals = vi.fn(async () => ({ events: {}, rows: [] }));
vi.mock("@/services/stats/db/ui", () => ({ recordUiEvent, uiTotals }));
const { POST, GET } = await import("../route");

const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
let ip = 0;
function post(body: unknown, ua = BROWSER) {
  ip += 1;
  return POST(
    new NextRequest("http://localhost/api/stats/ui", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.0.${ip}`, "user-agent": ua },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  recordUiEvent.mockClear();
  uiTotals.mockClear();
});

describe("POST /api/stats/ui", () => {
  it("counts every event in the vocabulary with its device and look", async () => {
    for (const event of UI_EVENTS) {
      const r = await post({ event, device: "phone", look: "night" });
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ ok: true });
    }
    expect(recordUiEvent.mock.calls).toEqual(UI_EVENTS.map((e) => [e, "phone", "night"]));
  });

  it("stores an unknown look as null, never refuses for it", async () => {
    expect((await post({ event: "lines-open", device: "desktop", look: "day" })).status).toBe(200);
    expect(recordUiEvent.mock.calls).toEqual([["lines-open", "desktop", null]]);
  });

  it("refuses an unknown event or device, and stores nothing", async () => {
    for (const b of [{ event: "library", device: "phone" }, { event: "lines-open", device: "tablet" }, { event: "lines-open" }, {}]) {
      expect((await post(b)).status).toBe(400);
    }
    expect(recordUiEvent).not.toHaveBeenCalled();
  });

  it("answers an agent and counts nothing", async () => {
    const r = await post({ event: "boot-shown", device: "desktop" }, "Mozilla/5.0 HeadlessChrome/131.0");
    expect(await r.json()).toEqual({ ok: true });
    expect(recordUiEvent).not.toHaveBeenCalled();
  });
});

describe("GET /api/stats/ui", () => {
  it("answers 7, 30 or 90 days, else 30", async () => {
    for (const [q, d] of [["7", 7], ["90", 90], ["5", 30], ["", 30]] as const) {
      const r = await GET(new NextRequest(`http://localhost/api/stats/ui?days=${q}`, { headers: { "x-forwarded-for": `10.9.1.${d}` } }));
      expect(r.status).toBe(200);
      expect((await r.json()).days).toBe(d);
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
    expect(uiTotals.mock.calls.map((c) => (c as unknown[])[0])).toEqual([7, 90, 30, 30]);
  });
});

describe("the schema", () => {
  it("allows exactly the events the app sends", () => {
    const sql = readFileSync("scripts/schema.sql", "utf8");
    const block = sql.slice(sql.indexOf("CREATE TABLE IF NOT EXISTS ui_daily"));
    const check = block.slice(block.indexOf("CHECK (event IN ("), block.indexOf("))"));
    const words = [...check.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
    expect(words).toEqual([...UI_EVENTS]);
  });
});
