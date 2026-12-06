"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { addDays } from "@/lib/live/pacific";
import type { ProgramSlot } from "@/lib/live/schedule";
import { playSlotFromStart, readAheadRows } from "@/services/live/browser-station";
import { ProgramGuide } from "./ProgramGuide";

/**
 * "Last night" (2026-11-29), a fold under Tonight's log: the station day
 * before, every show with its Play from the start. Just after midnight
 * Pacific nothing of today has aired, so a listener who missed last night had
 * no way to it on /live; the fold opens by itself then (`openAtFirst`), and
 * sits closed under the log the rest of the day. The log is fetched only
 * once the fold is open (`GET /api/live/day`).
 */

type State = { status: "idle" | "loading" | "error" } | { status: "ok"; guide: ProgramSlot[] };

/**
 * "Missed last night?" (the lead, 2026-12-04: a listener found the fold only
 * by accident, at the bottom of the log). A link near the top of Live, on a
 * phone and a desktop, asks the fold to open and brings it on screen.
 */
const openRequests = new Set<() => void>();

/** Open the Last night fold and scroll it into view. */
export function openLastNight(): void {
  for (const fn of openRequests) fn();
}

/** Near the top of Live: the way to last night's shows. */
export function LastNightLink({ className }: { className?: string }) {
  return (
    <button
      type="button"
      data-testid="live-last-night-link"
      onClick={() => openLastNight()}
      className={cn(
        "self-start min-h-touch md:min-h-0 text-hd-caption text-signal-blue underline underline-offset-2 cursor-pointer text-left",
        className,
      )}
    >
      Missed last night? Play its shows from the start
    </button>
  );
}

/** The day the fold reads: the station day before `today`. */
export function lastNightOf(today: string): string {
  return addDays(today, -1);
}

/** Open at first when nothing of today has aired yet (just after midnight Pacific). */
export function opensAtFirst(guide: readonly Pick<ProgramSlot, "end">[], now: number): boolean {
  return !guide.some((s) => now >= s.end);
}

export function LastNight({
  today,
  now,
  openAtFirst,
  onReplay = playSlotFromStart,
  readAhead = readAheadRows,
}: {
  today: string;
  now: number;
  openAtFirst: boolean;
  onReplay?: (slot: ProgramSlot) => void;
  /** The listener's own rows for these shows, read before any tap (`readAheadRows`). */
  readAhead?: (slots: readonly ProgramSlot[]) => Promise<void>;
}) {
  const day = lastNightOf(today);
  const [open, setOpen] = useState(openAtFirst);
  const [state, setState] = useState<State>({ status: "idle" });
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const request = () => {
      setOpen(true);
      // After the open paints, so the list it reveals is measured.
      requestAnimationFrame(() => ref.current?.scrollIntoView?.({ block: "start", behavior: "smooth" }));
    };
    openRequests.add(request);
    return () => {
      openRequests.delete(request);
    };
  }, []);

  useEffect(() => {
    if (!open || state.status !== "idle") return;
    let alive = true;
    setState({ status: "loading" });
    fetch(`/api/live/day?day=${day}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { day?: string; guide?: ProgramSlot[] };
        if (!Array.isArray(body.guide)) throw new Error("no guide");
        if (!alive) return;
        setState({ status: "ok", guide: body.guide });
        void readAhead(body.guide).catch(() => {});
      })
      .catch(() => {
        if (alive) setState({ status: "error" });
      });
    return () => {
      alive = false;
    };
    // `state.status` is read, not followed: only opening fetches. A new
    // station day remounts the fold (the caller keys it by `today`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, day]);

  return (
    <details
      ref={ref}
      data-testid="live-last-night"
      open={open}
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(o);
        // Closed after a failed read, or while one was in flight (its answer
        // is dropped): the next open reads again.
        if (!o) setState((s) => (s.status === "error" || s.status === "loading" ? { status: "idle" } : s));
      }}
      className="border-t border-bevel-dark/20"
    >
      <summary
        data-testid="live-last-night-toggle"
        className={cn(
          "min-h-touch md:min-h-0 px-3 py-1.5 flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden",
          "bg-raised-surface w98-font text-hd-caption uppercase tracking-[0.2em] text-bevel-dark",
          "focus-visible:outline focus-visible:outline-1 focus-visible:outline-signal-blue",
        )}
      >
        <span aria-hidden="true" className={cn("inline-block transition-transform", open && "rotate-90")}>
          ▸
        </span>
        Last night · {day}
      </summary>
      {state.status === "ok" ? (
        state.guide.length ? (
          <ProgramGuide slots={state.guide} now={now} onReplay={onReplay} label="Last night's program" testId="live-last-night-guide" />
        ) : (
          <p className="px-3 py-2 text-hd-caption text-bevel-dark">The station has no log for that night.</p>
        )
      ) : state.status === "error" ? (
        <p className="px-3 py-2 text-hd-caption text-bevel-dark">Last night&apos;s log could not be read. Close and open it to try again.</p>
      ) : open ? (
        <p className="px-3 py-2 text-hd-caption text-bevel-dark">Reading last night&apos;s log…</p>
      ) : null}
    </details>
  );
}
