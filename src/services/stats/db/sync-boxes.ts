import { pool } from "./pool";

/**
 * Sync boxes (scripts/schema.sql `sync_boxes`, docs/sync.md): ciphertext under
 * an id the server cannot turn back into a sync code. Every upload names the
 * version it was built on; a box that moved on since is a conflict, and the
 * browser merges again before it tries once more.
 */

export const SYNC_DATA_MAX = 2 * 1024 * 1024;
export const SYNC_KEEP_DAYS = 180;

export interface SyncBox {
  version: number;
  iv: string;
  enc: "gzip" | "none";
  data: string;
}

export const isSyncId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
export const isSyncIv = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9+/]{16}$/.test(v);
export const isSyncData = (v: unknown): v is string =>
  typeof v === "string" && v.length >= 1 && v.length <= SYNC_DATA_MAX && /^[A-Za-z0-9+/]+={0,2}$/.test(v);

export async function readSyncBox(id: string): Promise<SyncBox | null> {
  const { rows } = await pool().query<SyncBox>(
    `SELECT version, iv, enc, data FROM sync_boxes
      WHERE id = $1 AND updated_at >= now() - make_interval(days => $2)`,
    [id, SYNC_KEEP_DAYS],
  );
  return rows[0] ?? null;
}

/**
 * Store a box built on `base` (0: there was none). Returns the new version,
 * or `{conflict}` with the version the box is at now (0: gone).
 */
export async function writeSyncBox(
  id: string,
  base: number,
  box: Omit<SyncBox, "version">,
): Promise<{ version: number } | { conflict: number }> {
  const db = pool();
  await db.query("DELETE FROM sync_boxes WHERE updated_at < now() - make_interval(days => $1)", [SYNC_KEEP_DAYS]);
  const { rows } =
    base === 0
      ? await db.query<{ version: number }>(
          `INSERT INTO sync_boxes (id, version, iv, enc, data) VALUES ($1, 1, $2, $3, $4)
           ON CONFLICT (id) DO NOTHING RETURNING version`,
          [id, box.iv, box.enc, box.data],
        )
      : await db.query<{ version: number }>(
          `UPDATE sync_boxes SET version = version + 1, iv = $3, enc = $4, data = $5, updated_at = now()
            WHERE id = $1 AND version = $2 RETURNING version`,
          [id, base, box.iv, box.enc, box.data],
        );
  if (rows[0]) return { version: rows[0].version };
  const now = await db.query<{ version: number }>("SELECT version FROM sync_boxes WHERE id = $1", [id]);
  return { conflict: now.rows[0]?.version ?? 0 };
}

export async function deleteSyncBox(id: string): Promise<void> {
  await pool().query("DELETE FROM sync_boxes WHERE id = $1", [id]);
}
