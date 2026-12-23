# Rocket: Night Drive (branch `screensaver`)

1. Run: `HD_DIST_DIR=.next-rocket npx next build && npx next start -H 127.0.0.1 -p 4710` (test database env). Or the static copy: branch `drive-static`, `cd drive-static && python3 -m http.server`.
2. Open `/drive` (play.sang3r.com serves port 4710). Press **Turn the key** (or Space).
3. **B** or *Brights*: the porches blink back; a real driver elsewhere sees your headlights.
4. **,** and **.** (or the knobs) turn the dial: 620 OPEN LINE is the show you are playing, three more stations are past it.
5. When something crosses the sky, press **I saw it** (or S): the count is the real people who pressed it.
6. **Pull over** for the postcard; *Send this night* shares `/drive/<night>`, which opens the same road with the dare.
7. Win98 desktop: Start > Settings > Display > Screen Saver > Night Drive > Preview.
8. Test switches: `/drive?hold=1&seed=7&ev=hover` draws one still frame (`?n=` works only on the static copy).
9. On by default; `NEXT_PUBLIC_NIGHT_DRIVE=0` at build turns it off. Full account in `docs/night-drive.md`.
