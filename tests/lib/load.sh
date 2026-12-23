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

cleanup() { rm -rf "${tmpd:-}" ${ws:+"$(dirname "$ws")"}; }   # the probe zip's folder and the scratch build, on success or failure
trap cleanup EXIT
creds() { printf 'g.url=%s\ng.user=%s\ng.password=%s\n' "$URL" "$USER_" "$IGN_ADMIN_PASSWORD"; }
import() {  # import <zip> <name>: one attempt; tools/import-project.js fails unless the project is then listed
  IGNITION_TOOLKIT=unused node "$HERE/tools/import-project.js" --gateway g --creds <(creds) \
    --zip "$1" --name "$2" --overwrite
}
# A dropped import is rare and fails loudly; one more attempt is made and logged, a second failure ends the load.
import_checked() {
  import "$1" "$2" && return 0
  echo "load.sh: the import of $2 failed; trying once more" >&2
  import "$1" "$2"
}

# A gateway that has never been logged into shows the Quick Start modal over everything.
node "$HERE/tools/dismiss-quickstart.js" "$URL"

if [ "$DEMO" = 1 ]; then
  if [ -z "$ZIP" ]; then
    ws=$("$HERE/tests/lib/build.sh")
    ZIP="$ws/dist/Alarm_Demo.zip"
  fi
  import_checked "$ZIP" "${DEMO_PROJECT:-AlarmDemo}"
fi
if [ "$PROBE" = 1 ]; then
  tmpd=$(mktemp -d)
  pz="$tmpd/AlarmDemoProbe.zip"
  (cd "$HERE/tests/probe" && zip -qr "$pz" .)
  # curl reads the login from a config on a pipe: a -u argument would show the password in the process list
  probe_up() { [ "$(curl -s -o /dev/null -w '%{http_code}' -K <(printf 'user = "%s:%s"\n' "$USER_" "$IGN_ADMIN_PASSWORD") "$URL/system/webdev/AlarmDemoProbe/probe?cmd=resources&type=tag-provider")" = 200 ]; }
  import_checked "$pz" AlarmDemoProbe
  # The project is listed a moment before its WebDev resource answers. Straight after the probe was deleted the first
  # import is listed but never comes up (seen twice); an import over it does. Wait a minute, then import once more, logged.
  for _ in $(seq 1 20); do probe_up && break; sleep 3; done
  if ! probe_up; then
    echo "load.sh: the probe is listed but does not answer; importing it once more" >&2
    import "$pz" AlarmDemoProbe
    for _ in $(seq 1 40); do probe_up && break; sleep 3; done
  fi
  probe_up || { echo "load.sh: the probe did not come up" >&2; exit 1; }
fi
