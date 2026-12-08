# High Desert: final cleanup before Maintenance Mode (handoff, 2026-12-08)

Session claude-high-desert-1, for the lead's Maintenance Mode instruction
(2026-12-07 20:47 UTC). High Desert is now in Maintenance Mode (top of
`docs/NEXT.md`).

## Done, live (f39f71d, deployed 2026-12-08 05:57 UTC)

- **Show pages on a phone** (440c05b): Tonight and Topics hide below 640 px; the
  nav fits on one line.
- **`/api/archive/health`** (33acd98) probes a real catalog file through
  /download, so it reads up only on a 2xx. It reads `status: 200` live. It is
  stricter now, so a failing /download reads as an outage.
- **Sync, easy to find** (236e022, aef6e0c, 966fb86):
  - Start > Sync with Another Device;
  - a Your Devices card on Stats > You;
  - one offer at 5 favorites;
  - a QR code and a `highdesert.space/sync#HD-...` link (the code stays after
    the `#`, so it never reaches a server).
- **Phone Library at 375 px** (e85f39f): a one-line sort row, a short search
  hint, and a Win98 taskbar that fits.
- **deploy.sh posts to the phone lines** (f01b69c): a station warning before
  every restart and an apology after. This deploy posted both, read back on
  the public stream.
- **The returning check keeps each failing run's evidence** (3c0a03b): it
  writes `failures/` next to its result, keeping the newest 20. The 25 s
  limit stays.
- **Joseph K. is $55** (a1d21a6, `gifts: [50, 5]`). That is the only place
  his total lives. sang3r's Supporters tab reads it through
  `donor-shoutout.mjs --status`, which reads back `amount: 55`.
- **The envelope job finished the catalog** (1,412 of 1,412). Its timer is
  disabled.
- **The gate on f39f71d:**
  - lint 0 errors, typecheck OK;
  - all 4 vitest shards (shards 1 and 2 had only load timeouts, rerun alone
    and passing);
  - the production build;
  - the `returning-keeps-evidence` mutation went red, as it should.
- **Checks after the deploy:**
  - `check:seo`: 50 pages and 907 links, no findings.
  - `check:csp`: 9 routes, clean.
  - Screens at 375 and 1280 in both looks, delivered to For Jackson.

## Measured, nothing changed

- **Stats stress test** (300 fake listeners for 10 minutes, a local build on a
  throwaway database, never production). Every figure equals what the server
  accepted:
  - online and listening match the truth exactly from minute 8 on;
  - plays 215, visitors 300 (60 returning, 240 new), views 334, minutes
    3,072.

  The script's own "want" had two errors, both in the script:
  - it counted a padded 200 KB play as bad, though it was a valid play;
  - it left out the duplicate heartbeats it sent itself.

  The database was dropped afterwards.
- **"Stats takes 7.6 s under load":** this is not the page.
  - A primed revisit of `/stats?tab=you` draws "Your Listening" in 0.4 s, and
    in 1.9 s with the CPU throttled 6x.
  - No request takes over 300 ms, and the CPU profile has no hot function.
  - The numbers come from IndexedDB, not the server.
  - The 7.6 s was the status check's own headless Chromium (`nice -n 10` in
    `scripts/status.sh`), starved on a box 45 to 65% busy with 8 to 12%
    steal while the nightly mutation run ended.
  - With the nightly run off, that overlap is gone. If it recurs, the
    evidence is in `/var/lib/highdesert-returning/status/failures/`.
- **High Desert's share of the box:** about 1% of CPU, and about 0.8 GB of
  16 GB RAM (about 5%).
- **`/var/cache/highdesert-mirror`:** 21 GB (the nginx fill cache, capped at
  20g).

## Standing tasks

- **Christmas Eve, 2026-12-23 (UTC afternoon or later):** open
  `https://highdesert.space/tonight/2026-12-24`. Once the day freezes, it must
  list Ramona Bell's Christmas Eve (1997-12-24, 15 min), which is allowed by
  `ON_ITS_DATE_ONLY` (`docs/hosts.md`). If it is not there, read `live_days`
  for 2026-12-24 and `isAirable`, then fix and deploy.
- **Joseph K.'s badge (Inbox 02f42838):** wait for Jackson to relay Joseph's
  chat name. Then `POST /live-api/admin/supporter {name, tier: "mels-hole"}` on
  loopback with `LIVE_ADMIN_TOKEN` (`docs/admin-console.md`). Check that the
  board shows "Joseph K." only.
- **The downtime rule (Jackson):** every outage, even of seconds, gets a
  station warning before and an apology after.
  - `deploy.sh` does both itself; check its output for "not posted".
  - For a restart by hand, run `node scripts/station-notice.mjs before`, then
    `... after` once the site is back.

## Maintenance Mode

- **A Monday check-in:** status, playback, the error log and open feedback.
- **Real bug fixes only.** No features and no new jobs.
- **The full mutation run only before a release.** `highdesert-mutations.timer`
  is disabled.
  - Status's `mutations` line will WARN once the last run is over 3 days old.
    That is expected.
- **This session's final full run** (f39f71d, 06:19 to 10:56 UTC): 1,631 of
  1,633 red. The other two were STALE, not survivors:
  - `live-bridge-no-duration` and `moment-media-fragment` pointed at lines
    the time-map commit (4ef46e8) had changed.
  - I re-anchored both in bbb5f0a. A re-run on bbb5f0a went 1,633 of 1,633
    red, with no survivors.
- **After that run:** the timer was disabled and the full-run drop-in
  removed.

## Blocks hit this session

- **The `pipefail` hook rewrites piped commands** (expected).
- **The npm hook blocked `cd services/live && npm ci` after a `;`.** I used
  `npm --prefix <worktree>/services/live ci` instead.
- **The auto-mode classifier refused a broad `pkill -P $(pgrep -f ...)`.** I
  looked instead, and nothing was left running.
- **heavy capped a test shard at 45 minutes under load,** so I split the tests
  into four shards.
- **The lead paused heavy (CPU allowance 0%) from 02:2x to 05:20 UTC.** The
  gate and the nightly mutation batch waited.

## Cleanup

- Worktrees `hd-views`, `hd-health` and `hd-lib` are removed, all merged, and
  their local branches deleted.
- The scratch database is dropped.
- `/root/scratch/hd-final` is removed.

Mac: not touched apart from `mac deliver` and `mac handoff`.
