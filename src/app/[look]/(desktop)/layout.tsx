"use client";

import { markSeedSettled } from "@/hooks/useConfirmedEmpty";
import { useEffect, useState } from "react";
import { useAppPathname } from "@/hooks/useAppPathname";
import { useTimedLiveQuery } from "@/hooks/useTimedLiveQuery";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { AudioPlayer } from "@/components/player/AudioPlayer";
import { PlaybackErrorDialog } from "@/components/player/PlaybackErrorDialog";
import { OutageDialog } from "@/components/player/OutageDialog";
import { useOutageMonitor } from "@/hooks/useOutageMonitor";
import { installBrowserLiveStation } from "@/services/live/browser-station";
import { installStaleTab } from "@/services/build/stale-tab";
import { resumeStationAfterReload } from "@/audio/live-controller";
import { funnelDecided, noteFunnelRevisit, startFunnel } from "@/services/stats/funnel-client";
import { admitRequestedStart } from "@/audio/outage-gate";
import { UnavailableEpisodeDialog } from "@/components/player/UnavailableEpisodeDialog";
import { isRemovedFromCatalog } from "@/lib/library/removed-episodes";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { usePlayerStore } from "@/stores/player-store";
import { useLiveStore } from "@/stores/live-store";
import { positionOf } from "@/stores/progress-store";
import { progressReady, startProgressSync } from "@/services/episodes/progress";
import { startProcessing } from "@/audio/processing";
import { useAdminStore } from "@/stores/admin-store";
import { db, getPreference, setPreference } from "@/db";
import type { Episode } from "@/db/schema";
import { getCachedAudio, cacheAudioBlob } from "@/audio/cache";
import { seedLibraryIfEmpty, reconcileLibrary } from "@/db/seed";
import { startMoveToBare } from "@/services/origin-move/www-side";
import { refreshCatalogFlags, refreshCatalogCategories } from "@/db/catalog-flags";
import { healDoubledLibrary } from "@/db/heal";
import { DBErrorBoundary } from "@/components/DBErrorBoundary";
import { MilestoneDialog } from "@/components/desktop/MilestoneDialog";
import { playStartupSound } from "@/audio/startup-sound";
import { createScanPreview } from "@/audio/scan-preview";
import { dialOwnsKeys } from "@/hooks/useRadioDialKeys";
import { beginStart, isCurrentStart, startPositionFor } from "@/audio/play-session";
import { bindPlaySurface } from "@/audio/play-surface";
import { toast } from "@/stores/toast-store";
import { emit, onHdEvent, SW_OFFLINE_FALLBACK } from "@/lib/events";
import { isKeyOwnedByTarget } from "@/lib/utils/key-ownership";
import { knownEpisodeCount } from "@/lib/library/episode-count";
import { useBootScreenGuard } from "@/hooks/useBootScreenGuard";

export default function DesktopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = useAppPathname();
  // The seed (or reconcile) has finished: an empty library is now a real 0.
  const [seedSettled, setSeedSettled] = useState(false);
  const { playEpisode, primeEpisode, togglePlay, seek, playNext, playPrevious } = useAudioPlayer();
  // NOT subscribed: reading position here would re-render the entire desktop
  // shell 4x/second during playback. The keyboard handler reads it on demand.
  const volume = usePlayerStore((s) => s.volume);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const enqueue = usePlayerStore((s) => s.enqueue);
  // Continue listening is now handled by ContinueListening on the library page

  // archive.org's health and the mirror's manifest: outage mode's inputs.
  useOutageMonitor();

  // The live station follows the listener across routes, so it lives here,
  // once, beside the play-episode handler it starts shows through.
  useBootScreenGuard();
  useEffect(() => installBrowserLiveStation(), []);

  // A tab left open for days updates itself to the live build at a natural
  // break, keeping the listener's place (src/services/build/stale-tab.ts).
  // After the station's install: a reload that left it on the air resumes it.
  useEffect(
    () =>
      installStaleTab({
        state: () => {
          const l = useLiveStore.getState();
          const p = usePlayerStore.getState();
          return {
            playing: p.playing || (l.tuned && !l.paused),
            liveTuned: l.tuned,
            livePaused: l.paused,
            livePhase: l.phase,
          };
        },
        resumeStation: () => void resumeStationAfterReload(),
        onChange: (fn) => {
          const offPlayer = usePlayerStore.subscribe((s, prev) => {
            if (s.playing !== prev.playing) fn();
          });
          const offLive = useLiveStore.subscribe((s, prev) => {
            if (s.phase !== prev.phase || s.paused !== prev.paused || s.tuned !== prev.tuned) fn();
          });
          return () => {
            offPlayer();
            offLive();
          };
        },
      }),
    [],
  );

  // The arrival funnel's verdict (docs/funnel.md): an empty library on arrival
  // is a first visit. Read now, not after the idle-deferred seed, so a visit
  // that leaves within a second or two is still counted.
  useEffect(() => {
    // A browser with a verdict: its visit in this look, and its return on a later day.
    if (funnelDecided()) return noteFunnelRevisit();
    db.episodes.count().then((n) => startFunnel(n === 0)).catch(() => {});
  }, []);

  // Restore persisted admin state after mount (not during render — see admin-store),
  // then handle ?viewer URL param (logout only — login requires password)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("viewer")) {
      useAdminStore.getState().logout();
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }
    useAdminStore.getState().hydrate();
  }, []);

  // Restore volume from prefs on mount
  useEffect(() => {
    getPreference("volume").then((v) => {
      if (v) setVolume(parseFloat(v));
    });
  }, [setVolume]);

  // Persist volume changes
  useEffect(() => {
    setPreference("volume", String(volume));
  }, [volume]);

  // Listen for custom play-episode events from library
  useEffect(() => {
    const handler = async (episode: Episode) => {
      // A pulled episode is not queued and not started; playEpisode would
      // refuse it too, this just keeps it out of the queue as well.
      if (isRemovedFromCatalog(episode)) {
        emit("episode-unavailable", episode);
        return;
      }

      // Queued, so manually-played episodes enter the queue — unless
      // archive.org is down and the mirror does not hold this show: refused,
      // with the outage dialog, before it is queued or anything else is
      // touched. Whatever is playing keeps playing.
      if (!admitRequestedStart(episode, enqueue)) return;

      // This is the start. Everything below may await (a metadata fetch, an
      // OPFS read, a file picker), and the listener may pick another show in
      // the meantime; each continuation checks it is still the newest start
      // before going on, and playEpisode checks again (HD-003).
      const start = beginStart();
      // Whatever surface the emitter declared (src/audio/play-surface.ts).
      bindPlaySurface(start);

      // Archive episodes stream directly — no file picker needed
      if (episode.sourceUrl) {
        try {
          await playEpisode(episode, undefined, start);
        } catch (err) {
          console.error("[layout] Failed to play archive episode:", err);
        }
        return;
      }

      // Resolve streaming URL from archiveIdentifier if available
      if (!episode.sourceUrl && episode.archiveIdentifier) {
        try {
          const [identifier, fileName] = episode.archiveIdentifier.includes("/")
            ? [episode.archiveIdentifier.split("/")[0], episode.archiveIdentifier.split("/").slice(1).join("/")]
            : [episode.archiveIdentifier, null];

          if (fileName) {
            // Direct URL construction
            const resolvedUrl = `https://archive.org/download/${identifier}/${encodeURIComponent(fileName)}`;
            episode.sourceUrl = resolvedUrl;
          } else {
            // Fetch metadata to find the best audio file (10s timeout)
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 10000);
            const res = await fetch(`/api/archive/metadata?id=${encodeURIComponent(identifier)}`, { signal: controller.signal });
            clearTimeout(timeout);
            if (!isCurrentStart(start)) return;
            if (res.ok) {
              const data = await res.json();
              const files = data.files as { name: string; format: string }[];
              const best = files.find((f) => f.format === "VBR MP3") || files.find((f) => f.format.includes("MP3")) || files[0];
              if (best) {
                episode.sourceUrl = `https://archive.org/download/${identifier}/${encodeURIComponent(best.name)}`;
              }
            }
          }

          if (episode.sourceUrl) {
            // Persist the resolved URL so we don't have to do this again
            if (episode.id) {
              db.episodes.update(episode.id, { sourceUrl: episode.sourceUrl }).catch((err) => { console.warn("[layout] Failed to persist sourceUrl:", err); });
            }
            await playEpisode(episode, undefined, start);
            return;
          }
        } catch (err) {
          if (!isCurrentStart(start)) return;
          console.error("[layout] Failed to resolve archive URL:", err);
          toast.error("Couldn't reach archive.org. Check your connection.");
        }
      }

      // For local files, check OPFS cache first
      try {
        const cached = await getCachedAudio(episode.fileHash);
        if (!isCurrentStart(start)) return;
        if (cached) {
          await playEpisode(episode, new File([cached], episode.fileName, { type: "audio/mpeg" }), start);
          return;
        }
      } catch {
        // OPFS not available, fall through to file picker
      }
      if (!isCurrentStart(start)) return;

      // Open a file picker as fallback
      try {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "audio/*";

        const file = await new Promise<File | null>((resolve) => {
          input.onchange = () => resolve(input.files?.[0] ?? null);
          const timer = setTimeout(() => resolve(null), 60000);
          input.addEventListener("cancel", () => {
            clearTimeout(timer);
            resolve(null);
          });
          input.click();
        });

        if (file && isCurrentStart(start)) {
          await playEpisode(episode, file, start);
          // Cache to OPFS in background after playback starts
          cacheAudioBlob(episode.fileHash, file).catch((err) => {
            console.warn("[layout] OPFS cache failed:", err);
          });
        }
      } catch (err) {
        console.error("[layout] Failed to play episode:", err);
      }
    };

    return onHdEvent("play-episode", handler);
  }, [playEpisode, enqueue]);

  // Scan preview: brief audio snippet during radio scan. The element, its
  // timers and the never-`src = ""` reset live in src/audio/scan-preview.ts.
  useEffect(() => {
    const preview = createScanPreview();

    const handlePreview = (episode: Episode) => {
      // Don't preview if main player is playing
      if (usePlayerStore.getState().playing) return;
      void preview.start(episode);
    };
    const handlePreviewStop = () => preview.stop();

    // Stop preview when main player starts playing
    const unsubscribe = usePlayerStore.subscribe((state, prev) => {
      if (state.playing && !prev.playing) {
        preview.stop();
      }
    });

    const offPreview = onHdEvent("scan-preview", handlePreview);
    const offPreviewStop = onHdEvent("scan-preview-stop", handlePreviewStop);
    return () => {
      unsubscribe();
      offPreview();
      offPreviewStop();
      preview.stop();
    };
  }, []);

  // Persist last-episode-id and the queue whenever the episode changes
  useEffect(() => {
    return usePlayerStore.subscribe((state, prevState) => {
      if (state.currentEpisode?.id !== prevState.currentEpisode?.id && state.currentEpisode?.id) {
        setPreference("last-episode-id", String(state.currentEpisode.id));
        // No history row here: a change of show is not a listen (restoring
        // the remembered show on a page load is one). Listening History is
        // written by the seconds heard (src/services/episodes/history.ts).
      }
      // Persist queue when it changes
      if (state.queue !== prevState.queue || state.queueIndex !== prevState.queueIndex) {
        const queueIds = state.queue.map((e) => e.id).filter(Boolean);
        setPreference("queue-ids", JSON.stringify(queueIds));
        setPreference("queue-index", String(state.queueIndex));
      }
    });
  }, []);

  // On mount, seed the library if empty. Each step holds the cross-tab "hd-seed"
  // lock (src/db/seed-lock.ts), so two tabs cannot seed or reconcile at once.
  // Otherwise restore any catalog episodes that
  // are missing — a previous dedup bug deleted up to 1,312 of 1,313 for some users.
  // Reconcile only ever ADDS rows that don't exist locally, so user data is untouched.
  // Deferred to idle so a large bulkAdd doesn't compete with first paint.
  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      seedLibraryIfEmpty()
        .then(async (seeded) => {
          // This tab seeded an empty library: a first visit, whatever the
          // count above managed to read. A no-op once there is a verdict.
          if (seeded) startFunnel(true);
          if (seeded || cancelled) return;
          // Before reconcile: a library doubled by two first-visit tabs
          // (HD-009) is merged back to one row per catalog episode, keeping
          // every favourite, rating, play and reference. Exact pairs only —
          // anything else is refused untouched. See src/db/heal.ts.
          await healDoubledLibrary();
          if (cancelled) return;
          const restored = await reconcileLibrary();
          if (restored > 0 && !cancelled) {
            toast.success(`Restored ${restored.toLocaleString()} missing episodes to your library`);
          }
          if (cancelled) return;
          // Catalog flags added after this library was seeded (the curated
          // notable list). Sets one flag on listed rows, never anything else.
          await refreshCatalogFlags();
          if (cancelled) return;
          // Categories given to rows after this library was seeded (the 101
          // community shows). Sets aiCategory where it is empty, nothing else.
          await refreshCatalogCategories();
        })
        .catch((err) => { console.warn("[layout] Seed/reconcile failed:", err); })
        .finally(() => {
          // Tell the library it may now trust an empty table. Seeding is
          // deferred to idle but Dexie's live query resolves immediately, so
          // without this every first-time visitor was shown "No episodes in
          // the library yet… try refreshing" — a failure message, on success.
          markSeedSettled();
          emit("seed-settled");
          if (!cancelled) setSeedSettled(true);
        });
    };

    // requestIdleCallback is missing on older Safari — fall back to a timeout.
    const idle = typeof window.requestIdleCallback === "function";
    const handle = idle
      ? window.requestIdleCallback(run)
      : window.setTimeout(run, 1000);

    return () => {
      cancelled = true;
      if (idle && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(handle);
      } else {
        window.clearTimeout(handle);
      }
    };
  }, []);

  // On www only: carry this origin's library, history and settings to
  // highdesert.space, add-only and verified, never deleting anything here
  // (src/services/origin-move/, docs/sessions/2026-12-01-www-origin.md).
  // After the seed, so the export names every show by its fileHash.
  useEffect(() => {
    if (seedSettled) void startMoveToBare();
  }, [seedSettled]);

  // Service-worker fallback notice.
  //
  // The `offline` and `online` window events are deliberately NOT handled here.
  // <OfflineIndicator> already renders a persistent, aria-live banner for
  // exactly those two events, so firing a toast as well meant going offline
  // produced a banner and a toast saying the same thing at the same moment. A
  // persistent state deserves a persistent indicator, not a transient toast.
  useEffect(() => {
    const onSWMessage = (e: MessageEvent) => {
      if (e.data?.type === SW_OFFLINE_FALLBACK) {
        toast.info("Showing cached content. You may be offline.");
      }
    };
    navigator.serviceWorker?.addEventListener("message", onSWMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onSWMessage);
    };
  }, []);

  // Startup sound on first interaction
  useEffect(() => {
    const handler = () => {
      try {
        playStartupSound();
      } catch {
        // AudioContext may be blocked — not critical
      }
      window.removeEventListener("click", handler);
      window.removeEventListener("keydown", handler);
    };
    window.addEventListener("click", handler, { once: true });
    window.addEventListener("keydown", handler, { once: true });
    return () => {
      window.removeEventListener("click", handler);
      window.removeEventListener("keydown", handler);
    };
  }, []);

  // Keep the in-memory progress mirror equal to the `progress` table, for the
  // life of the page. The player reads start positions from it synchronously.
  useEffect(() => startProgressSync(), []);
  // Level and Clean up: decide availability, read the switches (docs/audio-processing/README.md).
  useEffect(() => startProcessing(), []);

  // On mount, restore queue and silently load last-played episode into player
  useEffect(() => {
    Promise.all([
      getPreference("queue-ids"),
      getPreference("queue-index"),
      getPreference("last-episode-id"),
    ]).then(async ([idsJson, indexStr, lastIdStr]) => {
      // Restore queue
      if (idsJson) {
        try {
          const ids: number[] = JSON.parse(idsJson);
          if (Array.isArray(ids) && ids.length > 0) {
            const episodes = await db.episodes.where("id").anyOf(ids).toArray();
            const byId = new Map(episodes.map((e) => [e.id, e]));
            const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as Episode[];
            if (ordered.length > 0) {
              const idx = parseInt(indexStr ?? "-1", 10);
              usePlayerStore.getState().restoreQueue(
                ordered,
                Math.min(Math.max(idx, -1), ordered.length - 1),
              );
            }
          }
        } catch {
          // Ignore corrupt queue data
        }
      }

      // Silently load last episode into player (no auto-play)
      if (lastIdStr && !usePlayerStore.getState().currentEpisode) {
        const id = parseInt(lastIdStr, 10);
        if (!isNaN(id)) {
          const ep = await db.episodes.get(id);
          // The saved position is in the progress mirror (HD-016); this path
          // is not behind a gesture, so it can wait for the first read.
          await progressReady();
          if (ep && !usePlayerStore.getState().currentEpisode) {
            usePlayerStore.getState().loadEpisode(ep, "");
            // Where ▶ will start (startPositionFor: 0 for a finished show), not
            // the raw saved second, so the readout and the first sound agree.
            usePlayerStore.getState().setPosition(startPositionFor(positionOf(ep.fileHash), ep.duration));
            usePlayerStore.getState().setDuration(ep.duration ?? 0);
            // Point the element at it too. loadEpisode only touches the store,
            // so without this the restored player rendered a live ▶ over an
            // element with no source and the button did nothing at all — the
            // whole reported bug. Deliberately still no auto-play; priming
            // fetches no audio under preload="metadata".
            primeEpisode(ep);
          }
        }
      }
    });
    // primeEpisode is stable (its only dep, getAudio, is []-memoized), so this
    // still runs exactly once on mount.
  }, [primeEpisode]);

  // handleResume/handleDismissContinue removed — ContinueListening handles this

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't intercept when typing in inputs, or when focus is on a control
      // that owns the key itself. Buttons were missing here, so tabbing to any
      // button and pressing Space toggled playback instead of activating it —
      // which broke every button in the app for keyboard users. The guard is
      // shared with the library and radio handlers (HD-011).
      if (isKeyOwnedByTarget(e)) return;

      // The Library's Dial mode has its own keyboard handler, which /library
      // cannot tell.
      if (dialOwnsKeys()) return;

      // Easter egg: Ctrl+Shift+A → Area 51 signal drop
      if (e.code === "KeyA" && e.ctrlKey && e.shiftKey) {
        e.preventDefault();
        emit("easter-egg", "area51");
        return;
      }

      switch (e.code) {
        case "Space":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          seek(usePlayerStore.getState().position - 15);
          break;
        case "ArrowRight":
          e.preventDefault();
          seek(usePlayerStore.getState().position + 30);
          break;
        case "ArrowUp":
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            setVolume(Math.min(1, volume + 0.05));
          }
          break;
        case "ArrowDown":
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            setVolume(Math.max(0, volume - 0.05));
          }
          break;
        case "KeyN":
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            playNext();
          }
          break;
        case "KeyP":
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            playPrevious();
          }
          break;
        case "KeyM":
          if (!e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            usePlayerStore.getState().toggleMute();
          }
          break;
        case "Slash":
          // ? = show shortcuts. `/`, Ctrl/Cmd+F and Q are the library's, and
          // only registered while it is mounted (useLibrarySearchShortcuts):
          // handled here they were preventDefault-ed on every route, which
          // disabled the browser's find on /stats and /scanner (HD-013).
          if (e.shiftKey) {
            e.preventDefault();
            emit("toggle-shortcuts");
          }
          break;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [togglePlay, seek, volume, setVolume, playNext, playPrevious, pathname]);

  // Episode count for the status bar: unknown (not 0) until the seed has
  // settled, or a first visit reads "0 episodes" while it seeds.
  // Timed: "Loading library" turns into Retry if the read never answers.
  const countQ = useTimedLiveQuery(() => db.episodes.count(), []);
  const episodeCount = knownEpisodeCount(countQ.value, seedSettled);

  return (
    <DBErrorBoundary>
      <div data-hydrated="">
      <DesktopShell
        player={
<AudioPlayer />
        }
        episodeCount={episodeCount}
        countTimedOut={countQ.timedOut}
        onRetryCount={countQ.retry}
      >
        {children}
      </DesktopShell>
      <MilestoneDialog />
      {/* Mounted here rather than inside AudioPlayer so a failure is still
          announced on pages that render no player chrome. */}
      <PlaybackErrorDialog />
      <OutageDialog />
      <UnavailableEpisodeDialog />
      </div>
    </DBErrorBoundary>
  );
}
