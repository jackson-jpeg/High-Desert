"use client";

import { Window, Button } from "@/components/win98";
import { openSync } from "@/components/desktop/SyncDialog";

/**
 * Stats > You: the way to the sync dialog, beside the numbers it keeps
 * (2026-12-07, the lead for Jackson: "Sync is too hidden").
 */
export const SYNC_CARD_TEXT =
  "Your favorites, ratings and place in each show live in this browser. Keep them the same on your phone and your computer, free, with no account.";

export function SyncCard() {
  return (
    <Window title="Your Devices" variant="dark" headingLevel={2}>
      <div className="p-3 flex flex-wrap items-center gap-3" data-testid="stats-sync">
        <p className="text-hd-body text-desktop-gray flex-1 min-w-[200px]">{SYNC_CARD_TEXT}</p>
        <Button onClick={openSync} data-testid="stats-sync-open">
          Sync with Another Device
        </Button>
      </div>
    </Window>
  );
}
