# 2026-12-01: "my stats reset" was the www redirect (handoff)

## What happened
- 16:54 UTC, phone lines, "Nibiki" (West of the Rockies): "Wow, as I approach 200 hours listened my stats reset. Lame. I didn't delete cookies what gives?"
- Cause: ba24fc1 (2026-11-30 01:26 UTC) redirected www.highdesert.space to highdesert.space. They are different origins. A listener's library, history, Listened hours, streak and settings live only in the origin's IndexedDB/localStorage (there is no server copy), so every www listener landed on an empty bare origin. Their www data was never deleted.
- This listener (Android 10 Chrome): 6,409 requests from www pages in the logs before the redirect, 305 since, all bare.
- Reach: 1,403 distinct addresses loaded www pages in the 16 days of logs (8,643 for bare). An upper bound: bots, and one person on two networks counts twice.
- Ruled out in the 7 days of commits: no Dexie version bump (still v9), no service-worker change, no storage key rename; every added `.clear()` is in a test.

## Done
- 18:1x UTC: the redirect removed from the highdesert vhost (repo and live), `nginx -t`, reload. www `/`, `/library`, `/stats` 200 on 5aa127d; the chat already allows the www origin. The shared map `/etc/nginx/conf.d/www-to-bare.conf` still lists highdesert.space but nothing in the highdesert vhost uses it now. Before-copy of the vhost: `/root/scratch/hd-www/highdesert.conf.before` (removed with scratch at session end; the commit before a45728c has it).
- Guard: `scripts/__tests__/nginx-vhost.test.ts` "www keeps its own origin", mutation `nginx-www-no-redirect` (red). 18/18.
- 18:13:19 UTC, Jackson's notice posted as the station (read back): "Sorry about that! A change on our end Sunday night sent www.highdesert.space listeners to a fresh copy of the site, so your stats looked wiped. Nothing was deleted. It's undone now, so reload www.highdesert.space and your hours should be back. If they're not, tell me here."
- Not done: a browser readback of www (cancelled with the heavy queue at the lead's word, 18:22). Curl shows 200 and the build meta; load it in a browser first thing.

## Next (Wednesday night, 2026-12-02): the one-time move, www to bare
- A www page that reads its IndexedDB (episodes' user fields, progress, history, bookmarks, playlists, userPrefs) and the hd-* localStorage keys, and hands them to a hidden bare iframe by postMessage (exact origin checks both ways). The bare side merges add-only with the existing Import (`src/services/user-data/portable.ts`, `plan()`/apply: local values win, positions to the later listen), so the few days some listeners spent on bare since 2026-11-30 survive.
- Verify on bare (counts per table, a digest) before marking www done; never delete the www data. Mark done on both sides so it runs once.
- Only after it is proven on real browsers (Chromium, WebKit/iOS, an installed PWA from www), consider the redirect again: www then does the move first, and only then redirects. The vhost test and mutation must change with it, deliberately.
- Watch: iOS keeps a home-screen PWA's storage apart from Safari's; a PWA installed from www keeps opening www.

## Also open
- `hd-me-page` branch: High Desert's own /_me, waiting for approval to install (sanger-fix-a4 asked).
- Thursday plan (supporters): `docs/sessions/plan-2026-12-03-supporters.md`; views batches after.

## 2026-12-23: the redirect, deliberately
- The lead (from Search Console: www served the page itself) asked for a 301 www to bare, path and query kept, shipped inside Inbox d958ef89 so Jackson's tap decides it. The vhost test and mutations changed with it: `nginx-www-301-keeps-path`, `nginx-www-301-not-served`, `nginx-www-80-one-hop` (the old `nginx-www-no-redirect` is gone). Installed with `scripts/install-vhost.sh`.
- Measured on 2026-12-22 before it: 49 addresses still loaded www pages, 23 of them ran the move. A www browser whose data never moved (no visit since 2026-12-04, or a WebKit hand-off still due) keeps it on www, untouched, but cannot reach it once the redirect is on. Taking the redirect back out restores that, as on 2026-12-01.
