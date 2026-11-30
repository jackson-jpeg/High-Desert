/**
 * The idle player's Random Show (2026-11-30, Jackson): one show from the
 * listener's library, picked ahead of the tap so the tap itself can start it
 * synchronously (the browser's permission to play sound lasts only as long as
 * the gesture). Never a pulled show, never a local file (it may be gone from
 * disk); a catalog show from archive.org.
 */
import { db, type Episode } from "@/db";
import { isRemovedFromCatalog } from "@/lib/library/removed-episodes";

export function canBeRandomShow(ep: Pick<Episode, "fileHash"> | undefined | null): ep is Episode {
  return !!ep && typeof ep.fileHash === "string" && ep.fileHash.startsWith("archive:") && !isRemovedFromCatalog(ep);
}

/** One show from the library at random, or null when there is none (yet). Reads only. */
export async function pickRandomShow(random: () => number = Math.random): Promise<Episode | null> {
  const keys = await db.episodes.toCollection().primaryKeys();
  for (let tries = 0; tries < 8 && keys.length > 0; tries++) {
    const ep = await db.episodes.get(keys[Math.floor(random() * keys.length)]);
    if (canBeRandomShow(ep)) return ep;
  }
  return null;
}
