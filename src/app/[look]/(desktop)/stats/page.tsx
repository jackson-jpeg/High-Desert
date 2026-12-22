"use client";

import { useMemo } from "react";
import { useTimedLiveQuery } from "@/hooks/useTimedLiveQuery";
import { LoadTimeout } from "@/components/LoadTimeout";
import { db } from "@/db";
import { useConfirmedEmpty } from "@/hooks/useConfirmedEmpty";
import { useAdminStore } from "@/stores/admin-store";
import { Window } from "@/components/win98";
import { RatingsReport } from "@/components/stats/RatingsReport";
import { HowWeCount } from "@/components/stats/HowWeCount";
import { YouAndTheDesert } from "@/components/stats/YouAndTheDesert";
import { SyncCard } from "@/components/stats/SyncCard";
import { HistoryPanel } from "@/components/library/HistoryPanel";
import { WidgetErrorBoundary } from "@/components/WidgetErrorBoundary";
import { CommunityLeaderboard } from "@/components/library/CommunityLeaderboard";
import { SignalTraffic } from "@/components/library/SignalTraffic";
import { Listeners } from "@/components/library/Listeners";
import { OnAir } from "@/components/library/OnAir";
import { PlaybackFailures } from "@/components/library/PlaybackFailures";
import { Supporters, SupportersCard } from "@/components/library/Supporters";
import { StationSponsors } from "@/components/library/StationSponsors";
import { cn } from "@/lib/utils/cn";
import { formatAirDate } from "@/lib/utils/format";
import { computeLibraryStats } from "@/lib/stats/library-stats";
import { emit } from "@/lib/events";
import { useOpenLibraryIntent } from "@/hooks/useOpenLibraryIntent";
import { episodeTitle } from "@/lib/library/display-title";
import { shownGuest } from "@/lib/library/guest";
import { ShowTitle } from "@/components/library/ShowTitle";
import { formatHeard } from "@/lib/stats/format-heard";
import { StatsTabs, useStatsTab, statsPanelId, statsTabId } from "@/components/stats/StatsTabs";

export default function StatsPage() {
  const [tab, setTab] = useStatsTab();
  return (
    <div
      className="hd-stats-page p-4 pt-0 md:pt-2 pb-24 md:pb-4 flex flex-col gap-4 max-w-7xl mx-auto h-full overflow-auto overscroll-contain"
      data-stats-tab={tab}
    >
      <StatsTabs tab={tab} onSelect={setTab} />
      {/* Supporters is a tab of its own, /stats/supporters (2026-12-05,
          Jackson's approval of 2026-11-30), and on a desktop a small card
          beside the other tabs points to it. Beside the panel from lg, sticky. */}
      <div className="flex flex-col lg:flex-row lg:items-start gap-4">
        <div
          role="tabpanel"
          id={statsPanelId(tab)}
          aria-labelledby={statsTabId(tab)}
          className="flex flex-col gap-4 flex-1 min-w-0"
          data-testid={`stats-panel-${tab}`}
        >
          {/* Station reads nothing from IndexedDB, so it draws at once; You
              and Archive share one mount, so switching between them does not
              read the library again. */}
          {tab === "station" ? (
            <StationPanel />
          ) : tab === "supporters" ? (
            <div className="max-w-3xl">
              <WidgetErrorBoundary name="Supporters">
                <Supporters />
              </WidgetErrorBoundary>
            </div>
          ) : (
            <LibraryPanels tab={tab} />
          )}
        </div>
        {/* The small card on a desktop only, beside every other tab: the
            whole board is its own tab now (2026-12-05). */}
        {tab !== "supporters" && (
          <aside
            aria-label="Supporters"
            data-testid="stats-supporters-card"
            className="hidden md:block lg:w-[260px] lg:flex-shrink-0 lg:sticky lg:top-2"
          >
            <WidgetErrorBoundary name="Supporters">
              <SupportersCard onSeeAll={() => setTab("supporters")} />
            </WidgetErrorBoundary>
          </aside>
        )}
      </div>
    </div>
  );
}

/**
 * Station: everyone's station, nothing about this browser (UI plan push 6).
 * On Air, Signal Traffic (with When the desert is awake), Listeners (the map,
 * By state and By country, Tuning in from, Records), and the station
 * sponsors at the very bottom. Supporters is the side card beside every tab.
 */
function StationPanel() {
  return (
    <>
      {/* ── On Air ── what other people have playing right now, joinable in
          a click. Renders nothing when nobody is around or the stats
          service is unavailable. */}
      {/* ── Ratings Report ── the week in a radio station's terms
          (UI plan push 6, batch 4). */}
      <WidgetErrorBoundary name="Ratings Report">
        <RatingsReport />
      </WidgetErrorBoundary>

      <WidgetErrorBoundary name="On Air">
        <OnAir />
      </WidgetErrorBoundary>

      {/* ── Signal Traffic ── the click-through target for the live count in
          the status bar. Renders nothing when the stats service is
          unavailable. */}
      <WidgetErrorBoundary name="Signal Traffic">
        <SignalTraffic />
      </WidgetErrorBoundary>

      {/* ── Listeners ── everyone counted once since the funnel began, where
          they tune in from, and the records (docs/visitors.md). */}
      <WidgetErrorBoundary name="Listeners">
        <Listeners />
      </WidgetErrorBoundary>

      {/* ── Station sponsors ── Jackson's own apps, one per visit, at the very
          bottom and apart from Supporters' card (docs/station-breaks.md). */}
      <WidgetErrorBoundary name="Station sponsors">
        <StationSponsors />
      </WidgetErrorBoundary>
    </>
  );
}

/** You and Archive: both read this browser's library (IndexedDB). */
function LibraryPanels({ tab }: { tab: "you" | "archive" }) {
  const openLibrary = useOpenLibraryIntent();
  const isAdmin = useAdminStore((s) => s.isAdmin);
  // Timed (2026-10-13): a read that never answers ends in an error with
  // Retry, not "Loading station data" forever (src/hooks/useTimedLiveQuery.ts).
  const episodesQ = useTimedLiveQuery(() => db.episodes.toArray(), []);
  const historyQ = useTimedLiveQuery(() => db.history.orderBy("timestamp").reverse().toArray(), []);
  const episodes = episodesQ.value;
  const history = historyQ.value;
  const timedOut = episodesQ.timedOut || historyQ.timedOut;
  const retryReads = () => {
    episodesQ.retry();
    historyQ.retry();
  };

  const confirmedEmpty = useConfirmedEmpty(episodes?.length);
  const stats = useMemo(
    // Both, or neither: with episodes loaded and history not yet, Listened
    // and Streak rendered 0 for a frame and then jumped.
    () => (episodes && history ? computeLibraryStats(episodes, history) : null),
    [episodes, history],
  );

  // Never the title of a populated window: the returning-visitor check and
  // the tests wait for "Your Listening" as the sign the numbers arrived.
  const waitTitle = "Station Dashboard";
  // A first visit's seed may still be landing: loading, not "no episodes".
  if (!stats || (stats.total === 0 && !confirmedEmpty)) {
    return (
      <Window title={waitTitle} variant="dark" headingLevel={2}>
        {timedOut ? (
          <LoadTimeout what={tab === "you" ? "Your listening stats" : "The archive's numbers"} onRetry={retryReads} />
        ) : (
          <div className="p-6 text-center min-h-[200px] flex items-center justify-center">
            <div className="animate-dot-1 inline-block text-bevel-dark text-hd-10">Loading station data</div>
          </div>
        )}
      </Window>
    );
  }

  if (stats.total === 0) {
    return (
      <Window title={waitTitle} variant="dark" headingLevel={2}>
        <div className="p-8 flex flex-col items-center gap-3 text-center">
          {/* Decorative glyph, hidden from assistive technology: no text to read. */}
          {/* eslint-disable-next-line hd/text-opacity-floor */}
          <div className="text-hd-24 text-desert-amber opacity-30 select-none" aria-hidden="true">{"\u{1F4E1}"}</div>
          <div className="text-hd-11 text-bevel-dark">No episodes in the library yet.</div>
          <div className="text-hd-9 text-bevel-dark/85">
            {isAdmin
              ? "Import episodes from the Scanner or Search page to see your station stats."
              : "No episodes in the library yet. Check back soon!"}
          </div>
        </div>
      </Window>
    );
  }

  const maxYearCount = Math.max(...stats.years.map(([, c]) => c), 1);
  const libraryHours = stats.librarySeconds / 3600;

  if (tab === "you") {
    return (
      <>
      {/* ── Your Listening ──
          Only figures that describe *this visitor*. Previously these were mixed
          in with catalog counts under one "Signal Report" heading, so a first
          visit showed a dashboard of zeros and it was not obvious which numbers
          were even capable of changing. */}
      <Window title="Your Listening" variant="dark" headingLevel={2}>
        <div className="p-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <HeroStat
              label="Listened"
              value={formatHeard(stats.listenedSeconds)}
              sub={`${stats.listenedEpisodes.toLocaleString()} ${stats.listenedEpisodes === 1 ? 'show' : 'shows'} heard`}
              color="text-static-green"
            />
            <HeroStat
              label="Favorites"
              value={stats.favoriteCount.toLocaleString()}
              sub={stats.favoriteCount === 0 ? "Star episodes to save them here." : `${stats.ratedCount} ${stats.ratedCount === 1 ? 'episode' : 'episodes'} rated`}
              color="text-desert-amber"
            />
            <HeroStat
              label="Avg Rating"
              onClick={stats.ratedCount > 0 ? () => openLibrary({ sort: "my-rating" }) : undefined}
              title="Your ratings: open the library sorted by My rating"
              value={stats.avgRating > 0 ? stats.avgRating.toFixed(1) : "·"}
              sub={stats.avgRating === 0 ? "Rate episodes to track your taste." : `${stats.ratedCount} ${stats.ratedCount === 1 ? 'rating' : 'ratings'}`}
              color="text-desert-amber"
            />
            <HeroStat
              label="Streak"
              value={stats.streak > 0 ? `${stats.streak}d` : "·"}
              sub={stats.streak > 0 ? (stats.streak === 1 ? "consecutive day" : "consecutive days") : "listen today!"}
              color="text-static-green"
            />
          </div>
          {/* The "Completed" tile and its Progress gauge lived here. Across
              ~1,300 four-hour episodes both read 0 for essentially everyone,
              forever \u2014 the code even special-cased 0% to add an apology. A
              metric whose only realistic value is 0 is not a metric. */}

        </div>
      </Window>

      <WidgetErrorBoundary name="You and the desert">
        <YouAndTheDesert episodes={episodes ?? []} history={history ?? []} />
      </WidgetErrorBoundary>

      <SyncCard />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ── My Most Played ── This browser's plays, and it says so. It was
            "Most Listened", ranked by local playCount but showing progress %,
            so the number beside each row was not the number it was ranked by
            and nothing said whose plays they were. */}
        {stats.myMostPlayed.length > 0 && (
          <Window title="My Most Played" variant="dark" headingLevel={2}>
            <div className="p-3">
              <div className="flex flex-col gap-2" data-testid="my-most-played">
                {stats.myMostPlayed.map((ep, i) => {
                  const plays = ep.playCount ?? 0;
                  return (
                    <div key={ep.id} className="flex items-start gap-2">
                      <span className="text-hd-micro text-bevel-dark tabular-nums w-[12px] text-right mt-0.5">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <ShowTitle title={episodeTitle(ep)} className="text-hd-12 md:text-hd-10 text-desktop-gray font-bold" />
                        <div className="flex items-center gap-2 mt-0.5">
                          {ep.airDate && (
                            <span className="text-hd-micro text-desert-amber tabular-nums">{ep.airDate}</span>
                          )}
                          {shownGuest(ep) && (
                            <span className="text-hd-micro text-static-green truncate">{shownGuest(ep)}</span>
                          )}
                        </div>
                      </div>
                      <span className="text-hd-micro text-bevel-dark tabular-nums flex-shrink-0 mt-0.5" data-plays={plays}>
                        {plays} {plays === 1 ? "play" : "plays"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => openLibrary({ sort: "my-plays" })}
                className="mt-2 text-hd-9 text-signal-blue hover:underline cursor-pointer"
              >
                All, sorted by My plays →
              </button>
            </div>
          </Window>
        )}
        <WidgetErrorBoundary name="History">
          {/* The rows the tiles were computed from: one set, so they agree. */}
          <HistoryPanel rows={history ?? []} />
        </WidgetErrorBoundary>
        {/* Audio Cache moved to the settings in plain words (the More sheet,
            the Display dialog): src/components/settings/SavedAudioSetting.tsx. */}
        {/* Smart Playlists moved to the Library's Explore (batch 3). */}
        </div>
        <HowWeCount id="you" className="hd-how-we-count-panel self-start w98-raised-dark bg-raised-surface px-2 py-1">
          <p>Everything on this tab is kept in this browser only. None of it is sent anywhere.</p>
          <p>
            Listened is time actually heard, the screen locked included. A show counts once you&apos;ve heard a minute of
            it, and the streak is the days in a row with one.
          </p>
          <p>Time heard with the screen locked before 27 Nov 2026 was not counted, so older totals may run low.</p>
        </HowWeCount>
      </>
    );
  }

  return (
    <>
      {/* \u2500\u2500 The Archive \u2500\u2500
          Composition of the catalog as this browser holds it. For a visitor on
          the shipped seed that is the same for everyone; it is not guaranteed
          to be: reconcile never deletes, so a library seeded before an episode
          was pulled (docs/broken-episodes.md) still counts it, and admin
          imports add rows. Several of these were previously framed as personal
          statistics, which they never were. */}
      <Window title="The Archive" variant="dark" headingLevel={2}>
        <div className="p-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <HeroStat
              label="Episodes"
              value={stats.total.toLocaleString()}
              sub={`${stats.uniqueGuests.toLocaleString()} ${stats.uniqueGuests === 1 ? 'guest' : 'guests'}`}
              color="text-desktop-gray"
            />
            <HeroStat
              label="Runtime"
              value={`${libraryHours.toFixed(0)}h`}
              sub={`\u2248 ${Math.round(stats.librarySeconds / 86_400).toLocaleString()} days of audio`}
              color="text-signal-blue"
            />
            <HeroStat
              label="Notable"
              value={stats.notableCount.toLocaleString()}
              sub={stats.notableCount === 1 ? "iconic episode" : "iconic episodes"}
              color="text-yellow-400"
            />
            <HeroStat
              label="Series"
              value={stats.seriesCount.toLocaleString()}
              sub={stats.seriesCount === 1 ? "multi-part set" : "multi-part sets"}
              color="text-signal-blue"
            />
          </div>
        </div>
      </Window>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ── Broadcast Log ── Year chart */}
        {stats.years.length > 0 && (
          <Window title="Broadcast Log" variant="dark" headingLevel={2} className="lg:col-span-2">
            <div className="p-3">
              {/* Decade summary */}
              {stats.decades.length > 1 && (
                <div className="flex items-center gap-3 mb-3 overflow-x-auto">
                  {stats.decades.map(([decade, count]) => (
                    <span key={decade} className="text-hd-10 md:text-hd-9 text-bevel-dark whitespace-nowrap flex-shrink-0">
                      <span className="text-desktop-gray">{decade}</span>
                      <span className="text-bevel-dark/85 ml-1">{count.toLocaleString()}</span>
                    </span>
                  ))}
                </div>
              )}

              {stats.undated > 0 && (
                <div className="text-hd-9 text-bevel-dark/85 mb-2" data-undated={stats.undated}>
                  {stats.undated.toLocaleString()} undated {stats.undated === 1 ? "episode is" : "episodes are"} in the total but in no year.
                </div>
              )}

              {/* Year bars */}
              <div className="flex flex-col gap-[3px]">
                {stats.years.map(([year, count], i) => {
                  const pct = (count / maxYearCount) * 100;
                  const yearHours = (stats.yearDurations.get(year) ?? 0) / 3600;
                  return (
                    /* The count used to render *inside* the bar when it was
                       wide enough (white/60 on mid-blue, ~2.3:1) and, when it
                       wasn't, in an extra span appended after the hours column
                       — so short years printed their number far to the right,
                       detached from their bar. One fixed column, always in the
                       same place, outside the fill. */
                    <div key={year} className="flex items-center gap-2 group">
                      <span className="text-hd-11 md:text-hd-9 text-desert-amber tabular-nums w-[36px] md:w-[32px] text-right">
                        {year}
                      </span>
                      <div className="flex-1 h-[18px] md:h-[14px] w98-inset-dark bg-inset-well overflow-hidden">
                        <div
                          className="h-full animate-bar-grow"
                          style={{
                            width: `${pct}%`,
                            "--i": i,
                            background: `linear-gradient(90deg, var(--hd-chart-coast) 0%, ${pct > 60 ? "var(--hd-chart-coast-hot)" : "var(--hd-chart-coast)"} 100%)`,
                          } as React.CSSProperties}
                        />
                      </div>
                      <span className="text-hd-9 text-desktop-gray tabular-nums w-[36px] text-right">
                        {count}
                      </span>
                      <span className="text-hd-9 text-bevel-dark/85 tabular-nums w-[40px] text-right">
                        {yearHours.toFixed(0)}h
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Window>
        )}

        {/* ── Program Guide ── Show types */}
        <Window title="Program Guide" variant="dark" headingLevel={2}>
          <div className="p-3 flex flex-col gap-3">
            {/* Stacked bar */}
            <div className="h-[20px] w98-inset-dark bg-inset-well overflow-hidden flex">
              {(
                [
                  ["coast", "var(--hd-chart-coast)"],
                  ["dreamland", "var(--hd-chart-dreamland)"],
                  ["special", "var(--hd-chart-special)"],
                  ["unknown", "var(--hd-edge-lit)"],
                ] as const
              ).map(([key, color]) => {
                const count = stats.showCounts.get(key) ?? 0;
                if (count === 0) return null;
                const pct = (count / stats.total) * 100;
                return (
                  <div
                    key={key}
                    className="h-full relative group"
                    style={{ width: `${pct}%`, background: color }}
                    title={`${key}: ${count}`}
                  >
                    {pct > 8 && (
                      <span className="absolute inset-0 flex items-center justify-center text-hd-7 text-white">
                        {Math.round(pct)}%
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="grid grid-cols-2 gap-2">
              {([
                ["coast", "Coast to Coast AM", "bg-title-bar-blue"],
                ["dreamland", "Dreamland", "bg-green-800"],
                ["special", "Specials", "bg-amber-800"],
                ["unknown", "Uncategorized", "bg-[color:var(--hd-edge-lit)]"],
              ] as const).map(([key, label, bg]) => {
                const count = stats.showCounts.get(key) ?? 0;
                // A kind with no shows is not in the guide ("Uncategorized 0").
                if (count === 0) return null;
                return (
                  <div key={key} className="flex items-center gap-2">
                    <span className={cn("w-[8px] h-[8px] flex-shrink-0", bg)} />
                    <span className="text-hd-9 text-desktop-gray flex-1 truncate">{label}</span>
                    <span className="text-hd-9 text-bevel-dark tabular-nums">{count.toLocaleString()}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Window>

        {/* ── Subject Breakdown ── Category chart */}
        {stats.topCategories.length > 0 && (
          <Window title="Subject Breakdown" variant="dark" headingLevel={2}>
            <div className="p-3">
              <div className="flex flex-col gap-[3px]">
                {stats.topCategories.map(([cat, count], i) => {
                  const pct = (count / stats.maxCategoryCount) * 100;
                  return (
                    <div key={cat} className="flex items-center gap-2 group">
                      <span className="text-hd-10 md:text-hd-9 text-desktop-gray truncate w-[80px] md:w-[120px] flex-shrink-0 text-right">
                        {cat}
                      </span>
                      <div className="flex-1 h-[12px] w98-inset-dark bg-inset-well overflow-hidden">
                        <div
                          className="h-full bg-desert-amber/40 animate-bar-grow"
                          style={{
                            width: `${pct}%`,
                            "--i": i,
                          } as React.CSSProperties}
                        />
                      </div>
                      <span className="text-hd-micro text-bevel-dark tabular-nums w-[28px] text-right">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Window>
        )}

        {/* ── Most-Featured Guests ──
            Catalog composition: who appears most across the archive. It was
            titled "Frequent Callers", which reads as a record of who *you* have
            listened to; it never was. */}
        {stats.topGuests.length > 0 && (
          <Window title="Most-Featured Guests" variant="dark" headingLevel={2}>
            <div className="p-3">
              <div className="flex flex-col gap-[3px]">
                {stats.topGuests.map(([guest, count], i) => (
                  <div key={guest} className="flex items-center gap-2 group">
                    <span className="text-hd-micro text-bevel-dark tabular-nums w-[14px] text-right">
                      {i + 1}
                    </span>
                    <span className="text-hd-11 md:text-hd-10 text-desktop-gray truncate w-[100px] md:w-[140px] flex-shrink-0">
                      {guest}
                    </span>
                    <div className="flex-1 h-[10px] w98-inset-dark bg-inset-well overflow-hidden">
                      <div
                        className="h-full bg-static-green/40 animate-bar-grow"
                        style={{
                          width: `${(count / stats.maxGuestCount) * 100}%`,
                          "--i": i,
                        } as React.CSSProperties}
                      />
                    </div>
                    <span className="text-hd-micro text-bevel-dark tabular-nums w-[24px] text-right">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Window>
        )}

        {/* ── Community Top 20 ── Leaderboard */}
        <WidgetErrorBoundary name="Community Leaderboard">
          <CommunityLeaderboard />
        </WidgetErrorBoundary>
        {/* ── Playback Failures ── Admin only. Server-side, unlike everything
            else on this page: which shows fail to start is a fact about the
            catalog, not about this browser's listening. */}
        {isAdmin && <PlaybackFailures />}

        {/* ── Flagged Episodes ── Admin only */}
        {isAdmin && stats.flaggedEpisodes.length > 0 && (
          <Window title={`Flagged Episodes \u00B7 ${stats.flaggedEpisodes.length}`} variant="dark" headingLevel={2}>
            <div className="p-3 flex flex-col gap-[3px] max-h-[200px] overflow-auto overscroll-contain">
              {stats.flaggedEpisodes.map((ep) => (
                <button
                  key={ep.id}
                  onClick={() => {
                    // The layout hears play-episode on every route, so play
                    // first and then show it in the library — no timer waiting
                    // for the page to mount (HD-013).
                    emit("play-episode", ep);
                    openLibrary({ scroll: "current" });
                  }}
                  className="flex items-center gap-2 text-left px-2 py-1.5 w98-raised-dark bg-card-surface cursor-pointer hover:bg-title-bar-blue/15 transition-colors-fast"
                >
                  <span className="text-hd-9 text-red-400">⚑</span>
                  <ShowTitle title={episodeTitle(ep)} wrapperClassName="flex-1" className="text-hd-10 text-desktop-gray" />
                  <span className="text-hd-micro text-bevel-dark tabular-nums flex-shrink-0">
                    {ep.airDate ? formatAirDate(ep.airDate) : ""}
                  </span>
                </button>
              ))}
            </div>
          </Window>
        )}

      </div>
      {/* The Topic Index moved to the Library's Explore (UI plan push 6,
          batch 3): src/components/library/TopicIndex.tsx. */}
      <HowWeCount id="archive" className="hd-how-we-count-panel self-start w98-raised-dark bg-raised-surface px-2 py-1">
        <p>
          The Archive, the Broadcast Log, the Program Guide, subjects and guests count the shows in this browser&apos;s
          library: the whole catalog, plus anything you added.
        </p>
        <p>Community Top 20 is everyone&apos;s plays, all time.</p>
      </HowWeCount>
    </>
  );
}

function HeroStat({ label, value, sub, color, className, onClick, title }: {
  label: string;
  value: string;
  sub: string;
  color: string;
  className?: string;
  /** A drill-down: the tile becomes a button. */
  onClick?: () => void;
  title?: string;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick, title } : {})}
      data-stat={label}
      className={cn(
        "flex flex-col items-center p-2.5 md:p-2 w98-inset-dark bg-inset-well gap-0.5",
        onClick && "cursor-pointer hover:bg-title-bar-blue/15",
        className,
      )}
    >
      <div className={cn("text-hd-18 md:text-hd-16 font-bold tabular-nums", color)}>
        {value}
      </div>
      <div className="text-hd-micro text-bevel-dark uppercase tracking-wider">
        {label}
      </div>
      {/* The hint under each number: caption on a phone, never the legacy
          hd-8 alias or the /85 tier (type.css, 2026-12-21). */}
      <div className="text-hd-caption md:text-hd-micro text-bevel-dark max-w-full text-center leading-snug text-balance">
        {sub}
      </div>
    </Tag>
  );
}
