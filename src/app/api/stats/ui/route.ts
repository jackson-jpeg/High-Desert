import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientKey } from "@/lib/utils/rate-limit";
import { readJsonObject } from "@/lib/utils/json-body";
import { isNotAudience } from "@/lib/utils/not-audience";
import { isUiEvent } from "@/lib/usage/ui-events";
import { isUsageDevice } from "@/lib/usage/vocab";
import { isLook } from "@/lib/look/look";
import { recordUiEvent, uiTotals } from "@/services/stats/db/ui";

const DAYS = new Set([7, 30, 90]);

/**
 * Interface counters (src/lib/usage/ui-events.ts, docs/usage-tracking.md).
 *
 * POST `{event, device, look?}`: adds one to `ui_daily` for today (UTC).
 * `event` one of UI_EVENTS, `device` phone or desktop (else 400); `look`
 * win98 or night, anything else stored as unknown. Returns `{ok}`. Not the
 * audience (an agent, Jackson's own browser, this box): `{ok}`, not counted.
 * No session, no address, no id. 30/min per client.
 *
 * GET `?days=7|30|90` (else 30) → `{days, events: {event: n}, rows: [{event,
 * device, look, n}]}`. `no-store`, 30/min.
 */
export async function POST(request: NextRequest) {
  const rl = rateLimit(`stats-ui:${getClientKey(request)}`, { maxRequests: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limited" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }
  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;
  const { event, device, look } = parsed.body;
  if (!isUiEvent(event)) return NextResponse.json({ error: "unknown event" }, { status: 400 });
  if (!isUsageDevice(device)) return NextResponse.json({ error: "unknown device" }, { status: 400 });
  if (isNotAudience(request)) return NextResponse.json({ ok: true });
  try {
    await recordUiEvent(event, device, isLook(look) ? look : null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[stats/ui] store error:", err);
    return NextResponse.json({ error: "Stats unavailable" }, { status: 503 });
  }
}

export async function GET(request: NextRequest) {
  const rl = rateLimit(`stats-ui-get:${getClientKey(request)}`, { maxRequests: 30, windowMs: 60_000 });
  if (!rl.allowed) return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  const asked = Number(request.nextUrl.searchParams.get("days"));
  const days = DAYS.has(asked) ? asked : 30;
  try {
    const { events, rows } = await uiTotals(days);
    return NextResponse.json({ days, events, rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[stats/ui] error:", err);
    return NextResponse.json({ error: "Stats unavailable" }, { status: 503 });
  }
}
