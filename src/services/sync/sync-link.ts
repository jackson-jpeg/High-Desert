/**
 * A sync code as a link and a QR code (2026-12-07, the lead for Jackson: "Sync
 * is too hidden"; docs/sync.md, "The link").
 *
 * The link is `https://highdesert.space/sync#HD-XXXX-...`: the code rides in
 * the fragment, which a browser never sends to a server, so it reaches nobody's
 * log, not even ours. Opening it on the other device connects that browser at
 * once (`SyncHost`), and the page then drops the fragment from the address bar.
 */

import { formatSyncCode, normalizeSyncCode } from "./sync-code";

export const SYNC_PATH = "/sync";
export const SITE_ORIGIN = "https://highdesert.space";

/** The link for a normalized code. */
export function syncLink(bare: string, origin: string = SITE_ORIGIN): string {
  return `${origin}${SYNC_PATH}#${formatSyncCode(bare)}`;
}

/**
 * The normalized code a page's address carries, or null. Only on /sync (with
 * or without a trailing slash), and only from the fragment: a code in the
 * query would have gone to the server.
 */
export function codeFromLocation(loc: { pathname: string; hash: string }): string | null {
  if (loc.pathname.replace(/\/$/, "") !== SYNC_PATH) return null;
  const frag = loc.hash.replace(/^#/, "");
  if (!frag) return null;
  try {
    return normalizeSyncCode(decodeURIComponent(frag));
  } catch {
    return null;
  }
}

/** How many favorites earn the one-time "keep them on your other devices" offer. */
export const NUDGE_FAVORITES = 5;
export const NUDGE_KEY = "hd-sync-nudged";

/** Whether to offer sync now: enough favorites, no code yet, never offered before. */
export function shouldNudge(favorites: number, hasCode: boolean, offeredBefore: boolean): boolean {
  return favorites >= NUDGE_FAVORITES && !hasCode && !offeredBefore;
}
