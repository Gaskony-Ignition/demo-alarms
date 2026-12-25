// The headless admin endpoint (/system/webdev/<project>/admin?cmd=...), command by
// command. These are route tests: they call the routes, and check what each one
// did on the gateway - config resources, tag values, alarm state, journal rows -
// with the probe, never with the route's own answer alone. The pages that press the
// same code are covered in setup.spec.js and plant.spec.js.
//
// Run: node --test tests/admin.spec.js
const { test, describe, before, after } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;

let L;
const ITEMS = ['webdev', 'database', 'tagProvider', 'tags', 'journalTables', 'journalProfile', 'schedules', 'users', 'rosters', 'history'];
const ROSTER_MEMBERS = { Operations: ['achen', 'jsmith', 'rpatel'], Maintenance: ['dwilson', 'moconnor'], Management: ['shaddad', 'tnguyen'] };
const rosterMembers = async (n) => (await g.probe('resource', { type: 'roster-config', name: n })).config.users.map((u) => u.userId).sort();
const check = async () => (await g.admin('check')).check;
const byKey = (c) => Object.fromEntries(c.items.map((i) => [i.key, i]));

before(async () => { L = await g.launch(); await g.ensureSetUp(L); });
after(async () => { await L.close(); await g.quietPlant().catch(() => {}); });

describe('read-only commands', () => {
  test('version names the project and the build', async () => {
    const r = await g.admin('version');
    assert.deepEqual([r.ok, r.version, r.project], [true, 'dev', g.PROJECT]);
  });

  test('no cmd is status; status reports the water tags and the alarm roll-up from the live gateway', async () => {
    const r = await g.admin('status').then((x) => x);
    const bare = await g.getJson(g.ADMIN, {});
    assert.equal(bare.ok, true);
    assert.deepEqual(Object.keys(bare.tags).sort(), Object.keys(r.tags).sort());
    assert.equal(Object.keys(r.tags).length, 9);
    const want = await g.tagValues(Object.keys(r.tags));
    for (const [p, t] of Object.entries(r.tags)) {
      assert.equal(t.quality, 'Good', p);
      assert.equal(want[p].good, true, p);
    }
    assert.equal(r.tags['Plant/DemoScenario'].value, want['Plant/DemoScenario'].value);
    // roll-up: every active alarm the alarm system holds is either this site's or counted as "other"
    await g.quietPlant();
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true, 'Utilities/DemoScenario': 'LineJam', 'Utilities/DemoScenarioActive': true });
    await g.until('alarms on both sites', async () => {
      const a = (await g.openAlarms()).filter(g.isActive);
      return a.some((x) => g.WATER.includes(x.area)) && a.some((x) => g.MFG.includes(x.area));
    }, { within: 30000, every: 500 });
    await g.until('status to agree with the alarm system', async () => {
      const active = (await g.openAlarms()).filter(g.isActive);
      const water = active.filter((x) => g.WATER.includes(x.area));
      const s = (await g.admin('status')).alarms;
      return s.total === water.length && s.other === active.length - water.length
        && s.unacked === water.filter(g.isUnacked).length && s.areas.Intake.total === water.filter((x) => x.area === 'Intake').length;
    }, { within: 15000, every: 500 });
    await g.quietPlant();
  });

  test('unknown commands are refused by name', async () => {
    const r = await g.admin('nope');
    assert.deepEqual([r.ok, r.error], [false, 'unknown cmd: nope']);
  });

  test('persistence reports each tag its own valuePersistence, <unset> for the provider default', async () => {
    const paths = ['Intake/RawTurbidity', 'Mixing/BatchTemperature', 'Live/Water/ActiveAlarms', 'Plant/DemoScenario'];
    const r = await g.admin('persistence', { paths: paths.join(',') });
    const want = (await g.probe('tagtree', { paths: paths.join(',') })).persistence;
    assert.equal(r.ok, true);
    assert.deepEqual(r.persistence, want);
    assert.equal(r.persistence['Intake/RawTurbidity'], 'None');
    assert.equal(r.persistence['Plant/DemoScenario'], '<unset>');
    // a path that is not a tag is an error, not an empty answer
    const bad = await g.admin('persistence', { paths: 'No/Such/Tag' });
    assert.equal(bad.ok, false);
    assert.match(bad.error, /no such tag: No\/Such\/Tag/);
  });

  test('rosters returns the three rosters with the members the gateway holds, and the seven people', async () => {
    const r = await g.admin('rosters');
    assert.equal(r.ok, true);
    assert.deepEqual(r.gatewayRosters.slice().sort(), ['Maintenance', 'Management', 'Operations']);
    for (const c of r.cards) assert.deepEqual(c.members.map((m) => m.username).sort(), await rosterMembers(c.roster), c.roster);
    assert.equal(r.cards.length, 3);
    assert.equal(r.people.length, 7);
    assert.equal(r.duty.total, 7);
    const sched = (await g.probe('people')).schedules;
    for (const p of r.people) assert.ok(sched.includes(p.schedule) || p.schedule === 'Always', `${p.username}: ${p.schedule}`);
  });

  test('journal reads the events back through the profile: the count is what the journal holds', async () => {
    // Both read the last 8 hours up to now, and the plant keeps journaling (it faults at random), so a probe read made
    // after the route can count a few more events (206 against 209 on the oci rig). Read the probe on both sides of
    // the route and wait for a moment when the journal did not change across it; then the route must match exactly.
    let r, count;
    await g.until('a journal that holds still across the route call', async () => {
      const b = (await g.probe('journalcount', { hours: '8' })).count;
      r = await g.admin('journal');
      count = b;
      return b === (await g.probe('journalcount', { hours: '8' })).count;
    }, { within: 30000, every: 500 });
    assert.equal(r.ok, true);
    assert.equal(r.journalName, 'AlarmDemo');
    assert.equal(r.count, count);
    assert.ok(r.count > 0);
    assert.ok(r.sample.length > 0 && r.sample.length <= 5);
    // a profile that does not exist is an error, which is how it is told from an empty one
    assert.equal((await g.admin('journal', { name: 'NoSuchProfile' })).ok, false);
  });

  test('summary counts the demo rows by priority and event type, and the counts add up to the table', async () => {
    const r = await g.admin('summary');
    assert.equal(r.ok, true);
    const total = r.summary.reduce((n, x) => n + x.n, 0);
    assert.equal(total, (await g.probe('sql', { q: 'count' })).rows[0][0]);
    assert.deepEqual([...new Set(r.summary.map((x) => x.eventtype))].sort(), [0, 1, 2]);
  });

  test('analytics: the priority mix, the rate series and the KPI total are the same alarms the journal table holds', async () => {
    for (const [siteName, areas] of [['Water', g.WATER], ['Manufacturing', g.MFG]]) {
      const r = await g.admin('analytics', { site: siteName, hours: '8760', days: '30' });
      assert.equal(r.ok, true);
      const want = (await g.probe('activations', { areas: areas.join(','), hours: '8760' })).byPriority;
      assert.deepEqual(r.priorityMix, want, `${siteName} priority mix`);
      const total = Object.values(want).reduce((a, b) => a + b, 0);
      assert.ok(total > 100, `${siteName}: ${total} activations`);
      assert.equal(r.kpis.total, total);
      assert.equal(r.series.rateTotal, total);
      assert.equal(r.series.dailyLoad, 30);
      assert.ok(r.series.dailyLoadTotal > 0 && r.series.dailyLoadTotal <= total);
      assert.ok(r.kpis.unackedPct >= 0 && r.kpis.unackedPct <= 100, `unackedPct ${r.kpis.unackedPct}`);
      assert.ok(r.pareto.length > 0 && r.pareto.length <= 5);
    }
    // one site's alarms never show in the other's numbers
    const w = await g.admin('analytics', { site: 'Water', hours: '8760' });
    const m = await g.admin('analytics', { site: 'Manufacturing', hours: '8760' });
    assert.notEqual(w.kpis.total, m.kpis.total);
  });

  test('parity: the SQL and journal analytics agree, including over alarms raised and acknowledged live', async () => {
    // live alarms are journalled by the alarm system itself, which writes each transition differently from the backfill
    await g.quietPlant();
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true });
    await g.until('pump alarms active', async () => (await g.openAlarms()).filter((a) => g.isActive(a) && /Motor Fault/.test(a.source)).length >= 2, { within: 20000, every: 500 });
    const t0 = Date.now() - 120000;
    const waiting = (await g.openAlarms()).filter((a) => g.isActive(a) && /Motor Fault/.test(a.source)).map((a) => a.source);
    await g.probe('ackall');
    await g.quietPlant();
    // The simulated plant keeps raising alarms of its own while parity reads SQL and then the journal, so every window
    // ends at one fixed time: the gateway's clock now, as parity itself reports it. What the journal holds before that
    // time is settled first; whatever the plant raises after it is outside both answers.
    const end = (await g.admin('parity', { site: 'Water', hours: '1' })).window.end;
    assert.ok(end > t0, `window end ${end}`);
    // The journal writes through store-and-forward, so an acknowledgement is in the table a moment after it is in the
    // alarm system: wait for them, then for the table's count before the end time to stop moving (two equal readings,
    // a second apart).
    await g.until('the acknowledgements to be in the journal table', async () => {
      const rows = (await g.probe('sql', { q: 'acks', since: String(t0) })).rows;
      return waiting.every((src) => rows.some((r) => r[0] === src));
    }, { within: 30000, every: 500 });
    let last = -1;
    await g.until('the journal table before the end time to stop changing', async () => {
      const n = (await g.probe('sql', { q: 'countbetween', since: String(t0), until: String(end) })).rows[0][0];
      const same = n === last;
      last = n;
      return same;
    }, { within: 30000, every: 1000 });
    for (const q of [{ site: 'Water', hours: '1' }, { site: 'Water', hours: '24' }, { site: 'Manufacturing', hours: '24' }, { site: 'Water', hours: '8760' }]) {
      const r = await g.admin('parity', { ...q, end: String(end) });
      assert.equal(r.comparable, true);
      assert.equal(r.window.end, end, 'the comparison used the frozen end time');
      assert.deepEqual(r.results.filter((x) => !x.match), [], `parity ${JSON.stringify(q)}`);
      assert.equal(r.ok, true);
    }
    const k = (await g.admin('analytics', { site: 'Water', hours: '1' })).kpis;
    assert.ok(k.total >= 2 && k.unackedPct >= 0 && k.unackedPct <= 100, JSON.stringify(k));
  });

  test('parity: an alarm raised after the end time, and an acknowledgement after it, are outside both answers', async () => {
    // Before the end: one pump fault, active and unacknowledged. After it: that fault acknowledged and another pump
    // faulted. Frozen at the end, both answers must count the first fault unacknowledged and leave the second out.
    const A = 'Distribution/HighLiftPump01/Fault', B = 'Intake/RawWaterPump02/Fault';
    const has = (src, path) => src.includes(`/tag:${path.replace(/\/Fault$/, '')}/`) && /Motor Fault/.test(src);
    await g.quietPlant();
    const t0 = Date.now() - 120000;
    await g.writeTags({ [A]: true });
    const events = async () => (await g.probe('sql', { q: 'events', since: String(t0) })).rows.map(([source, type, at]) => ({ source, type, at }));
    await g.until('the first fault activated in the journal table', async () => (await events()).some((e) => e.type === 0 && has(e.source, A)), { within: 30000, every: 500 });
    const end = (await g.admin('parity', { site: 'Water', hours: '1' })).window.end;
    assert.ok((await events()).some((e) => e.type === 0 && has(e.source, A) && e.at < end), 'the first fault was raised before the end');
    await g.probe('ackall');
    await g.writeTags({ [B]: true });
    await g.until('the acknowledgement after the end and the second fault in the journal table', async () => {
      const ev = await events();
      return ev.some((e) => e.type === 2 && has(e.source, A) && e.at >= end) && ev.some((e) => e.type === 0 && has(e.source, B) && e.at >= end);
    }, { within: 30000, every: 500 });
    let last = -1;
    await g.until('the journal table before the end time to stop changing', async () => {
      const n = (await g.probe('sql', { q: 'countbetween', since: String(t0), until: String(end) })).rows[0][0];
      const same = n === last;
      last = n;
      return same;
    }, { within: 30000, every: 1000 });
    const r = await g.admin('parity', { site: 'Water', hours: '1', end: String(end), detail: '1' });
    assert.equal(r.window.end, end);
    assert.deepEqual(r.results.filter((x) => !x.match).map((x) => ({ name: x.name, sql: x.sql, journal: x.journal })), [], 'SQL and journal agree over the frozen window');
    // the expected total is the Water activations the table holds in the hour before the end, read with plain SQL
    const water = (await g.probe('sql', { q: 'events', since: String(end - 3600000) })).rows
      .filter(([source, type, at]) => type === 0 && at < end && g.WATER.some((a) => source.includes(`/tag:${a}/`))).length;
    const kp = r.results.find((x) => x.name === 'kpis').answers;
    assert.equal(kp.sql.total, water, `SQL total ${kp.sql.total}, table before the end ${water}: the second fault is outside it`);
    assert.equal(kp.journal.total, water, `journal total ${kp.journal.total}, table before the end ${water}`);
    assert.ok(kp.sql.unackedPct > 0, `the first fault is unacknowledged at the end (unackedPct ${kp.sql.unackedPct})`);
    // and the first fault itself is in the never-acknowledged list: its acknowledgement came after the end
    const firstFault = 'Distribution / High Lift Pump 1 / Motor Fault';   // A's Display Path (tags/build_tags.py)
    const top = r.results.find((x) => x.name === 'topUnacked').answers;
    for (const side of ['sql', 'journal']) {
      const own = top[side].find(([name]) => name === firstFault);
      assert.ok(own && own[1] >= 1, `${side} topUnacked has the first fault's row: ${JSON.stringify(top[side])}`);
    }
    await g.quietPlant();
  });
});

describe('commands that change the plant', () => {
  test('scenario selects a scenario on its own site; an unknown name selects None', async () => {
    await g.quietPlant();
    assert.deepEqual(await g.admin('scenario', { name: 'Storm' }), { ok: true, scenario: 'Storm' });
    let v = await g.tagValues(['Plant/DemoScenario', 'Plant/DemoScenarioActive', 'Utilities/DemoScenario']);
    assert.deepEqual([v['Plant/DemoScenario'].value, v['Plant/DemoScenarioActive'].value, v['Utilities/DemoScenario'].value], ['Storm', true, 'None']);
    assert.equal((await g.admin('scenario', { name: 'LineJam' })).scenario, 'LineJam');
    assert.equal((await g.tagValue('Utilities/DemoScenario')).value, 'LineJam');
    assert.equal((await g.tagValue('Plant/DemoScenario')).value, 'Storm', 'the other site is untouched');
    assert.equal((await g.admin('scenario', { name: 'Bogus' })).scenario, 'None');
    assert.equal((await g.tagValue('Utilities/DemoScenario')).value, 'None');
    assert.equal((await g.admin('scenario', { name: 'CommsLoss' })).scenario, 'CommsLoss');
    v = await g.tagValues(['Plant/DemoScenario', 'Utilities/DemoScenario']);
    assert.deepEqual([v['Plant/DemoScenario'].value, v['Utilities/DemoScenario'].value], ['CommsLoss', 'CommsLoss']);
  });

  test('reset clears the scenarios and the injected faults', async () => {
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true, 'Utilities/DemoScenario': 'LineJam', 'Utilities/DemoScenarioActive': true,
      'Distribution/HighLiftPump01/Fault': true, 'Packaging/CasePacker/Jam': true });
    assert.deepEqual(await g.admin('reset'), { ok: true, reset: true });
    const v = await g.tagValues(['Plant/DemoScenario', 'Plant/DemoScenarioActive', 'Utilities/DemoScenario', 'Utilities/DemoScenarioActive', 'Distribution/HighLiftPump01/Fault', 'Packaging/CasePacker/Jam']);
    assert.deepEqual(Object.values(v).map((x) => x.value), ['None', false, 'None', false, false, false]);
  });

  test('ackall acknowledges every unacknowledged alarm, says exactly how many, and leaves none', async () => {
    await g.quietPlant();
    // Two faults and no scenario: the alarm set is two and stays two for far longer than this test (scenarios add
    // follow-on alarms after about half a minute).
    await g.writeTags({ 'Distribution/HighLiftPump01/Fault': true, 'Intake/RawWaterPump02/Fault': true });
    await g.until('exactly two unacknowledged alarms', async () => (await g.openAlarms()).filter(g.isUnacked).length === 2, { within: 20000, every: 250 });
    const waiting = (await g.openAlarms()).filter(g.isUnacked).length;
    const r = await g.admin('ackall');
    assert.equal(r.ok, true);
    assert.equal(r.acknowledged, waiting, `acknowledged ${r.acknowledged}, waiting ${waiting}`);
    assert.equal((await g.openAlarms()).filter(g.isUnacked).length, 0);
    // nothing left to acknowledge: the next call says 0
    assert.equal((await g.admin('ackall')).acknowledged, 0);
    await g.quietPlant();
  });

  test('backfill rewrites the demo history: the rows it reports are the rows in the table, over the days asked', async () => {
    const r = await g.admin('backfill', { days: '3', perDay: '10' });
    assert.equal(r.ok, true);
    assert.equal(r.days, 3);
    const count = (await g.probe('sql', { q: 'count' })).rows[0][0];
    assert.ok(r.rowsWritten > 0);
    // the live journal may add a few events beside the backfill
    assert.ok(count >= r.rowsWritten && count - r.rowsWritten < 30, `table ${count}, reported ${r.rowsWritten}`);
    const span = (await g.probe('sql', { q: 'span' })).rows[0].map(Number);
    const days = (span[1] - span[0]) / 86400000;
    assert.ok(days > 2 && days < 3.5, `spans ${days} days`);
    // put the 30 days back for everything else
    const full = await g.admin('backfill', { days: '30', perDay: '85' });
    assert.equal(full.ok, true);
    assert.ok((await g.probe('sql', { q: 'count' })).rows[0][0] >= full.rowsWritten);
  });
});

describe('commands that set up the gateway, from a blank gateway', () => {
  before(async () => { await g.wipe(); });
  after(async () => { await g.ensureSetUp(L); });

  test('check reports every item and changes nothing', async () => {
    const c = await check();
    assert.deepEqual(c.items.map((i) => i.key), ITEMS);
    assert.equal(c.ok, false);
    const k = byKey(c);
    assert.equal(k.webdev.ok, true);
    for (const key of ITEMS.slice(1)) assert.equal(k[key].ok, false, key);
    for (const key of ITEMS.slice(1)) assert.equal(k[key].fixable, true, key);
    assert.equal(k.webdev.fixable, false);
    assert.deepEqual(c.edition, { isEdge: false, hasDatabase: true, describe: c.edition.describe });
    assert.equal(c.version, 'dev');
    // nothing was created by looking
    assert.equal((await g.probe('resource', { type: 'tag-provider', name: 'AlarmDemo' })).exists, false);
    assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' })).exists, false);
    assert.deepEqual((await g.probe('resources', { type: 'roster-config' })).names, []);
  });

  test('fix creates one item, in dependency order, and each is what the gateway then holds', async () => {
    const fix = async (name) => { const r = await g.admin('fix', { name }); assert.equal(r.ok, true, `${name}: ${r.error}`); return r.fixed; };
    assert.match(await fix('database'), /AlarmDemoDB.*created/);
    assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' })).config.driver, 'SQLite');
    assert.match(await fix('tagProvider'), /tag provider 'AlarmDemo' created/);
    assert.equal((await g.probe('resource', { type: 'tag-provider', name: 'AlarmDemo' })).exists, true);
    assert.match(await fix('tags'), /wrote 9 areas/);
    assert.equal((await g.probe('tagtree')).counts.alarms, 76);
    assert.match(await fix('journalTables'), /alarm_events and alarm_event_data created/);
    assert.ok((await g.probe('sql', { q: 'tables' })).rows.flat().includes('alarm_event_data'));
    assert.match(await fix('journalProfile'), /profile 'AlarmDemo' created/);
    assert.equal((await g.probe('resource', { type: 'alarm-journal', name: 'AlarmDemo' })).config.settings.datasource, 'AlarmDemoDB');
    assert.match(await fix('schedules'), /schedules, people and on-call rosters created/);
    assert.deepEqual((await g.probe('resources', { type: 'roster-config' })).names.sort(), ['Maintenance', 'Management', 'Operations']);
    assert.match(await fix('history'), /\d+ journal rows written/);
    assert.ok((await g.probe('sql', { q: 'count' })).rows[0][0] >= 100);
    assert.equal((await check()).ok, true);
  });

  test('fix refuses an item that cannot be created and one that does not exist', async () => {
    const a = await g.admin('fix', { name: 'webdev' });
    assert.equal(a.ok, false);
    assert.match(a.error, /webdev cannot be created from the project/);
    const b = await g.admin('fix', { name: 'nothing' });
    assert.equal(b.ok, false);
    assert.match(b.error, /no such setup item: nothing/);
  });

  test('setup creates what is missing and is safe to run twice; force puts edited rosters back', async () => {
    await g.wipe();
    const first = await g.admin('setup');
    assert.equal(first.ok, true);
    assert.equal(first.setup.ok, true, JSON.stringify(first.setup.errors));
    assert.ok(first.setup.changed.length >= 6, JSON.stringify(first.setup.changed));
    assert.equal((await g.probe('resource', { type: 'tag-provider', name: 'AlarmDemo' })).exists, true);
    assert.deepEqual([(await g.probe('tagtree')).counts.alarms, (await g.probe('people')).users.length >= 7], [76, true]);
    const rows = (await g.probe('sql', { q: 'count' })).rows[0][0];
    assert.ok(rows >= 100);

    const second = await g.admin('setup');
    assert.deepEqual(second.setup.changed, []);
    assert.equal(second.setup.ok, true);
    assert.ok((await g.probe('sql', { q: 'count' })).rows[0][0] - rows < 60, 'history was not rebuilt');

    // an edited roster survives a plain setup and is reset by force
    await g.probe('rosterset', { name: 'Operations', users: 'jsmith' });
    await g.admin('setup');
    assert.deepEqual(await rosterMembers('Operations'), ['jsmith']);
    const forced = await g.admin('setup', { force: '1' });
    assert.equal(forced.ok, true);
    assert.deepEqual(await rosterMembers('Operations'), ROSTER_MEMBERS.Operations);
  });
});

describe('the connection setting and createdb', () => {
  const restore = async () => { await g.admin('db', { name: 'AlarmDemoDB' }); await g.probe('dropdb', { name: 'TestDemoDB2' }); };
  after(restore);

  test('db reads the connection the demo uses and sets it; check follows', async () => {
    const r = await g.admin('db');
    assert.equal(r.ok, true);
    assert.equal(r.db.db, 'AlarmDemoDB');
    assert.ok(r.connections.includes('AlarmDemoDB'));
    const set = await g.admin('db', { name: 'TestElsewhere' });
    assert.equal(set.db.db, 'TestElsewhere');
    assert.equal(set.db.settingsPresent, true);
    const k = byKey(await check());
    assert.equal(k.database.ok, false);
    assert.match(k.database.detail, /connection 'TestElsewhere' did not answer/);
    assert.equal((await g.admin('db', { name: 'AlarmDemoDB' })).db.db, 'AlarmDemoDB');
    assert.equal(byKey(await check()).database.ok, true);
  });

  test('createdb refuses a name that exists and makes a new SQLite connection under another', async () => {
    const dup = await g.admin('createdb');
    assert.equal(dup.ok, false);
    assert.match(dup.error, /a connection called 'AlarmDemoDB' already exists/);
    const made = await g.admin('createdb', { name: 'TestDemoDB2' });
    assert.equal(made.ok, true, made.error);
    assert.match(made.result, /connection 'TestDemoDB2' created/);
    const r = await g.probe('resource', { type: 'database-connection', name: 'TestDemoDB2' });
    assert.equal(r.config.driver, 'SQLite');
    // the original is untouched
    assert.equal((await g.probe('resource', { type: 'database-connection', name: 'AlarmDemoDB' })).exists, true);
  });
});
