#!/usr/bin/env bash
# Build the dev zips with the repo's own package.sh and print their folder.
#
#   tests/lib/build.sh [package.sh arguments]      e.g. --release 9.9.9
#
# package.sh looks for modules/package-project.sh above itself. Here that is
# tests/lib/package-project.sh, so the repo is copied into a scratch workspace
# laid out the way package.sh expects. The scratch folder's path is the last
# line printed; its dist/ holds Alarm_Demo*.zip.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WS=$(mktemp -d)
mkdir -p "$WS/modules" "$WS/demo-alarms"
cp "$HERE/tests/lib/package-project.sh" "$WS/modules/package-project.sh"
(cd "$HERE" && tar --exclude=.git --exclude=dist -cf - .) | tar -xf - -C "$WS/demo-alarms"
(cd "$WS/demo-alarms" && ./package.sh "$@" >&2)
echo "$WS/demo-alarms"
