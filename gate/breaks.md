# Break-checks for 3.4.0

Each row: one behaviour was broken, the first check that then failed, and the same test run again once it was put back.
The scripts are in `tests/lib/` (`break-*.sh`); three rows were run by hand with `tests/lib/break.sh`, and two against the unit suite.

The rows for this version's new tests (`break-round7.sh`, `break-round7-edge.sh`) ran at the gate's commit. The others ran at
earlier commits of the same day on `cloud/next-340`. What ships did not change between them; some test helpers did, each time
to wait for the right thing.

| Broken | First check to fail | Put back |
| --- | --- | --- |
| Download: the script does not ask whether the visitor is signed in | signed out it asks for a sign-in and gives no file; signed in it gives the project, and the page never scrolls, sidebar open or shut | passed |
| Download: the row is taller and the checklist scrolls | signed out it asks for a sign-in and gives no file; signed in it gives the project, and the page never scrolls, sidebar open or shut | passed |
| Setup: the rows are 34 px and a blank gateway scrolls | a blank gateway shows every row MISSING with a Create button | passed |
| Setup: Create puts everyone back on the original shifts | Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway | passed |
| Setup: Create rewrites rosters that are there | Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway | passed |
| Setup: a new person is put on Always | Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway | passed |
| Setup: a connection of another engine is not recognised | Create on Database connection leaves another engine's connection alone and makes a SQLite one beside it | passed |
| verify-setup: the WebDev row is renamed | FAIL rows absent are exactly [Edge visualization module] (got [Edge visualization module, WebDev module]) | passed |
| layout-check: the people card floor is 300 px (a hairline scroll bar) | FAIL  sidebar open      /people | passed |
| theme-check: a theme in the picker that the gateway does not have | the tool stops with an error and exits 1 | passed |
| Header: Manufacturing on the People & Shifts screen selects Water | the site buttons work from all nine screens: the sidebar names the site and the pressed button is lit | passed |
| Header: the banner does not name the scenario | the banner names the running scenario of the selected site, and the chips count its active alarms by priority | passed |
| Header: the High chip counts Medium alarms | the banner names the running scenario of the selected site, and the chips count its active alarms by priority | passed |
| Rail: the Alarm Metrics icon opens the Journal | the icons of the collapsed rail open their screens too | passed |
| Journal: Whole row leaves the rows bare | Whole row and Priority only recolour the Alarm Status table and hold on the Journal | passed |
| People: the Night button of the sixth person moves the fifth | each shift button of each of the seven people puts that person on that Ignition schedule | passed |
| Notifications: x on Maintenance writes Operations | Maintenance: x removes a person from the roster and + adds one, on the gateway, and no other roster changes | passed |
| Notifications: + on Management adds to Maintenance | Management: x removes a person from the roster and + adds one, on the gateway, and no other roster changes | passed |
| Edge: the Journal table reads a profile Edge does not have | Alarm Status and the Journal list the pump faults on Edge, and Alarm Metrics counts them | passed |
| Edge: Reset rosters and shifts does not force | a shift button, a roster x and Reset rosters and shifts work on Edge | passed |
| Setup: tag provider created with the reference store ON | Create on Tag provider makes the provider with the reference store off | passed |
| Setup: plant tags written for only three areas | Create on Plant tags writes 122 tags and 76 alarms into the provider | passed |
| Setup: journal tables never created | Create on Journal tables makes alarm_events and alarm_event_data | passed |
| Setup: journal profile writes to the wrong datasource | Create on Alarm journal profile makes a profile writing to the demo database | passed |
| Setup: history rebuilt over 7 days, not 30 | Create on 30 days of history writes exactly the rows it reports, spread over 30 days | passed |
| Setup: database connection points at another file | Create on Database connection makes the SQLite connection | passed |
| Setup: the one button skips the tag provider | Set up this gateway creates everything, and pressing it again changes nothing | passed |
| Plant: scenario tags swapped between the sites | each scenario button writes that scenario to its own site and nowhere else | passed |
| Plant: Storm button selects None | each scenario button writes that scenario to its own site and nowhere else | passed |
| Plant: Pump trips scenario no longer trips pump 1 | Pump trips: both pumps fault and their Motor Fault alarms go active and unacknowledged | passed |
| Plant: Case packer jam scenario no longer jams the packer | Case packer jam: the packer jams, the line stops and its alarms are raised | passed |
| Plant: PLC comms loss no longer raises the SCADA comms fault | PLC comms loss: both sites flag a comms fault, and both Diagnostic alarms go active | passed |
| Plant: Storm no longer raises turbidity | Storm: raw turbidity climbs well above normal | passed |
| Plant: chlorine failure no longer starves the dose | Chlorine dose pump failure: the residual decays until the Critical compliance alarm is active | passed |
| Plant: Reset plant leaves pump 1 faulted | after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear | passed |
| Plant: Reset plant button does nothing | after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear | passed |
| Plant: the Manufacturing button selects Water | switching site rescopes the header, the sidebar counts, the scenario list and every screen | passed |
| Plant: the Alarm Status filter ignores the site | switching site rescopes the header, the sidebar counts, the scenario list and every screen | passed |
| Plant: Acknowledge all acknowledges only the first alarm | Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement | passed |
| Plant: the Acknowledge all button does nothing | Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement | passed |
| Plant: the Alarm Status table is given a filter that matches nothing | Acknowledge on the Alarm Status table acknowledges only the selected alarm | passed |
| Admin: persistence says <unset> for a path that is not a tag | persistence reports each tag its own valuePersistence, <unset> for the provider default | passed |
| Admin: journal analytics count each bundle of a live alarm twice | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live | passed |
| Admin: reset does nothing | reset clears the scenarios and the injected faults | passed |
| Admin: ackall reports 0 and acknowledges nothing | ackall acknowledges every unacknowledged alarm, says exactly how many, and leaves none | passed |
| Admin: analytics ignores the site for the KPIs | analytics: the priority mix, the rate series and the KPI total are the same alarms the journal table holds | passed |
| Admin: fix creates nothing | fix creates one item, in dependency order, and each is what the gateway then holds | passed |
| Admin: setup ignores force | setup creates what is missing and is safe to run twice; force puts edited rosters back | passed |
| Admin: createdb overwrites an existing name | createdb refuses a name that exists and makes a new SQLite connection under another | passed |
| Admin: db does not save the name | db reads the connection the demo uses and sets it; check follows | passed |
| Admin: backfill ignores days | backfill rewrites the demo history: the rows it reports are the rows in the table, over the days asked | passed |
| Admin: status drops a tag | no cmd is status; status reports the water tags and the alarm roll-up from the live gateway | passed |
| Admin: journal reports a count of 0 | journal reads the events back through the profile: the count is what the journal holds | passed |
| Admin: rosters returns no cards | rosters returns the three rosters with the members the gateway holds, and the seven people | passed |
| Admin: summary counts zero rows | summary counts the demo rows by priority and event type, and the counts add up to the table | passed |
| Admin: unknown commands answer without naming the command | unknown commands are refused by name | passed |
| Admin: scenario does not select the scenario | scenario selects a scenario on its own site; an unknown name selects None | passed |
| Admin: check reports the rosters row ok on an empty gateway | check reports every item and changes nothing | passed |
| Setup: every row reads READY whether or not it is | a blank gateway shows every row MISSING with a Create button | passed |
| Setup: checklist rows are 34 px, not 28 (the list scrolls at 1366x640) | a blank gateway shows every row MISSING with a Create button | passed |
| Demo Control: the scenario list needs 420 px, not 256 (the page scrolls at 1366x640) | the Demo Control page fits 1366x640 without scrolling | passed |
| Demo Control: Water scenarios are offered on both sites | the selected site is the one the next scenario press applies to | passed |
| Admin: version reports the wrong build | version names the project and the build | passed |
| Admin: fix on an item with no fix says nothing is wrong | fix refuses an item that cannot be created and one that does not exist | passed |
| Overview: the area chips count two alarms for each one | Overview: each area says how many alarms it has, the active-alarm table lists them, and the numbers are the live tags | passed |
| Overview: the chlorine residual tile shows the pH | Overview: each area says how many alarms it has, the active-alarm table lists them, and the numbers are the live tags | passed |
| Alarm Metrics: the area cards count two alarms of a priority for each one | Alarm Metrics: each area card counts the active and unacknowledged alarms and the priorities, for the selected site | passed |
| Alarm Status: the Area selector is ignored | the Area selector on Alarm Status shows one area's alarms, and All areas brings the rest back | passed |
| Analytics: the Area selector is ignored | the Area selector on Analytics recounts the activations for that area alone | passed |
| Alarm Status: the table is given a filter that matches nothing (Shelve) | Shelve on the Alarm Status table shelves the selected alarm for the chosen time, on the gateway | passed |
| Notifications: the routing table looks for alarms in a provider that is not the demo's | the routing table lists each active alarm of the site with the roster it goes to | passed |
| Overview: Priority only selects Whole row | the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table | passed |
| Escalation: the Critical and High escalation targets are swapped | opens from /people with the five priorities and who each notifies, and closes | passed |
| Sidebar keyboard: Space does not activate a link | each of the nine links takes keyboard focus and opens its screen on Enter, and on Space | passed |
| Sidebar keyboard: every key activates a link | other keys do not navigate | passed |
| Journal: the table is given every area of both sites | each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly | passed |
| Journal: the 30 days button selects 24 hours | each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly | passed |
| Admin: journal analytics count each bundle of a live alarm twice (parity, settled) | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live | passed |
| Roster edits: the reader finds no roster | Operations: x removes a person from the roster and + adds one, on the gateway, and no other roster changes | passed |
| Probe: wipe does not look for other projects | wipe refuses, and nothing the demo has is deleted | passed |
| Probe: the resource does not require a login | it answers nobody without the administrator login | passed |
| Probe: write accepts any provider | it writes only the demo's own providers | passed |
| Admin: parity freezes nothing (the end is reported, not used) | parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers | passed |
| Admin: the KPI acknowledgement join is not bound by the end | parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers | passed |
| Admin: the never-acknowledged query is not bound by the end | parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers | passed |
| Theme picker: the sidebar keeps a 2 px scroll bar after the reload | picking a theme restyles the session, shows in the picker and survives a reload | passed |
| Every screen: the sidebar keeps a 2 px scroll bar | none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut | passed |
| Admin: journal analytics count each bundle of a live alarm twice (parity, frozen end) | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live | passed |
| Admin: parity ignores the end time it is given | parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live | passed |
| Plant: the Alarm Status table is given a filter that matches nothing (rows waited for as active) | Acknowledge on the Alarm Status table acknowledges only the selected alarm | passed |
| Setup: password redrawn on a run of three | test_a_run_of_three_is_kept | passed |
| Colour: the Alarm Status row tint for Critical is the High tint | Whole row and Priority only recolour the Alarm Status table and hold on the Journal | passed |
| Colour: the Alarm Status Critical priority cell is 10% of --crit-base, not 30% | Whole row and Priority only recolour the Alarm Status table and hold on the Journal | passed |
| Colour: the Overview Critical row is 10% of --crit-base, not 30% | the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table | passed |
| Colour: the Critical chip is painted with the High wash | the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table | passed |
| Nav: the brand row ignores Enter and Space | the rail toggle is a keyboard control: Enter shrinks the sidebar, Space brings it back | passed |
| Scenario: Chattering does not flap pump 3 | Chattering nuisance alarm: its own alarm goes active | passed |
| Scenario: Filter B blinding does not load Filter B | Filter B blinding: its own alarm goes active | passed |
| Scenario: Chiller failure does not fault the chiller | Chiller failure: its own alarm goes active | passed |
| Scenario: Instrument air loss does not fault the compressor | Instrument air loss: its own alarm goes active | passed |
| Scenario: Low CO2 does not lower the CO2 target | Low CO2: its own alarm goes active | passed |
| Scenario: Batch over temperature does not heat the batch | Batch over temperature: its own alarm goes active | passed |
| verify-setup: the Setup rows are 34 px (the list scrolls at 1366x640) | FAIL no scroll bar on the page or inside it (got ["flex-container responsive-cont 32>30","flex-container responsive-cont 349>318"]) | passed |
| verify-setup: the Rebuild button is gone | FAIL Rebuild 30-day history is on screen | passed |
| Nav: the Journal link opens Alarm Status | each link opens its screen, and the page title says which | passed |
| Nav: the rail toggle leaves the sidebar 230 px wide | the rail toggle shrinks the sidebar to an icon rail and back | passed |
| Analytics: the 7 days button selects 24 hours | each Analytics window button recounts the activations over that window, for the selected site | passed |
| Journal: the 7 days button selects 24 hours | each Journal window button changes the table to that window, and the count is the journal's rows for the selected site, exactly | passed |
| Alarm Status: Priority only selects Whole row | Whole row and Priority only recolour the Alarm Status table and hold on the Journal | passed |
| People: a shift button puts the person on Always | each shift button of each of the seven people puts that person on that Ignition schedule | passed |
| Escalation rules: the button opens nothing | opens from /people with the five priorities and who each notifies, and closes | passed |
| Notifications: x removes nobody | Operations: x removes a person from the roster and + adds one, on the gateway, and no other roster changes | passed |
| Notifications: + adds nobody | Operations: x removes a person from the roster and + adds one, on the gateway, and no other roster changes | passed |
| Theme picker: bound to a property the session ignores | picking a theme restyles the session, shows in the picker and survives a reload | passed |
| People & Shifts: the people card floor goes back to 300 px (a hairline scroll bar at 1366x640) | none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut | passed |
| Schedules: Night Shift is made all day | Create on Shift schedules makes the schedules, the seven people and the three rosters | passed |
| Setup: Re-check does not re-check | Re-check reads the gateway again: a roster deleted behind the page shows MISSING only after it, and Create brings it back | passed |
| Setup: Use this one saves the default name | Use this one points the demo at the connection named in the box, and nothing else | passed |
| Setup: Reset rosters and shifts does not force | Reset rosters and shifts puts the rosters and everyone back on the shifts the demo was designed around | passed |
| Setup: Rebuild writes 3 days | Rebuild 30-day history replaces the history with 30 days of it and reports the rows it wrote | passed |
| Edge Setup: the Journal tables row is renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered | passed |
| Edge Setup: the Create buttons are renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered | passed |
| Edge Setup: the Rebuild button is renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered | passed |
| Edge Setup: the connection box is renamed | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered | passed |
| Edge Setup: the database parts are offered on Edge | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered | passed |
| Edge: Acknowledge all looks for alarms in the provider AlarmDemo | Acknowledge all acknowledges on Edge and the acknowledgements are in its journal | passed |
| Edge: the routing table looks for alarms in the provider AlarmDemo | Notifications routes the alarms that are active on Edge, and the journal route reads Edge's own journal | passed |
| Edge: the journal route reads a profile called AlarmDemo | Notifications routes the alarms that are active on Edge, and the journal route reads Edge's own journal | passed |
| Edge: the install step does not switch Edge to Perspective | the install step on Edge (the admin route, since no session opens until Perspective is on) sets everything up | passed |
| Edge: Setup offers a Rebuild button | the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered | passed |
| Edge: the tag-path substitution is dropped from package.sh | package.sh produces both zips, with the same files | passed |
| Edge: the Edge title is not applied | the two builds differ only by the provider name, and the title and description say Edge | passed |
| Edge: the database connection is renamed along with the provider | what must keep the demo name keeps it: the script package, the connection, the journal profile | passed |
| Edge: PROVIDER is left as AlarmDemo | package.sh produces both zips, with the same files | passed |
| Edge: a view is missing from the repo that the generator writes | every view in the repo is in both zips, and no stale one is | passed |
| Edge: a tag path in the views names a tag that is not in the tree | every literal tag path in the Edge build is a tag in the tree Setup writes, under the edge provider | passed |
| Edge: package.sh makes no Edge zip | package.sh produces both zips, with the same files | passed |
| Stand-in packager: an untracked file under project/ is shipped | the stand-in packager ships exactly the files git tracks under project/ | passed |
| import-project.js: a credentials file without the gateway shadows the environment login | a credentials file with no entry for the gateway does not shadow the environment login | passed |
| import-project.js: the project is typed under another name (the dialog closes, the exact name is not listed) | a good zip imports, the tool says so and exits 0, and the project is on the gateway | passed |
| Setup: rosters are reported as made and are not | Create on Shift schedules makes the schedules, the seven people and the three rosters | passed |
| download: the script does not ask whether the visitor is signed in | FAIL the gateway's log says who took what, which version, from where and that it worked | the suite itself, in the gate |
| edge-download: the file is not the project | signed out the row asks for a sign-in; signed in it gives the Edge build that is running, and the page does not scroll | the suite itself, in the gate |
| upgrade: the new version resets rosters and shifts when it starts | the new version goes in over it and every one of them is still there | the suite itself, in the gate |
| upgrade: the new version does not read the chosen connection | its Setup finds nothing to do, changes none of them, and offers the download | the suite itself, in the gate |
| upgrade-edge: the new version resets rosters and shifts when it starts | the new version goes in over it and every one of them is still there | the suite itself, in the gate |
| Setup without Alarm Notification: Create puts everyone back on the original shifts | FAIL: test_without_the_module_create_does_not_reset_shifts (test_setup_shifts.TestPeopleFix.test_without_the_module_create_does_not_reset_shifts) | passed |
| Setup: a demo user's password is not redrawn when it has a run of four (`roster/code.py`, run under CPython) | test_a_draw_with_four_in_a_row_is_redrawn, test_the_password_has_no_run_of_four_whatever_is_drawn | passed |
| Nav: the Analytics link is never lit (its class binding compares the path with `/analytics-x`) | each link opens its screen, and the page title says which | passed |
| Admin: journal reports one event more than it read | journal reads the events back through the profile: the count is what the journal holds | passed |
| Sidebar: the unacknowledged count counts acknowledged alarms too | Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement | passed |
