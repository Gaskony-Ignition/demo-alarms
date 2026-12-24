# GAS-562 re-review, round 4: candidate `cloud/gas-562` at 6111717

Verdict: PASS

Review 3's F1-F3 are fixed. None of the fixes adds a retry, a longer timeout or a looser assertion, and every suite
passed in both full runs. The four findings below do not block. One of them is a doc sentence worth correcting before
merge (finding 1).

Reviewer: independent (did not write the change). Date: 24/12/2026. Range: the whole branch, `origin/main..6111717`
(29 commits). The round-3 answer is `4bb0e44`, `71ff0d0`, `e7b494d` and `6111717`.

## Review 3's findings

| r3 | Status | Evidence |
| --- | --- | --- |
| F1: the demo-import retry in load.sh | **Fixed** | `tests/lib/load.sh:35-38,48`: `import_checked` is gone. The demo is imported once, under `set -e`. **Negative check on a gateway:** `DEMO_PROJECT=ReviewScratch tests/lib/load.sh --demo-zip <corrupt zip> --no-probe` made one import attempt and exited 1. Normal `load.sh`: rc=0, one import line each for the demo and the probe, and no "once more" line in any log of this review. |
| F2: layout checks without a settle wait | **Fixed** | Every `layoutProblems` call in `tests/*.spec.js` now follows `g.settled(page)`: screens `:82,:93,:99,:322,:408`; plant `:157,:160`; setup `:139`; edge-gateway `:67,:93`. `settled` (`tests/lib/gw.js:121-137`) waits on a real condition and asserts nothing. No fixed sleep and no timeout changed. **Break-check:** with the People card's `minHeight` at 299 -> 300 px (the original 1 px scroll bar), "the page fits 1366x640" FAILED after `settled`. Gateway copy restored identical; rerun passed. |
| F3: assert the first fault's own row | **Fixed** | `tests/admin.spec.js:202-208` requires `Distribution / High Lift Pump 1 / Motor Fault` with count >= 1 in `topUnacked` on both the SQL and journal sides. The name matches `tags/build_tags.py:420` and the `COALESCE(displaypath, source)` key. **Break-check:** I broke the freeze for the `topUnacked` case alone, on both sides (each lambda clears `_clock.at`, reads, then restores it, so the KPI case stays frozen). The agreement and KPI assertions then passed, and the test failed on the new assertion itself: `sql topUnacked has the first fault's row: [["Intake / Raw Water Pump 2 / Motor Fault",1]]`. Restored identical; rerun passed. So the new assertion catches a break the older ones miss. |

## Findings (none blocking)

1. **`docs/TESTING.md:302-303` claims more than the code does.** The sentence added in 6111717 says "every layout
   assertion made after a navigation, reload, rail toggle or site switch follows it". That holds for the spec files
   only. The tool suites still measure after fixed waits:
   - `tools/layout-check.js:85`: 4.5 s after load. `:88`: 1.2 s after a rail toggle.
   - `tools/verify-setup.js:45`: `SETTLE_MS`, 10 s. The scroll-bar assertion this branch adds to `verify-setup.js`
     (`res.scrolls`) runs after that 10 s sleep.
   - `tools/theme-check.js:82-108`: 0.5-3 s waits.

   These waits are on main already and were not added to make a check pass. They are long enough that they passed
   in both runs. To prove it: `grep -n waitForTimeout tools/layout-check.js tools/verify-setup.js tools/theme-check.js`.
   Fix: say "every layout assertion in `tests/*.spec.js`", or move the tools onto `settled`.
2. **The probe re-import is still a retry on the load path.** At `tests/lib/load.sh:57-64`, when the probe is listed
   but its WebDev resource never answers, the probe is imported once more and the retry is logged. It came in with
   b70c2da, round 2 accepted it, and review 3 scoped it out. I accept it on a different ground from F1:
   - The probe is a test-only fixture, not the import behaviour under test (the Import row covers the demo zip only).
   - The retry is bounded and logged, and a second failure exits 1.
   - The demo, which is the import under test, is now imported exactly once.

   Its trigger never fired in this review. One gap: the TESTING.md Import row (`:78`) says only "it imports the
   demo once". CHANGELOG `:84` describes the probe exception, but TESTING.md does not. Recommend a clause there too.
3. **The F3 assertion depends on the 10-row cut-off.** `topUnacked` is `LIMIT 10`, sorted by count descending, then
   by name. The first fault has count 1. In an hour with more than 10 unacknowledged Water sources ranked above it,
   it would be cut off and the test would fail falsely. It could not pass falsely. The list held 1 row when I
   measured it, straight after admin in run 1 (`/admin?cmd=parity&site=Water&hours=1&detail=1`), and the test
   starts from `quietPlant()`. The risk is low, but `topUnacked` could be read with a larger row count, or the
   assumption noted beside the assertion.
4. **Not checked from this container:**
   - `standards/STANDARD.md` and the lint gate. The `standards/` checkout (`Gaskony-Ignition/tool-standards`) is not
     in this workspace or in this session's repository scope, so `modules/lint-gate.sh` exits "no standards/
     checkout".
   - CI. The branch has no CI run: `lint.yml` runs on `pull_request` and on pushes to main only, and there is no PR.
     The lint check has to be green on the PR before merge.
   - DEMO-STANDARD.md. It binds `demo-*` repos in AU-SE-Ignition; this repo is in Gaskony-Ignition. The branch does
     not touch the header, the modes, Settings or 3D in any case.
   - The a11y gate. It needs the toolkit's credentials file. The nav rows shrinking from 38 to 36 px is still
     above any WCAG 2.1 AA target size.

## Whole-branch code review (product code)

- `alarms/code.py` `_now()` / `_clock` (thread-local): `parity()` sets the clock in `try` and clears it in `finally`,
  so a pooled WebDev thread cannot keep a frozen clock. Every other caller gets `system.date.now()`.
- The `?` placeholders bind in the right order:
  - `_ACK_AFTER` gained a `?`. Its two users are `sqlDailyAckTime` (`args + [end, midnight]`, in SQL text order)
    and `sqlKpis` (`ackArgs`, for both the count and the median query).
  - `sqlTopUnacked` passes `args + [end]`.
- `journalq._events`: the `(id, kind)` de-duplication matches the SQL path's one row per transition. `_sqlRound`
  rounds half-up in decimal, matching SQLite (covered by `tests/test_journalq_rounding.py`).
- `roster/code.py`: the move to `system.config.create/replace` (with signature) removes the rescan race. The password
  redraw loop removes the policy rejection (covered by `tests/test_roster_password.py`).
- `admin/doGet.py` `persistence` now raises on a path that is not a tag. The journal default name comes from
  `edition`. The provider name in `demo.ackAll` and `roster.routing` is no longer hard-coded.

I found no correctness defect.

## Runs

Throwaway gateways ran in a Docker daemon inside the review container, from the stock
`inductiveautomation/ignition:8.3.11`: standard on :8088 and Edge on :8089, started as in TESTING.md's recipe, in trial
mode. `tools/reset-trial.js` ran on both before every suite. The password was generated for the session and held only
in a file in a private temporary directory, deleted at the end.

| Run | Result |
| --- | --- |
| `tests/lib/load.sh` | rc=0 |
| F1 negative check (corrupt demo zip) | rc=1, one import attempt |
| Full suite run 1 (21:08-21:28 UTC) | **all pass** |
| Break-checks F3 and F2 (above), with `tests/lib/break.sh` | 2/2: each broken test FAILED, gateway copy identical, rerun passed |
| Full suite run 2 (21:38-21:59 UTC) | **all pass** |
| `tests/lib/matches-repo.sh` after the breaks | rc=0 |
| `tests/lib/unload.sh` | rc=0 |
| `tests/lib/unload-edge.sh` | rc=0, "the probe is gone from Edge (HTTP 404)" |
| `modules/test-gate.sh .` | Only "has not passed for 6111717…" for each of the 18 suites, which is expected from a review checkout. No uncovered row, no missing file. |

About the unload-edge row: my first unload-edge call left out `IGN_EDGE_CONTAINER`, so the script stopped at its own
guard with rc=1, and I had already removed the containers. I started a fresh Edge gateway, ran
`tests/lib/load-edge.sh` (rc=0), then `unload-edge.sh` with the variable set: rc=0.

Each full run, suite by suite (the same both times, except the writes figure):

| Suite | Result |
| --- | --- |
| import | rc=0 |
| unit | OK |
| setup | 14/14 |
| plant | 18/18 |
| admin | 20/20 |
| screens | 22/22 |
| edge | 8/8 |
| tools | 6/6 |
| import-check | 3/3 |
| probe | 4/4 |
| verify-setup | rc=0 |
| writes | rc=0: 0.33 MiB/min in run 1, 0.29 in run 2 (limit 5) |
| theme | rc=0 |
| layout | rc=0 |
| edge-gateway | 7/7 |
| verify-setup-edge | rc=0 |
