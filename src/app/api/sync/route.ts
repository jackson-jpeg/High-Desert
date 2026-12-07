import { NextRequest, NextResponse } from "next/server";
import { rateLimit, getClientKey } from "@/lib/utils/rate-limit";
import { readJsonObject } from "@/lib/utils/json-body";
import { deleteSyncBox, isSyncData, isSyncId, isSyncIv, readSyncBox, writeSyncBox, SYNC_DATA_MAX } from "@/services/stats/db/sync-boxes";

/**
 * Sync boxes (2026-12-07, docs/sync.md). The browser encrypts; this stores
 * ciphertext under an id that is a hash of the sync code, and never sees the
 * code or anything it could read.
 *
 * - GET `?id=` → 200 `{version, iv, enc, data}`, 404 `{error: "no-box"}`.
 * - PUT `{id, base, iv, enc, data}` → 200 `{version}`; 409 `{error: "stale",
 *   version}` when the box is no longer at `base` (0: there was none).
 * - DELETE `{id}` → 200 `{ok}` (Delete from the station).
 *
 * 400 for anything malformed, 413 past 2 MB of data, 503 without a database.
 * Reads 30 a minute, writes 20 per 10 minutes, per client. `no-store`.
 */

const NO_STORE = { "Cache-Control": "no-store" };

function limited(request: NextRequest, kind: "read" | "write") {
  const rl =
    kind === "read"
      ? rateLimit(`sync-read:${getClientKey(request)}`, { maxRequests: 30, windowMs: 60_000 })
      : rateLimit(`sync-write:${getClientKey(request)}`, { maxRequests: 20, windowMs: 600_000 });
  if (rl.allowed) return null;
  return NextResponse.json(
    { error: "Rate limited" },
    { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)), ...NO_STORE } },
  );
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: NO_STORE });

function unavailable(err: unknown) {
  console.error("[sync] store error:", err);
  return bad("Unavailable", 503);
}

export async function GET(request: NextRequest) {
  const rl = limited(request, "read");
  if (rl) return rl;
  const id = request.nextUrl.searchParams.get("id");
  if (!isSyncId(id)) return bad("bad-id");
  try {
    const box = await readSyncBox(id);
    if (!box) return bad("no-box", 404);
    return NextResponse.json(box, { headers: NO_STORE });
  } catch (err) {
    return unavailable(err);
  }
}

export async function PUT(request: NextRequest) {
  const rl = limited(request, "write");
  if (rl) return rl;
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > SYNC_DATA_MAX + 4096) return bad("too-large", 413);
  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;
  const { id, base, iv, enc, data } = parsed.body;
  if (!isSyncId(id)) return bad("bad-id");
  if (typeof base !== "number" || !Number.isInteger(base) || base < 0) return bad("bad-base");
  if (!isSyncIv(iv) || (enc !== "gzip" && enc !== "none")) return bad("bad-box");
  if (typeof data === "string" && data.length > SYNC_DATA_MAX) return bad("too-large", 413);
  if (!isSyncData(data)) return bad("bad-box");
  try {
    const r = await writeSyncBox(id, base, { iv, enc, data });
    if ("conflict" in r) return NextResponse.json({ error: "stale", version: r.conflict }, { status: 409, headers: NO_STORE });
    return NextResponse.json({ version: r.version }, { headers: NO_STORE });
  } catch (err) {
    return unavailable(err);
  }
}

export async function DELETE(request: NextRequest) {
  const rl = limited(request, "write");
  if (rl) return rl;
  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;
  if (!isSyncId(parsed.body.id)) return bad("bad-id");
  try {
    await deleteSyncBox(parsed.body.id);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return unavailable(err);
  }
}
