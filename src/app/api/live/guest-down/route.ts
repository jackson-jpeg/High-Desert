import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientKey } from "@/lib/utils/rate-limit";
import { readJsonObject } from "@/lib/utils/json-body";
import { voterId } from "@/lib/utils/client-key";
import { guestsOf } from "@/lib/live/schedule";
import { loadCatalog } from "@/services/live/days";
import { recordGuestDown } from "@/services/live/guest-downs";

let guests: Promise<Set<string>> | null = null;

/** Every guest key in the catalog: a vote names one of these or nothing. */
function catalogGuests(): Promise<Set<string>> {
  guests ??= loadCatalog().then((rows) => {
    const set = new Set<string>();
    for (const row of rows) for (const g of guestsOf(row.guestName)) set.add(g);
    return set;
  });
  return guests;
}

/**
 * "Less of this guest" from the Live screen (2026-12-06,
 * src/services/live/guest-downs.ts). Body `{guest, down}`: `guest` a guest of
 * a catalog show, as written or any case; `down` true to ask for less, false
 * to take it back. Returns `{ok}`. One vote per client per guest, stored as
 * `voterId()` (an HMAC under RATING_VOTER_SECRET, never the address): 503
 * without the secret, 400 for anything that is not a catalog guest. 20/min.
 */
export async function POST(request: NextRequest) {
  const ip = getClientKey(request);
  const rl = rateLimit(`live-guest-down:${ip}`, { maxRequests: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limited" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }
  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;
  const { guest, down } = parsed.body;
  if (typeof guest !== "string" || guest.length > 120 || typeof down !== "boolean") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const key = guestsOf(guest);
  if (key.length !== 1 || !(await catalogGuests()).has(key[0])) {
    return NextResponse.json({ error: "Unknown guest" }, { status: 400 });
  }
  const secret = process.env.RATING_VOTER_SECRET;
  if (!secret) {
    console.error("[live/guest-down] RATING_VOTER_SECRET is not set, refusing to record votes");
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
  try {
    await recordGuestDown(key[0], voterId(ip, secret), down);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[live/guest-down] store error:", err);
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
}
