import { buildUserDataExport, importUserData, parseUserData, type ImportSummary } from "@/services/user-data/portable";
import { safeGetItem, safeRemoveItem, safeSetItem } from "@/lib/utils/safe-storage";
import { normalizeSyncCode, open, seal, syncKeys, type SealedBox } from "./sync-code";

/**
 * One sync (docs/sync.md): read the box, merge it in with the Import's own
 * add-only merge, then upload this browser's Export, sealed, on the version
 * it read. A box that moved on in between is a 409, and the whole round runs
 * once more on the newer box, so a sync never drops what another device added.
 *
 * The code stays in this browser's storage (`hd-sync-code`) so the next visit
 * syncs by itself; Stop syncing here forgets it, Delete from the station
 * removes the box too.
 */

export const SYNC_CODE_KEY = "hd-sync-code";
export const SYNC_AT_KEY = "hd-sync-at";
/** Mirrors SYNC_DATA_MAX on the server (src/services/stats/db/sync-boxes.ts). */
const DATA_MAX = 2 * 1024 * 1024;

export type SyncFailure = "no-box" | "bad-box" | "too-large" | "offline" | "unavailable" | "busy";
export type SyncResult = { ok: true; merged: ImportSummary | null; at: number } | { ok: false; reason: SyncFailure };

/** What the dialog says for each failure. Listener copy: no em dashes. */
export const SYNC_FAILURE_TEXT: Record<SyncFailure, string> = {
  "no-box": "No synced library has that code. Check it on your other device and try again.",
  "bad-box": "That code does not open the synced library. Check it and try again.",
  "too-large": "Your library is too big to sync. Export My Data still saves all of it.",
  offline: "Could not reach the station. Try again when you are back online.",
  unavailable: "Sync is not working on the station right now. Try again in a few minutes.",
  busy: "Another device was syncing at the same moment. Try again.",
};

export function savedSyncCode(): string | null {
  const v = safeGetItem("local", SYNC_CODE_KEY);
  return v ? normalizeSyncCode(v) : null;
}

export function lastSyncedAt(): number | null {
  const v = Number(safeGetItem("local", SYNC_AT_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function forgetSyncCode(): void {
  safeRemoveItem("local", SYNC_CODE_KEY);
  safeRemoveItem("local", SYNC_AT_KEY);
}

let inFlight: Promise<SyncResult> | null = null;

/**
 * Sync with the box for `bare` (a normalized code). `mustExist`: the code was
 * typed in from another device, so a box that is not there is a mistyped
 * code, never a new box. On success the code is kept for the next visit.
 */
export function syncNow(bare: string, opts: { mustExist?: boolean } = {}): Promise<SyncResult> {
  if (!inFlight) inFlight = run(bare, !!opts.mustExist).finally(() => (inFlight = null));
  return inFlight;
}

async function run(bare: string, mustExist: boolean): Promise<SyncResult> {
  const keys = await syncKeys(bare);
  let merged: ImportSummary | null = null;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const got = await fetch(`/api/sync?id=${keys.id}`, { cache: "no-store" });
      let base = 0;
      if (got.status === 200) {
        const box = (await got.json()) as SealedBox & { version: number };
        const text = await open(keys, box);
        if (text === null) return { ok: false, reason: "bad-box" };
        const parsed = parseUserData(text);
        if (!parsed.ok) return { ok: false, reason: "bad-box" };
        merged = await importUserData(parsed.data);
        base = box.version;
      } else if (got.status === 404) {
        if (mustExist && attempt === 0) return { ok: false, reason: "no-box" };
      } else {
        return { ok: false, reason: "unavailable" };
      }

      const sealed = await seal(keys, JSON.stringify(await buildUserDataExport()));
      if (sealed.data.length > DATA_MAX) return { ok: false, reason: "too-large" };
      const put = await fetch("/api/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: keys.id, base, ...sealed }),
      });
      if (put.status === 409) continue;
      if (put.status === 413) return { ok: false, reason: "too-large" };
      if (!put.ok) return { ok: false, reason: "unavailable" };
      const at = Date.now();
      safeSetItem("local", SYNC_CODE_KEY, bare);
      safeSetItem("local", SYNC_AT_KEY, String(at));
      return { ok: true, merged, at };
    }
    return { ok: false, reason: "busy" };
  } catch {
    return { ok: false, reason: "offline" };
  }
}

/** Delete from the station: the box goes, and this browser forgets the code. */
export async function deleteSyncBox(bare: string): Promise<boolean> {
  const { id } = await syncKeys(bare);
  try {
    const res = await fetch("/api/sync", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  forgetSyncCode();
  return true;
}
