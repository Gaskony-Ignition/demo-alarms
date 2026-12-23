#!/usr/bin/env bash
# Take the test probe off a gateway, and check it is gone: forget its token, delete
# the AlarmDemoProbe project through the gateway's Projects page, then require the
# probe's URL to answer 404. Exit 0 only when it does.
#
#   PROBE_TOKEN=... IGN_ADMIN_PASSWORD=... tests/lib/unload.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${IGN_ADMIN_PASSWORD:?set IGN_ADMIN_PASSWORD}"
URL="${GATEWAY_URL:-http://localhost:8088}"
P="$URL/system/webdev/AlarmDemoProbe/probe"
if [ -n "${PROBE_TOKEN:-}" ]; then curl -s -H "X-Probe-Token: $PROBE_TOKEN" "$P?cmd=disarm" >/dev/null || true; fi
node "$HERE/tools/delete-project.js" --name AlarmDemoProbe
code=$(curl -s -o /dev/null -w '%{http_code}' "$P?cmd=version")
[ "$code" = 404 ] || { echo "unload.sh: the probe still answers (HTTP $code)" >&2; exit 1; }
echo "unload.sh: the probe is gone (HTTP 404)"
