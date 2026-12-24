#!/usr/bin/env bash
# Break-checks for the review fixes of GAS-562 (see break.sh): the parity test's frozen window end, and the password
# rule's run of four (a unit test, so it is broken in the working tree and put back).
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
rc=0
b() { tests/lib/break.sh "$@" || rc=1; }
S=ignition/script-python/AlarmDemo
b --label 'Admin: journal analytics count each bundle of a live alarm twice (parity, frozen end)' --file $S/journalq/code.py --old '(unicode(e.getId()), kind) in seen' --new 'False' --spec tests/admin.spec.js --name 'parity'
b --label 'Admin: parity ignores the end time it is given' --file $S/journalq/code.py --old 'at = system.date.fromMillis(long(end)) if end else system.date.now()' --new 'at = system.date.now()' --spec tests/admin.spec.js --name 'parity'
# unit: the run-of-four rule tightened back to a run of three
f=project/$S/roster/code.py
cp "$f" "$f.keep"
sed -i 's/(.)\\1{3}/(.)\\1\\1/' "$f"
if python3 -m unittest discover -s tests >/dev/null 2>&1; then echo "BREAK-CHECK [Setup: password redrawn on a run of three] broken: test PASSED-UNEXPECTEDLY"; rc=1; broke=no; else broke=yes; fi
mv "$f.keep" "$f"
if [ "$broke" = yes ] && python3 -m unittest discover -s tests >/dev/null 2>&1 && git diff --quiet -- "$f"; then
  echo "BREAK-CHECK [Setup: password redrawn on a run of three] broken: test FAILED (test_a_run_of_three_is_kept) | restored: identical | rerun: passed"
else rc=1; echo "BREAK-CHECK [Setup: password redrawn on a run of three] FAILED to prove"; fi
exit $rc
