"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db";
import { safeGetItem, safeSetItem } from "@/lib/utils/safe-storage";
import { SyncQr } from "@/components/sync/SyncQr";
import { NUDGE_KEY, SYNC_PATH, codeFromLocation, shouldNudge, syncLink } from "@/services/sync/sync-link";
import { Dialog, Button } from "@/components/win98";
import { formatSyncCode, newSyncCode, normalizeSyncCode } from "@/services/sync/sync-code";
import {
  SYNC_FAILURE_TEXT,
  deleteSyncBox,
  forgetSyncCode,
  lastSyncedAt,
  savedSyncCode,
  syncNow,
  type SyncResult,
} from "@/services/sync/sync-client";

/**
 * Sync with another device (2026-12-07, Jackson: "free", docs/sync.md). No
 * account: a sync code is the key. Start > Sync with Another Device (Win98),
 * File > Sync with Another Device... on a desktop, More > Sync on a phone, and
 * a button on Stats > You. A code shows as a QR code and a link
 * (/sync#HD-..., src/services/sync/sync-link.ts) that connects the device
 * that opens it. A browser that has a code syncs by itself a little after each
 * page load; the dialog syncs at once.
 */

const openers = new Set<() => void>();

export function openSync(): void {
  for (const fn of openers) fn();
}

/** Each visit with a code: one quiet sync once the page has settled. */
export const AUTO_SYNC_DELAY_MS = 15_000;

export const SYNC_INTRO =
  "Keep your favorites, ratings, playlists, bookmarks and your place in each show the same on your phone and your computer. There is no account: a sync code is the key.";
export const SYNC_ADD_ONLY =
  "Syncing only ever adds. A show you unfavorite on one device stays a favorite on the other until you unfavorite it there too.";
export const SYNC_PRIVATE =
  "Your library is locked with the code in this browser before it is sent. The station keeps only the locked copy and cannot read it. Anyone with the code can, so keep it to yourself.";

export const SYNC_NUDGE_TITLE = "Keep your favorites everywhere";
export const SYNC_NUDGE_TEXT =
  "Your favorites live only in this browser. A free sync code keeps them, your ratings and your place in each show the same on your phone and your computer.";

/**
 * Mounted once by the shell: the dialog when opened, a link's code (/sync#HD-...)
 * connected on arrival, the quiet sync on load, and the one-time offer once a
 * listener has 5 favorites and no code.
 */
export function SyncHost() {
  const [open, setOpen] = useState(false);
  const [incoming, setIncoming] = useState<string | null>(null);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  // Never offered, no code: count favorites (the index, not the rows).
  const [watching] = useState(() => typeof window !== "undefined" && !savedSyncCode() && !safeGetItem("local", NUDGE_KEY));
  const favorites = useLiveQuery(() => (watching ? db.episodes.where("favoritedAt").above(0).count() : 0), [watching]);

  useEffect(() => {
    const fn = () => setOpen(true);
    openers.add(fn);
    const linked = codeFromLocation(window.location);
    if (linked) {
      // The code leaves the address bar (and this history entry) at once.
      window.history.replaceState(window.history.state, "", SYNC_PATH);
    }
    const arrived = linked
      ? setTimeout(() => {
          setIncoming(linked);
          setOpen(true);
        }, 0)
      : null;
    const code = linked ? null : savedSyncCode();
    const t = code ? setTimeout(() => void syncNow(code), AUTO_SYNC_DELAY_MS) : null;
    return () => {
      openers.delete(fn);
      if (t) clearTimeout(t);
      if (arrived) clearTimeout(arrived);
    };
  }, []);

  // `watching` already means never offered and no code when the page loaded.
  const nudgeDue = watching && favorites !== undefined && shouldNudge(favorites, false, false);
  useEffect(() => {
    if (nudgeDue) {
      // Written as offered the moment it shows: once, even if the tab closes now.
      safeSetItem("local", NUDGE_KEY, String(Date.now()));
    }
  }, [nudgeDue]);
  const nudge = nudgeDue && !nudgeDismissed;

  if (nudge && !open) {
    return (
      <Dialog open onClose={() => setNudgeDismissed(true)} title={SYNC_NUDGE_TITLE} width="380px">
        <div className="p-4 flex flex-col gap-3 bg-midnight/90" data-testid="sync-nudge">
          <p className="text-hd-body text-desktop-gray">{SYNC_NUDGE_TEXT}</p>
          <div className="flex justify-end gap-2 flex-wrap">
            <Button onClick={() => setNudgeDismissed(true)} data-testid="sync-nudge-later">
              Not now
            </Button>
            <Button
              onClick={() => {
                setNudgeDismissed(true);
                setOpen(true);
              }}
              data-testid="sync-nudge-open"
            >
              Set up sync
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }
  if (!open) return null;
  return (
    <SyncDialog
      incoming={incoming}
      onClose={() => {
        setOpen(false);
        setIncoming(null);
      }}
    />
  );
}

function summaryText(r: SyncResult & { ok: true }): string {
  const m = r.merged;
  if (!m) return "Synced.";
  const added = m.favourites + m.ratings + m.flags + m.positions + m.history + m.bookmarks + m.playlistsCreated + m.playlistsExtended;
  return added ? `Synced. ${added} ${added === 1 ? "thing" : "things"} came over from your other device.` : "Synced. Nothing new from your other device.";
}

function SyncDialog({ onClose, incoming }: { onClose: () => void; incoming: string | null }) {
  const [code, setCode] = useState<string | null>(() => savedSyncCode());
  const [typed, setTyped] = useState("");
  // A link's code is connecting from the first render.
  const [busy, setBusy] = useState(() => !!incoming);
  const [note, setNote] = useState<{ text: string; alert: boolean } | null>(null);
  const [at, setAt] = useState<number | null>(() => lastSyncedAt());
  const [copied, setCopied] = useState(false);

  const settle = (bare: string, r: SyncResult) => {
    setBusy(false);
    if (r.ok) {
      setCode(bare);
      setAt(r.at);
      setNote({ text: summaryText(r), alert: false });
    } else {
      setNote({ text: SYNC_FAILURE_TEXT[r.reason], alert: true });
    }
  };
  const go = async (bare: string, mustExist: boolean) => {
    setBusy(true);
    setNote(null);
    settle(bare, await syncNow(bare, { mustExist }));
  };

  // Opened from a link: connect to that code at once (its box must exist).
  // State changes only when the answer comes back.
  useEffect(() => {
    if (!incoming) return;
    let live = true;
    void syncNow(incoming, { mustExist: true }).then((r) => {
      if (live) settle(incoming, r);
    });
    return () => {
      live = false;
    };
  }, [incoming]);

  const make = () => void go(normalizeSyncCode(newSyncCode())!, false);
  const join = () => {
    const bare = normalizeSyncCode(typed);
    if (!bare) {
      setNote({ text: "That is not a sync code. It looks like HD-7K3M-... with 20 letters and numbers after HD.", alert: true });
      return;
    }
    void go(bare, true);
  };
  const stop = () => {
    forgetSyncCode();
    setCode(null);
    setAt(null);
    setNote({ text: "This device no longer syncs. Your library here is unchanged.", alert: false });
  };
  const remove = async () => {
    if (!code) return;
    setBusy(true);
    const ok = await deleteSyncBox(code);
    setBusy(false);
    if (ok) {
      setCode(null);
      setAt(null);
      setNote({ text: "Deleted from the station. Your library on each device is unchanged.", alert: false });
    } else {
      setNote({ text: SYNC_FAILURE_TEXT.unavailable, alert: true });
    }
  };
  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(syncLink(code, window.location.origin));
      setCopied(true);
    } catch {
      // No clipboard here: the code is on screen to copy by hand.
    }
  };

  return (
    <Dialog open onClose={onClose} title="Sync with Another Device" width="460px">
      <div className="p-4 flex flex-col gap-3 bg-midnight/90" data-testid="sync">
        <p className="text-hd-body text-desktop-gray">{SYNC_INTRO}</p>
        {code ? (
          <>
            <div className="flex items-start gap-3 flex-wrap">
              <SyncQr text={syncLink(code, window.location.origin)} label="QR code for your sync link" />
              <div className="flex flex-col gap-2 min-w-0 flex-1">
                <p className="text-hd-body text-desktop-gray">
                  On your other device, point the camera at this code, or open the link. That device connects by itself.
                </p>
                <a
                  href={syncLink(code, window.location.origin)}
                  data-testid="sync-link"
                  className="text-hd-caption text-signal-blue underline break-all"
                >
                  {syncLink(code, window.location.origin).replace(/^https?:\/\//, "")}
                </a>
                <Button onClick={copy} data-testid="sync-copy">
                  {copied ? "Link copied" : "Copy link"}
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-hd-caption text-bevel-dark">Or type the code</span>
              <code data-testid="sync-code" className="w98-inset-dark bg-inset-well text-desert-amber text-hd-body px-2 py-1 select-all tracking-wider">
                {formatSyncCode(code)}
              </code>
            </div>
            <p className="text-hd-caption text-bevel-dark" data-testid="sync-at">
              {at ? `Last synced ${new Date(at).toLocaleString()}.` : "Not synced yet."}
            </p>
          </>
        ) : (
          <>
            <Button onClick={make} disabled={busy} data-testid="sync-make">
              Make a sync code
            </Button>
            <label htmlFor="hd-sync-code" className="text-hd-body text-desktop-gray">
              Have a code from your other device?
            </label>
            {/* Stacked on a phone: beside the button the code's placeholder
                was cut to "HD-XXXX-XX" (2026-12-22 walk). */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="hd-sync-code"
                data-testid="sync-enter"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="HD-XXXX-XXXX-XXXX-XXXX-XXXX"
                className="flex-1 min-w-0 w98-inset-dark bg-inset-well text-desktop-gray text-hd-body px-2 min-h-touch md:min-h-0"
              />
              <Button onClick={join} disabled={busy || !typed.trim()} data-testid="sync-join">
                Use this code
              </Button>
            </div>
          </>
        )}
        {note && (
          <p className={note.alert ? "text-hd-caption text-desert-amber" : "text-hd-caption text-desktop-gray"} role={note.alert ? "alert" : "status"} data-testid="sync-note">
            {note.text}
          </p>
        )}
        <p className="text-hd-caption text-bevel-dark">{SYNC_ADD_ONLY}</p>
        <p className="text-hd-caption text-bevel-dark">{SYNC_PRIVATE}</p>
        <div className="flex justify-end gap-2 flex-wrap">
          {code && (
            <>
              <Button onClick={remove} disabled={busy} data-testid="sync-delete">
                Delete from the station
              </Button>
              <Button onClick={stop} disabled={busy} data-testid="sync-stop">
                Stop syncing here
              </Button>
              <Button onClick={() => void go(code, false)} disabled={busy} data-testid="sync-now">
                {busy ? "Syncing…" : "Sync now"}
              </Button>
            </>
          )}
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </Dialog>
  );
}
