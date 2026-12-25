"use client";

import { useSyncExternalStore } from "react";
import { readChristmas, readSeason, type Season } from "@/lib/season/season";

const never = () => () => {};

/**
 * The holiday season the page is dressed for (`<html data-season>`, set
 * before first paint by SEASON_SCRIPT). Null on the server and through
 * hydration, so the first client render matches the server's.
 */
export function useSeason(): Season | null {
  return useSyncExternalStore(never, () => readSeason(), () => null);
}

/** Christmas is out (`<html data-christmas="on">`, 1 December to 1 January). False on the server and through hydration. */
export function useChristmas(): boolean {
  return useSyncExternalStore(never, () => readChristmas(), () => false);
}
