import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientKey } from "@/lib/utils/rate-limit";
import { readJsonObject } from "@/lib/utils/json-body";
import { isUsageDevice, isUsageRoute } from "@/lib/usage/vocab";
import { isNotAudience } from "@/lib/utils/not-audience";
import { FEEDBACK_MAX, recordFeedback } from "@/services/stats/db/feedback";

/**
 * A listener's feedback (2026-12-06, the call-in lines: "a small feedback
 * link"). Body `{body, route?, look?, device?}`: `body` 1 to 1,000 characters
 * after trimming (else 400); `route` one of the usage routes, `look`
 * win98/night, `device` phone/desktop, each stored NULL when anything else.
 * Returns 201 `{ok}`. 5 per 10 minutes per client. Stored with no session,
 * address, agent or id; an agent's or this box's own request answers the same
 * and stores nothing (`isNotAudience`). Read by the weekly digest.
 */
export async function POST(request: NextRequest) {
  const rl = rateLimit(`feedback:${getClientKey(request)}`, { maxRequests: 5, windowMs: 600_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limited" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }
  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;
  const { body, route, look, device } = parsed.body;
  const text = typeof body === "string" ? body.trim() : "";
  if (!text || text.length > FEEDBACK_MAX) {
    return NextResponse.json({ error: "Feedback must be 1 to 1000 characters" }, { status: 400 });
  }
  if (isNotAudience(request)) return NextResponse.json({ ok: true }, { status: 201 });
  try {
    await recordFeedback({
      body: text,
      route: isUsageRoute(route) ? route : null,
      look: look === "win98" || look === "night" ? look : null,
      device: isUsageDevice(device) ? device : null,
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("[feedback] store error:", err);
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
}
