// Setup, on the real page: every Create button, then the whole-gateway button.
//
// Each test starts from a blank gateway (the probe deletes what Setup makes),
// presses the button on the Setup screen at 1366x640, and then asks the gateway -
// not the page - whether the thing exists: config resources, tags, alarm
// definitions, journal rows. Run: node --test tests/setup.spec.js  (needs a gateway
// with the demo and the probe loaded: tests/lib/load.sh)
const { test, describe, before, after } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;

let L, page;
// The nine process areas hold the 122 plant tags; Live holds the 16 values the timer publishes for the views.
const AREAS = ['Chemical', 'Distribution', 'Filling', 'Filtration', 'Intake', 'Live', 'Mixing', 'Packaging', 'Plant', 'Utilities'];
const plantTags = (t) => Object.entries(t.perArea).filter(([a]) => a !== 'Live').reduce((n, [, c]) => n + c, 0);
const SHIFTS = ['Afternoon Shift', 'Day Shift', 'Night Shift'];
const PEOPLE = ['achen', 'dwilson', 'jsmith', 'moconnor', 'rpatel', 'shaddad', 'tnguyen'];
// Timer-written tags the PlantSim script updates every second: persisting them is what cost the disk.
const TIMER_TAGS = ['Intake/RawTurbidity', 'Mixing/BatchTemperature', 'Live/Water/ActiveAlarms'];

const reopen = async () => { if (page) await page.context().close(); page = await L.open('/setup'); };
const status = (t) => g.rowStatus(page, t);
const ready = (t) => g.until(`row "${t}" to read READY`, async () => (await status(t)) === 'READY', { within: 30000, every: 250 });

before(async () => { L = await g.launch(); });
after(async () => { await L.close(); });

describe('Setup screen, one Create button at a time, from a blank gateway', () => {
  before(async () => {
    await g.probe('wipe');
    await reopen();
  });

  test('a blank gateway shows every row MISSING with a Create button', async () => {
    for (const t of ['Database connection', 'Tag provider', 'Plant tags', 'Journal tables', 'Alarm journal profile',
      'Shift schedules', 'People', 'On-call rosters', '30 days of history']) {
      assert.equal(await status(t), 'MISSING', t);
      assert.equal(await g.setupRow(page, t).getByText('Create', { exact: true }).isVisible(), true, `${t} has Create`);
    }
    assert.equal(await status('WebDev module'), 'READY');
  });

  test('Create on Database connection makes the SQLite connection', async () => {
    await g.clickCreate(page, 'Database connection');
    await ready('Database connection');
    const r = await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' });
    assert.equal(r.exists, true);
    assert.equal(r.config.driver, 'SQLite');
    assert.match(r.config.connectURL, /^jdbc:sqlite:\$\{data\}\/alarm-demo\.db\?/);
    // and it answers: the probe opens a connection through the gateway's pool
    assert.deepEqual((await g.probe('sql', { q: 'dbfile' })).rows.length > 0, true);
  });

  test('Create on Tag provider makes the provider with the reference store off', async () => {
    await g.clickCreate(page, 'Tag provider');
    await ready('Tag provider');
    const r = await g.probe('resource', { type: 'tag-provider', name: 'AlarmDemo' });
    assert.equal(r.exists, true);
    assert.equal(r.config.profile.type, 'STANDARD');
    assert.equal(r.config.profile.enableTagReferenceStore, false);
    assert.equal(r.config.settings.valuePersistence, 'Database');
    // the provider is live: it answers a browse with no tags in it yet
    assert.equal((await g.probe('tagtree')).counts.tags, 0);
  });

  test('Create on Plant tags writes 122 tags and 76 alarms into the provider', async () => {
    await g.clickCreate(page, 'Plant tags');
    await ready('Plant tags');
    const t = await g.probe('tagtree', { paths: TIMER_TAGS.join(',') });
    assert.deepEqual(t.areas, AREAS);
    assert.equal(plantTags(t), 122);
    assert.equal(t.perArea.Live, 16);
    assert.equal(t.counts.alarms, 76);
    for (const p of TIMER_TAGS) assert.equal(t.persistence[p], 'None', `${p} must not persist`);
    const v = await g.tagValue('Plant/DemoScenario');
    assert.equal(v.good, true);
    assert.equal(v.value, 'None');
    // the PlantSim timer is writing: a value it updates every second moves
    const first = (await g.tagValue('Intake/RawTurbidity')).value;
    await g.until('RawTurbidity to change', async () => (await g.tagValue('Intake/RawTurbidity')).value !== first, { within: 20000 });
  });

  test('Create on Journal tables makes alarm_events and alarm_event_data', async () => {
    assert.equal((await g.probe('sql', { q: 'tables' })).rows.flat().includes('alarm_events'), false, 'blank before');
    await g.clickCreate(page, 'Journal tables');
    await ready('Journal tables');
    const names = (await g.probe('sql', { q: 'tables' })).rows.flat();
    assert.ok(names.includes('alarm_events'), names.join());
    assert.ok(names.includes('alarm_event_data'), names.join());
    assert.equal((await g.probe('sql', { q: 'count' })).rows[0][0], 0);
  });

  test('Create on Alarm journal profile makes a profile writing to the demo database', async () => {
    await g.clickCreate(page, 'Alarm journal profile');
    await ready('Alarm journal profile');
    const r = await g.probe('resource', { type: 'alarm-journal', name: 'AlarmDemo' });
    assert.equal(r.exists, true);
    assert.equal(r.config.profile.type, 'DATASOURCE');
    assert.equal(r.config.settings.datasource, 'AlarmDemoDB');
    assert.equal(r.config.settings.advanced.tableName, 'alarm_events');
    assert.equal(r.config.settings.advanced.dataTableName, 'alarm_event_data');
  });

  test('Create on Shift schedules makes the schedules, the seven people and the three rosters', async () => {
    await g.clickCreate(page, 'Shift schedules');
    for (const t of ['Shift schedules', 'People', 'On-call rosters']) await ready(t);
    const p = await g.probe('people');
    for (const s of SHIFTS) assert.ok(p.schedules.includes(s), `schedule ${s} in ${p.schedules}`);
    assert.deepEqual(PEOPLE.filter((u) => !p.users.map((x) => x.toLowerCase()).includes(u)), []);
    assert.deepEqual((await g.probe('resources', { type: 'roster-config' })).names.filter((n) => ['Operations', 'Maintenance', 'Management'].includes(n)).sort(),
      ['Maintenance', 'Management', 'Operations']);
    const ops = await g.probe('resource', { type: 'roster-config', name: 'Operations' });
    assert.deepEqual(ops.config.users.map((u) => u.userId).sort(), ['achen', 'jsmith', 'rpatel']);
    assert.ok(ops.config.users.every((u) => u.profile === 'default'));
  });

  test('Create on 30 days of history writes exactly the rows it reports, spread over 30 days', async () => {
    const before_ = (await g.probe('sql', { q: 'count' })).rows[0][0];
    await g.clickCreate(page, '30 days of history');
    await ready('30 days of history');
    const reported = Number((await g.busyLine(page).innerText()).match(/(\d+) journal rows written/)[1]);
    const after_ = (await g.probe('sql', { q: 'count' })).rows[0][0];
    assert.ok(reported >= 100, `reported ${reported}`);
    assert.equal(after_ - before_, reported);
    const span = (await g.probe('sql', { q: 'span' })).rows[0].map(Number);
    const days = (span[1] - span[0]) / 86400000;
    assert.ok(days > 28 && days < 31.5, `history spans ${days} days`);
    assert.ok(Number((await g.probe('sql', { q: 'days' })).rows[0][0]) >= 28);
  });

  test('every row is READY and nothing in this screen scrolls at 1366x640', async () => {
    await reopen();
    for (const t of ['Database connection', 'Tag provider', 'Plant tags', 'Journal tables', 'Alarm journal profile',
      'Shift schedules', 'People', 'On-call rosters', '30 days of history']) assert.equal(await status(t), 'READY', t);
    assert.deepEqual(await g.layoutProblems(page), []);
  });
});

describe('Setup screen, the one button, from a blank gateway', () => {
  before(async () => {
    await g.probe('wipe');
    await reopen();
  });

  test('Set up this gateway creates everything, and pressing it again changes nothing', async () => {
    await page.getByText('Set up this gateway', { exact: true }).click();
    await g.until('the busy line to report the run', async () => /created|written/.test(await g.busyLine(page).innerText()), { within: 180000, every: 1000 });
    for (const t of ['Database connection', 'Tag provider', 'Plant tags', 'Journal tables', 'Alarm journal profile',
      'Shift schedules', 'People', 'On-call rosters', '30 days of history']) await ready(t);
    // from the gateway
    assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' })).exists, true);
    assert.equal((await g.probe('resource', { type: 'tag-provider', name: 'AlarmDemo' })).exists, true);
    assert.equal((await g.probe('resource', { type: 'alarm-journal', name: 'AlarmDemo' })).exists, true);
    const t = await g.probe('tagtree');
    assert.deepEqual([plantTags(t), t.counts.alarms], [122, 76]);
    const p = await g.probe('people');
    assert.deepEqual(SHIFTS.filter((s) => !p.schedules.includes(s)), []);
    assert.equal(PEOPLE.filter((u) => p.users.map((x) => x.toLowerCase()).includes(u)).length, 7);
    const rows = (await g.probe('sql', { q: 'count' })).rows[0][0];
    assert.ok(rows >= 100, `${rows} history rows`);

    // again: nothing is created twice, and the page says so
    await page.getByText('Re-check', { exact: true }).click();
    await page.getByText('Set up this gateway', { exact: true }).click();
    await g.until('the second run to say there was nothing to do', async () => /nothing to do/.test(await g.busyLine(page).innerText()), { within: 120000, every: 500 });
    assert.equal((await g.probe('sql', { q: 'count' })).rows[0][0] >= rows, true, 'history was not wiped');
    // history is only added to by the live journal (a few events), never rebuilt
    assert.ok((await g.probe('sql', { q: 'count' })).rows[0][0] - rows < 50);
    assert.deepEqual((await g.probe('tagtree')).counts, t.counts);
  });
});
