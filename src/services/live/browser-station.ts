import type { Episode } from "@/db/schema";
import { db, deletePreference } from "@/db";
import { LAST_EPISODE_PREF } from "@/db/merge";
import { stopPlayerForLive } from "@/audio/live-session";
import { emit, onHdEvent } from "@/lib/events";
import { usePlayerStore } from "@/stores/player-store";
import { installLiveStation, skipStationBreak } from "@/audio/live-controller";
import { endBridge, playBridge, stopBridge } from "@/audio/engine";
import { breaksMuted, onBreaksMutedChange } from "@/lib/live/breaks-pref";
import { noteSponsor } from "@/services/stats/sponsor-client";
import { currentStartPlan } from "@/audio/outage-gate";
import { fetchServerNow } from "@/lib/live/time-sync";
import { knownSlots, type LiveSchedule, type ProgramSlot } from "@/lib/live/schedule";
import { useLiveStore } from "@/stores/live-store";
import { withPlaySurface } from "@/audio/play-surface";
import { requestStartAt } from "@/audio/requested-start";

/**
 * The live station's real wiring, for the desktop layout: the schedule and
 * clock routes, the ordinary play path (`hd:play-episode`, answered by the
 * layout on every route), the listener's own library rows, and the AM static.
 */

/**
 * The listener's own row for each scheduled show, read ahead of time.
 *
 * Tuning in happens inside a tap, and `play()` must follow it without an
 * await (Safari decides otherwise that the call was not user-initiated), so
 * the Episode cannot be read from IndexedDB at that moment. The rows of every
 * slot the schedule knows are read whenever a new schedule arrives. A show
 * missing from the library — a visitor who deleted it — is played from a row
 * made from the slot itself.
 */
const rows = new Map<string, Episode>();

async function prefetch(schedule: LiveSchedule): Promise<void> {
  await readAheadRows(knownSlots(schedule));
}

/**
 * Read these slots' rows ahead, as the schedule's are: "Last night" (2026-11-29)
 * lists the day before, which the schedule does not know, and a tap on one
 * must find the listener's own row without an await (a stand-in has no id, so
 * it never reaches history nor `last-episode-id`).
 */
export async function readAheadRows(slots: readonly Pick<ProgramSlot, "fileHash">[]): Promise<void> {
  const hashes = slots
    .map((s) => s.fileHash)
    .filter((h) => !rows.has(h));
  if (hashes.length === 0) return;
  try {
    const found = await db.episodes.where("fileHash").anyOf(hashes).toArray();
    for (const ep of found) {
      rows.set(ep.fileHash, ep);
      adoptRow(ep);
    }
  } catch {
    /* no IndexedDB: slots stand in for rows */
  }
}

/**
 * The player is on a slot-made stand-in for `row`'s show: hand it the real row.
 *
 * A first-time listener tunes in before the library has finished seeding, so
 * the show on the air has no row yet and plays from its slot. That episode has
 * no id, and an episode without one is never saved as `last-episode-id` nor
 * written to history — a reload came back to an empty player, with nothing
 * for ▶ to resume. Same show, same file: only the object changes, so nothing
 * restarts and the station does not read it as the listener picking a show.
 */
function adoptRow(row: Episode): void {
  const cur = usePlayerStore.getState().currentEpisode;
  if (cur && cur.id == null && cur.fileHash === row.fileHash && row.id != null) {
    usePlayerStore.setState({ currentEpisode: row });
  }
}

/** An Episode for a slot the library does not hold. Never saved anywhere. */
export function episodeFromSlot(slot: ProgramSlot): Episode {
  // fileHash is `archive:{identifier}:{fileName}` (src/db/identity.ts).
  const [, identifier = "", ...rest] = slot.fileHash.split(":");
  const fileName = rest.join(":");
  return {
    fileHash: slot.fileHash,
    fileName,
    filePath: slot.sourceUrl ?? "",
    fileSize: 0,
    title: slot.title,
    airDate: slot.airDate ?? undefined,
    guestName: slot.guestName ?? undefined,
    showType: (slot.showType as Episode["showType"]) ?? undefined,
    duration: slot.duration,
    sourceUrl: slot.sourceUrl ?? undefined,
    source: "archive",
    archiveIdentifier: identifier || undefined,
    createdAt: 0,
    updatedAt: 0,
  };
}

/**
 * "Missed it? Play from the start" in Tonight's log (2026-11-28): a show the
 * station has already aired, played from 0:00 through the ordinary play path.
 *
 * Inside the tap, with no await: the row was read ahead with the schedule
 * (`prefetch`), else the slot stands in for it. The start is asked for at 0
 * (`requestStartAt`), so a saved position halfway through does not decide it.
 * It is a pick from the catalog, so its surface is `library`, never `live`:
 * the station's numbers stay the station's. Picking a show while tuned in
 * leaves the station, as any other pick does (live-controller's player watch).
 */
export function playSlotFromStart(slot: ProgramSlot): void {
  const episode = rows.get(slot.fileHash) ?? episodeFromSlot(slot);
  requestStartAt(slot.fileHash, 0);
  withPlaySurface("library", () => emit("play-episode", episode));
}

/** How much of the next show to fetch ahead: its first seconds at any bitrate here. */
export const PREFETCH_BYTES = 256 * 1024;

/**
 * Fetch the first bytes of `slot`'s show from wherever its start will go
 * (archive.org, or the mirror while archive.org is down), a minute before it
 * airs. It warms the path the element is about to take: archive.org's redirect
 * and storage node, or our mirror's slice cache. The bytes are thrown away.
 * Best effort: a failure here changes nothing.
 */
export async function prefetchSlotStart(slot: ProgramSlot, fetchImpl: typeof fetch = fetch): Promise<void> {
  const plan = currentStartPlan(rows.get(slot.fileHash) ?? episodeFromSlot(slot));
  if (plan.kind !== "play") return;
  try {
    const res = await fetchImpl(plan.source.url, {
      headers: { Range: `bytes=0-${PREFETCH_BYTES - 1}` },
      credentials: "omit",
      signal: AbortSignal.timeout(20_000),
    });
    await res.arrayBuffer();
  } catch {
    /* best effort */
  }
}

async function fetchSchedule(): Promise<LiveSchedule | null> {
  try {
    const res = await fetch("/api/live/schedule", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as LiveSchedule;
  } catch {
    return null;
  }
}

export function installBrowserLiveStation(): () => void {
  const offStation = installLiveStation({
    fetchSchedule,
    fetchServerNow,
    startEpisode: (episode) => withPlaySurface("live", () => emit("play-episode", episode)),
    resolveEpisode: (slot) => rows.get(slot.fileHash) ?? episodeFromSlot(slot),
    // Leaving clears the show from the player and from what a reload restores:
    // the layout re-primes `last-episode-id` on every load, so without this
    // the station's show came back in the bottom player after a refresh.
    leavePlayer: () => {
      stopPlayerForLive();
      void deletePreference(LAST_EPISODE_PREF).catch(() => {});
    },
    // The bridge between shows is the player's own element (engine.ts).
    stationId: { start: (spotUrl) => playBridge(spotUrl), stop: endBridge, release: stopBridge },
    breaksMuted,
    onBreakAired: (b) => noteSponsor(b.spot, "air", "heard", b.id),
    prefetch: (slot) => void prefetchSlotStart(slot),
  });
  const held = useLiveStore.getState().schedule;
  if (held) void prefetch(held);
  const offPrefetch = useLiveStore.subscribe((s, prev) => {
    if (s.schedule && s.schedule !== prev.schedule) void prefetch(s.schedule);
  });
  // The library seeds after the first schedule on a first visit: read again.
  const offSeed = onHdEvent("seed-settled", () => {
    const s = useLiveStore.getState().schedule;
    if (s) void prefetch(s);
  });
  // Muting breaks mid-spot drops it for the station ID at once.
  const offMute = onBreaksMutedChange(() => {
    if (breaksMuted()) skipStationBreak();
  });
  return () => {
    offMute();
    offPrefetch();
    offSeed();
    offStation();
  };
}
