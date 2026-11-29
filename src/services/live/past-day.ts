import { addDays, pacificDay } from "@/lib/live/pacific";
import type { ProgramSlot } from "@/lib/live/schedule";
import { FIRST_STATION_DAY } from "@/lib/tonight/tonight";
import { tonightData, type TonightDeps } from "@/services/live/tonight";

/**
 * "Last night" (2026-11-29): a past station day's log, for the fold under
 * Tonight's log on /live. Just after midnight Pacific, Tonight's log has
 * nothing aired yet, so "Play from the start" (2026-11-28) had nothing to
 * offer a listener who missed the night before.
 *
 * The program is the Tonight page's (`tonightData`): the day as it was
 * frozen, with the same host swap, request and station breaks applied. It is
 * read-only: `tonightData` freezes only today, and this refuses today and
 * every day after it, so nothing here ever writes `live_days`.
 */

export interface PastDay {
  day: string;
  /** Every slot of the day, in order (the same Slot shape as the schedule's `guide`). */
  guide: ProgramSlot[];
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A station day that has ended: well formed, on or after the station's first day, before today (Pacific). */
export function isPastStationDay(day: string, now: number): boolean {
  if (!DAY_RE.test(day) || addDays(day, 0) !== day) return false;
  return day >= FIRST_STATION_DAY && day < pacificDay(now);
}

/** The day's log, `null` when the program cannot be read (no database, or a failed read). */
export async function pastDayGuide(day: string, deps: TonightDeps = {}): Promise<PastDay | null> {
  const data = await tonightData(day, deps);
  if (!data.available) return null;
  return { day, guide: data.program ? data.program.slots : [] };
}
