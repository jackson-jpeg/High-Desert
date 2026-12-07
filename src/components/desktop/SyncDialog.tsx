"use client";

import { useEffect, useState } from "react";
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
 * account: a sync code is the key. File > Sync with Another Device... on a
 * desktop, More > Sync on a phone (a Win98 phone reaches More from Start >
 * Settings). A browser that has a code syncs by itself a little after each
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

/** Mounted once by the shell: the dialog when opened, and the quiet sync on load. */
export function SyncHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const fn = () => setOpen(true);
    openers.add(fn);
    const code = savedSyncCode();
    const t = code ? setTimeout(() => void syncNow(code), AUTO_SYNC_DELAY_MS) : null;
    return () => {
      openers.delete(fn);
      if (t) clearTimeout(t);
    };
  }, []);
  if (!open) return null;
  return <SyncDialog onClose={() => setOpen(false)} />;
}

function summaryText(r: SyncResult & { ok: true }): string {
  const m = r.merged;
  if (!m) return "Synced.";
  const added = m.favourites + m.ratings + m.flags + m.positions + m.history + m.bookmarks + m.playlistsCreated + m.playlistsExtended;
  return added ? `Synced. ${added} ${added === 1 ? "thing" : "things"} came over from your other device.` : "Synced. Nothing new from your other device.";
}

function SyncDialog({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState<string | null>(() => savedSyncCode());
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; alert: boolean } | null>(null);
  const [at, setAt] = useState<number | null>(() => lastSyncedAt());
  const [copied, setCopied] = useState(false);

  const go = async (bare: string, mustExist: boolean) => {
    setBusy(true);
    setNote(null);
    const r = await syncNow(bare, { mustExist });
    setBusy(false);
    if (r.ok) {
      setCode(bare);
      setAt(r.at);
      setNote({ text: summaryText(r), alert: false });
    } else {
      setNote({ text: SYNC_FAILURE_TEXT[r.reason], alert: true });
    }
  };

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
      await navigator.clipboard.writeText(formatSyncCode(code));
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
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-hd-caption text-bevel-dark">Your sync code</span>
              <code data-testid="sync-code" className="w98-inset-dark bg-inset-well text-desert-amber text-hd-title px-2 py-1 select-all tracking-wider">
                {formatSyncCode(code)}
              </code>
              <Button onClick={copy} data-testid="sync-copy">
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="text-hd-caption text-bevel-dark">On your other device, open Sync with Another Device and enter this code.</p>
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
            <div className="flex gap-2">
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
