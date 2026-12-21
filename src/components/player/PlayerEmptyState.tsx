"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppPathname } from "@/hooks/useAppPathname";
import { cn } from "@/lib/utils/cn";
import { useLook } from "@/hooks/useLook";
import { useOnAirSlot } from "@/hooks/useLiveStation";
import { useLiveStore } from "@/stores/live-store";
import { tuneIn } from "@/audio/live-controller";
import { episodeTitle } from "@/lib/library/display-title";
import type { ProgramSlot } from "@/lib/live/schedule";
import { emit } from "@/lib/events";
import { pickRandomShow } from "@/lib/library/random-show";
import { countUi } from "@/services/stats/ui-client";
import type { Episode } from "@/db";

/**
 * The player with nothing loaded (it used to draw nothing at all): what is on
 * the station now, and one tap to tune in. `tuneIn()` runs inside the tap, so
 * the browser lets audio start. The program comes from the shared live store
 * through `useOnAirSlot` (the same reader as the dial's ON AIR lamp), never a
 * poller of its own.
 *
 * Not on the Live screen: that screen is the station, and on a phone its
 * Listen live card is the one tune-in control (docs/funnel.md).
 *
 * It is the station's front door on every other screen, so it is drawn as a
 * lit tuning display (docs/UI-PLAN.md, push 1): an ON AIR lamp that breathes,
 * phosphor text behind scanlines on curved glass, the show's year, and a
 * marquee that carries the whole line when it does not fit (still with
 * reduced motion, paused on hover and focus: src/styles/ticker.css). Win98
 * keeps Winamp's green LCD; Night glows in its amber.
 *
 * Two buttons (2026-11-30, Jackson): Play Live (the station, `tuneIn()`
 * inside the tap) and Random Show (one show from the library, picked before
 * the tap so it starts inside it: src/lib/library/random-show.ts). They
 * replaced "Pick a show from the Library", which asked the listener to go and
 * do the work.
 */
export function PlayerEmptyState() {
  const pathname = useAppPathname();
  const look = useLook();
  const slot = useOnAirSlot();
  const haveProgram = useLiveStore((s) => s.schedule !== null);
  if (pathname === "/live") return null;
  return <OnAirStrip look={look} slot={slot} canTune={haveProgram} />;
}

/** What the strip says: the show on the air, its guest, or the gap between shows. */
export function onAirLine(slot: ProgramSlot | null, haveProgram: boolean): { title: string; guest: string | null } {
  if (slot) return { title: episodeTitle({ title: slot.title, fileName: "" }), guest: slot.guestName };
  if (haveProgram) return { title: "Between shows. The next one starts in a moment.", guest: null };
  return { title: "Nothing playing yet.", guest: null };
}

/**
 * A random show held ready for the tap: picked on mount and again after each
 * start. `play()` returns false while nothing is ready (an empty library).
 */
export function useRandomShow(): { ready: boolean; play: () => boolean } {
  const [next, setNext] = useState<Episode | null>(null);
  const refill = useCallback(() => {
    void pickRandomShow().then(setNext, () => setNext(null));
  }, []);
  useEffect(refill, [refill]);
  const play = useCallback(() => {
    if (!next) return false;
    emit("play-episode", next);
    setNext(null);
    refill();
    return true;
  }, [next, refill]);
  return { ready: next !== null, play };
}

/** The year the show on the air first aired ("1996"), or null. */
export function airYear(slot: ProgramSlot | null): string | null {
  return (slot?.airDate && /^(\d{4})-/.exec(slot.airDate)?.[1]) || null;
}

/**
 * True while the line is wider than its window: only then does the marquee
 * run, so a short line on a wide desktop strip stays put.
 */
function useOverflows(text: string) {
  const windowRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const win = windowRef.current;
    const line = lineRef.current;
    if (!win || !line) return;
    const measure = () => setOverflows(line.scrollWidth > win.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The line too, not only its window: the web font landing after the
    // first measure widens the line without resizing the window, and the
    // marquee never started (2026-12-21, the title cut at the right edge).
    const ro = new ResizeObserver(measure);
    ro.observe(win);
    ro.observe(line);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [text]);
  return { windowRef, lineRef, overflows };
}

function Line({ title, guest, year }: { title: string; guest: string | null; year: string | null }) {
  return (
    <>
      {title}
      {guest && <span className="hd-ticker-guest"> with {guest}</span>}
      {year && <span className="hd-ticker-year"> · {year}</span>}
    </>
  );
}

function OnAirStrip({ look, slot, canTune }: { look: "win98" | "night"; slot: ProgramSlot | null; canTune: boolean }) {
  const line = onAirLine(slot, canTune);
  const year = airYear(slot);
  const { windowRef, lineRef, overflows } = useOverflows(`${line.title}|${line.guest}|${year}`);
  const win98 = look === "win98";
  const random = useRandomShow();
  // Big phosphor type on a phone, where most plays start (push 1b, Jackson's
  // review at 390); the desktop strip keeps its caption size.
  // One line of body type on a phone (2026-12-21): the strip is one row,
  // never three lines of label over a cut title.
  const size = "hd-ticker-big text-hd-body md:text-hd-caption";

  return (
    <div
      data-testid="player-empty"
      data-look-variant={look}
      className={cn(
        "hd-ticker flex items-center",
        win98
          ? "hd-w98-idle gap-1.5 md:gap-2 px-1.5 md:px-2 py-1 w98-font"
          : "hd-night-ticker gap-2 md:gap-3 px-2 md:px-3 py-1.5 glass-light glass-promote md:bg-midnight/80 md:border-t md:border-bevel-dark/15",
      )}
    >
      <div className={cn("hd-ticker-glass flex-1 min-w-0 flex items-center gap-2", win98 ? "hd-w98-idle-lcd px-2 py-[3px]" : "px-2 md:px-3 py-1 md:py-1.5")}>
        <span className="hd-ticker-lamp flex-shrink-0" data-on-air={slot ? "" : undefined} aria-hidden="true" />
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <span className="hd-ticker-label text-hd-micro uppercase tracking-wider whitespace-nowrap">{slot ? "On the air now" : "High Desert Live"}</span>
          <span
            ref={windowRef}
            className="hd-ticker-window block overflow-hidden whitespace-nowrap"
            data-overflows={overflows ? "" : undefined}
          >
            <span ref={lineRef} className="hd-ticker-track inline-block">
              <span className={cn("hd-ticker-half", size)}>
                <span className="hd-ticker-text" data-testid="player-empty-title">
                  <Line title={line.title} guest={line.guest} year={null} />
                </span>
                {year && <span className="hd-ticker-year"> · {year}</span>}
              </span>
              {overflows && (
                <span className={cn("hd-ticker-half hd-ticker-copy", size)} aria-hidden="true">
                  <Line title={line.title} guest={line.guest} year={year} />
                </span>
              )}
            </span>
          </span>
        </div>
      </div>
      <div className="flex-shrink-0 flex items-center gap-1.5 md:gap-2" data-testid="player-empty-actions">
        <button
          type="button"
          onClick={() => {
            countUi("play-live");
            tuneIn();
          }}
          disabled={!canTune}
          data-testid="player-empty-tune"
          className={cn(
            "cursor-pointer font-bold disabled:cursor-default",
            win98
              ? "hd-w98-idle-tune w98-raised-dark bg-raised-surface text-hd-caption md:text-hd-12 px-2.5 md:px-3 min-h-touch md:min-h-[26px] whitespace-nowrap"
              : "hd-night-ticker-tune min-h-touch md:min-h-[30px] px-3 md:px-4 rounded-full bg-desert-amber text-midnight text-hd-caption whitespace-nowrap",
          )}
        >
          Play Live
        </button>
        <button
          type="button"
          onClick={() => {
            if (random.play()) countUi("random-show");
          }}
          disabled={!random.ready}
          data-testid="player-empty-random"
          // On a phone the word gives way to the shuffle sign (one row,
          // 2026-12-21); its name stays "Random Show".
          aria-label="Random Show"
          title="Random Show"
          className={cn(
            "cursor-pointer font-bold disabled:cursor-default whitespace-nowrap",
            win98
              ? "hd-w98-idle-tune w98-raised-dark bg-raised-surface text-hd-12 min-w-touch md:min-w-0 px-0 md:px-3 min-h-touch md:min-h-[26px]"
              : "min-h-touch min-w-touch md:min-w-0 md:min-h-[30px] px-0 md:px-4 rounded-full border border-desert-amber text-desert-amber text-hd-body md:text-hd-caption",
          )}
        >
          <span aria-hidden="true" className="md:hidden text-hd-title">{"\u21C4"}</span>
          <span aria-hidden="true" className="hidden md:inline">Random Show</span>
        </button>
      </div>
    </div>
  );
}
