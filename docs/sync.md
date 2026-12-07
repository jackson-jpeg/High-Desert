# Sync with another device (2026-12-07)

Jackson's answer to the call-in lines' item 5 ("a) yes b) free", Inbox
04c14971): a sync code, free for everyone. No account, no password.

## How it works

- **The code** (`src/services/sync/sync-code.ts`): 20 random Crockford base32
  characters, 100 bits, shown `HD-XXXX-XXXX-XXXX-XXXX-XXXX`. Typing forgives
  case, dashes, spaces, O for 0, I and L for 1.
- **The box**: the Export file (`buildUserDataExport`), gzipped where the
  browser can, sealed with AES-GCM 256 under a key HKDF-derived from the code,
  a fresh IV each upload, and the box id as additional data. The server files
  it under SHA-256 of the code. It never sees the code and cannot read the box.
- **A sync** (`src/services/sync/sync-client.ts`): GET the box, open it, merge
  it with the Import's own add-only merge (`importUserData`), then PUT this
  browser's Export on the version it read. A box that moved on in between is
  a 409 and the round runs once more on the newer box. Typing a code from
  another device needs its box to exist (a mistyped code is never a new box).
- **When**: a browser with a code syncs quietly 15 s after each page load
  (`AUTO_SYNC_DELAY_MS`, `SyncHost`), and at once from the dialog.
- **Where** (made easy to find 2026-12-07, the lead for Jackson: "Sync is too
  hidden"): Start > Sync with Another Device (Win98, top level), File > Sync
  with Another Device... (desktop, both looks), More > Sync with Another Device
  (phone), and a Your Devices card on Stats > You.
- **The nudge**: once a browser has 5 favorites and no code, one small offer
  ("Keep your favorites everywhere", Set up sync / Not now). Written as offered
  (localStorage `hd-sync-nudged`) before it shows; never again.

## The link and the QR code

Once a device has a code, the dialog shows it as a QR code and a link,
`https://highdesert.space/sync#HD-XXXX-XXXX-XXXX-XXXX-XXXX`
(`src/services/sync/sync-link.ts`, `src/components/sync/SyncQr.tsx`, drawn in
the browser with `uqr`). The code is in the **fragment**, which no browser sends
to a server: it is in no request and no log. Opening the link (or scanning the
QR with a phone's camera) lands on `/sync`, where `SyncHost` reads the code,
removes it from the address bar with `history.replaceState`, opens the dialog
and connects as if it had been typed (the box must exist). Typing the code
stays as the fallback. `/sync` is not indexed (robots and `noindex`).

## Limits, said in the dialog

- **Only ever adds.** The Import's rules: a rating or favorite this device has
  is kept, a missing one is filled; unfavoriting does not travel.
- The box is capped at 2 MB of ciphertext (413, "too big to sync").
- 180 days without a sync deletes the box (`SYNC_KEEP_DAYS`).

## Server

`/api/sync` (GET `?id=`, PUT `{id, base, iv, enc, data}`, DELETE `{id}`),
`scripts/schema.sql` `sync_boxes`, `src/services/stats/db/sync-boxes.ts`. No
session, address, agent or id of anyone. Reads 30 a minute, writes 20 per 10
minutes per client.

Tests: `src/services/sync/__tests__/`, `src/app/api/sync/__tests__/`,
`src/services/sync/__tests__/sync-boxes.db.test.ts`; mutation ids
`sync-*` in `scripts/mutate-check.mjs`.
