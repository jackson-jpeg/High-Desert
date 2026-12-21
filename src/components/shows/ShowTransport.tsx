"use client";

import { useEffect, useState } from "react";
import { formatTime } from "@/lib/utils/format";
import { elementTimeOf, showDurationOf, showTimeOf } from "@/audio/time-map";
import { SHOW_SWITCH_EVENT } from "@/lib/shows/next";

/**
 * A show page's player bar (docs/show-pages.md, "One player everywhere"): the
 * playhead, a seek bar and the length, drawn like the app's own player
 * (PlaybackControls: the same `w98-range-dark` slider and `formatTime`
 * clocks), with the 30 s steps. With ShowPlayButton it replaces the browser's
 * `<audio controls>`, which stays in the page, hidden, as the element both
 * drive and as the player without JavaScript (NO_SCRIPT_PLAY_CSS shows it
 * again and hides this).
 *
 * Every number is the show's own second: an edited better copy has its own
 * clock (src/audio/time-map.ts), so the position is read through
 * `showTimeOf` and a seek written through `elementTimeOf`.
 */

/** How far the step buttons move, in seconds. */
export const SHOW_STEP_SEC = 30;

export function ShowTransport({ audioId, duration }: { audioId: string; duration: number | null }) {
  const [position, setPosition] = useState(0);
  // The catalog's length until the element knows its own.
  const [length, setLength] = useState(duration && duration > 0 ? duration : 0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const audio = document.getElementById(audioId) as HTMLAudioElement | null;
    if (!audio) return;
    const read = () => {
      setPosition(showTimeOf(audio.currentSrc, audio.currentTime));
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setLength(showDurationOf(audio.currentSrc, audio.duration));
      }
      setReady(audio.readyState >= 1);
    };
    // The Next card moved the player to another show: its length is not known yet.
    const onSwitch = () => {
      setPosition(0);
      setLength(0);
      setReady(false);
    };
    const types = ["timeupdate", "loadedmetadata", "durationchange", "seeked", "emptied"];
    for (const t of types) audio.addEventListener(t, read);
    audio.addEventListener(SHOW_SWITCH_EVENT, onSwitch);
    read();
    return () => {
      for (const t of types) audio.removeEventListener(t, read);
      audio.removeEventListener(SHOW_SWITCH_EVENT, onSwitch);
    };
  }, [audioId]);

  const seek = (showSeconds: number) => {
    const audio = document.getElementById(audioId) as HTMLAudioElement | null;
    if (!audio || audio.readyState < 1) return;
    const s = Math.max(0, length > 0 ? Math.min(showSeconds, length) : showSeconds);
    audio.currentTime = elementTimeOf(audio.currentSrc, s);
    setPosition(s);
  };

  const pct = length > 0 ? Math.min(100, (position / length) * 100) : 0;

  return (
    <div className="hd-show-transport flex flex-col gap-2" data-testid="show-transport" data-ready={ready ? "1" : "0"}>
      <div className="flex items-center gap-2 text-hd-caption text-bevel-dark">
        <span className="hd-show-pos w-[64px] text-right tabular-nums" data-testid="show-position">
          {formatTime(position)}
        </span>
        <div className="flex-1 relative">
          <div className="absolute top-1/2 left-0 right-0 h-[4px] -mt-[2px] pointer-events-none z-0 overflow-hidden rounded-sm">
            <div className="h-full bg-desert-amber/25" style={{ width: `${pct}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={length || 0}
            step={1}
            value={Math.min(position, length || 0)}
            disabled={!ready}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Seek position"
            aria-valuetext={formatTime(position)}
            className="hd-show-seek w-full h-[20px] md:h-[6px] w98-range-dark cursor-pointer relative z-[1] disabled:cursor-default"
          />
        </div>
        <span className="hd-show-len w-[64px] tabular-nums" data-testid="show-length">
          {length > 0 ? formatTime(length) : "--:--"}
        </span>
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => seek(position - SHOW_STEP_SEC)}
          disabled={!ready}
          aria-label={`Back ${SHOW_STEP_SEC} seconds`}
          className="hd-show-step w98-raised-dark bg-raised-surface w98-font text-hd-body text-desktop-gray px-3 min-h-touch md:min-h-[32px] inline-flex items-center cursor-pointer disabled:cursor-default"
        >
          -30s
        </button>
        <button
          type="button"
          onClick={() => seek(position + SHOW_STEP_SEC)}
          disabled={!ready}
          aria-label={`Forward ${SHOW_STEP_SEC} seconds`}
          className="hd-show-step w98-raised-dark bg-raised-surface w98-font text-hd-body text-desktop-gray px-3 min-h-touch md:min-h-[32px] inline-flex items-center cursor-pointer disabled:cursor-default"
        >
          +30s
        </button>
      </div>
    </div>
  );
}
