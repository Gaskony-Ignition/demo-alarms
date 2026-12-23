#!/usr/bin/env bash
# Break-checks for the Overview, Alarm Metrics, area selector and Shelve tests (see break.sh).
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
V=com.inductiveautomation.perspective/views/AlarmDemo
S=ignition/script-python/AlarmDemo
b --label 'Overview: the area chips count two alarms for each one' --file $S/alarms/code.py --old '			rec["total"] += 1' --new '			rec["total"] += 2' --spec tests/screens.spec.js --name 'Overview: each area'
b --label 'Overview: the chlorine residual tile shows the pH' --file $V/Sites/Water/view.json --old 'Chemical/ChlorineResidual' --new 'Chemical/pH' --spec tests/screens.spec.js --name 'Overview: each area'
b --label 'Alarm Metrics: the area cards count two alarms of a priority for each one' --file $S/alarms/code.py --old '			rec["counts"][pri] = rec["counts"].get(pri, 0) + 1' --new '			rec["counts"][pri] = rec["counts"].get(pri, 0) + 2' --spec tests/screens.spec.js --name 'Alarm Metrics: each area'
b --label 'Alarm Status: the Area selector is ignored' --file $S/alarms/code.py --old '	areas = [area] if area else siteAreas(site)
	return ",".join(' --new '	areas = siteAreas(site)
	return ",".join(' --spec tests/screens.spec.js --name 'Area selector on Alarm Status'
b --label 'Analytics: the Area selector is ignored' --file $S/alarms/code.py --old '	areas = [area] if area else siteAreas(site)
	pred = ' --new '	areas = siteAreas(site)
	pred = ' --spec tests/screens.spec.js --name 'Area selector on Analytics'
b --label 'Alarm Status: the table is given a filter that matches nothing (Shelve)' --file $V/Status/view.json --old "return AlarmDemo.alarms.sourceFilter(" --new "return 'prov:AlarmDemo:/tag:Nothing/*' or AlarmDemo.alarms.sourceFilter(" --spec tests/screens.spec.js --name 'Shelve on the Alarm Status'
b --label 'Notifications: the routing table looks for alarms in a provider that is not the demo'"'"'s' --file $S/roster/code.py --old 'provider=[AlarmDemo.alarms.PROVIDER]):' --new 'provider=["Nothing"]):' --spec tests/screens.spec.js --name 'live routing'
exit $rc
