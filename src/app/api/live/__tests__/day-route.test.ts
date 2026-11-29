// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildDay, pacificDay, addDays, type CatalogRow, type DayProgram } from "@/lib/live/schedule";

/**
 * GET /api/live/day: a past station day's log, for "Last night" under
 * Tonight's log (2026-11-29). Through the real route and the real Tonight
 * read; the database answers with days frozen by the real `buildDay`, and
 * records every query so "never freezes" is a fact, not a hope.
 */

const CATALOG: CatalogRow[] = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "../../../../../public/seed/library.json"), "utf8"),
);

const frozen = new Map<string, DayProgram>();
let queries: string[] = [];
let failDb = false;

vi.mock("@/services/stats/db/pool", () => ({
  pool: () => ({
    query: async (sql: string, params: unknown[]) => {
      queries.push(sql);
      if (failDb) throw new Error("database down");
      if (sql.includes("live_request_night")) return { rows: [] };
      if (!sql.includes("FROM live_days")) throw new Error(`unexpected query: ${sql}`);
      const days = params[0] as string[];
      return { rows: days.filter((d) => frozen.has(d)).map((d) => ({ day: d, program: frozen.get(d)! })) };
    },
    connect: async () => {
      throw new Error("a past day must be read, never frozen");
    },
  }),
}));

const { GET } = await import("../day/route");

let ip = 0;
function req(url: string): NextRequest {
  ip += 1;
  return new NextRequest(`http://localhost${url}`, { headers: { "x-forwarded-for": `198.51.100.${ip % 250}` } });
}

const today = pacificDay(Date.now());
const yesterday = addDays(today, -1);

beforeEach(() => {
  process.env.DATABASE_URL = "postgres://test/never-connected";
  frozen.clear();
  frozen.set(yesterday, buildDay(yesterday, { catalog: CATALOG, plays: new Map() }, []));
  queries = [];
  failDb = false;
});
afterEach(() => {
  delete process.env.DATABASE_URL;
});

describe("GET /api/live/day", () => {
  it("answers yesterday's whole log, every slot as frozen, cached an hour", async () => {
    const res = await GET(req(`/api/live/day?day=${yesterday}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["day", "guide"]);
    expect(body.day).toBe(yesterday);
    const want = frozen.get(yesterday)!.slots;
    expect(body.guide.length).toBe(want.length);
    expect(body.guide.length).toBeGreaterThan(0);
    expect(body.guide.map((s: { fileHash: string }) => s.fileHash)).toEqual(want.map((s) => s.fileHash));
    // Every slot ended before today began: all of it has aired.
    const midnight = frozen.get(yesterday)!.end;
    for (const s of body.guide) expect(s.end).toBeLessThanOrEqual(midnight);
  });

  it("refuses today and tomorrow (they are the schedule's, and reading them could freeze one)", async () => {
    for (const d of [today, addDays(today, 1)]) {
      const res = await GET(req(`/api/live/day?day=${d}`));
      expect(res.status).toBe(400);
    }
    expect(queries).toEqual([]);
  });

  it("refuses a malformed day, an impossible date, and a day before the station began", async () => {
    for (const d of ["", "yesterday", "2026-11-2", "2026-02-31", "2026-09-10", "2026-11-28;drop"]) {
      const res = await GET(req(`/api/live/day?day=${encodeURIComponent(d)}`));
      expect(res.status, d).toBe(400);
    }
    expect(queries).toEqual([]);
  });

  it("the station's first day is a day", async () => {
    const res = await GET(req("/api/live/day?day=2026-09-11"));
    expect(res.status).toBe(200);
  });

  it("a day never frozen is an empty log, not an error", async () => {
    frozen.clear();
    const res = await GET(req(`/api/live/day?day=${yesterday}`));
    expect(res.status).toBe(200);
    expect((await res.json()).guide).toEqual([]);
  });

  it("is 503 when the database cannot be read", async () => {
    failDb = true;
    const res = await GET(req(`/api/live/day?day=${yesterday}`));
    expect(res.status).toBe(503);
  });
});
