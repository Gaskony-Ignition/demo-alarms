// Upgrading a gateway from the published release: what people changed on it is still there afterwards. The changes are
// made on the published release's own pages; the new build goes in with UPGRADE_CMD; the gateway is read through the
// probe before and after. Run it with tests/lib/upgrade.sh standard|edge, which brings up the gateway.
const { test, describe, before, after } = require('node:test');
const { execFileSync } = require('node:child_process');
const g = require('./lib/gw.js');
const { assert } = g;

const EDGE = g.PROVIDER === 'edge';
const OTHER = 'TestSiteDB'; // the connection the demo is pointed at instead of its own
const USERS = 'jsmith,achen,rpatel,dwilson,moconnor,shaddad,tnguyen';
let L, page, changed;
const button = (name) => page.getByRole('button', { name, exact: true });
// One session, moved between screens by the sidebar: Edge allows few, and keeps a closed page's for a while.
const SCREEN = { '/setup': ['Setup', 'Setup'], '/people': ['People & Shifts', 'People & Shifts'], '/notifications': ['Notifications', 'Alarm Notifications'], '/demo': ['Demo Control', 'Demo Control'] };
const go = async (path) => {
  if (!page) { page = await L.open(path); return; }
  await page.locator('[data-component-path="L[0].0:1"]').getByText(SCREEN[path][0], { exact: true }).click();
  await g.until(`${path} to open`, async () => (await page.locator('[data-component-path="C.0:0:0"]').innerText()).split('\n')[0].trim() === SCREEN[path][1], { within: 15000, every: 100 });
};
const rosters = async () => Object.fromEntries(await Promise.all(['Operations', 'Maintenance', 'Management'].map(async (n) =>
  [n, (await g.probe('resource', { type: 'roster-config', name: n })).config.users.map((u) => u.userId).sort()])));
const rows = async () => (await g.probe('sql', { q: 'count', db: OTHER })).rows[0][0];
// Everything a person chose on this gateway, as the gateway holds it.
const choices = async () => ({
  rosters: await rosters(),
  shifts: (await g.probe('userschedule', { names: USERS })).schedules,
  connection: (await g.probe('settingsfile')).config,
  connections: EDGE ? null : (await g.probe('resources', { type: 'database-connection' })).names,
  journal: EDGE ? null : (await g.probe('resource', { type: 'alarm-journal', name: g.JOURNAL })).config,
  scenario: (await g.tagValue('Plant/DemoScenario')).value,
});

before(async () => { L = await g.launch(); });
after(async () => { if (page) await page.context().close().catch(() => {}); await L.close(); });

describe(`upgrade from ${process.env.UPGRADE_FROM} on ${EDGE ? 'Ignition Edge' : 'standard Ignition'}`, () => {
  test('the published release is set up, and its rosters, shifts, database connection and scenario are changed', async () => {
    assert.equal((await g.admin('version')).version, process.env.UPGRADE_FROM);
    if (EDGE) {
      assert.equal((await g.admin('setup')).setup.ok, true); // no session opens on Edge before this
      // the connection box is not offered on Edge; the setting is kept there all the same
      await g.admin('db', { name: OTHER });
    } else {
      await g.probe('makedb', { name: OTHER });
      await go('/setup');
      const box = page.getByPlaceholder('database connection name');
      await box.click(); await box.press('Control+a'); await box.pressSequentially(OTHER, { delay: 20 }); await box.press('Enter');
      await button('Use this one').click();
      await g.until('the demo to use it', async () => (await g.probe('settingsfile')).config?.db === OTHER, { within: 10000, every: 250 });
      await button('Set up this gateway').click();
      await g.until('Setup to finish', async () => /created|written|nothing to do/.test(await g.busyLine(page).innerText()), { within: 180000, every: 1000 });
      assert.ok((await rows()) > 1000, 'its history is in the chosen database');
    }
    await go('/people');
    const person = (name) => page.locator('[data-component="ia.container.flex"]').filter({ has: button('Night') }).filter({ has: page.getByText(name, { exact: true }) }).last();
    await person('Jordan Smith').getByRole('button', { name: 'Night', exact: true }).click();
    await person('Dana Wilson').getByRole('button', { name: 'Always', exact: true }).click();
    // each change is on the gateway before the page it was made on is closed
    await g.until('both shifts', async () => { const s = (await g.probe('userschedule', { names: USERS })).schedules; return s.jsmith === 'Night Shift' && s.dwilson === 'Always'; }, { within: 15000, every: 250 });
    await go('/notifications');
    await page.locator('[data-component="ia.container.flex"]').filter({ hasText: 'Riya Patel' }).filter({ has: button('x') }).last().getByRole('button', { name: 'x', exact: true }).click();
    await g.until('the roster', async () => (await rosters()).Operations.join() === 'achen,jsmith', { within: 15000, every: 250 });
    await go('/demo');
    await button('Pump trips').click();
    await g.until('the scenario', async () => (await g.tagValue('Plant/DemoScenario')).value === 'PumpFailure', { within: 15000, every: 250 });
    changed = await choices();
    assert.equal(changed.connection.db, OTHER);
  });

  test('the new version goes in over it and every one of them is still there', async () => {
    const before_ = EDGE ? 0 : await rows();
    await page.context().close(); page = null;
    execFileSync('bash', ['-c', process.env.UPGRADE_CMD], { stdio: ['ignore', 'ignore', 'inherit'] });
    await g.until('the new version to answer', async () => (await g.admin('version').catch(() => ({}))).version !== process.env.UPGRADE_FROM, { within: 60000, every: 500 });
    assert.ok((await g.admin('version')).version, 'a version');
    // the new version's own timer has run, several times: a value it writes each second has moved and moved again
    for (let i = 0, was = null; i < 4; i++) {
      await g.until('the plant to run', async () => { const t = await g.tagValue('Intake/RawTurbidity'); const moved = t.good && t.value !== was; if (moved) was = t.value; return moved; }, { within: 60000, every: 250 });
    }
    assert.deepEqual(await choices(), changed);
    if (!EDGE) assert.ok((await rows()) >= before_, 'no history was lost');
  });

  test('its Setup finds nothing to do, changes none of them, and offers the download', async () => {
    await go('/setup');
    await page.getByText('30 days of history', { exact: true }).waitFor({ timeout: 30000 });
    assert.match(await page.locator('.psc-ad-download').innerText(), /Download this project/);
    await button('Set up this gateway').click();
    await g.until('the run to report', async () => /nothing to do|created|written|problems/.test(await g.busyLine(page).innerText()), { within: 120000, every: 500 });
    assert.match(await g.busyLine(page).innerText(), /nothing to do/);
    assert.deepEqual(await choices(), changed);
    // and the screens show them: the person is on the shift, the analytics read the chosen database
    await go('/people');
    await g.until('Night lit for Jordan Smith', async () => /ad-btn-active/.test(await page.locator('[data-component="ia.container.flex"]').filter({ has: button('Night') })
      .filter({ has: page.getByText('Jordan Smith', { exact: true }) }).last().getByRole('button', { name: 'Night', exact: true }).getAttribute('class')), { within: 15000, every: 250 });
    if (!EDGE) assert.ok((await g.admin('analytics', { site: 'Water', hours: '720' })).kpis.total > 100);
  });
});
