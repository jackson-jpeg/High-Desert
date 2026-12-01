# Plan, from Thursday 2026-12-03: supporters (Jackson approved 2026-11-30 21:18 ET, through the lead 2026-12-01 02:20 UTC)

Work starts Thursday after the weekly reset, before the views plan batches.

1. **New tiers by total given**, replacing Station Owner / Night Owl / Regular Caller / Caller everywhere (Stats, the on-air thank-you script `scripts/donor-shoutout.mjs` and its copy of `TIERS`, sang3r's admin `SupportersTab.tsx`, CLAUDE.md's Supporters note, `docs/admin-console.md`):
   - Area 51 Caller $100+
   - Mel's Hole $50+
   - Wild Card Line $10+
   - First-Time Caller, any amount
   Today: Mel's Hole Joseph K. ($50); Wild Card Line Alexandra M. ($15) and Rachel B. ($10); First-Time Callers Austin M. and Craig A. Nobody holds Area 51 Caller yet.
2. **A fourth Stats tab, "Supporters"**, next to Station, You, Archive, the same on phone and desktop, with its own URL `/stats/supporters`. The full list moves off Station (and out of the 5aa127d side card). On desktop keep a small side card: the top tier held plus "See all supporters". The on-air thank-you links to `/stats/supporters`.
3. **Make the top tier worth reaching.** The Area 51 Caller slot sits at the top of the tab as an open, blinking line ("The Area 51 line is open. Be the first caller.") until someone claims it. Perks, built and listed on the tab:
   - Area 51 Caller: picks one show a month for the live station (jumps the Request Line); a badge by their chat name in the phone lines; their own on-air thank-you line.
   - Mel's Hole: a smaller chat badge.
   - Supporters tell Jackson their chat name when they give; he sets it in sang3r's High Desert admin (needs a field there and a way for the chat to read it).
   - Each tier's perks in one short line under the Venmo and PayPal links.

Done means: tests for the tier math, grouping and the shout-out (plus mutations); read back at 390 and 1280 in both looks; no em dashes in listener text.

Notes for the builder (not part of the ask): the blink should stop under `prefers-reduced-motion` and stay slow and low-contrast (CLAUDE.md, Halloween: flashing was removed as a photosensitivity risk). The monthly pick touches the Request Line's SQL (`live_request_night()`, `services/live/schema.sql`) and `applyRequest`; the badge touches the chat's hello/message shapes (`docs/live-chat.md`) and the admin console. Names stay first name and last initial only (`supporters.test`).
