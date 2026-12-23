#!/usr/bin/env bash
# Break-checks for the round-3 tests (see break.sh). The probe ones break the probe's own project (PROJECT=AlarmDemoProbe).
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
V=com.inductiveautomation.perspective/views/AlarmDemo
S=ignition/script-python/AlarmDemo
b --label 'Overview: Priority only selects Whole row' --file $V/Overview/view.json --old "alarmColour = 'cells'" --new "alarmColour = 'rows'" --spec tests/screens.spec.js --name 'Overview has its own'
b --label 'Escalation: the Critical and High escalation targets are swapped' --file $S/roster/code.py --old '("Critical",   "Operations",  0,  "Management",  5),
	("High",       "Operations",  2,  "Maintenance", 15),' --new '("Critical",   "Operations",  0,  "Maintenance", 5),
	("High",       "Operations",  2,  "Management",  15),' --spec tests/screens.spec.js --name 'Escalation rules popup'
b --label 'Sidebar keyboard: Space does not activate a link' --file $V/Nav/view.json --old "if event.key in ('Enter', ' '):" --new "if event.key in ('Enter',):" --spec tests/screens.spec.js --name 'sidebar keyboard'
b --label 'Sidebar keyboard: every key activates a link' --file $V/Nav/view.json --old "if event.key in ('Enter', ' '):" --new "if True:" --spec tests/screens.spec.js --name 'sidebar keyboard'
b --label 'Journal: the table is given every area of both sites' --file $S/alarms/code.py --old 'for a in areas])


def _area' --new 'for a in AREAS])


def _area' --spec tests/screens.spec.js --name 'Journal window'
b --label 'Journal: the 30 days button selects 24 hours' --file $V/Journal/view.json --old 'rangeHours = 720' --new 'rangeHours = 24' --spec tests/screens.spec.js --name 'Journal window'
b --label 'Admin: journal analytics count each bundle of a live alarm twice (parity, settled)' --file $S/journalq/code.py --old '(unicode(e.getId()), kind) in seen' --new 'False' --spec tests/admin.spec.js --name 'parity'
b --label 'Roster edits: the reader finds no roster' --file $S/roster/code.py --old '	res = _resource("roster-config", name)
	if res is None:
		return []
	cfg =' --new '	res = None
	if res is None:
		return []
	cfg =' --spec tests/screens.spec.js --name 'roster membership'
export PROJECT=AlarmDemoProbe
P=com.inductiveautomation.webdev/resources/probe
b --label 'Probe: wipe does not look for other projects' --file $P/doGet.py --old "others = ['project ' + x for x in projects] + " --new "others = " --spec tests/probe.spec.js --name 'wipe refuses'
b --label 'Probe: the resource does not require a login' --file $P/config.json --old '"require-auth": true' --new '"require-auth": false' --spec tests/probe.spec.js --name 'answers nobody'
b --label 'Probe: write accepts any provider' --file $P/doGet.py --old "if [p for p in paths if not (p.startswith('[AlarmDemo]') or p.startswith('[edge]'))]:" --new "if False:" --spec tests/probe.spec.js --name 'writes only'
exit $rc
