/**
 * The one-time move from www.highdesert.space to highdesert.space (2026-12).
 *
 * www and bare are different origins, and everything a listener owns lives in
 * the origin's IndexedDB and localStorage (CLAUDE.md, "Data safety"). On
 * 2026-11-30 a redirect sent www to bare and every www listener's library,
 * history and Listened hours looked wiped (docs/sessions/2026-12-01-www-origin.md).
 *
 * The move: a page on www builds the portable export (the same file Export My
 * Data writes) and its `hd-*` localStorage keys, and hands them by postMessage
 * to a hidden frame on bare (`/move-receiver`), which merges them with Import's
 * add-only merge and proves it: an import of the same data must then change
 * nothing. Only then does www mark itself moved. **www's data is never
 * deleted**, so a move that fails is simply tried again on the next visit.
 *
 * www and bare are the same site, so in Chromium and Firefox the frame reads
 * bare's own storage. **WebKit (Safari, every iOS browser) partitions a
 * cross-origin frame's IndexedDB even when it is same-site** (localStorage it
 * does not): measured 2026-12-04, `document.hasStorageAccess()` false in the
 * frame and bare's own database invisible. A merge there lands in a partition
 * and "verifies" against it, so the receiver refuses (`partitioned`) without
 * storage access, and records written before that check (no `v`) count as
 * no move at all. Every message is checked on both ends by exact origin.
 */
import type { ImportSummary, UserDataFile } from "@/services/user-data/portable";

/** localStorage on www: set once the move is proven, never cleared by the move. */
export const MOVE_DONE_KEY = "hd-moved-to-bare";
export const RECEIVER_PATH = "/move-receiver";
/** A record without this version predates the partition check and proves nothing. */
export const MOVE_RECORD_VERSION = 2;

/** localStorage keys that are this move's own bookkeeping, never carried. */
const NOT_CARRIED = new Set([MOVE_DONE_KEY]);

export type ToReceiver = { type: "hd-move"; data: UserDataFile; local: Record<string, string> };
export type FromReceiver =
  | { type: "hd-move-ready" }
  | { type: "hd-move-result"; ok: true; summary: ImportSummary; localCopied: number }
  | { type: "hd-move-result"; ok: false; reason: string };

type Loc = Pick<Location, "protocol" | "hostname" | "port">;

function origin(protocol: string, hostname: string, port: string): string {
  return `${protocol}//${hostname}${port ? `:${port}` : ""}`;
}

/** On www: the bare origin to move to, or null anywhere else. */
export function bareOriginFor(loc: Loc): string | null {
  if (!loc.hostname.startsWith("www.")) return null;
  return origin(loc.protocol, loc.hostname.slice(4), loc.port);
}

/** On bare (the receiver): the only origin allowed to send it data. */
export function wwwOriginFor(loc: Loc): string {
  return origin(loc.protocol, `www.${loc.hostname}`, loc.port);
}

/** The `hd-*` localStorage entries to carry, the move's own marker excluded. */
export function carriedLocal(storage: Pick<Storage, "length" | "key" | "getItem">): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !key.startsWith("hd-") || NOT_CARRIED.has(key)) continue;
    const value = storage.getItem(key);
    if (value !== null) out[key] = value;
  }
  return out;
}

/** Add-only: write each carried key the target lacks; never overwrite. Returns how many were written. */
export function mergeLocal(
  target: Pick<Storage, "getItem" | "setItem">,
  entries: Record<string, string>,
): number {
  let n = 0;
  for (const [key, value] of Object.entries(entries)) {
    if (!key.startsWith("hd-") || NOT_CARRIED.has(key) || typeof value !== "string") continue;
    if (target.getItem(key) !== null) continue;
    target.setItem(key, value);
    n++;
  }
  return n;
}

/** Is there anything on www worth moving? */
export function hasAnything(data: UserDataFile, local: Record<string, string>): boolean {
  return (
    data.episodes.length + data.history.length + data.bookmarks.length + data.playlists.length > 0 ||
    Object.keys(data.prefs).length > 0 ||
    Object.keys(local).length > 0
  );
}

/** The newest moment anything in the export was written (0 when nothing is dated). */
export function newestStamp(data: UserDataFile): number {
  let n = 0;
  for (const e of data.episodes) n = Math.max(n, e.lastPlayedAt ?? 0, e.favoritedAt ?? 0, e.flaggedAt ?? 0);
  for (const h of data.history) n = Math.max(n, h.timestamp + h.duration * 1000);
  for (const b of data.bookmarks) n = Math.max(n, b.createdAt);
  for (const p of data.playlists) n = Math.max(n, p.updatedAt);
  return n;
}

/**
 * Move again? Not while the last proven move is newer than everything www
 * holds; yes when there is no record or www has been written to since. The
 * move is add-only, so moving again repeats nothing.
 */
export function needsMove(record: string | null, data: UserDataFile): boolean {
  if (!record) return true;
  let at = 0;
  try {
    const r = JSON.parse(record) as { at?: unknown; v?: unknown };
    if (r?.v !== MOVE_RECORD_VERSION) return true;
    at = Number(r.at) || 0;
  } catch {
    return true;
  }
  return newestStamp(data) > at;
}
