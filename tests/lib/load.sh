#!/usr/bin/env bash
# Load the demo and the test probe onto a gateway, the way the repo's own tools do:
# package.sh builds the dev zip, tools/import-project.js imports it through the
# gateway's own Import Project page.
#
#   IGN_ADMIN_PASSWORD=... tests/lib/load.sh [--demo-zip path] [--no-probe | --probe-only]
#
# The probe is a TEST-ONLY project that can write tags and delete what Setup made: load it only on a throwaway
# gateway, never a real or shared one. It requires the gateway's Administrator login; tests/lib/unload.sh deletes it.
# Environment: GATEWAY_URL (default http://localhost:8088), IGN_ADMIN_USER (admin),
# IGN_ADMIN_PASSWORD (required; read from the environment only - it is handed to
# import-project.js through a pipe, never written to a file or put on a command
# line), PLAYWRIGHT / NODE_PATH if playwright does not resolve.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${IGN_ADMIN_PASSWORD:?set IGN_ADMIN_PASSWORD}"
URL="${GATEWAY_URL:-http://localhost:8088}"
USER_="${IGN_ADMIN_USER:-admin}"
ZIP="" PROBE=1 DEMO=1
while [ $# -gt 0 ]; do
  case "$1" in
    --demo-zip) ZIP="$2"; shift ;;
    --no-probe) PROBE=0 ;;
    --probe-only) DEMO=0 ;;
    *) echo "load.sh: unknown argument $1" >&2; exit 2 ;;
  esac
  shift
done

creds() { printf 'g.url=%s\ng.user=%s\ng.password=%s\n' "$URL" "$USER_" "$IGN_ADMIN_PASSWORD"; }
import() {  # import <zip> <name>
  IGNITION_TOOLKIT=unused node "$HERE/tools/import-project.js" --gateway g --creds <(creds) \
    --zip "$1" --name "$2" --overwrite
}

# A gateway that has never been logged into shows the Quick Start modal over everything.
node "$HERE/tools/dismiss-quickstart.js" "$URL"

if [ "$DEMO" = 1 ]; then
  if [ -z "$ZIP" ]; then
    ws=$("$HERE/tests/lib/build.sh")
    ZIP="$ws/dist/Alarm_Demo.zip"
  fi
  import "$ZIP" "${DEMO_PROJECT:-AlarmDemo}"
fi
if [ "$PROBE" = 1 ]; then
  pz=$(mktemp -d)/AlarmDemoProbe.zip
  (cd "$HERE/tests/probe" && zip -qr "$pz" .)
  probe_up() { [ "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER_:$IGN_ADMIN_PASSWORD" "$URL/system/webdev/AlarmDemoProbe/probe?cmd=resources&type=tag-provider")" = 200 ]; }
  # The import page says "listed" a moment before the WebDev resource answers, and an import made straight after
  # another project's is sometimes dropped: wait for HTTP 200, import once more if it never comes, then fail.
  for attempt in 1 2; do
    import "$pz" AlarmDemoProbe
    for _ in $(seq 1 20); do probe_up && break 2; sleep 3; done
  done
  probe_up || { echo "load.sh: the probe did not come up after two imports" >&2; exit 1; }
  rm -rf "$(dirname "$pz")"
fi
