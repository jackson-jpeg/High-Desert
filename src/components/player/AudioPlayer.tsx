"use client";

import { useState, useEffect, useCallback } from "react";
import { usePlayerStore } from "@/stores/player-store";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useSwipeDown } from "@/hooks/useSwipeDown";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { lockScroll, unlockScroll } from "@/lib/utils/scroll-lock";
import { Oscilloscope } from "./Oscilloscope";
import { PlaybackControls } from "./PlaybackControls";
import { NowPlaying } from "./NowPlaying";
import { CassetteTape } from "./CassetteTape";
import { QueuePanel } from "./QueuePanel";
import { cn } from "@/lib/utils/cn";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { useOpenLibraryIntent } from "@/hooks/useOpenLibraryIntent";
import { useLoadingHint } from "@/hooks/useLoadingHint";
import { Button } from "@/components/win98";
import { formatTime, formatAirDate } from "@/lib/utils/format";
import { PositionTime, SeekRange, ProgressFill, BufferedFill } from "./PositionReadouts";
import { emit, useHdEvent } from "@/lib/events";
import { MirrorBadge } from "./MirrorBadge";
import { ShareMomentButton } from "@/components/share/ShareMomentButton";
import { episodeTitle } from "@/lib/library/display-title";
import { shownGuest } from "@/lib/library/guest";
import { ShowKicker } from "@/components/library/ShowTitle";
import { splitShowTitle } from "@/lib/live/format";
import { retryWithPlaySurface } from "@/audio/play-surface";
import { useLook } from "@/hooks/useLook";
import { PlayerEmptyState } from "./PlayerEmptyState";
import { ProcessingSwitches } from "./ProcessingSwitches";
import { isIOSDevice } from "@/lib/utils/platform";

// Win98's Winamp window (docs/looks.md).
import { WinampPlayer } from "@/components/looks/win98/WinampPlayer";

interface AudioPlayerProps {
  className?: string;
}

export function AudioPlayer({ className }: AudioPlayerProps) {
  const { togglePlay, seek, stopPlayback, playNext, playPrevious } = useAudioPlayer();
  const currentEpisode = usePlayerStore((s) => s.currentEpisode);
  const playing = usePlayerStore((s) => s.playing);
  const mini = usePlayerStore((s) => s.mini);
  const error = usePlayerStore((s) => s.error);
  const rawBuffering = usePlayerStore((s) => s.buffering);
  const loadState = usePlayerStore((s) => s.loadState);
  // The ⧗ glyph should appear the instant a load starts, not when the element
  // eventually gets round to firing `waiting`.
  const buffering = rawBuffering || loadState === "loading";
  const loadingHint = useLoadingHint();
  const toggleMini = usePlayerStore((s) => s.toggleMini);
  const clearError = usePlayerStore((s) => s.setError);
  const queueLength = usePlayerStore((s) => s.queue.length);
  const nextEpisode = usePlayerStore((s) => {
    const nextIdx = s.queueIndex + 1;
    return nextIdx < s.queue.length ? s.queue[nextIdx] : null;
  });
  // `position` is deliberately NOT selected here — see PositionReadouts.tsx.
  // Handlers that need it read it at click time.
  const duration = usePlayerStore((s) => s.duration);
  const hasPrev = usePlayerStore((s) => s.queueIndex > 0);
  const hasNext = usePlayerStore((s) => {
    if (s.repeat === "one" || s.repeat === "all" || s.shuffle) return s.queue.length > 0;
    return s.queueIndex + 1 < s.queue.length;
  });
  const [showQueue, setShowQueue] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [ultraMini, setUltraMini] = useState(false);
  const isMobile = useIsMobile();
  const openLibrary = useOpenLibraryIntent();
  const collapseMobilePlayer = useCallback(() => setMobileExpanded(false), []);
  // The expanded phone player covers the whole screen, so it is a modal
  // dialog: the shared trap moves focus in, keeps Tab inside, collapses on
  // Escape and hands focus back to the mini player (HD-022).
  const { ref: mobileExpandedRef, onKeyDown: mobileTrapKeyDown } = useFocusTrap({
    active: isMobile && mobileExpanded,
    onEscape: collapseMobilePlayer,
  });
  const { swipeHandlers: mobilePlayerSwipe } = useSwipeDown({
    onDismiss: collapseMobilePlayer,
    targetRef: mobileExpandedRef,
    threshold: 80,
  });

  // Lock body scroll when mobile player is expanded
  useEffect(() => {
    if (!mobileExpanded) return;
    lockScroll();
    return () => unlockScroll();
  }, [mobileExpanded]);

  // Listen for double-click on status bar now-playing to toggle ultra-mini
  useHdEvent("toggle-ultra-mini", () => setUltraMini((prev) => !prev));
  const look = useLook();

  // Nothing loaded: what is on the station, and one tap to tune in.
  if (!currentEpisode) return <PlayerEmptyState />;

  // Win98 look on a desktop: the same controls, drawn as Winamp. A phone in
  // Win98 has the phone's player, in Win98's colours (look-win98.css; the
  // lead for Jackson, 2026-12-21: one phone structure for both looks).
  if (look === "win98" && !isMobile) {
    return <WinampPlayer controls={{ togglePlay, seek, stopPlayback, playNext, playPrevious }} className={className} />;
  }

  const handleRetry = () => {
    clearError(null);
    if (currentEpisode) {
      retryWithPlaySurface(() => emit("play-episode", currentEpisode));
    }
  };

  // One message per failure: while PlaybackErrorDialog is up (loadState
  // "failed"), the banner stays down (2026-10-01).
  const errorBanner = error && loadState !== "failed" && (
    <div
      data-testid="player-error-banner"
      className="flex items-center justify-between px-3 py-1.5 bg-red-900/30 border-b border-red-400/20"
    >
      <span className="text-hd-13 md:text-hd-11 text-red-400 break-words min-w-0">{error}</span>
      <div className="flex items-center gap-2 ml-2">
        <button
          onClick={handleRetry}
          className="text-hd-13 md:text-hd-11 text-desert-amber/85 hover:text-desert-amber active:text-desert-amber cursor-pointer min-h-touch md:min-h-0 px-2"
        >
          Retry
        </button>
        <button
          onClick={() => clearError(null)}
          className="text-hd-13 md:text-hd-11 text-red-400/85 hover:text-red-400 active:text-red-400 cursor-pointer min-h-touch md:min-h-0 px-2"
        >
          Dismiss
        </button>
      </div>
    </div>
  );

  // ─── Mobile expanded overlay ───
  if (isMobile && mobileExpanded) {
    // Client only: the expanded sheet never renders on the server.
    const ios = isIOSDevice();
    return (
      <div
        ref={mobileExpandedRef}
        role="dialog"
        aria-modal="true"
        aria-label="Now playing"
        // It sits inside the phone player's layer, under the tab bar: its
        // foot stops above the bar, or the bar covers the last row.
        data-player="mobile-expanded"
        tabIndex={-1}
        onKeyDown={mobileTrapKeyDown}
        className="outline-none fixed inset-0 z-50 bg-midnight flex flex-col pt-[var(--safe-top)] pb-[calc(var(--hd-phone-bar)+var(--safe-bottom))]">
        {errorBanner}

        {/* Drag handle for swipe-down-to-dismiss */}
        <div
          className="flex justify-center pt-3 pb-1"
          {...mobilePlayerSwipe}
        >
          <div className="w-10 h-[4px] rounded-full bg-white/12" />
        </div>

        {/* Header: collapse + queue */}
        <div className="flex items-center justify-between px-4 py-1">
          <button
            onClick={() => setMobileExpanded(false)}
            className="text-hd-14 text-bevel-dark active:text-desktop-gray cursor-pointer min-h-touch min-w-touch flex items-center justify-center"
            aria-label="Minimize player"
          >
            {"\u25BC"}
          </button>
          <span className="flex items-center gap-2">
            <span className="text-hd-12 text-bevel-dark/85 tracking-wide uppercase">Now Playing</span>
            <MirrorBadge />
          </span>
          <button
            onClick={() => setShowQueue(!showQueue)}
            className={cn(
              "text-hd-12 cursor-pointer min-h-touch px-3 flex items-center gap-1 transition-colors-fast",
              showQueue ? "text-desert-amber" : "text-bevel-dark active:text-desktop-gray",
            )}
            aria-expanded={showQueue}
            aria-label={showQueue ? "Hide queue" : "Show queue"}
          >
            Queue
            {queueLength > 0 && (
              <span className="text-hd-12 tabular-nums">({queueLength})</span>
            )}
          </button>
        </div>

        {showQueue ? (
          /* Queue panel takes full space */
          <div className="flex-1 overflow-auto overscroll-contain">
            <QueuePanel />
          </div>
        ) : (
          /* Player content. It scrolls, and centres only while it fits
             (justify-center-safe): centred and taller than the screen, its
             top and bottom were cut off with no way to reach them, the
             sleep timer's row among them (2026-12-22, "What happened to
             sleep timer feature on playback!?"). */
          <div data-testid="mobile-player-body" className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col justify-center-safe px-6 py-3 gap-6">
            {/* Oscilloscope: shorter on a short screen, so the controls fit.
                Not on an iPhone or iPad: Safari drew it as a black box with a
                flat line while the show played (Jackson's iPhone,
                2026-12-22); the room goes to the controls. */}
            {!ios && <Oscilloscope className="w-full h-[min(200px,22dvh)] shrink-0 rounded" />}

            {/* Now Playing metadata */}
            <div className="text-center px-4">
              <ShowKicker title={episodeTitle(currentEpisode)} className="mb-1" />
              <div data-show-episode="" className="text-hd-18 text-desktop-gray font-bold leading-snug line-clamp-2" title={episodeTitle(currentEpisode)}>
                {splitShowTitle(episodeTitle(currentEpisode)).episode}
              </div>
              {shownGuest(currentEpisode) && (
                <div className="text-hd-14 text-static-green/85 truncate mt-2">
                  {shownGuest(currentEpisode)}
                </div>
              )}
              {currentEpisode.airDate && (
                <div className="text-hd-13 text-bevel-dark/85 mt-1 font-mono tabular-nums tracking-wide">
                  {formatAirDate(currentEpisode.airDate)}
                </div>
              )}
              {(loadingHint || rawBuffering) && (
                <div className="text-hd-caption text-desert-amber/85 mt-2 animate-pulse">
                  {loadingHint ?? "Buffering..."}
                </div>
              )}
            </div>

            {/* Seek bar — custom styled */}
            <div className="flex items-center gap-3 text-hd-13 text-bevel-dark font-mono">
              <PositionTime className="w-[48px] text-right tabular-nums text-bevel-dark/85" />
              <div className="flex-1 relative">
                {/* How much is actually downloaded. Real progress beats an
                    indefinite spinner: a slow load that is visibly moving
                    reads as slow, not broken. */}
                <BufferedFill duration={duration} />
                <SeekRange
                  duration={duration}
                  onSeek={seek}
                  // A 44 px tall input: the track stays 4 px, centred, and
                  // the whole height takes the thumb (2026-12-21: 12 px).
                  className="w-full h-[44px] w98-range-dark cursor-pointer relative"
                />
              </div>
              <span className="w-[48px] tabular-nums text-bevel-dark/85">{formatTime(duration)}</span>
            </div>

            {/* Transport buttons — larger hit areas */}
            <div className="flex items-center justify-center gap-3">
              <Button variant="dark" size="sm" onClick={playPrevious} disabled={!hasPrev} aria-label="Previous track" className="min-w-[48px] min-h-[48px]">
                |&laquo;
              </Button>
              <Button variant="dark" size="sm" onClick={() => seek(usePlayerStore.getState().position - 15)} aria-label="Seek back 15 seconds" className="min-w-[48px] min-h-[48px]">
                -15
              </Button>
              <Button variant="dark" onClick={togglePlay} aria-label={buffering ? "Buffering" : playing ? "Pause" : "Play"} className="min-w-[56px] min-h-[56px] text-hd-16">
                {buffering ? "\u29D7" : playing ? "\u275A\u275A" : "\u25B6"}
              </Button>
              <Button variant="dark" size="sm" onClick={() => seek(usePlayerStore.getState().position + 30)} aria-label="Seek forward 30 seconds" className="min-w-[48px] min-h-[48px]">
                +30
              </Button>
              <Button variant="dark" size="sm" onClick={playNext} disabled={!hasNext} aria-label="Next track" className="min-w-[48px] min-h-[48px]">
                &raquo;|
              </Button>
            </div>

            {/* Shuffle, repeat, speed and the sleep timer, right under the
                transport: at the foot of the sheet, under Level, they fell
                off the bottom of a phone (2026-12-21 to 12-22). */}
            <PlaybackControls
              onTogglePlay={togglePlay}
              onSeek={seek}
              onStop={stopPlayback}
              onPrevious={playPrevious}
              onNext={playNext}
              mobileVolumeOnly
            />

            <div className="flex justify-center gap-2">
              <ShareMomentButton className="text-hd-13 text-bevel-dark active:text-desktop-gray min-h-touch px-3 cursor-pointer" />
              {/* Where the floating "now playing" dot over the list used to
                  take you (2026-12-21: nothing floats over a phone's list). */}
              <button
                type="button"
                data-testid="player-find-in-library"
                onClick={() => {
                  setMobileExpanded(false);
                  openLibrary({ scroll: "current" });
                }}
                className="text-hd-13 text-bevel-dark active:text-desktop-gray min-h-touch px-3 cursor-pointer"
              >
                Find in Library
              </button>
            </div>

            {/* The page's own look (2026-12-21): a Win98 phone got the
                Night switch's classes, which only Night styles, and its
                Level read "LevelEvens out quiet guests..." as one line. */}
            {/* Not on an iPhone or iPad, where Level cannot run: a greyed
                switch over "Not on iPhone or iPad yet" was a broken button
                (2026-12-22). */}
            {!ios && <ProcessingSwitches look={look} layout="rows" />}

          </div>
        )}
      </div>
    );
  }

  // ─── Mobile mini player ───
  if (isMobile && mini) {
    return (
      <div data-player="mobile-mini" className={cn("glass-medium glass-promote relative", playing && "glass-glow-amber", className)}>
        {/* Full-width progress bar at top — thin amber gradient */}
        {duration > 0 && (
          <div className="absolute top-0 left-0 right-0 h-[3px]">
            <ProgressFill
              duration={duration}
              className="h-full transition-[width] duration-300"
              style={{
                background: "linear-gradient(90deg, rgba(212,168,67,0.7), rgba(100,200,100,0.9))",
              }}
            />
          </div>
        )}
        {errorBanner}
        {/* Swipe-up affordance chevron */}
        <div className="flex justify-center pt-1">
          {/* A drag-affordance chevron, not text; hidden from assistive technology. */}
          {/* eslint-disable-next-line hd/text-opacity-floor */}
          <span className="text-hd-9 text-white/15 leading-none" aria-hidden="true">{"\u25B2"}</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1 pb-1.5">
          {/* Tap to expand */}
          <button
            onClick={() => setMobileExpanded(true)}
            className="flex-1 min-w-0 text-left cursor-pointer active:bg-title-bar-blue/10 py-0.5 px-0.5"
            aria-label="Expand player"
          >
            <NowPlaying className="pointer-events-none" />
          </button>
          <MirrorBadge />
          {/* Play/Pause */}
          <Button variant="dark" size="sm" onClick={togglePlay} aria-label={buffering ? "Buffering" : playing ? "Pause" : "Play"} className="min-w-touch min-h-touch">
            {buffering ? "\u29D7" : playing ? "\u275A\u275A" : "\u25B6"}
          </Button>
          {/* Next */}
          <Button variant="dark" size="sm" onClick={playNext} disabled={!hasNext} aria-label="Next track" className="min-w-touch min-h-touch">
            {"\u00BB|"}
          </Button>
        </div>
      </div>
    );
  }

  // ─── Desktop ultra-mini taskbar player ───
  if (!isMobile && mini && ultraMini) {
    // The error banner was rendered in every other layout but this one, so an
    // error while collapsed to the taskbar was completely invisible. It doesn't
    // fit in 28px, so surface it by expanding — the banner is the whole point.
    if (error) {
      return (
        <div className={cn("w98-raised-dark bg-raised-surface relative", className)}>
          {errorBanner}
        </div>
      );
    }
    return (
      <div
        data-player="ultra-mini"
        className={cn("w98-raised-dark bg-raised-surface h-[28px] flex items-center gap-2 px-2 relative", className)}
        onDoubleClick={() => setUltraMini(false)}
      >
        {/* Ultra-compact seek bar behind content */}
        {duration > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-[2px]">
            <ProgressFill duration={duration} className="h-full bg-desert-amber/50 transition-[width] duration-300" />
          </div>
        )}
        {/* Cassette icon + title */}
        <CassetteTape className="flex-shrink-0" />
        <span className="text-hd-10 text-desktop-gray/85 truncate flex-1 min-w-0">
          {episodeTitle(currentEpisode)}
        </span>
        {/* Compact seek */}
        <SeekRange
          duration={duration}
          onSeek={seek}
          className="w-[80px] h-[2px] w98-range-dark cursor-pointer flex-shrink-0"
          ariaLabel="Seek"
        />
        {/* Play/pause */}
        <Button variant="dark" size="sm" onClick={togglePlay} className="h-[22px] px-1.5 text-hd-10" aria-label={buffering ? "Buffering" : playing ? "Pause" : "Play"}>
          {buffering ? "\u29D7" : playing ? "\u275A\u275A" : "\u25B6"}
        </Button>
        {/* Next */}
        <Button variant="dark" size="sm" onClick={playNext} disabled={!hasNext} className="h-[22px] px-1.5 text-hd-10" aria-label="Next">
          {"\u00BB|"}
        </Button>
        {/* Expand */}
        <button onClick={() => setUltraMini(false)} className="text-hd-10 text-bevel-dark hover:text-desktop-gray cursor-pointer flex-shrink-0" aria-label="Expand">{"\u25B2"}</button>
      </div>
    );
  }

  // ─── Desktop mini player ───
  if (mini) {
    return (
      <div data-player="mini" className={cn("w98-raised-dark bg-raised-surface relative", className)}>
        {/* Mini progress bar at top */}
        {duration > 0 && (
          <div className="absolute top-0 left-0 right-0 h-[2px]">
            <ProgressFill
              duration={duration}
              className="h-full bg-desert-amber/40 transition-[width] duration-300"
            />
          </div>
        )}
        {errorBanner}
        <div className="flex items-center gap-3 px-3 py-2">
          <Oscilloscope className="w-[72px] h-[32px] rounded-sm flex-shrink-0" />
          <NowPlaying className="flex-1 min-w-0" />
          {nextEpisode && !showQueue && (
            <div className="hidden lg:flex items-center gap-1 text-hd-10 text-bevel-dark/85 flex-shrink-0 max-w-[160px] truncate" title={`Up next: ${episodeTitle(nextEpisode)}`}>
              <span className="flex-shrink-0">Next:</span>
              <span className="truncate">{episodeTitle(nextEpisode)}</span>
            </div>
          )}
          <PlaybackControls
            onTogglePlay={togglePlay}
            onSeek={seek}
            onStop={stopPlayback}
            onPrevious={playPrevious}
            onNext={playNext}
            className="flex-shrink-0 w-[340px]"
          />
          <ProcessingSwitches look="night" layout="strip" className="hd-dsp-compact flex-shrink-0" />
          <ShareMomentButton className="text-hd-11 text-bevel-dark hover:text-desktop-gray cursor-pointer ml-1 px-1.5 py-0.5 whitespace-nowrap" label="Share moment" />
          <button
            onClick={() => setShowQueue(!showQueue)}
            className={cn(
              "text-hd-11 cursor-pointer ml-1 px-1.5 py-0.5 transition-colors-fast",
              showQueue
                ? "text-desert-amber bg-desert-amber/10 w98-inset-dark"
                : "text-bevel-dark hover:text-desktop-gray",
            )}
            title="Queue"
            aria-expanded={showQueue}
            aria-label={showQueue ? "Hide queue" : "Show queue"}
          >
            {"\u2630"}
            {queueLength > 0 && (
              <span className="text-hd-10 ml-0.5 tabular-nums">{queueLength}</span>
            )}
          </button>
          <button
            onClick={toggleMini}
            className="text-hd-11 text-bevel-dark hover:text-desktop-gray cursor-pointer ml-1"
            title="Expand player"
            aria-label="Expand player"
          >
            {"\u25B2"}
          </button>
        </div>
        {showQueue && <QueuePanel />}
      </div>
    );
  }

  // ─── Desktop expanded player ───
  return (
    <div
      data-player="expanded"
      className={cn(
        "w98-raised-dark bg-raised-surface flex flex-col max-h-[60vh] overflow-auto",
        className,
      )}
    >
      {errorBanner}
      <div className="p-3 pb-4 flex flex-col gap-3">
        <div className="flex items-start justify-between">
          <NowPlaying expanded />
          <div className="flex items-center gap-2">
            <ShareMomentButton className="text-hd-11 text-bevel-dark hover:text-desktop-gray cursor-pointer px-1.5 py-0.5 whitespace-nowrap" />
            <button
              onClick={() => setShowQueue(!showQueue)}
              className={cn(
                "text-hd-11 cursor-pointer px-1.5 py-0.5 transition-colors-fast",
                showQueue
                  ? "text-desert-amber bg-desert-amber/10 w98-inset-dark"
                  : "text-bevel-dark hover:text-desktop-gray",
              )}
              title="Queue"
              aria-expanded={showQueue}
              aria-label={showQueue ? "Hide queue" : "Show queue"}
            >
              {"\u2630"}
              {queueLength > 0 && (
                <span className="text-hd-10 ml-0.5 tabular-nums">{queueLength}</span>
              )}
            </button>
            <button
              onClick={toggleMini}
              className="text-hd-11 text-bevel-dark hover:text-desktop-gray cursor-pointer"
              title="Minimize player"
              aria-label="Minimize player"
            >
              {"\u25BC"}
            </button>
          </div>
        </div>
        <Oscilloscope className="w-full h-[200px] rounded-sm" />
        <PlaybackControls
          onTogglePlay={togglePlay}
          onSeek={seek}
          onStop={stopPlayback}
          onPrevious={playPrevious}
          onNext={playNext}
        />
        <ProcessingSwitches look="night" layout="strip" />
      </div>
      {showQueue && <QueuePanel />}
    </div>
  );
}
