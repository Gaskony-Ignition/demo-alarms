#!/usr/bin/env bash
# The zips of a published release, for the upgrade suite: prints the path of one, fetched once into a cache folder.
#   tests/lib/published.sh <version> standard|edge
# PUBLISHED_DIR names a folder that holds them already (Alarm_Demo-v<version>.zip, Alarm_Demo_Edge-v<version>.zip).
set -euo pipefail
v="$1"; case "$2" in edge) f="Alarm_Demo_Edge-v$v.zip" ;; *) f="Alarm_Demo-v$v.zip" ;; esac
d="${PUBLISHED_DIR:-${TMPDIR:-/tmp}/demo-alarms-published}"; mkdir -p "$d"
if [ ! -f "$d/$f" ]; then
  curl -fsSL -o "$d/$f.part" "https://github.com/Gaskony-Ignition/demo-alarms/releases/download/v$v/$f"
  mv "$d/$f.part" "$d/$f"
fi
unzip -tq "$d/$f" >&2
echo "$d/$f"
