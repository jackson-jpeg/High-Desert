"use client";

import { useMemo, useState, useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db";
import type { Episode } from "@/db/schema";
import { Window } from "@/components/win98";
import { cn } from "@/lib/utils/cn";
import { episodeTitle } from "@/lib/library/display-title";
import { shownGuest } from "@/lib/library/guest";
import { ShowTitle } from "@/components/library/ShowTitle";

interface OnThisDayProps {
  onPlay: (episode: Episode) => void;
  compact?: boolean;
  className?: string;
}

export function OnThisDay({ onPlay, compact, className }: OnThisDayProps) {
  const [monthDay, setMonthDay] = useState<string | null>(null);
  const [monthName, setMonthName] = useState("");
  useEffect(() => {
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration-safe: null on SSR, computed once on client
    setMonthDay(`${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
    setMonthName(now.toLocaleDateString("en-US", { month: "long", day: "numeric" }));
  }, []);

  const allEpisodes = useLiveQuery(
    () => monthDay ? db.episodes.where("airDate").above("").toArray() : Promise.resolve([] as Episode[]),
    [monthDay],
  );

  const matches = useMemo(() => {
    if (!allEpisodes || !monthDay) return [];
    const sorted = allEpisodes
      .filter((ep) => ep.airDate?.slice(5) === monthDay)
      .sort((a, b) => (a.airDate ?? "").localeCompare(b.airDate ?? ""));
    return compact ? sorted.slice(0, 3) : sorted;
  }, [allEpisodes, monthDay, compact]);

  if (!monthDay || matches.length === 0) return null;

  if (compact) {
    return (
      <div className={cn("flex flex-col gap-0.5", className)}>
        <span className="text-hd-8 text-bevel-dark/85 uppercase tracking-wider px-1">{monthName}</span>
        <span className="text-hd-7 text-bevel-dark/85 px-1 -mt-0.5">Episodes that aired on this date</span>
        {matches.map((ep) => {
          const year = ep.airDate?.slice(0, 4);
          return (
            <button
              key={ep.id}
              onClick={() => onPlay(ep)}
              className="flex items-center gap-1.5 min-h-touch md:min-h-0 text-left px-1.5 py-1 w98-raised-dark bg-card-surface cursor-pointer hover:bg-title-bar-blue/15 transition-colors-fast"
            >
              <span className="text-hd-8 text-desert-amber tabular-nums">{year}</span>
              <ShowTitle title={episodeTitle(ep)} wrapperClassName="flex-1" className="text-hd-9 text-desktop-gray" />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <Window title={`On This Day \u00B7 ${monthName}`} variant="dark" className={className}>
      <div className="p-2 flex flex-col gap-1 max-h-[200px] md:max-h-[220px] overflow-auto overscroll-contain">
        <span className="text-hd-8 text-bevel-dark/85 mb-0.5">Episodes that originally aired on this date in Art Bell history</span>
        {matches.map((ep) => {
          const year = ep.airDate?.slice(0, 4);
          return (
            <button
              key={ep.id}
              onClick={() => onPlay(ep)}
              className={cn(
                "flex items-center gap-2 text-left px-2.5 py-2 md:py-1.5 w98-raised-dark bg-card-surface min-h-touch md:min-h-0",
                "cursor-pointer hover:bg-title-bar-blue/15 active:bg-title-bar-blue/20 transition-colors-fast",
              )}
            >
              <span className="text-hd-10 text-desert-amber tabular-nums w-[32px] flex-shrink-0">{year}</span>
              <div className="flex-1 min-w-0">
                <ShowTitle title={episodeTitle(ep)} className="text-hd-10 text-desktop-gray" />
                {shownGuest(ep) && <div className="text-hd-10 md:text-hd-8 text-static-green/85 truncate">{shownGuest(ep)}</div>}
              </div>
              {ep.showType && ep.showType !== "unknown" && (
                <span className="text-hd-9 md:text-hd-7 text-bevel-dark/85 flex-shrink-0 uppercase">
                  {ep.showType === "coast" ? "C2C" : ep.showType === "dreamland" ? "DL" : "SP"}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Window>
  );
}
