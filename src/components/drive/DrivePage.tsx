"use client";

import { NightDrive } from "./NightDrive";
import { nightDare, nightHeadline, type SharedNight } from "@/lib/drive/share";

/**
 * /drive and a shared night's /drive/<code> (docs/night-drive.md): the drive
 * fills the page between the app's own bars, so the player stays where it is.
 * A shared night puts the friend on the sharer's road with the dare over the key.
 */
export function DrivePage({ shared }: { shared?: SharedNight | null }) {
  const dare = shared ? { headline: nightHeadline(shared), sub: nightDare(shared) } : null;
  return (
    <div className="hd-drive-page" data-testid="drive-page">
      <NightDrive mode="page" road={shared?.road} dare={dare} className="h-full w-full" />
    </div>
  );
}
