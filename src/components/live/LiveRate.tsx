"use client";

import type { Episode } from "@/db/schema";
import { cn } from "@/lib/utils/cn";
import { toggleFavorite } from "@/services/episodes/management";
import { toast } from "@/stores/toast-store";
import { EpisodeRating, useCommunityRating } from "@/components/library/EpisodeRating";
import { useState } from "react";
import { guestNames, guestsOf } from "@/lib/live/schedule";
import { shownGuest } from "@/lib/library/guest";
import { downedHere, setGuestDown } from "@/services/live/guest-down-client";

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
      {guestNames(shownGuest(row))
        .slice(0, 2)
        .map((g) => (
          <LessOf key={g} guest={g} />
        ))}
    </div>
  );
}

/**
 * "Less of this guest" (the call-in lines, 2026-12-04: listeners asked for
 * less Linda Moulton Howe and Sean David Morton). Enough listeners and the
 * station's fan favorites put that guest at the back of the line; their own
 * dates still air.
 */
function LessOf({ guest }: { guest: string }) {
  const [down, setDown] = useState(() => downedHere().has(guestsOf(guest)[0] ?? ""));
  return (
    <button
      type="button"
      data-testid="live-less-of"
      aria-pressed={down}
      onClick={() => {
        const now = setGuestDown(guest, !down);
        setDown(now);
        toast.info(now ? `Noted. The station will lean away from ${guest}.` : `Taken back. ${guest} is in the running as before.`);
      }}
      className={cn(
        "w98-font text-hd-caption cursor-pointer min-h-touch md:min-h-0 px-2 md:py-0.5 underline underline-offset-2",
        down ? "text-desert-amber" : "text-bevel-dark",
      )}
    >
      {down ? `Asked for less of ${guest} (undo)` : `Less of ${guest}`}
    </button>
  );
}
