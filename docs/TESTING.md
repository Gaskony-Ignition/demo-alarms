# Testing

Every action a user or caller can take, the automated test that covers it, and the suite that runs it. "Automated"
means a script that decides pass or fail with no person reading a screenshot. The table was checked against the code:
every button, selector and key handler in the views, every `cmd` of the admin route, the one timer and every Setup row
is in it. "Not covered" below the table says what is left.

The page tests click the real page with Playwright at 1366x640 and then read the result where it landed - config
resources, tag values, alarm state, journal rows - through the **probe** (`tests/probe/`), a WebDev project that uses
the platform's own `system.*` calls and none of the demo's scripts. Route tests call the admin endpoint and check the
same way. A test never asserts a value it set itself.

> **The probe is test-only. Never load it on a real or shared gateway.** It can write tags in the demo's own provider
> and delete everything Setup creates. Its WebDev resource therefore requires a logged-in gateway Administrator (HTTP
> Basic; no token, no first-caller arming), it writes only to `[AlarmDemo]` and `[edge]` tags, deletes only the demo's
> own named resources and users, and refuses to wipe a gateway that also holds another project, tag provider or
> database connection (`tests/probe.spec.js`). `tests/lib/unload.sh` deletes the project and `tests/lib/unload-edge.sh`
> removes it from Edge; each requires the probe's URL to answer 404.

## Action inventory

| Action | Surface | Test | Suite |
| --- | --- | --- | --- |
| Open Setup and read the checklist | Setup screen | `tests/setup.spec.js` "a blank gateway shows every row MISSING with a Create button" and "every row is READY and nothing in this screen scrolls at 1366x640" (both states are checked for scrolling) | setup |
| Download this project: signed out it asks for a sign-in, signed in it gives the file; the row whole and nothing scrolling, sidebar open and shut; no address gives a file to anyone signed out | Setup screen, Sign in / Download | `tests/setup.spec.js` "signed out it asks for a sign-in and gives no file; signed in it gives the project, and the page never scrolls, sidebar open or shut" | setup |
| Download this project: the file is the running build with the licence and notice, every attempt is on record, a browser that claims to be signed in is refused, and the file imports on a blank gateway, sets it up there and is given again | Setup screen, Download | `tools/test-download.js` (the shared test, `tools/download/test-download.js`, with this demo's Setup step), on two fresh gateways of its own | download |
| Download this project on Edge: the same, and the file goes in as the project folder of a blank Edge gateway and sets it up | Setup screen on Edge, Sign in / Download | `tests/edge-download.spec.js`, both tests, on two fresh Edge gateways of its own | edge-download |
| Upgrade from the published release: rosters, shifts, the chosen database connection, the history and the running scenario are still there, and Setup finds nothing to do | Import Project with Allow Overwrite; on Edge, the project folder | `tests/upgrade.spec.js`, run by `tests/lib/upgrade.sh standard` and `tests/lib/upgrade.sh edge` | upgrade, upgrade-edge |
| Open Setup at laptop size: rows, buttons and scroll bars measured and asserted | Setup screen | `tools/verify-setup.js` (exits 1 unless exactly the expected rows are on screen, none clipped, Set up and Rebuild are on screen and nothing scrolls) | verify-setup |
| Open Setup on an Edge gateway: the database rows and buttons are absent | Setup screen on Edge | `tools/verify-setup.js` with `EXPECT_EDITION=edge` (same assertions, Edge's expected rows); also `tests/edge-gateway.spec.js` "the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered" | verify-setup-edge |
| Setup: WebDev module missing or not running | Setup screen, row | `tests/test_setup_webdev.py` | unit |
| Setup: every demo user gets a password the default user source accepts | Setup, People | `tests/test_roster_password.py` "test_a_draw_with_four_in_a_row_is_redrawn", "test_the_password_has_no_run_of_four_whatever_is_drawn" and "test_a_run_of_three_is_kept" | unit |
| Setup: create the tag provider | Setup screen, Create | `tests/setup.spec.js` "Create on Tag provider makes the provider with the reference store off"; the config body is also checked by `tests/test_provider_tuning.py` | setup |
| Setup: write the plant tags | Setup screen, Create | `tests/setup.spec.js` "Create on Plant tags writes 122 tags and 76 alarms into the provider"; the definitions are also checked by `tests/test_provider_tuning.py` | setup |
| Setup: create the database connection | Setup screen, Create | `tests/setup.spec.js` "Create on Database connection makes the SQLite connection" | setup |
| Setup: create the journal tables | Setup screen, Create | `tests/setup.spec.js` "Create on Journal tables makes alarm_events and alarm_event_data" | setup |
| Setup: create the alarm journal profile | Setup screen, Create | `tests/setup.spec.js` "Create on Alarm journal profile makes a profile writing to the demo database" | setup |
| Setup: create the schedules, users and rosters | Setup screen, Create | `tests/setup.spec.js` "Create on Shift schedules makes the schedules, the seven people and the three rosters" (the one button makes all three, each person on their own shift) | setup |
| Setup: create a missing person or roster without moving anyone else's shift or changing another roster | Setup screen, Create on People and On-call rosters, and Set up this gateway | `tests/setup.spec.js` "Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway"; without the Alarm Notification module, `tests/test_setup_shifts.py` | setup, unit |
| Setup: the demo is pointed at another engine's connection | Setup screen, Create on Database connection | `tests/setup.spec.js` "Create on Database connection leaves another engine's connection alone and makes a SQLite one beside it" | setup |
| Setup: write the 30 days of history | Setup screen, Create | `tests/setup.spec.js` "Create on 30 days of history writes exactly the rows it reports, spread over 30 days" | setup |
| Setup: create the database, journal profile and tables, schedules, users, rosters, history in one press | Setup screen, Set up this gateway | `tests/setup.spec.js` "Set up this gateway creates everything, and pressing it again changes nothing" | setup |
| Setup: Re-check | Setup screen, Re-check | `tests/setup.spec.js` "Re-check reads the gateway again: a roster deleted behind the page shows MISSING only after it, and Create brings it back" | setup |
| Setup: Use this one (name an existing connection) | Setup screen, Use this one | `tests/setup.spec.js` "Use this one points the demo at the connection named in the box, and nothing else" | setup |
| Setup: Reset rosters and shifts | Setup screen, Reset rosters and shifts | `tests/setup.spec.js` "Reset rosters and shifts puts the rosters and everyone back on the shifts the demo was designed around" | setup |
| Setup: Rebuild 30-day history | Setup screen, Rebuild | `tests/setup.spec.js` "Rebuild 30-day history replaces the history with 30 days of it and reports the rows it wrote" | setup |
| The PlantSim timer runs both plant simulations every second and publishes the Live values | Gateway timer, `project/ignition/timer/PlantSim` | `tests/plant.spec.js` "each scenario button writes that scenario to its own site and nowhere else" and the scenario-effect tests (Pump trips, Case packer jam, PLC comms loss, Storm, Chlorine dose pump failure) - each effect on the tags is the timer running; `tests/setup.spec.js` "Create on Plant tags writes 122 tags and 76 alarms into the provider" (a tag the timer writes moves); `tools/check-gateway-writes.js` (its write volume) | plant |
| Gateway start or project scan on a provider set up by an earlier version | Gateway timer | `tests/test_provider_tuning.py` (`tuneProvider`, shimmed `system`). `tools/check-gateway-writes.js` reads the same settings on a real gateway, but on a provider this version made, so it does not show the change being made | unit |
| Disk writes and tag persistence stay low | Gateway | `tools/check-gateway-writes.js`: store off, three timer-written tags None, under 5 MiB a minute (run for two minutes by the suite command; the tool's default is five) | writes |
| Pick a demo scenario | Demo Control, scenario buttons | `tests/plant.spec.js` "each scenario button writes that scenario to its own site and nowhere else", plus the effect of Pump trips, Case packer jam, PLC comms loss, Storm and Chlorine dose pump failure on tags and alarms, and "Chattering nuisance alarm: its own alarm goes active", "Filter B blinding: ...", "Chiller failure: ...", "Instrument air loss: ...", "Low CO2: ..." and "Batch over temperature: ..." (each of the other six scenarios raises its own alarm) | plant |
| Reset plant | Demo Control, Reset plant | `tests/plant.spec.js` "after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear" | plant |
| Header: the scenario banner and the priority chips | Header, every screen | `tests/screens.spec.js` "the banner names the running scenario of the selected site, and the chips count its active alarms by priority" | screens |
| Switch site, from any of the nine screens | Header, site buttons | `tests/screens.spec.js` "the site buttons work from all nine screens: the sidebar names the site and the pressed button is lit" | screens |
| Switch site: what it changes | Header, site buttons | `tests/plant.spec.js` "switching site rescopes the header, the sidebar counts, the scenario list and every screen" and "the selected site is the one the next scenario press applies to" | plant |
| Pick a theme | Sidebar, theme picker | `tests/screens.spec.js` "picking a theme restyles the session, shows in the picker and survives a reload" | screens |
| Themes keep the CSS contract the demo needs (colour-scheme, border shorthand) | Every theme on the gateway | `tools/theme-check.js` (a theme that cannot be picked fails it) | theme |
| Open each screen from the sidebar | Sidebar links | `tests/screens.spec.js` "each link opens its screen, and the page title says which" | screens |
| Open each screen from the keyboard (focus a sidebar link, Enter or Space) | Sidebar links, onKeyDown | `tests/screens.spec.js` "each of the nine links takes keyboard focus and opens its screen on Enter, and on Space" and "other keys do not navigate" | screens |
| Collapse and expand the sidebar | Sidebar toggle | `tests/screens.spec.js` "the rail toggle shrinks the sidebar to an icon rail and back" | screens |
| Open each screen from the collapsed rail | Sidebar icons | `tests/screens.spec.js` "the icons of the collapsed rail open their screens too" | screens |
| Collapse and expand the sidebar from the keyboard (brand row, Enter and Space) | Sidebar brand row, onKeyDown | `tests/screens.spec.js` "the rail toggle is a keyboard control: Enter shrinks the sidebar, Space brings it back" | screens |
| Overview: the Intake and Distribution alarm counts, the chlorine residual tile and the active-alarm table, against the alarm system and the tag | Overview screen | `tests/screens.spec.js` "Overview: each area says how many alarms it has, the active-alarm table lists them, and the numbers are the live tags" | screens |
| Alarm Status: show the selected site's alarms only | Alarm Status screen | `tests/plant.spec.js` "switching site rescopes the header, the sidebar counts, the scenario list and every screen" | plant |
| Alarm Status: choose an Area | Alarm Status, Area selector | `tests/screens.spec.js` "the Area selector on Alarm Status shows one area's alarms, and All areas brings the rest back" | screens |
| Alarm Status: Shelve the selected alarm | Alarm Status table, Shelve | `tests/screens.spec.js` "Shelve on the Alarm Status table shelves the selected alarm for the chosen time, on the gateway" | screens |
| Acknowledge alarms: Acknowledge all | Demo Control, Acknowledge all | `tests/plant.spec.js` "Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement" | plant |
| Acknowledge alarms: acknowledge one from the table | Alarm Status table, Acknowledge | `tests/plant.spec.js` "Acknowledge on the Alarm Status table acknowledges only the selected alarm" | plant |
| Priority colour: Whole row and Priority only on Alarm Status and Journal | Alarm Status and Journal switch | `tests/screens.spec.js` "Whole row and Priority only recolour the Alarm Status table and hold on the Journal" (the painted colours of both tables) | screens |
| Priority colour: Whole row and Priority only on the Overview (its own switch) | Overview switch | `tests/screens.spec.js` "the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table" | screens |
| Journal: choose the window (8 hours to 30 days) | Journal screen, window buttons | `tests/screens.spec.js` "each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly" | screens |
| Analytics: choose the window (8 hours to 30 days) | Analytics screen, window buttons | `tests/screens.spec.js` "each Analytics window button recounts the activations over that window, for the selected site" | screens |
| Analytics: choose an Area | Analytics, Area selector | `tests/screens.spec.js` "the Area selector on Analytics recounts the activations for that area alone" | screens |
| Alarm Metrics: read the area cards for the selected site | Alarm Metrics screen | `tests/screens.spec.js` "Alarm Metrics: each area card counts the active and unacknowledged alarms and the priorities, for the selected site" | screens |
| Notifications: each active alarm of the site is listed with its roster (two High alarms; the names on call are not read) | Notifications screen, routing table | `tests/screens.spec.js` "the routing table lists each active alarm of the site with the roster it goes to" | screens |
| Notifications: remove a person from a roster, add one | Notifications screen, x and + on each of the three rosters | `tests/screens.spec.js` "Operations: ...", "Maintenance: ..." and "Management: x removes a person from the roster and + adds one, on the gateway, and no other roster changes" | screens |
| People & Shifts: move a person to Day, Arvo, Night or Always | People & Shifts, shift buttons | `tests/screens.spec.js` "each shift button of each of the seven people puts that person on that Ignition schedule" | screens |
| Open the Escalation rules popup | People & Shifts and Notifications, Escalation rules | `tests/screens.spec.js` "opens from /people with the five priorities and who each notifies, and closes" and "opens from /notifications with the five priorities and who each notifies, and closes" (each priority's own row is read: who it notifies, when, who it escalates to, after how long) | screens |
| Every screen fits 1366x640 with no page scroll and no hairline scroll bar, sidebar open or shut | All nine screens | `tests/screens.spec.js` "none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut"; also `tools/layout-check.js` (run at 1366x640) | layout |
| Admin endpoint: `status` (and no `cmd`), `version`, an unknown `cmd` | `/system/webdev/<project>/admin` | `tests/admin.spec.js` "version names the project and the build", "no cmd is status; status reports the water tags and the alarm roll-up from the live gateway", "unknown commands are refused by name" | admin |
| Admin endpoint: `check` | `/admin?cmd=check` | `tests/admin.spec.js` "check reports every item and changes nothing" | admin |
| Admin endpoint: `setup` (and `force`) | `/admin?cmd=setup` | `tests/admin.spec.js` "setup creates what is missing and is safe to run twice; force puts edited rosters back" | admin |
| Admin endpoint: `fix` | `/admin?cmd=fix&name=` | `tests/admin.spec.js` "fix creates one item, in dependency order, and each is what the gateway then holds" and "fix refuses an item that cannot be created and one that does not exist" | admin |
| Admin endpoint: `persistence` | `/admin?cmd=persistence` | `tests/admin.spec.js` "persistence reports each tag its own valuePersistence, <unset> for the provider default" (a path that is not a tag fails the command, `no such tag`) | admin |
| Admin endpoint: `db` and `createdb` | `/admin?cmd=db`, `?cmd=createdb` | `tests/admin.spec.js` "db reads the connection the demo uses and sets it; check follows" and "createdb refuses a name that exists and makes a new SQLite connection under another" | admin |
| Admin endpoint: `scenario`, `reset`, `ackall` | `/admin?cmd=scenario`, `?cmd=reset`, `?cmd=ackall` | `tests/admin.spec.js` "scenario selects a scenario on its own site; an unknown name selects None", "reset clears the scenarios and the injected faults", "ackall acknowledges every unacknowledged alarm, says exactly how many, and leaves none" | admin |
| Admin endpoint: `backfill` and `summary` | `/admin?cmd=backfill`, `?cmd=summary` | `tests/admin.spec.js` "backfill rewrites the demo history: the rows it reports are the rows in the table, over the days asked" and "summary counts the demo rows by priority and event type, and the counts add up to the table" | admin |
| Admin endpoint: `analytics` and `parity` | `/admin?cmd=analytics`, `?cmd=parity` | `tests/admin.spec.js` "analytics: the priority mix, the rate series and the KPI total are the same alarms the journal table holds", "parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live" and "parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers" | admin |
| Admin endpoint: `rosters` and `journal` | `/admin?cmd=rosters`, `?cmd=journal` | `tests/admin.spec.js` "rosters returns the three rosters with the members the gateway holds, and the seven people" and "journal reads the events back through the profile: the count is what the journal holds" | admin |
| Import the project zip on a blank gateway | Config, Projects, Import Project | `tools/import-project.js` (exits 1 unless the project is then in the Projects list under exactly its name, so a dropped import fails; an overwrite of a project already listed cannot be told apart by the list); every suite is then run on what it imported, and `tests/lib/load.sh` is how: it imports the demo once, and a failed import ends the load non-zero | import |
| The import tool fails when the import did not happen | `tools/import-project.js` | `tests/import.spec.js` "a good zip imports, the tool says so and exits 0, and the project is on the gateway", "a corrupt zip is not an import: the tool exits non-zero and nothing is on the gateway" and "a longer name already listed does not stand in for the one imported (exact match)" | import-check |
| Import: where the gateway and login come from (flag, credentials file, environment) | `tools/import-project.js` | `tests/tools.spec.js` "a credentials file with no entry for the gateway does not shadow the environment login" and the other five tests there | tools |
| The test probe answers only the administrator, writes only the demo providers, wipes only a gateway that holds nothing else | Probe (test-only) | `tests/probe.spec.js` "it answers nobody without the administrator login", "it writes only the demo's own providers", "wipe needs its confirmation" and "wipe refuses, and nothing the demo has is deleted" | probe |
| Take the test probe off a standard gateway | Config, Projects | `tests/lib/unload.sh` (deletes the project with `tools/delete-project.js`, requires its URL to answer 404) | unload |
| Take the test probe off an Edge gateway | Ignition Edge project folder | `tests/lib/unload-edge.sh` (removes the probe resource, restarts, requires 404) | unload-edge |
| Build both zips with `package.sh`; the stand-in packager ships exactly the tracked files | `package.sh` | `tests/edge.spec.js` "the stand-in packager ships exactly the files git tracks under project/", `tests/edge.spec.js` "package.sh produces both zips, with the same files" and "every view in the repo is in both zips, and no stale one is" | edge |
| Edge build: the provider is renamed everywhere and nothing else changes | `package.sh` Edge zip | `tests/edge.spec.js` "no tag path or alarm source filter still names the AlarmDemo provider", "PROVIDER is edge in the Edge build and AlarmDemo in the standard one", "what must keep the demo name keeps it: the script package, the connection, the journal profile", "the two builds differ only by the provider name, and the title and description say Edge", "every literal tag path in the Edge build is a tag in the tree Setup writes, under the edge provider" | edge |
| Edge install: unzip the Edge build over Edge's project folder and run the install step | Ignition Edge (stock image, IGNITION_EDITION=edge, trial) | `tests/edge-gateway.spec.js` "the install step on Edge (the admin route, since no session opens until Perspective is on) sets everything up"; the install itself is `tests/lib/load-edge.sh` | edge-gateway |
| Edge: pick a scenario and see its alarms in Edge's own journal | Ignition Edge, Demo Control | `tests/edge-gateway.spec.js` "Pick a scenario: Pump trips faults the pumps and the alarms are in Edge's own journal" | edge-gateway |
| Edge: Analytics reads the journal directly | Ignition Edge, Analytics | `tests/edge-gateway.spec.js` "Analytics reads the journal directly: its total is the activations the journal holds, for the selected site" | edge-gateway |
| Edge: Acknowledge all | Ignition Edge, Demo Control | `tests/edge-gateway.spec.js` "Acknowledge all acknowledges on Edge and the acknowledgements are in its journal" | edge-gateway |
| Edge: Alarm Status, Journal and Alarm Metrics read Edge's provider and journal | Ignition Edge, those screens | `tests/edge-gateway.spec.js` "Alarm Status and the Journal list the pump faults on Edge, and Alarm Metrics counts them" | edge-gateway |
| Edge: a shift button, a roster x, Set up this gateway and Reset rosters and shifts | Ignition Edge, People & Shifts, Notifications, Setup | `tests/edge-gateway.spec.js` "a shift button, a roster x and Reset rosters and shifts work on Edge" | edge-gateway |
| Edge: Notifications lists the active alarms, and the `journal` route | Ignition Edge, Notifications, `/admin?cmd=journal` | `tests/edge-gateway.spec.js` "Notifications routes the alarms that are active on Edge, and the journal route reads Edge's own journal" | edge-gateway |
| Edge: Reset plant | Ignition Edge, Demo Control | `tests/edge-gateway.spec.js` "Reset plant on Edge returns the plant to normal" | edge-gateway |

### Not covered

- **What the stock tables do by themselves**: sorting, column filters, the Alarm Status table's own search and date
  filter, and the Journal table's detail popup are Ignition's. Acknowledge and Shelve are tested because the demo's story uses them.
- **The Analytics charts and tables** other than the total: the figures behind them are checked through the `analytics`
  and `parity` routes, not read off the screen.
- **On Edge**: picking a theme, the priority-colour switch, Shelve, the Area selectors and the sidebar keys are tested on
  the standard build only. They carry no provider name, which is all the two builds differ by.
- **The developer's scripts** `deploy.sh`, `tools/deploy-fresh.sh`, `tools/commission.js`, `tools/shoot-page.js` and
  `tools/reset-trial.js` have no test of their own.

## Suites

| Suite | Command |
| --- | --- |
| unit | `python3 -m unittest discover -s tests` |
| setup | `node --test tests/setup.spec.js` |
| plant | `node --test tests/plant.spec.js` |
| admin | `node --test tests/admin.spec.js` |
| screens | `node --test tests/screens.spec.js` |
| edge | `node --test tests/edge.spec.js` |
| tools | `node --test tests/tools.spec.js` |
| import-check | `node --test tests/import.spec.js` |
| probe | `node --test tests/probe.spec.js` |
| edge-gateway | `tests/lib/load-edge.sh && GATEWAY_URL="${EDGE_URL:-http://localhost:8089}" DEMO_PROJECT=Edge DEMO_PROVIDER=edge DEMO_JOURNAL=EdgeJournal PROBE_PROJECT=Edge node --test tests/edge-gateway.spec.js` |
| verify-setup | `node tools/verify-setup.js "${GATEWAY_URL:-http://localhost:8088}" AlarmDemo` |
| verify-setup-edge | `EXPECT_EDITION=edge node tools/verify-setup.js "${EDGE_URL:-http://localhost:8089}" Edge` |
| writes | `node tools/check-gateway-writes.js --container "$IGN_CONTAINER" --gateway-url "${GATEWAY_URL:-http://localhost:8088}" --minutes 2` |
| theme | `node tools/theme-check.js --gateway "${GATEWAY_URL:-http://localhost:8088}"` |
| layout | `node tools/layout-check.js --url "${GATEWAY_URL:-http://localhost:8088}"` |
| download | `tests/lib/download.sh` |
| edge-download | `node --test tests/edge-download.spec.js` |
| upgrade | `tests/lib/upgrade.sh standard` |
| upgrade-edge | `tests/lib/upgrade.sh edge` |
| import | `node tools/import-project.js --gateway local --zip "$(tests/lib/build.sh)/dist/Alarm_Demo.zip" --name AlarmDemo --overwrite` |
| unload | `tests/lib/unload.sh` |
| unload-edge | `tests/lib/unload-edge.sh` |

Each command runs as written from the repo root with `bash`; the gateway comes from the environment:

| Variable | Used for | Default |
| --- | --- | --- |
| `GATEWAY_URL` | the standard gateway | `http://localhost:8088` |
| `EDGE_URL` | the Edge gateway | `http://localhost:8089` |
| `IGN_ADMIN_PASSWORD`, `IGN_ADMIN_USER` | the gateway's Administrator login: the probe requires it (HTTP Basic), and `import`, `unload`, `tools/reset-trial.js` and `tests/lib/load.sh` log in with it. Never write it to a file or print it | user `admin`; password required by every gateway suite |
| `IGN_CONTAINER` | the standard gateway's container, for `writes` (it reads `/proc` and the provider's config) | required by `writes` |
| `IGN_EDGE_CONTAINER` | the Edge gateway's container, for `tests/lib/load-edge.sh` | required by `edge-gateway` |
| `PLAYWRIGHT` | a playwright install, if `require('playwright')` does not resolve | optional |

A gateway in trial mode lapses after two hours and then answers `402 Trial Expired` to Perspective and WebDev, which looks
like random failures. Run `node tools/reset-trial.js` (it presses Reset Trial on the Licensing page; login from
`GATEWAY_URL` and `IGN_ADMIN_PASSWORD`) before a suite, on each gateway; a restart does not reset it.

Run order: `import` (or `tests/lib/load.sh`, which builds with `package.sh` and imports the demo and the probe) first,
`unload` and `unload-edge` last. `unit` and `edge` need no gateway; `edge` builds both zips with the repo's own `package.sh`.

`download`, `edge-download`, `upgrade` and `upgrade-edge` bring up their own gateways with `tests/lib/rig.sh` and remove
them; they need Docker and nothing else in the environment. The upgrade suites fetch the published zips from this repo's
releases once (`tests/lib/published.sh`; `PUBLISHED_DIR` names a folder that has them). Each takes the zip under test as
an argument (`EDGE_ZIP` for `edge-download`), so a release build can be put through them.

Each other suite has its gateway to itself while it runs; give two suites two gateways and they can run at the same time.

## Running them on throwaway gateways

```bash
export IGN_ADMIN_PASSWORD=$(openssl rand -hex 12)
docker run -d --name ign-test -p 8088:8088 -e ACCEPT_IGNITION_EULA=Y -e GATEWAY_ADMIN_USERNAME=admin \
  -e GATEWAY_ADMIN_PASSWORD="$IGN_ADMIN_PASSWORD" -e IGNITION_EDITION=standard inductiveautomation/ignition:8.3.11 -m 1024 -- -Dignition.python3.autodownload=false
docker run -d --name ign-edge -p 8089:8088 -e ACCEPT_IGNITION_EULA=Y -e GATEWAY_ADMIN_USERNAME=admin \
  -e GATEWAY_ADMIN_PASSWORD="$IGN_ADMIN_PASSWORD" -e IGNITION_EDITION=edge inductiveautomation/ignition:8.3.11 -m 1024 -- -Dignition.python3.autodownload=false
export IGN_CONTAINER=ign-test IGN_EDGE_CONTAINER=ign-edge
tests/lib/load.sh      # package.sh dev zip + the probe, imported with tools/import-project.js
# ...the commands in the Suites table, each from the repo root; the gateways run in trial mode (two hours)
tests/lib/unload.sh && tests/lib/unload-edge.sh    # last: the probes are gone and their URLs answer 404
```

`tests/lib/build.sh` runs the repo's own `package.sh` from a scratch workspace, with `tests/lib/package-project.sh`
standing in for the shared packaging library that `package.sh` expects above the repo (it does not run that library's
readme, a11y and lint gates). **What the stand-in does not cover:** the real library's own gates (readme word cap,
a11y, lint), any file it would add, filter or rename (its file list is unknown from here), signing or version
stamping beyond what `package.sh` itself does, and its zip layout rules. The one thing checked is that the stand-in
loses no tracked file and picks up no untracked one (`tests/edge.spec.js` compares both zips with
`git ls-files project/`). `tests/lib/matches-repo.sh` proves the gateway's copy of the project is the repo's.

## The Edge gateway

Ignition Edge runs from the same stock image with `IGNITION_EDITION=edge`, in trial mode, and `tests/lib/load-edge.sh`
installs the Edge zip the way `docs/EDGE.md` describes (Edge has no Import Project page: unzip over its project folder,
chown, restart). Edge refuses a second project ("Invalid project for this platform edition"), so the probe goes inside
the one Edge project as a WebDev resource and is reached with `PROBE_PROJECT=Edge`. Edge also caps concurrent
Perspective sessions and keeps a closed page's session for a while, so `tests/edge-gateway.spec.js` uses one session
and moves between screens with the sidebar, and waits (without asserting anything) for a free session at the start.

What this does not show: that a licensed Edge device or a real Edge installer behaves like the container (the edition
is chosen by an image variable, not by a licence), the Edge session limit's exact value, and anything that needs Vision.

## Break-checks

A test that has never failed is not a test. Each row below was made to fail: the behaviour it covers was broken in the
gateway's copy of the project (the file edited in the running gateway's project folder and a project scan asked for
through the probe; for the Edge-build rows, in the working tree, because that build is made by `package.sh`), the
named test was watched to fail, the file was put back, the gateway's copy was checked byte for byte against what it
was before the break, and the test was run again and passed. `tests/lib/break.sh` does one; `break-all.sh`,
`break-more.sh`, `break-edge.sh`, `break-round2.sh`, `break-round3.sh`, `break-round4.sh`, `break-round5.sh`, `break-round6.sh`,
`break-round7.sh`, `break-round7-edge.sh` and `break-edge-setup.sh` hold the list, `break-suites.sh` does the suites that take a zip and bring up
their own gateways, and
`tests/lib/matches-repo.sh` checks the gateway's copy against a fresh `package.sh` build of the repo.


| Break | First test to fail |
| --- | --- |
| Setup: tag provider created with the reference store ON | Create on Tag provider makes the provider with the reference store off |
| Setup: plant tags written for only three areas | Create on Plant tags writes 122 tags and 76 alarms into the provider |
| Setup: journal tables never created | Create on Journal tables makes alarm_events and alarm_event_data |
| Setup: journal profile writes to the wrong datasource | Create on Alarm journal profile makes a profile writing to the demo database |
| Setup: history rebuilt over 7 days, not 30 | Create on 30 days of history writes exactly the rows it reports, spread over 30 days |
| Setup: database connection points at another file | Create on Database connection makes the SQLite connection |
| Setup: rosters are reported as made and are not | Create on Shift schedules makes the schedules, the seven people and the three rosters |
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
| Admin: ackall reports 0 and acknowledges nothing | ackall acknowledges every unacknowledged alarm, says exactly how many, and leaves none |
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
| Nav: the Journal link opens Alarm Status | each link opens its screen, and the page title says which |
| Nav: the rail toggle leaves the sidebar 230 px wide | the rail toggle shrinks the sidebar to an icon rail and back |
| Analytics: the 7 days button selects 24 hours | each Analytics window button recounts the activations over that window, for the selected site |
| Journal: the 7 days button selects 24 hours | each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly |
| Alarm Status: Priority only selects Whole row | Whole row and Priority only recolour the Alarm Status table and hold on the Journal |
| People: a shift button puts the person on Always | each shift button of each of the seven people puts that person on that Ignition schedule |
| Escalation rules: the button opens nothing | opens from /people with the five priorities and who each notifies, and closes |
| Notifications: x removes nobody | Operations: x removes a person from the roster and + adds one, on the gateway, and no other roster changes |
| Notifications: + adds nobody | Operations: x removes a person from the roster and + adds one, on the gateway, and no other roster changes |
| Theme picker: bound to a property the session ignores | picking a theme restyles the session, shows in the picker and survives a reload |
| People & Shifts: the people card floor goes back to 300 px (a hairline scroll bar at 1366x640) | none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut |
| Schedules: Night Shift is made all day | Create on Shift schedules makes the schedules, the seven people and the three rosters |
| Setup: Re-check does not re-check | Re-check reads the gateway again: a roster deleted behind the page shows MISSING only after it, and Create brings it back |
| Setup: Use this one saves the default name | Use this one points the demo at the connection named in the box, and nothing else |
| Setup: Reset rosters and shifts does not force | Reset rosters and shifts puts the rosters and everyone back on the shifts the demo was designed around |
| Setup: Rebuild writes 3 days | Rebuild 30-day history replaces the history with 30 days of it and reports the rows it wrote |
| verify-setup: the Setup rows are 34 px (the list scrolls at 1366x640) | FAIL no scroll bar on the page or inside it (got ["flex-container responsive-cont 358>331"]) |
| verify-setup: the Rebuild button is gone | FAIL Rebuild 30-day history is on screen |
| Edge: Acknowledge all looks for alarms in the provider AlarmDemo | Acknowledge all acknowledges on Edge and the acknowledgements are in its journal |
| Edge: the routing table looks for alarms in the provider AlarmDemo | Notifications routes the alarms that are active on Edge, and the journal route reads Edge's own journal |
| Edge: the journal route reads a profile called AlarmDemo | Notifications routes the alarms that are active on Edge, and the journal route reads Edge's own journal |
| Edge: the install step does not switch Edge to Perspective | the install step on Edge (the admin route, since no session opens until Perspective is on) sets everything up |
| Edge: Setup offers a Rebuild button | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered |
| Edge Setup: the Journal tables row is renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered |
| Edge Setup: the Create buttons are renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered |
| Edge Setup: the Rebuild button is renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered |
| Edge Setup: the connection box is renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered |
| Edge Setup: the database parts are offered on Edge | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered |
| Overview: the area chips count two alarms for each one | Overview: each area says how many alarms it has, the active-alarm table lists them, and the numbers are the live tags |
| Overview: the chlorine residual tile shows the pH | Overview: each area says how many alarms it has, the active-alarm table lists them, and the numbers are the live tags |
| Alarm Metrics: the area cards count two alarms of a priority for each one | Alarm Metrics: each area card counts the active and unacknowledged alarms and the priorities, for the selected site |
| Alarm Status: the Area selector is ignored | the Area selector on Alarm Status shows one area's alarms, and All areas brings the rest back |
| Analytics: the Area selector is ignored | the Area selector on Analytics recounts the activations for that area alone |
| Alarm Status: the table is given a filter that matches nothing (Shelve) | Shelve on the Alarm Status table shelves the selected alarm for the chosen time, on the gateway |
| Notifications: the routing table looks for alarms in a provider that is not the demo's | the routing table lists each active alarm of the site with the roster it goes to |
| Overview: Priority only selects Whole row | the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table |
| Escalation: the Critical and High escalation targets are swapped | opens from /people with the five priorities and who each notifies, and closes |
| Sidebar keyboard: Space does not activate a link | each of the nine links takes keyboard focus and opens its screen on Enter, and on Space |
| Sidebar keyboard: every key activates a link | other keys do not navigate |
| Journal: the table is given every area of both sites | each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly |
| Journal: the 30 days button selects 24 hours | each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly |
| Admin: journal analytics count each bundle of a live alarm twice (parity, settled) | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live |
| Roster edits: the reader finds no roster | Operations: x removes a person from the roster and + adds one, on the gateway, and no other roster changes |
| Probe: wipe does not look for other projects | wipe refuses, and nothing the demo has is deleted |
| Probe: the resource does not require a login | it answers nobody without the administrator login |
| Probe: write accepts any provider | it writes only the demo's own providers |
| Stand-in packager: an untracked file under project/ is shipped | the stand-in packager ships exactly the files git tracks under project/ |
| import-project.js: a credentials file without the gateway shadows the environment login | a credentials file with no entry for the gateway does not shadow the environment login |
| Colour: the Alarm Status row tint for Critical is the High tint | Whole row and Priority only recolour the Alarm Status table and hold on the Journal |
| Colour: the Alarm Status Critical priority cell is 10% of --crit-base, not 30% | Whole row and Priority only recolour the Alarm Status table and hold on the Journal |
| Colour: the Overview Critical row is 10% of --crit-base, not 30% | the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table |
| Colour: the Critical chip is painted with the High wash | the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table |
| Nav: the brand row ignores Enter and Space | the rail toggle is a keyboard control: Enter shrinks the sidebar, Space brings it back |
| Scenario: Chattering does not flap pump 3 | Chattering nuisance alarm: its own alarm goes active |
| Scenario: Filter B blinding does not load Filter B | Filter B blinding: its own alarm goes active |
| Scenario: Chiller failure does not fault the chiller | Chiller failure: its own alarm goes active |
| Scenario: Instrument air loss does not fault the compressor | Instrument air loss: its own alarm goes active |
| Scenario: Low CO2 does not lower the CO2 target | Low CO2: its own alarm goes active |
| Scenario: Batch over temperature does not heat the batch | Batch over temperature: its own alarm goes active |
| import-project.js: the project is typed under another name (the dialog closes, the exact name is not listed) | a good zip imports, the tool says so and exits 0, and the project is on the gateway |
| Setup: a demo user's password is not redrawn when it has a run of four (`roster/code.py`, run under CPython) | test_a_draw_with_four_in_a_row_is_redrawn, test_the_password_has_no_run_of_four_whatever_is_drawn |
| Admin: journal analytics count each bundle of a live alarm twice (parity, frozen end) | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live |
| Admin: parity ignores the end time it is given | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live |
| Plant: the Alarm Status table is given a filter that matches nothing (rows waited for as active) | Acknowledge on the Alarm Status table acknowledges only the selected alarm |
| Setup: a demo user's password is redrawn on a run of three, not four (`roster/code.py`, run under CPython) | test_a_run_of_three_is_kept |
| Admin: parity freezes nothing (the end is reported, not used) | parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers |
| Admin: the KPI acknowledgement join is not bound by the end | parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers |
| Admin: the never-acknowledged query is not bound by the end | parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers |
| Theme picker: the sidebar keeps a 2 px scroll bar after the reload (rows 39.5 px) | picking a theme restyles the session, shows in the picker and survives a reload |
| Every screen: the sidebar keeps a 2 px scroll bar (rows 39.5 px) | none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut |
| Nav: the Analytics link is never lit (its class binding compares the path with `/analytics-x`) | each link opens its screen, and the page title says which |
| Admin: journal reports one event more than it read | journal reads the events back through the profile: the count is what the journal holds |
| Sidebar: the unacknowledged count counts acknowledged alarms too | Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement |
| Download: the script does not ask whether the visitor is signed in | signed out it asks for a sign-in and gives no file; signed in it gives the project, and the page never scrolls, sidebar open or shut |
| Download: the row is taller and the checklist scrolls | signed out it asks for a sign-in and gives no file; signed in it gives the project, and the page never scrolls, sidebar open or shut |
| Setup: the rows are 34 px and a blank gateway scrolls | a blank gateway shows every row MISSING with a Create button |
| Setup: Create puts everyone back on the original shifts | Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway |
| Setup: Create rewrites rosters that are there | Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway |
| Setup: a new person is put on Always | Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway |
| Setup: a connection of another engine is not recognised | Create on Database connection leaves another engine's connection alone and makes a SQLite one beside it |
| Setup without Alarm Notification: Create puts everyone back on the original shifts (`setup/code.py`, run under CPython) | test_without_the_module_create_does_not_reset_shifts |
| verify-setup: the WebDev row is renamed | FAIL rows absent are exactly [Edge visualization module] |
| layout-check: the people card floor is 300 px (a hairline scroll bar) | FAIL sidebar open /people, and sidebar collapsed |
| theme-check: a theme in the picker that the gateway does not have | theme-check: FAILED, its stylesheet never loaded |
| Header: Manufacturing on the People & Shifts screen selects Water | the site buttons work from all nine screens: the sidebar names the site and the pressed button is lit |
| Header: the banner does not name the scenario | the banner names the running scenario of the selected site, and the chips count its active alarms by priority |
| Header: the High chip counts Medium alarms | the banner names the running scenario of the selected site, and the chips count its active alarms by priority |
| Rail: the Alarm Metrics icon opens the Journal | the icons of the collapsed rail open their screens too |
| Journal: Whole row leaves the rows bare | Whole row and Priority only recolour the Alarm Status table and hold on the Journal |
| People: the Night button of the sixth person moves the fifth | each shift button of each of the seven people puts that person on that Ignition schedule |
| Notifications: x on Maintenance writes Operations | Maintenance: x removes a person from the roster and + adds one, on the gateway, and no other roster changes |
| Notifications: + on Management adds to Maintenance | Management: x removes a person from the roster and + adds one, on the gateway, and no other roster changes |
| Edge: the Journal table reads a profile Edge does not have | Alarm Status and the Journal list the pump faults on Edge, and Alarm Metrics counts them |
| Edge: Reset rosters and shifts does not force | a shift button, a roster x and Reset rosters and shifts work on Edge |
| download: the script does not ask whether the visitor is signed in | the signed-out checks of the download suite |
| edge-download: the file is not the project | signed out the row asks for a sign-in; signed in it gives the Edge build that is running, and the page does not scroll |
| upgrade: the new version resets rosters and shifts when it starts | the new version goes in over it and every one of them is still there |
| upgrade: the new version does not read the chosen connection | its Setup finds nothing to do, changes none of them, and offers the download |
| upgrade-edge: the new version resets rosters and shifts when it starts | the new version goes in over it and every one of them is still there |

151 break-checks, none unproven. The two layout rows were proved by making the rows and lists taller, which is how those screens have broken before; the People & Shifts row is the original defect (a one-pixel scroll bar at 1366x640), put back.

**Waits are for conditions.** A page is open once its title has arrived from the gateway and no more of its views are arriving (`live`), and is measured once
it is still: `settled` waits until every component's box and scroll size read the same four times in a row, 250 ms apart,
and asserts nothing. Both are in `tools/lib/page.js`, used by the tests and the `tools/` checks. Three things measure time on
purpose: those sampling intervals, the minutes `check-gateway-writes.js` counts bytes over, and three seconds in
`tests/lib/break.sh` after a project scan, where the gateway gives no sign that the scanned scripts are in service.
After a reload the sidebar grows from about 378 to 394 px in under half a second, and with 38 px rows (382 px of
content) a measurement inside that moment saw `scrolls on y: 382 > 380`: sampling the assertion for the first second
after the reload failed 1 run in 10 on this repo's gateway, and the theme picker test failed 7 runs in 12 on the
reviewer's. With the settle wait it passed 12 in 12 on 38 px rows. A scroll bar that lasts still fails (the two
"keeps a 2 px scroll bar" rows above). At 36 px rows (the current Nav) the content fits during the grow, and the same
sampling passed 10 in 10.
