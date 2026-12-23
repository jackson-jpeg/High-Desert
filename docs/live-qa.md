# Live — what a real listener hit, and a first-time listener's walk

2026-09-25. Jackson used Live Broadcast for real after it shipped (1455126) and
hit six bugs that `e2e/live.spec.ts` and `e2e/live-chat.spec.ts` had passed
straight over. Those specs checked that the machinery ran: two clients were in
sync, and a message arrived. They never did what a listener does: rename,
reload, pause, come back, leave.

Every bug below was first reproduced as a failing test in
**`e2e/live-qa.spec.ts`**. It went red 12 times on 1455126 (desktop and
mobile); the log is in the session scratchpad as `qa-red-main-1455126.log`.
Only then was it fixed. Each fix also has a unit test and a mutation in
`scripts/mutate-check.mjs` that the suite is required to catch.

Run it the way CI does: one origin, with the phone-lines service behind it.

```bash
# app on :3013, highdesert-live on :3015, scripts/live-e2e-stack.mjs on :3014
E2E_BASE_URL=http://127.0.0.1:3014 E2E_LIVE_ADMIN_TOKEN=… npx playwright test e2e/live-qa.spec.ts
```

The audio tests skip themselves when archive.org is unreachable. They play
real audio. Their heartbeats go to the e2e database, never production.

## The six reported bugs

### 1. "Change name does nothing"

**What was wrong.** A cold rename worked in Chromium and in WebKit (installed
on the VPS for this). The listener's session never sent a rename at all. Two
defects could each swallow the click, and both are fixed:

- **Save was silently disabled when the name was too long.** Past 32
  characters Save went grey, and the only hint was a small "33/32". Pressing it
  did nothing. The red e2e reproduced this as a click timeout. Save now stays
  pressable. `nameProblem()` checks the name locally and gives the reason
  inline: "Names can be at most 32 characters.", "Type a name first." Server
  refusals (the filter, a taken name, the 10-minute limit) also appear inline.
- **Pressing a small Win98 button made it grow.** The pressed padding was the
  medium size's for every size, so "Change name" went from 86×25 to 102×29 px
  on mousedown. At the end of a wrapping row, it could jump to the next line
  under the pointer before the click landed. Pressed padding now only shifts
  between sides (`Button.tsx`). `button-press.test.tsx` holds that for every
  size, from the classes the component renders.

**e2e:**
- The next call carries the new name, in the sender's and another client's view.
- The name survives a refresh.
- Too long, refused and rate-limited each show their reason inline.
- Pressing Change name does not move or resize it. This test was red on the
  old build (86×25 → 102×29).

**Mutations:**
- `name-too-long-says-why`
- `name-save-never-silently-disabled`
- `button-press-no-grow`

### 2. The live count

**What was wrong.** Pausing tuned the tab out (see 3), and a reload forgot it
was tuned in. Together those dropped a listener from the live count on the
most ordinary actions. On top of that, the heartbeat only beat when `tuned`
changed, so a pause or a resume moved the count up to a minute late.

**Fix.** There is still one source: `getPresence().live`, fed by the heartbeat's
`live` flag from `tunedInLive()`. A tab counts when its playing source is the
station. `tunedInLive()` is now false while held paused. `usePresence` beats
the moment `tunedInLive()` flips, whatever flipped it: tune in, pause, resume,
leave, or a reload's first ▶.

**e2e:**
- Join, refresh, press ▶: still counted, and the on-screen `data-live` shows
  the same number.
- Leave: the count drops within one presence poll.

**Mutations:**
- `live-held-not-live`
- `live-beat-on-playing`
- `live-reload-comes-back-held`

### 3. Station controls

**Leave the station** used to call `tuneOut()`, which only cleared state. The
audio kept playing and the show stayed in the player. `leaveStation()` now
tunes out, stops the player the way the player stops itself (the
`live-stop` global, `stopPlayerForLive()`), and deletes `last-episode-id`, so a
refresh does not bring the show back.

**A library show while live** already tuned out. That now also holds while
the station is held paused, which is a new state.

**Pause** used to tune out, which dropped the listener from the count and
turned the next ▶ into an ordinary resume from the paused second. A pause now
**holds** the station:
- It stays tuned, with `paused: true`, and the show stays in the player.
- The program timers stop, so no station ID and no next show start behind a
  paused player.

▶ from anywhere (the bottom player, MediaSession, `togglePlay`) reaches
`takeLiveResume()` synchronously at the top of `resumePlayback`, inside the
gesture:
- If the same show is still on, the playhead is moved to the live second and
  the element resumes.
- Otherwise the station starts whatever is on now.

The Studio says "Paused." and offers **Rejoin live** beside Leave. A reload
comes back held, via `sessionStorage` `hd-live-tuned`.

**e2e** (one test for each of these):
- Leave stops the audio, clears the player, and stays cleared after a refresh.
- A library show leaves the station. On a phone the test now uses the sheet's
  ▶ Play: a tap alone starts nothing, and the reload re-primes the element, so
  "src changed" was not evidence.
- Pause stays in the station, and resume lands within 2 s of the station's
  second.

**Mutations:**
- `live-pause-holds`
- `live-held-starts-nothing`
- `live-resume-jumps-to-live`
- `live-resume-hook-wired`
- `live-leave-stops-player`
- `live-stop-handler-wired`
- `live-leave-forgets-show`

A reload also found a first-visit bug. A first-time listener tunes in before
the library has seeded, so the station plays a row made from the slot. That
row has no id, so neither `last-episode-id` nor history was ever written, and
a refresh brought back an empty player with nothing for ▶ to resume.
`browser-station.ts` reads the rows again when the seed settles and gives the
player the real row (`adoptRow`). Mutations: `live-adopt-library-row`,
`live-prefetch-after-seed`.

### 4. Lines

The line never changed. `lineFor()` is a stable function of the client ref.
But the SSE hello's `recent` and the resume's catch-up sent the stored
**index**, while the broadcast and the header sent the label. After a reload,
a caller's own calls read "5" under a header saying "Line 6".
`publicMessage()` now maps the line to its label once, for every shape.
`messages.db.test.mjs` checks that one caller's label is equal in the hello,
their POST, the broadcast, the replay and the resume. The e2e checks the same
across a refresh. Mutation: `live-line-label-everywhere`.

### 5. The Studio's heading

It was a `span` holding "Coast to Coast AM - Colonizing the Moon", the same
lead for every Coast broadcast. It is now an `h2` with the episode title, and
the show is in the kicker ("Now playing · Coast to Coast AM").
`splitShowTitle()` splits at the first " - " only. Mutations:
`live-heading-is-episode`, `split-show-title-first-dash`.

### 6. The placeholder

"Call in as Retired Lighthouse Keeper in Ely" did not fit on desktop, and at
390 wide it needed 267 px in a 266 px box. Names can be 32 characters, so no
placeholder that carries the name can fit. It is now "Call in…". The header
already says who you are. The e2e measures the text against the box and
requires that it names nobody. Mutation: `live-placeholder-short`.

## The first-time listener walk

This is a scripted walk of the whole flow in a fresh profile, at 1440×900 and
at 390×844:

1. Land on `/`.
2. Find Live.
3. Read the Studio.
4. Tune in.
5. Open the phone lines.
6. Change name.
7. Call in.
8. Pause.
9. Rejoin.
10. Reload while live.
11. Leave.
12. Visit Radio and Stats.

Each step took a screenshot, and console errors and 4xx/5xx responses were
recorded. Findings, all fixed unless marked otherwise:

| # | Found | Fix | Proof |
|---|---|---|---|
| A1 | **The welcome page never mentions the station.** A first visit's only way on was "Enter the archive", and nothing hinted that a live station exists. | "Or tune in live. The station is on the air." under the Enter button, going to `/live` (and marking the visit, like Enter). | e2e "a first visit can find the station"; `welcome-live.test.tsx`; mutation `welcome-offers-live` |
| A2 | **At 390 wide the Studio was 555 px wide.** The grid had no explicit column, and an implicit track is sized to max-content (the untruncated "Up next" title). The clock was clipped, "Up next" ran off the edge, and the **live count was off screen entirely**. | `grid-cols-[minmax(0,1fr)]` on a phone. | e2e "nothing in the studio is wider than the screen" (red on the old build); mutation `live-studio-grid-shrinks` |
| A3 | **On desktop the call-in box started below the fold, and the list sat on the oldest call.** The Window body is a scrolling block, not a flex column, so the chat's `flex-1` grew to its content. The whole window scrolled instead of the list, and "follow new calls" had nothing to scroll. | The chat fills its window (`h-full`), so the list scrolls itself. | e2e "the call-in box is on screen and the newest call is in view" (red on the old build); mutation `live-chat-fills-window` |
| A4 | **Seeking while live was undone silently.** ±15, +30, the scrubber, the arrow keys and a lock-screen scrub all moved the playhead, and the drift check put it back ten seconds later with no explanation. | While tuned and not held, `seek()` is refused with a toast: "You're listening live: everyone hears the same second. Leave the station to scrub or change speed." Held paused, seeking works as always. | e2e "a seek while live is refused" (red on the old build); unit; mutations `live-seek-refused`, `live-locked-not-when-held` |
| A5 | **A saved speed fought the station.** A listener at 1.5× tuned in at 1.5×, drifted, and was pulled back every ten seconds. | The station always plays at 1×, and the speed button is refused while live, with the same reason. An ordinary show afterwards gets the listener's speed back. | unit; mutations `live-plays-at-1x`, `live-rate-button-refused` |
| A6 | **■ Stop while live held the station with an empty player.** It read as a pause. | Emptying the player is leaving. | unit; mutation `live-stop-leaves` |
| A8 | **On a phone the Studio opened scrolled down to the log's ON AIR row.** The clock, the live count and Now playing were above the top of the screen. The guide called `scrollIntoView`, which scrolls every scrolling ancestor, and on a phone the log's box grows to fit its rows, so the page scrolled. It only shows when the show on air is far down the day's log, which is why it first went red on CI at 6 PM Pacific (after the 16a8f49 deploy) and was then reproduced on production. | `revealInGuideBox()` scrolls the log's own box, and only when that box overflows (desktop). | `program-guide-scroll.test.tsx`; e2e "nothing in the studio is wider than the screen" (its in-viewport check); mutations `live-guide-never-scrolls-page`, `live-guide-reveals-on-air` |
| A7 | **The same number had two names:** "tuned in live" in the Studio and "listening live" in the phone lines. | "tuned in live" everywhere. | unit; mutation `live-count-one-wording` |

**Considered and left as they are:**
- **Call timestamps are local time; the Studio clock is Pacific.** The station
  runs on its own clock, labelled "PT", because the program's day turns over
  there. A call is a message, and a listener reads when it was said in their
  own time. On the walk (a UTC browser) the two differed by seven hours, which
  is correct for that browser.
- **Report buttons are large on a phone.** They are the 44 px touch floor that
  every tap target here keeps. Folding them into a menu is a design change,
  not a bug.
- **The Studio has no "Rejoin" while tuned and playing.** There is nothing to
  rejoin; it appears only while held.

No console errors or failed requests came from the site on the walk. The
first run's CORS and `/mirror` 404 came from the walk script sending
`X-Forwarded-For` to archive.org. There is no local mirror, so the mirror
could not have served it.

## The phone's Live screen (2026-10-12)

Live on a phone is the most valuable screen, so it was redesigned in both
looks around three things: one unmistakable Listen button, what is on and why
it is worth hearing, and the phone lines visible without hunting.

From the top of `PhoneLive` (`src/components/live/LiveStation.tsx`):

1. **The hero** (`live-hero`): the ON AIR lamp and "N listening live"
   (`listen-count`, the one presence feed); the show's title
   (`live-now-title`), "with Guest · 1992" (`live-now-meta`), and **the hook**
   (`live-hook`): one line on why it is worth hearing, from
   `showHook()` (`src/lib/live/hook.ts`). The hook is the catalog's own words,
   never invented: a notable show's sourced "why" (`data/notable.json`)
   first, else the first sentence of `aiSummary`, cut at a word under 120
   characters. A show with neither gets no hook. Then the time left and up
   next, and **one big button** in the same place in every state:
   - not tuned: **▶ Listen live** (`live-tune-in`, `tuneIn()` inside the tap);
   - tuned and playing: "On the air with you" (`live-listening`) and
     **Leave the station**;
   - held (paused): **Rejoin live** (`live-rejoin`) and Leave;
   - refused at the change of show: **Tap to rejoin**, and the lock screen is
     named as a way back.
   Between shows it is a station break with a countdown.
2. **Call in** (`live-call-in`), sticky at the top of the column, as before.
3. **The latest calls** (`phone-lines-preview`): the last three calls
   (`preview-call`), and a "Call in…" box (`live-call-box-open`). The whole
   card opens the phone lines sheet, sized to what the iOS keyboard leaves
   (`LiveChatSheet`). The preview and the sheet share **one** stream
   (`useLiveChat` is called once by `PhoneLive`), so the room is joined once
   and the sheet is full the moment it opens. The stream now connects when a
   phone opens /live, not when the sheet opens: one SSE connection per phone
   on the Live screen.
4. **Install to home screen**, when it applies (`docs/funnel.md`), in the
   flow below the calls: it never covers the Listen button or the call box.
5. **The Studio**: the clock, up next and the day's log. On a phone it has no
   buttons and no "Now playing" of its own: the hero has them, so there is
   one Listen, one Leave.

Win98 draws the same pieces in its chrome: a raised grey Listen button, the
preview as Notepad lines, and the sheet holds `NotepadPhoneLines`.

**Phone Lines in Radio's place.** On a phone the Night tab bar has a Phone
Lines tab (`data-nav="phone-lines"`, `md:hidden`) and the Win98 taskbar a
Phone Lines button (`w98-task-phone-lines`), between Live and Stats. Both,
and Win98's Start menu and the installed app's shortcut, go to one URL,
`/live?lines=1` (`src/lib/live/phone-lines.ts`). The Live screen opens the
sheet (a phone) or puts the cursor in the call box (a desktop) and replaces
the URL with `/live`. `phone-lines-request.ts`, the in-memory request it
replaces, is gone. A desktop keeps its layout: the lines beside the console.

**Tests:** `live-station.test.tsx` (each look: the hero, tuned/held, the
hook from Dexie and none without one, the preview and the shared stream,
`?lines=1`), `hook.test.ts` (every catalog hook is a prefix of its source),
`phone-lines.test.ts`, `taskbar-phone.test.tsx`, `radio-retired.test.tsx`;
e2e `live-qa.spec.ts`. **Mutations:** `listen-live-*`, `live-hero-*`,
`live-preview-*`, `live-sheet-shares-stream`, `live-lines-intent-*`,
`phone-lines-only-one`, `hook-*`, `win98-phone-lines-task`,
`night-phone-lines-*`.

## Missed it? Play from the start (2026-11-28)

On 2026-11-23 a listener wrote in the phone lines that they wished they had
caught Harlot with everyone, and another said they were listening to it on
YouTube instead. Tonight's log named every show the station had aired and
offered no way to hear one.

- **A show that has aired** gets a small **Play from the start** under its
  line in Tonight's log, on a phone and a desktop, in both looks
  (`ProgramGuide`'s `onReplay`, `data-testid="live-guide-replay"`, a 44 px
  `::after` target on a phone). The show on the air and the shows still to
  come get nothing: the station plays those, at the same second for everyone.
  The phone hero keeps its one big button.
- **The tap** (`playSlotFromStart`, `src/services/live/browser-station.ts`)
  plays the listener's own library row (read ahead with the schedule; a row
  made from the slot when the library lacks it) from 0:00
  (`requestStartAt(hash, 0)`, so a saved position does not decide it), through
  the ordinary play path, with nothing awaited. It is a pick like any other:
  tuned in, it leaves the station.
- **Counted as `library`**, never `live`: the station's numbers stay the
  station's. There is no surface of its own (adding one changes the
  `play_events.surface` CHECK and sang3r.com's reading of `playsBySurface`).
- Tests: `src/components/live/__tests__/log-replay.test.tsx`, the replay test
  in `live-station.test.tsx` (phone and desktop, both looks) and the
  `playSlotFromStart` block in `browser-station.test.ts`. Mutations
  `log-replay-*`.

**Last night (2026-11-29).** Play from the start offered only today's aired
shows, and the station day starts at midnight Pacific: until the day's first
show ended (11:18 UTC on 2026-11-28), a listener who missed the night before
had nothing to tap on /live.

- **A fold under Tonight's log**, "Last night · yyyy-mm-dd" (`LastNight.tsx`,
  `data-testid="live-last-night"`), phone and desktop, both looks: the station
  day before, every show with its Play from the start (the same
  `playSlotFromStart`, so the same rules: from 0:00, a `library` play, it
  leaves the station).
- **Open by itself** while nothing of today has aired (`opensAtFirst`), closed
  the rest of the day. It reads only once open: `GET /api/live/day?day=`
  (`src/services/live/past-day.ts`), the day as its Tonight page shows it,
  read-only (today and later are 400, so it never freezes a day), cached an
  hour. Then it reads the listener's own rows for those shows ahead
  (`readAheadRows`), so a tap plays the library row, not a stand-in.
- A failed read says so; closing and opening reads again. A tab open across
  midnight remounts the fold for the new day (keyed by the schedule's day).
- Tests: `src/components/live/__tests__/last-night.test.tsx`,
  `src/app/api/live/__tests__/day-route.test.ts`, the two Last night tests in
  `live-station.test.tsx` and the read-ahead test in
  `browser-station.test.ts`. Mutations `last-night-*`.

**The Request Line's herald is the station talking.** It arrives as a station
line with reason `request` (`postStation(text, "request")`), and the lines
headed it "From the archive". `isStationNotice()` (`src/services/live/client.ts`)
heads both reasons "From the station", in Night and in Notepad. Mutation
`station-notice-request-herald`.

## A weak signal: behind, not skipping (2026-12-23)

A listener on a phone (feedback, 2026-12-12): "Doesnt seem to play nice on
mobile networks, sounds like a skipping cd". Every stall ended with the drift
correction (`waiting` then `playing`, more than 2 s behind) seeking to the
live second, which the element had not downloaded: the seek threw the buffer
away and opened a new range, which stalled, which was corrected again. A
second of sound, a cut, a jump ahead.

Now a correction to an undownloaded second is made at most once in
`COLD_SEEK_GAP_MS` (5 minutes) per tune-in; between, the station plays behind.
One into what the element already holds (`buffered`) is free and always made.
Tuning in again starts with one allowed. The listener is a few seconds behind
the room's lines on a weak link, as on a real radio stream, instead of
hearing skips.

Tests: three in `src/audio/__tests__/live-station.test.ts` ("on a weak
link…", "a catch-up into what is already downloaded…", "tuning in again…"),
mutations `live-cold-seek-*` and `engine-buffered-ranges`, and
`e2e/weak-link.spec.ts`: the e2e stack's fixture mirror in its weak mode (each
request's first 8 s at once, then 4 s of audio every 7 s, paced per file),
at 375/390/430 in both looks and dark at 390, in Chromium and WebKit. It
counts the element's stalls (the control, in Chromium: at least 2) and its
jumps to audio it did not hold (at most 1 in two minutes). archive.org's audio
is refused and the player's failover takes the station to `/mirror`; the weak
mode is a cookie (`hd_e2e_weak=1`), so the element's request is untouched.
Against the build without the fix (mutation `live-cold-seek-hold`) it failed
in both: Chromium 3 stalls and 3 jumps, WebKit 13 jumps in the two minutes.
Playwright's WebKit on Linux is GStreamer, not iOS: it fires no `waiting`
and reads on from where it began, so it proves the station's logic, not how
an iPhone loads. On WebKit the playhead froze after each jump and only a
jump started it again, so a playhead that stood still across two drift checks
(`STUCK_CHECKS`) is caught up whatever the hold says: there is no sound to
skip. WebKit is held to one jump per two checks there (4 or 5 in the two
minutes, against 13 without the fix).

Seen on the way, not fixed here (the next item): on this weak link the
watchdog gives up on the start (the failover to the mirror) and the player
shows "This broadcast isn't coming through" with Retry, while the element goes
on to play. The build without the fix shows it the same way
(`/root/scratch/hd-skip/out-control/shots/`).

## Why the earlier e2e missed all of this

- **They asserted on the machinery, not on what a listener sees.**
  "Messages arrive in under 2 s" is true while the label on them is wrong.
  "Two clients are within 1 s" is true while pausing throws you out.
- **Nobody reloaded.** Four of the six bugs, and the first-visit row bug, only
  show after a refresh.
- **A check that passes for the wrong reason.** "The library show changed the
  element's `src`" passed on a phone that never started the show, because the
  reload re-primed the element. `live-qa.spec.ts` asserts the other show is
  playing.
- **Two unit-test harnesses hid their subject.**
  - The fake playhead kept advancing through a pause, so "resume jumps to
    live" passed without the jump.
  - jsdom's load algorithm reset `playbackRate`, and a speed set outside `act`
    applied after the station started, so "plays at 1×" passed without the
    fix. Mutations `live-resume-jumps-to-live` and `live-plays-at-1x` survived
    until both harnesses were fixed. See `docs/disconnected-checks.md`.
