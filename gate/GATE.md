GATE: PASS 8be4f7181ec6fccf672d8264302314688516c6a1

ACME Alarm Demo 3.4.0, 01/01/2027. This branch is that commit of `cloud/next-340` plus `dist/` and `gate/`.

## The zips

`dist/SHA256` has both. Built from the commit by `./package.sh --release 3.4.0` with the full packaging library: README, lint and
test gates passed (`suites/package.txt`). The test gate refuses a release unless every suite below passed at that very commit.

## Suites

All at that commit, on fresh stock `inductiveautomation/ignition:8.3.11` containers in trial mode, with the commands in `docs/TESTING.md`.

| Suite | Result | Seconds |
| --- | --- | --- |
| [unit](suites/unit.txt) | pass  | 0 |
| [edge](suites/edge.txt) | pass, 8 tests | 1 |
| [tools](suites/tools.txt) | pass, 6 tests | 0 |
| [download](suites/download.txt) | pass  | 185 |
| [edge-download](suites/edge-download.txt) | pass, 2 tests | 149 |
| [upgrade](suites/upgrade.txt) | pass, 3 tests | 63 |
| [upgrade-edge](suites/upgrade-edge.txt) | pass, 3 tests | 112 |
| [import](suites/import.txt) | pass  | 9 |
| [setup](suites/setup.txt) | pass, 17 tests | 61 |
| [admin](suites/admin.txt) | pass, 20 tests | 41 |
| [verify-setup](suites/verify-setup.txt) | pass  | 4 |
| [layout](suites/layout.txt) | pass  | 73 |
| [theme](suites/theme.txt) | pass  | 11 |
| [writes](suites/writes.txt) | pass  | 122 |
| [unload](suites/unload.txt) | pass  | 3 |
| [plant](suites/plant.txt) | pass, 18 tests | 385 |
| [import-check](suites/import-check.txt) | pass, 3 tests | 138 |
| [probe](suites/probe.txt) | pass, 4 tests | 8 |
| [screens](suites/screens.txt) | pass, 27 tests | 237 |
| [edge-gateway](suites/edge-gateway.txt) | pass, 9 tests | 115 |
| [verify-setup-edge](suites/verify-setup-edge.txt) | pass  | 4 |
| [unload-edge](suites/unload-edge.txt) | pass  | 55 |

The same two release zips, by their SHA256, then went through `download`, `edge-download`, `upgrade` and `upgrade-edge`: all pass
(`suites/release-*.txt`). The upgrades start from the published 3.3.0 zips with rosters, shifts, the database connection and
the scenario changed first.

## Break-checks

151 in [breaks.md](breaks.md), each red when broken and green when put back. [flakes.md](flakes.md): failures on the way, all explained.

## Not proven

- The accessibility gate was skipped: its checker is not in this environment. In its place axe-core 4 was run, on a build earlier the same day, on the Setup
  screen, signed out, in the six stock themes: two findings, both Ignition's own (no page language; the dropdown's search box has no label).
- The title was not compared with a dashboard catalogue, which is not here either.
- Only Ignition 8.3.11, in Docker on Linux, in trial. No licensed gateway, no Edge device, no Windows, no Maker.
- `docs/TESTING.md`, "Not covered", lists the actions without a test.
