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
const DESIGN = { achen: 'Night Shift', dwilson: 'Day Shift', jsmith: 'Day Shift', moconnor: 'Afternoon Shift', rpatel: 'Afternoon Shift', shaddad: 'Always', tnguyen: 'Day Shift' };
const PEOPLE = ['achen', 'dwilson', 'jsmith', 'moconnor', 'rpatel', 'shaddad', 'tnguyen'];
// Timer-written tags the PlantSim script updates every second: persisting them is what cost the disk.
const TIMER_TAGS = ['Intake/RawTurbidity', 'Mixing/BatchTemperature', 'Live/Water/ActiveAlarms'];

const reopen = async () => { if (page) await page.context().close(); page = await L.open('/setup'); };
const status = (t) => g.rowStatus(page, t);
const ready = (t, within = 8000) => g.until(`row "${t}" to read READY`, async () => (await status(t)) === 'READY', { within, every: 250 });

before(async () => { L = await g.launch(); });
after(async () => { await L.close(); });

describe('Setup screen, one Create button at a time, from a blank gateway', () => {
  before(async () => {
    await g.wipe();
    await reopen();
  });

  test('a blank gateway shows every row MISSING with a Create button', async () => {
    for (const t of ['Database connection', 'Tag provider', 'Plant tags', 'Journal tables', 'Alarm journal profile',
      'Shift schedules', 'People', 'On-call rosters', '30 days of history']) {
      assert.equal(await status(t), 'MISSING', t);
      assert.equal(await g.setupRow(page, t).getByText('Create', { exact: true }).isVisible(), true, `${t} has Create`);
    }
    assert.equal(await status('WebDev module'), 'READY');
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), [], 'and nothing scrolls with every Create button showing');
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
    // the schedules carry the shift times, not just the names
    const night = await g.probe('resource', { type: 'schedule', name: 'Night Shift' });
    assert.equal(night.config.settings.allDayTime, '22:00-24:00,0:00-6:00');
    assert.equal((await g.probe('resource', { type: 'schedule', name: 'Day Shift' })).config.settings.allDayTime, '6:00-14:00');
    const ops = await g.probe('resource', { type: 'roster-config', name: 'Operations' });
    assert.deepEqual(ops.config.users.map((u) => u.userId).sort(), ['achen', 'jsmith', 'rpatel']);
    assert.ok(ops.config.users.every((u) => u.profile === 'default'));
    // and each person is on the shift the demo is designed around
    assert.deepEqual((await g.probe('userschedule', { names: PEOPLE.join(',') })).schedules, DESIGN);
  });

  test('Create on 30 days of history writes exactly the rows it reports, spread over 30 days', async () => {
    const before_ = (await g.probe('sql', { q: 'count' })).rows[0][0];
    await g.clickCreate(page, '30 days of history');
    // The backfill writes about 8,800 rows and the row re-checks through the journal afterwards: on a fresh 8.3.11
    // gateway the inserts ended at 8.2 s and the row read READY at 11.2 s, past the 8 s the other rows get.
    await ready('30 days of history', 30000);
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
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), []);
  });
});

describe('Setup screen, the one button, from a blank gateway', () => {
  before(async () => {
    await g.wipe();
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

describe('Setup screen, the other buttons, on a gateway that is set up', () => {
  const ROSTERS_ORIGINAL = { Operations: ['achen', 'jsmith', 'rpatel'] };
  const members = async (n) => (await g.probe('resource', { type: 'roster-config', name: n })).config.users.map((u) => u.userId).sort();
  before(async () => { await g.ensureSetUp(L); await reopen(); });
  after(async () => { await g.ensureSetUp(L); });

  test('Re-check reads the gateway again: a roster deleted behind the page shows MISSING only after it, and Create brings it back', async () => {
    assert.equal(await status('On-call rosters'), 'READY');
    await g.probe('delroster', { name: 'Operations' });
    // the screen is bound to its last check, so it still says READY
    assert.equal(await status('On-call rosters'), 'READY');
    await page.getByText('Re-check', { exact: true }).click();
    await g.until('the rosters row to read MISSING', async () => (await status('On-call rosters')) === 'MISSING', { within: 8000, every: 250 });
    assert.match(await g.rowDetail(page, 'On-call rosters'), /missing: Operations/);
    await g.clickCreate(page, 'On-call rosters');
    await ready('On-call rosters');
    assert.deepEqual(await members('Operations'), ROSTERS_ORIGINAL.Operations);
  });

  test('Create on People brings back a deleted person on their own shift; nobody else is moved, by it, by Create on rosters or by Set up this gateway', async () => {
    const shifts = async () => (await g.probe('userschedule', { names: PEOPLE.join(',') })).schedules;
    const MOVED = { ...DESIGN, jsmith: 'Night Shift', tnguyen: 'Always' };
    const missing = async (row, what) => {
      await page.getByText('Re-check', { exact: true }).click();
      await g.until(`the ${row} row to read MISSING`, async () => (await status(row)) === 'MISSING', { within: 8000, every: 250 });
      assert.match(await g.rowDetail(page, row), new RegExp(`missing: ${what}`));
    };
    await reopen();
    try {
      // the choices made on the People & Shifts and Notifications screens
      await g.probe('setschedule', { name: 'jsmith', schedule: 'Night Shift' });
      await g.probe('setschedule', { name: 'tnguyen', schedule: 'Always' });
      await g.probe('rosterset', { name: 'Maintenance', users: 'dwilson' });

      await g.probe('deluser', { name: 'moconnor' });
      await missing('People', 'moconnor');
      await g.clickCreate(page, 'People');
      await ready('People');
      assert.deepEqual(await shifts(), MOVED, 'after Create on People');

      await g.probe('delroster', { name: 'Management' });
      await missing('On-call rosters', 'Management');
      await g.clickCreate(page, 'On-call rosters');
      await ready('On-call rosters');
      assert.deepEqual(await members('Management'), ['shaddad', 'tnguyen']);
      assert.deepEqual(await shifts(), MOVED, 'after Create on On-call rosters');

      await g.probe('delroster', { name: 'Management' });
      await missing('On-call rosters', 'Management');
      await page.getByText('Set up this gateway', { exact: true }).click();
      await ready('On-call rosters', 30000);
      assert.deepEqual(await shifts(), MOVED, 'after Set up this gateway');
      assert.deepEqual(await members('Maintenance'), ['dwilson'], 'an edited roster is left as it was');
    } finally {
      for (const [name, schedule] of Object.entries(DESIGN)) await g.probe('setschedule', { name, schedule }).catch(() => {});
      await g.probe('rosterset', { name: 'Maintenance', users: 'dwilson,moconnor' });
    }
  });

  test('Create on Database connection leaves another engine\'s connection alone and makes a SQLite one beside it', async () => {
    await g.probe('makedb', { name: 'TestPostgres', driver: 'PostgreSQL' });
    const config = async () => JSON.stringify((await g.probe('resource', { type: 'database-connection', name: 'TestPostgres' })).config);
    const was = await config();
    try {
      await g.admin('db', { name: 'TestPostgres' });
      await reopen();
      assert.equal(await status('Database connection'), 'MISSING');
      await g.clickCreate(page, 'Database connection');
      await ready('Database connection', 20000);
      assert.match(await g.busyLine(page).innerText(), /'TestPostgres' is a PostgreSQL connection and was left untouched/);
      // AlarmDemoDB is taken on this gateway, so the new one has the spare name, and the demo is pointed at it
      assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB_SQLite' })).config.driver, 'SQLite');
      assert.equal((await g.probe('settingsfile')).config.db, 'AlarmDemoDB_SQLite');
      assert.equal(await config(), was);
    } finally {
      await g.admin('db', { name: 'AlarmDemoDB' });
      await g.probe('dropdb', { name: 'TestPostgres' });
      await g.probe('dropdb', { name: 'AlarmDemoDB_SQLite' });
    }
  });

  test('Use this one points the demo at the connection named in the box, and nothing else', async () => {
    await g.probe('makedb', { name: 'TestDemoDB2' });
    const box = page.getByPlaceholder('database connection name');
    const use = async (name) => {
      await box.click();
      await box.press('Control+a');
      await box.pressSequentially(name, { delay: 20 });
      await box.press('Enter'); // the box commits its value on Enter or blur
      await page.getByText('Use this one', { exact: true }).click();
    };
    try {
      await use('TestDemoDB2');
      await g.until('the settings file to name it', async () => (await g.probe('settingsfile')).config?.db === 'TestDemoDB2', { within: 8000, every: 250 });
      // the demo now reads and writes through the other connection: its row answers, the journal profile (still
      // on the first) no longer matches, and the demo's own tables are not on the new one
      await g.until('the database row to name it', async () => /connection 'TestDemoDB2' answered/.test(await g.rowDetail(page, 'Database connection')), { within: 8000, every: 250 });
      await g.until('the profile row to disagree', async () => /writes to 'AlarmDemoDB', not 'TestDemoDB2'/.test(await g.rowDetail(page, 'Alarm journal profile')), { within: 8000, every: 250 });
      assert.match(await page.getByText(/settings are kept at/).innerText(), /from the settings file/);
      // the first connection and the demo's data were not touched
      assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' })).exists, true);
    } finally {
      await use('AlarmDemoDB');
      await g.until('the settings file to name the first again', async () => (await g.probe('settingsfile')).config?.db === 'AlarmDemoDB', { within: 8000, every: 250 });
      await g.probe('dropdb', { name: 'TestDemoDB2' });
    }
    await g.until('the profile row to agree again', async () => (await status('Alarm journal profile')) === 'READY', { within: 8000, every: 250 });
  });

  test('Reset rosters and shifts puts the rosters and everyone back on the shifts the demo was designed around', async () => {
    await g.probe('rosterset', { name: 'Operations', users: 'jsmith' });
    await g.probe('setschedule', { name: 'jsmith', schedule: 'Night Shift' });
    await g.probe('setschedule', { name: 'tnguyen', schedule: 'Always' });
    await page.getByText('Reset rosters and shifts', { exact: true }).click();
    await g.until('the rosters back', async () => JSON.stringify(await members('Operations')) === JSON.stringify(ROSTERS_ORIGINAL.Operations), { within: 15000, every: 500 });
    await g.until('the shifts back', async () => {
      const s = (await g.probe('userschedule', { names: 'jsmith,tnguyen,achen' })).schedules;
      return s.jsmith === 'Day Shift' && s.tnguyen === 'Day Shift' && s.achen === 'Night Shift';
    }, { within: 15000, every: 500 });
    assert.match(await g.busyLine(page).innerText(), /shift schedules, people and on-call rosters created/);
  });

  test('Rebuild 30-day history replaces the history with 30 days of it and reports the rows it wrote', async () => {
    // start from a short history so the button has something to change (set up through the probe-free route: it is not under test)
    await g.admin('backfill', { days: '3', perDay: '10' });
    await g.until('the short history', async () => { const sp = (await g.probe('sql', { q: 'span' })).rows[0].map(Number); return (sp[1] - sp[0]) / 86400000 < 3.5; }, { within: 15000, every: 500 });
    const short = (await g.probe('sql', { q: 'span' })).rows[0].map(Number);
    assert.ok((short[1] - short[0]) / 86400000 < 3.5, 'the history starts out short');
    await page.getByText('Rebuild 30-day history', { exact: true }).click();
    await g.until('the rebuild to report', async () => /history rebuilt: \d+ journal rows/.test(await g.busyLine(page).innerText()), { within: 60000, every: 500 });
    const reported = Number((await g.busyLine(page).innerText()).match(/history rebuilt: (\d+) journal rows/)[1]);
    const count = (await g.probe('sql', { q: 'count' })).rows[0][0];
    assert.ok(count >= reported && count - reported < 50, `table ${count}, reported ${reported}`);
    const span = (await g.probe('sql', { q: 'span' })).rows[0].map(Number);
    const days = (span[1] - span[0]) / 86400000;
    assert.ok(days > 28 && days < 31.5, `history spans ${days} days`);
    assert.ok(reported > 1000);
  });
});

describe('Setup screen, the download row', () => {
  const row = () => page.locator('[data-component="ia.container.flex"].psc-ad-download');
  const rail = async (shut) => {
    await page.getByText('☰', { exact: true }).click();
    await g.until(shut ? 'the rail' : 'the full sidebar', async () => ((await page.locator('[data-component-path="L[0].0"]').boundingBox()).width < 80) === shut, { within: 10000, every: 200 });
  };
  // The row is on screen whole, no text of it is cut, and nothing on the page scrolls.
  const fits = async (what) => {
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), [], what);
    const cut = await row().evaluate((r) => {
      const b = r.getBoundingClientRect();
      const bad = [r, ...r.querySelectorAll('*')].filter((e) => {
        const q = e.getBoundingClientRect();
        return e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 || e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0
          || q.width > 0 && (q.top < b.top - 1 || q.bottom > b.bottom + 1 || q.right > b.right + 1);
      }).map((e) => String(e.className));
      return { bad, inside: b.height > 30 && b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth };
    });
    assert.deepEqual(cut, { bad: [], inside: true }, what);
  };
  before(async () => { await g.ensureSetUp(L); });

  test('signed out it asks for a sign-in and gives no file; signed in it gives the project, and the page never scrolls, sidebar open or shut', async () => {
    await reopen();
    const files = [];
    page.on('download', (d) => files.push(d));
    // the words for this edition come with the checklist, a moment after the page
    await g.until('the row to ask for a sign-in', async () => /Sign in to download this project\. Import it under Projects on another gateway, then open Setup/.test(await row().innerText()), { within: 20000, every: 200 });
    await fits('signed out, sidebar open');
    await rail(true);
    await fits('signed out, sidebar shut');
    await rail(false);

    await g.signIn(page); // presses the row's own Sign in
    assert.equal(files.length, 0, 'pressing it signed out gave no file');
    assert.doesNotMatch(await row().innerText(), /Sign in/);
    await fits('signed in, sidebar open');
    await rail(true);
    await fits('signed in, sidebar shut');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await g.until('the file', async () => files.length === 1, { within: 30000, every: 200 });
    assert.match(files[0].suggestedFilename(), new RegExp(`^${g.PROJECT}-(dev|v\\d+\\.\\d+\\.\\d+)\\.zip$`));
    const head = require('node:fs').readFileSync(await files[0].path()).subarray(0, 2).toString();
    assert.equal(head, 'PK', 'a zip');
    await fits('after the download');

    // Signed out, no address gives a file: not the one the browser was just sent to, and not the gateway's own.
    for (const url of [files[0].url(), `${g.GATEWAY}/data/api/v1/projects/export/${g.PROJECT}`, `${g.GATEWAY}/data/perspective/fetch/${g.PROJECT}/`,
      `${g.ADMIN}?cmd=download`, `${g.ADMIN}?cmd=export`, `${g.GATEWAY}/system/webdev/${g.PROJECT}/projectdownload`]) {
      const res = await fetch(url, { headers: { Connection: 'close' } });
      const body = Buffer.from(await res.arrayBuffer());
      assert.notEqual(body.subarray(0, 2).toString(), 'PK', `${new URL(url).pathname} gave a zip`);
      assert.ok([401, 403, 404].includes(res.status) || /unknown cmd/.test(body.toString()), `${new URL(url).pathname}: HTTP ${res.status}`);
    }
  });
});
