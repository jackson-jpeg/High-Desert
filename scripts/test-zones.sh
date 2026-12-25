#!/usr/bin/env bash
# The unit suite, once per time zone (the lead, 2026-12-25). The server runs in UTC, where
# the Library dial's dates passed; in Auckland the dial read 1997-12-31 when asked for 1998,
# and only a machine east of UTC failed the tests that saw it. Each run is the whole suite
# with TZ set, so a date that depends on the zone fails at home. Arguments go to every run.
#
#   bash scripts/test-zones.sh [vitest args...]      (npm run test, through scripts/heavy.sh)
#   HD_TEST_ZONES="UTC Europe/Paris" bash scripts/test-zones.sh
set -uo pipefail
ZONES="${HD_TEST_ZONES:-UTC Pacific/Auckland}"
VITEST="${HD_VITEST:-vitest}"
failed=()
for zone in $ZONES; do
  echo "==> the suite in $zone"
  TZ="$zone" "$VITEST" run "$@" || failed+=("$zone")
done
if (( ${#failed[@]} )); then
  echo "==> failed in: ${failed[*]}"
  exit 1
fi
echo "==> passed in every zone: $ZONES"
