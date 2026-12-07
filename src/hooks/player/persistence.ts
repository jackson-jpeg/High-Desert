// Where the listener is, kept: the 250 ms position tick, the periodic and
// on-pause position save, and the unload flush (position + the stop beacon).
// Each install runs once, under its own GlobalKey (./globals.ts) — useAudioPlayer
// is mounted twice, and both instances used to write the same row every tick.

import { showTime } from "@/audio/time-map";
import { usePlayerStore } from "@/stores/player-store";
import { useProgressStore } from "@/stores/progress-store";
import { getMediaElement, isBridging } from "@/audio/engine";
import { reportStopBeacon } from "@/services/stats/client";
import { writeProgress } from "@/services/episodes/progress";
import { noteListenTick, breakListenTick, flushListenSeconds } from "@/services/episodes/listen-time";
import { PLAYER_SESSION_ID, flushListenTime } from "./play-session";

/**
 * How often position is written while playing. When position lived on the
 * episode row, every write re-ran the live queries over the whole episodes
 * table (library facets, smart playlists, stats), so at 5 s a three-hour show
 * cost ~2,000 full rebuilds (HD-016). It now goes to the `progress` table,
 * which only progress readers watch; 30 s stays, plus a save on pause, on
 * `visibilitychange` and on `pagehide` — at most 30 s lost on a crash and
 * nothing on any ordinary exit.
 */
export const POSITION_SAVE_MS = 30_000;

/**
 * Write the current episode's position to the `progress` table — never to
 * `db.episodes` (HD-016). Never throws — see the catch.
 */
function savePosition(): void {
  const { position: pos, currentEpisode: ep } = usePlayerStore.getState();
  if (!ep?.id) return;
  void flushListenSeconds(ep);
  writeProgress(ep.fileHash, { playbackPosition: pos, lastPlayedAt: Date.now() })
    // This ran inside a setInterval with no catch: a failed write (quota, a
    // closed database, a blocked upgrade) was an unhandled rejection on every
    // tick for the rest of the show (HD-032).
    .catch((err) => {
      console.warn("[player] Failed to save position:", err);
    });
}

/**
 * Position tracking timer — the store's `position` and the listened-time tick.
 *
 * Driven by a store subscription rather than a `playing` dependency so the
 * effect itself can be mount-once and therefore single-owner. Keyed off
 * `playing` the effect re-ran on every play/pause, which meant the ref count
 * never fell to zero and both hook instances kept a 250ms timer alive.
 */
export function installPositionTimer(): () => void {
  let timer = 0;
  const start = () => {
    if (timer) return;
    timer = window.setInterval(() => {
      const audio = getMediaElement();
      // The live station's bridge is playing between shows: its seconds are
      // nobody's position and nobody's listening time.
      if (audio && !audio.paused && !isBridging()) {
        // The show's second (an edited copy's clock converted, time-map.ts);
        // listening time stays the element's own: it is time heard.
        usePlayerStore.getState().setPosition(showTime(audio));
        noteListenTick(audio.currentTime, performance.now(), audio.playbackRate);
      }
    }, 250);
  };
  const stopTimer = () => {
    window.clearInterval(timer);
    timer = 0;
    breakListenTick();
  };

  if (usePlayerStore.getState().playing) start();
  const unsub = usePlayerStore.subscribe((s, prev) => {
    if (s.playing === prev.playing) return;
    if (s.playing) start();
    else stopTimer();
  });

  return () => {
    unsub();
    stopTimer();
  };
}

/**
 * Persist playback position: every POSITION_SAVE_MS while playing, and at once
 * on pause. Mount-once for the same reason as the position timer — otherwise
 * both instances wrote the same row on every interval.
 */
export function installPositionPersistence(): () => void {
  let interval = 0;
  const start = () => {
    if (interval) return;
    interval = window.setInterval(savePosition, POSITION_SAVE_MS);
  };
  const stopTimer = () => {
    window.clearInterval(interval);
    interval = 0;
  };

  const sync = (playingNow: boolean, epId: number | undefined) => {
    if (playingNow && epId) start();
    else stopTimer();
  };

  const s0 = usePlayerStore.getState();
  sync(s0.playing, s0.currentEpisode?.id);
  const unsub = usePlayerStore.subscribe((s, prev) => {
    if (s.playing === prev.playing && s.currentEpisode?.id === prev.currentEpisode?.id) return;
    // Changed episode: what was heard belongs to the one that was playing.
    if (s.currentEpisode?.id !== prev.currentEpisode?.id) {
      breakListenTick();
      void flushListenSeconds(prev.currentEpisode);
    }
    // Paused (the same episode, no longer playing): save now. With a 30 s
    // interval, waiting for the next tick would lose the pause position to
    // anything that ends the page before then.
    if (
      prev.playing &&
      !s.playing &&
      s.currentEpisode?.id !== undefined &&
      s.currentEpisode.id === prev.currentEpisode?.id
    ) {
      savePosition();
    }
    sync(s.playing, s.currentEpisode?.id);
  });

  return () => {
    unsub();
    stopTimer();
  };
}

/** Flush position + listen time on page unload. */
export function installUnloadFlush(): () => void {
  const flush = () => {
    flushListenTime("unload");
    // The seconds heard since the last 30 s save. On iOS a hidden page may
    // never run again, and what played with the screen locked is counted on
    // the tick that wakes it (listen-time.ts): write it while we can.
    void flushListenSeconds(usePlayerStore.getState().currentEpisode);
    reportStopBeacon(PLAYER_SESSION_ID);
    const { position: pos, currentEpisode: ep } = usePlayerStore.getState();
    if (ep?.id && ep.fileHash && pos > 0) {
      const saved = { playbackPosition: pos, lastPlayedAt: Date.now() };
      // A raw IndexedDB write is invisible to Dexie's live query, and a hidden
      // tab can come back: tell the in-memory mirror directly.
      useProgressStore.getState().patch(ep.fileHash, saved);
      // Dexie can't run in unload, so persist via a direct IDB transaction —
      // into `progress`, keyed by fileHash, like every other position save.
      try {
        const req = indexedDB.open("HighDesertDB");
        req.onsuccess = () => {
          const idb = req.result;
          const tx = idb.transaction("progress", "readwrite");
          const store = tx.objectStore("progress");
          store.put({ fileHash: ep.fileHash, ...saved });
        };
        req.onerror = () => {}; // best-effort — the interval saved within 30s
      } catch {
        // Best-effort — if IDB fails during unload, the interval saved within 30s
      }
    }
  };

  // visibilitychange fires more reliably on iOS than pagehide/beforeunload
  const onVisChange = () => {
    if (document.visibilityState === "hidden") flush();
  };

  window.addEventListener("pagehide", flush);
  window.addEventListener("beforeunload", flush);
  document.addEventListener("visibilitychange", onVisChange);
  return () => {
    window.removeEventListener("pagehide", flush);
    window.removeEventListener("beforeunload", flush);
    document.removeEventListener("visibilitychange", onVisChange);
  };
}
