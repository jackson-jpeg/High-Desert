# Handoff 2026-11-30: part A data, part B on views-batch, the views plan

## State
- Worktree `/root/hd-views`, branch `views-batch` (4c894f5), NOT pushed, NOT deployed. Built on local main ba24fc1, which holds 3 other-session commits not yet on origin (www redirect, Mac paths).
- Part A answered (lead-lane item 78a2a0de). Numbers from route_daily, arrival_daily, funnel_daily, play_events.
- Part B on the branch: interface counters (`ui_daily`, `/api/stats/ui`, `countUi`), idle player Play Live + Random Show, Phone Lines in the Win98 taskbar on desktop too, holiday greeting badge removed, boot screen and splash skipped after a session's first page, Supporters as a side card on /stats; Library (helper agent): Filters label, first screen from the catalog, Library state in the URL.
- NOT yet run on my part: tsc, eslint, targeted and full vitest, mutate-check of new ids, build, check:csp/seo, deploy, readback, before/after shots. The round script is `/root/hd-views/.scratch/round1.sh` (excluded from git); the shot script `.scratch/shoot.mjs <base> <prefix>` (before shots never taken: run it against production BEFORE deploying).
- Item 3b (/live duplicate labels) not done: the phone's sticky "Phone lines are open · CALL IN" sits above the preview's "Call in…" box (`live-call-box-open` in LiveStation.tsx); the duplicate "High Desert Live" not found in code; decide from the screenshots.
- Filters button is still `hidden md:flex` (desktop only).

## Mutation run
- Full run paused 02:28 UTC at the lead's request: 950 checked, 950 red, 553 left, verdicts kept. Resumes 08:05 UTC via `hd-resume-mutations-2026-11-30.timer` (script `/usr/local/sbin/hd-resume-mutations-2026-11-30.sh`, which writes and removes the full-mode drop-in). After it ends: fill "Result: RESULTS-END" in `docs/handoff-2026-11-29-mutations.md`, one fyi (mandate A). Delete the timer unit and the sbin script afterwards.

## Next
1. Lead 03:44: the sang3r health item "High Desert: mutations failing" (12 days, Serious).
2. Run the checks, deploy part B, read back at 390/1440 both looks, shots via `mac deliver`, one line to the lead.
3. The approved views plan: `docs/sessions/plan-2026-11-30-views.md`.

## Blocks
- The npm hook blocked `git worktree add … && cd … && npm ci` in one command (correctly: a failed add would leave cwd in production). Split into separate commands.
- heavy's CPU gate and memory held every job for long stretches; a check round was killed by Claude Code for low memory while still queued.
