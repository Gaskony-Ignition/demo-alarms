#!/usr/bin/env bash
# Break-checks for the Edge tests added in 3.4.0 (see break.sh). The Edge gateway is loaded and set up by the edge-gateway suite:
# IGN_EDGE_CONTAINER, EDGE_URL and IGN_ADMIN_PASSWORD name it. The tests before the one under test raise its alarms, so the
# whole spec runs each time.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
export CONTAINER="${IGN_EDGE_CONTAINER:?}" GATEWAY_URL="${EDGE_URL:-http://localhost:8089}" PROJECT=Edge PROBE_PROJECT=Edge DEMO_PROJECT=Edge DEMO_PROVIDER=edge DEMO_JOURNAL=EdgeJournal
rc=0
b() { tests/lib/break.sh "$@" --spec tests/edge-gateway.spec.js || rc=1; }
b --label 'Edge: the Journal table reads a profile Edge does not have' --file com.inductiveautomation.perspective/views/AlarmDemo/Journal/view.json --old 'return AlarmDemo.edition.journalName()' --new "return 'AlarmDemo'"
b --label 'Edge: Reset rosters and shifts does not force' --file com.inductiveautomation.perspective/views/AlarmDemo/Setup/view.json --old "fix('rosters', True)" --new "fix('rosters')"
exit $rc
