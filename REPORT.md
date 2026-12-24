# Report: real tests for the uncovered actions (branch `cloud/gas-562`)

Unattended run against a throwaway Ignition 8.3.11 gateway (stock image, trial
mode, started with Docker in the sandbox). The work is on `cloud/gas-562`, one
commit on top of `main`; nothing was pushed to `main`, no tag, no release, no PR.

## What was done

- Wrote tests for every action `docs/TESTING.md` listed as uncovered or partly
  covered: Setup (every Create button, and the one button, from a blank
  gateway), Pick a scenario, Reset plant, Switch site, Acknowledge (Acknowledge
  all, and Acknowledge on the Alarm Status table), every admin command, and the
  Edge build as far as it can be checked without an Edge gateway.
- Page tests click the real page with Playwright at 1366x640 and read the result
  from the gateway through a **probe** (`tests/probe/`, a separate WebDev
  project that only uses `system.*`): config resources, tag values, alarm state,
  journal rows. Route tests call the admin endpoint and check the same way.
  Nothing asserts a value the test set.
- Rewrote `docs/TESTING.md` in the gate's format: `## Action inventory` with
  `| Action | Surface | Test | Suite |` (41 rows, every action the old doc listed is
  still there; the ones with no test say `uncovered` and why) and `## Suites`
  with `| Suite | Command |`.
- Fixed four real bugs the tests found (below), each with its test.
- Loaded the project the way the repo's tools do: `package.sh` dev zip, then
  `tools/import-project.js` (`tests/lib/load.sh`). The admin password was
  generated, lives in the container's environment, was read into a shell
  variable per command and handed to the importer through a pipe. It is in no
  file and was never printed.

## Results

Every suite, three runs in a row, on the final commit (nothing skipped, no
retries, no expected failures):

| Suite | Command | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | --- | --- |
| unit | `python3 -m unittest discover -s tests` | 18/18 | 18/18 | 18/18 |
| setup | `node --test tests/setup.spec.js` | 10/10 | 10/10 | 10/10 |
| plant | `node --test tests/plant.spec.js` | 12/12 | 12/12 | 12/12 |
| admin | `node --test tests/admin.spec.js` | 19/19 | 19/19 | 19/19 |
| edge | `node --test tests/edge.spec.js` | 7/7 | 7/7 | 7/7 |

That is 66 tests, 198 passing runs, 0 failures. The three runs finished inside
the gateway's first two hours, so the trial lapse was not reached or reset.

An earlier three-run pass was not clean and is why two bugs were found: the
admin suite failed once in its first run (a user was not created, bug 2) and the
Edge suite failed once under load (a test compared two files that carry the
build's timestamp, a bug in the test, fixed: `tests/edge.spec.js` now compares
resource files without their timestamp). Both were chased, not re-run until
green; the user-creation one was re-run 60 times on the fixed code (about 420
users created, no failure).

- Lint: `tool-standards/gate/lint-gate.sh .` printed
  `lint-gate: pass - 0 new, 0 baseline, 2 excepted, 0 warnings`.
  `lint-baseline.json` is untouched. (The first run had one warning, a comment block
  over three lines in my change; I shortened it. Same for the roster comment.)
- `node tools/layout-check.js` on the final project: "no element overflows by
  1..4px", both sidebar states, all nine screens. No view changed in this work, and
  `tests/setup.spec.js` and `tests/plant.spec.js` also assert there is no page scroll
  and no inner scroll bar on Setup and Demo Control at 1366x640.
- `tests/lib/matches-repo.sh`: "gateway copy matches the repo build (87 files)" after
  the break-checks and at the end.
- Containers stopped and removed (`docker ps -a` is empty). The Docker daemon, which
  I started because none was running, was stopped last.

## Break-checks

Each was made to fail on the gateway's copy of the project (Edge ones in the
working tree), watched to fail, restored, the gateway's copy checked
byte-for-byte against what it was before, and the test re-run to pass.
52 checks on the gateway/working tree plus the unit break; none unproven.
The list is also in `docs/TESTING.md`.

| Break | First test to fail |
| --- | --- |
| Setup: tag provider created with the reference store ON | Create on Tag provider makes the provider with the reference store off |
| Setup: plant tags written for only three areas | Create on Plant tags writes 122 tags and 76 alarms into the provider |
| Setup: journal tables never created | Create on Journal tables makes alarm_events and alarm_event_data |
| Setup: journal profile writes to the wrong datasource | Create on Alarm journal profile makes a profile writing to the demo database |
| Setup: history rebuilt over 7 days, not 30 | Create on 30 days of history writes exactly the rows it reports, spread over 30 days |
| Setup: database connection points at another file | Create on Database connection makes the SQLite connection |
| Setup: rosters written as files and scanned (the original behaviour) | Create on Shift schedules makes the schedules, the seven people and the three rosters |
| Setup: the one button skips the tag provider | Set up this gateway creates everything, and pressing it again changes nothing |
| Plant: scenario tags swapped between the sites | each scenario button writes that scenario to its own site and nowhere else |
| Plant: Storm button selects None | each scenario button writes that scenario to its own site and nowhere else |
| Plant: Pump trips scenario no longer trips pump 1 | Pump trips: both pumps fault and their Motor Fault alarms go active and unacknowledged |
| Plant: Case packer jam scenario no longer jams the packer | Case packer jam: the packer jams, the line stops and its alarms are raised |
| Plant: PLC comms loss no longer raises the SCADA comms fault | PLC comms loss: both sites flag a comms fault, and both Diagnostic alarms go active |
| Plant: Storm no longer raises turbidity | Storm: raw turbidity climbs well above normal |
| Plant: chlorine failure no longer starves the dose | Chlorine dose pump failure: the residual decays until the Critical compliance alarm is active |
| Plant: Reset plant leaves pump 1 faulted | after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear |
| Plant: Reset plant button does nothing | after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear |
| Plant: the Manufacturing button selects Water | switching site rescopes the header, the sidebar counts, the scenario list and every screen |
| Plant: the Alarm Status filter ignores the site | switching site rescopes the header, the sidebar counts, the scenario list and every screen |
| Plant: Acknowledge all acknowledges only the first alarm | Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement |
| Plant: the Acknowledge all button does nothing | Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement |
| Plant: the Alarm Status table is given a filter that matches nothing | Acknowledge on the Alarm Status table acknowledges only the selected alarm |
| Admin: persistence says <unset> for a path that is not a tag | persistence reports each tag its own valuePersistence, <unset> for the provider default |
| Admin: journal analytics count each bundle of a live alarm twice | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live |
| Admin: reset does nothing | reset clears the scenarios and the injected faults |
| Admin: ackall reports 0 and acknowledges nothing | ackall acknowledges every unacknowledged alarm and says how many |
| Admin: analytics ignores the site for the KPIs | analytics: the priority mix, the rate series and the KPI total are the same alarms the journal table holds |
| Admin: fix creates nothing | fix creates one item, in dependency order, and each is what the gateway then holds |
| Admin: setup ignores force | setup creates what is missing and is safe to run twice; force puts edited rosters back |
| Admin: createdb overwrites an existing name | createdb refuses a name that exists and makes a new SQLite connection under another |
| Admin: db does not save the name | db reads the connection the demo uses and sets it; check follows |
| Admin: backfill ignores days | backfill rewrites the demo history: the rows it reports are the rows in the table, over the days asked |
| Admin: status drops a tag | no cmd is status; status reports the water tags and the alarm roll-up from the live gateway |
| Admin: journal reports a count of 0 | journal reads the events back through the profile: the count is what the journal holds |
| Admin: rosters returns no cards | rosters returns the three rosters with the members the gateway holds, and the seven people |
| Admin: summary counts zero rows | summary counts the demo rows by priority and event type, and the counts add up to the table |
| Admin: unknown commands answer without naming the command | unknown commands are refused by name |
| Admin: scenario does not select the scenario | scenario selects a scenario on its own site; an unknown name selects None |
| Admin: check reports the rosters row ok on an empty gateway | check reports every item and changes nothing |
| Setup: every row reads READY whether or not it is | a blank gateway shows every row MISSING with a Create button |
| Setup: checklist rows are 34 px, not 28 (the list scrolls at 1366x640) | every row is READY and nothing in this screen scrolls at 1366x640 |
| Demo Control: the scenario list needs 420 px, not 256 (the page scrolls at 1366x640) | the Demo Control page fits 1366x640 without scrolling |
| Demo Control: Water scenarios are offered on both sites | the selected site is the one the next scenario press applies to |
| Admin: version reports the wrong build | version names the project and the build |
| Edge: the tag-path substitution is dropped from package.sh | package.sh produces both zips, with the same files |
| Edge: the Edge title is not applied | the two builds differ only by the provider name, and the title and description say Edge |
| Edge: the database connection is renamed along with the provider | what must keep the demo name keeps it: the script package, the connection, the journal profile |
| Edge: PROVIDER is left as AlarmDemo | package.sh produces both zips, with the same files |
| Edge: a view is missing from the repo that the generator writes | every view in the repo is in both zips, and no stale one is |
| Edge: a tag path in the views names a tag that is not in the tree | every literal tag path in the Edge build is a tag in the tree Setup writes, under the edge provider |
| Edge: package.sh makes no Edge zip | package.sh produces both zips, with the same files |
| Admin: fix on an item with no fix says nothing is wrong | fix refuses an item that cannot be created and one that does not exist |
| Setup: a demo user's password is not redrawn when it has a run of four (`roster/code.py`, run under CPython) | test_a_draw_with_four_in_a_row_is_redrawn, test_the_password_has_no_run_of_four_whatever_is_drawn |

## Bugs fixed

1. **Setup: On-call rosters row stayed MISSING after Create** (`roster/code.py`,
   `ensureRosters`). The rosters were written as files and registered by a scan
   after the script returned, so the page's re-check ran first. Now
   `system.config.create`/`replace`, which register before they return. Test:
   `tests/setup.spec.js` "Create on Shift schedules ...". Break-check: put the old
   code back, the test fails.
2. **Setup left a person out about one run in twenty** (`roster/code.py`,
   `_addPerson`). The demo users' random UUID password is refused by the default
   user source when it has four of one character in a row (about 1 in 140 per
   user). Found as a flake of the admin suite (`user dwilson rejected: Too many
   repeated characters in succession`). The password is redrawn. Test:
   `tests/test_roster_password.py` (deterministic, under CPython).
3. **No-database analytics counted acknowledgements twice** (`journalq/code.py`,
   `_events`). A live alarm's later journal events repeat the earlier bundles, so
   the journal path counted each ack and clear two or three times: "unacknowledged"
   went to -29% and `?cmd=parity` answered `ok:false` on any gateway with live
   alarms. This is the path an Edge gateway runs, so Edge's KPI tile would have
   shown it. Each bundle is counted once. Test: `tests/admin.spec.js` "parity: ...".
4. **`?cmd=persistence` called a missing tag `<unset>`** (admin `doGet.py`). That
   reads as "provider default"; it now returns `no such tag: <path>`. Test:
   `tests/admin.spec.js` "persistence reports ...".

## Findings not fixed

- `project/ignition/script-python/AlarmDemo/roster/code.py:142` `_writeRoster`, used
  by `addMember` (line 441) and `removeMember` (line 451): the Notifications
  screen's roster edit still writes a file and asks for a scan, the pattern that
  bug 1 fixed in Setup. A re-read straight after an edit may show the old members
  for a moment. Not clicked by any test (uncovered in `docs/TESTING.md`). Fix: use
  `system.config.replace` with the resource's signature, as `ensureRosters` does.
- `package.sh:178-179` needs `modules/package-project.sh` from a workspace that is
  not in the repo, so the repo's own build cannot run from a clone. I wrote
  `tests/lib/package-project.sh`, a stand-in that implements only what
  `package.sh` uses and skips the readme/a11y/lint gates the real library runs.
  Fix: vendor the library, or have `package.sh` say how to get it.
- `package.sh:122` and `:127`: the `prov:AlarmDemo:` substitution and its proof
  match nothing; no file holds that literal (the source filters are built from
  `PROVIDER` at run time). Harmless, but it reads as protection that is not there.
- `tools/verify-setup.js:29`, `tools/theme-check.js:81`, `tools/shoot-page.js:15`,
  `tools/commission.js:39`: `waitUntil: 'networkidle'`. On 8.3.11 the gateway home
  page never goes idle, which broke `import-project.js` and `dismiss-quickstart.js`
  (fixed). I did not run these four against a gateway; `layout-check.js` (also
  `networkidle`) passed on Perspective pages. Fix: wait for `load` and then for the
  element the tool needs.
- Re-importing with Allow Overwrite does **not** replace a project file that was
  edited on disk and not scanned: the gateway kept my hand-edited copy and the
  import reported success. That is how a stale project passes a test for the wrong
  reason (the point `DEVELOPING.md` already makes about `?cmd=version`).
  `tests/lib/matches-repo.sh` compares the gateway's copy to the repo to catch it.
- Docs: README/REFERENCE say "122 tags". The provider holds 138 tag nodes: the 122
  plant tags in nine areas and the 16 `Live` values the timer publishes.
  `tests/setup.spec.js` asserts 122 + 16 and 76 alarms.
- The simulation breaks down at random (a machine fault about every few minutes,
  `sim/code.py`, `simmfg/code.py`), and some alarms (a residual drifting past its
  limit) come and go on their own. The tests are written for that: "quiet" means
  nothing waiting to be acknowledged, counts are compared with the alarm system at
  the same moment, never a fixed number.

## What could not be verified, and why

- Anything on Ignition Edge: no Edge gateway. Not checked by any test: that Edge
  accepts the Edge project, that the Edge-only Setup row switches the visualization
  module, that Edge's own provider is called `edge`, that its journal is the LOCAL
  one read by `AlarmDemo.journalq`, that there is no database module, the session
  limit. `tests/edge.spec.js` proves the build: the rename is complete, nothing
  that must keep the demo name was renamed, the two zips differ in nothing else,
  every literal tag path is in the tree Setup writes. `AlarmDemo.journalq` was run
  on a standard gateway through `?cmd=parity` (its arithmetic, not Edge). Running
  the Edge zip as a second project on the standard gateway (provider `edge`) would
  add run-time evidence; I did not do it.
- What the Journal, Metrics, Analytics, Notifications and People & Shifts screens show (only
  their scrolling is measured, and the Analytics numbers through the route).
- Themes (no test picks one; `tools/theme-check.js` was not run: no custom themes
  on the throwaway gateway).
- `tools/check-gateway-writes.js` (five minutes of disk writes) was not run.
- The shared packaging library's readme and a11y gates (not in the repo).

## Decisions

- No question could be asked, so: probe project instead of reading state through
  the demo's own routes (a bug in the demo cannot hide from its own report);
  setup tests start from a gateway the probe wipes, so they test a real blank
  install; scenario and acknowledge tests set their conditions with the probe, not
  with the buttons under test.
- `package.sh` cannot run here, so `tests/lib/package-project.sh` stands in, and the
  Edge spec builds with the real `package.sh` through it.
- Tests use `node:test` with the `playwright` library already on the machine, so no
  new dependency or `package.json`. Suites run one at a time: they share a gateway.
- Waits poll a gateway state with a stated deadline (`until(...)`); nothing re-runs a
  failed assertion. The longest are the chlorine scenario (120 s for the "about a
  minute" decay) and the 180 s for the whole Setup.
- The break-checks edit the gateway's project folder and ask for a project scan
  through the probe, because the gateway does not watch files and an overwrite
  import keeps a hand-edited file (see findings).
- Commit trailer: only `Co-Authored-By`; no session line or link anywhere.
- Left alone on purpose: README (word cap), `lint-baseline.json`, the views (none
  needed to change).


---

# Round 2 (review of `dcd185c`; branch `cloud/gas-562`, now at `89f3d6b`)

Ordinary pushes to the same branch; nothing else touched. Each item of the review, in its order:

1. **Probe closed.** `tests/probe` answers only to a token the test run generates (`PROBE_TOKEN`, sent in the
   `X-Probe-Token` header, armed once by `tests/lib/load.sh`, held in gateway memory only; never in a file, a URL or a
   log). `write` is limited to `[AlarmDemo]` and `[edge]` tags, `wipe` needs `confirm=wipe-the-demo`, deletes only the
   demo's own named resources and refuses a gateway that also holds another tag provider or database connection, the
   other set-up commands accept only the demo's own names. `tests/lib/unload.sh` disarms it, deletes the project
   (`tools/delete-project.js`, through the Projects page) and requires the probe URL to answer 404; it printed
   `unload.sh: the probe is gone (HTTP 404)`. `docs/TESTING.md` says in a box at the top that it is test-only and must
   never be loaded on a real or shared gateway. I checked: no token, a wrong token, and a write to `[default]` are all
   refused.
2. **Gate format.** The Suites table has no placeholders and no `-` suite; every command runs as written through
   `bash -c` (that is how I ran them) and takes the gateway from documented variables (`GATEWAY_URL`, `EDGE_URL`,
   `PROBE_TOKEN`, `IGN_ADMIN_PASSWORD`, `IGN_CONTAINER`, `IGN_EDGE_CONTAINER`). I could not run `test-mark.sh` (not in
   the checkout), so "as written" means those `bash -c` runs, not the gate's own.
3. **No row is uncovered.** 62 inventory rows, none marked uncovered. New page tests (`tests/screens.spec.js`, 18
   tests) for the sidebar links and rail, Journal and Analytics windows, Analytics and Alarm Status Area selectors,
   priority colour, People shift buttons (Day/Arvo/Night/Always), the Escalation rules popup (from both screens),
   Notifications roster add/remove and routing, Overview, Alarm Metrics, Shelve, the theme picker and every screen at
   1366x640. Setup's Re-check, Use this one (a second connection is made, the button pressed, the settings file and the
   rows checked), Reset rosters and shifts and Rebuild are pressed in `tests/setup.spec.js` (now 14 tests).
   **Edge install: it worked.** The stock image with `IGNITION_EDITION=edge` in trial takes the Edge zip as
   `docs/EDGE.md` describes (`tests/lib/load-edge.sh`), and `tests/edge-gateway.spec.js` (7 tests) runs the install step,
   Setup, a scenario, Analytics, Acknowledge all, Notifications and Reset on it. Two things differ from a standard
   gateway: Edge refuses a second project ("Invalid project for this platform edition"), so the probe goes inside the one
   Edge project as a WebDev resource; and it caps sessions, so the spec uses one session and waits for a free one.
4. **Covered-but-not rows.** Pick a theme is `tests/screens.spec.js` "picking a theme restyles the session, shows in the
   picker and survives a reload" (page background lightness changes, picker text, same after `page.reload()`; the theme
   did survive the reload, no bug); `theme-check.js` stays as its own row (the CSS contract). `tools/verify-setup.js` now
   asserts: rows on screen and absent, none clipped, buttons, no scroll bar, exit 1 on any FAIL, for standard and Edge.
5. `plant.spec.js`: the acknowledge check reads every alarm (`allAlarms`, no open filter), so an alarm that clears no
   longer breaks it; Normal operation is pressed with Storm and Line jam running.
6. `admin.spec.js` ackall: two held faults, wait for exactly two unacknowledged, require `acknowledged` equal to the
   count read just before the call, zero left, and a second call answering 0.
7. `tests/test_roster_password.py` runs alone (`python3 -m unittest tests/test_roster_password.py`).
8. `ensureSchedules` and `_writeRoster` (so also Notifications' add/remove) use `system.config.create/replace`
   (`_putResource`); the file-writing helpers are gone. Test: the schedules' shift times are read back, the rosters row
   must read READY within 8 s (it had 30), and the Notifications add/remove test reads the gateway's roster resource.
   My round-1 finding about `_writeRoster` is therefore fixed.

## Results (final commit)

Each suite command from `docs/TESTING.md`, three runs in a row, on throwaway gateways (stock 8.3.11 image, trial; one
standard, one `IGNITION_EDITION=edge`), trial reset between runs with `tools/reset-trial.js`:

| Suite | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | --- |
| unit | 18/18 | 18/18 | 18/18 |
| setup | 14/14 | 14/14 | 14/14 |
| plant | 12/12 | 12/12 | 12/12 |
| admin | 19/19 | 19/19 | 19/19 |
| screens | 18/18 | 18/18 | 18/18 |
| edge | 7/7 | 7/7 | 7/7 |
| edge-gateway | 7/7 | 7/7 | 7/7 |
| verify-setup | pass | pass | pass |
| verify-setup-edge | pass | pass | pass |
| writes (2 min each) | PASS | PASS | PASS |
| theme (every theme) | pass | pass | pass |
| layout (1366x640) | pass | pass | pass |
| import | ok | ok | ok |

Then `unload` (once, last): probe deleted, URL 404. Lint: `tool-standards/gate/lint-gate.sh .` printed
`lint-gate: pass - 0 new, 0 baseline, 2 excepted, 0 warnings`.

**The first full pass was not clean, and I did not re-run it until it was.** Causes, all chased:
- **Trial lapse.** Late in that pass everything returned `402 Trial Expired`; a container restart does not reset the
  two hours. `tools/reset-trial.js` (Reset Trial on the Licensing page) is now run before each suite. The
  failures that came before the lapse were not that:
- **parity** (admin, 2 of 3 runs): the SQL and journal analytics were read while an acknowledgement was in the journal
  but not yet in the table (store-and-forward). The test now waits for the acknowledgement rows, then compares. A
  2-second settle remains after that wait; I could not make it event-driven.
- **Reset plant** (plant, 1 of 3): the test injected a pump fault once, and the plant clears faults on its own; it is
  re-injected on every pass now.
- **Notifications routing** (screens, 2 of 3): the test counted the word "Operations" on the page; it now reads the
  row of each alarm. I could not reproduce the failure in isolation (0 of 8), so this is a fix to a fragile check,
  not a proven cause; it passed 3 of 3 afterwards, and 2 of 2 full-suite runs before the final pass.
- **verify-setup-edge** asserted rows absent that Edge shows (with Edge's explanation); it now asserts the real shape.
- **import** suite: `import-project.js` had no default gateway when the login comes from the environment.

## Break-checks

`docs/TESTING.md` lists all 83 (rows added this round: 31 for the new screens, Setup buttons, Edge gateway and
`verify-setup`, plus the five Edge-build checks re-run on the final tree). Each broke the gateway's copy (or `package.sh`),
failed the covering test, was restored byte-identical and passed again; none unproven. A few needed a second run because
the first rerun hit a project that was still reloading, or the Edge session cap; the harness now waits 10 s after a
scan. Two I interrupted by hand once and restored from a fresh build before continuing.

## Bugs found and fixed this round

- **Edge: Acknowledge all acknowledged nothing, and the Notifications routing table was empty** (`demo/code.py:129`,
  `roster/code.py:481`). Both asked the alarm system for provider `"AlarmDemo"`; the Edge build renames `[AlarmDemo]`
  and `prov:AlarmDemo:` but not that string, so on Edge the provider is `edge`. Both now use `AlarmDemo.alarms.PROVIDER`.
  Also `?cmd=journal` defaulted to a profile Edge does not have (it is `EdgeJournal`); it now asks
  `AlarmDemo.edition.journalName()`. Found by `edge-gateway.spec.js`; three break-checks prove it.
- **People & Shifts scrolled by a hairline at 1366x640** (a 181 px content in a 180 px card), invisible to
  `layout-check.js`, which measured at 1600x1000. The people card floor is 299 px (generator `build_views.py` and the
  committed view); `layout-check.js` now measures at 1366x640 and `screens.spec.js` asserts every screen, sidebar open
  and shut. Journal's table and Analytics' never-acknowledged table scroll on purpose (large overflow) and are not
  hairlines.
- **Shelve left alarms shelved** in my own probe (it listed shelved paths as records, not paths), which made later
  tests see missing alarms; fixed in the probe, found by a failing re-run.
- **A test race of mine**: `edge.spec.js` compared build timestamps (round 1), the others above.

## Findings not fixed

- `tests/screens.spec.js` compares the Journal screen's event count with the journal to within 10% (or 6 events): the
  stock table counts events its own way and the window edge moves, so the exact figure is not asserted; the windows'
  labels and the ordering of the counts are.
- `tools/check-gateway-writes.js` is run with `--minutes 2` by the suite (its default is five): a shorter sample.
- `Shelve` is tested with the 5-minute choice only.
- The stock image with `IGNITION_EDITION=edge` is Edge software in a container, not a licensed Edge device; Edge's exact
  session limit, Vision, and a real Edge installer are not tested.
- `test-mark.sh` was not available; see item 2.
- `package.sh` still needs `modules/package-project.sh` from outside the repo (round 1); `tests/lib/package-project.sh`
  stands in.
- Re-importing with Allow Overwrite keeps a project file edited on disk (round 1 finding); `tests/lib/matches-repo.sh`
  and the break harness (which restores byte-identical) work around it.

## Decisions

- The probe's token is armed with a first-call-wins `arm` and held in `system.util.getGlobals()`, so it exists in no
  file on the gateway; a gateway restart disarms it. For my own runs the token was derived from the container's
  password for the session, not stored.
- Edge's probe lives inside the Edge project because Edge allows one project.
- Throwaway containers were stopped and removed (`docker ps -a` empty) and the Docker daemon stopped.

---

# Round 3 (review of `89f3d6b`; branch `cloud/gas-562`, now at `b70c2da`)

Each item, in the reviewer's order. Lint before the push: `lint-gate: pass - 0 new, 0 baseline, 2 excepted, 0 warnings`.

1. **Overview priority colour.** `tests/screens.spec.js` "the Overview has its own Whole row / Priority only switch, and it
   recolours the active-alarm table" clicks the Overview's own buttons and reads the table's class and the computed
   fills (Whole row paints the row; Priority only leaves every cell bare and the chip carries the colour), then checks the
   Alarm Status table follows the same session setting. Break: Priority only selects Whole row on the Overview, test fails.
2. **Escalation row by row.** The popup's five rows are read and each priority's own row compared (notifies, when,
   escalates to, after how long), and the order. Break: the Critical and High escalation targets swapped in
   `roster.ESCALATION`, test fails (both screens).
3. **Rows added:** keyboard activation of the sidebar links and the PlantSim timer (and the probe, `unload-edge`, the
   login precedence). The keyboard test focuses each of the nine links, presses Enter and then Space and checks the page
   and its title; another key does not navigate. Breaks: Space not handled; every key handled. PlantSim points at the
   scenario-effect tests in `plant.spec.js`, the Setup tag test (a tag the timer writes moves) and the write-volume check.
4. **Parity.** The fixed 2 s sleep is gone: the test waits for the acknowledgements, then for two equal readings of the
   journal table's count. That uncovered a real defect, below.
5. **Journal windows.** The count is now held to the journal's rows exactly (`eventrows` in the probe: SQL rows for the
   site and window, Diagnostic excluded because the table's default filters list Low to Critical), for all four windows
   on Water and for Manufacturing; the test then causes events (Line jam) and requires the table to gain exactly the rows
   the journal gained. I dropped my "none are Water's" claim: Water's own events keep arriving, so Water is held to the
   journal exactly instead. Breaks: the table given both sites' areas; 30 days selects 24 hours.
6. **Probe wipe** checks for any project other than the demo, the probe and `Edge`, and the comment says it also removes
   the seven demo users. `tests/probe.spec.js` imports a second project, requires wipe to refuse with it named and
   nothing deleted. Break: remove the project check, test fails.
7. **Probe authentication.** The first-caller `arm` is gone. The WebDev resource requires a logged-in Administrator (HTTP
   Basic) and `PROBE_TOKEN` no longer exists; `tests/probe.spec.js` checks no login and a wrong password give 401. Break:
   `require-auth` false, test fails. Edge: `tests/lib/load-edge.sh` no longer arms anything, and
   `tests/lib/unload-edge.sh` (suite `unload-edge`) removes the probe resource, restarts and requires 404; it printed
   `unload-edge.sh: the probe is gone from Edge (HTTP 404)`.
8. **Stand-in packager.** `docs/TESTING.md` says what it does not cover (the real library's readme/a11y/lint gates, anything
   it would add, filter or rename, its zip layout rules). `tests/edge.spec.js` compares both zips with
   `git ls-files project/`. Breaks: an untracked file under `project/`; a tracked view deleted.
9. **Import precedence.** `--url`, then the credentials file's entry for the gateway name, then the environment; a file with
   no entry no longer shadows the environment login (`--dry-run` prints the resolved gateway and user, never the
   password). `tests/tools.spec.js` (6 tests, suite `tools`). Break: the old condition back, test fails.
10. **`_readRoster`** reads through `system.config`; `_configDir` and the `os` import are gone. The Notifications add/remove
   test reads the demo's own `rosters` route straight after the gateway shows the change, no waiting. Break: the reader
   finds no roster, test fails. Honest limit: the read and the write use the same API, so this proves the reader is used,
   not that the old file read would have been stale.

## Defects the tests found this round

- **Parity differed by a rounding rule.** On a day averaging exactly 67.55 minutes to acknowledge, SQLite's `ROUND` gives
  67.6 and Python's `round` 67.5, so `?cmd=parity` answered `ok:false` (it failed 6 runs in a row on that history, which
  is random per rebuild). `journalq._sqlRound` rounds half up on the decimal digits. `tests/test_journalq_rounding.py`
  tests the function; its second test only checks the daily-ack code uses it, so the unit break-check is weak. The
  end-to-end parity check cannot be made to fail on demand (it needs a history with such a day).
- **`load.sh` raced.** An import made straight after another project's, or after deleting the probe, was sometimes dropped
  while the page said "listed". It now waits for the probe to answer 200, imports once more if it does not, then fails.
- Test fixes: the Overview-page scroll assertions (theme picker, rail toggle) use the hairline check, because the active
  alarms table scrolls on purpose when enough alarms are up (it failed one run in three); the Analytics tiles poll every 30 s
  so that test waits 40 s on a quiet plant; the Journal test starts from a quiet plant.

## Results

Full pass of every suite command, three runs each (`bash -c`), trial reset before each run, on a standard gateway and an
Edge gateway (stock 8.3.11 image, trial): unit 20/20 (with the new rounding test; 18/18 at the time of the pass),
setup 14/14, plant 12/12, admin 19/19, edge 8/8, tools 6/6, probe 4/4, edge-gateway 7/7, verify-setup,
verify-setup-edge, writes, theme, layout and import 3/3, then `unload` and `unload-edge` once: probes gone, 404.
**Screens was 21/21 on two of three runs in that pass and failed once** (the theme test, the scroll assertion above),
so I fixed it and re-ran: 21/21 three times in a row on the final tests, after the `load.sh` fix. Earlier in the round
the admin parity test failed 2 of 3 (the rounding defect) and `import` was still green only after the precedence fix.
The final commit's changes after the full pass were the two assertion lines and `load.sh` plus the rounding test; I did
not repeat all suites a fourth time.

Break-checks: 96 listed in `docs/TESTING.md`, none unproven; the round-3 ones are in `tests/lib/break-round4.sh` and
`break-edge.sh`, and I re-ran the Journal, Analytics, parity, theme and rail-toggle checks after changing those tests.

## Not fixed / limits

- The unit break for rounding is weak (see above); parity cannot be forced to fail on a rounding day.
- `import` in the pass ran without the probe re-import step; the probe is imported by `load.sh`, tested only through the
  other suites.
- The stand-in packager still is not the real library.

# Round 4

Head of `cloud/gas-562` at the end of this round: `095e98f`.
**Uncovered rows in the inventory: 0.** Every action, screen, Setup button, the headless admin commands and the Edge
install have a test; the Designer-style steps are covered by editing project files on the gateway and scanning (Surface
"Files and scan"). The Edge build is checked through a real `IGNITION_EDITION=edge` stock-image gateway; what cannot be
checked is unchanged (no licensed Edge hardware, no real Edge panel client).
**READY FOR RIG GATE: no.** Reason: the final three-in-a-row pass was not repeated on the rebased head for every suite (see
Results), and two tests are still intermittent (listed under Not fixed). Everything else is pushed and green on the runs
given below.

## The six items

1. `tools/import-project.js` now waits (up to 30 s) for the project row with the exact name, logs `listed=true|false` and
   exits 1 if it is not listed. A longer name already listed cannot stand in (tested). `load.sh` checks the demo import
   too, retries once (logged), and imports the probe again if it is listed but silent. A corrupt zip leaves the dialog
   open, which was already exit 1, so that alone cannot prove the new check; the proof is the break "project typed under
   another name" (dialog closes, exact name absent) which fails `tests/import.spec.js`. Limit: an overwrite of an
   already-listed project cannot be proven by the list.
2. Colour tests assert which colour: Critical and High row fills equal the stylesheet/code tints and differ from each
   other; the priority-only cells equal 30 % / 18 % mixes; Overview chips equal the wash variables. Break-checked
   (swapped tint, 10 % cell, Overview 10 %, chip wash swapped).
3. Nav rail toggle by keyboard: Enter shuts it (width under 80), Space opens it (230). Break-checked (handler ignores keys).
4. `load.sh` and `break.sh` pass credentials to curl with `-K` and process substitution; no `-u`, nothing on a command line.
5. The six remaining scenario buttons each have an effect assertion (their own alarm goes active within a stated time).
   Break-checked one by one (effect removed).
6. `docs/TESTING.md`: the two empty break cells are filled, the load.sh scratch directory is removed by a trap.

## Results

- Full pass of every suite, three runs each, before the last fixes: unit 20/20 x3, setup 14/14 x3, admin 19/19 x3, edge 8/8 x3,
  tools 6/6 x3, import-check 3/3 x3, probe 4/4 x3, edge-gateway 7/7 x3, verify-setup x3, verify-setup-edge x3, writes x3,
  theme x3, layout x3, import x3, unload and unload-edge pass. In that pass plant failed once (run 1 of 3) and screens failed
  twice (runs 1 and 3 of 3); both were then fixed (below).
- After the fixes: screens 22/22 x3, plant 18/18 x3 (and a loop of 8 of the Acknowledge tests alone, 8/8), layout x3, the two
  Acknowledge break-checks fail as expected, restore identically and pass again. Unit and admin (19/19) re-run once on the
  rebased head. Import 3/3 x3 after the connection fix.
- Not repeated 3x on the final rebased head: setup, edge, tools, import-check, probe, edge-gateway, verify-setup(s), writes,
  theme, import. Reason: the time given to close the round. The code they cover did not change after their passing runs
  except for the reviewer's script changes pulled in at the rebase (alarms, journalq, roster), which the admin suite and the
  unit tests covered once.
- Lint gate: `lint-gate: pass - 0 new, 0 baseline, 2 excepted, 0 warnings`.
- Break-checks listed in `docs/TESTING.md`: 111, none unproven.

## Bugs found and fixed

- **Nav rail scrolled by 2 px when Ignition's trial strip is shown** (the root view is then 628 px high, the nine rail rows
  need 382 px, the rail had 380). Found by the theme test intermittently. Fix: rail rows 38 px to 36 px in `build_views.py`
  and the view. Limit: the strip appears only on trial gateways and not always, so the original failure cannot be forced;
  the existing screens/layout checks at 1366x640 stay green with the fix (screens 22/22 x3, layout x3).
- **Test client reused dead sockets** after a long wait (`fetch failed` in import-check). The client now sends
  `Connection: close`.
- **Acknowledge-all test** asked for no unacknowledged alarm at all, which new plant alarms can break; it now asks that the
  alarms that were waiting are acknowledged (break-checked twice).
- **Acknowledge on the status table**: a row selection is dropped when the table rebuilds on a new alarm (the plant's own
  filter backwash alarms). The test now waits for the alarm set to hold still for 4 s and for the button to enable before
  clicking (a wait, not a retry).

## Not fixed / limits

- Plant "Low CO2: its own alarm goes active" timed out once at 120 s in one of the five plant runs of a long session
  (it normally takes about 40 s). Not reproduced in the three final plant runs; cause not found (the CO2 drift depends on
  where the plant is when the scenario starts). I did not widen the timeout. Recommended: make the scenario set the starting
  CO2 pressure (a write through the probe before pressing the button is not allowed by the rules, so the product should
  start the scenario from a defined value in `AlarmDemo.demo`).
- Theme picker: the failure seen several times in long runs was traced to the trial strip above; if it recurs, the new page
  diagnostics in the failure message show the heights.
- The 2-hour trial lapse (HTTP 402) makes long unattended runs fail in confusing ways; every harness run resets it first
  (`tools/reset-trial.js`).
- The stand-in packager is still not the external library.
