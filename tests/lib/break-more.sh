#!/usr/bin/env bash
# Break-checks for the screen tests that break-all.sh does not reach: what the page says on a
# blank gateway, and the laptop-size layout of Setup and Demo Control.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
V=com.inductiveautomation.perspective/views/AlarmDemo
b --label 'Setup: every row reads READY whether or not it is' --file $V/Setup/view.json --old '\"READY\", \"MISSING\")' --new '\"READY\", \"READY\")' --spec tests/setup.spec.js --name 'one Create button at a time'
b --label 'Setup: checklist rows are 34 px, not 28 (the list scrolls at 1366x640)' --file $V/Setup/view.json --old '"basis": "28px"' --new '"basis": "34px"' --spec tests/setup.spec.js --name 'one Create button at a time'
b --label 'Demo Control: the scenario list needs 420 px, not 256 (the page scrolls at 1366x640)' --file $V/DemoControl/view.json --old 'minHeight": "256px' --new 'minHeight": "420px' --spec tests/plant.spec.js --name 'fits 1366x640'
b --label 'Demo Control: Water scenarios are offered on both sites' --file $V/DemoControl/view.json --old 'if({session.custom.site} = \"Water\", \"flex\", \"none\")' --new 'if({session.custom.site} != \"\", \"flex\", \"none\")' --spec tests/plant.spec.js --name 'the selected site is the one'
b --label 'Admin: version reports the wrong build' --file ignition/script-python/AlarmDemo/alarms/code.py --old 'VERSION = "dev"' --new 'VERSION = "brk"' --spec tests/admin.spec.js --name 'version names'
b --label 'Admin: fix on an item with no fix says nothing is wrong' --file ignition/script-python/AlarmDemo/setup/code.py --old 'raise ValueError("%s cannot be created from the project" % key)' --new 'return u"nothing to do"' --spec tests/admin.spec.js --name 'fix refuses'
exit $rc
