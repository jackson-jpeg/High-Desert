// The media element's listeners, for useAudioPlayer. Installed once, under the
// "media-events" GlobalKey (./globals.ts) — the hook is mounted twice and two
// `ended` handlers advanced the queue by two.
//
// These listeners are the watchdog's only eyes. For four months they were never
// attached (docs/phantom-failures.md), and the watchdog timed out every load it
// could not see. noteListenersAttached()/noteListenersDetached() bracket the
// install so that armWatchdog() refuses to supervise blind.

import { showDurationOf, showTime, showTimeOf } from "@/audio/time-map";
import { usePlayerStore } from "@/stores/player-store";
import { isBridging, seekEngine } from "@/audio/engine";
import { writeProgress } from "@/services/episodes/progress";
import { communityKey } from "@/lib/utils/community-key";
import { reportFinish } from "@/services/stats/client";
import { checkArchiveHealth } from "@/services/archive/health";
import {
  describeMediaError,
  isWatching,
  noteError,
  noteListenersAttached,
  noteListenersDetached,
  noteProgress,
  noteReady,
  noteSuspectDuration,
  noteUnplayable,
  noteWaiting,
} from "@/audio/playback-watchdog";
import { assessDuration } from "@/audio/duration-sanity";
import { endedEarly } from "@/audio/ended-early";
import { armListen, flushListenTime } from "./play-session";
import { takeLiveEnded } from "@/audio/live-session";

export interface MediaEventActions {
  setPlaying: (p: boolean) => void;
  setDuration: (d: number) => void;
  setError: (e: string | null) => void;
}

export function installMediaEvents(
  audio: HTMLAudioElement,
  { setPlaying, setDuration, setError }: MediaEventActions,
): () => void {
  /**
   * The file is not a broadcast. Stop, and say so.
   *
   * Routed through the watchdog when a load attempt is outstanding so the
   * failure is reported with the same shape as every other one; when it is
   * not (an `ended` that arrives long after the load settled) the load state
   * is set directly, which is what raises PlaybackErrorDialog.
   */
  const failUnplayable = () => {
    audio.pause();
    setPlaying(false);
    if (isWatching()) {
      noteUnplayable(
        "empty-media",
        `ended duration=${Number.isFinite(audio.duration) ? audio.duration.toFixed(3) : String(audio.duration)}`,
      );
    } else {
      usePlayerStore.getState().setLoadState("failed", "empty-media");
    }
  };

  const onEnded = () => {
    // The live station's ID ending between shows (the engine moves on to the
    // quiet itself): not the show, and nothing for the queue.
    if (isBridging()) return;
    // A show that "ended" without ever really starting is the last shape of
    // the reported bug: archive.org serves the file with a clean 206, the
    // element plays a few seconds of nothing and reports itself finished.
    // Advancing the queue here would hide it — the listener would see the
    // next show start and conclude they had mis-clicked. Again.
    const unplayable =
      assessDuration({
        actual: showDurationOf(audio.src, audio.duration),
        expected: usePlayerStore.getState().currentEpisode?.duration ?? null,
        stage: "ended",
      }) !== "ok";

    if (unplayable) {
      flushListenTime("ended");
      failUnplayable();
      return;
    }

    // iOS Safari reports a dropped connection mid-show as `ended` (no error)
    // well short of the end (src/audio/ended-early.ts). That is a source
    // failure: resume on the mirror where the listener was, keep the saved
    // position, and leave the queue alone. The listen is still going, so its
    // time is not flushed.
    const current = usePlayerStore.getState().currentEpisode;
    if (
      current &&
      usePlayerStore.getState().source !== "local" &&
      // In the show's seconds: an edited copy ends where its map says the
      // show is, and a copy that reached its own end is not early.
      endedEarly({
        currentTime: showTime(audio),
        elementDuration: showTimeOf(audio.src, audio.duration),
        catalogDuration: current.duration ?? null,
        hasError: audio.error != null,
      })
    ) {
      const at = showTime(audio);
      armListen(current, audio, at);
      noteError("network-error", `ended-early at=${Math.round(at)} of=${Math.round(current.duration ?? 0)}`);
      void checkArchiveHealth();
      return;
    }

    // Heard to its end ("Most finished" on /stats): a real end, not an empty
    // file and not iOS's early `ended`, both handled above. The station's
    // shows count too. Catalog shows only; nothing about who.
    const finishedKey = current && usePlayerStore.getState().source !== "local" ? communityKey(current) : null;
    if (finishedKey) reportFinish(finishedKey);

    // The live station's show is over: the station decides what comes next
    // (station ID, then the next slot). The queue is left alone, and the
    // listening mark stays — the listener is still listening, to the station.
    if (takeLiveEnded(current)) return;

    flushListenTime("ended");

    const state = usePlayerStore.getState();

    // The show is finished: next time it starts from the top. Without this
    // the saved position sat in the last few seconds, so replaying a finished
    // show ended it again at once and the queue moved on — "the show didn't
    // start" (HD-004). Store first, so neither the pause save nor the pagehide
    // flush can write the old position back over it.
    const finished = state.currentEpisode;
    state.setPosition(0);
    if (finished?.id) {
      // `progress`, not the episode row (HD-016). writeProgress updates the
      // in-memory mirror synchronously, before the pause save can read it.
      writeProgress(finished.fileHash, { playbackPosition: 0 })
        .catch((err) => {
          console.warn("[player] Failed to clear finished position:", err);
        });
    }

    // Repeat one: just replay current track
    if (state.repeat === "one") {
      seekEngine(0);
      audio.play().catch(() => setPlaying(false));
      return;
    }

    const nextEp = state.next();
    if (nextEp) {
      state.playTrack(nextEp);
    } else {
      setPlaying(false);
    }
  };
  const onLoadedMetadata = () => {
    // The station ID's eight seconds are not the show's length.
    if (isBridging()) return;
    setDuration(showDurationOf(audio.src, audio.duration));

    // Advisory. For a VBR rip with no Xing header — most of this catalog —
    // `duration` here is extrapolated from the first frame and browsers
    // correct it later, so this number is a guess. A guess must not be able to
    // stop an episode that plays perfectly well: a false stop costs a listener
    // a show, while letting a genuinely empty file run costs a few seconds
    // before `ended` catches it. `ended` keeps sole authority to fail.
    //
    // Recorded rather than dropped, so the question "how many working shows
    // would the five-second floor have eaten" has an answer from real traffic
    // rather than from argument.
    const ep = usePlayerStore.getState().currentEpisode;
    if (
      assessDuration({
        actual: showDurationOf(audio.src, audio.duration),
        expected: ep?.duration ?? null,
        stage: "metadata",
      }) !== "ok"
    ) {
      noteSuspectDuration(ep ? communityKey(ep) : null, audio.duration);
    }
  };
  const onError = () => {
    // A bridge file that will not play is a quiet gap, not a failed show: the
    // next show still starts on its minute.
    if (isBridging()) return;
    setPlaying(false);
    const code = audio.error?.code;

    // While a load attempt is outstanding the watchdog owns the response:
    // it spends the retry, and only surfaces anything if that also fails.
    // Errors outside a load attempt (mid-playback) still go straight to the
    // banner, which is the right weight for a transient interruption.
    if (isWatching()) {
      // Carry what the element actually said. On Chromium a file with no
      // decodable frames errors here rather than reporting a short duration,
      // so `empty-media-suspected` can never fire on that engine — the
      // `MediaError` message ("DEMUXER_ERROR_COULD_NOT_OPEN: …") is the only
      // thing that distinguishes an empty file from an unreachable one.
      noteError(
        code === 3 ? "decode-error" : "network-error",
        describeMediaError(audio.error),
      );
    } else if (
      (code === 2 || code === 4) &&
      usePlayerStore.getState().source === "archive" &&
      usePlayerStore.getState().currentEpisode
    ) {
      // Mid-show, archive.org stopped delivering (the outage arriving while
      // someone listens). Supervise a fresh attempt from here, with the
      // mirror as its fallback, and report the error into it: failover takes
      // it from there, and the dialog if that fails too.
      const ep = usePlayerStore.getState().currentEpisode!;
      armListen(ep, audio, showTime(audio));
      noteError("network-error", describeMediaError(audio.error));
    } else if (usePlayerStore.getState().loadState === "failed") {
      // The failure dialog is already up for this show and is the one message
      // (2026-10-01). WebKit fires one more `error` after the watchdog has
      // given up, which used to raise the red banner beside the dialog.
    } else {
      const messages: Record<number, string> = {
        1: "Playback aborted.",
        2: "Network error. Check your connection.",
        3: "Audio decoding failed.",
        4: "Audio source not supported or unavailable.",
      };
      setError(messages[code ?? 0] ?? "An unknown playback error occurred.");
    }

    // On network/source errors, check if archive.org itself is down. A
    // verdict is published to the outage store, which is what turns on the
    // banner, the row marks and the fast fail (useOutageMonitor keeps it
    // current after that).
    if (code === 2 || code === 4) void checkArchiveHealth();
  };

  // Sync store when iOS/lock screen controls trigger play/pause directly
  const onPlay = () => {
    if (!usePlayerStore.getState().playing) setPlaying(true);
  };
  const onPause = () => {
    if (usePlayerStore.getState().playing) setPlaying(false);
  };

  const { setBuffering, setLoadState, setBufferedTo } =
    usePlayerStore.getState();

  const onWaiting = () => {
    if (isBridging()) return;
    setBuffering(true);
    noteWaiting();
  };
  const ready = () => {
    setBuffering(false);
    noteReady();
    setLoadState("playing");
  };
  const onCanPlay = ready;
  // Playing is the answer to any message that said it would not: on a weak
  // link the watchdog can give up on a start that then plays, and the
  // failure's words stayed up as the player's red banner over the show
  // (2026-12-23, the weak-link e2e). `canplay` alone is not playing.
  const onPlaying = () => {
    ready();
    if (!isBridging() && !audio.paused && usePlayerStore.getState().error) setError(null);
  };

  // `progress` is the only positive evidence that a slow load is still
  // moving. Without it a download crawling in at 20KB/s was indistinguishable
  // from one that had died, and both looked like a frozen ▶.
  const onProgress = () => {
    noteProgress();
    try {
      const { buffered, currentTime } = audio;
      for (let i = 0; i < buffered.length; i++) {
        if (buffered.start(i) <= currentTime + 0.5) {
          setBufferedTo(showTimeOf(audio.src, buffered.end(i)));
        }
      }
    } catch {
      // buffered throws on some elements before metadata; not worth guarding
    }
  };

  // Neither of these was listened for. A connection that hangs mid-handshake
  // fires `stalled` and then nothing at all — no error ever arrives.
  const onStalled = () => noteWaiting();
  const onSuspend = () => {
    // Benign at the end of a load; only meaningful while still waiting.
    if (audio.readyState < 3) noteWaiting();
  };
  // `abort` is not an error. It means the fetch stopped "not due to an
  // error" — in practice because load() or a new src replaced it. The event
  // is queued, so when one show replaces another it arrives *after* the new
  // start has armed the watchdog; reporting it charged the new show with a
  // network error and spent its retry tearing down a healthy load. The same
  // phantom as HD-003, by a different route.
  const onAbort = () => {
    setBuffering(false);
  };

  // Tell the watchdog it has eyes. Without this it refuses to arm, which is
  // the only thing standing between "supervising playback" and "reporting
  // timeouts it has no way to observe" — the state this file shipped in.
  noteListenersAttached();

  audio.addEventListener("ended", onEnded);
  audio.addEventListener("loadedmetadata", onLoadedMetadata);
  audio.addEventListener("error", onError);
  audio.addEventListener("play", onPlay);
  audio.addEventListener("pause", onPause);
  audio.addEventListener("waiting", onWaiting);
  audio.addEventListener("canplay", onCanPlay);
  audio.addEventListener("playing", onPlaying);
  audio.addEventListener("progress", onProgress);
  audio.addEventListener("stalled", onStalled);
  audio.addEventListener("suspend", onSuspend);
  audio.addEventListener("abort", onAbort);

  return () => {
    audio.removeEventListener("ended", onEnded);
    audio.removeEventListener("loadedmetadata", onLoadedMetadata);
    audio.removeEventListener("error", onError);
    audio.removeEventListener("play", onPlay);
    audio.removeEventListener("pause", onPause);
    audio.removeEventListener("waiting", onWaiting);
    audio.removeEventListener("canplay", onCanPlay);
    audio.removeEventListener("playing", onPlaying);
    audio.removeEventListener("progress", onProgress);
    audio.removeEventListener("stalled", onStalled);
    audio.removeEventListener("suspend", onSuspend);
    audio.removeEventListener("abort", onAbort);
    noteListenersDetached();
  };
}
