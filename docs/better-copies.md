# Better-quality copies

The lead for Jackson, 2026-12-07 (Inbox 25291924): *the station should prefer
the better-quality copy of a show when one exists, keeping the low-bitrate rip
as fallback.*

## Why

57% of the catalog is a 32 kbps rip or worse (2026-12-06, from size over
length: under 28 kbps 258 shows, 32 kbps 547, 48 kbps 374, 64 kbps 120,
80 to 96 kbps 26, 128 kbps 82). Call-in lines on the phone lines called the
sound terrible; the cause was the sources, not distance (`docs/NEXT.md`).

## How it plays

`src/data/better-copies.json` lists each show with a better copy:
`{fileHash, url, identifier, file, kbps, ripKbps, seconds, sampleRate,
channels, bandwidthHz, ripBandwidthHz}`. `resolveSources()`
(`src/audio/sources.ts`) puts the copy's archive.org URL first in place of the
catalog's `sourceUrl`; the mirror (`/mirror/{fileHash}`, which serves or fills
the rip) stays behind it as the fallback, by the usual failover. Every start
path goes through `resolveSources`: the player, the station, a show page's
`<audio>`, the scan preview. The play is still recorded as source `archive`.

**Same timeline, or a checked time map.** A saved position, a bookmark, a
shared moment, the station's offset into a slot, the level envelope and the
failover's seek are all seconds into the show, the rip's seconds. A copy is
listed when its frames add up to the catalog's length within 2 s, or, if it
is an edited copy (breaks cut, an intro missing), when it has a time map onto
the rip that was checked against the audio (below).

## Edited copies (the lead for Jackson, 2026-12-07, Inbox 3386fb4d)

*"Play the edited better copies too, but only where the time map is checked
against the audio (spot-check a few points per show) so chapter marks and
show notes still line up."* The app has no chapter marks as such; what is
tied to seconds in a show is listed above, and all of it stays in the rip's
seconds.

**The map** (`map` in the entry, `[c, r, len]` segments: copy seconds
c..c+len are rip seconds r..r+len; `ripSeconds`, the rip's length).
`scripts/lib/time-map.mjs` builds it from the audio: both files decoded to an
8 kHz speech-band (200 to 3,400 Hz) energy contour, 10 ms frames, so a 16 kbps
rip and a 128 kbps copy are compared on what both carry. Every 20 s, a 30 s
window of the copy is matched against the rip (normalised cross-correlation,
coarse at 100 ms, then to 10 ms); windows that agree on an offset form a
segment; each segment's edges are walked out in 0.1 s steps with a 3 s window,
and where two meet, the cut is put at the crossover.

**The check.** Listed only when the map is in order in both clocks, covers
85% of the rip or more, and every spot check passes: 15 s of the rip at six
points across the show (8% to 88%) and 5 s after every cut, compared with
the copy where the map puts it, at every lag within 2 s. A point passes when
its best lag is within 0.25 s of the map and correlates at 0.8 or better. The
checks are written into the entry (`checks`), and
`src/audio/__tests__/sources.test.ts` holds every listed map to them. A map
off by one second fails (`scripts/__tests__/time-map.test.ts`, with its
control), and so does an unrelated recording.

**The player** converts only where it meets the element
(`src/audio/time-map.ts`, keyed by the copy's URL, `hd_retry` ignored):
`seekEngine` takes the show's second, the position tick and `engineState`
report it, the duration is the rip's, the end checks (`ended-early`,
`duration-sanity`) and the watchdog's retry and failover seek work in it, the
show page's `#t=` and its Play button convert, and the Level envelope is
read at it. A seek into a cut lands where the copy resumes. The rip, the
mirror and a same-timeline copy have no map, so nothing changes for them.
Listening time stays the element's own (time heard).

**Not on the station.** The live station plays the rip for an edited copy
(`resolveSources(…, {live})`, the next slot's prefetch too). Everyone on the
station hears the same second; a cut would put a copy's listeners ahead of it
and the drift check would pull them back to the cut every ten seconds.
Same-timeline copies still play on the station.

**The level envelope** of an edited copy is measured on the copy and put on
the rip's clock (`onRipClock`, `scripts/level-envelopes.mjs`): each rip frame
takes the copy's gain at the mapped second. Across a cut the browser is right
again at the next `timeupdate`.

**Its run:** `node scripts/find-better-copies.mjs --edited --cache <dir>
[--write]` (the contours are cached by URL, loudness numbers only).

**The level envelope** is measured on the copy that plays
(`scripts/level-envelopes.mjs`, `source = 'better'`). An envelope measured on
the rip before its copy was listed is measured again on the next run.

**The station's pre-air walk** (`verify-live-day.mjs`) still judges the show
by the catalog's file. Each listed copy has already passed the same rule
(`audioVerdict`, one sample rate and channel layout throughout) in the
generator.

## How the list is made

`node scripts/find-better-copies.mjs [--write]` (niced; archive.org only, one
request at a time). For every catalog show it looks in the Art Bell
collections (`COLLECTIONS`) for a file with the show's air date in its name,
within 2 s of its length, at 48 kbps or more and at least 16 kbps above the
rip. Then:

1. **Really better.** ffmpeg measures a 40 s slice from the middle of the rip
   and of the copy: the level above 5, 7, 11 and 15 kHz relative to the
   whole. The copy must reach a higher band (at or above -58 dB) than the rip.
   A band at or near a file's Nyquist frequency never counts: ffmpeg's
   highpass past Nyquist passes noise, and the first run credited a 22 kHz
   rip with 15 kHz of bandwidth.
2. **Plays everywhere.** The copy is walked frame by frame
   (`scripts/measure-duration.mjs`) and must pass `audioVerdict` with one
   configuration, and match the catalog's length within 2 s.

The first match that passes is listed. Re-run after a catalog change and
commit the JSON.

## What the first run found (2026-12-07)

Of 1,412 shows, 118 have a same-date copy within 10% of the length at a
clearly higher bitrate. Only 18 of those have the rip's length to the second,
and of those 18, 16 are the same rip encoded again at a higher bitrate (same
sample rate, same bandwidth) and would sound no better.

**Listed: 2 shows.**

| Show | Rip | Copy |
|---|---|---|
| 1994-06-07, Richard C. Hoagland, Mars | 64 kbps, 22 kHz mono, nothing above 7 kHz | `art-bell-1990-2000`, 128 kbps, 48 kHz stereo, to 11 kHz |
| 1995-04-09, Travis Walton and Mike Rogers (Dreamland) | 16 kbps, 11 kHz mono, nothing above 5 kHz | `art-bell-episodes`, 73 kbps, 44.1 kHz stereo, to 7 kHz |

The other 100 are edited (their lengths differ from the rip's by 3 s to more
than 5 minutes; most are `art-bell-episodes`, with breaks cut) or split into
hour files.

### Edited copies, mapped (2026-12-07)

Of the 100, 31 were clearly better by the same 6 dB rule (69 were the rip's
band again, at a higher bitrate). **14 are listed** with a map that passed
every spot check:

1994-04-03, 1994-07-24, 1994-09-18, 1994-11-06, 1994-11-13, 1994-11-15,
1994-11-20, 1995-02-05, 1995-02-12, 1995-03-05, 1995-03-12, 1995-05-11,
1995-06-01, 1995-07-04 (3 to 15 segments each, covering 93% to 100% of the
rip, 8 to 20 checks each).

**Refused, 17:** 3 whose maps had the right offsets but a spot check that
correlated under 0.8 (1994-07-31, 1994-08-21, 1994-09-04), and 14 whose
segments came out of order in one clock (2002-12-18 and thirteen 2005 shows in
`art-bell-2001-to-2010`: the copy's parts are in another order than the rip's,
or repeat). A map that is not in order in both clocks is never listed.

**16 shows in all** play a better copy: the 2 with the rip's timeline and the
14 edited.
