"use client";

import { useEffect, useState } from "react";
import { db } from "@/db";
import { useHdEvent } from "@/lib/events";

/**
 * Is the library really empty? (2026-12-21: a first visit read "No episodes
 * in the library yet" while the seed was still landing.)
 *
 * Only once the seed has settled (this page load's layout said so, before or
 * after this screen mounted) AND the table itself counts zero. A live query
 * can answer [] for a tick after the seed's write; the count is read fresh,
 * so that tick is a loading state, never the empty one.
 */
let settledThisLoad = false;

/** Called by the layout when seed and reconcile are done, before it emits. */
export function markSeedSettled(): void {
  settledThisLoad = true;
}

/** For tests: forget this page load's settle. */
export function resetSeedSettledForTests(): void {
  settledThisLoad = false;
}

export function useConfirmedEmpty(rows: number | undefined): boolean {
  const [settled, setSettled] = useState(settledThisLoad);
  // The table's own count, read once the seed has settled and the list is empty.
  const [tableEmpty, setTableEmpty] = useState(false);
  useHdEvent("seed-settled", () => setSettled(true));
  const asking = settled && rows === 0;

  useEffect(() => {
    if (!asking) return;
    let live = true;
    db.episodes
      .count()
      .then((n) => {
        if (live) setTableEmpty(n === 0);
      })
      .catch(() => {
        // A read that fails is not proof of an empty library.
        if (live) setTableEmpty(false);
      });
    return () => {
      live = false;
    };
  }, [asking]);

  return asking && tableEmpty;
}
