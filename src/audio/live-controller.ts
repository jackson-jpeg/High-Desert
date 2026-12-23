/**
 * The live station, in the browser: tune in, stay in sync, follow the program.
 *
 * ## Where the station is
 *
 * `offset = serverNow − slot.start`. `serverNow` is the local clock plus the
 * min-RTT offset from `/api/live/time` (src/lib/live/time-sync.ts), so two
 * listeners whose laptops disagree by a minute still hear the same second.
 * The offset is computed at the moment the player assigns the source
 * (`liveStartFor`, src/audio/live-session.ts), not when the tap happened, so a
 * slow metadata fetch in between does not put anyone behind.
 *
 * ## Staying there
 *
 * Every `DRIFT_CHECK_MS` while tuned, after a stall ends (the element's
 * `waiting` → `playing`), and on returning to the tab, the element's position
 * is compared with the station's. Within ±`DRIFT_LIMIT_SEC` it is left alone —
 * a seek is audible, and small drift is what buffering does. Past it, one quiet
 * `seekEngine()`: no toast, no state churn, no new listen. Never while the
 * element is buffering or a start is unsettled: that correction waits for
 * `playing` (see `correctDrift`). And a seek to a second the element has not
 * downloaded is made at most once in `COLD_SEEK_GAP_MS`: between, a weak
 * link plays behind the station rather than skip (`coldSeekAllowed`).
 *
 * ## Following the program
 *
 * At a slot's end (or its file's `ended`, whichever comes first) the station
 * ID plays until the next slot's start, and then the next show starts through
 * the same play path. A show whose file runs short leaves the rest of its slot
 * to the station ID, then quiet — the next show still starts on the minute it
 * is scheduled.
 *
 * ## With the screen off
 *
 * The handover never pauses the element (src/audio/engine.ts, "The live
 * station's bridge"): the station ID and the quiet after it are files played
 * on the same element, and the next show is assigned over them. A minute
 * before a slot ends, the next show's first bytes are fetched, so its start
 * does not wait on a cold connection. If a browser refuses the change anyway,
 * that is recorded as its own failure kind (`handover-rejected`, counted like
 * any other failed start) and the station holds with `rejoin` set: the Live
 * screen says "Tap to rejoin", and ▶ anywhere, the lock screen's included,
 * lands on the live second.
 *
 * ## Pausing
 *
 * Pausing does not leave the station. It holds it: still tuned, the show
 * still in the player, the program timers stopped so nothing starts behind a
 * paused player. ▶ (any resume — the bottom player, a headset) goes back to
 * where the station is *now*: the same show at the live second if it is still
 * on, otherwise whatever is. It used to tune out, which dropped the listener
 * from the live count and turned the next ▶ into an ordinary resume from the
 * paused second.
 *
 * A reload keeps the hold. The tab's `sessionStorage` remembers that it was
 * tuned, and the station comes back held: the layout restores the show to the
 * player as it always does, and ▶ lands on the live second.
 *
 * ## Updating itself
 *
 * A tab left on the air reloads onto a newer build between shows
 * (src/services/build/stale-tab.ts). That reload comes back held like any
 * other, and then `resumeAfterReload()` puts it back on the air without a tap.
 * The browsers it happens on keep a same-origin page's activation across the
 * reload; if one refuses anyway, that is a `handover-rejected` row whose detail
 * starts `reload`, and the tab holds with "Tap to rejoin".
 *
 * ## Leaving
 *
 * "Leave the station" stops the player outright — audio off, the show cleared
 * from the bottom player and from what a reload restores. Picking any other
 * show also leaves, and that show plays. A failure does not: the dialog
 * explains it, and the station tries again with the next show.
 */

import type { Episode } from "@/db/schema";
import { usePlayerStore } from "@/stores/player-store";
import { serverNow, useLiveStore } from "@/stores/live-store";
import { engineState, isBridging, onEngineEvent, seekEngine } from "@/audio/engine";
import { isWatching } from "@/audio/playback-watchdog";
import {
  setLiveEndedHandler,
  setLiveRefusedHandler,
  setLiveResumeHandler,
  setLiveStart,
  stopPlayerForLive,
} from "@/audio/live-session";
import { knownSlots, locate, type LiveSchedule, type ProgramSlot } from "@/lib/live/schedule";
import { reportPlaybackFailure } from "@/services/stats/client";
import { uaClass } from "@/lib/utils/platform";
import { isNotAllowed } from "@/audio/play-session";
import { adoptClock, syncClock } from "@/lib/live/time-sync";
import { safeGetItem, safeRemoveItem, safeSetItem } from "@/lib/utils/safe-storage";
import { noteFunnelStep } from "@/services/stats/funnel-client";
import { announceTuneIn } from "@/services/live/client";
import { breakInGap, type StationBreak } from "@/lib/live/breaks";

/** Drift beyond this, in seconds, is corrected with a seek. The owner's number. */
export const DRIFT_LIMIT_SEC = 2;
export const DRIFT_CHECK_MS = 10_000;
/**
 * A correction to a second the element has not downloaded ("cold") at most this
 * often; in between, a weak link plays behind the station instead
 * (`coldSeekAllowed`). A cold seek throws away the buffer and starts a new range
 * from nothing, so on a phone's flaky network every stall became a jump, and
 * each jump the next stall: a second of sound, a cut, a skip ahead. A
 * listener's words for it (feedback, 2026-12-12): "sounds like a skipping cd".
 * A seek into what is already buffered is instant and stays allowed.
 */
export const COLD_SEEK_GAP_MS = 5 * 60_000;
/**
 * A playhead that has not moved across this many drift checks while unpaused
 * is stuck, not stalling: there is no sound to skip, and a seek (a new
 * request) is how it gets going again, so the hold does not apply. Some
 * engines fire no `waiting` for it (Playwright's WebKit on Linux, 2026-12-23).
 */
export const STUCK_CHECKS = 2;
/** The target must be held this far past itself to count as buffered. */
const BUFFERED_MARGIN_SEC = 1;
/** HTMLMediaElement.HAVE_FUTURE_DATA: enough buffered to play on from here. */
const HAVE_FUTURE_DATA = 3;
/** While tuned in, re-read the schedule this often (a cheap, frozen read). */
export const SCHEDULE_POLL_MS = 60_000;
/** Re-sync the clock on tab return only if the last sync is older than this. */
export const CLOCK_STALE_MS = 5 * 60_000;
/** After a failed schedule read with nothing to play, try again after this. */
const SCHEDULE_RETRY_MS = 30_000;
/** How long before a slot ends to fetch the next show's first bytes. */
export const PREFETCH_LEAD_MS = 60_000;
/** sessionStorage: this tab is tuned in (held or playing). Survives a reload, not the tab. */
export const TUNED_MARK = "hd-live-tuned";

// Storage blocked: a reload simply forgets, as it did before.
function markTuned(on: boolean) {
  if (on) safeSetItem("session", TUNED_MARK, "1");
  else safeRemoveItem("session", TUNED_MARK);
}

function wasTuned(): boolean {
  return safeGetItem("session", TUNED_MARK) === "1";
}

/** Whether the page was on screen, for a refused handover's record. */
function visibility(): string {
  return typeof document === "undefined" ? "unknown" : document.visibilityState;
}

/** The bridge between shows, on the player's element (engine.ts). */
export interface StationIdPlayer {
  /**
   * The ID, then quiet until the next show takes the element. With `spotUrl`
   * (a station break), the spot first, then the ID. Rejects as play() does.
   */
  start(spotUrl?: string): Promise<void>;
  /** The listener paused in the gap: it is no longer the bridge playing. */
  stop(): void;
  /** Leaving the station: silence the bridge if it is on. */
  release(): void;
}

export interface LiveDeps {
  fetchSchedule(): Promise<LiveSchedule | null>;
  fetchServerNow(): Promise<number>;
  /** Start `episode` through the app's ordinary play path. Synchronous up to play(). */
  startEpisode(episode: Episode): void;
  /** The Episode to play for a slot — synchronously; tuning in is inside a tap. */
  resolveEpisode(slot: ProgramSlot): Episode;
  /**
   * Leaving: stop the player and forget the show, so neither the bottom player
   * nor a reload brings it back. Defaults to the player's own stop.
   */
  leavePlayer?(): void;
  stationId: StationIdPlayer;
  /** Fetch the first bytes of `slot`'s show, ahead of its start. Best effort. */
  prefetch?(slot: ProgramSlot): void;
  /** Local clock. Tests replace it. */
  now?(): number;
  /** This listener muted station breaks: the gap plays the station ID only. */
  breaksMuted?(): boolean;
  /** A break's spot started playing for this listener (the impression). */
  onBreakAired?(b: StationBreak): void;
}

/**
 * How late into a break a tab may still start its spot: a tab tuning in, or
 * reaching the gap a moment late, hears it; one joining halfway hears the
 * station ID instead, never half an ad.
 */
export const BREAK_JOIN_MS = 3_000;

/**
 * A change of show the browser refused, recorded as its own kind. Not
 * advisory: it is a start that failed, and it counts on the release line
 * like any other (docs/reliability-baseline.md).
 */
function reportHandoverRefused(slot: ProgramSlot | null, detail: string): void {
  if (!slot?.episodeId) return;
  reportPlaybackFailure({
    episodeId: slot.episodeId,
    kind: "handover-rejected",
    retried: false,
    recovered: false,
    elapsedMs: 0,
    uaClass: uaClass(),
    detail,
  });
}

/** Pure: where to seek to correct drift, or null to leave it alone. */
export function driftCorrection(
  expectedSec: number,
  actualSec: number,
  limitSec: number = DRIFT_LIMIT_SEC,
): number | null {
  return Math.abs(actualSec - expectedSec) > limitSec ? expectedSec : null;
}

/** Pure: the element already holds `targetSec` (and a little past it). */
export function isBufferedAt(buffered: ReadonlyArray<readonly [number, number]>, targetSec: number): boolean {
  return buffered.some(([a, b]) => targetSec >= a && targetSec + BUFFERED_MARGIN_SEC <= b);
}

/**
 * Pure: may a drift correction to `targetSec` seek now? Always into what is
 * buffered; to a second that is not, only when the last such seek was
 * `COLD_SEEK_GAP_MS` or more ago (`lastColdAt` null: none yet this tune-in).
 */
export function coldSeekAllowed(
  buffered: ReadonlyArray<readonly [number, number]>,
  targetSec: number,
  nowMs: number,
  lastColdAt: number | null,
): "warm" | "cold" | "hold" {
  if (isBufferedAt(buffered, targetSec)) return "warm";
  if (lastColdAt === null || nowMs - lastColdAt >= COLD_SEEK_GAP_MS) return "cold";
  return "hold";
}

/** Pure: seconds into `slot` the station is at `serverNowMs`. */
export function stationOffsetSec(slot: Pick<ProgramSlot, "start">, serverNowMs: number): number {
  return (serverNowMs - slot.start) / 1000;
}

export function slotKey(slot: Pick<ProgramSlot, "start" | "fileHash">): string {
  return `${slot.start}:${slot.fileHash}`;
}

export interface LiveStation {
  tuneIn(): void;
  tuneOut(): void;
  /** "Leave the station": tune out and stop the player. */
  leave(): void;
  /** Compare the element with the station and correct past the limit. */
  resync(): void;
  refreshSchedule(): Promise<LiveSchedule | null>;
  refreshClock(): Promise<void>;
  /** Install the listeners (ended, stall, visibility, player store). Returns the teardown. */
  install(): () => void;
  /** Back on the air, no tap, after the tab reloaded itself onto a new build. */
  resumeAfterReload(): Promise<void>;
  /** Muted mid-spot: the station ID in its place. */
  skipBreak(): void;
}

export function createLiveStation(deps: LiveDeps): LiveStation {
  const now = deps.now ?? (() => Date.now());
  const sNow = () => serverNow(now());
  const live = () => useLiveStore.getState();

  let slotTimer: ReturnType<typeof setTimeout> | undefined;
  let prefetchTimer: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  /** A break later in this gap (the show before it ran short): when its spot starts. */
  let breakTimer: ReturnType<typeof setTimeout> | undefined;
  /** The break whose spot is on the element now, if any. */
  let onAirBreak: StationBreak | null = null;
  /**
   * True while a tap is starting the station (tune in, rejoin): the play()
   * that follows has a gesture behind it. Every other start is the program
   * moving on by itself, a handover, whose refusal is ours to handle.
   */
  let byTap = false;
  let driftTimer: ReturnType<typeof setInterval> | undefined;
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  /** True while this module is itself changing the player — not the listener. */
  let transitioning = false;
  let stalled = false;
  /** When the last drift correction to an unbuffered second was made (local clock). */
  let lastColdSeekAt: number | null = null;
  /** The playhead at the last ten-second check, and how many checks in a row it stood still. */
  let lastCheckPos: number | null = null;
  let stillChecks = 0;
  let lastClockSync = 0;
  /** Coming back on the air after a reload for a new build: its refusals say so. */
  let afterReload = false;

  function transition(fn: () => void) {
    transitioning = true;
    try {
      fn();
    } finally {
      transitioning = false;
    }
  }

  function clearTimers() {
    clearTimeout(slotTimer);
    clearTimeout(prefetchTimer);
    clearTimeout(retryTimer);
    clearTimeout(breakTimer);
    slotTimer = prefetchTimer = retryTimer = breakTimer = undefined;
    idUntil = null;
    onAirBreak = null;
  }

  /** The show after `slot`, if the program knows it. */
  function nextAfter(slot: ProgramSlot): ProgramSlot | null {
    const schedule = live().schedule;
    const slots = schedule ? knownSlots(schedule) : [];
    return slots.find((s) => s.start >= slot.end) ?? null;
  }

  /** A minute before `slot` ends, warm the start of the show after it. */
  function schedulePrefetch(slot: ProgramSlot) {
    clearTimeout(prefetchTimer);
    if (!deps.prefetch) return;
    prefetchTimer = setTimeout(
      () => {
        const next = nextAfter(slot);
        if (next && live().tuned && !live().paused) deps.prefetch!(next);
      },
      Math.max(0, slot.end - PREFETCH_LEAD_MS - sNow()),
    );
  }

  /**
   * The browser refused a change of show made without a tap. Record it, and
   * hold: the next ▶ (the Live screen's "Tap to rejoin", the player, the lock
   * screen) is a gesture, and lands on the live second.
   */
  function refused(detail: string) {
    if (!live().tuned) return;
    const cur = live().current;
    reportHandoverRefused(cur ?? nextAfterNow(), afterReload ? detail.replace(/^handover/, "reload") : detail);
    afterReload = false;
    hold(true);
  }

  /** In the gap between shows there is no current slot: charge the next one. */
  function nextAfterNow(): ProgramSlot | null {
    const schedule = live().schedule;
    const t = sNow();
    return (schedule ? knownSlots(schedule) : []).find((s) => s.start >= t) ?? null;
  }

  /** When the station ID is waiting for, if it is waiting (the slot timer's target). */
  let idUntil: number | null = null;

  /** Run `fn` when the server clock reaches `targetServerMs`. */
  function at(targetServerMs: number, fn: () => void) {
    clearTimeout(slotTimer);
    idUntil = null;
    slotTimer = setTimeout(fn, Math.max(0, targetServerMs - sNow()));
  }

  /**
   * The program changed under a tuned-in tab (2026-10-11): the station's
   * breaker cut the show on the air and put another on after one station ID
   * (src/services/live/breaker.ts), or an outage swap replaced it. Every
   * listener follows on the next read of the schedule, instead of playing the
   * cut show to its old end. Checked after each poll:
   *
   *   - on a show: if the program no longer has it (same start and file) with
   *     the same end, put the station on what is scheduled now (`go`);
   *   - in the station ID: if the next show now starts at another moment, wait
   *     for that one instead. The ID itself is not restarted.
   *
   * Held (paused) tabs are left alone: their ▶ lands on the live second anyway.
   */
  function followChanges() {
    if (!live().tuned || live().paused) return;
    const schedule = live().schedule;
    if (!schedule) return;
    const slots = knownSlots(schedule);
    const cur = live().current;
    if (live().phase === "show" && cur) {
      const same = slots.find((s) => slotKey(s) === slotKey(cur));
      if (!same || same.end !== cur.end) go();
      return;
    }
    if (live().phase === "station-id" && idUntil !== null) {
      const next = nextAfterNow();
      if (next && next.start !== idUntil) {
        at(next.start, go);
        idUntil = next.start;
      }
    }
  }

  async function refreshSchedule(): Promise<LiveSchedule | null> {
    const s = await deps.fetchSchedule().catch(() => null);
    if (s) live().setSchedule(s);
    return s;
  }

  async function refreshClock(): Promise<void> {
    const est = await syncClock(deps.fetchServerNow, { now });
    if (!est) return;
    // A slow sync (the server overloaded) keeps the clock already held.
    if (!adoptClock(live().clockOffsetMs === null ? null : live().clockRttMs, est)) return;
    live().setClock(est.offsetMs, est.rttMs);
    lastClockSync = now();
  }

  /** Put the station on whatever is scheduled right now. */
  function go() {
    if (!live().tuned) return;
    const schedule = live().schedule;
    const slots = schedule ? knownSlots(schedule) : [];
    const t = sNow();
    const last = slots[slots.length - 1];
    if (!last || t >= last.end) {
      // Nothing known covers now: the station ID, and read the program again.
      stationId(null);
      void refreshSchedule().then((s) => {
        if (!live().tuned) return;
        if (s) go();
        else retryTimer = setTimeout(go, SCHEDULE_RETRY_MS);
      });
      return;
    }
    const on = locate(slots, t, last.end);
    if ("slot" in on) startShow(on.slot);
    else stationId(on.endsAt);
  }

  function playerHas(slot: ProgramSlot): boolean {
    const p = usePlayerStore.getState();
    return p.playing && p.currentEpisode?.fileHash === slot.fileHash;
  }

  function startShow(slot: ProgramSlot) {
    const cur = live().current;
    const same = live().phase === "show" && !!cur && slotKey(cur) === slotKey(slot);
    // No stop of the bridge here: the show's own start takes the element
    // over it, in one task, without a pause (engine.ts, endBridge).
    setLiveStart({
      fileHash: slot.fileHash,
      slotKey: slotKey(slot),
      startAt: () => stationOffsetSec(slot, sNow()),
      handover: !byTap,
    });
    live().setPhase("show", slot);
    if (same && playerHas(slot)) {
      resync();
    } else {
      transition(() => deps.startEpisode(deps.resolveEpisode(slot)));
    }
    at(slot.end, () => afterShow(slot));
    schedulePrefetch(slot);
  }

  /** `slot` is over (its end, or its file ran out): station ID until the next one. */
  function afterShow(slot: ProgramSlot) {
    const cur = live().current;
    if (!live().tuned || live().phase !== "show" || !cur || slotKey(cur) !== slotKey(slot)) return;
    const next = nextAfter(slot);
    stationId(next ? next.start : null);
  }

  /**
   * The gap between shows: the ID, then quiet, on the player's own element.
   * Never a pause: that is what let iOS drop a backgrounded page's audio and
   * refuse the next show (engine.ts, "The live station's bridge").
   */
  function stationId(until: number | null) {
    setLiveStart(null);
    transition(() => live().setPhase("station-id", null));
    const tap = byTap;
    clearTimeout(breakTimer);
    breakTimer = undefined;
    onAirBreak = null;
    const t = sNow();
    const muted = deps.breaksMuted?.() ?? false;
    const b = until !== null && !muted ? breakInGap(live().schedule?.breaks ?? [], t, until) : null;
    // Its spot now (the gap is the break's), the ID now and the spot at its
    // time (the show before ran short), or the ID only (joined mid-break).
    const spotNow = b && b.start - t <= BREAK_JOIN_MS && t - b.start <= BREAK_JOIN_MS ? b : null;
    playGap(spotNow, tap);
    if (b && b.start - t > BREAK_JOIN_MS) {
      breakTimer = setTimeout(() => {
        if (live().tuned && !live().paused && live().phase === "station-id" && !(deps.breaksMuted?.() ?? false)) playGap(b, false);
      }, b.start - t);
    }
    if (until !== null) {
      at(until, go);
      idUntil = until;
    }
  }

  /** The bridge, with `spot`'s file first when there is one. */
  function playGap(spot: StationBreak | null, tap: boolean) {
    onAirBreak = spot;
    deps.stationId
      .start(spot?.url ?? undefined)
      .then(() => {
        if (spot && onAirBreak === spot) deps.onBreakAired?.(spot);
      })
      .catch((err: unknown) => {
        if (!tap && isNotAllowed(err)) refused(`handover to=station-id ${visibility()}`);
      });
  }

  /** The listener muted breaks while a spot was on: the station ID instead, at once. */
  function skipBreak() {
    if (!onAirBreak || !live().tuned || live().paused || live().phase !== "station-id") return;
    clearTimeout(breakTimer);
    breakTimer = undefined;
    playGap(null, false);
  }

  function resync() {
    correctDrift(false);
  }

  /**
   * Compare the element with the station, and seek if they are more than
   * `DRIFT_LIMIT_SEC` apart. Not while the element is buffering or a start is
   * still being supervised (`atPlaying` false: the ten-second check, the
   * return to the tab): its `currentTime` stands still while the station
   * moves on, so a seek there abandons the range in flight and starts a new
   * one from nothing, and on a slow connection that repeats every ten seconds
   * and never plays. That was row 586 (2026-09-28): a new, cut-short mirror
   * request every 10 s until the watchdog gave up. The correction waits for
   * `playing` instead (`atPlaying` true), which says the element has the data.
   */
  function correctDrift(atPlaying: boolean) {
    const cur = live().current;
    if (!live().tuned || live().phase !== "show" || !cur) return;
    const st = engineState();
    if (!st || st.paused || st.readyState < 1 || st.hasError) return;
    if (!atPlaying && (st.readyState < HAVE_FUTURE_DATA || isWatching())) return;
    const t = sNow();
    if (t >= cur.end) {
      afterShow(cur);
      return;
    }
    const expected = stationOffsetSec(cur, t);
    live().setDrift(st.currentTime - expected);
    const target = driftCorrection(expected, st.currentTime);
    if (target === null) return;
    if (!atPlaying) {
      stillChecks = lastCheckPos !== null && Math.abs(st.currentTime - lastCheckPos) < 0.5 ? stillChecks + 1 : 0;
      lastCheckPos = st.currentTime;
    }
    const stuck = stillChecks >= STUCK_CHECKS;
    const verdict = coldSeekAllowed(st.buffered, target, now(), stuck ? null : lastColdSeekAt);
    if (verdict === "hold") return;
    if (stuck) stillChecks = 0;
    if (verdict === "cold") lastColdSeekAt = now();
    seekEngine(target);
  }

  function startLoops() {
    clearInterval(driftTimer);
    clearInterval(pollTimer);
    driftTimer = setInterval(resync, DRIFT_CHECK_MS);
    pollTimer = setInterval(() => void refreshSchedule().then((s) => s && followChanges()), SCHEDULE_POLL_MS);
  }

  /** go(), from inside a tap: the play() that follows has a gesture behind it. */
  function goByTap() {
    byTap = true;
    try {
      go();
    } finally {
      byTap = false;
    }
  }

  function tuneIn() {
    lastColdSeekAt = null;
    lastCheckPos = null;
    stillChecks = 0;
    live().setTuned(true);
    markTuned(true);
    startLoops();
    goByTap();
    // Tuning in plays at once on whatever clock is known — it has to, inside
    // the tap. A sync that lands afterwards is applied by a quiet resync.
    if (now() - lastClockSync > CLOCK_STALE_MS) void refreshClock().then(resync);
  }

  function tuneOut() {
    if (!live().tuned) return;
    live().setTuned(false);
    markTuned(false);
    setLiveStart(null);
    clearTimers();
    clearInterval(driftTimer);
    clearInterval(pollTimer);
    driftTimer = pollTimer = undefined;
    deps.stationId.release();
  }

  function leave() {
    const was = live().tuned;
    tuneOut();
    if (!was) return;
    transition(() => (deps.leavePlayer ?? stopPlayerForLive)());
  }

  /**
   * Stay in the station, but start nothing behind a paused player: the
   * listener paused, or (`rejoin`) the browser refused a change of show.
   */
  function hold(rejoin = false) {
    live().setPaused(true, rejoin);
    clearTimers();
    deps.stationId.stop();
  }

  /**
   * ▶ on a held station. True when the station has taken the start over (a
   * different show is on now, or nothing is known of the one in the player);
   * false after moving the playhead to the live second, for the player to
   * resume the element as usual.
   */
  function resumeHeld(): boolean {
    if (!live().tuned || !live().paused) return false;
    live().setPaused(false);
    startLoops();
    const cur = live().current;
    const t = sNow();
    const p = usePlayerStore.getState();
    const st = engineState();
    if (
      live().phase === "show" &&
      cur &&
      t < cur.end &&
      p.currentEpisode?.fileHash === cur.fileHash &&
      st &&
      !st.hasError
    ) {
      seekEngine(stationOffsetSec(cur, t));
      at(cur.end, () => afterShow(cur));
      schedulePrefetch(cur);
      return false;
    }
    goByTap();
    return true;
  }

  /**
   * A reload onto a new build, from a tab that was on the air: back on the
   * air, no tap. Waits for the program and the clock (a fresh page has
   * neither), then starts whatever is on now, as a handover does.
   */
  async function resumeAfterReload(): Promise<void> {
    if (!live().tuned || !live().paused) return;
    await Promise.all([
      refreshSchedule(),
      now() - lastClockSync > CLOCK_STALE_MS ? refreshClock() : null,
    ]);
    // The listener did something meanwhile (left, or pressed ▶ themselves).
    if (!live().tuned || !live().paused) return;
    afterReload = true;
    live().setPaused(false);
    startLoops();
    go();
  }

  /** A reload of a tab that was tuned in: come back held, ready for ▶. */
  function restoreHeld() {
    if (live().tuned || !wasTuned()) return;
    live().setTuned(true);
    live().setPaused(true);
    void refreshSchedule();
    if (now() - lastClockSync > CLOCK_STALE_MS) void refreshClock();
  }

  function install(): () => void {
    setLiveEndedHandler(() => {
      const cur = live().current;
      if (cur) afterShow(cur);
    });
    setLiveResumeHandler(resumeHeld);
    setLiveRefusedHandler(refused);

    const offWaiting = onEngineEvent("waiting", () => {
      stalled = true;
    });
    const offPlaying = onEngineEvent("playing", () => {
      afterReload = false;
      if (!stalled) return;
      stalled = false;
      correctDrift(true);
    });

    const onVisibility = () => {
      if (document.visibilityState !== "visible" || !live().tuned) return;
      if (now() - lastClockSync > CLOCK_STALE_MS) void refreshClock().then(resync);
      else resync();
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Leaving the station: the listener picked another show. Pausing holds it.
    const offPlayer = usePlayerStore.subscribe((s, prev) => {
      if (!live().tuned || transitioning) return;
      // ■ Stop emptied the player: that is leaving, not a pause to hold.
      if (!s.currentEpisode && prev.currentEpisode) {
        tuneOut();
        return;
      }
      const { phase, current, paused } = live();
      if (paused) {
        // Held. Anything that starts sound now went around the station's own
        // resume (which clears the hold first): the listener picked a show.
        // The pick is the decision, not its first sound: a reloaded tab is
        // held before the station has named a slot (`current` is set only when
        // it plays), so the held player's own show stands in for it, and a
        // listener who picks and moves on before the audio starts has still
        // left. From no show at all (the restore priming) is not a pick.
        const stationHash = current?.fileHash ?? prev.currentEpisode?.fileHash;
        const swapped =
          !!stationHash && !!s.currentEpisode && s.currentEpisode !== prev.currentEpisode &&
          s.currentEpisode.fileHash !== stationHash;
        if (swapped || (s.playing && !prev.playing)) tuneOut();
        return;
      }
      if (phase === "show" && current) {
        if (s.currentEpisode && s.currentEpisode.fileHash !== current.fileHash) {
          tuneOut();
          return;
        }
        if (prev.playing && !s.playing) {
          // Decided after the current task: the failure handler clears
          // `playing` a moment before it marks the load failed, and an error
          // or the end of the file is the station's business, not a pause.
          queueMicrotask(() => {
            if (!live().tuned || live().phase !== "show") return;
            const p = usePlayerStore.getState();
            const st = engineState();
            // `!st.paused`: a new start is under way on the element (a
            // load() between two sources can clear `playing` for a moment).
            if (p.playing || p.loadState === "failed" || !st || !st.paused || st.ended || st.hasError) return;
            hold();
          });
        }
      } else if (phase === "station-id") {
        if (s.playing && !prev.playing && !isBridging()) {
          // Between shows the listener pressed play on something themselves.
          // (The bridge's own play is the station's, not theirs.)
          tuneOut();
        } else if (prev.playing && !s.playing) {
          // Paused in the gap (the lock screen, a headset): hold, so the next
          // show does not start behind them. After the current task, like the
          // show's: a source change clears `playing` for a moment. Not the
          // bridge's file reaching its own end: a browser fires `pause` and
          // then `ended` there, and the engine moves on to the quiet at the
          // `ended` (2026-11-15: holding it here ended the bridge, and that
          // `ended` was then judged as the show's, "Nothing On This Tape").
          queueMicrotask(() => {
            if (!live().tuned || live().phase !== "station-id" || live().paused) return;
            const st = engineState();
            if (usePlayerStore.getState().playing || !st || !st.paused || st.ended) return;
            hold();
          });
        }
      }
    });

    restoreHeld();

    return () => {
      setLiveEndedHandler(null);
      setLiveResumeHandler(null);
      setLiveRefusedHandler(null);
      offWaiting();
      offPlaying();
      document.removeEventListener("visibilitychange", onVisibility);
      offPlayer();
      // Uninstalling is not the listener leaving: keep the tab's mark, or a
      // remount (StrictMode's, a layout re-key) would forget it was tuned.
      const keep = wasTuned();
      tuneOut();
      if (keep) markTuned(true);
    };
  }

  return { tuneIn, tuneOut, leave, resync, refreshSchedule, refreshClock, install, resumeAfterReload, skipBreak };
}

// ---------------------------------------------------------------------------
// The page's one station
// ---------------------------------------------------------------------------

let station: LiveStation | null = null;
/**
 * A surface asked for the program before the station was installed. React runs
 * a child's effects before its parent's, so on a direct load of /live the
 * screen's warm-up runs before the layout's install — and without this it was
 * dropped, leaving "Warming up the transmitter…" on screen for a full poll.
 */
let warmPending = false;

/** Mounted once, by the desktop layout. Returns the teardown. */
export function installLiveStation(deps: LiveDeps): () => void {
  const s = createLiveStation(deps);
  station = s;
  const off = s.install();
  if (warmPending) {
    warmPending = false;
    void warmLiveStation();
  }
  return () => {
    off();
    if (station === s) station = null;
  };
}

/** Tune in (from a tap: the Live screen, the ON AIR lamp). */
export function tuneIn(): void {
  if (!station) return;
  station.tuneIn();
  noteFunnelStep("tune");
  // The room hears it as a quiet line (batched by the service). After the
  // station has started: nothing here may come between the tap and play().
  announceTuneIn();
}

export function tuneOut(): void {
  station?.tuneOut();
}

/** The tab reloaded itself onto a new build while on the air (src/services/build/stale-tab.ts). */
export function resumeStationAfterReload(): Promise<void> {
  return station ? station.resumeAfterReload() : Promise.resolve();
}

/** Breaks were muted while one played: drop the spot for the station ID. */
export function skipStationBreak(): void {
  station?.skipBreak();
}

/** "Leave the station": tune out, stop the audio, clear the player. */
export function leaveStation(): void {
  station?.leave();
}

/**
 * A surface that shows the station is on screen: have the program and the
 * clock ready, so a tap can start at once. Cheap when both are fresh.
 */
export async function warmLiveStation(): Promise<void> {
  if (!station) {
    warmPending = true;
    return;
  }
  const { schedule, clockOffsetMs } = useLiveStore.getState();
  const stale = !schedule || serverNow() - schedule.serverNow > SCHEDULE_POLL_MS;
  await Promise.all([
    stale ? station.refreshSchedule() : null,
    clockOffsetMs === null ? station.refreshClock() : null,
  ]);
}
