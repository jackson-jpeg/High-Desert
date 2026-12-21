-- High Desert — community stats schema (Postgres, self-hosted).
--
-- Replaces the previous Vercel KV / Redis key layout:
--   ep:{id}              -> episode_plays
--   lb:alltime           -> episode_plays ORDER BY plays DESC
--   lb:week:YYYY-WNN     -> weekly_plays
--   active               -> active_sessions
--   rt:{id}              -> episode_ratings
--   rt:user:{ip}:{id}    -> rating_votes (voter is now an HMAC, never the ip)
--
-- Apply with:  psql "$DATABASE_URL" -f scripts/schema.sql   (idempotent)

CREATE TABLE IF NOT EXISTS episode_plays (
  episode_id text PRIMARY KEY,
  plays      bigint NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS episode_plays_plays_idx
  ON episode_plays (plays DESC);

CREATE TABLE IF NOT EXISTS weekly_plays (
  week       text   NOT NULL,
  episode_id text   NOT NULL,
  plays      bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (week, episode_id)
);
CREATE INDEX IF NOT EXISTS weekly_plays_week_plays_idx
  ON weekly_plays (week, plays DESC);

-- Presence. `seen_at` is refreshed by a heartbeat from every open tab, so it
-- answers "who is on the site". `listening_at` is set only by a play event, so
-- it answers "who has audio going". Until listening_at existed this table was
-- written solely by recordPlay, which meant the number the UI called "active
-- listeners" silently excluded everyone who was browsing.
CREATE TABLE IF NOT EXISTS active_sessions (
  session_id text PRIMARY KEY,
  seen_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE active_sessions
  ADD COLUMN IF NOT EXISTS listening_at timestamptz;
-- What that session is playing, so the site can show *what* the community is
-- listening to and not merely how many people are here. Cleared alongside
-- listening_at when playback stops. Never joined to session_id on read: the
-- API only ever returns per-episode counts.
ALTER TABLE active_sessions
  ADD COLUMN IF NOT EXISTS episode_id text;
-- Which client (IPv4 address or IPv6 /64) the session belongs to, as an HMAC
-- under a salt that exists only in the running process's memory. It exists to
-- cap how many sessions one client can hold in the online count (HD-007:
-- session ids are minted client-side, so without a cap "online" was whatever
-- number a script wanted). Not reversible, not joinable to rating_votes.voter,
-- and gone with the row five minutes after the tab closes. NULL on rows written
-- before the column existed; those simply do not count toward anyone's cap.
ALTER TABLE active_sessions
  ADD COLUMN IF NOT EXISTS client_ref text;
CREATE INDEX IF NOT EXISTS active_sessions_client_ref_idx
  ON active_sessions (client_ref, seen_at);
CREATE INDEX IF NOT EXISTS active_sessions_seen_at_idx
  ON active_sessions (seen_at);
CREATE INDEX IF NOT EXISTS active_sessions_listening_at_idx
  ON active_sessions (listening_at);

-- Rolling log of individual play events, 24h retention.
--
-- episode_plays is a counter and listener_samples only stores a cumulative
-- total, so neither can answer "what did someone just put on" — the single
-- most alive thing this site can show. Deliberately holds no session id: it
-- records that an episode was played, not who played it.
CREATE TABLE IF NOT EXISTS recent_plays (
  id         bigserial PRIMARY KEY,
  episode_id text        NOT NULL,
  played_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recent_plays_played_at_idx
  ON recent_plays (played_at DESC);

-- Traffic history. active_sessions is a live set that getPresence() prunes as
-- it counts, and episode_plays is a running total with no timestamps, so before
-- this table nothing in the system retained *when* anything happened — there
-- was no way to draw a trend.
--
-- total_plays is the running SUM(episode_plays.plays) at sample time; the API
-- derives per-bucket deltas from consecutive rows. Storing the cumulative value
-- rather than a delta means a missed sample degrades to a flat segment instead
-- of inventing a spike.
CREATE TABLE IF NOT EXISTS listener_samples (
  sampled_at  timestamptz PRIMARY KEY,
  online      int    NOT NULL DEFAULT 0,
  listening   int    NOT NULL DEFAULT 0,
  total_plays bigint NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS listener_samples_sampled_at_idx
  ON listener_samples (sampled_at DESC);

-- avg is derived on read (sum / count) rather than stored, so it can never
-- drift out of sync with its inputs the way the cached Redis field could.
CREATE TABLE IF NOT EXISTS episode_ratings (
  episode_id text   PRIMARY KEY,
  sum        numeric NOT NULL DEFAULT 0,
  count      bigint  NOT NULL DEFAULT 0
);

-- One row per (voter, episode). Makes re-rating idempotent: the aggregate is
-- adjusted by the delta rather than double-counted.
--
-- `voter` is HMAC-SHA256(client bucket, RATING_VOTER_SECRET) as 64 hex — the
-- bucket being the IPv4 address or the IPv6 /64 (src/lib/utils/client-key.ts).
-- It held the raw client IP until HD-008; rows from then are converted in place
-- by scripts/migrate-hash-voters.mjs, once. Kept forever next to episode ids,
-- which is why it must never be an address.
CREATE TABLE IF NOT EXISTS rating_votes (
  voter      text     NOT NULL,
  episode_id text     NOT NULL,
  rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (voter, episode_id)
);

-- ---------------------------------------------------------------------------
-- Permanent history
--
-- Everything above is either a counter with no timestamps (episode_plays), a
-- live set that is pruned as it is read (active_sessions), a 24h ticker
-- (recent_plays) or a 90-day sample window (listener_samples). None of it can
-- answer "what was played on a Tuesday last spring". These two tables are the
-- forever log, and they are the only tables here that are never pruned.
-- ---------------------------------------------------------------------------

-- One row per play, kept indefinitely.
--
-- Distinct from recent_plays, which is a 24h ticker feeding the "on air" strip
-- and is pruned in the same statement that writes it. This one only grows: at
-- the site's traffic a decade of plays is still a few hundred thousand rows.
--
-- session_ref carries the anonymous per-page-load id so a listening session's
-- sequence of plays can be reconstructed while it is recent. It is NULLed out
-- after SESSION_REF_RETENTION_DAYS by anonymizeOldSessions(), so the permanent
-- record degrades to exactly what recent_plays always was — an episode and a
-- time, attached to nobody. The id was never linkable to a person or to a
-- returning visitor (see src/lib/utils/session-id.ts); expiring it means the
-- long tail cannot even group one session's listening after the fact.
CREATE TABLE IF NOT EXISTS play_events (
  id          bigserial   PRIMARY KEY,
  episode_id  text        NOT NULL,
  played_at   timestamptz NOT NULL DEFAULT now(),
  session_ref text
);
-- Which host the audio came from: archive | mirror | cache | local
-- (src/audio/sources.ts). Added with the archive.org outage mirror; rows from
-- before it are NULL — unknown, deliberately not back-filled as "archive".
ALTER TABLE play_events ADD COLUMN IF NOT EXISTS source text;
-- The build that sent the play: the commit's short SHA the page was served as
-- (src/lib/utils/build-id.ts). NULL for rows before 2026-09-28 and for a page
-- that could not say. The release line counts a row against the build that
-- wrote it, so a tab left open on old code is counted apart from the release.
ALTER TABLE play_events ADD COLUMN IF NOT EXISTS build text
  CHECK (build IS NULL OR build ~ '^[0-9a-f]{7,40}(-[0-9a-f]{7})?$');
-- Where the play was started (src/audio/play-surface.ts, docs/usage-tracking.md):
-- the tab it was started on, or `live` (the station), `queue` (a queue advance
-- or a pick from the queue), `restore` (the remembered show's first play),
-- `palette` (the command palette). NULL for rows before 2026-10-12 and for a
-- value the server does not know: unknown, never a refused play.
ALTER TABLE play_events ADD COLUMN IF NOT EXISTS surface text
  CHECK (surface IS NULL OR surface IN ('library', 'radio', 'live', 'stats', 'show', 'palette', 'queue', 'restore', 'other'));
-- The look the page that sent the play was rendered in, `win98` or `night`
-- (src/lib/look/look.ts, docs/looks.md). NULL for rows before 2026-10-12 and
-- for a value the server does not know: unknown, never a refused play.
ALTER TABLE play_events ADD COLUMN IF NOT EXISTS look text
  CHECK (look IS NULL OR look IN ('win98', 'night'));
CREATE INDEX IF NOT EXISTS play_events_played_at_idx
  ON play_events (played_at DESC);
CREATE INDEX IF NOT EXISTS play_events_episode_idx
  ON play_events (episode_id, played_at DESC);
-- Partial: anonymizeOldSessions() only ever looks for rows that still have a
-- ref, and after the first pass that is a small recent slice of the table.
CREATE INDEX IF NOT EXISTS play_events_session_ref_idx
  ON play_events (played_at) WHERE session_ref IS NOT NULL;

-- Daily rollup of traffic, kept indefinitely.
--
-- listener_samples is pruned at 90 days because 2-minute resolution is only
-- interesting while it is recent. Rolling each day up before that happens is
-- what makes multi-year history possible without keeping 650k sample rows a
-- year. Recomputed for the last few days on every sample, so a late-arriving
-- or corrected sample is picked up rather than frozen in.
CREATE TABLE IF NOT EXISTS traffic_daily (
  day            date   PRIMARY KEY,
  peak_online    int    NOT NULL DEFAULT 0,
  peak_listening int    NOT NULL DEFAULT 0,
  avg_online     numeric NOT NULL DEFAULT 0,
  avg_listening  numeric NOT NULL DEFAULT 0,
  plays          bigint NOT NULL DEFAULT 0,
  -- Distinct session_refs seen that day. Goes stale-but-correct once the refs
  -- expire: the count is written at rollup time, not derived on read.
  sessions       int    NOT NULL DEFAULT 0,
  samples        int    NOT NULL DEFAULT 0
);
-- The instant of the day's peak_online: the first sample that reached it. The
-- peaks were always maxima; "when" was only ever answerable from the raw
-- samples, which are pruned at 90 days. NULL for days rolled up before this
-- column (scripts/backfill-traffic-peaks.sql fills those that still have
-- samples) and for days with no sample at all.
ALTER TABLE traffic_daily ADD COLUMN IF NOT EXISTS peak_at timestamptz;

-- Playback failures.
--
-- Added after a user reported that shows "sometimes don't start" and assumed it
-- was their own fault. The direct cause was client-side, but the reason it went
-- unreported for so long is that a failed play left no trace anywhere: it was
-- invisible to them and invisible to us. This table is the trace.
--
-- Deliberately thinner than play_events. There is no session ref and no ip:
-- the question it answers is "which episodes fail, on what kind of device",
-- which needs counts per episode and nothing per person. `ua_class` is a
-- seven-value bucket (see src/lib/utils/platform.ts), never a raw user-agent.
--
-- Pruned at 90 days in the same statement that inserts, like recent_plays.
-- Unlike play_events this is operational data, not a record worth keeping: once
-- a bad episode is fixed, its failures are noise.
CREATE TABLE IF NOT EXISTS playback_failures (
  id         bigserial   PRIMARY KEY,
  episode_id text        NOT NULL,
  -- timeout | stall | play-rejected | network-error | decode-error | empty-media
  -- empty-media is the odd one: the transfer succeeded and the file contains no
  -- broadcast, so it is never retried and points at the catalog, not the network.
  kind       text        NOT NULL,
  -- Whether the automatic retry ran, and whether it rescued the listen. A
  -- recovered=true row means nobody saw a problem but the episode is flaky.
  retried    boolean     NOT NULL DEFAULT false,
  recovered  boolean     NOT NULL DEFAULT false,
  elapsed_ms integer     NOT NULL DEFAULT 0,
  ua_class   text        NOT NULL DEFAULT 'other',
  at         timestamptz NOT NULL DEFAULT now()
);
-- The host that failed (see play_events.source). NULL on older rows.
ALTER TABLE playback_failures ADD COLUMN IF NOT EXISTS source text;
-- The build that wrote the row (see play_events.build). NULL on older rows.
ALTER TABLE playback_failures ADD COLUMN IF NOT EXISTS build text
  CHECK (build IS NULL OR build ~ '^[0-9a-f]{7,40}(-[0-9a-f]{7})?$');
-- Free-text context, only ever written for advisory kinds. Today that is
-- empty-media-suspected, which carries the duration `loadedmetadata` claimed so
-- the five-second floor can be judged against real traffic before it is given
-- the power to stop a show. Added separately so re-running this file on a
-- database that predates it is still a no-op.
ALTER TABLE playback_failures
  ADD COLUMN IF NOT EXISTS detail text;
-- The reporting tab's random id, one per page load and never the presence
-- session (so a failure cannot be joined to a play). It is what lets one tab
-- pressing Try Again 35 times count as one lost start (LOST_START_GAP_MINUTES
-- in src/services/stats/db/failures.ts, 2026-10-11). NULL on older rows; the
-- row itself is pruned at 90 days.
ALTER TABLE playback_failures
  ADD COLUMN IF NOT EXISTS tab_ref text
  CHECK (tab_ref IS NULL OR tab_ref ~ '^[A-Za-z0-9_-]{8,64}$');
-- The look the page was rendered in, and whether the tab was tuned in to the
-- live station's show (2026-10-12). Starts failed could not be split by either:
-- play_events had a look, failures did not. NULL / false on older rows.
ALTER TABLE playback_failures ADD COLUMN IF NOT EXISTS look text
  CHECK (look IS NULL OR look IN ('win98', 'night'));
ALTER TABLE playback_failures ADD COLUMN IF NOT EXISTS live boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS playback_failures_at_idx
  ON playback_failures (at DESC);
CREATE INDEX IF NOT EXISTS playback_failures_episode_idx
  ON playback_failures (episode_id, at DESC);

-- ---------------------------------------------------------------------------
-- The live station (src/lib/live/schedule.ts, src/services/live/days.ts)
-- ---------------------------------------------------------------------------

-- Tuned in to the live station: set by the heartbeat while this tab is tuned
-- and playing (or in the station ID between shows), NULL on a beat that says
-- it is not. getPresence() counts distinct clients with it inside the active
-- window as `live` — the same function, the same window, the same client
-- identity as `online` and `listening`, so the three can never disagree.
ALTER TABLE active_sessions
  ADD COLUMN IF NOT EXISTS live_at timestamptz;

-- One row per station day (Pacific), frozen the first time it is asked for.
-- A day's program depends on community plays, which move constantly; frozen,
-- every restart and every process serves the same program, and the 14-day
-- repeat rule reads what actually aired. Generated under an advisory lock
-- (frozenDay) and never updated. Tens of KB a day; kept.
CREATE TABLE IF NOT EXISTS live_days (
  day        date        PRIMARY KEY,
  program    jsonb       NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The station never airs a broken file (2026-10-11). `audio_checks` is one
-- full frame walk per file (scripts/verify-live-day.mjs, nightly before the
-- next Pacific day is frozen): a file fails on a midstream change of sample
-- rate or channels, no audio, or far less audio than catalogued. A file's
-- bytes do not change, so a row is never re-walked. frozenDay() swaps any
-- slot whose file is `ok = false` for a fan favorite that passed.
CREATE TABLE IF NOT EXISTS audio_checks (
  file_hash  text        PRIMARY KEY,
  ok         boolean     NOT NULL,
  reason     text,
  seconds    real,
  segments   jsonb,
  checked_at timestamptz NOT NULL DEFAULT now()
);

-- The station's circuit breaker (src/services/live/breaker.ts): 3 listeners
-- failing on the show on the air within 2 minutes cut it there, and the
-- schedule puts `replacement` on after one station ID. Applied at read time
-- (applyOverrides); the frozen day is untouched. Kept: the digest reports them.
CREATE TABLE IF NOT EXISTS live_overrides (
  slot_start  bigint      NOT NULL,
  file_hash   text        NOT NULL,
  day         date        NOT NULL,
  cut_at      bigint      NOT NULL,
  replacement text,
  clients     integer     NOT NULL,
  kinds       text[]      NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (slot_start, file_hash)
);
CREATE INDEX IF NOT EXISTS live_overrides_day ON live_overrides (day);

-- ---------------------------------------------------------------------------
-- The arrival funnel (src/services/stats/db/funnel.ts, docs/funnel.md)
-- ---------------------------------------------------------------------------

-- How many browsers that first arrived on `day` went on to each step: `visit`
-- (the arrival itself), `live` (saw the Live screen), `tune` (tuned in) and
-- `call` (made a first call on the phone lines). A browser reports each step at
-- most once, ever, and against the day it first arrived (its cohort), so a
-- day's row reads as a funnel: of these arrivals, how many got how far.
-- Browsers that were here before this table existed are not in it at all.
-- `device` is the browser's class when it arrived, phone (narrower than 768
-- px, the app's own breakpoint) or desktop, and stays with it: the funnel is
-- read per device, because the phone and the desktop are different screens.
-- Counters only: no session, no address, no browser id, nothing per person.
CREATE TABLE IF NOT EXISTS funnel_daily (
  day    date   NOT NULL,
  device text   NOT NULL CHECK (device IN ('phone', 'desktop')),
  step   text   NOT NULL CHECK (step IN ('visit', 'live', 'tune', 'call', 'return')),
  n      bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, device, step)
);
-- `return` (2026-10-12): the browser came back on a later UTC day than its
-- cohort day (within the 30 days a cohort is open). The CHECK is replaced so
-- a table made before then takes the new step too.
ALTER TABLE funnel_daily DROP CONSTRAINT IF EXISTS funnel_daily_step_check;
ALTER TABLE funnel_daily ADD CONSTRAINT funnel_daily_step_check
  CHECK (step IN ('visit', 'live', 'tune', 'call', 'return'));
-- The look the browser was in when it took the step, `win98` or `night`
-- (docs/looks.md); NULL for rows before 2026-10-12. A browser counts each step
-- once in each look it takes it in: `again` marks the count in a second look
-- (it switched), so the per-look funnels are whole while the totals, which
-- read only `again = false`, still count each browser once.
ALTER TABLE funnel_daily ADD COLUMN IF NOT EXISTS look text
  CHECK (look IS NULL OR look IN ('win98', 'night'));
ALTER TABLE funnel_daily ADD COLUMN IF NOT EXISTS again boolean NOT NULL DEFAULT false;
-- The key grows by look and again. A NULL look is one row, not many
-- (NULLS NOT DISTINCT, Postgres 15+), so the old rows keep their identity;
-- the index exists before the old key is dropped, so uniqueness never lapses.
CREATE UNIQUE INDEX IF NOT EXISTS funnel_daily_key
  ON funnel_daily (day, device, step, look, again) NULLS NOT DISTINCT;
ALTER TABLE funnel_daily DROP CONSTRAINT IF EXISTS funnel_daily_pkey;

-- ---------------------------------------------------------------------------
-- Usage: tab views, time per tab, arrivals (src/services/stats/db/usage.ts,
-- docs/usage-tracking.md)
-- ---------------------------------------------------------------------------

-- Per UTC day, tab and device: `views` is one per tab entered (client-side
-- navigation included, POST /api/stats/view), `minutes` one per minute
-- heartbeat from a tab that was on screen. `device` is phone (narrower than
-- 768 px, the app's breakpoint) or desktop at the time. Counters only: no
-- session, no address, no browser id.
CREATE TABLE IF NOT EXISTS route_daily (
  day     date   NOT NULL,
  route   text   NOT NULL CHECK (route IN ('welcome', 'library', 'radio', 'stats', 'live', 'show', 'other')),
  device  text   NOT NULL CHECK (device IN ('phone', 'desktop')),
  views   bigint NOT NULL DEFAULT 0,
  minutes bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, route, device)
);

-- Per UTC day: browser sessions by where they came from, the tab they landed
-- on and the device. `source` is a coarse class decided in the browser
-- (src/lib/usage/arrival.ts); the referrer, its host and the URL are never
-- sent. One per browser session (sessionStorage).
CREATE TABLE IF NOT EXISTS arrival_daily (
  day     date   NOT NULL,
  source  text   NOT NULL CHECK (source IN ('reddit', 'google', 'other-search', 'ai', 'social', 'internal', 'direct', 'other')),
  landing text   NOT NULL CHECK (landing IN ('welcome', 'library', 'radio', 'stats', 'live', 'show', 'other')),
  device  text   NOT NULL CHECK (device IN ('phone', 'desktop')),
  n       bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, source, landing, device)
);
-- The look the session landed in, `win98` or `night` (docs/looks.md); NULL for
-- rows before 2026-10-12 and for a value the server does not know. Part of the
-- key, the same way as funnel_daily's (NULLS NOT DISTINCT; the index before
-- the old key goes).
ALTER TABLE arrival_daily ADD COLUMN IF NOT EXISTS look text
  CHECK (look IS NULL OR look IN ('win98', 'night'));
CREATE UNIQUE INDEX IF NOT EXISTS arrival_daily_key
  ON arrival_daily (day, source, landing, device, look) NULLS NOT DISTINCT;
ALTER TABLE arrival_daily DROP CONSTRAINT IF EXISTS arrival_daily_pkey;

-- ---------------------------------------------------------------------------
-- Visitors (src/services/stats/db/visitors.ts, docs/visitors.md)
-- ---------------------------------------------------------------------------

-- One row per browser: a random id the browser minted and keeps in
-- localStorage (`hd-visitor`, src/services/stats/visitor-client.ts). Never an
-- address: the location columns are what the request's address resolved to in
-- the self-hosted geo database at request time (src/lib/geo/geoip.ts), and the
-- address itself is never written anywhere.
--
-- `origin` says where a row came from:
--   browser  a browser that posted /api/stats/visitor;
--   funnel   a backfilled arrival: funnel_daily counted a new browser on
--            `first_day` (it has no id, so the row is a placeholder for it).
--            A browser that posts with that cohort day *claims* one (the
--            placeholder is deleted in the same transaction), so a browser is
--            never counted twice. reconcileVisitorBackfill() keeps the
--            placeholders equal to funnel arrivals minus claimed browsers.
-- `funnel_cohort`/`funnel_device`/`funnel_look`: the browser's own funnel
-- arrival (day, device, look), when it has one; what a claim matches.
-- `here_before`: the browser arrived with a library already in it, i.e. it
-- was a visitor before the funnel began (2026-09-27). Its first_seen is when
-- this table first saw it, not when it first came.
-- Distinct browsers seen per UTC day (2026-11-17, for sang3r.com's export):
-- one added the first time a browser posts /api/stats/visitor on a day, in the
-- same transaction as its visitors row. A counter, no id. Days before the
-- table existed have no row, and the export reports them as null, never 0.
CREATE TABLE IF NOT EXISTS visitor_daily (
  day    date   NOT NULL,
  device text   NOT NULL CHECK (device IN ('phone', 'desktop')),
  n      bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, device)
);

CREATE TABLE IF NOT EXISTS visitors (
  id            text        PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{16,64}$'),
  origin        text        NOT NULL DEFAULT 'browser' CHECK (origin IN ('browser', 'funnel')),
  first_seen    timestamptz NOT NULL DEFAULT now(),
  last_seen     timestamptz NOT NULL DEFAULT now(),
  first_day     date        NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  last_day      date        NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  -- Distinct UTC days this browser was seen on.
  visit_days    int         NOT NULL DEFAULT 1 CHECK (visit_days >= 1),
  device        text        NOT NULL CHECK (device IN ('phone', 'desktop')),
  look          text        CHECK (look IS NULL OR look IN ('win98', 'night')),
  -- ISO 3166-1 alpha-2, and the subdivision's English name ("California").
  -- The latest lookup; NULL when unknown (a placeholder, or no geo database).
  country       text        CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  region        text        CHECK (region IS NULL OR length(region) <= 80),
  here_before   boolean     NOT NULL DEFAULT false,
  funnel_cohort date,
  funnel_device text        CHECK (funnel_device IS NULL OR funnel_device IN ('phone', 'desktop')),
  funnel_look   text        CHECK (funnel_look IS NULL OR funnel_look IN ('win98', 'night'))
);
CREATE INDEX IF NOT EXISTS visitors_last_seen_idx ON visitors (last_seen DESC);
CREATE INDEX IF NOT EXISTS visitors_funnel_slot_idx
  ON visitors (first_day, device) WHERE origin = 'funnel';
CREATE INDEX IF NOT EXISTS visitors_cohort_idx
  ON visitors (funnel_cohort, funnel_device) WHERE origin = 'browser' AND funnel_cohort IS NOT NULL;

-- Where the people here right now are: the heartbeat's request resolved in the
-- geo database (never the address). Gone with the row, like everything else
-- in active_sessions.
ALTER TABLE active_sessions ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE active_sessions ADD COLUMN IF NOT EXISTS region text;

-- "Tuning in from": one row each time a tab tunes in to the live station, with
-- where it resolved to. No session, no client, no address. `city` only when
-- the geo database says the city is reliable (an accuracy radius it reports
-- and that is small; DB-IP Lite reports none, so with it `city` stays NULL).
-- Pruned at 7 days by the sample timer.
CREATE TABLE IF NOT EXISTS visitor_tuneins (
  id      bigserial   PRIMARY KEY,
  at      timestamptz NOT NULL DEFAULT now(),
  country text        CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  region  text        CHECK (region IS NULL OR length(region) <= 80),
  city    text        CHECK (city IS NULL OR length(city) <= 80)
);
CREATE INDEX IF NOT EXISTS visitor_tuneins_at_idx ON visitor_tuneins (at DESC);

-- Station sponsors (2026-11-09, docs/station-breaks.md): per UTC day, per app,
-- where (`air`: the spot played to a tuned-in listener; `chat`: the station
-- break card; `stats`: the /stats panel) and what (`heard`, `seen`, `click`
-- on the App Store link). Counters only: no session, no address, no id.
CREATE TABLE IF NOT EXISTS sponsor_daily (
  day     date   NOT NULL,
  app     text   NOT NULL CHECK (app IN ('sogojet', 'screenreceipts', 'simsunday')),
  surface text   NOT NULL CHECK (surface IN ('air', 'chat', 'stats')),
  event   text   NOT NULL CHECK (event IN ('heard', 'seen', 'click', 'mute')),
  n       bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, app, surface, event)
);

-- Level and Clean up, the in-browser audio processing (2026-11-15,
-- docs/audio-processing/README.md): per UTC day, what happened, counted.
-- Switches flipped (`level-on` ...), shows started with each on (`play-*`),
-- and every fallback to plain playback (`unavailable-*`, `fallback-*`).
-- Counters only: no session, no address, no id.
-- "Less of this guest" (2026-12-06, the call-in lines: listeners asked for
-- less Linda Moulton Howe and Sean David Morton): one row per guest
-- (guestsOf key, lower case) per voter. `voter` is voterId(), an HMAC under
-- RATING_VOTER_SECRET, never an address. A guest turned down by 3 distinct
-- voters in 90 days waits behind the other fan favorites (buildDay); their
-- own date still airs. Rows older than 90 days are pruned on each write.
CREATE TABLE IF NOT EXISTS guest_downs (
  guest text        NOT NULL CHECK (length(guest) BETWEEN 3 AND 120),
  voter text        NOT NULL CHECK (voter ~ '^[0-9a-f]{64}$'),
  at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (guest, voter)
);

-- Listener feedback (2026-12-06, the call-in lines asked for "a small
-- feedback link"): what a listener typed, the area it was sent from and the
-- look and device, nothing else. No session, address, agent or id. Read by
-- the weekly digest (scripts/digest.mjs, "Feedback"). Kept a year.
CREATE TABLE IF NOT EXISTS feedback (
  id     bigserial   PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  body   text        NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  route  text        CHECK (route IN ('welcome', 'library', 'radio', 'stats', 'live', 'show', 'other')),
  look   text        CHECK (look IN ('win98', 'night')),
  device text        CHECK (device IN ('phone', 'desktop'))
);
CREATE INDEX IF NOT EXISTS feedback_at_idx ON feedback (at);

CREATE TABLE IF NOT EXISTS dsp_daily (
  day   date   NOT NULL,
  event text   NOT NULL CHECK (event IN (
    'level-on', 'level-off', 'cleanup-on', 'cleanup-off',
    'play-level', 'play-cleanup', 'play-plain',
    'unavailable-ios', 'unavailable-unsupported',
    'fallback-load', 'fallback-worklet', 'fallback-stalled', 'fallback-silent',
    'fallback-underrun'
  )),
  n     bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event)
);
-- `fallback-underrun` (2026-12-06): the CHECK is replaced so a table made
-- before then takes the new event too.
ALTER TABLE dsp_daily DROP CONSTRAINT IF EXISTS dsp_daily_event_check;
ALTER TABLE dsp_daily ADD CONSTRAINT dsp_daily_event_check CHECK (event IN (
  'level-on', 'level-off', 'cleanup-on', 'cleanup-off',
  'play-level', 'play-cleanup', 'play-plain',
  'unavailable-ios', 'unavailable-unsupported',
  'fallback-load', 'fallback-worklet', 'fallback-stalled', 'fallback-silent',
  'fallback-underrun'
));

-- Interface counters (2026-11-30, src/lib/usage/ui-events.ts): per UTC day,
-- which views and controls were used, by device and look. Asked for before
-- the Library redesign. Counters only: no session, no address, no id.
CREATE TABLE IF NOT EXISTS ui_daily (
  day    date   NOT NULL,
  event  text   NOT NULL CHECK (event IN (
    'library-list', 'library-dial', 'boot-shown', 'boot-left',
    'lines-open', 'random-show', 'play-live', 'shows-page', 'remind-request'
  )),
  device text   NOT NULL CHECK (device IN ('phone', 'desktop')),
  look   text   NOT NULL CHECK (look IN ('win98', 'night', 'unknown')),
  n      bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event, device, look)
);
-- `remind-request` (2026-12-21): the CHECK is replaced so the table made
-- before then takes the new event too.
ALTER TABLE ui_daily DROP CONSTRAINT IF EXISTS ui_daily_event_check;
ALTER TABLE ui_daily ADD CONSTRAINT ui_daily_event_check CHECK (event IN (
  'library-list', 'library-dial', 'boot-shown', 'boot-left',
  'lines-open', 'random-show', 'play-live', 'shows-page', 'remind-request'
));

-- Two-pass Level (docs/audio-processing/README.md, "Two-pass Level"): one
-- gain envelope per catalog episode, computed from the whole file by
-- scripts/level-envelopes.mjs (one ffmpeg ebur128 pass) and served by
-- GET /api/level/envelope. Metadata only: int8 gains in 0.25 dB steps, 10 a
-- second. No audio is ever stored. A failed attempt keeps its error and try
-- count (data NULL) so the job backs off instead of hammering archive.org.
CREATE TABLE IF NOT EXISTS level_envelopes (
  file_hash   text        PRIMARY KEY,
  version     smallint    NOT NULL,
  frames      integer     NOT NULL DEFAULT 0 CHECK (frames >= 0),
  data        bytea       CHECK (data IS NULL OR octet_length(data) = frames),
  lufs        real,
  source      text        CHECK (source IS NULL OR source IN ('pin', 'repaired', 'archive', 'better')),
  error       text,
  tries       integer     NOT NULL DEFAULT 0,
  measured_at timestamptz NOT NULL DEFAULT now()
);
-- `better` (2026-12-07): measured on the show's better-quality copy
-- (src/data/better-copies.json), which is what plays. The CHECK is replaced
-- so a table made before then takes it too.
ALTER TABLE level_envelopes DROP CONSTRAINT IF EXISTS level_envelopes_source_check;
ALTER TABLE level_envelopes ADD CONSTRAINT level_envelopes_source_check
  CHECK (source IS NULL OR source IN ('pin', 'repaired', 'archive', 'better'));

-- A show heard to its end (UI plan push 6, batch 4: "Most finished"). One row
-- each time the player's `ended` fires for a show that really ended (not an
-- empty file, not iOS's early `ended` on a dropped connection), the live
-- station's included. An episode and a time, attached to nobody: no session,
-- no client, no address. Read beside play_events from FINISHES_SINCE
-- (src/services/stats/db/report.ts).
CREATE TABLE IF NOT EXISTS play_finishes (
  id          bigserial   PRIMARY KEY,
  episode_id  text        NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS play_finishes_at_idx ON play_finishes (finished_at DESC);

-- Sync boxes (2026-12-07, Jackson: "free", Inbox 04c14971; docs/sync.md): a
-- listener's Export file, encrypted in their browser with a key from their
-- sync code. The server never sees the code: `id` is SHA-256 of it, and
-- `data` is AES-GCM ciphertext it cannot open. `version` makes an upload
-- that raced another one a 409, never a silent overwrite. A box not synced
-- for 180 days is deleted. No session, address, agent or id of anyone.
CREATE TABLE IF NOT EXISTS sync_boxes (
  id         text        PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
  version    integer     NOT NULL CHECK (version >= 1),
  iv         text        NOT NULL CHECK (iv ~ '^[A-Za-z0-9+/]{16}$'),
  enc        text        NOT NULL CHECK (enc IN ('gzip', 'none')),
  data       text        NOT NULL CHECK (length(data) BETWEEN 1 AND 2097152),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sync_boxes_updated_idx ON sync_boxes (updated_at);
