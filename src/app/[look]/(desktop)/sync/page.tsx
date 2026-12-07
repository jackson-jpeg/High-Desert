"use client";

import Link from "next/link";
import { Window, Button } from "@/components/win98";
import { SYNC_INTRO, openSync } from "@/components/desktop/SyncDialog";

/**
 * Where a sync link lands. The shell's SyncHost reads the code from the
 * fragment, clears it and connects (src/components/desktop/SyncDialog.tsx);
 * this page is what stays behind it, and what a plain visit to /sync gets.
 */
export default function SyncPage() {
  return (
    <div className="p-4 flex justify-center">
      <Window title="Sync with Another Device" variant="dark" headingLevel={1} className="w-full max-w-[520px]">
        <div className="p-4 flex flex-col gap-3" data-testid="sync-page">
          <p className="text-hd-body text-desktop-gray">{SYNC_INTRO}</p>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={openSync} data-testid="sync-page-open">
              Open Sync
            </Button>
            <Link href="/library" className="text-hd-body text-signal-blue underline self-center px-2 min-h-touch md:min-h-0 inline-flex items-center">
              Go to the Library
            </Link>
          </div>
        </div>
      </Window>
    </div>
  );
}
