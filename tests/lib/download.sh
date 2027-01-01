#!/usr/bin/env bash
# The download suite: the shared test (tools/download/test-download.sh) with this demo's part of it (tools/test-download.js),
# on two fresh gateways of its own. The shared test looks for an import tool, a gateway rig and a sign-in helper outside
# the repo; this lays the repo's own out in a scratch folder where it looks.
#
#   tests/lib/download.sh [zip]      default: a dev build of this tree
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tmp=$(mktemp -d); ws=
trap 'rm -rf "$tmp" ${ws:+"$(dirname "$ws")"}' EXIT
zip="${1:-}"
if [ -z "$zip" ]; then ws=$("$HERE/tests/lib/build.sh"); zip="$ws/dist/Alarm_Demo.zip"; fi
mkdir -p "$tmp/modules" "$tmp/toolkit/plugins/ignition/skills/verify-view/tool"
echo "require('$HERE/tools/import-project.js');" > "$tmp/modules/import-project.js"
echo "module.exports = require('$HERE/tests/lib/signin.js');" > "$tmp/toolkit/plugins/ignition/skills/verify-view/tool/signin.js"
export IGNITION_WORKSPACE="$tmp" IGNITION_TOOLKIT="$tmp/toolkit" RIG="$HERE/tests/lib/rig.sh"
"$HERE/tools/download/test-download.sh" "$HERE/tools/test-download.js" "$(realpath "$zip")"
