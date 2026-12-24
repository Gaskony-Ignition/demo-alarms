# GAS-562 re-review, round 3: candidate `cloud/gas-562` at 18981b7

**Verdict: HOLD on one item (F1).** Every run passed, and so did every break-check. The hold is for a retry the
range adds to the load path, which the review criteria do not allow. The fix is one line.

Reviewer: independent (did not write the change). Range reviewed: `68698a6..18981b7`, which holds 13 commits, not only
the three settle/parity commits. Date: 24/12/2026.

## Findings

| # | Severity | Where | Finding |
| --- | --- | --- | --- |
| F1 | **HOLD** | `tests/lib/load.sh:37-42`, used at `:52` and `:60` | `import_checked` is new in this range (e31a675). It imports the **demo** zip and the probe a second time when the first import fails, and logs the retry. A first import that drops now only prints to stderr, and the load still exits 0. docs/TESTING.md's "Import the project zip on a blank gateway" row says "every suite is then run on what it imported, and `tests/lib/load.sh` is how", so this retry sits on a covered path. That conflicts with the round's "no retries" rule. The retry never fired in any of this review's loads (no "once more" in any log), so it masks nothing today. Fix: import the demo once (plain `import`) and let a failure end the load. The probe's re-import (`:62-67`) was already in 68698a6 as a two-attempt loop, and round 2 accepted it, so it is not part of this hold. |
| F2 | note | `tests/screens.spec.js:82`, `:320`; `tests/plant.spec.js:157`, `:159`; `tests/setup.spec.js:139`; `tests/edge-gateway.spec.js:67`, `:92` | These layout assertions still measure straight after a navigation, rail toggle or site switch, without `g.settled(page)`. That is the same one-frame measurement that made the theme test race. It passed in every run here, but it can fail falsely during a grow or pass falsely before a late scroll bar appears. Recommend calling `settled` before each one. Not blocking: none of them changed in this range, and none failed. |
| F3 | note | `tests/admin.spec.js:201` | `kp.sql.unackedPct > 0` holds if any Water alarm in the hour is unacknowledged, not only the first fault. That the first fault in particular counts as unacknowledged at the end rests on the SQL/journal agreement at `:196`. Break-checks 2 and 3 show that agreement does fail when the bounds are removed (below), so the test is real. An assertion on the fault's own row in `topUnacked` would make the intent explicit. |
| F4 | accepted | `tests/lib/gw.js:121-137`, `tests/screens.spec.js:92-98`, `:404` | `settled` waits on a real condition: every component's box and scroll size identical 4 samples running, 250 ms apart. It throws after 15 s (`until`, `gw.js:58-66`) and asserts nothing, so a layout that settles with a scroll bar still fails. The every-screen test now also waits for the rail to be under 80 px instead of using a fixed 1.2 s. No retry, no raised timeout and no loosened assertion in the settle commit (b17b1a0). |
| F5 | accepted | `alarms/code.py` `_ACK_AFTER` (`:121-122`), `sqlDailyAckTime` (`:494`), `sqlTopUnacked` (`:523-528`), `sqlKpis` (`:603-610`) | The acknowledgement joins are bound by `_millis(_now())`, the frozen end under parity and "now" on the screen. The argument order is right for each query: `_ACK_AFTER`'s `?` comes after the `where` args, and `dailyAckTime` passes end before midnight, matching the SQL text order. |
| F6 | accepted | `tests/screens.spec.js:501`, `:504` (20 s to 40 s); `tests/plant.spec.js:281` | These are the two other changes in the range that a "no raised timeouts or loosened assertions" rule has to weigh. The Analytics tiles poll every 30 s, so the old 20 s bound was shorter than the period being waited on. 40 s covers one poll, and the test also starts from a quiet plant. Acknowledge all now requires every alarm that was unacknowledged **at the press** to be acknowledged, not "no unacknowledged alarm at all". An alarm raised after the press is not the button's to acknowledge, so this is a correct narrowing. Both are accepted. |

## Runs

Throwaway gateways ran in a fresh Docker daemon inside the review container, from the stock image the repo names,
`inductiveautomation/ignition:8.3.11`: standard on :8088 (`IGNITION_EDITION=standard`) and Edge on :8089. Both were
started exactly as in docs/TESTING.md's recipe, in trial mode, with `tools/reset-trial.js` before every suite. The admin
password was generated per session and held only in the driver process's environment. `tests/lib/load.sh` rc=0 both
times.

| Run | Result |
| --- | --- |
| Theme picker alone (`node --test --test-name-pattern='picking a theme' tests/screens.spec.js`), 12 times in a row | **12/12 pass** (5-6 s each) |
| Full suite, run 1 (11:16-11:37 UTC) | **all pass** |
| Full suite, run 2 (11:37-11:58 UTC) | **all pass** |
| Full suite, run 3 (11:58-12:19 UTC) | **all pass** |
| `tests/lib/break-round6.sh` (5 break-checks) | **5/5**: each broken test FAILED, gateway copy restored identical, rerun passed |
| `tests/lib/matches-repo.sh` after the breaks | rc=0 |
| `tests/lib/unload.sh`, `tests/lib/unload-edge.sh` | rc=0, rc=0 |

Each full run was every suite in the Suites table, in order, with these results every time:

- `import`: rc=0
- `unit`: 21 tests OK
- `setup`: 14/14
- `plant`: 18/18
- `admin`: 20/20
- `screens`: 22/22
- `edge`: 8/8
- `tools`: 6/6
- `import-check`: 3/3
- `probe`: 4/4
- `verify-setup`: rc=0
- `writes`: rc=0, mean 0.30 MiB/min (limit 5)
- `theme`: rc=0
- `layout`: rc=0
- `edge-gateway`: 7/7
- `verify-setup-edge`: rc=0

break-round6.sh:

```
BREAK-CHECK [Admin: parity freezes nothing (the end is reported, not used)] broken: test FAILED | restored: gateway copy identical | rerun: passed
BREAK-CHECK [Admin: the KPI acknowledgement join is not bound by the end] broken: test FAILED | restored: gateway copy identical | rerun: passed
BREAK-CHECK [Admin: the never-acknowledged query is not bound by the end] broken: test FAILED | restored: gateway copy identical | rerun: passed
BREAK-CHECK [Theme picker: the sidebar keeps a 2 px scroll bar after the reload] broken: test FAILED | restored: gateway copy identical | rerun: passed
BREAK-CHECK [Every screen: the sidebar keeps a 2 px scroll bar] broken: test FAILED | restored: gateway copy identical | rerun: passed
```

In each case the failing test was the named one: "parity: an alarm raised after the end time ..." for the three
parity breaks, and "picking a theme ..." or "none scrolls the page ..." for the layout breaks. `break.sh` does not keep
the failing assertion's message.

### What the 12/12 does and does not show

The candidate's Nav rows are now 36 px (539b4a4). The builder's own note says that at 36 px the content fits even while
the sidebar grows, so a 12/12 at 36 px does not by itself prove that the settle wait cures the 38 px race round 2 saw.
I ran one more check on a fresh gateway. I swapped the gateway's copy of `Nav/view.json` to 38 px rows (the nine link
rows), then ran the candidate's test and a copy with only the `await g.settled(page);` line removed, 12 times each,
interleaved. **Both passed 12/12.** The race did not reproduce on this host (4 cores, uncontended, one gateway), so
these runs could not show the settle wait fixing it. The gateway copy was put back and `matches-repo.sh` rc=0.

I did not measure the served rows to confirm the 38 px swap took effect after the scan. On that point, the evidence
for the fix is the code review (F4) plus the 39.5 px break-check: the wait asserts nothing, ends only on a still layout,
and a lasting scroll bar still fails.

## Test gate

`modules/test-gate.sh` (workspace-ignition) on the candidate checkout:

- No uncovered row.
- Every Test cell starts with a backticked path to a file in the repo.
- Every Suite named in the inventory has a row in `## Suites` (18 suites).
- The only failures are "has not passed for 18981b70ca8d: run it through test-mark.sh" for each suite. That is
  expected, because no markers are recorded from a review checkout.

I also checked every quoted test name in the inventory against its cited file, with apostrophes unescaped and template
names expanded. Every name exists, including the new parity row's "parity: an alarm raised after the end time, and an
acknowledgement after it, are outside both answers" and the rail-toggle keyboard row.

## To pass

Fix F1: a single demo import in `tests/lib/load.sh` that fails the load on failure. Push that, and re-run `load.sh`
and the `import` suite once.
