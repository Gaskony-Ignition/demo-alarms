// The Edge build running on a real Ignition Edge gateway (the stock image with IGNITION_EDITION=edge, in trial),
// installed the way docs/EDGE.md says: tests/lib/load-edge.sh. Same rule as the other specs: click the page,
// read the result from the gateway through the probe.
//
// Needs, in the environment: GATEWAY_URL (the Edge gateway), DEMO_PROJECT=Edge, DEMO_PROVIDER=edge,
// DEMO_JOURNAL=EdgeJournal, PROBE_PROJECT=Edge, IGN_ADMIN_PASSWORD. See the suite command in docs/TESTING.md.
//
// Run: node --test tests/edge-gateway.spec.js
const { test, describe, before, after } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;

let L, page;
// Edge caps concurrent Perspective sessions and a closed page keeps its session for a while, so the whole spec
// uses ONE session and moves between screens with the sidebar, as a person would.
// path -> [sidebar label, page title]
const SCREEN = { '/setup': ['Setup', 'Setup'], '/demo': ['Demo Control', 'Demo Control'], '/analytics': ['Analytics', 'Alarm Analytics'], '/': ['Overview', 'Plant Overview'],
  '/notifications': ['Notifications', 'Alarm Notifications'], '/status': ['Alarm Status', 'Alarm Status'], '/journal': ['Journal', 'Alarm Journal'],
  '/metrics': ['Alarm Metrics', 'Alarm Metrics'], '/people': ['People & Shifts', 'People & Shifts'] };
const reopen = async (path) => {
  if (!page) {
    // Edge caps concurrent Perspective sessions and keeps a closed page's session for a while, so after a previous
    // run (or a break-check) the first page may have to wait for a session to be free. Waiting for that is not a retry
    // of the test: nothing has been asserted yet.
    page = await g.until('a free Perspective session on Edge', async () => {
      try { return await L.open(path, { timeout: 15000 }); } catch (e) { return false; }
    }, { within: 240000, every: 5000 });
    return;
  }
  await page.locator('[data-component-path="L[0].0:1"]').getByText(SCREEN[path][0], { exact: true }).click();
  await g.until(`${path} to open`, async () => (await page.locator('[data-component-path="C.0:0:0"]').innerText()).split('\n')[0].trim() === SCREEN[path][1], { within: 15000, every: 100 });
};
const button = (name) => page.getByRole('button', { name, exact: true });

// The two pump faults, active and unacknowledged: each test that needs them raises them, so it can run alone.
const raisePumps = async () => {
  await g.quietPlant();
  await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true });
  await g.until('both pump alarms, unacknowledged', async () => (await g.openAlarms()).filter((a) => g.isActive(a) && g.isUnacked(a) && /Motor Fault/.test(a.source)).length >= 2, { within: 20000, every: 500 });
};

before(async () => {
  assert.equal(g.PROVIDER, 'edge', 'point the spec at the Edge gateway: DEMO_PROVIDER=edge DEMO_PROJECT=Edge DEMO_JOURNAL=EdgeJournal PROBE_PROJECT=Edge');
  L = await g.launch();
});
after(async () => { await g.quietPlant().catch(() => {}); if (page) await page.context().close().catch(() => {}); await L.close(); });

describe('Ignition Edge', () => {
  test('the install step on Edge (the admin route, since no session opens until Perspective is on) sets everything up', async () => {
    const r = await g.admin('setup');
    assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
    assert.equal(r.setup.ok, true, JSON.stringify(r.setup.errors));
    assert.deepEqual(r.setup.edition, { isEdge: true, hasDatabase: false, describe: r.setup.edition.describe });
    // from the gateway: Edge's visualization module is Perspective, the tags and alarms are in Edge's own provider
    assert.equal((await g.probe('resource', { type: 'edge-system-properties', singleton: '1' })).config.visualizationName, 'PERSPECTIVE');
    const t = await g.probe('tagtree');
    assert.deepEqual([Object.entries(t.perArea).filter(([a]) => a !== 'Live').reduce((n, [, c]) => n + c, 0), t.counts.alarms], [122, 76]);
    assert.deepEqual((await g.probe('resources', { type: 'roster-config' })).names.sort(), ['Maintenance', 'Management', 'Operations']);
    assert.ok((await g.probe('people')).users.includes('jsmith'));
    // Edge's one journal is its own LOCAL one; no demo profile or database connection was made
    assert.equal((await g.probe('resource', { type: 'alarm-journal', name: 'EdgeJournal' })).config.profile.type, 'LOCAL');
    assert.equal((await g.probe('resource', { type: 'alarm-journal', name: 'AlarmDemo' })).exists, false);
    assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' })).exists, false);
  });

  test('the Setup screen opens at 1366x640, every row is READY, and the database-shaped parts are not offered', async () => {
    await reopen('/setup');
    for (const t of ['Edge visualization module', 'WebDev module', 'Tag provider', 'Plant tags', 'Shift schedules', 'People', 'On-call rosters']) {
      assert.equal(await g.rowStatus(page, t), 'READY', t);
    }
    // on Edge these rows say what Edge does instead, and none has a Create button. The page keeps an unoffered control in
    // the DOM with display: none, so each must be found once and hidden: isVisible() alone is also false for a control
    // or a row that is missing or renamed.
    const notOffered = async (locator, what) => {
      assert.equal(await locator.count(), 1, `${what}: found on the page once`);
      assert.equal(await locator.isVisible(), false, `${what}: not offered on Edge`);
    };
    for (const t of ['Database connection', 'Journal tables', 'Alarm journal profile', '30 days of history']) {
      const row = g.setupRow(page, t);
      assert.equal(await row.count(), 1, `the ${t} row is on the page once`);
      assert.equal(await row.isVisible(), true, `the ${t} row is showing`);
      await notOffered(row.getByText('Create', { exact: true }), `Create on the ${t} row`);
    }
    await notOffered(page.getByText('Rebuild 30-day history', { exact: true }), 'Rebuild 30-day history');
    await notOffered(page.getByPlaceholder('database connection name'), 'the database connection name box');
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), []);
  });

  test('Pick a scenario: Pump trips faults the pumps and the alarms are in Edge\'s own journal', async () => {
    await g.quietPlant();
    await reopen('/demo');
    await button('Pump trips').click();
    await g.until('both pump faults', async () => {
      const v = await g.tagValues(['Distribution/HighLiftPump01/Fault', 'Intake/RawWaterPump02/Fault']);
      return Object.values(v).every((x) => x.value === true);
    }, { within: 20000, every: 500 });
    await g.until('the Motor Fault alarms active', async () => (await g.openAlarms()).filter((a) => g.isActive(a) && /Motor Fault/.test(a.source)).length >= 2, { within: 20000, every: 500 });
    await g.until('the journal to hold two activations', async () => (await g.probe('journalacts', { hours: '1', areas: 'Distribution,Intake' })).activations >= 2, { within: 30000, every: 1000 });
  });

  test('Analytics reads the journal directly: its total is the activations the journal holds, for the selected site', async () => {
    await reopen('/analytics');
    const total = () => page.evaluate(() => {
      const l = [...document.querySelectorAll('[data-component="ia.display.label"]')].find((e) => e.innerText.trim() === 'TOTAL ACTIVATIONS');
      return l ? Number(l.parentElement.innerText.split('\n')[1]) : NaN; // the tile is a view of its own and may still be on its way
    });
    await button('8 hours').click();
    await g.until('the tile to equal the journal (Water, 8 h)', async () => (await total()) === (await g.probe('journalacts', { hours: '8', areas: g.WATER.join(',') })).activations && (await total()) >= 2, { within: 30000, every: 1000 });
    await button('Manufacturing').click();
    await g.until('the tile to equal the journal (Manufacturing, 8 h)', async () => (await total()) === (await g.probe('journalacts', { hours: '8', areas: g.MFG.join(',') })).activations, { within: 30000, every: 1000 });
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), []);
  });

  test('Acknowledge all acknowledges on Edge and the acknowledgements are in its journal', async () => {
    await raisePumps();
    await reopen('/demo');
    await button('Water Treatment').click();
    await g.until('unacknowledged alarms to be waiting', async () => (await g.openAlarms()).filter(g.isUnacked).length >= 2, { within: 20000, every: 500 });
    const before_ = (await g.probe('journalacts', { hours: '1', areas: g.WATER.join(',') })).acknowledged;
    await button('Acknowledge all').click();
    await g.until('nothing left unacknowledged', async () => (await g.openAlarms()).filter(g.isUnacked).length === 0, { within: 15000, every: 500 });
    await g.until('the acknowledgements in the journal', async () => (await g.probe('journalacts', { hours: '1', areas: g.WATER.join(',') })).acknowledged >= before_ + 2, { within: 30000, every: 1000 });
  });

  test('Notifications routes the alarms that are active on Edge, and the journal route reads Edge\'s own journal', async () => {
    await raisePumps();
    await reopen('/notifications');
    await button('Water Treatment').click();
    // the live routing table lists every active alarm with the roster it goes to
    await g.until('the routing table to list the pump faults', async () => /High Lift Pump 1[\s\S]*Motor Fault/.test(await page.locator('body').innerText()) && /Raw Water Pump 2[\s\S]*Motor Fault/.test(await page.locator('body').innerText()), { within: 20000, every: 500 });
    const j = await g.admin('journal');
    assert.equal(j.ok, true, j.error);
    assert.equal(j.journalName, 'EdgeJournal');
    assert.ok(j.count > 0);
  });

  test('Alarm Status and the Journal list the pump faults on Edge, and Alarm Metrics counts them', async () => {
    await raisePumps();
    await reopen('/status');
    await button('Water Treatment').click();
    const faults = (t) => /High Lift Pump 1 \/ Motor Fault/.test(t) && /Raw Water Pump 2 \/ Motor Fault/.test(t);
    await g.until('both faults on the status table', async () => faults(await page.locator('[data-component="ia.display.alarmstatustable"]').innerText()), { within: 20000, every: 500 });
    await reopen('/journal');
    await g.until('both faults in the journal table', async () => faults(await page.locator('[data-component="ia.display.alarmjournaltable"]').innerText()), { within: 30000, every: 500 });
    await reopen('/metrics');
    await g.until('the Intake card to count what the alarm system holds', async () => {
      const held = (await g.openAlarms()).filter((a) => a.area === 'Intake' && g.isActive(a)).length;
      const m = (await page.locator('body').innerText()).replace(/\s+/g, ' ').match(/INTAKE (?:\S+ )*?(\d+) ACTIVE/);
      return held >= 1 && m && Number(m[1]) === held;
    }, { within: 20000, every: 500 });
  });

  test('a shift button, a roster x and Reset rosters and shifts work on Edge', async () => {
    const shift = async () => (await g.probe('userschedule', { names: 'jsmith' })).schedules.jsmith;
    const ops = async () => (await g.probe('resource', { type: 'roster-config', name: 'Operations' })).config.users.map((u) => u.userId).sort().join();
    const design = async () => { await g.probe('setschedule', { name: 'jsmith', schedule: 'Day Shift' }); await g.probe('rosterset', { name: 'Operations', users: 'achen,jsmith,rpatel' }); };
    await design();
    try {
      await reopen('/people');
      const person = page.locator('[data-component="ia.container.flex"]').filter({ has: button('Night') }).filter({ has: page.getByText('Jordan Smith', { exact: true }) }).last();
      await person.getByRole('button', { name: 'Night', exact: true }).click();
      await g.until('jsmith on Night Shift', async () => (await shift()) === 'Night Shift', { within: 10000, every: 250 });
      await reopen('/notifications');
      const row = page.locator('[data-component="ia.container.flex"]').filter({ hasText: 'Riya Patel' }).filter({ has: button('x') }).last();
      await row.getByRole('button', { name: 'x', exact: true }).click();
      await g.until('rpatel off Operations', async () => (await ops()) === 'achen,jsmith', { within: 15000, every: 500 });
      await reopen('/setup');
      await button('Set up this gateway').click();
      await g.until('nothing to do', async () => /nothing to do/.test(await g.busyLine(page).innerText()), { within: 60000, every: 500 });
      assert.equal(await shift(), 'Night Shift', 'Set up this gateway leaves the shift');
      assert.equal(await ops(), 'achen,jsmith', 'and the roster');
      await button('Reset rosters and shifts').click();
      await g.until('both back', async () => (await shift()) === 'Day Shift' && (await ops()) === 'achen,jsmith,rpatel', { within: 20000, every: 500 });
    } finally { await design(); }
  });

  test('Reset plant on Edge returns the plant to normal', async () => {
    await raisePumps();
    await reopen('/demo');
    await button('Reset plant').click();
    await g.until('scenario None and the faults cleared', async () => {
      const v = await g.tagValues(['Plant/DemoScenario', 'Distribution/HighLiftPump01/Fault', 'Intake/RawWaterPump02/Fault']);
      return v['Plant/DemoScenario'].value === 'None' && v['Distribution/HighLiftPump01/Fault'].value === false && v['Intake/RawWaterPump02/Fault'].value === false;
    }, { within: 10000, every: 250 });
  });
});
