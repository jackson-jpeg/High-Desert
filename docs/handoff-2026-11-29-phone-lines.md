# Handoff: the call box under the Win98 player on phones, fixed live 2026-11-29

The lead for Jackson, 17:06 and 17:11 UTC: on an iPhone you could not type in
the chat. In the Win98 look at 375x812, with the player playing, the Phone
Lines Notepad's "Call in..." field and Call in button sat at y=720, under the
mini player (`hd-w98-amp-lcd-mini`, `hd-w98-amp-btn-touch`). Night was fine.

## Cause

`#hd-main` gets `isolation: isolate` on a Win98 phone (`src/styles/desert.css`,
for the desert night behind the windows). That came in with UI push 1b,
`d5d136d`, live 2026-11-27 09:26 UTC as `4bc82eb`. It was **not** `427ae46`
(Last night). The sheet (`LiveChatSheet`, `fixed`, `z-50`) rendered inside
main, so its z-50 counted only inside main's stacking context. The player bar
(`fixed`, `z-20`, outside main) and the taskbar won every tap at the bottom of
the screen. Measured on production before the fix (`elementFromPoint` at each
control's centre, 375x812, station playing):

- Calling from: the amp bar;
- Call in...: the amp's title button;
- Call in: `hd-w98-amp-btn-touch`.

Night does not isolate main, so it was untouched.

## Fix (`937feea`, `cfb18d2`, `1344382`; live as `1344382`)

- `LiveChatSheet` is portalled to `document.body` (`createPortal`), so no
  ancestor can put it under the player again. Its backdrop covers the player
  and taskbar as it was meant to; the sizing from `visualViewport` (keyboard
  open) and the safe-area padding are unchanged.
- Tests that looked for the sheet inside their container look in the document
  (`live-station.test.tsx`'s `q()`, `sheet-focus.test.tsx`).
- `src/components/live/__tests__/sheet-portal.test.tsx`: the sheet's parent is
  the body, outside an isolated `#hd-main`. Mutation `live-sheet-portal`, red.
- `e2e/phone-lines-reach.spec.ts`:
  - at 375x812 and 390x844, Win98 and Night (Night as the control that must
    keep passing);
  - the station is tuned in and playing, and the lines are opened in the page;
  - `elementFromPoint` at the centre of the call field, Call in and Calling
    from must return that element;
  - then a typed call lands in the field.
  - It runs in Chromium (`mobile`) and in WebKit (`iphone` with `E2E_WEBKIT=1`;
    added to that project's `testMatch`).
  - Playwright's WebKit on Linux decodes no MP3, so there "playing" is
    Chromium's assertion. WebKit checks the tap geometry with the show loaded
    in the player bar.
  - The hit test is polled for 5 s through the sheet's slide-up.
- CLAUDE.md, Live station UI: the sheet is portalled, and why.

## Checks

- Targeted vitest (5 files, 101 passed), lint, typecheck, `npm run build`.
- Mutation `live-sheet-portal`: red.
- The spec on the local build (e2e database): 16 of 16 passed, Chromium and
  WebKit, each test twice.
- **Control:** the same spec against production before the deploy (`427ae46`)
  failed Win98 at both sizes ("Your call at y=720 is covered by BUTTON...", the
  amp) and passed Night.
- check:seo on the build was clean. check:csp on the build showed only the
  `/live-api` 404s of a bare `next start`, as on 11-28 and 11-29.
- Deploy `1344382`: clean, with the returning visitor ok in Chromium and
  WebKit. Station notices before and after: both 201.
- Production:
  - the spec: 8 of 8 passed (both engines, both looks, both sizes);
  - check:csp: 9 routes clean. A first run hit 429s on /live, my own rate
    limit right after the e2e runs; the rerun was clean;
  - check:seo: 50 pages, no findings.
- Shots: Mac `~/Downloads/high-desert-2026-11-29-phone-lines/`.

## Not checked

The iOS keyboard itself. Playwright cannot open it. The sheet's keyboard
handling (lifted by what the keyboard covers, sized from `visualViewport`) is
unchanged and was correct before; the bug was the stacking context, not the
keyboard. The first check on a real iPhone is Jackson's.

## Process notes

- My mutation-run work (below) briefly held this session's heavy turn and
  delayed this fix's `npm ci`. I stopped my own job by its task.
- Two stub processes of a `weekly-mutations` test, left running by one of my
  mutations, were killed by PID. The stub now ends itself after 30 s.

## Left

- The mutation-run fix (the lead's 16:45 mandate) is on branch
  `mutations-converge` in `/root/hd-mutfix`, not merged yet.
