import { PixelSprite } from "@/components/desktop/PixelSprite";
import { BADGE_CHIP, BADGE_PIXEL_FILL, BADGE_SPRITES } from "@/lib/support/badge-art";
import type { LiveMessage } from "@/services/live/client";

/**
 * A supporter's badge beside their name in the phone lines (supporters push
 * 2, 2026-12-06): Area 51 Callers and Mel's Hole supporters, set by Jackson
 * from sang3r's admin once a supporter tells him their chat name. The tier
 * only: never an amount, never a real name.
 *
 * Drawn as a filled chip with a pixel icon (Jackson, 2026-12-15: the
 * outlined word read as a text box): a hole for Mel's Hole, a saucer for
 * Area 51 (src/lib/support/badge-art.ts). The same chip in both looks; it
 * inherits the font, so Notepad keeps its type. It is an inline box, not
 * a flex one: the place's comma then cannot wrap away from the word onto a
 * line of its own. The icon is decoration: the
 * word and the title say what it is.
 */
export const BADGE_LABELS = { area51: "Area 51", "mels-hole": "Mel's Hole" } as const;
const BADGE_TITLES = { area51: "Area 51 Caller: supports the station", "mels-hole": "Mel's Hole: supports the station" } as const;

export function CallerBadge({ badge }: { badge: LiveMessage["badge"] }) {
  if (badge !== "area51" && badge !== "mels-hole") return null;
  const chip = BADGE_CHIP[badge];
  return (
    <span
      data-testid="caller-badge"
      data-badge={badge}
      title={BADGE_TITLES[badge]}
      className="inline align-baseline ml-1.5 px-1 py-px border text-hd-micro not-italic font-bold whitespace-nowrap rounded-[2px]"
      style={{ background: `var(${chip.fill})`, color: `var(${chip.text})`, borderColor: `var(${chip.edge})` }}
    >
      <PixelSprite sprite={BADGE_SPRITES[badge]} fill={BADGE_PIXEL_FILL} className="inline-block h-[0.9em] w-auto mr-1 align-[-0.05em]" data-testid="caller-badge-icon" />
      {BADGE_LABELS[badge]}
    </span>
  );
}
