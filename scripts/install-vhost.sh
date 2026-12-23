#!/usr/bin/env bash
# Install deploy/nginx/highdesert.conf as the live vhost, alone: nginx -t, a
# reload (never a restart: open connections finish on the old workers), then a
# check through the public site. Anything wrong puts the previous vhost back.
#
#   bash scripts/install-vhost.sh            # install if it differs, reload, verify
#   bash scripts/install-vhost.sh --verify   # only the checks
#
# A reload drops nothing, so this posts no station notice of its own; the
# release it ships with runs it right after deploy.sh, whose warning and apology
# cover the window (d958ef89, 2026-12-23).
set -euo pipefail
for v in $(env | grep -o '^GIT_[A-Z_]*' || true); do unset "$v"; done
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VHOST="${HD_VHOST:-/etc/nginx/sites-available/highdesert}"
SITE="${HD_SITE:-https://highdesert.space}"
WWW="${HD_WWW:-https://www.highdesert.space}"
log() { printf '==> %s\n' "$*"; }

verify() {
  local ok=1 got
  # www: one 301 to bare, path and query kept.
  got=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$WWW/show/x?t=90&a=b")
  [ "$got" = "301 $SITE/show/x?t=90&a=b" ] || { echo "www: got '$got'"; ok=0; }
  got=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "http://www.highdesert.space/library?view=dial")
  [ "$got" = "301 $SITE/library?view=dial" ] || { echo "http www: got '$got'"; ok=0; }
  # bare: the app, not a redirect, and the chat behind it.
  got=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/")
  [ "$got" = 200 ] || { echo "bare /: got $got"; ok=0; }
  got=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/api/build")
  [ "$got" = 200 ] || { echo "bare /api/build: got $got"; ok=0; }
  got=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/mirror/manifest")
  [ "$got" = 200 ] || { echo "bare /mirror/manifest: got $got"; ok=0; }
  [ "$ok" = 1 ] && log "vhost verified: www 301 to bare (path and query kept), bare 200"
  [ "$ok" = 1 ]
}

if [ "${1:-}" = "--verify" ]; then verify; exit $?; fi

if cmp -s "$ROOT/deploy/nginx/highdesert.conf" "$VHOST"; then
  log "vhost already matches deploy/nginx/highdesert.conf"
  verify
  exit $?
fi
cp "$VHOST" "$VHOST.bak-vhost"
cp "$ROOT/deploy/nginx/highdesert.conf" "$VHOST"
if ! nginx -t 2>/dev/null; then
  cp "$VHOST.bak-vhost" "$VHOST"
  nginx -t || true
  log "nginx -t failed; previous vhost restored, nothing reloaded"
  exit 1
fi
systemctl reload nginx
log "vhost installed and nginx reloaded"
sleep 2
if ! verify; then
  cp "$VHOST.bak-vhost" "$VHOST"
  nginx -t 2>/dev/null && systemctl reload nginx
  log "verification failed; previous vhost restored and reloaded"
  exit 1
fi
