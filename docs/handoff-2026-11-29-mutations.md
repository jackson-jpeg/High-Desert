# Handoff: the nightly mutation run finishes (the lead's 16:45 UTC mandate, 2026-11-29)

The lead (via sang3r.com, not Jackson), 16:45 UTC:

> Fix it so it finishes nightly: scope it to the files changed since the last
> green run, raise parallelism within the heavy lock's limits, or split it
> across nights with a rotating slice. Your call, say why. Prove it with one
> full run that completes, live. One fyi.

(An urgent chat fix came in at 17:06 and went first:
`docs/handoff-2026-11-29-phone-lines.md`.)

## What was wrong, measured

- **The run was waiting, not working.** Three vitests through heavy's low
  lane, the way each mutation ran (2026-11-29 16:5x UTC):
  - `last-night.test.tsx`: 263 s, of which **260 s was the wait** for a
    turn; vitest itself took 2.1 s.
  - `schedule.test.ts`: 3.8 s (1 s wait).
  - `weekly-mutations.test.ts`: 7.8 s (2 s wait).

  At night the low lane waits behind every normal job and alternates with
  `hd-level-envelope`. That gives about 17 mutations an hour (253 in the 16
  hours to 2026-11-29 12:30), against 195 an hour for the 11-18 full run
  (1,305 in 6 h 42 m).
- **Nothing was kept.** A run stopped at the 16 h cap wrote nothing, so
  `green.json` never moved off `34e1085` (11-18). Every night started the same
  852 again.

## The call, and why

**Kept verdicts plus one heavy turn per batch.**

**Not more parallelism.** heavy's low lane holds one slot at most, box-wide,
by design. Taking the run out of the low lane is the opposite of the 11-27
decision that put it there. And the measurement says the cost is the wait
per test, not the lack of workers.

**Not "since the last green run".** That base cannot move until a run
finishes, which is the bug. It also re-checks everything since that base each
night, not what changed since the last check.

**Not a rotating slice.** It never verifies the whole list in one state of
the code, and it delays a survivor by up to N nights.

**What I built:**

- **A content-keyed verdict store** (`scripts/lib/verdicts.mjs`,
  `$STATE/verdicts.json`):
  - The key is a digest of the entry, its target file, its test's whole
    import closure, and the files every test runs on (`RUN_ALL_WHEN_CHANGED`:
    package.json, the lockfile, the vitest config and setup).
  - A red verdict is reused while those bytes stand, for up to 30 days, so
    each one is looked at again monthly, a slice per night.
  - A survivor is kept only within the run that found it.
  - Each verdict is written the moment it is known, so a stop keeps
    everything done.

  This is "scope to what changed", done exactly: per mutation, per byte its
  test can see, against its own last check rather than a shared base.
- **Batches:** `mutate-check --limit 25` per call. Each call is one turn in
  heavy's low lane (`"high-desert mutation batch"`), and the vitests inside
  run in that slot (heavy's nesting). It is still low lane, still one slot,
  still yielding to normal jobs between batches; it waits once per 25 tests
  instead of once per test.
- **A stop writes a partial result** ("stopped before the end with N left;
  the verdicts it reached are kept"). Status reads it as "stopped part way"
  (WARN), not "broke before checking", and the next night carries on.
- The modes are unchanged (incremental from the green head, full monthly).
  Both now use the store, so a "full" night costs only what changed.

## Changes (branch `mutations-converge`, merged to main)

- `scripts/lib/verdicts.mjs` (new).
- `scripts/mutate-check.mjs`:
  - new flags `--verdicts`, `--run`, `--limit` (exit 3 with `partial` and
    `remaining`), `--keep-days`;
  - `kept` and `fresh` in the JSON;
  - the clean check covers only the files the run may break.
- `scripts/weekly-mutations.sh`:
  - the batch loop;
  - `running.json` gains `batches` and `left`;
  - the TERM trap writes the partial result.
- `scripts/status.sh`: the "stopped part way" line.
- Tests:
  - `scripts/__tests__/mutate-verdicts.test.ts` (new): what moves a key and
    what doesn't; red across runs until keepDays; survivors per run; save,
    load and prune; the real script reusing a kept red without touching the
    file;
  - `weekly-mutations.test.ts`: batches each take a heavy turn, carry the
    verdict flags, and update `running.json`; a SIGTERM gives a partial
    result with no green or full;
  - `status.test.ts`: the stopped line.
- 9 new mutations (`verdicts-*`, `weekly-mutations-batches`,
  `-batch-turn`, `-stopped-kept`, `status-mutations-stopped`).
  `status-mutations-broken-run` and `weekly-mutations-own-checkout` were
  re-anchored.
- CLAUDE.md, the mutation run section.

## Checks

RESULTS-CHECKS

## The live full run

RESULTS-RUN
