"use client";

import { useState, useCallback, useEffect } from "react";
import { getPreference, setPreference } from "@/db";
import type { Episode } from "@/db/schema";
import { markSwipeTipSeen, shouldShowSwipeTip, swipeTipSeen } from "@/lib/library/swipe-tip";

/**
 * The library's remembered panel state: the browse (facet) sidebar, the
 * Explore band, and the one-time mobile swipe tip. All persisted as prefs.
 */
export function useLibraryPanels({
  isMobile,
  allEpisodes,
}: {
  isMobile: boolean;
  allEpisodes: Episode[] | undefined;
}) {
  const [showFacets, setShowFacets] = useState(false);
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [swipeTip, setSwipeTip] = useState(false);

  // Restore the browse panel's last state.
  useEffect(() => {
    let cancelled = false;
    getPreference("facets-open").then((val) => {
      if (!cancelled && val === "true") setShowFacets(true);
    });
    return () => { cancelled = true; };
  }, []);

  // Sync discovery state from IndexedDB after hydration. Closed until the
  // listener opens it, at every width: Explore sits under the list now, and
  // open by default it took the list's room (views plan batch 1, 2026-12-17).
  useEffect(() => {
    let cancelled = false;
    getPreference("explore-collapsed").then((val) => {
      if (cancelled) return;
      if (val === null || val === undefined) {
        setDiscoveryOpen(false);
      } else {
        setDiscoveryOpen(val !== "true");
      }
    });
    return () => { cancelled = true; };
  }, []);

  // The swipe tip: once, ever, on a phone with shows in the list
  // (src/lib/library/swipe-tip.ts). Marked seen the moment it shows.
  useEffect(() => {
    if (!isMobile || !allEpisodes || allEpisodes.length === 0 || swipeTipSeen()) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    getPreference("swipe-hint-dismissed").then((val) => {
      if (cancelled) return;
      if (!shouldShowSwipeTip({ isMobile, rows: allEpisodes.length, seen: swipeTipSeen(), legacyDismissed: !!val })) {
        if (val) markSwipeTipSeen();
        return;
      }
      timer = setTimeout(() => {
        if (cancelled) return;
        markSwipeTipSeen();
        setSwipeTip(true);
      }, 1500);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isMobile, allEpisodes]);

  const toggleDiscovery = useCallback(() => {
    setDiscoveryOpen((prev) => {
      const next = !prev;
      setPreference("explore-collapsed", String(!next));
      return next;
    });
  }, []);

  const toggleFacets = useCallback(() => {
    setShowFacets((prev) => {
      const next = !prev;
      setPreference("facets-open", String(next));
      return next;
    });
  }, []);

  const dismissSwipeTip = useCallback(() => {
    setSwipeTip(false);
    markSwipeTipSeen();
    setPreference("swipe-hint-dismissed", "1");
  }, []);

  return { showFacets, toggleFacets, discoveryOpen, toggleDiscovery, swipeTip, dismissSwipeTip };
}
