"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { useRadioDialStore } from "@/stores/radio-dial-store";
import { useTuningGesture } from "@/hooks/useTuningGesture";
import type { StationIndex } from "@/hooks/useRadioDial";
import { PALETTE } from "@/lib/palette";
import { eraOf, type EraKey } from "@/lib/era/era";

/** The tuning strip's bar colour per era: the bright era tokens (on the dark strip). */
export const ERA_STRIP_COLOR: Record<EraKey, string> = {
  early: PALETTE.eraEarly,
  peak: PALETTE.eraPeak,
  turn: PALETTE.eraTurn,
  return: PALETTE.eraReturn,
  late: PALETTE.eraLate,
  dark: PALETTE.eraDark,
  desert: PALETTE.eraDesert,
};

// Canvas can't resolve var(), so these are the concrete palette values
// (src/lib/palette.ts, held equal to globals.css by no-raw-hex.test.ts). They
// must stay 6-digit hex: the year/month ticks append an alpha byte below.
// Coast was --color-title-bar-blue (#000080) — a chrome fill, which as a 1.5px
// line on the #0F1520 strip was all but invisible. It now uses the same legible
// blue as --color-signal-blue, and unknown matches the lightened --color-bevel-dark.
const COLOR_COAST = PALETTE.blue; // signal-blue
const COLOR_DREAMLAND = PALETTE.green; // static-green
const COLOR_SPECIAL = PALETTE.amber; // desert-amber
const COLOR_UNKNOWN = PALETTE.muted; // bevel-dark
const COLOR_YEAR_LABEL = PALETTE.amber;
const COLOR_MONTH_TICK = PALETTE.muted;
const COLOR_NEEDLE = PALETTE.needle;
const COLOR_STRIP_BG = PALETTE.strip;
// The live station's marker: the needle's red, as a lamp.
const COLOR_ON_AIR = PALETTE.needle;

// Throttle to ~30fps on mobile, 60fps on desktop
const MOBILE_FRAME_INTERVAL = 1000 / 30;

function getShowColor(showType: string): string {
  switch (showType) {
    case "coast":
      return COLOR_COAST;
    case "dreamland":
      return COLOR_DREAMLAND;
    case "special":
      return COLOR_SPECIAL;
    default:
      return COLOR_UNKNOWN;
  }
}

interface TuningStripProps {
  index: StationIndex;
  /** Day index of the show the live station has on the air, marked with a lamp. */
  onAirDay?: number | null;
  className?: string;
}

export function TuningStrip({ index, onAirDay = null, className }: TuningStripProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Read by the frame loop; a prop change must not restart the loop.
  const onAirDayRef = useRef<number | null>(onAirDay);
  useEffect(() => {
    onAirDayRef.current = onAirDay;
  }, [onAirDay]);
  const position = useRadioDialStore((s) => s.position);
  const zoom = useRadioDialStore((s) => s.zoom);

  // Year label hit areas — use ref for per-frame updates, state for gesture hook
  const hitAreasRef = useRef<{ x: number; width: number; year: number }[]>([]);
  const gradRef = useRef<{ grad: CanvasGradient; h: number } | null>(null);
  const [yearHitAreas, setYearHitAreas] = useState<
    { x: number; width: number; year: number }[]
  >([]);

  const handleYearClick = useCallback(
    (year: number) => {
      const jan1 = new Date(Date.UTC(year, 0, 1));
      const dayIdx = Math.round(
        (jan1.getTime() - index.earliest.getTime()) / 86_400_000,
      ) + 0;
      useRadioDialStore
        .getState()
        .setPosition(Math.max(0, Math.min(dayIdx, index.totalDays)));
    },
    [index],
  );

  useTuningGesture({
    canvasRef,
    totalDays: index.totalDays,
    onYearClick: handleYearClick,
    yearLabelHitAreas: yearHitAreas,
  });

  // Canvas rendering with requestAnimationFrame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const noMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let animId: number;
    let lastFrameTime = 0;
    // Sync hit areas to state at most every 200ms (not every frame)
    let lastHitAreaSync = 0;

    // Cached by resize(); reading getBoundingClientRect() inside the render
    // loop forced a synchronous layout on every single frame.
    let cssW = 0;
    let cssH = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      cssW = rect.width;
      cssH = rect.height;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const render = (time: number) => {
      const w = cssW;
      const h = cssH;

      // Throttle frame rate on mobile (uses canvas width, reactive to resize)
      if (w < 768) {
        const elapsed = time - lastFrameTime;
        if (elapsed < MOBILE_FRAME_INTERVAL) {
          animId = requestAnimationFrame(render);
          return;
        }
        lastFrameTime = time - (elapsed % MOBILE_FRAME_INTERVAL);
      }
      if (w === 0 || h === 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, w, h);

      // Background
      ctx.fillStyle = COLOR_STRIP_BG;
      ctx.fillRect(0, 0, w, h);

      // Subtle gradient overlay (cached to avoid per-frame allocation)
      if (!gradRef.current || gradRef.current.h !== h) {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "rgba(8, 12, 22, 0.5)");
        grad.addColorStop(0.5, "rgba(8, 12, 22, 0)");
        grad.addColorStop(1, "rgba(8, 12, 22, 0.5)");
        gradRef.current = { grad, h };
      }
      ctx.fillStyle = gradRef.current.grad;
      ctx.fillRect(0, 0, w, h);

      const centerX = w / 2;
      const pos = useRadioDialStore.getState().position;
      const pxPerDay = useRadioDialStore.getState().zoom || 2;
      const tickAreaTop = 8;
      const tickAreaBottom = h - 24;
      const tickHeight = tickAreaBottom - tickAreaTop;

      // Guard against non-finite values
      if (!Number.isFinite(pos) || !Number.isFinite(pxPerDay) || tickHeight <= 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      // Viewport in days
      const viewDaysHalf = (w / 2) / pxPerDay;
      const viewStart = pos - viewDaysHalf;
      const viewEnd = pos + viewDaysHalf;

      // --- Year labels and month ticks ---
      const hitAreas: { x: number; width: number; year: number }[] = [];

      for (const year of index.years) {
        if (!Number.isFinite(year)) continue;
        const jan1 = new Date(Date.UTC(year, 0, 1));
        const yearDay =
          (jan1.getTime() - index.earliest.getTime()) / 86_400_000;

        // Month ticks
        for (let m = 0; m < 12; m++) {
          const monthDate = new Date(Date.UTC(year, m, 1));
          const monthDay =
            (monthDate.getTime() - index.earliest.getTime()) / 86_400_000;
          if (monthDay < viewStart - 50 || monthDay > viewEnd + 50) continue;

          const x = centerX + (monthDay - pos) * pxPerDay;
          ctx.beginPath();
          ctx.moveTo(x, tickAreaBottom);
          ctx.lineTo(x, tickAreaBottom + 4);
          ctx.strokeStyle =
            m === 0 ? COLOR_YEAR_LABEL + "88" : COLOR_MONTH_TICK + "44";
          ctx.lineWidth = m === 0 ? 1.5 : 0.5;
          ctx.stroke();
        }

        // Year label
        if (yearDay < viewStart - 200 || yearDay > viewEnd + 200) continue;
        const x = centerX + (yearDay - pos) * pxPerDay;

        ctx.font = "9px W95FA, monospace";
        ctx.fillStyle = COLOR_YEAR_LABEL + "AA";
        ctx.textAlign = "center";
        ctx.fillText(String(year), x, h - 4);

        const textWidth = ctx.measureText(String(year)).width;
        hitAreas.push({ x: x - textWidth / 2, width: textWidth, year });
      }

      // Store hit areas in ref (no re-render) and throttle state sync
      hitAreasRef.current = hitAreas;
      if (time - lastHitAreaSync > 200) {
        lastHitAreaSync = time;
        setYearHitAreas(hitAreas);
      }

      // --- Episode tick marks ---
      // Only render stations within viewport
      const startIdx = binarySearchLower(index.stations, viewStart - 5);
      const endIdx = binarySearchUpper(index.stations, viewEnd + 5);

      for (let i = startIdx; i <= endIdx && i < index.stations.length; i++) {
        const station = index.stations[i];
        const x = centerX + (station.dayIndex - pos) * pxPerDay;

        if (x < -10 || x > w + 10) continue;

        // Each show in its era's colour (docs/UI-PLAN.md, push 3); a show
        // with no usable date keeps its programme's colour.
        const era = eraOf(station.dateStr);
        const color = era ? ERA_STRIP_COLOR[era] : getShowColor(station.showType);
        const notable = station.isNotable;
        const baseHeight = notable ? tickHeight * 0.7 : tickHeight * 0.35;
        const tickTop = tickAreaTop + (tickHeight - baseHeight) / 2;

        ctx.beginPath();
        ctx.moveTo(x, tickTop);
        ctx.lineTo(x, tickTop + baseHeight);
        ctx.strokeStyle = color;
        ctx.lineWidth = notable ? 2 : 1.5;
        ctx.globalAlpha = 0.8;
        ctx.stroke();

        // Subtle glow for notable episodes
        if (notable && !noMotion) {
          ctx.beginPath();
          ctx.moveTo(x, tickTop);
          ctx.lineTo(x, tickTop + baseHeight);
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.15 + Math.sin(time * 0.002) * 0.05;
          ctx.stroke();
        }

        ctx.globalAlpha = 1;
      }

      // --- The live station: an ON AIR lamp over the show on the air ---
      const liveDay = onAirDayRef.current;
      if (liveDay !== null) {
        const x = centerX + (liveDay - pos) * pxPerDay;
        if (x >= -10 && x <= w + 10) {
          ctx.save();
          ctx.strokeStyle = COLOR_ON_AIR;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1;
          ctx.setLineDash?.([2, 3]);
          ctx.beginPath();
          ctx.moveTo(x, tickAreaTop + 8);
          ctx.lineTo(x, tickAreaBottom);
          ctx.stroke();
          ctx.setLineDash?.([]);
          ctx.globalAlpha = 1;
          ctx.shadowColor = COLOR_ON_AIR;
          ctx.shadowBlur = noMotion ? 8 : 9 + Math.sin(time * 0.004) * 4;
          ctx.fillStyle = COLOR_ON_AIR;
          ctx.beginPath();
          ctx.arc(x, tickAreaTop + 3, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // --- Center needle ---
      // Subtle glow
      ctx.beginPath();
      ctx.moveTo(centerX, 0);
      ctx.lineTo(centerX, h - 20);
      ctx.strokeStyle = "rgba(255, 32, 32, 0.15)";
      ctx.lineWidth = 6;
      ctx.stroke();

      // Main needle line
      ctx.beginPath();
      ctx.moveTo(centerX, 0);
      ctx.lineTo(centerX, h - 20);
      ctx.strokeStyle = COLOR_NEEDLE;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = noMotion ? 0.9 : 0.8 + Math.sin(time * 0.003) * 0.1;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Needle triangle indicator at top
      ctx.beginPath();
      ctx.moveTo(centerX - 5, 0);
      ctx.lineTo(centerX + 5, 0);
      ctx.lineTo(centerX, 6);
      ctx.closePath();
      ctx.fillStyle = COLOR_NEEDLE;
      ctx.fill();

      // --- Signal lock indicator (glow around needle when locked) ---
      const sig = useRadioDialStore.getState().signalStrength;
      if (sig > 0.5) {
        ctx.beginPath();
        ctx.moveTo(centerX, 0);
        ctx.lineTo(centerX, h - 20);
        ctx.strokeStyle = `rgba(51, 255, 51, ${(sig - 0.5) * 0.3})`;
        ctx.lineWidth = 8;
        ctx.stroke();
      }

      animId = requestAnimationFrame(render);
    };

    resize();
    animId = requestAnimationFrame(render);
    window.addEventListener("resize", resize);
    // The canvas is a flex child, so it can change size without the window
    // doing so. That was harmless while every frame re-measured; now that the
    // dimensions are cached, they have to be invalidated properly.
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Stop drawing while the tab is hidden — this is a 60fps loop.
    const onVisibility = () => {
      cancelAnimationFrame(animId);
      if (document.visibilityState === "visible") {
        animId = requestAnimationFrame(render);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      ro.disconnect();
    };
  }, [index, zoom]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: "100%", height: "100%", cursor: "grab", touchAction: "pan-y" }}
      role="slider"
      aria-label="Radio tuning dial"
      aria-valuemin={0}
      aria-valuemax={index.totalDays}
      aria-valuenow={Math.round(position)}
      tabIndex={0}
    />
  );
}

// Binary search helpers for viewport culling
function binarySearchLower(
  stations: { dayIndex: number }[],
  targetDay: number,
): number {
  let lo = 0;
  let hi = stations.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (stations[mid].dayIndex < targetDay) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

function binarySearchUpper(
  stations: { dayIndex: number }[],
  targetDay: number,
): number {
  let lo = 0;
  let hi = stations.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (stations[mid].dayIndex <= targetDay) lo = mid + 1;
    else hi = mid;
  }
  return Math.min(stations.length - 1, lo);
}
