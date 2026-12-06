"use client";

import type { Episode } from "@/db/schema";
import { cn } from "@/lib/utils/cn";
import { toggleFavorite } from "@/services/episodes/management";
import { toast } from "@/stores/toast-store";
import { EpisodeRating, useCommunityRating } from "@/components/library/EpisodeRating";

/**
 * Rate and favorite the show on the air, right on the Live screen (the lead,
 * 2026-12-04, from the call-in lines: listeners wanted to keep a show they
 * heard on the station without hunting for it in the Library). The same
 * stars and the same favorite as the Library's panel: the listener's own row,
 * and the rating goes to the community average like any other.
 *
 * Nothing until the library has the row (a first visit before the seed
 * settles): a star with nowhere to be kept would be a lie.
 */
export function LiveRate({ row, phone = false }: { row: Episode | null | undefined; phone?: boolean }) {
  if (!row || row.id == null) return null;
  return <LiveRateRow row={row} phone={phone} />;
}

function LiveRateRow({ row, phone }: { row: Episode; phone: boolean }) {
  const community = useCommunityRating(row);
  const fav = !!row.favoritedAt;
  return (
    <div
      data-testid="live-rate"
      role="group"
      aria-label="Rate or keep this show"
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", phone && "justify-center")}
    >
      <button
        type="button"
        data-testid="live-favorite"
        aria-pressed={fav}
        onClick={async () => {
          const now = await toggleFavorite(row.id!);
          toast.success(now ? "Kept in your favorites. Find it in the Library." : "Taken out of your favorites.");
        }}
        className={cn(
          "w98-font text-hd-body cursor-pointer min-h-touch md:min-h-0 px-3 md:py-1 w98-raised-dark bg-raised-surface flex items-center gap-2",
          fav ? "text-desert-amber" : "text-desktop-gray",
        )}
      >
        <span aria-hidden="true">{fav ? "♥" : "♡"}</span>
        {fav ? "In your favorites" : "Favorite"}
      </button>
      <EpisodeRating episode={row} communityRating={community} />
    </div>
  );
}
