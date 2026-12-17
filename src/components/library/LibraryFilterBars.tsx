"use client";

import type { Episode } from "@/db/schema";
import type { LibraryFilters } from "@/hooks/library/useLibraryFilters";
import { usePlayerStore } from "@/stores/player-store";
import { toast } from "@/stores/toast-store";
import { cn } from "@/lib/utils/cn";

/** Active filter chips and the multi-select bar — only rendered when needed. */
export function ActiveFilterBar({
  filters,
  allEpisodes,
  selectedIds,
  setSelectedIds,
  isAdmin,
  onRequestBulkDelete,
}: {
  filters: LibraryFilters;
  allEpisodes: Episode[] | undefined;
  selectedIds: Set<number>;
  setSelectedIds: (ids: Set<number>) => void;
  isAdmin: boolean;
  onRequestBulkDelete: () => void;
}) {
  const { hasActiveFilters, guestFilter, setGuestFilter, categoryFilter, setCategoryFilter, seriesFilter, setSeriesFilter, clearAllFilters } = filters;
  if (!(hasActiveFilters || selectedIds.size > 0)) return null;
  return (
    <div className="px-3 pb-1 flex-shrink-0 flex flex-col gap-1">
      {hasActiveFilters && (
        <div className="flex items-center gap-2 text-hd-13 md:text-hd-10">
          {guestFilter && (
            <span className="bg-static-green/15 text-static-green px-2 py-1 md:px-1.5 md:py-0.5 flex items-center gap-1">
              Guest: {guestFilter}
              <button onClick={() => setGuestFilter(null)} className="text-static-green/85 hover:text-static-green active:text-static-green cursor-pointer min-w-[28px] min-h-[28px] md:min-w-0 md:min-h-0 flex items-center justify-center">x</button>
            </span>
          )}
          {categoryFilter && (
            <span className="bg-desert-amber/15 text-desert-amber px-2 py-1 md:px-1.5 md:py-0.5 flex items-center gap-1">
              {categoryFilter}
              <button onClick={() => setCategoryFilter(null)} className="text-desert-amber/85 hover:text-desert-amber active:text-desert-amber cursor-pointer min-w-[28px] min-h-[28px] md:min-w-0 md:min-h-0 flex items-center justify-center">x</button>
            </span>
          )}
          {seriesFilter && (
            <span className="bg-title-bar-blue/15 text-signal-blue px-2 py-1 md:px-1.5 md:py-0.5 flex items-center gap-1">
              {seriesFilter}
              <button onClick={() => setSeriesFilter(null)} className="text-signal-blue hover:text-signal-blue active:text-signal-blue cursor-pointer min-w-[28px] min-h-[28px] md:min-w-0 md:min-h-0 flex items-center justify-center">x</button>
            </span>
          )}
          <button
            onClick={clearAllFilters}
            className="text-bevel-dark hover:text-desktop-gray active:text-desktop-gray cursor-pointer ml-auto min-h-touch md:min-h-0 flex items-center"
          >
            Clear filters
          </button>
        </div>
      )}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-2 text-hd-13 md:text-hd-10 bg-title-bar-blue/10 px-2 py-2 md:py-1 w98-inset-dark">
          <span className="text-desktop-gray font-bold">{selectedIds.size} selected</span>
          <button
            onClick={() => {
              const store = usePlayerStore.getState();
              const episodes = allEpisodes?.filter((ep) => selectedIds.has(ep.id!)) ?? [];
              store.enqueueMany(episodes);
              toast.info(`Added ${episodes.length} episodes to queue`);
            }}
            className="text-signal-blue hover:text-signal-blue cursor-pointer transition-colors-fast"
          >
            Add to Queue
          </button>
          {isAdmin && (
            <button onClick={onRequestBulkDelete} className="text-red-400/85 hover:text-red-400 cursor-pointer transition-colors-fast">Delete</button>
          )}
          <button onClick={() => setSelectedIds(new Set())} className="text-bevel-dark hover:text-desktop-gray cursor-pointer transition-colors-fast ml-auto">Deselect</button>
        </div>
      )}
    </div>
  );
}

/**
 * "Playable now" — only while archive.org is down and the mirror's manifest is
 * known. On by default for the outage (useLibraryFilters); a toggle, so the
 * listener can still browse everything, dimmed.
 */
export function PlayableNowBar({ filters }: { filters: LibraryFilters }) {
  const { outage, playableOnly, setPlayableOnly, playableCount } = filters;
  if (!outage || playableCount === 0) return null;
  return (
    <div className="flex items-center gap-2 px-3 pb-1 flex-shrink-0 text-hd-12 md:text-hd-10">
      <button
        type="button"
        aria-pressed={playableOnly}
        data-testid="playable-now"
        onClick={() => setPlayableOnly(!playableOnly)}
        className={cn(
          "px-3 py-1.5 md:px-2 md:py-0.5 min-h-touch md:min-h-0 cursor-pointer transition-colors-fast",
          playableOnly
            ? "bg-title-bar-blue/15 text-signal-blue w98-inset-dark"
            : "text-bevel-dark/85 hover:text-desktop-gray",
        )}
      >
        Playable now ({playableCount})
      </button>
      <span className="text-bevel-dark/85">
        {playableOnly ? "Shows the mirror holds" : "Showing everything; dimmed shows wait for archive.org"}
      </span>
    </div>
  );
}
