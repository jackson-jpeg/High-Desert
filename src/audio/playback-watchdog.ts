/**
 * Watches a load attempt and gives up on the listener's behalf.
 *
 * A user reported that shows "sometimes don't start" and assumed it was their
 * fault. The direct cause was elsewhere (the restore path never assigned
 * `audio.src`), but the reason it read as *their* mistake was this: nothing in
 * the app had an opinion about how long a load may take. The element fires
 * `waiting` and then, if the connection simply hangs, nothing at all — no
 * `error`, no timeout — until the browser's own limit, which on a large file
 * over a weak mobile connection is longer than anyone will wait. The UI showed
 * a static ▶ throughout.
 *
 * So: a clock. Twelve seconds from source assignment to `canplay`, or eight
 * seconds stuck in `waiting`, buys one silent retry. If the retry also fails
 * the state machine lands on `failed`, which is what raises the modal. A
 * failure the listener can see is a much smaller problem than one they can't.
 *
 * Module-level rather than per-hook, because there is exactly one media element
 * (see `src/audio/engine.ts`) and useAudioPlayer is instantiated more than once.
 */

import { elementTimeOf, showTimeOf } from "@/audio/time-map";
import { reportPlaybackFailure } from "@/services/stats/client";
import { uaClass } from "@/lib/utils/platform";
import { isFailoverKind, type PlaySource, type SourceKind } from "@/audio/sources";

/**
 * How long we will wait with no evidence of life at all.
 *
 * Deliberately *not* "time from tap to canplay". A 70MB show on a weak mobile
 * connection can legitimately take longer than this to become playable, and
 * retrying there would throw away everything already buffered and make a slow
 * load into a broken one. The same mistake was made once in the service
 * worker's navigation handler, where a timeout served stale HTML to people who
 * were merely on a slow connection; the fix there was to delete the timeout.
 *
 * So the deadline resets whenever bytes arrive (see noteProgress). What it
 * catches is the case with no recovery path: a connection that opened and then
 * went silent, which fires no `error` and would otherwise hang until the
 * browser's own limit — long past when anyone stops waiting.
 */
const LOAD_TIMEOUT_MS = 12_000;
/** How long the element may sit in `waiting` before we call it a stall. */
const STALL_TIMEOUT_MS = 8_000;
/**
 * After a failover, how long the mirror may take to send its first byte.
 *
 * An unpinned show's first slice is filled from archive.org by nginx before a
 * byte reaches the listener: 9 to 23 s measured on the 2026-10 failures, so
 * the 8 s stall clock gave up on 12 mirrors that were about to play. Until the
 * first `progress` there is no stall verdict, only this deadline.
 */
const FAILOVER_FIRST_BYTE_MS = 30_000;
/**
 * A clock that fires this many budgets late did not watch the time it is
 * judging: the page was frozen (a phone asleep, a tab discarded) and its
 * timers did not run. 18 of the failed failovers were given up the moment the
 * page woke. It starts again instead.
 */
const FROZEN_FACTOR = 2;

function frozen(armedAt: number, budget: number): boolean {
  return Date.now() - armedAt > FROZEN_FACTOR * budget;
}

export type FailureKind =
  | "timeout"
  | "stall"
  | "play-rejected"
  | "network-error"
  | "decode-error"
  /** The file loaded fine and contains no usable broadcast. Never retried. */
  | "empty-media"
  /**
   * The live station changed shows by itself (no tap: a slot ended, often with
   * the screen off) and the browser refused to play the next one. Reported by
   * the station, not the watchdog: it holds and waits for a tap to rejoin.
   * A failed start like any other, and counted as one on the release line.
   */
  | "handover-rejected"
  /**
   * `loadedmetadata` reported a duration under the floor. Advisory only: it is
   * recorded and playback is *not* stopped. For a VBR rip with no Xing header —
   * most of this catalog — the duration at that point is extrapolated from the
   * first frame, and an extrapolation should not get stopping power over an
   * episode that plays fine. `ended` keeps sole authority to fail a show.
   *
   * These rows exist to answer, from real traffic, how many working episodes the
   * five-second floor would have eaten if it had been authoritative.
   */
  | "empty-media-suspected";

interface Attempt {
  audio: HTMLAudioElement;
  /** The original URL, without any cache-buster we may have added. */
  url: string;
  /** Community key for telemetry, or null for local files we don't track. */
  episodeId: string | null;
  /** Where playback should resume from, in seconds. */
  startAt: number;
  /** Which host `url` is (src/audio/sources.ts); recorded with every report. */
  source: SourceKind | null;
  /**
   * Hosts still to try when this one stops delivering — the mirror, behind
   * archive.org. Consumed by failover, which runs *before* the silent retry:
   * a retry re-asks the host that just failed, which during an outage is the
   * one request certain not to help.
   */
  fallbacks: PlaySource[];
  /** What made this attempt leave its first source, for the eventual report. */
  failedOver: { from: SourceKind | null; kind: FailureKind } | null;
  startedAt: number;
  retried: boolean;
  /** Set once the attempt has resolved, so late events are ignored. */
  settled: boolean;
  /**
   * Whatever the element told us about *why*, carried to the eventual report.
   *
   * `MediaError.code` plus its message, when the browser supplies one. Chromium
   * writes a real diagnostic there ("DEMUXER_ERROR_COULD_NOT_OPEN: …"), which is
   * the only way an empty file is distinguishable from an unreachable one on
   * that engine — it errors on the missing MPEG frames rather than reporting a
   * short duration, so `empty-media-suspected` can never fire there.
   */
  detail: string | null;
  /**
   * A failover's play() has been asked for and has neither resolved nor
   * rejected. With the screen off, iOS holds it: no rejection, no `playing`,
   * until the page is back. See deferWhileHidden().
   */
  playPending: boolean;
  /**
   * Moved to the mirror and no byte has arrived from it yet: the deadline is
   * FAILOVER_FIRST_BYTE_MS and there is no stall clock until the first one.
   */
  awaitingFirstByte: boolean;
}

let current: Attempt | null = null;
let loadTimer = 0;
let stallTimer = 0;

// ── Is anything actually feeding this thing? ──
//
// Every input this module has — noteProgress, noteReady, noteWaiting, noteError
// — arrives from a media element listener installed by useAudioPlayer. For four
// months those listeners were never attached (a ref-counting bug shared one
// counter across five install sites), and nothing here noticed. The watchdog
// armed, saw no `progress` because nothing was listening for it, ran its
// deadline out, tore down an element that was playing perfectly well, and
// reported a timeout. Every row in `playback_failures` was written that way.
//
// The failure mode is specific and worth naming: a detector with no inputs
// cannot distinguish "nothing happened" from "I cannot see". It failed open and
// invented telemetry. So it now requires positive evidence that it is wired,
// and fails closed without it — no timer, no teardown, no report.
let listenerRefs = 0;

/** The media element listeners are installed. Called from their install. */
export function noteListenersAttached(): void {
  listenerRefs++;
}

/** ...and from their cleanup. */
export function noteListenersDetached(): void {
  listenerRefs = Math.max(0, listenerRefs - 1);
}

function wired(): boolean {
  return listenerRefs > 0;
}

/** Called with the terminal failure kind once the retry is also spent. */
type FailHandler = (kind: FailureKind) => void;
let onFail: FailHandler = () => {};

export function setFailureHandler(handler: FailHandler): void {
  onFail = handler;
}

/**
 * Moves the element to another source: same element, same position, resumed
 * if it was playing. Installed by useAudioPlayer, which owns the element and
 * the listen count. Resolves true when it played (or had nothing to play),
 * false when `play()` was refused — on iOS a call from a timer may be, even on
 * an element that was already playing — and the attempt then ends in the
 * error dialog, whose Try Again is a real gesture. Or it resolves with what
 * the rejection was (`playRejection`): a NotSupportedError is the new source
 * failing, a `network-error`, and was recorded as a refusal before 2026-10-12.
 */
export type FailoverOutcome = boolean | { kind: FailureKind; detail: string | null };
type FailoverHandler = (next: PlaySource, opts: { position: number; wanted: boolean }) => Promise<FailoverOutcome>;
let onFailover: FailoverHandler | null = null;

export function setFailoverHandler(handler: FailoverHandler | null): void {
  onFailover = handler;
}

function clearTimers() {
  window.clearTimeout(loadTimer);
  window.clearTimeout(stallTimer);
  loadTimer = 0;
  stallTimer = 0;
}

/** readyState at which the element has a current frame to render/play. */
const HAVE_CURRENT_DATA = 2;

/**
 * Is the show, right now, audibly playing?
 *
 * The floor under everything else here. A watchdog exists to catch silence, and
 * the one thing it must never do is interrupt sound — which is precisely what it
 * spent four months doing: twelve seconds into a broadcast that was streaming
 * perfectly, it tore the element down and re-assigned `src`, so the show cut out
 * and restarted from the beginning (or, on iOS, stopped for good).
 *
 * `paused` alone is not enough: `play()` clears it synchronously, so a load that
 * has stalled with nothing buffered also reports `paused === false`. The
 * readyState half is what makes this mean "there is audio coming out".
 */
function isAudiblyPlaying(attempt: Attempt): boolean {
  const { audio } = attempt;
  return (
    audio.paused === false &&
    typeof audio.readyState === "number" &&
    audio.readyState >= HAVE_CURRENT_DATA
  );
}

/**
 * If the show is playing, the deadline was wrong — stand down instead of firing.
 *
 * Belt and braces with noteProgress(): that is the designed signal and this is
 * the check that does not depend on any signal arriving at all.
 */
function standDownIfPlaying(attempt: Attempt): boolean {
  if (!isAudiblyPlaying(attempt)) return false;
  if (attempt.failedOver) report(attempt.failedOver.kind, attempt, true);
  else if (attempt.retried) report("timeout", attempt, true);
  attempt.settled = true;
  clearTimers();
  if (current === attempt) current = null;
  return true;
}

/**
 * With the screen off a failover's play() can sit unanswered: iOS neither
 * refuses it nor starts it until the page is visible, and the page's own
 * timers are frozen meanwhile. The deadline that then fires on waking is
 * judging minutes it never watched, and it fired first: on 2026-09-27 a
 * Philadelphia Experiment failover waited 295 s behind the lock screen and
 * was given up the moment the phone woke, before its play() could land.
 * While that play is pending and the page is hidden, a clock that runs out
 * starts again instead of judging.
 */
function deferWhileHidden(attempt: Attempt): boolean {
  return attempt.playPending && typeof document !== "undefined" && document.visibilityState === "hidden";
}

/**
 * (Re)start the no-progress deadline. Called on arm, on retry, and every time
 * bytes arrive — so a download that is merely slow is never interrupted.
 */
function resetLoadDeadline(attempt: Attempt) {
  window.clearTimeout(loadTimer);
  const budget = attempt.awaitingFirstByte ? FAILOVER_FIRST_BYTE_MS : LOAD_TIMEOUT_MS;
  const armedAt = Date.now();
  loadTimer = window.setTimeout(() => {
    if (attempt.settled) return;
    if (standDownIfPlaying(attempt)) return;
    if (deferWhileHidden(attempt)) return resetLoadDeadline(attempt);
    if (frozen(armedAt, budget)) return resetLoadDeadline(attempt);
    if (failover("timeout", attempt)) return;
    if (!attempt.retried) retry("timeout", attempt);
    else giveUp("timeout", attempt);
  }, budget);
}

/**
 * Appends a cache-buster without assuming the URL has no query string. The
 * seed catalog's archive.org URLs never do, but a locally imported episode's
 * might, and `?a=1?b=2` is not a URL.
 */
function withCacheBuster(url: string, attempt: number): string {
  // An object URL names a blob in this document's memory, not a resource on a
  // server — there is no cache to bust, and `blob:…?hd_retry=1` names nothing
  // at all, so the retry of a local file could never work (HD-033).
  if (/^(blob|data):/i.test(url)) return url;
  try {
    const u = new URL(url, window.location.href);
    u.searchParams.set("hd_retry", String(attempt));
    return u.toString();
  } catch {
    return url + (url.includes("?") ? "&" : "?") + `hd_retry=${attempt}`;
  }
}

function report(kind: FailureKind, attempt: Attempt, recovered: boolean) {
  if (!attempt.episodeId) return;
  // Second gate. armWatchdog already refuses to arm unwired, so reaching here
  // unwired should be impossible — which is exactly why it is worth asserting
  // rather than assuming.
  if (!wired()) return;
  // A failover is reported as the failure that caused it, against the source
  // that failed — recovered if the next source played. A failure *after* a
  // failover is the last source's, noting what came before.
  const f = attempt.failedOver;
  const detail = f && kind === f.kind && recovered
    ? `failover=${attempt.source}${attempt.detail ? ` ${attempt.detail}` : ""}`
    : f
      ? `after ${f.from} ${f.kind}${attempt.detail ? ` ${attempt.detail}` : ""}`
      : attempt.detail;
  reportPlaybackFailure({
    episodeId: attempt.episodeId,
    kind,
    retried: attempt.retried,
    recovered,
    elapsedMs: Math.round(performance.now() - attempt.startedAt),
    uaClass: uaClass(),
    source: (f && kind === f.kind && recovered ? f.from : attempt.source) ?? undefined,
    ...(detail ? { detail: shortDetail(detail)! } : {}),
  });
}

/**
 * Is there transient user activation right now — may we call `play()`?
 *
 * The silent retry runs from a `setTimeout`, twelve seconds after the tap that
 * started the load, so by then the activation that authorised the original
 * `play()` has almost always expired. Calling anyway does not fail politely: the
 * element has already been torn down and re-sourced by that point, so a refusal
 * leaves the listener with no audio, no buffer and — before the failure handler
 * was wired up — nothing on screen either. A `play()` that cannot succeed should
 * not be attempted; the dialog's *Try Again* button is a real gesture and can.
 *
 * Not an iOS special case. Safari refuses loudest, but the rule is the same
 * everywhere and the honest dialog is better than a silent teardown on all of
 * them.
 *
 * Unsupported (Safari below 16.4, Firefox below 121) is treated as *permitted*.
 * We cannot tell, and guessing "no" would disable the retry on browsers where it
 * may well work; guessing "yes" costs at worst a rejected `play()`, which is now
 * terminal and raises the same dialog a few seconds later.
 */
function hasUserActivation(): boolean {
  const ua = (
    navigator as Navigator & { userActivation?: { isActive?: unknown } }
  ).userActivation;
  if (!ua || typeof ua.isActive !== "boolean") return true;
  return ua.isActive;
}

/** Trim a browser diagnostic to something a text column can hold. */
function shortDetail(text: string | null | undefined): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  return clean === "" ? null : clean.slice(0, 200);
}

/**
 * What the element said went wrong, as one short string.
 *
 * `MediaError.code` is always present; `message` is Chromium-only in practice
 * and is a pipeline diagnostic, not anything the listener typed or that
 * identifies them.
 */
export function describeMediaError(err: MediaError | null | undefined): string | null {
  if (!err) return null;
  const msg = shortDetail(typeof err.message === "string" ? err.message : null);
  return shortDetail(`code=${err.code}${msg ? ` ${msg}` : ""}`);
}

/**
 * `loadedmetadata` claimed a duration below the playable floor.
 *
 * Advisory: recorded, never acted on. Separate from the Attempt lifecycle
 * because it is not a failure and must not settle, retry or fail anything — it
 * can also arrive long after a load has settled. `retried`/`recovered` are
 * pinned false so it can never be mistaken for a real failure, and `detail`
 * carries the duration the element reported so the floor can be judged later.
 */
export function noteSuspectDuration(
  episodeId: string | null,
  reportedDuration: number,
): void {
  if (!episodeId || !wired()) return;
  reportPlaybackFailure({
    episodeId,
    kind: "empty-media-suspected",
    retried: false,
    recovered: false,
    elapsedMs: 0,
    uaClass: uaClass(),
    detail: `duration=${Number.isFinite(reportedDuration) ? reportedDuration.toFixed(3) : String(reportedDuration)}`,
  });
}

/**
 * Reset the element properly before re-assigning a source.
 *
 * `src = ""` looks equivalent but is not: an empty string resolves against the
 * document URL, so the browser dutifully fetches the HTML page and tries to
 * decode it as audio, firing a spurious `error` on the way.
 */
function resetElement(audio: HTMLAudioElement) {
  audio.removeAttribute("src");
  audio.load();
}

function giveUp(kind: FailureKind, attempt: Attempt) {
  attempt.settled = true;
  clearTimers();
  current = null;
  report(kind, attempt, false);
  onFail(kind);
}

/**
 * Leave a host that has stopped delivering for the next one — the archive.org
 * outage path. Returns false when there is nowhere to go (then the ordinary
 * retry policy applies).
 *
 * Only for kinds that say "this host is not delivering" (`isFailoverKind`):
 * never `play-rejected`, which is the browser refusing sound, not the host
 * failing. The failover spends the attempt's retry: if the mirror fails too,
 * the next failure gives up and raises the dialog rather than re-asking.
 */
function failover(kind: FailureKind, attempt: Attempt, wantedHint?: boolean): boolean {
  if (!isFailoverKind(kind) || !onFailover || attempt.fallbacks.length === 0) return false;
  const next = attempt.fallbacks.shift()!;
  const { audio } = attempt;
  const wanted = wantedHint ?? audio.paused === false;
  // Where the listener is: mid-load that is the start position (a seek is held
  // until metadata, so currentTime may still read 0); later, wherever they got to.
  // Both in the show's seconds (an edited copy's clock converted, time-map.ts).
  const position = Math.max(showTimeOf(attempt.url, audio.currentTime || 0), attempt.startAt);

  attempt.failedOver = { from: attempt.source, kind };
  attempt.source = next.kind;
  attempt.url = next.url;
  attempt.startAt = position;
  attempt.retried = true;
  clearTimers();
  attempt.startedAt = performance.now();
  attempt.playPending = wanted;
  attempt.awaitingFirstByte = true;
  resetLoadDeadline(attempt);

  onFailover({ ...next }, { position, wanted }).then(
    (outcome) => {
      attempt.playPending = false;
      const ok = outcome === true;
      if (typeof outcome === "object" && !attempt.settled) {
        attempt.detail = shortDetail(outcome.detail) ?? attempt.detail;
        giveUp(outcome.kind, attempt);
      } else if (!ok && !attempt.settled) giveUp("play-rejected", attempt);
      // Nobody was playing (a refused or paused start): the mirror is loaded
      // and waiting for the next press of play, which arms its own attempt.
      // Supervising it here read iOS stopping after the metadata, as it does
      // for an element nobody plays, as a stall of the mirror: the 04:34:38
      // row, ten seconds after a refused change of show.
      else if (ok && !wanted && !attempt.settled) primed(attempt);
    },
    () => {
      attempt.playPending = false;
      if (!attempt.settled) giveUp("play-rejected", attempt);
    },
  );
  return true;
}

/**
 * A failover that only had to move the source: settled, not reported. The
 * element was not playing, so no listener waited on it; whatever stopped them
 * (a refusal, a pause) is recorded where it happened.
 */
function primed(attempt: Attempt) {
  attempt.settled = true;
  clearTimers();
  if (current === attempt) current = null;
}

function retry(kind: FailureKind, attempt: Attempt) {
  const { audio } = attempt;
  // Whether the listener had asked for sound before we reset the element. A
  // primed-but-unplayed element, or one they paused mid-load, must not be
  // started by a timer on their behalf.
  const wanted = audio.paused === false;

  // A retry that will need `play()` and cannot have it is not a retry — it is a
  // teardown followed by silence. Skip it entirely, keeping whatever the element
  // still holds, and raise the dialog: its *Try Again* runs inside a real
  // gesture and is the only thing that can actually succeed from here.
  // `retried` stays false, so these rows are distinguishable in the telemetry
  // from failures where the retry ran and did not help.
  if (wanted && !hasUserActivation()) {
    giveUp(kind, attempt);
    return;
  }

  attempt.retried = true;
  clearTimers();

  resetElement(audio);
  audio.src = withCacheBuster(attempt.url, 1);
  // startAt is the show's second; the element takes its own.
  audio.currentTime = elementTimeOf(attempt.url, attempt.startAt);

  // The retry is silent by design — the listener is already waiting and being
  // told "retrying" mid-wait only makes the wait feel longer. They find out
  // only if this one fails too.
  attempt.startedAt = performance.now();
  resetLoadDeadline(attempt);

  if (!wanted) return;

  audio.play().catch(() => {
    if (attempt.settled) return;
    // This runs inside a timer callback, so on iOS the call sits outside the
    // user-activation chain and Safari refuses it outright — no amount of
    // retrying gets it back, the listener has to tap again. Terminal, then, and
    // it now raises the dialog that says so. It used to stop the audio dead
    // twelve seconds in and show nothing at all, because the failure handler
    // this routes through was never installed.
    giveUp("play-rejected", attempt);
  });
}

/** A load attempt has begun. Starts the clock. */
export function armWatchdog(opts: {
  audio: HTMLAudioElement;
  url: string;
  episodeId: string | null;
  startAt: number;
  source?: SourceKind | null;
  fallbacks?: PlaySource[];
}): void {
  clearTimers();
  // Whatever was being watched has been replaced. Settle it, so a retry of it
  // still in flight — its play() rejecting seconds from now — cannot giveUp()
  // over the attempt that replaced it and raise the dialog on the wrong show.
  if (current) current.settled = true;

  // Fail closed. Without the media listeners this cannot see `progress` or
  // `canplay`, so every attempt would run its deadline out and be reported as a
  // timeout regardless of what the network actually did — and the retry would
  // tear down a working stream on the way. Better to supervise nothing and say
  // so than to supervise blind.
  if (!wired()) {
    console.error(
      "[watchdog] refusing to arm: media element listeners are not attached. " +
        "Playback is unsupervised: no timeout, no retry, no failure dialog.",
    );
    current = null;
    return;
  }

  const attempt: Attempt = {
    ...opts,
    source: opts.source ?? null,
    fallbacks: [...(opts.fallbacks ?? [])],
    failedOver: null,
    startedAt: performance.now(),
    retried: false,
    settled: false,
    detail: null,
    playPending: false,
    awaitingFirstByte: false,
  };
  current = attempt;

  resetLoadDeadline(attempt);
}

/** The element has enough data to start. Cancels the clock. */
export function noteReady(): void {
  if (current) {
    // A retry that worked is still worth knowing about: it means this episode
    // is slow or flaky even though the listener never saw a problem. A
    // failover that worked is reported as what drove it off its first host.
    if (current.failedOver) report(current.failedOver.kind, current, true);
    else if (current.retried) report("timeout", current, true);
    current.settled = true;
  }
  clearTimers();
  current = null;
}

/** The element is waiting for data mid-load. Starts the stall clock. */
export function noteWaiting(): void {
  const attempt = current;
  if (!attempt || attempt.settled || stallTimer) return;
  // The mirror has not sent its first byte: its own deadline is running.
  if (attempt.awaitingFirstByte) return;

  const armedAt = Date.now();
  stallTimer = window.setTimeout(() => {
    stallTimer = 0;
    if (attempt.settled) return;
    if (standDownIfPlaying(attempt)) return;
    if (deferWhileHidden(attempt)) return noteWaiting();
    if (frozen(armedAt, STALL_TIMEOUT_MS)) return noteWaiting();
    if (failover("stall", attempt)) return;
    if (!attempt.retried) retry("stall", attempt);
    else giveUp("stall", attempt);
  }, STALL_TIMEOUT_MS);
}

/**
 * Bytes arrived. Whatever we were calling a stall, isn't one — and the
 * no-progress deadline starts again from here, so a slow download is left
 * alone for as long as it keeps moving.
 */
export function noteProgress(): void {
  window.clearTimeout(stallTimer);
  stallTimer = 0;
  if (current && !current.settled) {
    current.awaitingFirstByte = false;
    resetLoadDeadline(current);
  }
}

/**
 * The element reported a hard error. Unlike a timeout this is definitive, so
 * it consumes the retry immediately rather than waiting out the clock.
 */
export function noteError(
  kind: FailureKind,
  detail?: string | null,
  /**
   * `wanted`: the failure is a play() the listener asked for, rejected. The
   * element's `paused` cannot say so: engines differ on whether a rejected
   * play() leaves it paused.
   */
  opts?: { wanted?: boolean },
): void {
  const attempt = current;
  if (!attempt || attempt.settled) return;
  // Kept even if the retry rescues it and the eventual report is a recovery —
  // "what did it say the first time" is the useful half of a flaky episode.
  attempt.detail = shortDetail(detail) ?? attempt.detail;
  if (failover(kind, attempt, opts?.wanted)) return;
  if (!attempt.retried) retry(kind, attempt);
  else giveUp(kind, attempt);
}

/**
 * The transfer worked and what arrived is not playable.
 *
 * Distinct from noteError because the retry is not just useless here, it is
 * harmful: a second request returns the same bytes, so all it buys is another
 * twelve seconds of the listener waiting on a file that was never going to
 * play. Fail immediately and say so.
 */
export function noteUnplayable(kind: FailureKind, detail?: string | null): void {
  const attempt = current;
  if (!attempt || attempt.settled) return;
  attempt.detail = shortDetail(detail) ?? attempt.detail;
  giveUp(kind, attempt);
}

/** The source the outstanding attempt is on, or null. */
export function watchedSource(): SourceKind | null {
  return current && !current.settled ? current.source : null;
}

/** Whether a load attempt is outstanding — used to decide if an error is ours. */
export function isWatching(): boolean {
  return current !== null && !current.settled;
}

/** Abandon the current attempt without reporting (user changed their mind). */
export function disarmWatchdog(): void {
  if (current) current.settled = true;
  clearTimers();
  current = null;
}

export const __testing = {
  LOAD_TIMEOUT_MS,
  STALL_TIMEOUT_MS,
  FAILOVER_FIRST_BYTE_MS,
  withCacheBuster,
  resetElement,
  hasUserActivation,
  shortDetail,
  /** Drop the wiring count back to zero between tests. */
  resetListeners: () => {
    listenerRefs = 0;
  },
};
