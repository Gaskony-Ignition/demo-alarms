#!/usr/bin/env bash
# Break-checks for the second review round of GAS-562 (see break.sh): the parity freeze over a later alarm and a later
# acknowledgement, and the layout settle wait that the theme picker and every-screen tests use.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
S=ignition/script-python/AlarmDemo
V=com.inductiveautomation.perspective/views/AlarmDemo
P='an alarm raised after the end time'
b --label 'Admin: parity freezes nothing (the end is reported, not used)' --file $S/journalq/code.py --old '	clock.at = at' --new '	clock.at = None' --spec tests/admin.spec.js --name "$P"
b --label 'Admin: the KPI acknowledgement join is not bound by the end' --file $S/alarms/code.py --old 'INTEGER) < ?")' --new 'INTEGER) < ? + 86400000")' --spec tests/admin.spec.js --name "$P"
b --label 'Admin: the never-acknowledged query is not bound by the end' --file $S/alarms/code.py --old 'INTEGER) < ?) "' --new 'INTEGER) < ? + 86400000) "' --spec tests/admin.spec.js --name "$P"
# A lasting 2 px scroll bar in the sidebar (rows 39.5 px: 396 px of content in 394) must still fail both layout tests
# after the settle wait. Only the nine link rows carry this text; the KPI row's 36 px basis is not followed by events.
ROWS='"basis": "36px"
            },
            "events"'
ROWS_HAIR='"basis": "39.5px"
            },
            "events"'
b --label 'Theme picker: the sidebar keeps a 2 px scroll bar after the reload' --file $V/Nav/view.json --old "$ROWS" --new "$ROWS_HAIR" --spec tests/screens.spec.js --name 'picking a theme'
b --label 'Every screen: the sidebar keeps a 2 px scroll bar' --file $V/Nav/view.json --old "$ROWS" --new "$ROWS_HAIR" --spec tests/screens.spec.js --name 'none scrolls the page'
exit $rc
