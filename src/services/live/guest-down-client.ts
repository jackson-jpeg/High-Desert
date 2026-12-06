import { guestsOf } from "@/lib/live/schedule";
import { safeGetItem, safeSetItem } from "@/lib/utils/safe-storage";

/**
 * This browser's "less of this guest" (the Live screen's thumbs-down,
 * 2026-12-06): kept in localStorage `hd-guest-downs` (guest keys) so the
 * button remembers, and sent to `/api/live/guest-down`, which keeps one vote
 * per client per guest.
 */
export const GUEST_DOWNS_KEY = "hd-guest-downs";

export function downedHere(): Set<string> {
  try {
    const v = JSON.parse(safeGetItem("local", GUEST_DOWNS_KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((g): g is string => typeof g === "string") : []);
  } catch {
    return new Set();
  }
}

/** Ask for less of a guest (or take it back). Returns the new state. */
export function setGuestDown(guest: string, down: boolean): boolean {
  const key = guestsOf(guest)[0];
  if (!key) return false;
  const set = downedHere();
  if (down) set.add(key);
  else set.delete(key);
  safeSetItem("local", GUEST_DOWNS_KEY, JSON.stringify([...set])); // refused or full: the vote still goes
  fetch("/api/live/guest-down", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guest, down }),
  }).catch(() => {});
  return down;
}
