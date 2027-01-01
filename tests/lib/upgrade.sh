#!/usr/bin/env bash
# The upgrade suite: a fresh gateway gets the published release, its rosters, shifts and database connection are changed,
# the new build goes in over it the way the README says, and tests/upgrade.spec.js looks at what is left.
#
#   tests/lib/upgrade.sh standard|edge [new zip]      default: a dev build of this tree
# UPGRADE_FROM is the published version (default 3.3.0). Brings up its own gateway and removes it.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; cd "$HERE"
edition="${1:-standard}"; new="${2:-}"; name="upgrade-$edition-$$"; ws=
export UPGRADE_FROM="${UPGRADE_FROM:-3.3.0}"
trap 'tests/lib/rig.sh down "$name" >/dev/null 2>&1 || true; [ -z "$ws" ] || rm -rf "$(dirname "$ws")"' EXIT
old=$(tests/lib/published.sh "$UPGRADE_FROM" "$edition")
GATEWAY_URL=$(tests/lib/rig.sh up "$name" --edition "$edition" | sed 's/.*(direct \(.*\))/\1/')
IGN_ADMIN_PASSWORD=$(tests/lib/rig.sh pass "$name"); export GATEWAY_URL IGN_ADMIN_PASSWORD
if [ "$edition" = edge ]; then
  export IGN_EDGE_CONTAINER="rig-$name" EDGE_URL="$GATEWAY_URL" DEMO_PROJECT=Edge DEMO_PROVIDER=edge DEMO_JOURNAL=EdgeJournal PROBE_PROJECT=Edge
  tests/lib/load-edge.sh --zip "$old"
  [ -n "$new" ] || { ws=$(tests/lib/build.sh); new="$ws/dist/Alarm_Demo_Edge.zip"; }
  export UPGRADE_CMD="tests/lib/load-edge.sh --over --zip '$new'"
else
  tests/lib/load.sh --demo-zip "$old"
  [ -n "$new" ] || { ws=$(tests/lib/build.sh); new="$ws/dist/Alarm_Demo.zip"; }
  export UPGRADE_CMD="tests/lib/load.sh --no-probe --demo-zip '$new'"
fi
node --test tests/upgrade.spec.js
