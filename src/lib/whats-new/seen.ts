"use client";

import { useSyncExternalStore } from "react";
import { safeGetItem, safeSetItem } from "@/lib/utils/safe-storage";
import { LOG_LATEST } from "./entries";

/**
 * The quiet dot on the Station Log's menu links: shown while the log has an
 * entry newer than the last one this browser opened. Kept in localStorage,
 * gone once /whats-new is opened, never a popup.
 */
export const SEEN_KEY = "hd-whats-new-seen";
const EVENT = "hd-whats-new-seen";

/** Whether a log whose newest day is `latest` has news for a browser that last saw `seen`. */
export function hasNews(seen: string | null, latest: string = LOG_LATEST): boolean {
  return seen === null || seen < latest;
}

export function markLogSeen(latest: string = LOG_LATEST): void {
  if (safeGetItem("local", SEEN_KEY) === latest) return;
  safeSetItem("local", SEEN_KEY, latest);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === SEEN_KEY) onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** True while the dot should show. False on the server and through hydration. */
export function useLogNews(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => hasNews(safeGetItem("local", SEEN_KEY)),
    () => false,
  );
}
