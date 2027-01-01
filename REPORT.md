ALARMS: IN PROGRESS

# 3.4.0: the download button

Work branch: `cloud/next-340`. Release candidate (at the end): `cloud/rc-3.4.0`.

## Resume

- State: the download row is on Setup in both editions. The test inventory is checked against the code and filled in, the
  fixed waits are replaced, and the docs, changelog and screenshots are for 3.4.0.
- Running: every break-check list again, on `cloud/next-340` at d2207c9.
- Next: the whole gate at one commit, then the release candidate branch with both zips, `dist/SHA256`, `gate/GATE.md`
  and the break records.
- How to run it: `docs/TESTING.md`. `tests/lib/load.sh` and `tests/lib/load-edge.sh` load the two gateways; `download`,
  `edge-download`, `upgrade` and `upgrade-edge` bring up their own. Suites on different gateways can run at the same
  time; two suites on one gateway cannot.
- Traps: a gateway's trial ends after two hours; Edge holds only a session or two at a time; `tests/lib/break-edge.sh`
  edits the working tree, so give it a clone of its own.

## Passed so far

On stock 8.3.11 containers, each suite on its own: unit, setup, plant, admin, edge-gateway, download, upgrade (from
3.3.0), upgrade-edge (from 3.3.0), layout, theme, verify-setup, lint gate, README gate. The final run is still to come.
