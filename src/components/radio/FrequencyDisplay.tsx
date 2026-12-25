"use client";

import { useRadioDialStore } from "@/stores/radio-dial-store";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { StaticVisualizer } from "./StaticVisualizer";
import { cn } from "@/lib/utils/cn";
import type { DialStation } from "@/hooks/useRadioDial";
import { episodeTitle } from "@/lib/library/display-title";

interface FrequencyDisplayProps {
  frequency: number;
  currentDate: Date | null;
  currentStation: DialStation | null;
  isLocked: boolean;
  signalStrength: number;
  sameDateCount: number;
  subStationIndex: number;
  className?: string;
}

export function FrequencyDisplay({
  frequency,
  currentDate,
  currentStation,
  isLocked,
  signalStrength,
  sameDateCount,
  subStationIndex,
  className,
}: FrequencyDisplayProps) {
  const staticEnabled = useRadioDialStore((s) => s.staticEnabled);
  const toggleStatic = useRadioDialStore((s) => s.toggleStatic);
  const isMobile = useIsMobile();

  const freqNum = Math.round(frequency);
  const dateStr = currentDate
    ? currentDate.toLocaleDateString("en-US", {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "---";
  const isoDate = currentDate
    ? currentDate.toISOString().slice(0, 10)
    : "---";

  // Mobile: dramatic phosphor-glow CRT display
  if (isMobile) {
    return (
      <div
        className={cn(
          "relative overflow-hidden rounded-xl",
          "bg-[rgba(4,6,12,0.92)] border border-static-green/[0.06]",
          className,
        )}
        style={{
          boxShadow: "inset 0 0 60px rgba(74,222,128,0.04), inset 0 1px 0 rgba(255,255,255,0.03), 0 8px 40px rgba(0,0,0,0.6)",
        }}
      >
        {/* Scanlines */}
        {/* A texture over the display, not text. */}
        {/* eslint-disable-next-line hd/text-opacity-floor */}
        <div className="crt-scanlines absolute inset-0 pointer-events-none opacity-[0.04]" aria-hidden="true" />

        {/* TV static overlay */}
        {staticEnabled && signalStrength < 1 && (
          <StaticVisualizer opacity={1 - signalStrength} />
        )}

        {/* Content */}
        <div className="relative z-[3] p-5 flex flex-col gap-1">
          {/* Frequency row */}
          <div className="flex items-baseline gap-1.5">
            <span
              className="text-hd-48 font-bold tracking-tight leading-none font-sans"
              style={{
                fontFamily: "'Space Grotesk', sans-serif",
                color: "var(--hd-green)",
                textShadow: "0 0 30px rgba(74,222,128,0.5), 0 0 60px rgba(74,222,128,0.2), 0 0 100px rgba(74,222,128,0.08)",
              }}
            >
              {freqNum}
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-hd-11 font-mono text-static-green/85 tracking-[0.1em]">kHz</span>
              <span className="text-hd-9 font-mono text-static-green/85 tracking-[0.05em]">AM</span>
            </div>
          </div>

          {/* Date + Lock indicator */}
          <div className="flex items-center justify-between pt-2">
            <span className="text-hd-12 font-mono text-desert-amber/85 tracking-wide tabular-nums">
              {isoDate}
            </span>
            {isLocked && (
              <div className="flex items-center gap-1.5">
                <div
                  className="w-[7px] h-[7px] rounded-full bg-static-green"
                  style={{ boxShadow: "0 0 8px rgba(74,222,128,0.7), 0 0 20px rgba(74,222,128,0.3)" }}
                />
                <span className="text-hd-9 font-mono text-static-green/85 tracking-[0.12em] uppercase">
                  Locked
                </span>
              </div>
            )}
            {!isLocked && signalStrength > 0.1 && (
              <span className="text-hd-9 font-mono text-desert-amber/85 animate-pulse tracking-wider uppercase">
                Tuning...
              </span>
            )}
          </div>

          {/* Episode info */}
          {isLocked && currentStation ? (
            <div className="flex flex-col gap-1 pt-2">
              <span
                className="text-hd-16 font-semibold text-desktop-gray/90 truncate leading-tight"
                style={{ fontFamily: "'Space Grotesk', sans-serif", letterSpacing: "-0.01em" }}
              >
                {episodeTitle(currentStation.episode)}
              </span>
              {/* Sub-station dots */}
              {sameDateCount > 1 && (
                <div className="flex items-center gap-2">
                  <span className="text-hd-10 text-bevel-dark/85">
                    Station {subStationIndex + 1} of {sameDateCount}
                  </span>
                  <div className="flex gap-1">
                    {Array.from({ length: sameDateCount }, (_, i) => (
                      <div
                        key={i}
                        className={cn(
                          "w-[5px] h-[5px] rounded-full",
                          i === subStationIndex
                            ? "bg-desert-amber shadow-[0_0_4px_rgba(212,168,67,0.4)]"
                            : "bg-desert-amber/20",
                        )}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1 pt-2">
              <span className="crt-text text-hd-12 opacity-85">SEARCHING...</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Desktop: original CRT display
  const freqStr = `AM ${freqNum} kHz`;
  return (
    <div
      className={cn("crt-screen crt-bg relative overflow-hidden", className)}
    >
      <div className="crt-scanlines absolute inset-0 pointer-events-none" />
      {staticEnabled && signalStrength < 1 && (
        <StaticVisualizer opacity={1 - signalStrength} />
      )}
      <div className="relative z-[3] p-3 flex flex-col gap-1.5 min-h-[100px]">
        <div className="flex items-center justify-between">
          <span className="crt-amber text-hd-12 tracking-wider font-mono tabular-nums">
            {freqStr}
          </span>
          <div className="flex items-center gap-2">
            {/* Mute for the tuning static. staticEnabled defaulted to true and
                the store's toggleStatic action had zero callers, so the white
                noise could not be turned off short of leaving the page. */}
            <button
              onClick={toggleStatic}
              className="text-hd-9 text-desert-amber/85 hover:text-desert-amber cursor-pointer px-1.5 py-0.5 min-w-[28px] min-h-[28px] md:min-h-0 flex items-center justify-center transition-colors-fast"
              title={staticEnabled ? "Mute tuning static" : "Unmute tuning static"}
              aria-label={staticEnabled ? "Mute tuning static" : "Unmute tuning static"}
              aria-pressed={!staticEnabled}
            >
              {staticEnabled ? "🔊" : "🔇"}
            </button>
            {isLocked && (
              <span className="text-hd-8 text-static-green-bright animate-pulse-glow px-1.5 py-0.5 border border-static-green-bright/30">
                LOCKED
              </span>
            )}
            {!isLocked && signalStrength > 0.1 && (
              <span className="text-hd-8 text-desert-amber/85 animate-pulse">
                TUNING...
              </span>
            )}
          </div>
        </div>
        {isLocked && currentStation ? (
          <div className="flex flex-col gap-0.5">
            <div className="crt-text text-hd-11 truncate leading-tight">
              {episodeTitle(currentStation.episode)}
            </div>
            {currentStation.episode.guestName && (
              <div className="crt-text text-hd-9 opacity-85 truncate">
                {currentStation.episode.guestName}
              </div>
            )}
            <div className="text-hd-8 text-bevel-dark/85 mt-0.5">
              {dateStr}
              {sameDateCount > 1 && (
                <span className="ml-2 text-desert-amber/85">
                  [{subStationIndex + 1}/{sameDateCount}]
                </span>
              )}
            </div>
            {currentStation.episode.showType &&
              currentStation.episode.showType !== "unknown" && (
                <div className="text-hd-7 mt-0.5">
                  <span
                    className={
                      currentStation.showType === "coast"
                        ? "text-signal-blue"
                        : currentStation.showType === "dreamland"
                          ? "text-static-green"
                          : "text-desert-amber"
                    }
                  >
                    {currentStation.showType === "coast"
                      ? "Coast to Coast AM"
                      : currentStation.showType === "dreamland"
                        ? "Dreamland"
                        : "Special"}
                  </span>
                </div>
              )}
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <div className="crt-text text-hd-9 opacity-85">SEARCHING...</div>
            <div className="text-hd-8 text-bevel-dark/85">{dateStr}</div>
          </div>
        )}
      </div>
    </div>
  );
}
