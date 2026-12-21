"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils/cn";
import { formatAirDate } from "@/lib/utils/format";
import { formatLength, formatStationTime } from "@/lib/live/format";
import type { ProgramSlot } from "@/lib/live/schedule";
import { OnAirLamp } from "./OnAirLamp";
import { shownGuest } from "@/lib/library/guest";
import { ShowTitle } from "@/components/library/ShowTitle";

export type GuideState = "past" | "now" | "future";

/** Where a slot stands at `t`: aired, on the air, or still to come. */
export function guideState(slot: Pick<ProgramSlot, "start" | "end">, t: number): GuideState {
  if (t >= slot.end) return "past";
  if (t >= slot.start) return "now";
  return "future";
}

export const KIND_LABEL: Record<ProgramSlot["kind"], string> = {
  "on-this-date": "On this date",
  "fan-favorite": "Fan favorite",
  "outage-swap": "From the mirror",
  "verify-swap": "Fan favorite",
  "host-swap": "Fan favorite",
  "breaker-swap": "Fan favorite",
  request: "Listener request",
};

/** "Requested by Night Owl in Pahrump", for the 10 PM slot that carries one. */
export function requestedBy(slot: Pick<ProgramSlot, "request">): string | null {
  const r = slot.request;
  if (!r) return null;
  return r.place ? `Requested by ${r.by}, calling from ${r.place}` : `Requested by ${r.by}`;
}

/**
 * Bring the on-air row into view inside the log's own box, and nowhere else.
 * `scrollIntoView` scrolls every scrolling ancestor: on a phone the box grows
 * to fit its rows, so it scrolled the page instead, and the Studio opened with
 * the clock, the live count and Now playing above the top of the screen.
 * The box is the list's parent; the sticky heading before the list is allowed for.
 * A row out of view is brought in by its top, so its first line always shows.
 */
export function revealInGuideBox(list: HTMLElement, row: HTMLElement): void {
  const box = list.parentElement;
  if (!box || box.scrollHeight <= box.clientHeight) return;
  const heading = list.previousElementSibling instanceof HTMLElement ? list.previousElementSibling.offsetHeight : 0;
  const r = row.getBoundingClientRect();
  const c = box.getBoundingClientRect();
  // Out of view either way, the row is brought in by its top, just under the
  // heading: a row taller than the room under the heading (a show with its
  // Play from the start line is 83 px; the box can be 160) used to be aligned
  // by its bottom and lose its first line under the heading (views plan, 8).
  if (r.top < c.top + heading || r.bottom > c.bottom) box.scrollTop += r.top - c.top - heading;
}

/**
 * Today's program, as a station log: time (Pacific), show, guest, length.
 * What has aired is in the dim tier, what is on is lit, what is coming is
 * primary text. The row on the air is brought into view in the log's own box
 * when the guide mounts (`revealInGuideBox`), never by scrolling the page.
 *
 * `marker` (a phone, 2026-10-12): the row on the air is a slim "On the air
 * now" line with its time, no title and no ON AIR lamp. The hero at the top of
 * the phone's Live screen already names the show and carries the one lamp;
 * the log repeating both read as the same show announced twice.
 */
export function ProgramGuide({
  slots,
  now,
  marker = false,
  onReplay,
  label = "Today's program",
  testId = "live-guide",
}: {
  slots: readonly ProgramSlot[];
  now: number;
  marker?: boolean;
  /**
   * "Missed it?" (2026-11-28): a show that has aired gets a small Play from the
   * start, which plays it from 0:00 off the station. A listener in the lines
   * on 2026-11-23 missed Harlot and went to YouTube for it. Shows on the air
   * or still to come get nothing: the station plays those, at the same second
   * for everyone. Absent: the log is read-only (the server's Tonight page).
   */
  onReplay?: (slot: ProgramSlot) => void;
  /** The list's accessible name, and its test id ("Last night" draws a second guide). */
  label?: string;
  testId?: string;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const onAirRef = useRef<HTMLLIElement>(null);
  const onAirKey = slots.find((s) => guideState(s, now) === "now")?.start;
  useEffect(() => {
    if (listRef.current && onAirRef.current) revealInGuideBox(listRef.current, onAirRef.current);
  }, [onAirKey]);

  return (
    <ol ref={listRef} data-testid={testId} className="hd-wrap-titles flex flex-col" aria-label={label}>
      {slots.map((slot) => {
        const state = guideState(slot, now);
        const slim = marker && state === "now";
        return (
          <li
            key={`${slot.start}:${slot.fileHash}`}
            ref={state === "now" ? onAirRef : undefined}
            data-state={state}
            aria-current={state === "now" ? "true" : undefined}
            className={cn(
              "grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-2 py-1.5",
              "border-b border-bevel-dark/15 last:border-b-0",
              state === "now" && "bg-inset-well",
            )}
          >
            <span
              className={cn(
                "text-hd-caption tabular-nums w98-font",
                state === "now" ? "text-phosphor-amber" : state === "past" ? "text-bevel-dark/85" : "text-bevel-dark",
              )}
            >
              {formatStationTime(slot.start)}
            </span>
            {slim ? (
              <span data-testid="live-guide-now" className="col-span-2 w98-font text-hd-caption uppercase tracking-[0.18em] text-desert-amber">
                On the air now
              </span>
            ) : (
              <>
                <span className="flex flex-col min-w-0">
                  <ShowTitle
                    title={slot.title}
                    className={cn(
                      "text-hd-body",
                      state === "past" ? "text-bevel-dark/85" : "text-desktop-gray",
                      state === "now" && "text-desert-amber",
                    )}
                  />
                  <span className={cn("text-hd-micro break-words md:truncate", state === "past" ? "text-bevel-dark/85" : "text-bevel-dark")}>
                    {[shownGuest(slot), slot.airDate ? formatAirDate(slot.airDate) : null, requestedBy(slot) ?? KIND_LABEL[slot.kind]]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {onReplay && state === "past" && (
                    <ReplayButton slot={slot} onReplay={onReplay} />
                  )}
                </span>
                <span className="flex items-center gap-2 text-hd-micro tabular-nums text-bevel-dark/85">
                  {state === "now" ? <OnAirLamp lit size="sm" /> : formatLength((slot.end - slot.start) / 1000)}
                </span>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Accessible name for a past show's replay: the action and the show. */
export function replayLabel(slot: Pick<ProgramSlot, "title">): string {
  return `Play ${slot.title} from the start`;
}

/**
 * A past show's one action, small and under its line so the log still reads
 * as a log. A 44 px tap target on a phone through `::after`, as the lines'
 * Change name is.
 */
function ReplayButton({ slot, onReplay }: { slot: ProgramSlot; onReplay: (slot: ProgramSlot) => void }) {
  return (
    <button
      type="button"
      data-testid="live-guide-replay"
      aria-label={replayLabel(slot)}
      onClick={() => onReplay(slot)}
      className={cn(
        "relative self-start mt-0.5 text-hd-caption text-signal-blue underline underline-offset-2 cursor-pointer",
        "hover:text-desktop-gray active:text-desktop-gray",
        "focus-visible:outline focus-visible:outline-1 focus-visible:outline-signal-blue",
        "after:content-[''] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2",
        "after:w-full after:h-full after:min-h-touch md:after:min-h-0",
      )}
    >
      <span aria-hidden="true">▶ </span>Play from the start
    </button>
  );
}
