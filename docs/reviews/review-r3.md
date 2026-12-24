# GAS-562 re-review, round 3 — candidate `cloud/gas-562` at 18981b7

Verdict: **IN PROGRESS** (runs under way; this file is updated as they finish).

Reviewer: independent (did not write the change). Range reviewed: `68698a6..18981b7` (13 commits).

## Runs so far

Throwaway gateways from the stock image `inductiveautomation/ignition:8.3.11` (standard on :8088, edge on :8089),
started exactly as the docs/TESTING.md recipe says, in a fresh Docker daemon in the review container; password generated
per run and held only in the driver's environment. `tests/lib/load.sh` rc=0 (no "trying once more" in its log).

| Run | Result |
| --- | --- |
| Theme picker alone (`node --test --test-name-pattern='picking a theme' tests/screens.spec.js`), 12 times | 12/12 pass (5-6 s each) |
| Full suite run 1 (all 16 gateway/offline suites, standard + Edge) | all pass |
| Full suite run 2 | all pass |
