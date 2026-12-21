/**
 * What the interface counts (docs/usage-tracking.md, "Interface counters",
 * 2026-11-30): one row per UTC day per event, device and look in `ui_daily`.
 * Asked for by Jackson before the Library redesign: which views people use.
 * The schema's CHECK lists the same words; ui-events.test.ts holds them equal.
 *
 *   library-list / library-dial   the Library was shown as the list / the dial
 *   boot-shown                    the boot screen was drawn
 *   boot-left                     the page was left while the boot screen was up
 *   lines-open                    the phone lines were opened (sheet, Notepad or call box)
 *   random-show / play-live       the idle player's two buttons
 *   shows-page                    /shows or /shows/<year> was viewed
 *   remind-request                "Remind me" saved tonight's Request Line to a calendar
 *
 * Counters only: no session, no address, no id. Each event at most once per
 * page load (src/services/stats/ui-client.ts).
 */
export const UI_EVENTS = [
  "library-list",
  "library-dial",
  "boot-shown",
  "boot-left",
  "lines-open",
  "random-show",
  "play-live",
  "shows-page",
  "remind-request",
] as const;
export type UiEvent = (typeof UI_EVENTS)[number];

export function isUiEvent(s: unknown): s is UiEvent {
  return typeof s === "string" && (UI_EVENTS as readonly string[]).includes(s);
}
