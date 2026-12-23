# Testing

Every action a user or caller can take, the automated test that covers it, or
`uncovered` with the reason. "Automated" means a script that decides pass or
fail with no person reading a screenshot. The CI gate is the shared lint
workflow; the suites below need a gateway (except `unit` and `edge`) and are run
by hand or by a scheduled job against a throwaway one.

The page tests click the real page with Playwright at 1366x640 and then read the
result where it landed - config resources, tag values, alarm state, journal
rows - through the **probe**, a second WebDev project (`tests/probe/`) that uses
the platform's own `system.*` calls and none of the demo's scripts. Route tests
call the admin endpoint and check the same way. A test never asserts a value it
set itself.

## Action inventory

| Action | Surface | Test | Suite |
| --- | --- | --- | --- |
| Open Setup and read the checklist | Setup screen | `tests/setup.spec.js` "a blank gateway shows every row MISSING with a Create button" and "every row is READY and nothing in this screen scrolls at 1366x640" | setup |
| Open Setup: screen measured at laptop size | Setup screen | `tools/verify-setup.js` measures the screen and screenshots it, needs a gateway and a person to read the numbers | verify-setup |
| Setup: WebDev module missing or not running | Setup screen, row | `tests/test_setup_webdev.py` | unit |
| Setup: every demo user gets a password the default user source accepts | Setup, People | `tests/test_roster_password.py` "test_a_draw_with_four_in_a_row_is_redrawn" and "test_the_password_has_no_run_of_four_whatever_is_drawn" | unit |
| Setup: create the tag provider | Setup screen, Create | `tests/setup.spec.js` "Create on Tag provider makes the provider with the reference store off"; the config body is also checked by `tests/test_provider_tuning.py` | setup |
| Setup: write the plant tags | Setup screen, Create | `tests/setup.spec.js` "Create on Plant tags writes 122 tags and 76 alarms into the provider"; the definitions are also checked by `tests/test_provider_tuning.py` | setup |
| Setup: create the database connection | Setup screen, Create | `tests/setup.spec.js` "Create on Database connection makes the SQLite connection" | setup |
| Setup: create the journal tables | Setup screen, Create | `tests/setup.spec.js` "Create on Journal tables makes alarm_events and alarm_event_data" | setup |
| Setup: create the alarm journal profile | Setup screen, Create | `tests/setup.spec.js` "Create on Alarm journal profile makes a profile writing to the demo database" | setup |
| Setup: create the schedules, users and rosters | Setup screen, Create | `tests/setup.spec.js` "Create on Shift schedules makes the schedules, the seven people and the three rosters"; the user password policy is checked by `tests/test_roster_password.py` | setup |
| Setup: write the 30 days of history | Setup screen, Create | `tests/setup.spec.js` "Create on 30 days of history writes exactly the rows it reports, spread over 30 days" | setup |
| Setup: create the database, journal profile and tables, schedules, users, rosters, history in one press | Setup screen, Set up this gateway | `tests/setup.spec.js` "Set up this gateway creates everything, and pressing it again changes nothing" | setup |
| Setup: Re-check | Setup screen, Re-check | uncovered: `tests/setup.spec.js` presses it before the second run but nothing asserts what it does | - |
| Setup: Use this one (name an existing connection) | Setup screen, Use this one | uncovered: no second connection is set up on the test gateway; the route form (`db&name=`) is covered by `tests/admin.spec.js` | - |
| Setup: Reset rosters and shifts | Setup screen, Reset rosters and shifts | uncovered: only the same code through the route is covered (`tests/admin.spec.js` "setup creates what is missing and is safe to run twice; force puts edited rosters back") | - |
| Setup: Rebuild 30-day history | Setup screen, Rebuild | uncovered: the button is not pressed; the code it runs is covered through the route (`tests/admin.spec.js` "backfill rewrites the demo history: the rows it reports are the rows in the table, over the days asked") | - |
| Gateway start or project scan on a provider set up by an earlier version | Gateway timer | `tests/test_provider_tuning.py` (`tuneProvider`, shimmed `system`); on a real gateway `tools/check-gateway-writes.js` only sees the result | unit |
| Disk writes and tag persistence stay low | Gateway | `tools/check-gateway-writes.js`: store off, three timer-written tags None, under 5 MiB a minute. **Only this check covers the write volume** | writes |
| Pick a demo scenario | Demo Control, scenario buttons | `tests/plant.spec.js` "each scenario button writes that scenario to its own site and nowhere else", plus the effect of Pump trips, Case packer jam, PLC comms loss, Storm and Chlorine dose pump failure on tags and alarms | plant |
| Reset plant | Demo Control, Reset plant | `tests/plant.spec.js` "after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear" | plant |
| Switch site | Header, site buttons | `tests/plant.spec.js` "switching site rescopes the header, the sidebar counts, the scenario list and every screen" and "the selected site is the one the next scenario press applies to" | plant |
| Pick a theme | Sidebar, theme picker | `tools/theme-check.js`, needs a gateway (checks the themes' CSS contract, not that the picker applies one) | theme |
| Open a screen without hairline scrolling (all nine) | Every screen | `tools/layout-check.js`, needs a gateway; `tests/setup.spec.js` and `tests/plant.spec.js` also assert no scrolling on Setup and Demo Control at 1366x640 | layout |
| Overview, Journal, Metrics, Analytics, Notifications, People & Shifts: what they show and do | Those screens | uncovered: only their scrolling is measured. The numbers behind Analytics are covered through the route (`tests/admin.spec.js` "analytics: the priority mix, the rate series and the KPI total are the same alarms the journal table holds" and "parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live"); Notifications' roster edit and People's shift move are not clicked | - |
| Alarm Status: show the selected site's alarms only | Alarm Status screen | `tests/plant.spec.js` "switching site rescopes the header, the sidebar counts, the scenario list and every screen" | plant |
| Acknowledge alarms: Acknowledge all | Demo Control, Acknowledge all | `tests/plant.spec.js` "Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement" | plant |
| Acknowledge alarms: acknowledge one from the table | Alarm Status table, Acknowledge | `tests/plant.spec.js` "Acknowledge on the Alarm Status table acknowledges only the selected alarm" | plant |
| Admin endpoint: `status` (and no `cmd`), `version`, an unknown `cmd` | `/system/webdev/<project>/admin` | `tests/admin.spec.js` "version names the project and the build", "no cmd is status; status reports the water tags and the alarm roll-up from the live gateway", "unknown commands are refused by name" | admin |
| Admin endpoint: `check` | `/admin?cmd=check` | `tests/admin.spec.js` "check reports every item and changes nothing" | admin |
| Admin endpoint: `setup` (and `force`) | `/admin?cmd=setup` | `tests/admin.spec.js` "setup creates what is missing and is safe to run twice; force puts edited rosters back" | admin |
| Admin endpoint: `fix` | `/admin?cmd=fix&name=` | `tests/admin.spec.js` "fix creates one item, in dependency order, and each is what the gateway then holds" and "fix refuses an item that cannot be created and one that does not exist" | admin |
| Admin endpoint: `persistence` | `/admin?cmd=persistence` | `tests/admin.spec.js` "persistence reports each tag its own valuePersistence, <unset> for the provider default" | admin |
| Admin endpoint: `db` and `createdb` | `/admin?cmd=db`, `?cmd=createdb` | `tests/admin.spec.js` "db reads the connection the demo uses and sets it; check follows" and "createdb refuses a name that exists and makes a new SQLite connection under another" | admin |
| Admin endpoint: `scenario`, `reset`, `ackall` | `/admin?cmd=scenario`, `?cmd=reset`, `?cmd=ackall` | `tests/admin.spec.js` "scenario selects a scenario on its own site; an unknown name selects None", "reset clears the scenarios and the injected faults", "ackall acknowledges every unacknowledged alarm and says how many" | admin |
| Admin endpoint: `backfill` and `summary` | `/admin?cmd=backfill`, `?cmd=summary` | `tests/admin.spec.js` "backfill rewrites the demo history: the rows it reports are the rows in the table, over the days asked" and "summary counts the demo rows by priority and event type, and the counts add up to the table" | admin |
| Admin endpoint: `analytics` and `parity` | `/admin?cmd=analytics`, `?cmd=parity` | `tests/admin.spec.js` "analytics: the priority mix, the rate series and the KPI total are the same alarms the journal table holds" and "parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live" | admin |
| Admin endpoint: `rosters` and `journal` | `/admin?cmd=rosters`, `?cmd=journal` | `tests/admin.spec.js` "rosters returns the three rosters with the members the gateway holds, and the seven people" and "journal reads the events back through the profile: the count is what the journal holds" | admin |
| Import the project zip on a blank gateway | Config, Projects, Import Project | `tools/import-project.js` (drives the import and fails if it does not register); every suite above is then run on what it imported, and `tests/lib/load.sh` is how | import |
| Build both zips with `package.sh` | `package.sh` | `tests/edge.spec.js` "package.sh produces both zips, with the same files" and "every view in the repo is in both zips, and no stale one is" | edge |
| Edge build: the provider is renamed everywhere and nothing else changes | `package.sh` Edge zip | `tests/edge.spec.js` "no tag path or alarm source filter still names the AlarmDemo provider", "PROVIDER is edge in the Edge build and AlarmDemo in the standard one", "what must keep the demo name keeps it: the script package, the connection, the journal profile", "the two builds differ only by the provider name, and the title and description say Edge", "every literal tag path in the Edge build is a tag in the tree Setup writes, under the edge provider" | edge |
| Edge build: install and run on an Ignition Edge gateway | Ignition Edge | uncovered: needs a licensed Edge gateway; see "What cannot be checked" below | - |

## Suites

| Suite | Command |
| --- | --- |
| unit | `python3 -m unittest discover -s tests` |
| setup | `node --test tests/setup.spec.js` |
| plant | `node --test tests/plant.spec.js` |
| admin | `node --test tests/admin.spec.js` |
| edge | `node --test tests/edge.spec.js` |
| verify-setup | `node tools/verify-setup.js http://localhost:8088 AlarmDemo setup.png` |
| writes | `node tools/check-gateway-writes.js --container <gateway container>` |
| theme | `node tools/theme-check.js --gateway http://localhost:8088` |
| layout | `node tools/layout-check.js --gateway <name from the creds file>` |
| import | `node tools/import-project.js --gateway <name> --zip dist/Alarm_Demo.zip --name AlarmDemo --overwrite` |

`unit` and `edge` need no gateway. `setup`, `plant` and `admin` need one with the
demo and the probe loaded, and set the demo up themselves if it is not (by
pressing Setup's button). The last five are the older hand-run checks; they need
a gateway, Playwright and, for `layout` and `import`, a credentials file
(`DEVELOPING.md`).

## Running them on a throwaway gateway

```bash
docker run -d --name ign-test -p 8088:8088 -e ACCEPT_IGNITION_EULA=Y \
  -e GATEWAY_ADMIN_USERNAME=admin -e GATEWAY_ADMIN_PASSWORD="$IGN_ADMIN_PASSWORD" \
  inductiveautomation/ignition:8.3.11 -m 1024 -- -Dignition.python3.autodownload=false
tests/lib/load.sh            # package.sh dev zip + the probe, imported with tools/import-project.js
```

`tests/lib/load.sh` takes the admin password from `IGN_ADMIN_PASSWORD` only and
hands it to `import-project.js` through a pipe. The gateway runs in trial mode
(two hours, reset on its Licensing page; a hang after that is the lapse).
`tests/lib/build.sh` runs the repo's own `package.sh` from a scratch workspace
with `tests/lib/package-project.sh` standing in for the shared packaging library
that `package.sh` expects above the repo (it does not run that library's readme,
a11y and lint gates). `tests/lib/matches-repo.sh` proves the gateway's copy of the
project is the repo's, and `tests/lib/break.sh` / `break-all.sh` are the
break-checks below.

## What cannot be checked

Without an Ignition Edge gateway nothing here shows that Edge accepts the Edge
zip or runs it. Not checked, by any test: that the Edge project imports (Edge has
no Import Project page), that the Setup screen's Edge-only row switches the
visualization module from Vision to Perspective, that the platform's own
realtime provider is called `edge`, that the journal is Edge's LOCAL journal
read through `AlarmDemo.journalq`, that no database module is present, and the
Edge session limit. What `tests/edge.spec.js` proves is the build: that the
provider rename is complete and nothing else moves. `AlarmDemo.journalq` is
exercised on a standard gateway by `?cmd=parity`, which runs it beside the SQL
analytics; that is a check of its arithmetic, not of Edge.


## Break-checks

A test that has never failed is not a test. Each row below was made to fail: the
behaviour it covers was broken in the gateway's copy of the project (the file
edited in the running gateway's project folder and a project scan run; for the
Edge rows, in the working tree, because that build is made by `package.sh`, not
on a gateway), the named test was watched to fail, the file was put back, the
gateway's copy was checked byte for byte against what it was before the break,
and the test was run again and passed. `tests/lib/break.sh` does one;
`break-all.sh`, `break-more.sh` and `break-edge.sh` hold the list, and
`tests/lib/matches-repo.sh` checks the gateway's copy against a fresh
`package.sh` build of the repo.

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

The two Setup rows about layout were proved by making the rows taller and the
scenario list taller, which is the way those screens have broken before.

## Not covered, and what a person should look at

Everything marked `uncovered` above. The ones that matter most: the Journal,
Metrics, Analytics, Notifications and People & Shifts screens are only measured
for scrolling (and the Analytics numbers through the route); the roster edit on
Notifications and the shift move on People & Shifts are not clicked by any test
(`roster._writeRoster` still writes a file and asks for a scan, the way Setup's
rosters used to, so a roster edit may show stale for a moment); a theme is not
picked by any test; and an Ignition Edge gateway is not available, see above.
