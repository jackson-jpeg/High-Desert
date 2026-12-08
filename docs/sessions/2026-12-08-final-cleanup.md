# High Desert: final cleanup before Maintenance Mode (handoff, 2026-12-08 ~01:30 UTC)

Session claude-high-desert-1. Asked for by Jackson ("write your handoff now").
Nothing below is deployed yet unless it says live.

## Done

- **Nibiki thanks posted** in the phone lines, word for word as Jackson sent
  it, read back from the public stream (live, 2026-12-07 23:07 UTC).
- **Final sweep of highdesert.space** (Playwright, 390 and 1280, both looks):
  - SEO crawl: 50 pages, 905 links, no findings.
  - CSP: clean on 9 routes.
  - archive.org playback plays.
  - Live tunes in.
  - No mixed content and no broken links.
  - Found the show-page phone header problem (fixed below).
- **Committed, gated piecemeal, not yet deployed** (branch `lib-phone`, worktrees
  `/root/hd-lib` and `/root/hd-health`, head `bd79f13`):
  - `440c05b` Show pages on a phone: Tonight and Topics hide below 640 px (a bare
    `inline-flex` beat `hidden`); nav links and Open in High Desert stay on one line.
  - `33acd98` `/api/archive/health` probes a real catalog file (HEAD through
    /download), up only on a 2xx. It asked `/metadata/` (a 404) and called
    anything under 500 up. Note: this is stricter, so a failing /download now
    reads as an outage (banner, unpinned shows refused).
  - `236e022` + `aef6e0c` + `966fb86` Sync, easy to find:
    - Start > Sync with Another Device, and a Your Devices card on Stats > You.
    - One offer at 5 favorites.
    - A QR code and a link `highdesert.space/sync#HD-...`. The code sits after
      the `#`, so no browser sends it to a server; opening the link connects
      that device. Typing the code still works.
    - Deps: `uqr` (dependency), `jsqr` (dev, the test decodes the QR).
  - `e85f39f` Phone Library at 375 px:
    - The sort row is one line that scrolls sideways.
    - Phones get a short search hint.
    - The Win98 taskbar fits: each place is as wide as its word, and the tray
      count sits over the clock.
    - No empty gray strip under the sort row.
  - `f01b69c` deploy.sh tells the phone lines (Jackson's standing rule):
    - A station warning before every restart.
    - An apology once verified (`after-rollback` after a rollback).
    - `scripts/station-notice.mjs`, `HD_NOTICE_CMD`, written into CLAUDE.md.
  - `bd79f13` NEXT: the Christmas Eve check is dated 2026-12-23, so the foreman
    skips it until then.
- **Checks so far:**
  - 15 new mutations, every one red.
  - Targeted tests pass: sync 7, library and taskbar 261, deploy and notice 34,
    archive 29.
  - Typecheck and the production build passed on `aef6e0c`.
- **Measured, nothing changed:**
  - High Desert uses about 0.8 GB of 16 GB RAM (~5%) and ~1% of box CPU,
    leaving out the nightly mutation run, which is exempt.
  - `/var/cache/highdesert-mirror` is 21 GB (the nginx fill cache, capped at 20g).
  - `/var/lib/highdesert-mirror` is 16 GB.
- **Joseph K.:** no sure chat-name match. Inbox 02f42838 is filed for Jackson,
  and Jackson has messaged Joseph himself. The item still reads as a to-do and
  was not marked "sent, waiting".
- **Most Finished** already has a floor of 5 plays (`MIN_FINISH_PLAYS`);
  production shows it working. Raise it only if the lead names a number.

## Standing tasks (carry these into Maintenance Mode)

- **Christmas Eve check, 2026-12-23 (UTC afternoon or later):** open
  `https://highdesert.space/tonight/2026-12-24`. Once the day freezes (a day
  ahead) it must list Ramona Bell's Christmas Eve (1997-12-24, 15 min),
  allowed by `ON_ITS_DATE_ONLY` (`docs/hosts.md`, 1c70d47). Not there:
  read `live_days` for 2026-12-24 and `isAirable`, fix, deploy. It cannot be
  done before the 23rd; NEXT says so under the item.
- **Joseph K.'s supporter badge (Inbox 02f42838):** waiting on Jackson to relay
  Joseph's chat name. Jackson messaged Joseph himself. When the name comes:
  `POST /live-api/admin/supporter {name, tier}` on loopback with
  `LIVE_ADMIN_TOKEN` (`docs/admin-console.md`). The tier comes from his gifts'
  total (`TIERS` in `src/lib/support/supporters.ts`). Check the board shows him
  as first name plus last initial only.
- **The downtime chat rule (Jackson, standing):** any time highdesert.space
  goes down, even for seconds, the phone lines get a station warning before
  and an apology after.
  - `scripts/deploy.sh` does it itself once `f01b69c` is deployed:
    `scripts/station-notice.mjs before|after|after-rollback`.
  - Any other restart of `highdesert` by hand: run
    `node scripts/station-notice.mjs before` first and `... after` once it is
    back.
  - A chat restart (`deploy-live.sh`): post after it.
  - Check the deploy's output for "was not posted", and post by hand if you
    see it.

## In flight

- **Full gate on `bd79f13`** in `/root/hd-health` (background):
  - lint, typecheck, four vitest shards, then the build.
  - Logs: `/root/scratch/hd-final/k-*.log`.
  - Lint's last failure was linting a leftover build folder (`.next-final`,
    1,007 errors, none in `src/`); the folder is removed and lint is
    re-running. The build at the end of the gate recreates it, so lint runs
    before the build.
  - Earlier runs failed only on load timeouts, a 45-minute heavy cap and missing
    chat-service packages (now installed). The last real lint error is fixed in
    `966fb86`.
- **Scratch database `hd_stress_scratch`** (owner `highdesert_test`) is created
  with the schema and 60 returning browsers seeded. Load script:
  `/root/scratch/hd-final/stress/load.mjs`.

## Held: heavy paused until 2026-12-08 08:00 UTC (the lead, CPU allowance 0%)

- Gate on `bd79f13`: lint 0 errors (the earlier lint failure was a leftover
  `.next-final` being linted), typecheck OK. Shards 1 and 2 failed only on
  timeouts from the starved box (`no-em-dash`, `route-headings`,
  `presence-surfaces`, `library-url-page`, `mutate-select`, `e2e-tokens`).
  Shard 3 was refused by the pause; shard 4 and the build are not run.
- When heavy reopens:
  1. Rerun those six files.
  2. Rerun shards 3 and 4.
  3. Run `HD_DIST_DIR=.next-final npm run build`.
  4. Run `returning-visitor.test.ts` and the mutation `returning-keeps-evidence`
     (`3c0a03b`, on `lib-phone` in `/root/hd-lib`; move hd-health up to it
     first).
- **Returning check (problem d57d4836), the lead approved:**
  - It failed three times. Dec 2 and Dec 4 were WebKit navigation noise,
    fixed Dec 6 (5fa9678).
  - Dec 7 09:01 was Chromium's Stats not showing within 25 s, cause unknown.
    The nightly mutation run had ended at 08:57, and the box was about 45 to
    65% busy.
  - `3c0a03b` keeps each failing run's evidence. The 25 s limit stays.
- **After the deploy (the lead):**
  - Find why Stats takes 7.6 s under load and fix it. Measure first.
  - Turn off the nightly mutation run (`highdesert-mutations.timer`) when
    Maintenance Mode starts: full tests only before a release.

## Next, in order

1. When the gate is green:
   - Push `lib-phone` to main, `git pull` in `/root/High-Desert`, then
     `bash scripts/deploy.sh`. It posts the station warning and apology itself;
     check its output for "not posted".
   - Read back on production at 375 and 1280, both looks:
     - show pages, with three nav links;
     - the Library sort row, taskbar and search hint;
     - `/api/archive/health` reading `status: 200`;
     - Start > Sync, the Stats card, the QR and a `/sync#` link connecting.
   - Run `check:seo` and `check:csp` against production.
   - Send the screens to the lead (`mac deliver`).
2. **Stats stress test** (the lead):
   - Start a local `next start` from the `.next-final` build on a free port
     against `hd_stress_scratch`, never production.
   - Run `BASE=http://127.0.0.1:<port> node load.mjs` through heavy:
     300 listeners for 10 min.
   - Compare online, listening, plays, views, minutes and new vs returning with
     the truth (`result.json`).
   - Then `dropdb hd_stress_scratch` and stop the server.
3. Run the 18-pass mutation check once through heavy. Let the envelope job
   finish (16 `source = 'better'` rows), then disable
   `highdesert-level-envelopes.timer`.
4. Write Maintenance Mode at the top of `docs/NEXT.md`:
   - a Monday check-in;
   - real bug fixes only;
   - the mutation check only before a release;
   - no new features or jobs;
   - the dated tasks: Joseph's badge when Jackson relays his name, and the
     Christmas Eve check on 2026-12-23.
5. Clean up:
   - the worktrees `/root/hd-views`, `/root/hd-health` and `/root/hd-lib`;
   - `/root/scratch/hd-final`;
   - `.next-final`.
   Then report to the lead in 10 lines.

## Blocks hit this session

- The `pipefail` hook rewrites piped commands (expected).
- The npm hook blocked `cd services/live && npm ci` after a `;`, because it
  could not tell the directory. `npm --prefix /root/hd-health/services/live ci`
  worked.
- The auto-mode classifier refused a broad `pkill -P $(pgrep -f ...)`. That was
  right: I looked instead, and nothing was left over.
- heavy capped a test shard at 45 min under load. Four shards now.

Mac: not touched this session.
