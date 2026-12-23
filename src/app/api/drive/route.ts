import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientKey } from "@/lib/utils/rate-limit";
import { isNotAudience } from "@/lib/utils/not-audience";
import { NIGHT_DRIVE_ON } from "@/lib/drive/flag";
import { sawWindowOpen } from "@/lib/drive/sightings";
import { DRIVER_ID_RE, driverRef, flash, pulse, sawIt } from "@/services/drive/pulse";

/**
 * Night Drive's road between drivers (docs/night-drive.md,
 * src/services/drive/pulse.ts).
 *
 * GET `?d=<driver>&since=<ms>&saw=<sighting key>` → **`{drivers, flashes: [ms], saw, now}`**:
 * other drivers on the road, others' flashes after `since`, and for a sighting
 * key how many others pressed "I saw it" (null without one). Marks the driver
 * on the road. `no-store`, 30/min.
 *
 * POST `{d, action: "flash"}` → `{ok}`: your brights, to everyone else on the
 * road. One per 4 s and 40 an hour per client (**429** past that).
 * POST `{d, action: "saw", key}` → `{ok, others}`: "I saw it" for a sighting
 * on now or just ended (**409** `closed` otherwise), once per driver.
 *
 * **400** for a malformed driver id or body, **404** with the switch off. An
 * agent's user agent (not the audience) is answered and not counted.
 */

const NO_STORE = { "Cache-Control": "no-store" };

function off() {
  return NextResponse.json({ error: "not-found" }, { status: 404 });
}

export async function GET(request: NextRequest) {
  if (!NIGHT_DRIVE_ON) return off();
  const ip = getClientKey(request);
  if (!rateLimit(`drive-pulse:${ip}`, { maxRequests: 30, windowMs: 60_000 }).allowed) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  const p = request.nextUrl.searchParams;
  const d = p.get("d") ?? "";
  if (!DRIVER_ID_RE.test(d)) return NextResponse.json({ error: "bad-driver" }, { status: 400 });
  const since = Number(p.get("since") ?? 0);
  const key = p.get("saw");
  const out = pulse(driverRef(d), Number.isFinite(since) ? since : 0, key && key.length <= 20 ? key : null, Date.now(), !isNotAudience(request));
  return NextResponse.json(out, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  if (!NIGHT_DRIVE_ON) return off();
  const ip = getClientKey(request);
  let body: { d?: unknown; action?: unknown; key?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad-body" }, { status: 400 });
  }
  const d = typeof body.d === "string" ? body.d : "";
  if (!DRIVER_ID_RE.test(d)) return NextResponse.json({ error: "bad-driver" }, { status: 400 });
  const counted = !isNotAudience(request);
  if (body.action === "flash") {
    const burst = rateLimit(`drive-flash:${ip}`, { maxRequests: 1, windowMs: 4_000 });
    const hour = rateLimit(`drive-flash-h:${ip}`, { maxRequests: 40, windowMs: 3_600_000 });
    if (!burst.allowed || !hour.allowed) return NextResponse.json({ error: "rate" }, { status: 429 });
    if (counted) flash(driverRef(d));
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }
  if (body.action === "saw") {
    const key = typeof body.key === "string" ? body.key : "";
    if (!rateLimit(`drive-saw:${ip}`, { maxRequests: 20, windowMs: 3_600_000 }).allowed) {
      return NextResponse.json({ error: "rate" }, { status: 429 });
    }
    if (!sawWindowOpen(key, Date.now())) return NextResponse.json({ error: "closed" }, { status: 409 });
    const others = counted ? sawIt(driverRef(d), key) : 0;
    return NextResponse.json({ ok: true, others }, { headers: NO_STORE });
  }
  return NextResponse.json({ error: "bad-action" }, { status: 400 });
}
