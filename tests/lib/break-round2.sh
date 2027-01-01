#!/usr/bin/env bash
# Break-checks for the screen, Setup-button and Edge-gateway tests (see break.sh). Needs the standard gateway
# (CONTAINER, default ign-test) and, for the last group, the Edge one: IGN_EDGE_CONTAINER and EDGE_URL. GROUP=edge runs only that.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
V=com.inductiveautomation.perspective/views/AlarmDemo
S=ignition/script-python/AlarmDemo
if [ "${GROUP:-}" != edge ]; then
b --label 'Nav: the Journal link opens Alarm Status' --file $V/Nav/view.json --old '"page": "/journal"' --new '"page": "/status"' --spec tests/screens.spec.js --name 'each link opens'
b --label 'Nav: the rail toggle leaves the sidebar 230 px wide' --file $V/Nav/view.json --old "'size': 230 if is_open else 62" --new "'size': 230 if is_open else 230" --spec tests/screens.spec.js --name 'rail toggle'
b --label 'Analytics: the 7 days button selects 24 hours' --file $V/Analytics/view.json --old 'rangeHours = 168' --new 'rangeHours = 24' --spec tests/screens.spec.js --name 'Analytics window'
b --label 'Journal: the 7 days button selects 24 hours' --file $V/Journal/view.json --old 'rangeHours = 168' --new 'rangeHours = 24' --spec tests/screens.spec.js --name 'Journal window'
b --label 'Alarm Status: Priority only selects Whole row' --file $V/Status/view.json --old "alarmColour = 'cells'" --new "alarmColour = 'rows'" --spec tests/screens.spec.js --name 'priority colour'
b --label 'People: a shift button puts the person on Always' --file $S/roster/code.py --old '		u.set("schedule", schedule)
		problems' --new '		u.set("schedule", "Always")
		problems' --spec tests/screens.spec.js --name 'each shift button'
b --label 'Escalation rules: the button opens nothing' --file $S/ui/code.py --old '	system.perspective.openPopup(
		"escalation",' --new '	return
	system.perspective.openPopup(
		"escalation",' --spec tests/screens.spec.js --name 'Escalation rules popup'
b --label 'Notifications: x removes nobody' --file $S/roster/code.py --old '		members = [m for m in rosterMembers(roster) if m != username]' --new '		members = [m for m in rosterMembers(roster)]' --spec tests/screens.spec.js --name 'roster membership'
b --label 'Notifications: + adds nobody' --file $S/roster/code.py --old '		if username and username not in members:' --new '		if False:' --spec tests/screens.spec.js --name 'roster membership'
b --label 'Theme picker: bound to a property the session ignores' --file $V/Nav/view.json --old '"path": "session.props.theme"' --new '"path": "session.custom.themeUnused"' --spec tests/screens.spec.js --name 'theme picker'
b --label 'People & Shifts: the people card floor goes back to 300 px (a hairline scroll bar at 1366x640)' --file $V/People/view.json --old '"minHeight": "299px"' --new '"minHeight": "300px"' --spec tests/screens.spec.js --name 'every screen'
b --label 'Schedules: Night Shift is made all day' --file $S/roster/code.py --old '"allDayTime": times,' --new '"allDayTime": "0:00-24:00",' --spec tests/setup.spec.js --name 'one Create button at a time'
b --label 'Setup: Re-check does not re-check' --file $V/Setup/view.json --old "self.view.custom.busy = ''\n\tself.view.custom.tick = self.view.custom.tick + 1" --new "self.view.custom.busy = ''" --spec tests/setup.spec.js --name 'Re-check reads'
b --label 'Setup: Use this one saves the default name' --file $V/Setup/view.json --old 'AlarmDemo.config.save(self.view.custom.dbName)' --new "AlarmDemo.config.save('AlarmDemoDB')" --spec tests/setup.spec.js --name 'Use this one'
b --label 'Setup: Reset rosters and shifts does not force' --file $V/Setup/view.json --old "fix('rosters', True)" --new "fix('rosters')" --spec tests/setup.spec.js --name 'Reset rosters and shifts'
b --label 'Setup: Rebuild writes 3 days' --file $V/Setup/view.json --old 'AlarmDemo.backfill.run(days=30, perDay=85)' --new 'AlarmDemo.backfill.run(days=3, perDay=85)' --spec tests/setup.spec.js --name 'Rebuild 30-day'
b --label 'verify-setup: the Setup rows are 34 px (the list scrolls at 1366x640)' --file $V/Setup/view.json --old '"basis": "28px"' --new '"basis": "34px"' --cmd 'node tools/verify-setup.js "${GATEWAY_URL:-http://localhost:8088}" AlarmDemo'
b --label 'verify-setup: the Rebuild button is gone' --file $V/Setup/view.json --old '"text": "Rebuild 30-day history"' --new '"text": "Rebuild"' --cmd 'node tools/verify-setup.js "${GATEWAY_URL:-http://localhost:8088}" AlarmDemo'
fi
if [ -n "${IGN_EDGE_CONTAINER:-}" ]; then
  export CONTAINER="$IGN_EDGE_CONTAINER" PROJECT=Edge PROBE_PROJECT=Edge GATEWAY_URL="${EDGE_URL:-http://localhost:8089}" DEMO_PROJECT=Edge DEMO_PROVIDER=edge DEMO_JOURNAL=EdgeJournal
  b --label 'Edge: Acknowledge all looks for alarms in the provider AlarmDemo' --file $S/demo/code.py --old 'provider=[AlarmDemo.alarms.PROVIDER]' --new 'provider=["AlarmDemo"]' --spec tests/edge-gateway.spec.js --name 'Acknowledge all acknowledges on Edge'
  b --label 'Edge: the routing table looks for alarms in the provider AlarmDemo' --file $S/roster/code.py --old 'provider=[AlarmDemo.alarms.PROVIDER]):' --new 'provider=["AlarmDemo"]):' --spec tests/edge-gateway.spec.js --name 'Notifications routes'
  b --label 'Edge: the journal route reads a profile called AlarmDemo' --file com.inductiveautomation.webdev/resources/admin/doGet.py --old "params.get('name', AlarmDemo.edition.journalName())" --new "params.get('name', 'AlarmDemo')" --spec tests/edge-gateway.spec.js --name 'Notifications routes'
  b --label 'Edge: the install step does not switch Edge to Perspective' --file $S/setup/code.py --old 'EDGE_VISUALIZATION = "PERSPECTIVE"' --new 'EDGE_VISUALIZATION = "VISION"' --spec tests/edge-gateway.spec.js --name 'install step'
  b --label 'Edge: Setup offers a Rebuild button' --file $V/Setup/view.json --old 'if({view.custom.state.edition.hasDatabase}, \"flex\", \"none\")' --new 'if(true, \"flex\", \"none\")' --spec tests/edge-gateway.spec.js --name 'Setup screen opens'
fi
exit $rc
