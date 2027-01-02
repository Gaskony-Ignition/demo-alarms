# Changelog

Every change a user, an admin-endpoint caller or someone running the tools would notice. Releases are also on the
repo's GitHub releases page. Before v3.3.0 the releases page is the only record.

## v3.4.0 (02/01/2027)

### Added

- **Download this project**, a row at the foot of the Setup screen, on both editions. A signed-in user gets the running
  project as a zip, with the licence and notice in it, ready for another gateway: Import Project on a standard one, the
  project folder on Edge. Signed out, the row asks for a sign-in and nothing comes out. Every attempt is in the gateway's
  log.

### Changed

- **Setup leaves people's shifts alone.** Create on the Shift schedules, People and On-call rosters rows, and Set up this
  gateway, make what is missing and keep everyone else on the shift they are on. Only **Reset rosters and shifts** (and
  `?cmd=setup&force=1`) puts everyone back on the original ones.
- The Setup screen's database card and button row are a little lower on a short window, to make room for the new row.

### Tools

- The tools and tests wait for what the page or the gateway shows instead of for a fixed time.
- `tools/layout-check.js` opens each screen in a session of its own, so every one of them is measured with the sidebar
  collapsed.
- `tools/theme-check.js` fails on a theme it cannot pick.
- `tools/download/` holds the shared check, licence script and test of the download row, copied unchanged.

### Tests and docs

- New suites: `download`, `edge-download`, `upgrade` and `upgrade-edge`, each on fresh gateways of its own
  (`tests/lib/rig.sh`).
- Every person's shift buttons, all three rosters, the site buttons on every screen, the collapsed rail's icons, the
  header's banner and chips, and the Journal's row colours are tested. `docs/TESTING.md` says what is not.
- `docs/EDGE.md`: the install ends with Setup run by its address, which is what opens Edge to Perspective.

## v3.3.0 (25/12/2026)

### Fixed

- **Setup: rosters stayed MISSING after Create.** Rosters and shift schedules were written as files with a
  configuration rescan afterwards, and the rescan ran after the script, so Setup's re-check read them as missing. They
  now go through `system.config.create` / `replace`, which registers the resource before the call returns. The
  Notifications screen's x and + (`roster._writeRoster`) use the same call, and roster membership is read back
  through `system.config` (`roster._readRoster`). The demo no longer writes any file into the gateway's config tree.
- **Setup: a demo user was sometimes not created** (about one Setup in twenty came back a person short). The
  gateway's default user source refuses a password with four of one character in a row, and the random password
  sometimes had one. Setup now draws again until there is no run of four.
- **Edge: Acknowledge all acknowledged nothing.** `demo.ackAll` named the provider `AlarmDemo`, which does not exist on
  Edge; it now uses the build's own provider.
- **Edge: the Notifications routing table was empty**, for the same reason (`roster.routing`).
- **Edge: `?cmd=journal` read a journal profile that does not exist there.** It defaulted to `AlarmDemo`; it now
  defaults to the edition's own profile (`EdgeJournal` on Edge).
- **The journal analytics counted acknowledgements twice.** Each journal event of a live alarm repeats the earlier
  bundles, so the acknowledged share on Edge could pass 100%. Each bundle is now counted once per alarm, as the SQL
  analytics do.
- **The journal analytics rounded differently from SQLite.** The daily average time to acknowledge now rounds half up
  on the decimal digits, as SQLite's `ROUND` does (67.55 minutes is 67.6, not 67.5), so the Edge figures match the
  standard ones.
- **People & Shifts: a one-pixel scroll bar at 1366x640.** The people card's minimum height is 299 px, not 300 px
  (`build_views.py` and the committed view).

### Changed

- **The sidebar's rows are 36 px, not 38 px**, so the rail fits at 1366x640 when the trial strip takes 12 px of the
  page (`build_views.py` and the Nav view).
- **`?cmd=persistence` fails on a path that is not a tag.** It used to report such a path as `<unset>`, the same as a
  tag on the provider default; it now fails the whole command with `no such tag: <path>`. A caller that asks for a
  path that does not exist gets an error instead of a value.
- **`?cmd=parity` takes `&end=<epoch ms>`.** Every window of the comparison ends at that time (by default the moment
  parity starts), frozen for the whole run, so alarms raised between the SQL read and the journal read no longer make
  the two answers differ. The reply's `window` now includes `end`.
- **The freeze covers acknowledgements too.** The SQL analytics counted an alarm acknowledged after the window's end
  as acknowledged, while the journal path, which reads only up to the end, counted it unacknowledged: `topUnacked`
  and the KPIs' acknowledged share could differ. The SQL acknowledgement joins (`kpis`, `dailyAckTime`, `topUnacked`)
  are now bound by the end as well. On the Analytics screen the end is now, so nothing there changes.
- **`?cmd=parity&detail=1`** returns both answers in every row, matched or not, under `answers`.

### Tools

- `tools/import-project.js` can take its login from the environment (`IGN_ADMIN_USER`, `IGN_ADMIN_PASSWORD`; the
  gateway then defaults to `http://localhost:8088`), and has `--dry-run`. A credentials file with no entry for the
  gateway no longer shadows the environment login.
- `tools/import-project.js` exits 1 unless the project is in the gateway's Projects list under exactly the name given
  (it used to report success when the dialog closed, and a substring match let `AlarmDemoProbe` stand in for
  `AlarmDemo`).
- `tools/import-project.js`, `tools/dismiss-quickstart.js` and `tools/verify-setup.js` wait for the page's `load`
  event instead of `networkidle`.
- `tools/verify-setup.js` asserts what it measures (rows, clipping, buttons, scrolling; standard and Edge with
  `EXPECT_EDITION=edge`) and exits 1 on a failure, instead of only printing it.
- `tools/layout-check.js` measures at 1366x640.
- `tools/theme-check.js` reads the gateway from `GATEWAY_URL`.
- `tools/layout-check.js` and `tools/theme-check.js` no longer need `IGNITION_TOOLKIT` when `playwright` resolves
  from where node looks; the toolkit is the fallback.
- New: `tools/delete-project.js` (deletes a project through the gateway's web UI) and `tools/reset-trial.js` (presses
  Reset Trial on the Licensing page).

### Tests and docs

- An automated test for every action (`docs/TESTING.md`), run on throwaway gateways through a test-only WebDev probe
  (`tests/probe/`) that never ships in a zip, plus break-checks showing each test fails when its behaviour is broken.
- The parity test compares over a frozen window end, and the Alarm Status Acknowledge test waits for the table's own
  rows to be the active, unacknowledged alarms before it picks one (it could pick the earlier cleared and acknowledged
  row of the same alarm, whose selection the refresh then dropped).
- The layout assertions wait for the page to settle (`settled` in `tests/lib/gw.js`: every component's box and
  scroll size the same four times in a row, 250 ms apart) instead of measuring at once or after a fixed 2.5 s or
  1.2 s. The theme picker test measured just after a reload, while the sidebar was still growing to its height, and
  failed about half the time on a gateway with 38 px rows. The other layout checks made straight after a navigation,
  a rail toggle or a site switch (rail toggle, People & Shifts, Demo Control on both sites, Setup, and Setup and
  Analytics on Edge) settle first too.
- A parity test raises an alarm and acknowledges another after the frozen end, and requires both answers to leave
  them out (the end was reported but nothing showed it was used), and requires the first fault's own row in both
  never-acknowledged lists. The probe has a read-only `events` query for it.
- `tests/lib/load.sh` imports the demo and the probe once each; a failed import ends the load with a non-zero exit.
  Only the probe, when it is listed but its WebDev resource never answers, is imported over once more.
- `docs/WHAT-SETUP-DOES.md` says rosters and schedules are written through `system.config`, with no file and no
  rescan.
- `docs/TESTING.md`'s throwaway-gateway recipe starts the standard gateway with `IGNITION_EDITION=standard`; without
  it the stock 8.3.11 image stops at commissioning.
