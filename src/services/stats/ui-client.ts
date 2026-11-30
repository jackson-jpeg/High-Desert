/**
 * The browser's side of the interface counters (src/lib/usage/ui-events.ts).
 * Each event is sent at most once per page load, kept out like every other
 * counter (`hd-not-counted`), and never breaks anything: a failed send is
 * dropped.
 */
import { notCounted } from "./not-counted";
import { currentDevice } from "./funnel-client";
import { pageLook } from "@/lib/look/choice";
import type { UiEvent } from "@/lib/usage/ui-events";

const sent = new Set<UiEvent>();

export function countUi(event: UiEvent): void {
  if (typeof window === "undefined" || sent.has(event)) return;
  sent.add(event);
  if (notCounted()) return;
  const look = pageLook();
  try {
    void fetch("/api/stats/ui", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, device: currentDevice(), ...(look ? { look } : {}) }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Counting never breaks the page.
  }
}

/** Tests only: forget what this page load sent. */
export function resetUiCountsForTest(): void {
  sent.clear();
}
