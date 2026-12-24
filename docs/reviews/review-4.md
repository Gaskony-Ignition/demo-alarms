# GAS-562 re-review, round 4: candidate `cloud/gas-562` at 6111717

Verdict: (in progress)

Reviewer: independent (did not write the change). Date: 24/12/2026.

- F1 negative check: `DEMO_PROJECT=ReviewScratch tests/lib/load.sh --demo-zip <corrupt zip> --no-probe` made one
  import attempt and exited 1.
- Full run 1 (21:08-21:28 UTC, stock `inductiveautomation/ignition:8.3.11`, standard :8088 and Edge :8089, trial
  reset before every suite): every suite in the Suites table passed.
