import { cn } from "@/lib/utils/cn";
import type { LiveMessage } from "@/services/live/client";

/**
 * A supporter's badge beside their name in the phone lines (supporters push
 * 2, 2026-12-06): Area 51 Callers and Mel's Hole supporters, set by Jackson
 * from sang3r's admin once a supporter tells him their chat name. The tier
 * only: never an amount, never a real name.
 */
export const BADGE_LABELS = { area51: "Area 51", "mels-hole": "Mel's Hole" } as const;
const BADGE_TITLES = { area51: "Area 51 Caller: supports the station", "mels-hole": "Mel's Hole: supports the station" } as const;

export function CallerBadge({ badge, plain = false }: { badge: LiveMessage["badge"]; plain?: boolean }) {
  if (badge !== "area51" && badge !== "mels-hole") return null;
  return (
    <span
      data-testid="caller-badge"
      data-badge={badge}
      title={BADGE_TITLES[badge]}
      className={cn(
        "inline-block align-baseline ml-1.5 px-1 border text-hd-micro not-italic font-normal whitespace-nowrap",
        plain ? "border-current" : badge === "area51" ? "border-desert-amber/60 text-desert-amber" : "border-bevel-dark/60 text-bevel-dark",
      )}
    >
      {BADGE_LABELS[badge]}
    </span>
  );
}
