import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientKey } from "@/lib/utils/rate-limit";
import { isPastStationDay, pastDayGuide } from "@/services/live/past-day";

/**
 * One past station day's log: what aired, for "Last night" under Tonight's
 * log on /live (src/components/live/LastNight.tsx).
 *
 *   GET /api/live/day?day=yyyy-mm-dd  ->  { day, guide: [Slot…] }
 *
 * `day` is a Pacific station day that has ended (from 2026-09-11, before
 * today); anything else is 400. Slot is the schedule's (/api/live/schedule).
 * `guide` is empty for a day the station never froze. Read-only: today and
 * later are refused, so this never freezes a day. A past day's log does not
 * change, so it is cached an hour. 503 without a database.
 */
export async function GET(request: NextRequest) {
  const ip = getClientKey(request);
  const rl = rateLimit(`live-day:${ip}`, { maxRequests: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

  const day = request.nextUrl.searchParams.get("day") ?? "";
  if (!isPastStationDay(day, Date.now())) {
    return NextResponse.json({ error: "not-a-past-day" }, { status: 400 });
  }

  const past = await pastDayGuide(day);
  if (!past) return NextResponse.json({ error: "Station unavailable" }, { status: 503 });
  return NextResponse.json(past, { headers: { "Cache-Control": "public, max-age=3600" } });
}
