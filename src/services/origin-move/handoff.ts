/**
 * The move for WebKit: a top-level hand-off (protocol.ts has the why).
 *
 * WebKit partitions the bare frame's IndexedDB, so the only page that can
 * write bare's real library is a top-level page on bare. When the frame
 * answers `partitioned`, www waits for a break (nothing playing, the station
 * not tuned, nothing typed, the tab hidden or idle 2 min: the same breaks a
 * tab updates itself at) and then:
 *
 *   www  location.replace(bare/move-receiver#hd-move=<payload>)
 *        the payload: the export and hd-* keys, a one-time nonce, the path to
 *        come back to; compressed, in the fragment (never sent to a server).
 *        The nonce and the snapshot time are kept in www's sessionStorage.
 *   bare accepts it only from a page on www (document.referrer), runs the
 *        same receiveMove as the frame (seed, merge, verify), and
 *        location.replace(www<path>#hd-moved=<nonce>) or #hd-move-failed=<nonce>.
 *   www  marks itself moved only when that nonce is the one it kept.
 *
 * At most one hand-off a day (HANDOFF_AT), so a move that keeps failing never
 * bounces a listener's page about. Nothing is deleted anywhere.
 */
import { IDLE_MS } from "@/services/build/stale-tab";
import { safeGetItem, safeRemoveItem, safeSetItem } from "@/lib/utils/safe-storage";
import { RECEIVER_PATH, type ToReceiver } from "./protocol";

export const HANDOFF_PARAM = "hd-move";
export const RETURN_OK = "hd-moved";
export const RETURN_FAILED = "hd-move-failed";
/** sessionStorage on www: the hand-off in flight, {nonce, at}. */
export const HANDOFF_PENDING = "hd-move-pending";
/** localStorage on www: when the last hand-off left. */
export const HANDOFF_AT = "hd-move-handoff-at";
export const HANDOFF_EVERY_MS = 24 * 3600_000;
/** WebKit carried 2 MB in a fragment (measured 2026-12-04); stay well under. */
export const MAX_FRAGMENT = 1_500_000;

export type Payload = ToReceiver & { nonce: string; ret: string };

// ---- encoding: JSON, deflate-raw where the browser has it, base64url ----

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: ReadableWritablePair<Uint8Array, BufferSource>,
): Promise<Uint8Array<ArrayBuffer>> {
  const source = new ReadableStream<BufferSource>({
    start(c) {
      c.enqueue(bytes);
      c.close();
    },
  });
  const body = source.pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function encodePayload(p: Payload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(p));
  if (typeof CompressionStream === "function") {
    return "z." + toB64url(await pipe(json, new CompressionStream("deflate-raw")));
  }
  return "j." + toB64url(json);
}

export async function decodePayload(s: string): Promise<Payload | null> {
  try {
    const [kind, body] = [s.slice(0, 2), s.slice(2)];
    let bytes = fromB64url(body);
    if (kind === "z.") bytes = await pipe(bytes, new DecompressionStream("deflate-raw"));
    else if (kind !== "j.") return null;
    const p = JSON.parse(new TextDecoder().decode(bytes)) as Payload;
    if (!p || p.type !== "hd-move" || typeof p.nonce !== "string" || typeof p.ret !== "string") return null;
    return p;
  } catch {
    return null;
  }
}

/** Only a path on www to come back to: never another host ("//evil", "https:"). */
export function safeReturnPath(ret: string): string {
  return /^\/(?![/\\])/.test(ret) ? ret : "/";
}

/** The fragment's one parameter, or null. */
export function fragmentParam(hash: string, name: string): string | null {
  const prefix = `#${name}=`;
  return hash.startsWith(prefix) ? hash.slice(prefix.length) : null;
}

// ---- www: when to leave, leaving, and coming back ----

export interface BreakState {
  playing: boolean;
  liveTuned: boolean;
  hidden: boolean;
  idleMs: number;
  typing: boolean;
}

/** Pure: a page may be swapped out now. Never with sound or the station on. */
export function handoffBreak(s: BreakState): boolean {
  if (s.playing || s.liveTuned || s.typing) return false;
  return s.hidden || s.idleMs >= IDLE_MS;
}

/** Pure: has a day passed since the last hand-off left? */
export function handoffDue(lastAt: string | null, now: number): boolean {
  const at = Number(lastAt) || 0;
  return now - at >= HANDOFF_EVERY_MS;
}

/** www: write the pending record and leave for bare. False if it cannot go. */
export async function leaveForBare(
  bare: string,
  move: ToReceiver,
  snapshotAt: number,
  loc: Pick<Location, "pathname" | "search" | "replace">,
  now: number = Date.now(),
): Promise<boolean> {
  const nonce = crypto.randomUUID();
  const ret = safeReturnPath(loc.pathname + loc.search);
  const frag = await encodePayload({ ...move, nonce, ret });
  if (frag.length > MAX_FRAGMENT) return false;
  if (!safeSetItem("session", HANDOFF_PENDING, JSON.stringify({ nonce, at: snapshotAt }))) return false;
  safeSetItem("local", HANDOFF_AT, String(now));
  loc.replace(`${bare}${RECEIVER_PATH}#${HANDOFF_PARAM}=${frag}`);
  return true;
}

/**
 * www, on load: a hand-off coming back. Returns the snapshot time to mark
 * moved at when bare proved it with this tab's own nonce; null otherwise (no
 * return, a failure, or a nonce this tab never sent). Always clears the
 * fragment and the pending record.
 */
export function takeReturn(
  loc: Pick<Location, "hash" | "pathname" | "search">,
  history: Pick<History, "replaceState" | "state">,
): { ok: true; at: number } | { ok: false; reason: string } | null {
  const okNonce = fragmentParam(loc.hash, RETURN_OK);
  const failed = fragmentParam(loc.hash, RETURN_FAILED);
  if (okNonce === null && failed === null) return null;
  history.replaceState(history.state, "", loc.pathname + loc.search);
  const raw = safeGetItem("session", HANDOFF_PENDING);
  safeRemoveItem("session", HANDOFF_PENDING);
  let pending: { nonce?: unknown; at?: unknown } = {};
  try {
    pending = JSON.parse(raw ?? "{}");
  } catch {}
  if (failed !== null) return { ok: false, reason: decodeURIComponent(failed.split(".").slice(1).join(".")) || "failed" };
  if (typeof pending.nonce !== "string" || okNonce !== pending.nonce) return { ok: false, reason: "nonce" };
  return { ok: true, at: Number(pending.at) || 0 };
}

// ---- bare: the top-level receiver ----

/**
 * bare, top level: take the hand-off, run `receive`, and send the page back.
 * Refused (nothing written) unless it came from a page on www.
 */
export async function receiveHandoff(
  win: { location: Pick<Location, "hash" | "replace">; document: Pick<Document, "referrer"> },
  www: string,
  receive: (msg: ToReceiver) => Promise<{ ok: boolean; reason?: string }>,
): Promise<"none" | "ok" | "refused"> {
  const frag = fragmentParam(win.location.hash, HANDOFF_PARAM);
  if (frag === null) return "none";
  let from = "";
  try {
    from = new URL(win.document.referrer).origin;
  } catch {}
  const p = await decodePayload(frag);
  if (from !== www || !p) {
    // Not from www, or unreadable: write nothing; go to www's front page.
    win.location.replace(`${www}/`);
    return "refused";
  }
  const back = `${www}${safeReturnPath(p.ret)}`;
  const nonce = encodeURIComponent(p.nonce);
  let reply: { ok: boolean; reason?: string };
  try {
    reply = await receive({ type: "hd-move", data: p.data, local: p.local });
  } catch (err) {
    reply = { ok: false, reason: String(err) };
  }
  win.location.replace(
    reply.ok ? `${back}#${RETURN_OK}=${nonce}` : `${back}#${RETURN_FAILED}=${nonce}.${encodeURIComponent(reply.reason ?? "")}`,
  );
  return reply.ok ? "ok" : "refused";
}
