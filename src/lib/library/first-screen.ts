import type { Episode } from "@/db/schema";

/**
 * The Library's first screen, drawn before IndexedDB answers (2026-11-30).
 *
 * The list waits on a Dexie read, and on a first visit on the seed import
 * behind it, and "Tuning in to the archive…" stood there for that long. The
 * server now hands the page the first screen of the catalog in the default
 * order (newest air date first, the order of `useLibraryEpisodes`), only the
 * fields a row draws, and the page shows those rows in place of the skeleton
 * until its own rows arrive. They are catalog rows, not the listener's: no
 * id, no favourite, no position. Nothing here or in the page writes them
 * anywhere; a tap plays through the ordinary `play-episode` path (which
 * guards every write on an id, as for the live station's slot-made shows)
 * and the player adopts the real row once the library has it
 * (src/services/episodes/adopt-row.ts).
 */

/** Enough rows for the tallest screen at the smallest text size. */
export const FIRST_SCREEN_ROWS = 30;

/** A catalog row as `public/seed/library.json` holds it, as far as a list row reads it. */
export interface SeedRow {
  fileHash: string;
  fileName: string;
  title?: string;
  airDate?: string;
  guestName?: string;
  showType?: Episode["showType"];
  topic?: string;
  duration?: number;
  fileSize?: number;
  sourceUrl?: string;
  archiveIdentifier?: string;
  aiCategory?: string;
  aiSeries?: string;
  aiSeriesPart?: number;
}

/** What crosses from the server: one row's drawn fields, nothing else. */
export type FirstScreenRow = SeedRow;

const FIELDS = [
  "fileHash", "fileName", "title", "airDate", "guestName", "showType", "topic", "duration",
  "fileSize", "sourceUrl", "archiveIdentifier", "aiCategory", "aiSeries", "aiSeriesPart",
] as const satisfies readonly (keyof SeedRow)[];

/**
 * The first `n` rows of the catalog, newest air date first (undated last, as
 * IndexedDB's `orderBy("airDate").reverse()` leaves them out of the dated
 * run), trimmed to the fields a row draws.
 */
export function firstScreenRows(catalog: readonly SeedRow[], n = FIRST_SCREEN_ROWS): FirstScreenRow[] {
  const dated = catalog.filter((r) => typeof r.airDate === "string" && r.airDate !== "" && r.fileHash);
  dated.sort((a, b) => (a.airDate! < b.airDate! ? 1 : a.airDate! > b.airDate! ? -1 : a.fileHash < b.fileHash ? 1 : -1));
  return dated.slice(0, n).map((r) => {
    const out = {} as Record<string, unknown>;
    for (const f of FIELDS) if (r[f] !== undefined && r[f] !== null) out[f] = r[f];
    return out as unknown as FirstScreenRow;
  });
}

/**
 * The rows as the list draws episodes. No id (so nothing can be written
 * through one), source archive, the stream's address as its path.
 */
export function firstScreenEpisodes(rows: readonly FirstScreenRow[]): Episode[] {
  return rows.map((r) => ({
    ...r,
    filePath: r.sourceUrl ?? "",
    fileSize: r.fileSize ?? 0,
    source: "archive",
    createdAt: 0,
    updatedAt: 0,
  }));
}
