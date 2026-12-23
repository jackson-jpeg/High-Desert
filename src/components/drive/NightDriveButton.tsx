"use client";

import Link from "next/link";
import { NIGHT_DRIVE_ON } from "@/lib/drive/flag";
import { cn } from "@/lib/utils/cn";

/**
 * The way in from the player (docs/night-drive.md): a moon beside the sleep
 * timer. A link, so the show keeps playing on the way to /drive.
 */
export function NightDriveButton({ className }: { className?: string }) {
  if (!NIGHT_DRIVE_ON) return null;
  return (
    <Link
      href="/drive"
      className={cn("inline-flex min-w-touch min-h-touch md:min-w-0 md:min-h-0 items-center justify-center", className)}
      aria-label="Night Drive"
      title="Night Drive"
      data-testid="night-drive-open"
    >
      <span aria-hidden="true">☾</span>
    </Link>
  );
}
