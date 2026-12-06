import { pool } from "@/services/stats/db/pool";

/**
 * "Less of this guest" (the call-in lines, 2026-12-04; scripts/schema.sql
 * `guest_downs`). A listener's thumbs-down on a guest from the Live screen,
 * one per guest per voter (an HMAC, never an address). Enough of them and
 * the guest's shows wait behind every other fan favorite on days frozen from
 * then on (`BuildInputs.downedGuests`).
 */

/** Distinct voters within the window that put a guest at the back of the line. */
export const GUEST_DOWN_MIN = 3;
export const GUEST_DOWN_DAYS = 90;

/** Record (down) or withdraw (not down) one voter's thumbs-down on a guest. */
export async function recordGuestDown(guest: string, voter: string, down: boolean): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(voter)) throw new Error("voter must be an HMAC");
  const db = pool();
  if (down) {
    await db.query(
      `INSERT INTO guest_downs (guest, voter) VALUES ($1, $2)
       ON CONFLICT (guest, voter) DO UPDATE SET at = now()`,
      [guest, voter],
    );
  } else {
    await db.query("DELETE FROM guest_downs WHERE guest = $1 AND voter = $2", [guest, voter]);
  }
  await db.query(`DELETE FROM guest_downs WHERE at < now() - make_interval(days => $1)`, [GUEST_DOWN_DAYS]);
}

/** Guests turned down by GUEST_DOWN_MIN distinct voters in the window. A database without the table: nobody. */
export async function loadDownedGuests(): Promise<Set<string>> {
  try {
    const { rows } = await pool().query<{ guest: string }>(
      `SELECT guest FROM guest_downs
        WHERE at >= now() - make_interval(days => $1)
        GROUP BY guest HAVING count(*) >= $2`,
      [GUEST_DOWN_DAYS, GUEST_DOWN_MIN],
    );
    return new Set(rows.map((r) => r.guest));
  } catch {
    return new Set();
  }
}
