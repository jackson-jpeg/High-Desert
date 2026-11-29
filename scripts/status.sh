#!/usr/bin/env bash
#
# One command for "is High Desert healthy?". Installed on PATH as
# `highdesert-status` (a wrapper in /root/vps-tools/bin). Run it at the start
# of a session, alongside repo-bundle-status and sogojet-deploy-status.
#
# Each line is OK, WARN or FAIL. Exits non-zero if any line is FAIL.
#
#   deploy    the last deploy (.deploy/attempt): FAIL "FAILED" when it failed or
#             was killed, until a deploy succeeds. Then the deployed commit
#             (.deploy/deployed) vs HEAD, and HEAD vs origin. Only commits that
#             touch what `next build` is made from are drift: docs, the scripts
#             and the chat (they run from their own units and deploys), the
#             units, tests, lint and CI need no web deploy (2026-10-30)
#   service   highdesert.service active, and the installed unit == deploy/highdesert.service
#   nginx     the installed vhost == deploy/nginx/highdesert.conf (WARN on drift:
#             the stats write limit and the X-Forwarded-For overwrite live there)
#   backup    highdesert-backup-status (OK / FAILED / STALE after 36h)
#   sampler   highdesert-sample.timer active and its last run succeeded recently
#   failures  starts the listener lost in the trailing 7 days, counted as the release
#             line counts them (/api/stats/failures?since=<7 days ago>): failures the
#             retry or the mirror did not rescue, one per tab per show; rescues and
#             repeats beside it. WARN at 3%+ on 300+ plays, or 10%+ on 30+ (2026-10-12:
#             it used to divide every failure row by plays, and read 21.5% in a week
#             when 5.3% of starts were lost)
#   peaks     Signal Traffic's peaks nest: peak(30d) >= peak(7d) >= peak(24h) for online
#             and listening, from /api/stats/traffic; FAIL if a longer window reads lower
#   funnel    the last 7 days' arrivals and how far they got, from /api/stats/funnel:
#             first visits -> saw the Live screen -> tuned in -> called, then the
#             same shares for the browsers that arrived as phones (docs/funnel.md).
#             Reported, never judged; WARN only if it cannot be read. Then the
#             before-and-after verdict's progress, or the verdict once written
#             (scripts/funnel-verdict.mjs, HD_FUNNEL_VERDICT); WARN if that job
#             has not run for 36h
#   sponsors  the station breaks' last 7 days per app, from /api/stats/sponsors:
#             spots heard by tuned-in listeners, chat cards and /stats panels seen,
#             App Store clicks, mutes (docs/station-breaks.md). Reported, never
#             judged; WARN only if it cannot be read
#   release   starts the listener lost over the 7 days after the release recorded
#             in docs/reliability-baseline.md (/api/stats/failures?since=): failures
#             the retry or the mirror did not rescue, WARN at 3%+ of plays; the
#             rescued ones beside it with their own count. Under 300 plays, counts
#             only ("N starts lost in M plays so far, no verdict until 300 plays"),
#             and OK unless a tripwire trips: 10%+ lost on at least 30 plays.
#             Only rows from this release's builds (the release commit and
#             .deploy/history since the release); other builds' rows beside it.
#             Once the 7 days are over the line says "window closed" and keeps
#             the verdict: it is history, and the failures line is the current week
#   presence  the live site's presence surfaces (Stats badge, status bar, mobile
#             sheet, On Air, Signal Traffic) show the same numbers within one
#             poll — scripts/presence-check.mjs in headless Chromium; FAIL if not
#   returning a returning visitor in Chromium and WebKit (scripts/returning-visitor.mjs):
#             a saved browser profile with the library in IndexedDB and the
#             site's service worker in control, reopened on the live site; the
#             Library must show rows and Stats numbers, no "taking too long".
#             FAIL if either browser's page fails; WARN if a browser could not
#             run. Primes the profile first when there is none. Beside it, the
#             last deploy's check (old build's profile on the new build)
#   steal     hypervisor steal, mean of sysstat's samples over the last 30 minutes:
#             WARN above 20%, FAIL above 50% (the 2026-09-22 episode ran ~90%)
#   memory    MemAvailable as a share of MemTotal (/proc/meminfo): WARN under 15%,
#             FAIL under 5%; swap in use beside it, reported, not judged
#   disk      free space on / (df): WARN under 10 GB, FAIL under 5 GB (Jackson,
#             2026-10-16: 15 WARNed most days). The mirror's warm job stops pinning
#             under 10 GB free and nginx's fill cache gives way at 12, so the WARN
#             now arrives with the warm floor, not before it; a build needs ~1 GB.
#             On 2026-10-12 the disk reached 99% (2.8 GB free) and nothing said so
#   mirror    the outage mirror as nginx serves it: /mirror/manifest answering with
#             at least one pin; pinned count and bytes, the fill cache's size, and
#             mirror plays in the last 24h. WARN if the retired webtorrent gateway
#             (highdesert-mirror.service) is somehow running again
#   cpu       every High Desert unit's mean CPU over the last 15 minutes, from
#             systemd's cgroup accounting sampled each minute by hd-cpu-sample
#             (/root/vps-tools): FAIL above 10% of a core. The mirror once sat at
#             47% for days, seeding to nobody, and no line said so
#   live      highdesert-live (the phone lines) active and answering /live-api/health;
#             connected callers, messages in the last hour, and its 15-minute
#             CPU (hd-cpu-sample) against the 10% rule — FAIL above 10% of a core
#   warm      the nightly warm job's last run (warm-status.json): WARN if it is
#             older than 36h, skipped for steal, or fetched with failures
#   geoip     the self-hosted geo database (docs/visitors.md, "Location"): OK when
#             the file is there and was built within 45 days; WARN past 45 days
#             (the monthly refresh has not replaced it) or when the last refresh
#             failed; FAIL when the file is missing or was built over 75 days
#             ago. Read from status.json beside it (scripts/update-geoip.mjs)
#   digest    the weekly digest (scripts/digest.mjs, HD_DIGEST_STATUS): the latest
#             week's written to docs/digest/ and copied to the Mac. WARN if the job
#             has never run or not for 36h, if the week's is not written, or if it
#             has waited more than 48h for the Mac
#   search    Search Console's verification: the google-site-verification TXT
#             record on highdesert.space (dig), the token recorded in
#             deploy/google-site-verification.txt. WARN if it is gone or is not
#             that token: the Domain property was verified by that record and
#             lapses without it (2026-10-15). WARN too if DNS cannot be read
#   mutations the nightly mutation run on the VPS (scripts/weekly-mutations.sh,
#             20:30 UTC: incremental, a full run once a month), its newest
#             result.json only: FAIL if a mutation survived or its anchor went
#             stale in that run (an id from an older run cannot hold it open);
#             WARN if it broke before checking, left database mutations NOT
#             CHECKED, is over 3 days old, has never finished, or cannot be
#             read, or the last full run (full.json) is over 35 days old. Gives
#             the full run's score. Says so while a run is going
#   audit     npm audit --omit=dev critical + high count
#
# The failures and release lines count the same thing, lost starts, and only
# ever WARN: a bad week of archive.org is not an outage here. The failures line
# is the trailing week; the release line is the 7 days after one release, so it
# can say whether that release helped.
#
# Overridable for scripts/__tests__/status.test.ts:
#   HD_ROOT, HD_API (http://127.0.0.1:3003), HD_SYSTEMCTL, HD_NPM,
#   HD_BACKUP_STATUS_CMD, HD_INSTALLED_UNIT, HD_INSTALLED_VHOST, HD_SAMPLER_MAX_AGE_S (600),
#   HD_PRESENCE_CMD, HD_RETURNING_CMD, HD_RETURNING_DIR (/var/lib/highdesert-returning), HD_SITE (https://highdesert.space), HD_SAR_CMD (sar -u),
#   HD_MIRROR_MANIFEST_URL ($HD_SITE/mirror/manifest), HD_MIRROR_PINS, HD_MIRROR_PROXY_CACHE,
#   HD_WARM_STATUS, HD_WARM_MAX_AGE_S (129600), HD_CPU_CMD (hd-cpu-sample report --window 900),
#   HD_LIVE (http://127.0.0.1:3005), HD_FUNNEL_VERDICT (/var/lib/highdesert-funnel/status.json),
#   HD_DIGEST_STATUS (/var/lib/highdesert-digest/status.json),
#   HD_MUTATIONS_STATE (/var/lib/highdesert-mutations: result.json, running.json),
#   HD_MUTATIONS_MAX_AGE_S (259200, 3 days), HD_MUTATIONS_FULL_MAX_AGE_S
#   (3024000, 35 days), HD_MEMINFO (/proc/meminfo),
#   HD_DF_CMD (df -B1 --output=avail,size /), HD_NOW (epoch s, for the closed window),
#   HD_DNS_TXT_CMD (dig +short +time=5 +tries=2 TXT highdesert.space),
#   HD_GEOIP_DB (/var/lib/highdesert-geoip/city.mmdb; status.json beside it)
set -uo pipefail

ROOT="${HD_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
API="${HD_API:-http://127.0.0.1:3003}"
SYSTEMCTL="${HD_SYSTEMCTL:-systemctl}"
NPM="${HD_NPM:-npm}"
BACKUP_STATUS_CMD="${HD_BACKUP_STATUS_CMD:-bash $ROOT/scripts/backup-status.sh}"
INSTALLED_UNIT="${HD_INSTALLED_UNIT:-/etc/systemd/system/highdesert.service}"
INSTALLED_VHOST="${HD_INSTALLED_VHOST:-/etc/nginx/sites-available/highdesert}"
SAMPLER_MAX_AGE_S="${HD_SAMPLER_MAX_AGE_S:-600}"
SITE="${HD_SITE:-https://highdesert.space}"
PRESENCE_CMD="${HD_PRESENCE_CMD:-timeout 120 nice -n 10 node $ROOT/scripts/presence-check.mjs $SITE}"
RETURNING_CMD="${HD_RETURNING_CMD:-timeout 150 nice -n 10 node $ROOT/scripts/returning-visitor.mjs}"
RETURNING_DIR="${HD_RETURNING_DIR:-/var/lib/highdesert-returning}"
SAR_CMD="${HD_SAR_CMD:-sar -u}"
MIRROR_MANIFEST_URL="${HD_MIRROR_MANIFEST_URL:-$SITE/mirror/manifest}"
MIRROR_PINS="${HD_MIRROR_PINS:-/var/lib/highdesert-mirror/pins}"
MIRROR_PROXY_CACHE="${HD_MIRROR_PROXY_CACHE:-/var/cache/highdesert-mirror/proxy}"
CPU_CMD="${HD_CPU_CMD:-hd-cpu-sample report --window 900}"
# The one unit exempt from the 10% rule (Jackson, 2026-10-15): the nightly
# mutation run, capped at CPUQuota=150% and held by heavy (low lane, nice 15).
CPU_EXEMPT="highdesert-mutations"
CPU_MAX_PCT=10
WARM_STATUS="${HD_WARM_STATUS:-/var/cache/highdesert-mirror/warm-status.json}"
WARM_MAX_AGE_S="${HD_WARM_MAX_AGE_S:-129600}"
LIVE="${HD_LIVE:-http://127.0.0.1:3005}"
# Same default as the `cpu` line's HD_CPU_CMD; its own name so the two lines merge cleanly.
LIVE_CPU_CMD="${HD_CPU_CMD:-hd-cpu-sample report --window 900}"
MUTATIONS_STATE="${HD_MUTATIONS_STATE:-/var/lib/highdesert-mutations}"
MUTATIONS_MAX_AGE_S="${HD_MUTATIONS_MAX_AGE_S:-259200}"
MUTATIONS_FULL_MAX_AGE_S="${HD_MUTATIONS_FULL_MAX_AGE_S:-3024000}"
DF_CMD="${HD_DF_CMD:-df -B1 --output=avail,size /}"
DNS_TXT_CMD="${HD_DNS_TXT_CMD:-dig +short +time=5 +tries=2 TXT highdesert.space}"
GEOIP_DB="${HD_GEOIP_DB:-/var/lib/highdesert-geoip/city.mmdb}"
GEOIP_WARN_DAYS=45
GEOIP_FAIL_DAYS=75
NOW_S="${HD_NOW:-$(date +%s)}"
DISK_WARN_GB=10
DISK_FAIL_GB=5

cd "$ROOT" || exit 2

FAILS=0
line() {
  local level="$1" area="$2"
  shift 2
  printf '%-4s  %-9s %s\n' "$level" "$area" "$*"
  [[ "$level" == FAIL ]] && FAILS=$((FAILS + 1))
  return 0
}

# --- deploy ------------------------------------------------------------------
head_ref="$(git rev-parse --short HEAD 2>/dev/null)"
deployed_ref="$(cut -d' ' -f1 .deploy/deployed 2>/dev/null)"
deployed_at="$(cut -d' ' -f2 .deploy/deployed 2>/dev/null)"
# scripts/deploy.sh's record of its last run: "<ref> <started> running <pid>",
# then "ok" or "failed <why>". None before 2026-10-30's deploy.
read -r attempt_ref attempt_at attempt_state attempt_rest < .deploy/attempt 2>/dev/null || attempt_state=""
# What a web deploy ships: everything `next build` reads (src/, public/, data/,
# the top-level config) and scripts/schema.sql, which deploy.sh applies. Not
# docs and handoffs, the scripts the timers run from this tree, the chat
# (services/, deploy-live.sh), the units and vhost (deploy/, their own lines
# below), tests, lint or CI. A path this list does not name counts as the web
# app, so a new kind of file reads as drift until someone says otherwise.
NOT_WEB='^(docs/|[^/]+\.md$|scripts/|services/|deploy/|e2e/|eslint-rules/|\.github/|(.*/)?__tests__/|.*\.(test|spec)\.[cm]?[jt]sx?$|(playwright\.config\.ts|vitest\.config\.mts|eslint\.config\.mjs|LICENSE|\.gitignore|\.gitattributes|\.commit-guard|\.env\.example)$)'
web_changes() {
  grep -vE "$NOT_WEB" <<<"$1" || true
  grep -xF scripts/schema.sql <<<"$1" || true
}
live_is="${deployed_ref:+$deployed_ref ($deployed_at)}"
if [[ "$attempt_state" == failed ]]; then
  line FAIL deploy "FAILED: the deploy of $attempt_ref at $attempt_at failed (${attempt_rest:-no reason recorded}); live is ${live_is:-not recorded}"
elif [[ "$attempt_state" == running ]] && ! kill -0 "${attempt_rest%% *}" 2>/dev/null; then
  line FAIL deploy "FAILED: the deploy of $attempt_ref at $attempt_at stopped before it finished; live is ${live_is:-not recorded}"
elif [[ "$attempt_state" == running ]]; then
  line WARN deploy "a deploy of $attempt_ref is running (since $attempt_at); live is ${live_is:-not recorded}"
elif [[ -z "$deployed_ref" ]]; then
  line FAIL deploy "no .deploy/deployed — no record of which build is live (scripts/deploy.sh writes it)"
elif [[ "$deployed_ref" != "$head_ref" ]]; then
  behind="$(git rev-list --count "$deployed_ref..HEAD" 2>/dev/null || echo '?')"
  changed="$(git diff --name-only "$deployed_ref" HEAD 2>/dev/null)" || changed="(no diff: $deployed_ref is not a commit here)"
  web="$(web_changes "$changed" | sed '/^$/d')"
  if [[ -z "$web" ]]; then
    line OK deploy "live = $deployed_ref (deployed $deployed_at); HEAD $head_ref is $behind commit(s) ahead with nothing for the web build (docs, scripts, the chat, units, tests), nothing to deploy"
  else
    n_web="$(wc -l <<<"$web")"
    line FAIL deploy "DRIFT: live is $deployed_ref ($deployed_at), HEAD is $head_ref — $behind commit(s) not deployed, $n_web web file(s): $(head -3 <<<"$web" | paste -sd, - | sed 's/,/, /g')$( (( n_web > 3 )) && echo ", ..." )"
  fi
else
  line OK deploy "live = HEAD = $head_ref (deployed $deployed_at)"
fi
if [[ -n "$(git status --porcelain 2>/dev/null)" ]]; then
  line WARN deploy "working tree has uncommitted changes"
fi
if upstream="$(git rev-parse --short '@{u}' 2>/dev/null)"; then
  ahead="$(git rev-list --count '@{u}..HEAD' 2>/dev/null || echo 0)"
  if (( ahead > 0 )); then
    line WARN deploy "$ahead commit(s) not pushed to $(git rev-parse --abbrev-ref '@{u}')"
  fi
fi

# --- service -----------------------------------------------------------------
if [[ "$("$SYSTEMCTL" is-active highdesert 2>/dev/null)" == active ]]; then
  if [[ -f "$INSTALLED_UNIT" ]] && ! cmp -s "$INSTALLED_UNIT" deploy/highdesert.service; then
    line WARN service "active, but $INSTALLED_UNIT differs from deploy/highdesert.service"
  else
    line OK service "highdesert active"
  fi
else
  line FAIL service "highdesert is not active"
fi

# --- nginx -------------------------------------------------------------------
# WARN, not FAIL, like the unit: drift is a change someone has not finished
# applying, not an outage. It is still worth a line, because this file is where
# the outer rate limit on the stats writes lives (HD-007), and a vhost edited
# by hand in /etc is exactly the kind of change nothing else would notice.
if [[ ! -f "$INSTALLED_VHOST" ]]; then
  line WARN nginx "no vhost at $INSTALLED_VHOST"
elif cmp -s "$INSTALLED_VHOST" deploy/nginx/highdesert.conf; then
  line OK nginx "vhost matches deploy/nginx/highdesert.conf"
else
  line WARN nginx "$INSTALLED_VHOST differs from deploy/nginx/highdesert.conf"
fi

# --- backup ------------------------------------------------------------------
backup_out="$($BACKUP_STATUS_CMD 2>&1)"
backup_rc=$?
if (( backup_rc == 0 )); then
  line OK backup "$(head -1 <<<"$backup_out")"
  backup_warn="$(grep -m1 '^WARN' <<<"$backup_out" | sed 's/^WARN *//')"
  [[ -n "$backup_warn" ]] && line WARN backup "$backup_warn"
else
  line FAIL backup "$(head -1 <<<"$backup_out")"
fi

# --- sampler -----------------------------------------------------------------
timer_state="$("$SYSTEMCTL" show highdesert-sample.timer -p ActiveState --value 2>/dev/null)"
last_trigger="$("$SYSTEMCTL" show highdesert-sample.timer -p LastTriggerUSec --value 2>/dev/null)"
last_result="$("$SYSTEMCTL" show highdesert-sample.service -p Result --value 2>/dev/null)"
last_epoch="$(date -d "$last_trigger" +%s 2>/dev/null || echo 0)"
age_s=$(( $(date +%s) - last_epoch ))
if [[ "$timer_state" != active ]]; then
  line FAIL sampler "highdesert-sample.timer is ${timer_state:-unknown} — no traffic history is being recorded"
elif (( last_epoch == 0 || age_s > SAMPLER_MAX_AGE_S )); then
  line FAIL sampler "last sample ${last_trigger:-never} (${age_s}s ago, expected every 120s)"
elif [[ "$last_result" != success ]]; then
  line FAIL sampler "last sample run result: $last_result"
else
  line OK sampler "timer active, last sample ${age_s}s ago"
fi

# --- failures ----------------------------------------------------------------
# Lost starts, the trailing week. The thresholds are the release line's (below).
LOST_TARGET_PCT=3
LOST_VERDICT_PLAYS=300
LOST_TRIPWIRE_PLAYS=30
LOST_TRIPWIRE_PCT=10
traffic_json="$(curl -s --max-time 10 "$API/api/stats/traffic?range=7d" 2>/dev/null)"
trail_since="$(date -u -d "@$(( NOW_S - 7 * 86400 ))" +%FT%TZ)"
trail_json="$(curl -s --max-time 10 "$API/api/stats/failures?days=7&since=$trail_since" 2>/dev/null)"
read -r tf tr tl trep tp < <(jq -r '.window // empty
  | "\(.failures) \(.recovered // 0) \(.lost // (.failures - (.recovered // 0))) \(.repeats // 0) \(.plays)"' <<<"$trail_json" 2>/dev/null) || true
if [[ -z "${tf:-}" || -z "${tp:-}" || "$tp" == null ]]; then
  line FAIL failures "could not read /api/stats/failures?since=$trail_since from $API"
elif (( tp == 0 )); then
  line WARN failures "$tl start(s) lost and no plays in 7 days"
else
  tpct="$(awk -v f="$tl" -v p="$tp" 'BEGIN { printf "%.1f", 100 * f / p }')"
  beside="$tr rescued by the retry or the mirror"
  (( trep > 0 )) && beside+="; $trep $( (( trep == 1 )) && echo repeat || echo repeats ) of a lost start in the same tab, not counted"
  beside+="; $tf failure row(s) in all"
  level=OK
  if (( tp < LOST_VERDICT_PLAYS )); then
    (( tp >= LOST_TRIPWIRE_PLAYS )) && awk -v x="$tpct" -v t="$LOST_TRIPWIRE_PCT" 'BEGIN { exit !(x >= t) }' && level=WARN
    line "$level" failures "$tl start(s) lost in $tp plays in 7 days, too few plays for a share; $beside"
  else
    awk -v x="$tpct" -v t="$LOST_TARGET_PCT" 'BEGIN { exit !(x >= t) }' && level=WARN
    line "$level" failures "${tpct}% of starts lost in 7 days ($tl lost / $tp plays; target <${LOST_TARGET_PCT}%); $beside"
  fi
fi

# --- peaks -------------------------------------------------------------------
# Signal Traffic's peaks must nest: each window contains the shorter ones, so
# peak(30d) >= peak(7d) >= peak(24h), for online and for listening. On
# 2026-09-25 they read 14 / 12 / 10 online because each was the highest
# *averaged* bucket and wider buckets flatten more. A FAIL here means the
# peaks are again coming from something other than the raw samples.
t24_json="$(curl -s --max-time 10 "$API/api/stats/traffic?range=24h" 2>/dev/null)"
t30_json="$(curl -s --max-time 10 "$API/api/stats/traffic?range=30d" 2>/dev/null)"
pk() { jq -r ".$2 // empty" <<<"$1" 2>/dev/null; }
o24="$(pk "$t24_json" peakOnline)"; o7="$(pk "$traffic_json" peakOnline)"; o30="$(pk "$t30_json" peakOnline)"
l24="$(pk "$t24_json" peakListening)"; l7="$(pk "$traffic_json" peakListening)"; l30="$(pk "$t30_json" peakListening)"
if [[ -z "$o24" || -z "$o7" || -z "$o30" || -z "$l24" || -z "$l7" || -z "$l30" ]]; then
  line FAIL peaks "could not read peakOnline/peakListening for 24h, 7d and 30d from $API/api/stats/traffic"
else
  desc="online $o24 / $o7 / $o30, listening $l24 / $l7 / $l30 (24h / 7d / 30d)"
  if (( o30 < o7 || o7 < o24 || l30 < l7 || l7 < l24 )); then
    line FAIL peaks "a longer window reports a lower peak than a shorter one it contains: $desc"
  else
    line OK peaks "nested: $desc"
  fi
fi

# --- funnel ------------------------------------------------------------------
# Of the browsers that first arrived in the last 7 days, how many saw the Live
# screen, tuned in and called. A product number, like the failure rate: it is
# reported, not judged.
funnel_json="$(curl -s --max-time 10 "$API/api/stats/funnel?days=7" 2>/dev/null)"
fv="$(jq -r '.totals.visit // empty' <<<"$funnel_json" 2>/dev/null)"
fl="$(jq -r '.totals.live // empty' <<<"$funnel_json" 2>/dev/null)"
ft="$(jq -r '.totals.tune // empty' <<<"$funnel_json" 2>/dev/null)"
fc="$(jq -r '.totals.call // empty' <<<"$funnel_json" 2>/dev/null)"
# Phones on their own: the arrivals were mostly phones, and the fix is for them.
read -r pv pl pt pc < <(jq -r '.byDevice.phone // empty | "\(.visit) \(.live) \(.tune) \(.call)"' <<<"$funnel_json" 2>/dev/null) || true
# The before-and-after verdict (scripts/funnel-verdict.mjs, daily): progress
# toward it, then the verdict itself. Absent until the job first runs.
verdict=""
verdict_level=OK
verdict_file="${HD_FUNNEL_VERDICT:-/var/lib/highdesert-funnel/status.json}"
if [[ -r "$verdict_file" ]]; then
  vj="$(cat "$verdict_file")"
  v_at="$(jq -r '.verdict.writtenAt // empty' <<<"$vj" 2>/dev/null)"
  v_checked="$(jq -r '.checkedAt // empty' <<<"$vj" 2>/dev/null)"
  v_err="$(jq -r '.error // empty' <<<"$vj" 2>/dev/null)"
  if [[ -n "$v_at" ]]; then
    verdict="; verdict ${v_at:0:10}: $(jq -r '.verdict | "phones tuned in \(.before.tune) of \(.before.visit) before, \(.after.tune) of \(.after.visit) after, \(.cmp.diff) points (\(.cmp.lo) to \(.cmp.hi)): \(.cmp.word)"' <<<"$vj")"
    [[ -z "$(jq -r '.pushedSha // empty' <<<"$vj")" ]] && verdict+=" (not in docs/funnel.md yet)"
    [[ -z "$(jq -r '.copiedAt // empty' <<<"$vj")" ]] && verdict+=" (not on the Mac yet)"
  else
    verdict="; after (phones from $(jq -r '.since' <<<"$vj")): $(jq -r '.after.visit // 0' <<<"$vj") of $(jq -r '.threshold' <<<"$vj") arrivals for a verdict"
  fi
  v_age=$(( $(date +%s) - $(date -d "${v_checked:-1970-01-01}" +%s 2>/dev/null || echo 0) ))
  if (( v_age > 129600 )); then
    verdict_level=WARN
    verdict+=" (verdict job last ran $(( v_age / 3600 ))h ago)"
  elif [[ -n "$v_err" ]]; then
    verdict+=" (last run: ${v_err:0:120})"
  fi
fi
if [[ -z "$fv" || -z "$fl" || -z "$ft" || -z "$fc" ]]; then
  line WARN funnel "could not read $API/api/stats/funnel"
elif (( fv == 0 )); then
  line OK funnel "no first visits in 7 days"
else
  fpct() { awk -v n="$1" -v d="${2:-$fv}" 'BEGIN { printf "%d%%", 100 * n / d + 0.5 }'; }
  phones=""
  if [[ -n "$pv" && "$pv" != 0 ]]; then
    phones="; phones: $pv > $(fpct "$pl" "$pv") saw Live > $(fpct "$pt" "$pv") tuned in > $(fpct "$pc" "$pv") called"
  fi
  line "$verdict_level" funnel "7d: $fv first visits > $fl saw Live ($(fpct "$fl")) > $ft tuned in ($(fpct "$ft")) > $fc called ($(fpct "$fc"))$phones$verdict"
fi

# --- sponsors ----------------------------------------------------------------
# Station breaks (docs/station-breaks.md): what aired, what was seen, what was
# clicked, per app. Reported, never judged.
sponsors_json="$(curl -s --max-time 10 "$API/api/stats/sponsors?days=7" 2>/dev/null)"
sponsors_text="$(jq -r '
  def name: {sogojet: "SoGoJet", screenreceipts: "Screen Receipts", simsunday: "Sim Sunday"}[.] // .;
  if (.apps | type) != "array" then empty else
  "7d: " + ([.apps[] | "\(.app | name) \(.heard) heard, \(.seenChat) cards, \(.seenStats) panels, \(.clicksChat + .clicksStats) clicks, \(.mutes) mutes"] | join("; "))
  end' <<<"$sponsors_json" 2>/dev/null)"
if [[ -z "$sponsors_text" ]]; then
  line WARN sponsors "could not read $API/api/stats/sponsors"
else
  line OK sponsors "$sponsors_text"
fi

# --- release -----------------------------------------------------------------
# Counts only rows written by this release's builds: the release commit named
# in the baseline doc, and every build deploy.sh recorded in .deploy/history at
# or after the release instant (a docs deploy is a new build of the same
# release). A row from any other build, or with no build at all (written before
# 2026-09-28, or by a tab still on older code), is shown beside it, never
# dropped and never mixed in (docs/reliability-baseline.md).
RELEASE_TARGET_PCT=$LOST_TARGET_PCT
RELEASE_VERDICT_PLAYS=$LOST_VERDICT_PLAYS
# Under the verdict the line reads OK, with one tripwire so a broken release
# still flags early: at least RELEASE_TRIPWIRE_PLAYS plays with
# RELEASE_TRIPWIRE_PCT% or more of them lost.
RELEASE_TRIPWIRE_PLAYS=$LOST_TRIPWIRE_PLAYS
RELEASE_TRIPWIRE_PCT=$LOST_TRIPWIRE_PCT
baseline_doc="docs/reliability-baseline.md"
release_at="$(sed -n 's/^\*\*Release deployed:\*\* `\([^`]*\)`.*/\1/p' "$baseline_doc" 2>/dev/null | head -1)"
release_ref="$(sed -n 's/^\*\*Release deployed:\*\* `[^`]*` (\([0-9a-f]\{7,40\}\)).*/\1/p' "$baseline_doc" 2>/dev/null | head -1)"
if [[ -z "$release_at" ]]; then
  line WARN release "no '**Release deployed:**' timestamp in $baseline_doc"
else
  window_json="$(curl -s --max-time 10 "$API/api/stats/failures?days=7&since=$release_at" 2>/dev/null)"
  wf="$(jq -r '.window.failures // empty' <<<"$window_json" 2>/dev/null)"
  wr="$(jq -r '.window.recovered // 0' <<<"$window_json" 2>/dev/null)"
  wp="$(jq -r '.window.plays // empty' <<<"$window_json" 2>/dev/null)"
  wdays="$(jq -r '((.window.to | sub("\\.[0-9]+Z$"; "Z") | fromdate) - (.window.from | sub("\\.[0-9]+Z$"; "Z") | fromdate)) / 86400 | . * 10 | floor / 10' <<<"$window_json" 2>/dev/null)"
  rel_builds="$( { [[ -n "$release_ref" ]] && echo "$release_ref"; awk -v t="$release_at" '$2 >= t { print $1 }' .deploy/history 2>/dev/null; } | jq -Rsc 'split("\n") | map(select(length > 0))')"
  # `lost` counts one lost start per tab per show (LOST_START_GAP_MINUTES in
  # src/services/stats/db/failures.ts, 2026-10-11); an API from before it has
  # no `lost`, and every unrecovered row is a loss, as the line used to count.
  split="$(jq -r --argjson rel "${rel_builds:-[]}" '
    def isrel($b): $b != null and any($rel[]; . as $r | ($b | startswith($r)) or ($r | startswith($b)));
    def lost: .lost // (.failures - (.recovered // 0));
    .window.byBuild as $bb
    | if ($bb | type) != "array" then empty else
        [ ([$bb[] | select(isrel(.build)) | .failures] | add // 0),
          ([$bb[] | select(isrel(.build)) | (.recovered // 0)] | add // 0),
          ([$bb[] | select(isrel(.build)) | .plays] | add // 0),
          ([$bb[] | select(isrel(.build) | not) | .failures] | add // 0),
          ([$bb[] | select(isrel(.build) | not) | (.recovered // 0)] | add // 0),
          ([$bb[] | select(isrel(.build) | not) | .plays] | add // 0),
          ([$bb[] | select(isrel(.build)) | lost] | add // 0),
          ([$bb[] | select(isrel(.build)) | (.repeats // 0)] | add // 0),
          ([$bb[] | select(isrel(.build) | not) | lost] | add // 0) ] | @tsv
      end' <<<"$window_json" 2>/dev/null)"
  # The window is the 7 days from the release. Once they are over the line is
  # a verdict on history and says so: on 2026-10-12 it had printed the same
  # closed week's 1.7% for a week, while the current week lost 5.3%.
  release_end_s=$(( $(date -d "$release_at" +%s 2>/dev/null || echo "$NOW_S") + 7 * 86400 ))
  closed=""
  sofar="so far"
  if (( NOW_S > release_end_s )); then
    closed="window closed $(date -u -d "@$release_end_s" +%F) (see the failures line for this week): "
    sofar="in its 7 days"
  fi
  if [[ -z "$wf" || -z "$wp" || -z "$wdays" ]]; then
    line FAIL release "could not read /api/stats/failures?since=$release_at from $API"
  else
    if [[ -n "$split" ]]; then
      read -r rf rr rp of orr op rl rrep ol <<<"$split"
      whose="on this release's builds"
      older=""
      (( of + op > 0 )) && older="; older builds: $ol lost, $orr rescued / $op plays, counted apart"
    else
      # An API from before the build split: every row, as the line used to count.
      rf="$wf" rr="$wr" rp="$wp" whose="(all builds: the API gave no build split)" older=""
      rl=$(( rf - rr )) rrep=0
    fi
    # The headline is the starts the listener lost: a failure the retry or the
    # mirror got playing was heard, so it stands beside the headline with its
    # own count and is not held to the target (docs/reliability-baseline.md,
    # 2026-09-28). Under RELEASE_VERDICT_PLAYS the line gives counts, never a
    # percentage: "100% failed" on one play reads as a verdict it is not.
    rescued="$rr rescued by the retry or the mirror"
    # A tab that failed one show again within the gap (Try Again pressed again)
    # is one lost start; its repeats are shown, never counted.
    rep=""
    (( rrep > 0 )) && rep="; $rrep $( (( rrep == 1 )) && echo repeat || echo repeats ) of a lost start in the same tab, not counted"
    if (( rp == 0 )); then
      line OK release "${closed}no plays yet $whose since the release ($release_at); target <${RELEASE_TARGET_PCT}% of starts lost$older"
    else
      rpct="$(awk -v f="$rl" -v p="$rp" 'BEGIN { printf "%.1f", 100 * f / p }')"
      level=OK
      if (( rp < RELEASE_VERDICT_PLAYS )); then
        (( rl == 1 )) && starts="start" || starts="starts"
        (( rp == 1 )) && plays="play" || plays="plays"
        trip=""
        if (( rp >= RELEASE_TRIPWIRE_PLAYS )) && awk -v x="$rpct" -v t="$RELEASE_TRIPWIRE_PCT" 'BEGIN { exit !(x >= t) }'; then
          level=WARN
          trip="; tripwire: ${RELEASE_TRIPWIRE_PCT}% or more lost on ${RELEASE_TRIPWIRE_PLAYS}+ plays"
        fi
        line "$level" release "${closed}$rl $starts lost in $rp $plays $whose $sofar, no verdict until $RELEASE_VERDICT_PLAYS plays; $rescued$rep (${wdays} of 7 days since $release_at; target <${RELEASE_TARGET_PCT}% lost)$trip$older"
      else
        awk -v x="$rpct" -v t="$RELEASE_TARGET_PCT" 'BEGIN { exit !(x >= t) }' && level=WARN
        respct="$(awk -v f="$rr" -v p="$rp" 'BEGIN { printf "%.1f", 100 * f / p }')"
        line "$level" release "${closed}${rpct}% of starts lost $whose in the ${wdays} of 7 days since $release_at ($rl lost / $rp plays; target <${RELEASE_TARGET_PCT}%); $rescued (${respct}%)$rep$older"
      fi
    fi
  fi
fi

# --- presence ----------------------------------------------------------------
# Exit 0 = the surfaces agree (or nobody else is here to compare), 1 = they
# disagree, anything else = the check itself could not run, which is a WARN:
# a missing browser is not evidence that the numbers are wrong.
presence_out="$($PRESENCE_CMD 2>&1)"
presence_rc=$?
presence_msg="$(tail -1 <<<"$presence_out")"
case "$presence_rc" in
  0) line OK presence "$presence_msg" ;;
  1) line FAIL presence "surfaces disagree: $presence_msg" ;;
  *) line WARN presence "check did not run (exit $presence_rc): ${presence_msg:-no output}" ;;
esac

# --- returning ---------------------------------------------------------------
# The returning visitor (2026-10-13's hang): exit 0 = ok, 1 = the page failed,
# anything else = the check could not run (a WARN, as for presence).
returning_fail=()
returning_warn=()
returning_ok=()
mkdir -p "$RETURNING_DIR/status" 2>/dev/null
for b in chromium webkit; do
  r_out="$($RETURNING_CMD check --browser "$b" --base "$SITE" --profile "$RETURNING_DIR/status/$b" --json "$RETURNING_DIR/status/$b.json" 2>&1)"
  r_rc=$?
  r_msg="$(tail -1 <<<"$r_out")"
  case "$r_rc" in
    0) returning_ok+=("$r_msg") ;;
    1) returning_fail+=("$r_msg") ;;
    *) returning_warn+=("${r_msg:-$b: no output} (exit $r_rc)") ;;
  esac
done
# The last deploy's check: the old build's profile and worker on the new build.
returning_deploy="after the last deploy: not run"
deploy_results=("$RETURNING_DIR"/deploy/*.revisit.json)
if [[ -e "${deploy_results[0]}" ]]; then
  returning_deploy="after the last deploy: $(jq -rs '
    (map(select(.ok == false and (.error // "") == "")) | length) as $bad
    | (map(select(.error)) | length) as $skipped
    | if $bad > 0 then "FAILED" elif $skipped > 0 then "ok in \(length - $skipped), not run in \($skipped)" else "ok in \(length)" end
    + " (\(map(.at) | max | .[0:16]))"' "${deploy_results[@]}" 2>/dev/null || echo unreadable)"
fi
r_join() { local IFS=";"; echo "$*" | sed 's/;/; /g'; }
if (( ${#returning_fail[@]} )); then
  line FAIL returning "$(r_join "${returning_fail[@]}" "${returning_ok[@]}" "${returning_warn[@]}"); $returning_deploy"
elif (( ${#returning_warn[@]} )); then
  line WARN returning "$(r_join "${returning_warn[@]}" "${returning_ok[@]}"); $returning_deploy"
else
  line OK returning "$(r_join "${returning_ok[@]}"); $returning_deploy"
fi

# --- steal -------------------------------------------------------------------
# The same source and arithmetic as vps-cpu-alert and the warm job's own gate
# (services/mirror/lib/steal.mjs): the last three 10-minute samples.
steal="$(LC_ALL=C $SAR_CMD 2>/dev/null | awk '$2 == "all" && $1 ~ /^[0-9][0-9]:[0-9][0-9]/ && NF >= 8 { v[n++] = $7 }
  END { if (n == 0) exit; k = n < 3 ? n : 3; for (i = n - k; i < n; i++) t += v[i]; printf "%.1f", t / k }')"
if [[ -z "$steal" ]]; then
  line WARN steal "no sysstat samples today — cannot measure hypervisor steal"
elif awk -v x="$steal" 'BEGIN { exit !(x > 50) }'; then
  line FAIL steal "${steal}% hypervisor steal over 30 min (FAIL above 50%)"
elif awk -v x="$steal" 'BEGIN { exit !(x > 20) }'; then
  line WARN steal "${steal}% hypervisor steal over 30 min (WARN above 20%; the warm job skips itself)"
else
  line OK steal "${steal}% hypervisor steal over 30 min"
fi


# --- memory ------------------------------------------------------------------
# MemAvailable over MemTotal (/proc/meminfo): what the kernel can hand out
# without swapping. WARN under 15%, FAIL under 5%. Swap is reported, not
# judged. On 2026-09-28 available memory fell to 13% while two SoGoJet test
# runs, another session's jest/tsc/eslint and a High Desert build overlapped,
# and Claude Code killed a background job to make room (docs/memory-2026-09-28.md).
MEMINFO="${HD_MEMINFO:-/proc/meminfo}"
mem="$(awk '/^MemTotal:/ { t = $2 } /^MemAvailable:/ { a = $2 } /^SwapTotal:/ { st = $2 } /^SwapFree:/ { sf = $2 }
  END { if (t > 0 && a != "") printf "%.1f %.1f %.1f %.1f %.1f", 100 * a / t, a / 1048576, t / 1048576, (st - sf) / 1048576, st / 1048576 }' "$MEMINFO" 2>/dev/null)"
if [[ -z "$mem" ]]; then
  line WARN memory "could not read MemAvailable from $MEMINFO"
else
  read -r mpct mavail mtotal mswap mswaptot <<<"$mem"
  mtext="${mpct}% available (${mavail} of ${mtotal} GB); swap ${mswap} of ${mswaptot} GB used"
  if awk -v x="$mpct" 'BEGIN { exit !(x < 5) }'; then
    line FAIL memory "$mtext (FAIL under 5%)"
  elif awk -v x="$mpct" 'BEGIN { exit !(x < 15) }'; then
    line WARN memory "$mtext (WARN under 15%)"
  else
    line OK memory "$mtext"
  fi
fi
# --- disk --------------------------------------------------------------------
read -r disk_avail disk_size < <($DF_CMD 2>/dev/null | tail -n 1) || true
if [[ ! "${disk_avail:-}" =~ ^[0-9]+$ || ! "${disk_size:-}" =~ ^[0-9]+$ ]]; then
  line WARN disk "could not read free space ($DF_CMD)"
else
  gb() { awk -v b="$1" 'BEGIN { printf "%.1f", b / 1e9 }'; }
  disk_msg="$(gb "$disk_avail") GB free of $(gb "$disk_size") GB; the mirror's warm job needs 10 GB free, a build ~1 GB"
  if (( disk_avail < DISK_FAIL_GB * 1000000000 )); then
    line FAIL disk "$disk_msg (FAIL under ${DISK_FAIL_GB} GB): disk-sweep --dry-run lists what can go"
  elif (( disk_avail < DISK_WARN_GB * 1000000000 )); then
    line WARN disk "$disk_msg (WARN under ${DISK_WARN_GB} GB): disk-sweep --dry-run lists what can go"
  else
    line OK disk "$disk_msg"
  fi
fi

# --- mirror ------------------------------------------------------------------
# The archive.org outage fallback: nginx serves the pins and fills the rest
# (services/mirror/lib/nginx.mjs). No manifest, or an empty one, is a FAIL:
# then nothing catches a listener when archive.org stops answering.
gb() { awk -v b="${1:-0}" 'BEGIN { printf "%.1f GB", b / 1073741824 }'; }
dir_bytes() { du -sb "$1" 2>/dev/null | cut -f1; }
manifest="$(curl -s --max-time 10 "$MIRROR_MANIFEST_URL" 2>/dev/null)"
m_count="$(jq -r 'if (.fileHashes | type) == "array" then .fileHashes | length else empty end' <<<"$manifest" 2>/dev/null)"
if [[ -z "$m_count" ]]; then
  line FAIL mirror "$MIRROR_MANIFEST_URL did not answer with a manifest — no fallback if archive.org goes down"
elif (( m_count == 0 )); then
  line FAIL mirror "the manifest lists no pinned episodes — nothing would play if archive.org went down"
else
  mplays="$(curl -s --max-time 10 "$API/api/stats/traffic?range=24h" 2>/dev/null | jq -r '.playsBySource.mirror // 0' 2>/dev/null)"
  pins_b="$(dir_bytes "$MIRROR_PINS")"
  fill_b="$(dir_bytes "$MIRROR_PROXY_CACHE")"
  desc="nginx: $m_count pinned ($(gb "${pins_b:-0}")), fill cache $([[ -n "$fill_b" ]] && gb "$fill_b" || echo '?'),"
  desc="$desc manifest $(jq -r '.version // "?"' <<<"$manifest"), ${mplays:-?} mirror play(s) in 24h"
  if [[ "$("$SYSTEMCTL" is-active highdesert-mirror 2>/dev/null)" == active ]]; then
    line WARN mirror "highdesert-mirror (the retired webtorrent gateway) is running again; $desc"
  else
    line OK mirror "$desc"
  fi
fi

# --- cpu ---------------------------------------------------------------------
# hd-cpu-sample prints "<unit> <percent of one core>" per unit, averaged over
# the window from its once-a-minute cgroup samples; exit 3 means it does not
# yet hold a full window. A status run cannot watch 15 minutes itself.
cpu_out="$($CPU_CMD 2>&1)"
cpu_rc=$?
if (( cpu_rc != 0 )); then
  line WARN cpu "no 15-minute CPU figure (exit $cpu_rc): $(tail -1 <<<"$cpu_out")"
else
  over="$(awk -v t="$CPU_MAX_PCT" -v x="$CPU_EXEMPT" 'NF >= 2 && $1 != x && $2 + 0 > t { printf "%s%s %.1f%%", sep, $1, $2; sep = ", " }' <<<"$cpu_out")"
  top="$(awk -v x="$CPU_EXEMPT" 'NF >= 2 && $1 != x && ($2 + 0 > m || n == 0) { m = $2 + 0; u = $1; n = 1 } END { if (n) printf "%s %.1f%%", u, m }' <<<"$cpu_out")"
  exempt="$(awk -v x="$CPU_EXEMPT" 'NF >= 2 && $1 == x && $2 + 0 > 0 { printf "; %s %.1f%% (exempt: the nightly mutation run, capped at 1.5 cores, held by heavy)", $1, $2 }' <<<"$cpu_out")"
  if [[ -n "$over" ]]; then
    line FAIL cpu "over ${CPU_MAX_PCT}% of a core, 15-min mean: $over$exempt"
  elif [[ -z "$top" ]]; then
    line WARN cpu "hd-cpu-sample reported no units"
  else
    line OK cpu "every High Desert unit under ${CPU_MAX_PCT}% of a core over 15 min (highest: $top)$exempt"
  fi
fi

# --- live (BEGIN highdesert-live) ------------------------------------------
# The phone lines (services/live). Down is a FAIL. So is breaking the 10% rule:
# no High Desert background service may sustain more than 10% of one core over
# 15 minutes. The figure is hd-cpu-sample's (vps-tools: a timer samples each
# unit's cgroup usage_usec every minute into a ring; `report` averages it), the
# same source as the `cpu` line. Until the ring spans the window (a fresh
# install, the timer stopped) or while it has no row for the unit (started
# inside the window), the service's own 15-minute process.cpuUsage average from
# /live-api/health is judged instead, and the line says which it used.
live_status() {
  if [[ "$("$SYSTEMCTL" is-active highdesert-live 2>/dev/null)" != active ]]; then
    line FAIL live "highdesert-live is not active — the phone lines are down"
    return
  fi
  local health
  health="$(curl -s --max-time 5 "$LIVE/live-api/health" 2>/dev/null)"
  if [[ "$(jq -r '.ok // empty' <<<"$health" 2>/dev/null)" != true ]]; then
    line FAIL live "active, but $LIVE/live-api/health did not answer"
    return
  fi
  local clients msgs slow report rc pct src desc
  clients="$(jq -r '.clients // 0' <<<"$health")"
  msgs="$(jq -r '.messagesLastHour // 0' <<<"$health")"
  slow="$(jq -r '.slowMode // false' <<<"$health")"
  report="$($LIVE_CPU_CMD 2>/dev/null)"
  rc=$?
  pct=""
  if (( rc == 0 )); then
    pct="$(awk '$1 == "highdesert-live" { print $2; exit }' <<<"$report")"
    src="hd-cpu-sample"
  fi
  if [[ -z "$pct" ]]; then
    pct="$(jq -r '.cpu.pct // empty' <<<"$health")"
    src="the service's own average; hd-cpu-sample has no 15-min figure for it yet"
  fi
  desc="$clients caller(s) connected, $msgs message(s) in the last hour"
  [[ "$slow" == true ]] && desc="$desc, slow mode on"
  if [[ -z "$pct" ]]; then
    line WARN live "$desc; CPU not measurable yet (no hd-cpu-sample figure, service under a minute old)"
  elif awk -v x="$pct" 'BEGIN { exit !(x > 10) }'; then
    line FAIL live "OVER THE 10% RULE: CPU ${pct}% of one core over 15 min ($src); $desc"
  else
    line OK live "$desc; CPU ${pct}% of one core over 15 min ($src), limit 10%"
  fi
}
live_status
# --- live (END highdesert-live) --------------------------------------------

# --- warm --------------------------------------------------------------------
if [[ ! -f "$WARM_STATUS" ]]; then
  line WARN warm "no $WARM_STATUS — the warm job has never run"
else
  w_at="$(jq -r '.at // empty' "$WARM_STATUS" 2>/dev/null)"
  w_out="$(jq -r '.outcome // empty' "$WARM_STATUS" 2>/dev/null)"
  w() { jq -r ".$1 // 0" "$WARM_STATUS" 2>/dev/null; }
  w_failed="$(w failed)"
  w_desc="$(w pinned) pinned ($(gb "$(w bytes)")), $(w fetched) fetched, $w_failed failed"
  w_missing="$(w targetMissing)"
  w_age=$(( $(date +%s) - $(date -d "$w_at" +%s 2>/dev/null || echo 0) ))
  if [[ -z "$w_at" ]]; then
    line WARN warm "$WARM_STATUS is unreadable"
  elif (( w_age > WARM_MAX_AGE_S )); then
    line WARN warm "STALE: last run $w_at ($(( w_age / 3600 ))h ago; runs nightly)"
  elif [[ "$w_out" == skipped-steal ]]; then
    line WARN warm "last run $w_at skipped itself: steal $(w steal)% over 20%"
  elif (( w_missing > 0 )) || [[ "$w_out" == stopped-at-floor ]]; then
    # Pins below the target the budget chose. Say by how much and why, rather
    # than let the outage mirror shrink with nobody reading it.
    if (( $(w targetPinned) > 0 )); then
      line WARN warm "pins below target: $(( $(w targetPinned) - w_missing )) of the top $(w targetPinned) pinned ($(gb "$(w bytes)") of $(gb "$(w targetBytes)")); $w_out, disk free $(gb "$(w freeBytes)") against a $(gb "$(w floorBytes)") floor; last run $w_at"
    else
      line WARN warm "pins below target: $w_out at $w_desc; last run $w_at"
    fi
  elif (( w_failed > 0 )); then
    line WARN warm "last run $w_at ($w_out): $w_desc"
  else
    line OK warm "last run $w_at ($w_out): $w_desc"
  fi
fi

# --- geoip -------------------------------------------------------------------
# Where visitors are (docs/visitors.md, "Location"). Without the file every
# place is unknown and nothing else fails, so only this line would say so.
# highdesert-geoip.timer refreshes it monthly; a failed refresh keeps the old
# file serving and records it as `installed` in status.json.
g_status="$(dirname "$GEOIP_DB")/status.json"
if [[ ! -s "$GEOIP_DB" ]]; then
  line FAIL geoip "no $GEOIP_DB: every visitor's place is unknown (bash scripts/geoip-setup.sh)"
elif ! jq -e 'type == "object"' "$g_status" >/dev/null 2>&1; then
  line WARN geoip "$GEOIP_DB is there, but $g_status is missing or unreadable, so its age is unknown (systemctl start highdesert-geoip)"
else
  g_ok="$(jq -r '.ok == true' "$g_status")"
  g_at="$(jq -r '.at // "?"' "$g_status")"
  g_err="$(jq -r '.error // empty' "$g_status")"
  g_type="$(jq -r '.type // .installed.type // "the geo database"' "$g_status")"
  g_built="$(jq -r '.builtAt // .installed.builtAt // empty' "$g_status")"
  g_built_s="$(date -d "${g_built:-invalid}" +%s 2>/dev/null)"
  g_failed=""
  [[ "$g_ok" != true ]] && g_failed="; the last refresh ($g_at) failed: ${g_err:0:120}"
  if [[ -z "$g_built_s" ]]; then
    line WARN geoip "$GEOIP_DB is there, but $g_status does not say when it was built$g_failed"
  else
    g_age_s=$(( NOW_S - g_built_s ))
    g_desc="$g_type built ${g_built%%T*} ($(( g_age_s / 86400 ))d ago)"
    if (( g_age_s > GEOIP_FAIL_DAYS * 86400 )); then
      line FAIL geoip "$g_desc, over $GEOIP_FAIL_DAYS days: places are going stale$g_failed"
    elif [[ "$g_ok" != true ]]; then
      line WARN geoip "the last refresh ($g_at) failed: ${g_err:0:120}; still serving $g_desc"
    elif (( g_age_s > GEOIP_WARN_DAYS * 86400 )); then
      line WARN geoip "$g_desc, over $GEOIP_WARN_DAYS days: the monthly refresh (highdesert-geoip.timer) has not replaced it; last refresh $g_at"
    else
      line OK geoip "$g_desc, refreshed $g_at"
    fi
  fi
fi

# --- digest ------------------------------------------------------------------
# The weekly digest (scripts/digest.mjs, daily at 17:40 UTC, writes Mondays).
# It is the report Jackson reads while away, so one that stops arriving must
# say so here rather than by its absence.
digest_file="${HD_DIGEST_STATUS:-/var/lib/highdesert-digest/status.json}"
if [[ ! -r "$digest_file" ]]; then
  line WARN digest "the digest job has never run (highdesert-digest.timer)"
else
  dj="$(cat "$digest_file")"
  d_due="$(jq -r '.due // empty' <<<"$dj" 2>/dev/null)"
  d_at="$(jq -r --arg d "$d_due" '.written[$d].at // empty' <<<"$dj" 2>/dev/null)"
  d_copied="$(jq -r --arg d "$d_due" '.copied[$d] // empty' <<<"$dj" 2>/dev/null)"
  d_err="$(jq -r '.error // empty' <<<"$dj" 2>/dev/null)"
  d_checked="$(jq -r '.checkedAt // empty' <<<"$dj" 2>/dev/null)"
  d_age=$(( $(date +%s) - $(date -d "${d_checked:-1970-01-01}" +%s 2>/dev/null || echo 0) ))
  if (( d_age > 129600 )); then
    line WARN digest "the digest job last ran $(( d_age / 3600 ))h ago (highdesert-digest.timer)"
  elif [[ -z "$d_due" ]]; then
    line OK digest "none due yet: the first is $(jq -r '.firstDue // "the next Monday"' <<<"$dj"), 17:40 UTC"
  elif [[ -z "$d_at" ]]; then
    line WARN digest "the digest for ${d_due:-this week} is not written${d_err:+ (last run: ${d_err:0:120})}"
  elif [[ -z "$d_copied" ]]; then
    w_age=$(( $(date +%s) - $(date -d "$d_at" +%s 2>/dev/null || echo 0) ))
    if (( w_age > 172800 )); then
      line WARN digest "docs/digest/$d_due.md written $d_at, not on the Mac after $(( w_age / 3600 ))h${d_err:+ (last run: ${d_err:0:120})}"
    else
      line OK digest "docs/digest/$d_due.md written $d_at (not on the Mac yet; retried daily)"
    fi
  else
    line OK digest "docs/digest/$d_due.md written $d_at, on the Mac $d_copied"
  fi
fi

# --- search ------------------------------------------------------------------
# Search Console's Domain property was verified on 2026-10-15 by a DNS TXT
# record at Hostinger. Google re-checks it, and the property lapses if the
# record goes (a DNS cleanup, a host move). Nothing else would say so.
gsv_file="deploy/google-site-verification.txt"
gsv_want="$(tr -d '[:space:]' < "$gsv_file" 2>/dev/null)"
gsv_txt="$($DNS_TXT_CMD 2>/dev/null)"
gsv_rc=$?
gsv_txt="$(tr -d '"' <<<"$gsv_txt")"
if (( gsv_rc != 0 )); then
  line WARN search "could not read highdesert.space's TXT records (exit $gsv_rc: $DNS_TXT_CMD)"
elif [[ -z "$gsv_want" ]]; then
  line WARN search "no token recorded in $gsv_file to check the google-site-verification TXT record against"
elif grep -qxF "google-site-verification=$gsv_want" <<<"$gsv_txt"; then
  line OK search "google-site-verification TXT record on highdesert.space (…${gsv_want: -6}), Search Console stays verified"
elif grep -q '^google-site-verification=' <<<"$gsv_txt"; then
  line WARN search "the google-site-verification TXT record is not the token in $gsv_file: if Search Console was re-verified, record the new token there; if not, verification lapses"
else
  line WARN search "no google-site-verification TXT record on highdesert.space: Search Console's verification lapses without it. Re-add it at Hostinger (DNS, TXT, value google-site-verification=<the token in $gsv_file>)"
fi

# --- mutations ---------------------------------------------------------------
# The nightly run on the VPS (scripts/weekly-mutations.sh, 20:30 UTC,
# highdesert-mutations.timer): incremental since the last green run, a full run
# once a month. This line reads the NEWEST finished run and nothing older, so a
# survivor or stale id holds it at FAIL exactly until a run checks it red (the
# script re-checks the previous run's survivors every night). The score is the
# newest full run's (full.json).
m_result="$MUTATIONS_STATE/result.json"
m_full="$MUTATIONS_STATE/full.json"
m_running=""
if [[ -f "$MUTATIONS_STATE/running.json" ]]; then
  m_pid="$(jq -r '.pid // empty' "$MUTATIONS_STATE/running.json" 2>/dev/null)"
  if [[ "$m_pid" =~ ^[0-9]+$ ]] && kill -0 "$m_pid" 2>/dev/null; then
    m_running="; the $(jq -r '.mode // "mutation"' "$MUTATIONS_STATE/running.json") run has been going since $(jq -r '.startedAt' "$MUTATIONS_STATE/running.json")"
  fi
fi
m_score=""
m_full_age=""
if jq -e 'type == "object" and (.total | type) == "number"' "$m_full" >/dev/null 2>&1; then
  m_full_at="$(jq -r '.finishedAt // empty' "$m_full")"
  m_full_age=$(( NOW_S - $(date -d "${m_full_at:-1970-01-01}" +%s 2>/dev/null || echo 0) ))
  m_score="; full run ${m_full_at%%T*} on $(jq -r '.head // "" | .[0:7]' "$m_full"): $(jq -r '"\(.red) of \(.total) red"' "$m_full")"
fi
if [[ ! -f "$m_result" ]]; then
  line WARN mutations "no finished mutation run yet (highdesert-mutations.timer, nightly 20:30 UTC)$m_running"
elif ! jq -e 'type == "object" and (.survived | type) == "array"' "$m_result" >/dev/null 2>&1; then
  line WARN mutations "could not read $m_result$m_running"
else
  m_sha="$(jq -r '.head // "" | .[0:7]' "$m_result")"
  m_at="$(jq -r '.finishedAt // empty' "$m_result")"
  m_age=$(( NOW_S - $(date -d "${m_at:-1970-01-01}" +%s 2>/dev/null || echo 0) ))
  m_took="$(jq -r 'def t: sub("\\.[0-9]+Z$"; "Z") | fromdate; ((.finishedAt | t) - (.startedAt | t)) as $s | "\($s / 3600 | floor)h\(($s % 3600) / 60 | floor)m"' "$m_result" 2>/dev/null)"
  m_err="$(jq -r '.error // empty' "$m_result")"
  m_surv="$(jq -r '.survived | length' "$m_result")"
  m_skip="$(jq -r '.skipped | length' "$m_result")"
  m_red="$(jq -r '.red' "$m_result")"
  # A result from before 2026-11-27 has no mode: it was the weekly full run.
  m_what="$(jq -r 'if (.mode // "full") == "full" then "full run" else "nightly run (incremental since \(.base // "?" | .[0:7]))" end' "$m_result")"
  if [[ -n "$m_err" && "$(jq -r '.partial // false' "$m_result")" == true ]]; then
    # Stopped at the cap (2026-11-29): its verdicts are kept, the next night carries on.
    line WARN mutations "the $m_what on ${m_sha:-?} ($m_at) stopped part way, $m_red red so far: $m_err$m_running"
  elif [[ -n "$m_err" ]]; then
    line WARN mutations "the mutation run on ${m_sha:-?} ($m_at) broke before checking: $m_err$m_running"
  elif (( m_surv > 0 )); then
    line FAIL mutations "$m_what on $m_sha ($m_at): $m_surv mutation(s) survived or went stale: $(jq -r '[.survived[] | "\(.id) [\(.verdict)]"] | .[0:5] | join(", ")' "$m_result") (log: $(jq -r '.log' "$m_result"))$m_running"
  elif (( m_skip > 0 )); then
    line WARN mutations "$m_what on $m_sha ($m_at): $m_skip mutation(s) NOT CHECKED, their tests need TEST_DATABASE_URL$m_running"
  elif (( m_age > MUTATIONS_MAX_AGE_S )); then
    line WARN mutations "the newest mutation run was $(( m_age / 86400 ))d ago ($m_sha, every mutation red then)$m_score$m_running"
  elif [[ -z "$m_full_age" ]] || (( m_full_age > MUTATIONS_FULL_MAX_AGE_S )); then
    line WARN mutations "$m_what on $m_sha ($m_at): all $m_red checked red, but no full run in $(( MUTATIONS_FULL_MAX_AGE_S / 86400 )) days$m_score$m_running"
  else
    line OK mutations "$m_what on $m_sha ($m_at, took $m_took): all $m_red checked red$m_score$m_running"
  fi
fi

# --- audit -------------------------------------------------------------------
audit_json="$("$NPM" audit --omit=dev --json 2>/dev/null)"
crit="$(jq -r '.metadata.vulnerabilities.critical // empty' <<<"$audit_json" 2>/dev/null)"
high="$(jq -r '.metadata.vulnerabilities.high // empty' <<<"$audit_json" 2>/dev/null)"
if [[ -z "$crit" || -z "$high" ]]; then
  line WARN audit "npm audit did not answer (offline?)"
elif (( crit + high > 0 )); then
  line FAIL audit "npm audit --omit=dev: $crit critical, $high high (see docs/security-exceptions.md)"
else
  line OK audit "npm audit --omit=dev: 0 critical, 0 high"
fi

exit $(( FAILS > 0 ))
