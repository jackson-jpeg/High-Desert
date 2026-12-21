/**
 * The phone Library's swipe tip is shown once, ever (the lead, 2026-12-21:
 * it came back on every visit and, with Explore and the on-air bar, took a
 * quarter of the screen). Shown once or dismissed, it is marked here, in
 * localStorage, and never shown again; nor over an empty list.
 */
export const SWIPE_TIP_KEY = "hd-swipe-tip-seen";

type Store = Pick<Storage, "getItem" | "setItem">;

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** True once the tip has been shown or dismissed in this browser. Storage we cannot read counts as seen: never nag. */
export function swipeTipSeen(s: Store | null = store()): boolean {
  if (!s) return true;
  try {
    return s.getItem(SWIPE_TIP_KEY) !== null;
  } catch {
    return true;
  }
}

export function markSwipeTipSeen(s: Store | null = store()): void {
  try {
    s?.setItem(SWIPE_TIP_KEY, "1");
  } catch {
    /* storage blocked: it was shown; nothing more to do */
  }
}

/** Whether to show it now: a phone, a list with shows in it, and never seen. */
export function shouldShowSwipeTip(opts: { isMobile: boolean; rows: number; seen: boolean; legacyDismissed: boolean }): boolean {
  return opts.isMobile && opts.rows > 0 && !opts.seen && !opts.legacyDismissed;
}
