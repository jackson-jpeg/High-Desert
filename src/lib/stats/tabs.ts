/**
 * /stats's tabs (UI plan push 6, batch 1; docs/UI-PLAN.md; Supporters 2026-12-05).
 *
 * Station is everyone's station and needs nothing from IndexedDB; You is this
 * browser's listening; Archive is the catalog. Station is the default and has
 * no parameter, so `/stats` stays the canonical page; the others deep-link as
 * `/stats?tab=you` and `/stats?tab=archive`. Supporters has a path of its own,
 * `/stats/supporters` (the on-air thank-you points there).
 */

import { SUPPORTERS_PATH } from "@/lib/support/supporters";

export const STATS_TABS = [
  { key: "station", label: "Station" },
  { key: "you", label: "You" },
  { key: "archive", label: "Archive" },
  { key: "supporters", label: "Supporters" },
] as const;

export type StatsTab = (typeof STATS_TABS)[number]["key"];

export const DEFAULT_STATS_TAB: StatsTab = "station";

const KEYS = new Set<string>(STATS_TABS.map((t) => t.key));

/** The tab a query string asks for; anything unknown is the default. */
export function parseStatsTab(search: string): StatsTab {
  const asked = new URLSearchParams(search).get("tab");
  return asked && KEYS.has(asked) ? (asked as StatsTab) : DEFAULT_STATS_TAB;
}


/** On the Supporters tab's own path (a look's prefix, /win98 or /night, allowed before it). */
export function onSupportersPath(pathname: string): boolean {
  return /\/stats\/supporters\/?$/.test(pathname);
}

/** The tab a URL asks for: its path, then its query. */
export function statsTabFrom(pathname: string, search: string): StatsTab {
  return onSupportersPath(pathname) ? "supporters" : parseStatsTab(search);
}

/** The URL of a tab: `/stats` for the default, `/stats/supporters`, `/stats?tab=<key>` otherwise. */
export function statsTabHref(tab: StatsTab): string {
  if (tab === "supporters") return SUPPORTERS_PATH;
  return tab === DEFAULT_STATS_TAB ? "/stats" : `/stats?tab=${tab}`;
}
