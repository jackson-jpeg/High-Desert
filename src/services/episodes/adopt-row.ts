import type { Episode } from "@/db/schema";
import { usePlayerStore } from "@/stores/player-store";

/**
 * The player is on a stand-in for `row`'s show: hand it the real row.
 *
 * Two stand-ins play before the library has its rows: the live station's
 * slot-made episode (a first-time listener tunes in while the seed is still
 * importing) and the Library's first screen, drawn from the catalog before
 * IndexedDB answers (src/lib/library/first-screen.ts). Neither has an id, and
 * an episode without one is never saved as `last-episode-id` nor written to
 * history: a reload came back to an empty player, with nothing for ▶ to
 * resume. Same show, same file: only the object changes, so nothing restarts
 * and the station does not read it as the listener picking a show. Touches
 * the player store only, never IndexedDB.
 */
export function adoptRow(row: Episode): void {
  const cur = usePlayerStore.getState().currentEpisode;
  if (cur && cur.id == null && cur.fileHash === row.fileHash && row.id != null) {
    usePlayerStore.setState({ currentEpisode: row });
  }
}

/** The row among `rows` for the stand-in now playing, adopted. */
export function adoptPlayingRow(rows: readonly Episode[]): void {
  const cur = usePlayerStore.getState().currentEpisode;
  if (!cur || cur.id != null) return;
  const row = rows.find((r) => r.fileHash === cur.fileHash);
  if (row) adoptRow(row);
}
