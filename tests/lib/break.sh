#!/usr/bin/env bash
# Prove a test can fail: break the behaviour it covers in the GATEWAY's copy of the
# project, run the test and require it to fail, restore the file, require the
# gateway's copy to be byte-identical to what it was, and require the test to pass.
#
#   tests/lib/break.sh --label "reset skips pump 1" \
#       --file ignition/script-python/AlarmDemo/demo/code.py \
#       --old '"Distribution/HighLiftPump01/Fault": False,' --new '' \
#       --spec tests/plant.spec.js --name 'Reset plant'
#
#   --file   a path inside the project folder; with --glob it is a find(1) -path
#            pattern and the replacement is made in every file it matches
#   --old/--new   exact text; --old must occur in every file touched
#   --name   a node:test name pattern, so only the covering test runs
#   --cmd    run this shell command instead of node --test (for the tools/ checks); it must exit non-zero when it fails
# Environment: CONTAINER (default ign-test), GATEWAY_URL (default http://localhost:8088),
# PROJECT (AlarmDemo). Exit 0 only when the break made the test fail and the restore
# put everything back and the test passed again.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CONTAINER="${CONTAINER:-ign-test}"; URL="${GATEWAY_URL:-http://localhost:8088}"; PROJECT="${PROJECT:-AlarmDemo}"
DIR=/usr/local/bin/ignition/data/projects/$PROJECT
label="" file="" old="" new="" spec="" name="" glob=0 cmd=""
while [ $# -gt 0 ]; do case "$1" in
  --label) label="$2"; shift ;; --file) file="$2"; shift ;; --old) old="$2"; shift ;; --new) new="$2"; shift ;;
  --spec) spec="$2"; shift ;; --cmd) cmd="$2"; shift ;; --name) name="$2"; shift ;; --glob) glob=1 ;;
  *) echo "break.sh: unknown $1" >&2; exit 2 ;; esac; shift; done
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
# The probe answers when the scan has read the files. The gateway gives no sign of the moment after that in which it
# puts the new scripts and views into service (measured at under 0.3 s), so that part is a fixed time.
scan() { curl -s -K <(printf 'user = "%s:%s"\n' "${IGN_ADMIN_USER:-admin}" "${IGN_ADMIN_PASSWORD:?set IGN_ADMIN_PASSWORD}") "$URL/system/webdev/${PROBE_PROJECT:-AlarmDemoProbe}/probe?cmd=scan" >/dev/null; sleep 3; }
snap() { rm -rf "$W/$1"; docker cp "$CONTAINER:$DIR" "$W/$1" >/dev/null; }
run() { (cd "$HERE" && if [ -n "$cmd" ]; then bash -c "$cmd" 2>&1; else node --test ${name:+--test-name-pattern="$name"} "$spec" 2>&1; fi); }

snap before
if [ "$glob" = 1 ]; then files=$(docker exec "$CONTAINER" find "$DIR" -path "$DIR/$file" -type f); else files="$DIR/$file"; fi
[ -n "$files" ] || { echo "BREAK-CHECK ERROR [$label]: no file matches $file"; exit 2; }
for f in $files; do
  rel=${f#$DIR/}
  python3 - "$W/before/$rel" "$old" "$new" <<'PY' || { echo "BREAK-CHECK ERROR [$label]: old text not found in $rel"; exit 2; }
import sys
p, old, new = sys.argv[1:4]
s = open(p, encoding='utf-8').read()
if old not in s: sys.exit(1)
d = p + '.broken'
open(d, 'w', encoding='utf-8').write(s.replace(old, new))
PY
  docker cp "$W/before/$rel.broken" "$CONTAINER:$f" >/dev/null
done
docker exec -u root "$CONTAINER" chown -R ignition:ignition "$DIR"
scan
out1=$(run); rc1=$?
for f in $files; do rel=${f#$DIR/}; docker cp "$W/before/$rel" "$CONTAINER:$f" >/dev/null; done
docker exec -u root "$CONTAINER" chown -R ignition:ignition "$DIR"
scan
snap after
if diff -r "$W/before" "$W/after" -x '*.broken' >/dev/null; then same=identical; else same=DIFFERENT; fi
out2=$(run); rc2=$?
fails=$(echo "$out1" | grep -E '^\s*not ok|^FAIL' | head -3 | sed 's/^ *//' | paste -sd'|')
echo "BREAK-CHECK [$label] broken: test $([ $rc1 -ne 0 ] && echo FAILED || echo PASSED-UNEXPECTEDLY) ($fails) | restored: gateway copy $same | rerun: $([ $rc2 -eq 0 ] && echo passed || echo FAILED)"
[ $rc2 -eq 0 ] || echo "$out2" | grep -E -A12 '^\s*not ok|^FAIL' | head -40 >&2   # why the rerun failed
[ $rc1 -ne 0 ] && [ "$same" = identical ] && [ $rc2 -eq 0 ]
