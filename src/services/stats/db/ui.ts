/**
 * Interface counters: daily rows in `ui_daily`, nothing else
 * (src/lib/usage/ui-events.ts).
 */
import { pool } from "./pool";
import { UI_EVENTS, type UiEvent } from "@/lib/usage/ui-events";
import type { UsageDevice } from "@/lib/usage/vocab";
import type { Look } from "@/lib/look/look";

export async function recordUiEvent(event: UiEvent, device: UsageDevice, look: Look | null): Promise<void> {
  await pool().query(
    `INSERT INTO ui_daily (day, event, device, look, n)
     VALUES ((now() AT TIME ZONE 'UTC')::date, $1, $2, $3, 1)
     ON CONFLICT (day, event, device, look) DO UPDATE SET n = ui_daily.n + 1`,
    [event, device, look ?? "unknown"],
  );
}

export interface UiRow {
  event: UiEvent;
  device: UsageDevice;
  look: Look | "unknown";
  n: number;
}

/** The last `days` UTC days, today included: every event with a count, by device and look. */
export async function uiTotals(days: number): Promise<{ events: Record<UiEvent, number>; rows: UiRow[] }> {
  const { rows } = await pool().query<{ event: UiEvent; device: UsageDevice; look: Look | "unknown"; n: string }>(
    `SELECT event, device, look, sum(n)::bigint AS n FROM ui_daily
      WHERE day > (now() AT TIME ZONE 'UTC')::date - $1::int
      GROUP BY event, device, look ORDER BY event, device, look`,
    [days],
  );
  const out = rows.map((r) => ({ ...r, n: Number(r.n) }));
  const events = Object.fromEntries(
    UI_EVENTS.map((e) => [e, out.filter((r) => r.event === e).reduce((a, r) => a + r.n, 0)]),
  ) as Record<UiEvent, number>;
  return { events, rows: out };
}
