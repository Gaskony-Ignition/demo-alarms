#!/usr/bin/env bash
# Break-checks for the 3.4.0 tests (see break.sh): the download row, what Setup's buttons leave alone, the header on every
# screen, the collapsed rail, every person and roster, the Journal's colours and the tools/ checks. Needs the standard gateway.
# GROUP=1 or GROUP=2 runs half of them, so two gateways can share the list.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
V=com.inductiveautomation.perspective/views/AlarmDemo
S=ignition/script-python/AlarmDemo
if [ "${GROUP:-1}" = 1 ]; then
b --label 'Download: the script does not ask whether the visitor is signed in' --file ignition/script-python/projectdownload/code.py --old 'if not session.props.auth.authenticated:' --new 'if False:' --spec tests/setup.spec.js --name 'signed out it asks'
b --label 'Download: the row is taller and the checklist scrolls' --file com.inductiveautomation.perspective/stylesheet/stylesheet.css --old '.psc-ad-download { padding: 3px 9px' --new '.psc-ad-download { padding: 30px 9px' --spec tests/setup.spec.js --name 'signed out it asks'
b --label 'Setup: the rows are 34 px and a blank gateway scrolls' --file $V/Setup/view.json --old '"basis": "28px"' --new '"basis": "34px"' --spec tests/setup.spec.js --name 'one Create button at a time'
b --label 'Setup: Create puts everyone back on the original shifts' --file $S/roster/code.py --old 'applyDefaultSchedules() if force else {}' --new 'applyDefaultSchedules()' --spec tests/setup.spec.js --name 'Create on People'
b --label 'Setup: Create rewrites rosters that are there' --file $S/roster/code.py --old '			if name in have and not force:' --new '			if False:' --spec tests/setup.spec.js --name 'Create on People'
b --label 'Setup: a new person is put on Always' --file $S/roster/code.py --old '	user.set("schedule", schedule)
	# A gateway' --new '	user.set("schedule", "Always")
	# A gateway' --spec tests/setup.spec.js --name 'Create on People'
b --label 'Setup: a connection of another engine is not recognised' --file $S/setup/code.py --old '	if driver is None or driver == DB_DRIVER:' --new '	if True:' --spec tests/setup.spec.js --name 'leaves another engine'
b --label 'verify-setup: the WebDev row is renamed' --file $S/setup/code.py --old '"WebDev module", _webdevCheck' --new '"Web module", _webdevCheck' --cmd 'node tools/verify-setup.js "${GATEWAY_URL:-http://localhost:8088}" AlarmDemo'
b --label 'layout-check: the people card floor is 300 px (a hairline scroll bar)' --file $V/People/view.json --old '"minHeight": "299px"' --new '"minHeight": "300px"' --cmd 'node tools/layout-check.js --url "${GATEWAY_URL:-http://localhost:8088}"'
b --label 'theme-check: a theme in the picker that the gateway does not have' --file $S/ui/code.py --old '{u"value": n,' --new '{u"value": n + u"-x",' --cmd 'node tools/theme-check.js --gateway "${GATEWAY_URL:-http://localhost:8088}"'
else
b --label 'Header: Manufacturing on the People & Shifts screen selects Water' --file $V/People/view.json --old "session.custom.site = 'Manufacturing'" --new "session.custom.site = 'Water'" --spec tests/screens.spec.js --name 'the site buttons work from all nine'
b --label 'Header: the banner does not name the scenario' --file $V/Overview/view.json --old 'upper({session.custom.scenario})' --new '\"NONE\"' --spec tests/screens.spec.js --name 'the banner names'
b --label 'Header: the High chip counts Medium alarms' --file $V/Overview/view.json --old 'toStr({session.custom.live.counts.High})' --new 'toStr({session.custom.live.counts.Medium})' --spec tests/screens.spec.js --name 'the banner names'
b --label 'Rail: the Alarm Metrics icon opens the Journal' --file $V/Nav/view.json --old '"page": "/metrics"' --new '"page": "/journal"' --spec tests/screens.spec.js --name 'icons of the collapsed rail'
b --label 'Journal: Whole row leaves the rows bare' --file $S/alarms/code.py --old '		"active": styled(_TINT_UNACKED),
		"acked": styled(_TINT_ACKED),
		"cleared": styled(_TINT_ACKED, dim=True),
		"enabled"' --new '		"active": {"base": {"classes": "ad-alm-row", "backgroundColor": "transparent"}, "priorities": dict((k, {"classes": "ad-alm-%s" % k}) for k in _PRIORITY_KEYS)},
		"acked": styled(_TINT_ACKED),
		"cleared": styled(_TINT_ACKED, dim=True),
		"enabled"' --spec tests/screens.spec.js --name 'Whole row and Priority only recolour the Alarm'
b --label 'People: the Night button of the sixth person moves the fifth' --file $V/People/view.json --old "self.view.custom.people[5].username, 'Night Shift')" --new "self.view.custom.people[4].username, 'Night Shift')" --spec tests/screens.spec.js --name 'each shift button'
b --label 'Notifications: x on Maintenance writes Operations' --file $V/Notifications/view.json --old "'Maintenance', self.view.custom.rosters[1]" --new "'Operations', self.view.custom.rosters[1]" --spec tests/screens.spec.js --name 'Maintenance: x removes'
b --label 'Notifications: + on Management adds to Maintenance' --file $V/Notifications/view.json --old "addMember('Management'" --new "addMember('Maintenance'" --spec tests/screens.spec.js --name 'Management: x removes'
fi
exit $rc
