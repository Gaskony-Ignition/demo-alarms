#!/usr/bin/env bash
# Break-checks for the review fixes of GAS-562 (see break.sh): the parity test's frozen window end, and the password
# rule's run of four (a unit test, so it is broken in the working tree and put back).
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
S=ignition/script-python/AlarmDemo
b --label 'Admin: journal analytics count each bundle of a live alarm twice (parity, frozen end)' --file $S/journalq/code.py --old '(unicode(e.getId()), kind) in seen' --new 'False' --spec tests/admin.spec.js --name 'parity'
b --label 'Admin: parity ignores the end time it is given' --file $S/journalq/code.py --old 'at = system.date.fromMillis(long(end)) if end else system.date.now()' --new 'at = system.date.now()' --spec tests/admin.spec.js --name 'parity'
b --label 'Plant: the Alarm Status table is given a filter that matches nothing (rows waited for as active)' --file com.inductiveautomation.perspective/views/AlarmDemo/Status/view.json --old 'return AlarmDemo.alarms.sourceFilter(' --new "return 'prov:AlarmDemo:/tag:Nothing/*' or AlarmDemo.alarms.sourceFilter(" --spec tests/plant.spec.js --name 'Acknowledge on the Alarm Status table'
# unit: the run-of-four rule tightened back to a run of three
f=project/$S/roster/code.py
cp "$f" "$f.keep"
sed -i 's/(.)\\1{3}/(.)\\1\\1/' "$f"
if python3 -m unittest discover -s tests >/dev/null 2>&1; then echo "BREAK-CHECK [Setup: password redrawn on a run of three] broken: test PASSED-UNEXPECTEDLY"; rc=1; broke=no; else broke=yes; fi
mv "$f.keep" "$f"
if [ "$broke" = yes ] && python3 -m unittest discover -s tests >/dev/null 2>&1 && git diff --quiet -- "$f"; then
  echo "BREAK-CHECK [Setup: password redrawn on a run of three] broken: test FAILED (test_a_run_of_three_is_kept) | restored: identical | rerun: passed"
else rc=1; echo "BREAK-CHECK [Setup: password redrawn on a run of three] FAILED to prove"; fi
# Break-checks for the round-4 tests (see break.sh): colours, rail-toggle keys, the other six scenarios, and the two
# verify-setup checks re-run so that the first FAIL line is recorded.
V=com.inductiveautomation.perspective/views/AlarmDemo
S=ignition/script-python/AlarmDemo
CSS=com.inductiveautomation.perspective/stylesheet/stylesheet.css
b --label 'Colour: the Alarm Status row tint for Critical is the High tint' --file $S/alarms/code.py --old '"critical": "rgba(229,34,91,0.34)"' --new '"critical": "rgba(245,130,32,0.30)"' --spec tests/screens.spec.js --name 'Whole row and Priority only recolour'
b --label 'Colour: the Alarm Status Critical priority cell is 10% of --crit-base, not 30%' --file $CSS --old '.psc-ad-alm-critical   .ia_table__cell[data-column-id="priority"] { background: color-mix(in srgb, var(--crit-base) 30%' --new '.psc-ad-alm-critical   .ia_table__cell[data-column-id="priority"] { background: color-mix(in srgb, var(--crit-base) 10%' --spec tests/screens.spec.js --name 'Whole row and Priority only recolour'
b --label 'Colour: the Overview Critical row is 10% of --crit-base, not 30%' --file $CSS --old '.psc-ad-p-critical) .ia_table__cell   { background: color-mix(in srgb, var(--crit-base) 30%' --new '.psc-ad-p-critical) .ia_table__cell   { background: color-mix(in srgb, var(--crit-base) 10%' --spec tests/screens.spec.js --name 'Overview has its own'
b --label 'Colour: the Critical chip is painted with the High wash' --file $CSS --old '.psc-ad-chip-critical   { background: var(--crit-wash);' --new '.psc-ad-chip-critical   { background: var(--high-wash);' --spec tests/screens.spec.js --name 'Overview has its own'
b --label 'Nav: the brand row ignores Enter and Space' --file $V/Nav/view.json --old "if event.key in ('Enter', ' '):\n\t\tis_open" --new "if False:\n\t\tis_open" --spec tests/screens.spec.js --name 'rail toggle is a keyboard'
b --label 'Scenario: Chattering does not flap pump 3' --file $S/sim/code.py --old 'elif chatter and p == 3:' --new 'elif False and p == 3:' --spec tests/plant.spec.js --name 'Chattering nuisance alarm: its own'
b --label 'Scenario: Filter B blinding does not load Filter B' --file $S/sim/code.py --old 'if blinding' --new 'if False and blinding' --spec tests/plant.spec.js --name 'Filter B blinding: its own'
b --label 'Scenario: Chiller failure does not fault the chiller' --file $S/simmfg/code.py --old '	if chiller_fail:
		ch_fault = True' --new '	if False:
		ch_fault = True' --spec tests/plant.spec.js --name 'Chiller failure: its own'
b --label 'Scenario: Instrument air loss does not fault the compressor' --file $S/simmfg/code.py --old '	if air_loss:
		comp_fault = True' --new '	if False:
		comp_fault = True' --spec tests/plant.spec.js --name 'Instrument air loss: its own'
b --label 'Scenario: Low CO2 does not lower the CO2 target' --file $S/simmfg/code.py --old 'target_co2 = 250.0 if scenario == "CO2Loss" else 425.0' --new 'target_co2 = 425.0' --spec tests/plant.spec.js --name 'Low CO2: its own'
b --label 'Scenario: Batch over temperature does not heat the batch' --file $S/simmfg/code.py --old 'batch_hot = scenario == "BatchOverTemp"' --new 'batch_hot = False' --spec tests/plant.spec.js --name 'Batch over temperature: its own'
b --label 'verify-setup: the Setup rows are 34 px (the list scrolls at 1366x640)' --file $V/Setup/view.json --old '"basis": "28px"' --new '"basis": "34px"' --cmd 'node tools/verify-setup.js "${GATEWAY_URL:-http://localhost:8088}" AlarmDemo'
b --label 'verify-setup: the Rebuild button is gone' --file $V/Setup/view.json --old '"text": "Rebuild 30-day history"' --new '"text": "Rebuild"' --cmd 'node tools/verify-setup.js "${GATEWAY_URL:-http://localhost:8088}" AlarmDemo'
exit $rc
