"use client";

import { useState, useRef } from "react";
import { useSleepTimerStore } from "@/stores/sleep-timer-store";
import { cn } from "@/lib/utils/cn";

const PRESETS: { label: string; minutes: number }[] = [
  { label: "15m", minutes: 15 },
  { label: "30m", minutes: 30 },
  { label: "45m", minutes: 45 },
  { label: "60m", minutes: 60 },
  { label: "90m", minutes: 90 },
];

function formatRemaining(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface SleepTimerProps {
  variant?: "desktop" | "mobile";
}

export function SleepTimer({ variant = "desktop" }: SleepTimerProps) {
  const active = useSleepTimerStore((s) => s.active);
  const remaining = useSleepTimerStore((s) => s.remaining);
  const start = useSleepTimerStore((s) => s.start);
  const cancel = useSleepTimerStore((s) => s.cancel);
  const [open, setOpen] = useState(false);
  const [customMin, setCustomMin] = useState("");
  const customRef = useRef<HTMLInputElement>(null);

  const isMobile = variant === "mobile";

  // Active timer display
  if (active) {
    return (
      <button
        onClick={cancel}
        className={cn(
          "flex items-center gap-1 cursor-pointer transition-colors-fast",
          isMobile
            ? "min-w-touch min-h-touch justify-center text-hd-13 text-desert-amber"
            : "text-hd-9 text-desert-amber hover:text-desert-amber/85 px-1.5 py-0.5 tabular-nums",
        )}
        title="Cancel sleep timer"
        aria-label={`Sleep timer: ${formatRemaining(remaining)} remaining. Click to cancel.`}
      >
        <span className={isMobile ? "text-hd-10" : "text-hd-8"}>
          {"\u{1F319}"}
        </span>
        {formatRemaining(remaining)}
      </button>
    );
  }

  // Closed state — just a moon button
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={cn(
          "cursor-pointer transition-colors-fast",
          isMobile
            ? "min-w-touch min-h-touch flex items-center justify-center text-hd-16 text-bevel-dark active:text-desktop-gray"
            : "text-hd-10 text-bevel-dark hover:text-desktop-gray px-1",
        )}
        title="Sleep timer"
        aria-label="Set sleep timer"
        aria-expanded={false}
      >
        {"\u{1F319}"}
      </button>
    );
  }

  // Open — show presets
  return (
    <div
      // On a phone the presets open below the fold of a short screen:
      // bring the whole row into view (2026-12-22, 375 x 667).
      ref={(el) => {
        if (el && isMobile) el.scrollIntoView?.({ block: "nearest" });
      }}
      className={cn(
      "flex items-center gap-1",
      // On a phone the presets take a line of their own and wrap: in the
      // player's row beside shuffle, repeat and speed they ran off a phone.
      isMobile ? "gap-2 basis-full flex-wrap justify-center" : "",
    )}>
      {PRESETS.map(({ label, minutes }) => (
        <button
          key={minutes}
          onClick={() => {
            start(minutes);
            setOpen(false);
          }}
          className={cn(
            "cursor-pointer transition-colors-fast",
            isMobile
              ? "min-w-touch min-h-touch flex items-center justify-center text-hd-13 text-desktop-gray active:text-desert-amber"
              : "text-hd-9 text-bevel-dark hover:text-desktop-gray px-1 py-0.5",
          )}
        >
          {label}
        </button>
      ))}
      <input
        ref={customRef}
        type="number"
        inputMode="numeric"
        min={1}
        max={480}
        value={customMin}
        onChange={(e) => setCustomMin(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const mins = parseInt(customMin, 10);
            if (mins >= 1 && mins <= 480) {
              start(mins);
              setOpen(false);
              setCustomMin("");
            }
          }
        }}
        placeholder="min"
        className={cn(
          "bg-inset-well w98-inset-dark text-desktop-gray text-center outline-none tabular-nums",
          isMobile
            ? "w-[64px] h-[44px] text-hd-16 px-1"
            : "w-[36px] h-[18px] text-hd-9 px-0.5",
        )}
        aria-label="Custom sleep timer minutes"
      />
      <button
        onClick={() => { setOpen(false); setCustomMin(""); }}
        aria-label="Close sleep timer"
        className={cn(
          "cursor-pointer transition-colors-fast",
          isMobile
            ? "min-w-touch min-h-touch flex items-center justify-center text-hd-13 text-bevel-dark/85"
            : "text-hd-9 text-bevel-dark/85 hover:text-desktop-gray px-1",
        )}
      >
        {"\u2715"}
      </button>
    </div>
  );
}
