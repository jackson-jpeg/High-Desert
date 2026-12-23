# Night Drive

A night drive through the high desert with the show on the radio. Built to
the lead's mockup (2026-12-23); its engine is `src/lib/drive/engine.js`, the
mockup's code with the hooks below. On from the commit Jackson approves;
`NEXT_PUBLIC_NIGHT_DRIVE=0` at build time turns it off (`src/lib/drive/flag.ts`):
then `/drive`, `/api/drive`, the moon in the player and the Screen Saver tab do
not exist.

## The one sentence

Every porch light in the valley is a real person listening right now, and
when something crosses the sky, everybody sees it at the same second.

## What is real

- **Porch lights** are the other people on the site (`useCommunityNow().online`
  less you, who are in the car), one each, brighter while they play. A light
  comes on far down the road when someone arrives and goes dark when they
  leave. Never a name or a place: only the count. Never a pretend light: the
  mockup's `?n=` is dropped on the site (`siteQuery`). With nobody else on:
  "Nobody else on the road. Just the voice."
- **Brights.** Your flash is `POST /api/drive {action: "flash"}`; every other
  driver's tab sees headlights blink far off on its next poll (4 s) and says
  so. When nobody else is driving the porches blink back as in the mockup,
  captioned as porches ("3 porches blinked back."), never as people.
- **Sightings** come off one clock (`src/lib/drive/sightings.ts`): three an
  hour, seeded by the UTC hour, each in its own third of it, so every driver
  sees the same thing at the same second (server clock from the live sync;
  a late arrival joins mid-way, past 8 s it waits for the next).
- **"I saw it"** shows while the thing is in sight and 4 s after (`VIS` in the
  engine), then fades; a tap during the fade is "Too late. Nobody will believe
  you." A press posts the sighting's key; the count is the other drivers who
  pressed it inside the window (`sawLine`: "Nobody else saw it."). The
  window is the same length for every kind, so the server needs no schedule.
- **The show in the sky.** The middle sighting of each hour follows the
  station's show at that second (`locate()` over the day's guide, the same for
  every driver) when its title or guest says what it is about (`onAirKind`:
  a UFO show brings the light over the ridge, Bigfoot the eyes, Open Lines
  the ringing booth), and its caption names the show. Only catalog words,
  never anything put in anyone's mouth.
- **Time.** After a first night, one real minute is one mile at 60 mph and
  the sky lightens at the listener's own sunrise, from the browser's time
  zone only (`src/lib/drive/sun.ts`, 37 N, never a location). The first
  night is the mockup's fast night (about two and a half minutes) with its
  own sightings, which nobody else can have seen.
- **The radio is the show.** 620 OPEN LINE names what is playing and the
  engine makes no sound of its own there. Off it, the show turns down under
  the other three stations (`setEngineVolume`) and comes back on the way
  back: playback is never paused, restarted or seeked. On iOS the drive has
  no sound at all (`uiSoundsSupported`), so the dial changes nothing there.
  Turn the key with nothing playing tunes in to the station, inside the tap.

## The server (`src/services/drive/pulse.ts`, `/api/drive`)

Memory only, nothing stored: a driver is an HMAC of a random per-tab id
under a per-process salt, on the road for 45 s after its last poll. Flashes
are kept 30 s, presses 2 h. Limits: polls 30 a minute, a flash every 4 s and
40 an hour, 20 presses an hour, 409 outside a sighting's window. Not the
audience (`isNotAudience`) is answered and not counted.

## Ways in

- `/drive` (both looks, between the app's bars, so a phone's player stays).
- The moon beside the sleep timer in both looks' players.
- Win98 desktop: Display Properties > Screen Saver (default (None), a wait in
  minutes of listening, Preview). It starts only while a show plays and the
  page is on screen, never on a phone, and any input ends it.
- A postcard's link `/drive/<lights>-<hhmm>-<miles>-<night>-<road>` puts the
  friend on the sharer's road with the dare over the key, and has its own card.

## Rules

No words in Art Bell's mouth. Stops when hidden (the frame loop and the
drive's AudioContext). Reduced motion: one still frame. Never touches the
sleep timer. Fonts: VT323 and DSEG (both OFL, `public/fonts/drive/`).
The engine's sprite colours are exempt from no-raw-hex (pixel art); the page
chrome is `drive.css` on `--hd-drive-*`.
