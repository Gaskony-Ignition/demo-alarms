ALARMS: DONE 8be4f7181ec6fccf672d8264302314688516c6a1

# 3.4.0: the download button

- The commit: 8be4f7181ec6fccf672d8264302314688516c6a1, the head of `cloud/next-340`.
- The release candidate: `cloud/rc-3.4.0` at 410700ddf62e2c169c64052ae04784ac4b5cb888, which is that commit plus `dist/` (both zips and `SHA256`) and `gate/`.
- What changed: `CHANGELOG.md`, 3.4.0.

## Passed

Every suite of `docs/TESTING.md` at that one commit, on fresh 8.3.11 gateways, and the packaging library's README, lint and test
gates. The two release zips then passed the download, edge-download, upgrade and upgrade-edge suites. 151 break-checks.
Results: `gate/GATE.md` on the release candidate branch.

## How to run the gate

`docs/TESTING.md`. `tests/lib/load.sh` and `tests/lib/load-edge.sh` load a standard and an Edge gateway; `download`,
`edge-download`, `upgrade` and `upgrade-edge` bring up their own. Suites on different gateways can run at the same time, two on
one gateway cannot; four at once were fine on 4 cores and 15 GB.

## Not proven

- The accessibility gate was skipped, its checker not being in this environment; axe-core on the Setup screen stood in.
- Only 8.3.11 in Docker on Linux, in trial: no licensed gateway, Edge device, Windows or Maker.
- The actions `docs/TESTING.md` lists under "Not covered".

## Resume

Nothing is running or unfinished. Left to do by someone who may: run the accessibility gate, merge, tag, release.
