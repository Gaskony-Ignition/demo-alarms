# GAS-562 re-review, round 4: candidate `cloud/gas-562` at 6111717

Verdict: (in progress)

Reviewer: independent (did not write the change). Date: 24/12/2026.

- F1 negative check: `DEMO_PROJECT=ReviewScratch tests/lib/load.sh --demo-zip <corrupt zip> --no-probe` made one
  import attempt and exited 1.
- Full run 1 (21:08-21:28 UTC, stock `inductiveautomation/ignition:8.3.11`, standard :8088 and Edge :8089, trial
  reset before every suite): every suite in the Suites table passed.
- Break-check (F3): with the topUnacked case alone read unfrozen on both sides, the parity test failed on
  `sql topUnacked has the first fault's row: [["Intake / Raw Water Pump 2 / Motor Fault",1]]` after the agreement and
  KPI assertions had passed; restored identical; rerun passed.
- Break-check (F2): People card `minHeight` 299 -> 300 px (the original 1 px scroll bar): "the page fits 1366x640"
  failed after `settled`; restored identical; rerun passed.
