/**
 * The www half of the one-time move (protocol.ts has the why).
 *
 * Runs once the library has settled, on www only, whenever www holds
 * anything newer than the last proven move (needsMove):
 * builds the portable export and the `hd-*` localStorage keys, opens a hidden
 * frame on bare, waits for it to say it is ready, hands the data over, and
 * marks itself moved only when the frame reports the merge verified. Anything
 * else (a timeout, a refusal, a frame that never loads) leaves www untouched,
 * and the next visit tries again. It never deletes or changes www's data.
 *
 * WebKit: the frame answers `partitioned`, and the move goes top level at
 * the next break instead (handoff.ts). The page that comes back from it is
 * marked moved here, only on this tab's own nonce.
 */
import { buildUserDataExport } from "@/services/user-data/portable";
import { safeGetItem, safeSetItem } from "@/lib/utils/safe-storage";
import { usePlayerStore } from "@/stores/player-store";
import { useLiveStore } from "@/stores/live-store";
import { HANDOFF_AT, handoffBreak, handoffDue, leaveForBare, takeReturn, type BreakState } from "./handoff";
import {
  MOVE_DONE_KEY,
  MOVE_RECORD_VERSION,
  RECEIVER_PATH,
  bareOriginFor,
  carriedLocal,
  hasAnything,
  needsMove,
  type FromReceiver,
  type ToReceiver,
} from "./protocol";

export const MOVE_TIMEOUT_MS = 60_000;

export type MoveOutcome =
  | { moved: true; history: number; favourites: number; localCopied: number }
  | { moved: true; via: "handoff" }
  | { moved: false; reason: string };

let running: Promise<MoveOutcome> | null = null;

/**
 * The fragment the page arrived with, read when this module loads: by the
 * time the library settles, the Library's own URL writes may have replaced
 * the address and dropped a hand-off's `#hd-moved=`.
 */
let arrivedHash = typeof window === "undefined" ? "" : window.location.hash;

/** The layout's call: once per page, on www only, until proven. */
export function startMoveToBare(): Promise<MoveOutcome> {
  running ??= moveToBare().catch((err) => ({ moved: false as const, reason: String(err) }));
  return running;
}

/** Tests only. */
export function resetMoveForTests(hash = ""): void {
  running = null;
  arrivedHash = hash;
}

export async function moveToBare(timeoutMs: number = MOVE_TIMEOUT_MS): Promise<MoveOutcome> {
  if (typeof window === "undefined") return { moved: false, reason: "no-window" };
  const bare = bareOriginFor(window.location);
  if (!bare) return { moved: false, reason: "not-www" };
  const hash = arrivedHash;
  arrivedHash = "";
  const back = takeReturn(
    { hash, pathname: window.location.pathname, search: window.location.search },
    {
      get state() {
        return window.history.state;
      },
      // Clear the fragment only if it is still the address's own.
      replaceState: (state, unused, url) => {
        if (window.location.hash === hash) window.history.replaceState(state, unused, url);
      },
    },
  );
  if (back?.ok) {
    markMoved({ at: back.at, via: "handoff" });
    return { moved: true, via: "handoff" };
  }
  if (back) return { moved: false, reason: `handoff: ${back.reason}` };
  // The record's time is when the snapshot was taken, so a listen written
  // while the move runs is newer than it and moves next time.
  const snapshotAt = Date.now();
  const data = await buildUserDataExport();
  if (!needsMove(window.localStorage.getItem(MOVE_DONE_KEY), data)) return { moved: false, reason: "already-moved" };
  const local = carriedLocal(window.localStorage);
  if (!hasAnything(data, local)) {
    markMoved({ at: snapshotAt, empty: true });
    return { moved: false, reason: "nothing-to-move" };
  }

  const frame = document.createElement("iframe");
  frame.src = `${bare}${RECEIVER_PATH}`;
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.title = "";
  frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";

  try {
    const result = await new Promise<FromReceiver & { type: "hd-move-result" }>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        window.removeEventListener("message", onMessage);
        reject(new Error("timeout"));
      }, timeoutMs);
      function onMessage(e: MessageEvent) {
        if (e.origin !== bare || e.source !== frame.contentWindow) return;
        const msg = e.data as FromReceiver;
        if (msg?.type === "hd-move-ready") {
          const out: ToReceiver = { type: "hd-move", data, local };
          frame.contentWindow!.postMessage(out, bare!);
        } else if (msg?.type === "hd-move-result") {
          window.clearTimeout(timer);
          window.removeEventListener("message", onMessage);
          resolve(msg);
        }
      }
      window.addEventListener("message", onMessage);
      document.body.appendChild(frame);
    });
    if (!result.ok) {
      if (result.reason === "partitioned") scheduleHandoff(bare);
      return { moved: false, reason: result.reason };
    }
    markMoved({ at: snapshotAt, summary: result.summary, localCopied: result.localCopied });
    return {
      moved: true,
      history: result.summary.history,
      favourites: result.summary.favourites,
      localCopied: result.localCopied,
    };
  } catch (err) {
    return { moved: false, reason: err instanceof Error ? err.message : String(err) };
  } finally {
    frame.remove();
  }
}

/** The page's own state for handoffBreak, from the stores and the document. */
function breakState(lastInput: number): BreakState {
  const el = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
  const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && !!el.value;
  return {
    playing: usePlayerStore.getState().playing,
    liveTuned: useLiveStore.getState().tuned,
    hidden: document.visibilityState === "hidden",
    idleMs: Date.now() - lastInput,
    typing,
  };
}

const INPUTS = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"] as const;
export const HANDOFF_CHECK_MS = 15_000;

/** WebKit: watch for a break (at most one hand-off a day), then go top level with a fresh export. */
function scheduleHandoff(bare: string): void {
  if (!handoffDue(safeGetItem("local", HANDOFF_AT), Date.now())) return;
  let lastInput = Date.now();
  let leaving = false;
  const touch = () => void (lastInput = Date.now());
  const stop = () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", consider);
    for (const t of INPUTS) window.removeEventListener(t, touch, true);
  };
  async function consider() {
    if (leaving || !handoffBreak(breakState(lastInput))) return;
    leaving = true;
    stop();
    const snapshotAt = Date.now();
    const data = await buildUserDataExport();
    await leaveForBare(bare, { type: "hd-move", data, local: carriedLocal(window.localStorage) }, snapshotAt, window.location);
  }
  for (const t of INPUTS) window.addEventListener(t, touch, { capture: true, passive: true });
  document.addEventListener("visibilitychange", consider);
  const timer = window.setInterval(consider, HANDOFF_CHECK_MS);
}

/** Storage full or blocked: not marked, so the next visit moves again, which is add-only. */
function markMoved(record: object): void {
  safeSetItem("local", MOVE_DONE_KEY, JSON.stringify({ v: MOVE_RECORD_VERSION, ...record }));
}
