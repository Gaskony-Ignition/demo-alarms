#!/usr/bin/env bash
# Break-checks for the suites that bring up their own gateways and take the build under test as a zip: a build with one
# behaviour broken goes in, the suite must fail, and the suite passes on the unbroken build (that run is the suite's own).
#   tests/lib/break-suites.sh [name ...]     default: all of download edge-download upgrade upgrade-edge
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
tmp=$(mktemp -d); ws=$(tests/lib/build.sh 2>/dev/null); trap 'rm -rf "$tmp" "$(dirname "$ws")"' EXIT
# broken <zip> <out> <file in the zip> <old> <new>
broken() { python3 -I - "$@" <<'PY'
import sys, zipfile
src, out, name, old, new = sys.argv[1:6]
a, b = zipfile.ZipFile(src), zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED)
for n in a.namelist():
    d = a.read(n)
    if n == name:
        t = d.decode()
        if t.count(old) < 1: sys.exit('old text not found in ' + n)
        d = t.replace(old, new).encode()
    b.writestr(n, d)
b.close()
PY
}
check() {  # check <label> <command...>
  local label="$1" out r; shift
  out=$("$@" 2>&1); r=$?
  echo "BREAK-CHECK [$label] broken: suite $([ $r -ne 0 ] && echo FAILED || echo PASSED-UNEXPECTEDLY) ($(echo "$out" | grep -E '^\s*not ok|^FAIL' | head -3 | sed 's/^ *//' | cut -c1-200 | paste -sd'|'))"
  [ $r -ne 0 ] && echo "$out" | grep -qE '^\s*not ok|^FAIL' || rc=1
}
D=ignition/script-python/projectdownload/code.py
TIMER=ignition/timer/PlantSim/handleTimerEvent.py
for n in ${*:-download edge-download upgrade upgrade-edge}; do case $n in
  download) broken "$ws/dist/Alarm_Demo.zip" "$tmp/d.zip" $D 'if not session.props.auth.authenticated:' 'if False:' || { rc=1; continue; }
    check 'download: the script does not ask whether the visitor is signed in' tests/lib/download.sh "$tmp/d.zip" ;;
  edge-download) broken "$ws/dist/Alarm_Demo_Edge.zip" "$tmp/e.zip" $D 'gateway.getProjectManager().export(name, stream)' 'pass' || { rc=1; continue; }
    check 'edge-download: the file is not the project' env EDGE_ZIP="$tmp/e.zip" node --test tests/edge-download.spec.js ;;
  upgrade) broken "$ws/dist/Alarm_Demo.zip" "$tmp/u.zip" $TIMER '	AlarmDemo.sim.tick()' '	AlarmDemo.roster.setup(True)
	AlarmDemo.sim.tick()' || { rc=1; continue; }
    check 'upgrade: the new version resets rosters and shifts when it starts' tests/lib/upgrade.sh standard "$tmp/u.zip"
    broken "$ws/dist/Alarm_Demo.zip" "$tmp/v.zip" ignition/script-python/AlarmDemo/config/code.py '"alarm-demo-settings.json"' '"alarm-demo-config.json"' || { rc=1; continue; }
    check 'upgrade: the new version does not read the chosen connection' tests/lib/upgrade.sh standard "$tmp/v.zip" ;;
  upgrade-edge) broken "$ws/dist/Alarm_Demo_Edge.zip" "$tmp/w.zip" $TIMER '	AlarmDemo.sim.tick()' '	AlarmDemo.roster.setup(True)
	AlarmDemo.sim.tick()' || { rc=1; continue; }
    check 'upgrade-edge: the new version resets rosters and shifts when it starts' tests/lib/upgrade.sh edge "$tmp/w.zip" ;;
esac; done
exit $rc
