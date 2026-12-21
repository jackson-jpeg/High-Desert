"use client";

import { useEffect, useId, useState } from "react";
import { useAppPathname } from "@/hooks/useAppPathname";
import { cn } from "@/lib/utils/cn";
import { useLook } from "@/hooks/useLook";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { chooseLook, dismissNightOffer, markNightOffered, shouldOfferNight } from "@/lib/look/choice";
import { Win98Icon } from "./Win98Icon";

/** How often the offer looks for the boot screen to have gone. */
export const BOOT_POLL_MS = 250;

/** The boot screen (#app-loading, src/app/boot-script.ts) is gone or fading. */
export function bootScreenGone(doc: Document = document): boolean {
  const el = doc.getElementById("app-loading");
  return !el || el.style.display === "none" || el.style.opacity === "0";
}

/**
 * Whether the offer waits: always on a phone (the lead for Jackson,
 * 2026-12-21: the balloon sat over the open Start menu and over content, and
 * before that over a phone's Live screen until it tuned in). Night is one tap
 * away in More > Display, which names the look on screen; the offer waits for
 * a desktop visit, and a phone's visit does not use it up.
 */
export function offerWaits(isMobile: boolean): boolean {
  return isMobile;
}

/**
 * Which side of a desktop the balloon sits on. On the Live screen the phone
 * lines' call box is the bottom right of the window, exactly where the
 * balloon goes everywhere else, so there it moves to the left, over the
 * Studio (views plan, item 7: never over the call-in box).
 */
export function offerSide(pathname: string | null): "left" | "right" {
  return pathname === "/live" ? "left" : "right";
}

/**
 * The one-time "Prefer dark? Switch to Night" offer (docs/looks.md). Win98 is
 * the default; a browser that has never chosen a look and never been offered
 * sees this once: a small balloon above the bottom bar, after the boot screen,
 * on a desktop only. Accepting switches to
 * Night (cookie, reload); dismissing, or simply seeing it, means it never
 * shows again (`hd-look-offer`, written before it shows).
 *
 * Client only, after hydration, and only inside the app shell: show and guest
 * pages, and every crawler's first paint, never have it.
 */
export function NightOffer({ bottomPx }: { bottomPx: number }) {
  const look = useLook();
  const pathname = useAppPathname();
  const isMobile = useIsMobile();
  const [eligible, setEligible] = useState(false);
  const [bootGone, setBootGone] = useState(false);
  const [phase, setPhase] = useState<"waiting" | "shown" | "gone">("waiting");
  const textId = useId();

  useEffect(() => {
    setEligible(shouldOfferNight(look, document.cookie));
  }, [look]);

  useEffect(() => {
    if (!eligible || bootGone) return;
    if (bootScreenGone()) {
      setBootGone(true);
      return;
    }
    const id = setInterval(() => {
      if (bootScreenGone()) setBootGone(true);
    }, BOOT_POLL_MS);
    return () => clearInterval(id);
  }, [eligible, bootGone]);

  const held = offerWaits(isMobile);
  useEffect(() => {
    if (phase !== "waiting" || !eligible || !bootGone || held) return;
    // Written before it shows: a browser that cannot remember would see it on every load.
    setPhase(markNightOffered() ? "shown" : "gone");
  }, [phase, eligible, bootGone, held]);

  // Shown on a desktop; a window narrowed to a phone's width hides it.
  if (phase !== "shown" || isMobile) return null;

  const side = offerSide(pathname);
  const dismiss = () => {
    dismissNightOffer();
    setPhase("gone");
  };

  return (
    <div
      role="region"
      aria-labelledby={textId}
      data-testid="night-offer"
      data-side={side}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          dismiss();
        }
      }}
      className={cn(
        "hd-w98-offer fixed z-[45] flex items-center gap-2 w98-font",
        side === "left" ? "left-3" : "right-3",
        "max-w-[340px] px-2 py-[3px]",
      )}
      style={{ bottom: `calc(${bottomPx + 34}px + var(--safe-bottom, 0px))` }}
    >
      <Win98Icon name="display" size={16} className="flex-shrink-0" />
      <p id={textId} className="text-hd-12 flex-1 min-w-0">
        Prefer dark?
      </p>
      <button
        type="button"
        onClick={() => chooseLook("night")}
        data-testid="night-offer-accept"
        className="hd-w98-offer-button text-hd-12 px-2 min-h-[24px] cursor-pointer flex-shrink-0"
      >
        Switch to Night
      </button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="No thanks"
        title="No thanks"
        data-testid="night-offer-dismiss"
        className="hd-w98-offer-close text-hd-12 min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer flex-shrink-0"
      >
        <span aria-hidden="true">{"✕"}</span>
      </button>
    </div>
  );
}
