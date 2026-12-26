#!/usr/bin/env bash
# Break-checks for the Edge Setup test (see break.sh): a renamed row, button or box must fail it, and so must a control
# that is offered on Edge. Needs the Edge gateway loaded and set up by the edge-gateway suite: CONTAINER and GATEWAY_URL
# name it, with IGN_ADMIN_PASSWORD set.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
export PROJECT=Edge PROBE_PROJECT=Edge DEMO_PROJECT=Edge DEMO_PROVIDER=edge DEMO_JOURNAL=EdgeJournal
rc=0
S=ignition/script-python/AlarmDemo/setup/code.py
V=com.inductiveautomation.perspective/views/AlarmDemo/Setup/view.json
b() { tests/lib/break.sh "$@" --spec tests/edge-gateway.spec.js --name 'the Setup screen opens' || rc=1; }
b --label 'Edge Setup: the Journal tables row is renamed' --file $S --old '"Journal tables"' --new '"Journal store"'
b --label 'Edge Setup: the Create buttons are renamed' --file $V --old '"text": "Create"' --new '"text": "Make"'
b --label 'Edge Setup: the Rebuild button is renamed' --file $V --old 'Rebuild 30-day history' --new 'Rebuild history'
b --label 'Edge Setup: the connection box is renamed' --file $V --old 'database connection name' --new 'connection name'
b --label 'Edge Setup: the database parts are offered on Edge' --file $V --old 'if({view.custom.state.edition.hasDatabase}, \"flex\", \"none\")' --new 'if(true, \"flex\", \"none\")'
exit $rc
