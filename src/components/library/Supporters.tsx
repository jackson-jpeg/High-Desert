"use client";

import { Window } from "@/components/win98";
import { cn } from "@/lib/utils/cn";
import {
  PAYPAL_HANDLE,
  PAYPAL_URL,
  PERKS,
  SUPPORTERS,
  SUPPORTERS_PATH,
  TOP_TIER,
  VENMO_HANDLE,
  VENMO_URL,
  lines,
  tierThreshold,
  topHeld,
  type Supporter,
} from "@/lib/support/supporters";

const LINK =
  "inline-flex items-center min-h-touch md:min-h-0 text-hd-12 md:text-hd-10 text-signal-blue underline underline-offset-2";

const OPEN_LINE = "The Area 51 line is open. Be the first caller.";

/**
 * The Supporters tab (2026-12-05, Jackson's approval of 2026-11-30): the
 * station's call board. One line per tier, highest first, each with its lamp
 * and the callers on it; the Area 51 line's lamp blinks, slowly, while nobody
 * holds it. Names only, never amounts: a board of callers, not a price list.
 */
export function Supporters({ supporters = SUPPORTERS }: { supporters?: readonly Supporter[] }) {
  return (
    <Window title="Supporters" variant="dark" headingLevel={2}>
      <div className="p-3 flex flex-col gap-3" data-testid="supporters">
        <p className="text-hd-12 md:text-hd-10 text-desktop-gray">
          High Desert runs no outside ads. These are the callers who keep it on the air.
        </p>
        <ol className="hd-callboard" data-testid="supporter-lines" aria-label="The supporter lines">
          {lines(supporters).map(({ tier, supporters: people }) => {
            const open = people.length === 0;
            const top = tier.id === TOP_TIER.id;
            const perk = PERKS[tier.id];
            return (
              <li key={tier.id} className="hd-callboard-line w98-inset-dark" data-tier={tier.id} data-open={open || undefined}>
                <span
                  className={cn("hd-callboard-lamp", !open && "hd-callboard-lamp-lit", open && top && "hd-callboard-lamp-open")}
                  aria-hidden="true"
                  data-testid="tier-lamp"
                />
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h3 className="text-hd-12 md:text-hd-10 text-desktop-gray font-bold uppercase tracking-wide">{tier.name}</h3>
                    <span className="text-hd-12 md:text-hd-10 text-bevel-dark" data-testid="tier-threshold">
                      {tierThreshold(tier)}
                    </span>
                  </div>
                  {open ? (
                    <p
                      className={cn("text-hd-12 md:text-hd-10", top ? "text-desert-amber" : "text-bevel-dark/85")}
                      data-testid={top ? "area51-open" : undefined}
                    >
                      {top ? OPEN_LINE : "Line open."}
                    </p>
                  ) : (
                    <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label={tier.name}>
                      {people.map((s, i) => (
                        <li key={`${s.name}-${i}`} className="text-hd-14 md:text-hd-12 text-desktop-gray">
                          {s.name}
                        </li>
                      ))}
                    </ul>
                  )}
                  {perk && (
                    <p className="text-hd-12 md:text-hd-10 text-bevel-dark" data-testid="tier-perk">
                      {perk}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {/* Venmo first (most supporters so far), PayPal for everyone outside the US. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1" data-testid="donate-links">
          <a href={VENMO_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
            Chip in on Venmo: @{VENMO_HANDLE}
          </a>
          <a href={PAYPAL_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
            PayPal: paypal.me/{PAYPAL_HANDLE}
          </a>
        </div>
        <p className="text-hd-12 md:text-hd-10 text-bevel-dark/85" data-testid="supporter-tier-line">
          Your line counts every gift together. Names go on the board as a first name and an initial.
        </p>
      </div>
    </Window>
  );
}

/**
 * The desktop side card beside the other tabs: the open Area 51 line while it
 * is open, the highest line anyone holds, and the way to the whole board.
 */
export function SupportersCard({
  supporters = SUPPORTERS,
  onSeeAll,
}: {
  supporters?: readonly Supporter[];
  onSeeAll?: () => void;
}) {
  const top = topHeld(supporters);
  return (
    <Window title="Supporters" variant="dark" headingLevel={2}>
      <div className="p-3 flex flex-col gap-2" data-testid="supporters-card">
        {top?.tier.id !== TOP_TIER.id && (
          <p className="flex items-center gap-2 text-hd-12 md:text-hd-10 text-desert-amber" data-testid="area51-open">
            <span className="hd-callboard-lamp hd-callboard-lamp-open" aria-hidden="true" />
            The Area 51 line is open.
          </p>
        )}
        {top && (
          <div className="flex flex-col gap-1" data-tier={top.tier.id}>
            <h3 className="text-hd-12 md:text-hd-10 text-bevel-dark uppercase tracking-wide">{top.tier.name}</h3>
            <p className="text-hd-12 md:text-hd-10 text-desktop-gray">{top.supporters.map((s) => s.name).join(", ")}</p>
          </div>
        )}
        <a
          href={SUPPORTERS_PATH}
          className={LINK}
          data-testid="supporters-see-all"
          onClick={(e) => {
            if (!onSeeAll) return;
            e.preventDefault();
            onSeeAll();
          }}
        >
          See all supporters
        </a>
      </div>
    </Window>
  );
}
