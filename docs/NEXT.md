# High Desert: what is next

Kept by the working session. Times are UTC. `## Queue` is the work, top
- [x] **Sleep timer + iPhone player (Inbox d3f3ba0e): live 2026-12-22 16:10 UTC as 22484e2**, read back in WebKit + Chromium at 375/390/430, the station reply posted.
- [ ] **Weak phone signal: no skipping, no false error (Inbox 5914bb3a, APPROVED by Jackson 14:3x UTC 12-23):** branch `weak-banner` (3149cc7, /root/hd-sleep). Ships alone (the lead, 14:37). Changed-from mutations run now (after 19:00 by heavy), then full suite, merge, `deploy.sh`; read back `weak-link.spec.ts` Chromium 8, WebKit 2 (reniced), check:seo and check:csp on production.
- [ ] **Next, after the weak-signal deploy (the lead, 15:58 UTC 12-23, for Jackson's "rocket ships"): the Win98 screensaver**, branch `screensaver`, behind a switch: a pixel night drive (moon phase, Nye County time, blinking towers, the show on the dash), one porch light per person online (count only), Share this night. Never over a phone's player, never touches playback or the sleep timer, 30 fps and stops hidden, off in one click and remembered, still under reduced motion. Shots 375/390/430, WebKit + Chromium; pictures and branch to the lead; live only on Jackson's tap. Brief: /var/lib/sanger/hub-messages/claude-high-desert-1-2026-12-23T15-44-13-520Z.md
first, one line per item (the foreman's format); the dated notes below it are
the log, newest first. **No deploy window since 2026-11-17 (Jackson): each
item deploys as soon as its checks pass.**

## Maintenance Mode (Jackson, via the lead, 2026-12-07; in force from 2026-12-08)

High Desert is finished. No new features and no new background jobs.

- **Every Monday, a check-in:** `highdesert-status` (site up, deploy, failures), play one show and tune in to the station, read the error log (`journalctl -u highdesert --since -7d -p err`), and read the open feedback (the Monday digest's "Feedback"). Fix only real bugs.
- **The full mutation run only before a release** (a runtime drop-in with `HD_MUTATIONS_MODE=full`, then `systemctl start --no-block highdesert-mutations`); `highdesert-mutations.timer` is disabled. Run the full suite before any deploy.
- **One standing task:** the Christmas Eve check on 2026-12-23 (Dated, below). Joseph K.'s Mel's Hole badge is done (2026-12-15, Jackson: he is "Puzzled Time Traveler", calling from New Jersey); it is keyed on his caller, so it stays through a rename.
- **Any downtime gets the station notice** before and the apology after; `scripts/deploy.sh` posts both itself.

## Dated (not before the date; the foreman skips this section)

- [x] **release-1300, step 2: deployed** 2bb9f4e at 20:05 UTC 2026-12-22 (warning and apology posted, returning visitor ok in Chromium and WebKit). Read back phone-walk.spec.ts at 375/390/430, both looks, light and dark: 12/12 Chromium, 12/12 WebKit; check:seo and check:csp on production pass.
- [ ] **2026-12-23: Check Christmas Eve:** `/tonight/2026-12-24` lists Ramona Bell's Christmas Eve (1997) once the day freezes, a day ahead.
  - **Dated, not blocked: nothing to do before 2026-12-23.** The station freezes a day only a day ahead (`frozenDay()`), so before 23 December `/tonight/2026-12-24` shows the date's broadcasts, not the frozen program; checked 2026-12-08: the item cannot be done early. Foreman: skip it until 2026-12-23 UTC.

## Ready for Jackson's tap

(The lead, 2026-12-21 01:57 UTC: no new Approve items until 13:00 UTC; then ONE Approve item for High Desert covering what is here. The new look and desktop Listen live went live 2026-12-21 as 67ee23b on Jackson's own taps (62576dcb, 790a04de). A week after, 2026-12-28: read desktop live to tune against `docs/funnel.md`.)

- **Deploy branch `release-1300`** (d76e854: Remind me merged with the tap targets below; the one branch for the 13:00 tap). Not in it: More on the Win98 show pages (`tap-targets`, 3 commits on top; its e2e was not clean by the lead's 12:40 cutoff: one 12 px Dismiss on the outage banner). **Tap targets** (the lead, 09:15 UTC): no control under 44 px on a phone, links in a sentence included (`hd-hit-inline`); 390x844 sweep 0 small targets (was 52), phone-layout e2e 32/32 under the stricter rule, mutations `targets-*` red.
- **Remind me:** from branch `request-reminder`, merged into `tap-targets`. Remind me on the Request Line card saves a calendar file for tonight's 8 PM request, alarm 10 minutes before, link to /live (`src/lib/live/reminder.ts`), counted as `remind-request`; the schema replaces `ui_daily`'s CHECK (applied twice on the test database). Checks green, mutations `remind-*` red. A week after, read it against the `return` step (`docs/request-line.md`).

## Queue

- [x] **release-1300, step 1: the full mutation run** (Jackson APPROVED fd905f15; the lead, 14:51 UTC: the release rule stands). Started 17:4x UTC 2026-12-21 in `/root/hd-mut1300` (d76e854); PASSED 07:46 UTC 12-22, all 1,704 red. Step 2 is under Dated.
- [x] **After 19:00 UTC (peak), on `tap-targets`:** (1) the outage banner's Dismiss is 12x21 on a phone (`OfflineIndicator.tsx`): 44 px; (2) Win98 dialogs taller than a landscape phone (Display Properties at 844x390 cuts its title and OK): cap at the screen and scroll the body; make phone-layout fail on a dialog cut top and bottom; (3) e2e still sets the old swipe key (`hd-swipe-tip`, now `hd-swipe-tip-seen`); (4) rerun phone-layout in full, then the show-page More goes in the next Approve item.
  - Progress 00:46 UTC: (1) (2) (3) done on `tap-targets` (0ab1f7b + the Night Display sheet, which the new "cut" rule also caught); 5 new mutations red; lint, typecheck, build green; (4) full phone-layout rerun on a local build: 24/24 Chromium, 24/24 WebKit (01:4x UTC 12-22). `tap-targets` at 28c4dc9 is pushed and ready for the lead's next Approve item (show-page More + these fixes); it needs its own full mutation run before it ships. fd905f15 (release-1300) approved by Jackson 16:01 UTC 12-21.

- [x] **URGENT (Jackson via the lead, 2026-12-21 02:57 UTC): fix the phone layout of the new look, forward, no rollback.** Branch `phone-fix`. Sweep every route, menu, sheet and state at 375x667, 390x844, 430x932 and one landscape, Win98 and Night, WebKit and Chromium; fix clipped or overlapping controls, mixed type, desktop scrollbars, the tall bottom stack, banners over content, taps under 44 px; add `e2e/phone-layout.spec.ts` (overflow, overlap, clipping on every route and menu); deploy; before/after shots to the lead; report every 30 min.
  - [x] 1. Before sweep of production, every route and menu, both looks, 4 sizes, WebKit and Chromium (done 03:30 UTC: 423 states, shots in /root/scratch/hd-phone/before/, no overflow; clipping, stacking, fonts, landscape gets the desktop layout, Start menu off the top, WebKit scrollbars; all sent to step 2).
  - [x] 2. Fix on `phone-fix` (/root/hd-views-merge): Night's phone structure for both looks, every defect named, `e2e/phone-layout.spec.ts` (agent running since 03:05 UTC).
  - [x] 3. Review after shots, full checks through heavy, deploy with deploy.sh, read back at 390x844, before/after shots to the lead.
    - Stage 1 live 2026-12-21 06:20 UTC as 91853aa (phone-layout e2e 16/16 Chromium, 4/4 WebKit; vitest green; read back at 390x844 both looks, both browsers, no overflow). Shots: For Jackson, "2026-12-21 High Desert phone fix stage 1".
  - [x] 4. Stage 2 on `phone-fix`: Explore shrinking the list, swipe tip on an empty search, Dial (Night year row cut, Day signal meter, Night LIVE NOW card), Night message times, Stats "You" hint, the "Calling from" field, the show page intro band, emoji icons in More, the on-air strip title cut, a first visit flashing "No episodes in the library yet" while seeding, the expanded player.
    - Stage 2 live 2026-12-21 08:55 UTC as c8165f7 (31 new mutations red; vitest, typecheck, lint green; phone-layout e2e 16/16 Chromium, 4/4 WebKit; read back on production at 4 sizes, both looks, both browsers: no overflow, offscreen or scrollbars). Shots: For Jackson, "2026-12-21 High Desert phone fix stage 2". Card titles past one line end in an ellipsis by design (fixed-height virtual rows).

- [x] Edited better copies (the lead, Inbox 3386fb4d): 14 more shows play an edited copy through a time map checked against the audio, 16 in all; the station keeps the rip for them. Live f127a49, read back 2026-12-07 (show page `#t=` converted; the app played the copy from the shared moment, 50:10 of the rip's 2:07:59).
- [x] Problem c8fce546: the nightly mutation run on 60f44f2 read all 1,605 red; gone from triage (2026-12-07).
- [x] **Jackson's answers of 2026-12-06 (via the lead):** Christmas Eve airs Ramona Bell's show (1c70d47, `ON_ITS_DATE_ONLY`, `docs/hosts.md`); the sync code, free for everyone (0f2024d, `docs/sync.md`), deployed and read back on production (a code made in Win98, typed in Night, synced, deleted: 404). Mutation survivors fixed (b525d86). Follow-ups below.
- [x] **Envelopes for the 14 edited copies:** done 2026-12-08 04:10 UTC: all 16 shows in `src/data/better-copies.json` have a `source = 'better'` row, no errors (newest 00:14 UTC). The envelope job has finished the catalog (1,412 of 1,412, none failed, none left), so `highdesert-level-envelopes.timer` is disabled (the lead, 2026-12-07 20:47: it runs again only if Jackson asks; `systemctl enable --now highdesert-level-envelopes.timer`).
- [x] **Better-quality copies (Inbox 25291924, the lead for Jackson, 2026-12-07):** live 2026-12-07 as 3c30293. A listed copy plays first, the rip (mirror) behind it; listed only with the rip's timeline to 2 s, a clean frame walk and a band wider by 6 dB. 2 shows (1994-06-07, 1995-04-09); 16 of 18 same-length copies were re-encodes. Read back: both show pages list and play the copy. `docs/better-copies.md`.
- **Closed, not deployed (2026-12-23 14:37, the lead at Jackson's word: "not applicable anymore"):** d958ef89, branch `phone-walk` (phone-walk fixes, one listener count, the www 301). The branch is kept; nothing of it is live. Its full mutation run was stopped. Foreman: do not resend.
- **The www redirect (2026-12-23):** the 301 www to bare was in d958ef89, closed above; why and the risk: `docs/sessions/2026-12-01-www-origin.md`. WebKit visitors move at a quiet break (hand-off at most once a day).
- [x] **The www move, steps 2 and 3 (2026-12-05):** WebKit's top-level hand-off shipped 80d4f06; the real proof passed on www profiles in Chromium (frame) and WebKit (hand-off; the old v-less false marker ignored and replaced by a v 2 one), nothing missing, bare's own listen kept, www untouched; read back at 390 and 1280; check:csp and check:seo clean.
- [x] **The www move, step 1 of 3:** the hidden-frame move, shipped d85bb40 (2026-12-04) and proven on production in Chromium. `docs/sessions/2026-12-01-www-origin.md`.
- [x] **After the Supporters tab, in this order (the lead, 2026-12-04 21:58 UTC, from the last 7 days of call-in lines):** items 1, 2, 3, 4 and 6 live (8b7ad32, 374d356, 5fa9678); 5 and 7 split out below, each waiting on the lead.
  1. [x] Rate and favorite the show on the air right from the Live player: live 2026-12-06 as 8b7ad32 (the phone hero and the desktop console, both looks; read back at 390 and 1280 in Chromium and WebKit). Follow-up: the empty stars are faint on Win98's gray face (EpisodeRating's own colours, the Library panel too).
  2. [x] Make "Last night" easier to find: live 2026-12-06 as 8b7ad32, "Missed last night? Play its shows from the start" under the phone strip and under Up next on a desktop opens the fold and scrolls to it. The deploy of 8e912a4 had rolled back on WebKit RSC noise (`/request-line?_rsc=`); the returning-visitor check now excuses RSC fetches only (`RSC_NOISE`).
  3. ~~Audio for far-away listeners~~ DONE 2026-12-06 (374d356, live): Level's worklet running short on the audio thread now goes plain, stops the worklet and says so once (`fallback-underrun`). "Terrible" is the 32 kbps sources, not distance: whether favorites prefer 48 kbps+ is with the lead (Inbox 25291924).
  4. ~~Guest thumbs-down~~ DONE 2026-12-06 (5fa9678, live): "Less of X" beside the stars on Live; 3 distinct listeners in 90 days put that guest's shows behind every other fan favorite on days frozen from then on (own dates still air). Table `guest_downs`, HMAC voters. Not yet seen on production with a guest on the air (none was): look once one is.
  5. Cross-device sync without passwords (a sync code or a passkey); a good supporter perk. WAITING on the lead (Inbox hd-sync-2026-12-06): proposed a sync code (the Export file encrypted in the browser with a key from the code, the server holding ciphertext only, add-only merge on the other device, about a day). Free, a supporter perk (one-time invites from sang3r's admin) or not now; it changes the privacy page's "stays in your browser".
  6. ~~A small feedback link~~ DONE 2026-12-06 (5fa9678, live): Send feedback in Help (desktop), More (phone) and About (every look); `feedback` table, words plus page, look, device, a year; the Monday digest lists the week's. Privacy page updated (effective 6 December 2026).
  7. December: work the Christmas shows into the schedule. WAITING on the lead (Inbox hd-christmas-2026-12-06): every December show already airs on its date; the one Christmas Eve show (1997-12-24, 15 min) is Ramona Bell's, kept off by the Art-only rule. Exception or not is the lead's call.
- [x] **Supporters, push 2 (2026-12-06):** chat badges for Area 51 and Mel's Hole (7d228b9, `/live-api/admin/supporter`) and Area 51's monthly pick for the 8 PM request (e3b2172, `/live-api/admin/request-pick`, `docs/request-line.md`), both in PERKS, read back in both looks. Follow-ups: the sang3r admin rows for both (Sanger NEXT 0000HDB; add request-pick to it); Joseph K.'s chat name (lead Inbox hd-badges-2026-12-06).
- [x] **Four stale mutations repointed (2026-12-06):** `first-sort-hook-not-stored`, `boot-phone-quick-splash`, `win98-phone-lines-task`, `live-station-notice-heading` each guard their line again; all four red.
- [x] **Supporters, push 1 (2026-12-05, a9b80d0):** the show's lines (Area 51 Caller $100+, Mel's Hole $50+, Wild Card Line $10+, First-Time Caller) and the fourth Stats tab `/stats/supporters` as the station's call board (the open Area 51 line blinking slowly, names never amounts), a small desktop card, the on-air thank-you reading Area 51 then Mel's Hole first. Read back at 390 and 1280 in both looks.
- [x] (2026-12-09) The full run with kept verdicts: done 2026-12-08, 1,633 of 1,633 red on bbb5f0a; status `mutations` OK. Was: **Next (2026-11-29):** read the first full run with kept verdicts (started by hand on main, the lead's 16:45 mandate): `jq '{total,red,kept,fresh,error}' /var/lib/highdesert-mutations/result.json`, then status `mutations` should read OK. Handoff `docs/handoff-2026-11-29-mutations.md`
- [x] **Win98 call box under the player on phones, fixed live 2026-11-29 as `1344382`** (the lead for Jackson): the Phone Lines sheet is portalled to the body; `e2e/phone-lines-reach.spec.ts` (375x812, 390x844, both looks, Chromium and WebKit) 8/8 on production. Caused by UI push 1b (`4bc82eb`, 11-27). Handoff `docs/handoff-2026-11-29-phone-lines.md`
- [x] **Last night, live 2026-11-29 as `427ae46`** (the lead's 05:12 mandate): a fold under Tonight's log with the station day before, every show playing from the start, both looks, 390 and 1280; `GET /api/live/day`, read-only. 8 `last-night-*` mutations red, suite 3,628 passed, read back on production. Stats report checked: `finished` populated
- [x] **Missed it? Play from the start, live 2026-11-28 08:1x UTC as `381ff50`** (the lead's overnight mandate): every aired show in Tonight's log plays from 0:00, both looks, 390 and 1280; the Request Line's herald headed From the station; the report test's date bomb fixed. 6 new mutations red, report group 17/17 red, e2e 72 passed. Handoff `docs/handoff-2026-11-28-night.md`
- [x] **UI plan push 6, Stats overhauled, 2026-11-27** (Jackson through the lead): tabs, the listened-time and history fix, Smart Playlists and Topics in the Library, the ratings report with Most finished, How we count. Checks and shots in the handoff
- [x] (done before push 6) UI plan pushes 1 to 5 are all live (`4bc82eb`, lamp `cb637f8`)
- [x] **Win98 Phone Lines: a call's line lamp in Notepad, live 2026-11-27 as `cb5c734` + `cb637f8`** (UI plan push 2, the one part not built): lit in the switchboard's red while the line had a call in 20 min, lamp and label wrap as one. 4 `uiplan-notepad-lamp-*` mutations red, lint, typecheck, build, check:csp/seo on the build and production, `phone-lines-busy` e2e 12/12. Production had no listener calls at read-back: shots at 390/1280 from the same build with two local calls (Mac `high-desert-2026-11-27-notepad-lamp/`); push 2 read back live on every surface (`high-desert-2026-11-27-push2-readback/`)
- [x] **The phone Night offer "not showing" (2026-11-27) was the phone look split, by design** (Jackson, 2026-11-17, until 2026-12-02): a brand-new phone is given a look and its offer record is "split", so it is never offered Night. The spec had cleared the fixture's mark and so made a brand-new phone. `e2e/looks.spec.ts` now covers both: a phone outside the split is offered (and desktop), a new phone in the window is given a look, never offered (9 passed on production). After 2026-12-02 new phones are offered again with no change
- [x] **UI plan pushes 1, 1b, 2 to 5 live 2026-11-27 09:2x UTC as `4bc82eb`** (`docs/UI-PLAN.md`, handoff `docs/handoff-2026-11-27-ui-plan.md`). Lint, typecheck, full suite, every `uiplan-*` mutation red, e2e on a local stack with the chat (60 passed, the Night offer above the one failure), check:csp/seo on the build and on production, returning visitor ok in both browsers; station notices before and after
- [x] **Mutations nightly and incremental, 2026-11-27** (the lead for Jackson): `909caf4`, `c107d19`, `4de482a`; units installed (CPUQuota=150%, low lane, 20:30 UTC nightly, full every 30 days). The 11-18 full run seeded `full.json` (1,299 of 1,305 red); an incremental run (444, nine days of changes) started 07:31 UTC. Next: once it finishes, status `mutations` should read OK (its 6 stale ids are carried and fixed)
- [x] **Duet's site review (`docs/site-review-duet.md`), Jackson 2026-11-26: built 1 to 8 and 10** (About's real archive.org link, "over 1,400 episodes", the unsourced quote gone, guest fixes with 308s from the old pages, encoded archive.org links, Archive titles and the one-show year, Pacific once on the Request Line, On This Day's desktop height, the show breadcrumb through `/shows/<year>`). `site-review.test.tsx` 11/11, ten `site-review-*` mutations red, lint, typecheck, suite, build, check:seo/csp. Fix 9 is under Needs Jackson; fix 11 left (optional)

Work order of 2026-11-22 (the lead; `docs/handoff-2026-11-22-ship.md`):

- [x] (superseded 2026-11-27 by the nightly run, above) **The weekly mutation run of 2026-11-23 never finished** (found 2026-11-26 19:0x): `highdesert-mutations.service` was killed by its `TimeoutStartSec=14h` at 11-24 04:00 after 128 mutations, all red, none survived (`/var/lib/highdesert-mutations/last.log`). It starts at 14:00 Monday, inside peak hours, and its vitests run in heavy's low lane (label matches `mutation`), so it mostly waited. `result.json` is still the 11-18 run, so status `mutations` still FAILs on the 6 stale ids fixed in `75ab96a` (`visitor-route-bots` went red this run; the other four were never reached). Next: run the four by hand in a worktree through heavy (`node scripts/mutate-check.mjs sort-intent-beats-stored`, `chat-hide-tuneins`, `lines-night-folds-tuneins`, `lines-win98-folds-tuneins`); then either start a full run off-peak (`systemctl start --no-block highdesert-mutations`, Fri 19:00+ UTC) or wait for Mon 11-30. Schedule/timeout change filed for the lead (Inbox, ref `hd-mutations-timeout-2026-11-23`). **Lead's call, done 2026-11-26 19:24 UTC (`c1b9397`):** the timer now fires Mondays 19:00 UTC (after peak) with `TimeoutStartSec=20h`, installed; the new calendar caught up the missed 11-23 slot at once, so a full run started Thu 2026-11-26 19:24 UTC on `c1b9397`. Next: once it finishes, read status `mutations` (should be OK, or name the stale ids still left); if the four above are still stale, re-anchor them
- [x] **Live 2026-11-22 as `8c2d1de`**: supporter Joseph K., $50, at the top (tests, 3 mutations red, lint, typecheck, shoutout dry run names him); repo name `jackson-jpeg/High-Desert` in README, CLAUDE.md, package.json, the sampler unit
- [x] **Live 2026-11-22 as `dacac34`: supporter tiers on /stats** (Jackson, 01:41 ET). `supporters-*` 8/8 and `shoutout-*` 10/10 mutations red, lint, typecheck, build, returning visitor ok in both browsers. Verified 07:2x: /stats's supporters panel rendered on production at 390 and 1440 in both looks (four tiers in order, no overflow, no em dash) and check:csp on production clean (`docs/handoff-2026-11-22-tiers.md`)
- [x] **Confirmed 2026-11-22 07:2x**: status `presence` reads OK (desktop /library, desktop /stats, mobile /stats agree) after the ship below; `presence-check.mjs` knows `live` surfaces (test, 2 new mutations, 5/5 red)
- [x] **Live 2026-11-22 07:14 UTC as `57c4a95`**: ship round 2 items 3, 4, 5 (show pages' Next, mutate-check atomic writes, Request Line on desktop). Rebased on main, `npm run build`, `e2e/request-line.spec.ts` on a local build on the e2e database (9 passed, 11 skipped by the spec's own project filters), check:seo/csp on the build and on production, a show page's Next read back from production (John Lear's 1993-09-03 after 1992-12-12, reason `guest`), returning visitor ok in Chromium and WebKit; station notice 07:2x. The tiers item's leftovers are done too: /stats's supporters panel rendered on production at 390 and 1440 in both looks (four tiers in order, no overflow, no em dash), check:csp on production clean

Round 2 (the lead, 2026-11-18): the next five for listeners, from the 30-day
numbers of 2026-11-18 00:40 UTC (`/api/stats/funnel?days=30`,
`/api/stats/usage?days=30`). The gap is desktop: 1,789 first visits, 21% saw
Live, 12% tuned in, 7% came back; phones 1,224, 79%, 37%, 23%. A new desktop
visitor lands on the Library (1,417 of 1,789 direct desktop arrivals land on
the Library or a show page) and meets the station only as the bar at the
bottom. Phones are left alone until the look split's verdict (2026-12-02).

- [x] **Live 2026-11-18 01:15 UTC as `107fd60`** (suite, build, `e2e/station-welcome.spec.ts` 4/4 at 1440 in both looks, check:seo/csp on the build and on production; station notice 01:18). Desktop, the station first: a new desktop visitor (empty library, first visit) to the Library sees an "On the air now" window above the list, both looks: the show, "with Guest · year", the hook (`showHook()`, never invented), time left, "N tuned in now", one Listen live button (`tuneIn()` in the gesture). Dismissed it stays dismissed; never once the browser has tuned in. Goal: desktop tune-in from 12% toward 20% of first visits (funnel `byDevice.desktop`, cohorts from the deploy); test, mutation, e2e at 1440 in both looks
- [x] **Live 2026-11-18 03:28 UTC as `34e1085`** (own tests 14/14, `first-sort-*` mutations 6/6 red, lint, typecheck, suite (only load timeouts in untouched files), build, library e2e specs and station-welcome 44 passed on a local build, check:seo/csp on the build and on production; screenshots in `Assets/2026-11-18-library-first-order/`; station notice 03:32). The Library's first order for a new visitor: newest first opens on December 2015 Midnight in the Desert specials. With no sort ever chosen and an empty history, lead with the shows people play (the community "Most played", or Notable, whichever reads better on the first screen), keeping any sort the visitor picks. Measure library plays per first visit before and after

Round 1, the five biggest improvements for listeners, chosen from the
30-day numbers of 2026-11-17 (`/api/stats/usage`, the funnel line):

- [x] Ship the four built items together: **live 2026-11-17 21:55 UTC as `3dab517`**, with the default share card cached a week (`8bda37d`, check:seo caught it) and a new test for the fuzzy matcher (`703e8d2`, mutation `library-search-fuzzy-every-word` had survived). check:seo and check:csp pass on production. (branch `fuzzy-search`, worktree `/root/hd-fuzzy`, one item because they share one suite run, one build and one deploy): checks first (mutations, lint, typecheck, suite, build, csp/seo on the build), then merge to main, `deploy.sh`, csp/seo on production. In flight: lint and typecheck pass; the suite's failures are fixed or being rerun (`docs/handoff-2026-11-17-listeners.md` has the exact next commands). What it ships:
  - Show pages count their plays: 713 desktop views in 30 days and 0 plays recorded. One play per page load on the first `playing` (surface `show`), a heartbeat while it plays (`b035df5`)
  - Archive search forgives spelling: close spellings when nothing matches exactly, and "Did you mean" (`e4883e1`, `docs/library-search.md`)
  - Getting found on Google: `/shows` and `/shows/<year>`, linked from the show pages' frame and the welcome page, in the sitemap and `check:seo` (`1992a96`)
  - The player: Continue listening reads "Resume at 1:12:40 of 2:58:00", and the restored player shows where ▶ will start (`09b542c`). Not added to Live on purpose: a phone's Live screen has one big button
- [x] Right after the ship above lands, start the envelope timer: `systemctl start highdesert-level-envelopes.timer` (Jackson, Inbox, 2026-11-17: "Start the envelope timer right after the fuzzy-search ship lands. No need to ask."). Its `hd-requeue-*` timers from the 18:00 log never existed Done: the timer was already active when the ship landed (next run 22:01).
- [x] The phone look split: **live with the ship (`3dab517`)**, assigning from 2026-11-18 00:00 UTC to 2026-12-02 00:00 UTC (`src/lib/look/split.ts`, `docs/funnel.md` "The phone look split"). Checked in a real browser on the build: 12 new phones split 7/5, each kept its look; desktops, crawlers and days outside the window untouched. Seven mutations red.
- [x] sang3r.com export (the lead, 2026-11-17): `mode=daily` gains `visitors`/`views`, new `mode=detail&days=7|30|90`, and not-audience exclusions at write time (agents, `X-Sanger-Internal`, `sanger_me=1`, the box itself). **Live 2026-11-17 as `a2e049a`**; sanger-75 told the URL and shape. `visitors` reads null through 2026-11-17 (the counter's partial first day)
- [x] **Live 2026-11-17 23:03 UTC as `d57fe0c`** (fixed in `68e7565`): the fetch now asks `next: { revalidate: 60 }`; test `manifest-fetch.test.ts` (red before the fix), mutation `live-manifest-fetch-static-safe` red. On a local build on the e2e database, with today's row cleared, `/tonight/2026-11-17` froze the day and answered 200 twice. A Tonight page that is first to freeze a day answers 500: `frozenDay()` reaches `mirrorManifest()`, a `cache: "no-store"` fetch, inside an ISR render ("Page changed from static to dynamic at runtime"). Seen on a local build on the e2e database (2026-11-17); production had its days frozen by the schedule API first. Fix: give the manifest fetch `next: { revalidate: 60 }` (it is memoised 60 s anyway), with a test

## Parked by Maintenance Mode (the foreman skips this section)

Feature work, not bug fixes, so it waits until the lead or Jackson lifts Maintenance Mode for it (2026-12-09, filed for the lead). Move a line back under `## Queue` only on their word.

- [x] 14 refused edited copies: skipped (the lead, 2026-12-20).
- [x] (2026-12-17, branch `views-small`) The phone Library opens on Most played for a new visitor, as desktop has since round 2. The show-page bot farm was a two-day burst (852 and 495 desktop show arrivals on 11-26 and 11-27, 1 to 41 a day since): stopped by itself, no filter built (a browser-version filter is fragile).
- [ ] (half done 2026-12-09: `playsBySurface.show` is 21 in 7 days) (date reached 2026-11-25) `playsBySurface.show` in `/api/stats/usage?days=7` is above 0, and Search Console's Pages report shows `/shows/*` indexed (the Search Console half needs Jackson's screenshot)
- [x] (2026-12-17) No look won (below), so the phone default stays Win98; nothing to apply.
- [x] (2026-12-17, branch `views-small`) The phone look split read: no winner on 270 phones (tune-in 38% Night vs 32% Win98, z 1.0; return 24% vs 21%). Verdict in `docs/funnel.md`; the split's code removed.

## Waiting for a date

Not read by the foreman (it has no date gate, so these sat at the top of the Queue and were sent before their day). On or after the date, move the line back under `## Queue`.

**How the three paused items are checked** (the lead, 07:06 UTC: the 6-hour CPU mean at 71.8%, gate shut; Jackson's standing preference, size testing to the change): per item, only the tests and mutations that cover it, plus lint and typecheck on the changed files. Items 3 and 5 then ship **together in one deploy**: merge both, then ONE full suite and ONE `npm run build` right before `deploy.sh`, then the e2e specs they touch on that build. Item 4 (scripts only, no deploy) gets its own three test files and two mutations, never the full suite.

- [x] Not before 2026-11-18 06:00 UTC: the re-run of this week's mutations (`hd-requeue-mutations.timer`, 03:05 UTC, approved by Jackson in the Inbox 2026-11-17) finished, and `highdesert-status`'s `mutations` line reads OK. A survivor: fix it (test or mutation) as a Queue item (done 2026-11-19 23:5x, sanger-1: the six that went stale were re-anchored in 75ab96a, each red when run; the `mutations` line reads OK after the next weekly run, Mon 2026-11-23 14:00 UTC, which closes triage c8fce546. Also 503d6e6: request-line.db.test.ts moved to 2098 so its cleanup stops racing live-days.db.test.ts)

## Waiting on the lead

Each has an Inbox item; nothing to build until the lead answers. The foreman should skip these.

- [x] The returning-visitor rule, merged 2026-12-20 (the lead's yes): `cutByNavigation` excuses a same-origin read only while the check navigates and only without a 4xx/5xx or a real load failure; WebKit 3/3 and the `--hold` control (fails) checked on production.

## Needs Jackson

- [ ] Duet's site review fix 9 (`docs/site-review-duet.md`): a new home screen icon (moon over a desert ridge, plus a maskable version) needs your eyes on the art, and the install sheet's screenshots need fresh captures of today's UI (the ones in `public/screenshots/` are from March). Say go and the session draws a proposal and files it in the Inbox with the picture


## Log

## 2026-11-23, 04:5x: still holding (twenty-first context call)

- Nothing done, nothing in flight; Queue empty. `mutations` FAIL is the
  2026-11-18 run (fixed in 75ab96a); re-read after 14:00 UTC. Handoff now
  opens with a "Current state" block.

## 2026-11-23, 05:0x: still holding (twentieth context call)

- Nothing done, nothing in flight; Queue empty. Status all OK but
  `mutations` (the 11-18 run, fixed in 75ab96a; re-read after 14:00 UTC).
  Handoff: `docs/handoff-2026-11-22-tiers.md`.

## 2026-11-23, 04:5x: still holding (nineteenth context call)

- Nothing done, nothing in flight; Queue empty. `mutations` FAIL is the
  2026-11-18 run (fixed in 75ab96a); re-read after today's 14:00 UTC run.
  Handoff: `docs/handoff-2026-11-22-tiers.md`.

## 2026-11-23, 04:4x: still holding (eighteenth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  This context call came minutes after a /clear with the context nearly
  empty, so the 90% reading looks wrong (the loop sanger filed at 03:54).
  Handoff: `docs/handoff-2026-11-22-tiers.md`.

## 2026-11-23, 04:3x: still holding (seventeenth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`.

## 2026-11-23, 04:3x: still holding (sixteenth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`.

## 2026-11-23, 04:1x: still holding (thirteenth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Loop cause already filed by sanger (03:54). Handoff: `docs/handoff-2026-11-22-tiers.md`.

## 2026-11-23, 04:2x: still holding (twelfth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 04:2x (twelfth)".

## 2026-11-23, 04:1x: still holding (eleventh context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 04:1x (eleventh)".

## 2026-11-23: still holding (tenth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding (tenth)".

## 2026-11-23, 04:0x: still holding (ninth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 04:0x (ninth)".

## 2026-11-23: still holding (eighth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding (eighth)".

## 2026-11-23: still holding (seventh context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding (seventh)".

## 2026-11-23, 03:5x: still holding (sixth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 03:5x (sixth)".

## 2026-11-23, 03:5x: still holding (fifth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 03:5x (fifth)".

## 2026-11-23, 03:4x: still holding (fourth context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 03:4x".

## 2026-11-23, 04:0x: still holding (third context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 04:0x".

## 2026-11-23, 03:5x: still holding (second context call)

- Nothing done, nothing in flight; Queue empty, the lead's hold stands.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 03:5x".

## 2026-11-23, 03:4x: still holding (context call)

- Handoff note written on the foreman's context call; nothing in flight.
  Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding, 03:4x".

## 2026-11-23: still holding

- Foreman's continue after the clear: Queue empty, the lead's hold stands.
  Nothing in flight. Handoff: `docs/handoff-2026-11-22-tiers.md`, "Still holding".

## 2026-11-23, 03:3x: holding

- The lead's hold (02:0x UTC, usage 88%, resets Thu 2026-11-26 11:00 UTC):
  no new work until it lifts. Queue empty. The 2026-11-25 item waits for the
  end of the hold. Handoff: `docs/handoff-2026-11-22-tiers.md`, "Holding".

## 2026-11-22, 07:30: the ship branch live, the Queue empty

- `ship-2026-11-22` rebased on the tiers commits (no conflict), built,
  checked on a local stack (e2e request-line, seo, csp), fast-forwarded into
  main and deployed as `57c4a95`. Production seo and csp clean, presence OK.
  The force-push of the rebased branch to origin was refused by the auto-mode
  classifier; not retried (main was fast-forwarded and pushed instead, so the
  branch on origin is stale and can be deleted).
- `highdesert-status`'s only FAIL is `mutations` (six stale anchors from the
  2026-11-18 run, re-anchored in 75ab96a); it clears with the weekly run on
  Mon 2026-11-23 14:00 UTC.
- What is left is under "Waiting for a date" (2026-11-25, 2026-12-02).

## 2026-11-18, 07:25: paused until 2026-11-19 afternoon

- Jackson, via the lead, 07:20: High Desert is off tonight for the iPhone
  apps and sang3r. Nothing of mine runs or is queued. Items 3 to 5 re-gated
  to tomorrow afternoon. `docs/handoff-2026-11-18-paused.md`.

## 2026-11-18, 06:00: after the clear, still light duty

- The foreman sent "continue" at 05:56. Items 3 to 5 need only checks, and
  the lead's light duty (no vitest, tsc, eslint, build, Playwright,
  mutate-check, npm ci from High Desert) runs to 12:00 UTC; the heavy gate
  was shut as well (66.4% over 6 h). All three moved under `## Waiting for
  a date` with a 12:00 gate, so the foreman does not send them early and
  park them. Read-only review of `mutate-atomic`'s diff: both anchors are
  found once (escaped in the list), restore is synchronous; nothing to change.

## 2026-11-18, 05:40: handoff

- `docs/handoff-2026-11-18-light-duty-2.md`. Light duty until 12:00 UTC:
  items 3, 4 and 5 are built and pushed, each waiting only for its checks.
  The lead's stop orders and a tmux keypress into claude-sanger-1 were
  refused by the classifier and not retried.

## 2026-11-18, 05:00: the hub's test failure, item 5 built

- The hub's re-check on `dbbdc67` failed on one test only: show pages "for
  every show" (all 1,412 in one 60 s test) timed out at load 30 to 40.
  `4515246` (on main) splits it into chunks of 100, 60 s each, with a test
  that the chunks cover the catalog once. Not run here (light duty);
  syntax-checked. The hub's next re-check is its first run.
- Item 5 built on `desktop-request` (above). Checks wait for light duty.

## 2026-11-18, 04:20: light duty, the lead's cancel order

- The lead asked me to cancel the queued `high-desert mutation` (the
  re-run Jackson approved) and the envelope job unless it was within 5 min.
  `systemctl stop highdesert-mutations` was **refused by the auto-mode
  classifier**. I did not try another route. The run is still waiting for a
  slot with `src/proxy.ts` mutated in its own checkout, which is normal
  mid-run. If it is stopped, `git checkout -- src/proxy.ts` there (the
  checkout runs the old non-atomic restore).
- The envelope batch finished at 04:17:25 (4 ok, 0 failed, 1,244 left). The
  hourly timer started another at once, which waits behind the mutation.
- Item 4 built (`mutate-atomic`, `34ec586`), checks after light duty.

## 2026-11-18, 03:35: round 2 item 2 live

- `popular-first` merged and deployed as `34e1085` (returning visitor ok in
  Chromium and WebKit; check:seo and check:csp pass on production; notice
  03:32). Baseline for the measure is in `docs/funnel.md`, "The Library's
  first order".
- The envelope run waiting since 02:18 was stopped at the line lead's word;
  the hourly timer queued one fresh run at once (03:21:52).

## 2026-11-18, 02:15: tests failing (triage 716387f0), timeouts under load

- The hub's run on `20f70f2` failed only on `e2e-tokens` past 5 s, fixed in
  `107fd60`. With the box at load 12 to 53, `status.test.ts` and
  `backup-db.test.ts` (real shell scripts per test, 1 to 4 s each alone) ran
  past 5 s too, a different test each run. Both files now take 30 s per test
  (`vi.setConfig`); 138 of 138 pass at load 10 to 20.

## 2026-11-18, 01:20: round 2 item 1 live

- `desktop-on-air` rebased on main and checked: lint (warnings only),
  typecheck, the suite (3,045 passed; the 13 files that failed at import were
  `services/live` uninstalled in the worktree and passed after its `npm ci`,
  290 tests, `e2e-tokens` within its new 30 s), `npm run build`, the new e2e
  spec on a local build on the e2e database (4/4), check:seo (no findings)
  and check:csp (no violations; 404s only from `/live-api`, which a bare
  `next start` lacks) on that build. Merged fast-forward, deployed
  (`107fd60`, the returning visitor ok in both browsers), check:seo and
  check:csp pass on production, station notice posted 01:18.
- Item 2 built on `popular-first` (`/root/hd-popular`, `169938e`), checks
  not yet run: `docs/handoff-2026-11-18-popular.md`.

## 2026-11-18, 00:50: the stale triage item, the sang3r stats, round 2

- Triage "high-desert: deploy failing" quoted the daily portfolio run of
  2026-11-17 08:29 (31 commits undeployed then). Live is `d57fe0c` and the
  `deploy` line reads OK. Its status output is refreshed only by the daily
  run, so High Desert's checks were re-run with
  `SANGER_PORTFOLIO_ONLY=high-desert node scripts/portfolio-checks.mjs` (in
  /root/Sanger) to refresh it; the triage sync closes the item on its next
  round.
- sang3r.com already reads `mode=daily` (visitors, views). `mode=detail` is
  wired by sanger-75 on Sanger's side (asked and agreed 2026-11-18 00:4x);
  nothing needed here.
- Round 2 of the Queue written from the 30-day numbers (above).

## 2026-11-17, 23:50: the mutation re-run, approved

- Jackson approved it in the Inbox ("run it tonight under the heavy lock,
  and create the missing weekly timer"). `hd-requeue-mutations.timer`
  (transient, one shot) starts `highdesert-mutations` at 03:05 UTC; each
  mutation's vitest takes the heavy slot. The weekly
  `highdesert-mutations.timer` was never missing: enabled, next run
  2026-11-23 14:00 UTC, versioned in `deploy/`. The one that never existed
  was the 18:00 one-shot re-run, now made.

## 2026-11-17, 23:30: date-gated items moved out of the Queue

- The foreman sent the 2026-11-25 item on 2026-11-17: `next.ts` has no
  date gate. Both dated items now sit under `## Waiting for a date`, a
  note heading, so the Queue is empty until one is due.

## 2026-11-17, 23:20: after the clear

- Queue: only the two date-gated items. `highdesert-status` exits 0, one
  WARN (`mutations`, 8 days).
- The 18:00 note's `hd-requeue-mutations` timer never existed. A
  `systemd-run --on-calendar` timer to start `highdesert-mutations` at 03:05
  was refused by the auto-mode classifier; not retried. Filed in the Inbox
  instead (above). The envelope timer is active and holds the heavy slot.

## 2026-11-17, 23:15: the Tonight 500 fixed and live

- `68e7565`: the mirror manifest fetch revalidates at 60 s instead of
  `no-store`. Suite: 3,029 tests passed; the 13 files that failed at import
  (`services/live` not installed in the worktree) passed after its `npm ci`
  (290 tests).
- **The first deploy rolled back** on WebKit's returning visitor: one page
  error, `/api/live/time due to access control checks`, the clock sync cut
  off by the check's own navigation (the app catches it in `syncClock`).
  `d57fe0c` adds that one route to `NAVIGATION_NOISE` (test red without it,
  mutations `returning-noise-clock-sync` and
  `returning-noise-not-every-live-route` red). The second deploy passed in
  both browsers.
- check:seo (49 pages) and check:csp (8 routes) pass on production;
  `highdesert-status` exits 0 (one WARN: the weekly mutation run, skipped
  this week). Station notice posted 23:12.
- The e2e database's 2026-11-17 row was cleared to reproduce the freeze; the
  build froze it again.
- Queue: only date-gated items are left (2026-11-25, 2026-12-02).

## 2026-11-17, 18:30: the listener queue, items 1 to 5

- Items 1, 2, 3 and 5 are built on one branch (`fuzzy-search`, with item 1's
  `show-page-plays` merged in), so one suite run and one build cover them
  on a busy box (the Level envelope batch holds High Desert's heavy slot for
  minutes per show).
- Item 4 is a decision for Jackson (above).
- The rebased `show-page-plays` was not force-pushed (the push was refused).
  It ships through the merge.

## 2026-11-17, 18:00: envelopes and mutations moved to tonight

At the lead's request (the heavy queue was jammed), I stopped the Level
envelope batch and its hourly timer (116 envelopes kept) and the weekly
mutation run. Two transient timers re-queue them one at a time after 22:00 ET:
`hd-requeue-mutations` (03:05 UTC, starts `highdesert-mutations`) and
`hd-requeue-envelopes` (05:30 UTC, starts `highdesert-level-envelopes.timer`
again). The status `mutations` line may WARN until tonight's run finishes.

## 2026-11-17, 15:30: deployed, green

- **Jackson approved deploying today** (Inbox `hd-deploy-2026-11-17`), so
  the 09:31 timer for tomorrow was cancelled and `deploy.sh` ran at 15:08.
  Live is **`9474f79`** (deployed 15:22:16): Level (two-pass), Next.js
  16.4.6, the shorter Sim Sunday spot and the pull of 1998-03-05. The client
  check passed on `/`, `/library`, `/live`, `/stats`, and the returning
  visitor did too in Chromium and WebKit. The schema was applied, and nothing
  rolled back.
- **`highdesert-status` exits 0.** The `deploy` line reads OK (live = HEAD).
  The one WARN is `steal` at 24% (a busy box with nine heavy jobs queued; not
  ours to fix).
- `check:seo` and `check:csp` against production both pass (8 routes, no CSP
  violations, no console errors, no em dashes).
- **Level on production:** `/api/level/envelope` answers 200 for a show with
  an envelope (1992-12-12 Area 51) and 404 `none` for one without (1994-03-12
  Philadelphia Experiment), so the player uses the live leveler there. 101
  envelopes so far. I did not check the `data-level-source` attribute in a
  browser, because that would play a show on production and count it.
- Station notice posted announcing Level (15:24).

## 2026-11-17, 14:30: the deploy moved to tomorrow

- **The 09:20 deploy did not run.** The session was idle from 08:18 until
  13:59, when the timer's prompt reached it. Jackson's rule is 4:30am Eastern
  except for an incident, and the site was up (build `f315027`, 20 online), so
  it is set for **Wed 18 Nov, 09:31 UTC** (a one-shot session timer: if this
  session is cleared or exits first, nothing starts it). Inbox item
  `hd-deploy-2026-11-17`: Approve deploys today instead.
- **The pull of 1998-03-05 "Hollywood and UFOs" is on main** (`2289794`) and
  ships with that deploy. Lint, typecheck, and the full suite passed (four
  timeouts during the weekly mutation run passed on a re-run, 168 of 168).
  Besides the four documented steps, it was in three community lists
  (sources, categories, hosts); `docs/broken-episodes.md` has the record.
- **The weekly mutation run is running again** (started 14:00).

## 2026-11-17, the night round (until 14:00 UTC)

### State at 08:15

- **The site is up.** highdesert.space answers 200 and runs build `f315027`.
  The last deploy (2026-11-15 19:28) succeeded. Nothing is stuck or failed.
- **The status check's one FAIL is `deploy DRIFT`**, not a failed deploy:
  30 commits on main are not deployed yet. That is the morning deploy below.
  Every other line of `highdesert-status` reads OK.
- **Tests: fixed, 335 files, 3,237 passed** on main (`83d119a`).
  - The hub's failure was the Sim Sunday spot at 20.64 s against the 20 s
    ceiling. Re-rendered at 19.49 s (`e2461f1`).
  - A second, intermittent failure: the Request Line test could land its
    random day on a Noory nomination left in the test database by an earlier
    run. The test now clears those rows before and after (`83d119a`). No
    assertion changed.
  - Three 5 s timeouts showed only in a run made while the box was busy.
    They pass in a clean run and may recur under load.
  - The hub's triage item closes by itself when its next check passes.

### Owed

1. **The deploy at 09:21** (a one-shot session timer; the shell wait was
   stopped twice by the low-memory reaper). It ships Level (two-pass), Next.js
   16.4.6 and the shorter Sim Sunday spot. Steps: `STATUS.md` in
   `docs/level-two-pass-2026-11-16/`, "For the next session". The heavy queue
   is long tonight (six jobs waiting at 08:12), so the build may start late.
2. **Pull 1998-03-05 "Hollywood and UFOs"** (branch `pull-hollywood-ufos`,
   worktree `/root/hd-pull`). archive.org took its item down (`is_dark`, 403
   since 2026-11-14, no other copy found, not on the mirror). The station cut
   it by hand on 2026-11-14 and its pre-air record still says ok, so it could
   air again. Tests are running; it ships with the deploy if they pass in time,
   otherwise after.
3. **The weekly mutation run** of 2026-11-16 was killed by the reboot. I
   started it at 08:00 and stopped it again to keep the heavy slots for the
   deploy. Restart after the deploy: `systemctl start --no-block
   highdesert-mutations`. The status line turns WARN at about 15:46 without it.

### Hook blocks tonight

- pipefail hook: a pipe inside an `ssh` command. Nothing ran. Re-issued
  without the pipe.
- npm hook: an `npm ci` inside a subshell after a `;`. Nothing ran. Re-issued
  as `cd <worktree> && npm ci`.
