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

**Same timeline, or not listed.** A saved position, a bookmark, a shared
moment, the station's offset into a slot, the level envelope and the
failover's seek are all seconds into the show. A copy is listed only when its
frames add up to the catalog's length within 2 s, so the rip can take over at
the same moment. An edited copy (breaks cut, an intro missing) is not listed,
however good it sounds.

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
hour files. By the same rough measure (no margin), about 34 of the 100
reach a wider band than their rip: that is what a time map from the copy to
the rip (for every position, offset, envelope and failover) would unlock. Not
built; whether to is the lead's call.
