// The other screen controls, on the real pages at 1366x640, each checked where it lands: the sidebar links, the
// Journal and Analytics windows, the priority-colour switch, the shift buttons on People & Shifts, the Escalation
// rules popup, roster add and remove on Notifications, and the theme picker.
//
// Run: node --test tests/screens.spec.js   (gateway with the demo and the probe loaded, IGN_ADMIN_PASSWORD set)
const { test, describe, before, after, beforeEach } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;

let L, page;
const reopen = async (path) => { if (page) await page.context().close(); page = await L.open(path); };
const button = (name) => page.getByRole('button', { name, exact: true });
const url = () => new URL(page.url()).pathname.replace(`/data/perspective/client/${g.PROJECT}`, '') || '/';
const headerTitle = async () => (await page.locator('[data-component-path="C.0:0:0"]').innerText()).split('\n')[0].trim();
const pick = async (dropdown, text) => { await dropdown.click(); await page.getByText(text, { exact: typeof text === 'string' }).last().click(); };

// ---- colours: what a painted row or chip is, not only that it is painted ----------------------------------------------
// Any CSS colour (rgba, color-mix, var()) as the [r, g, b, a] the browser draws, resolved inside the page so the
// theme's variables are the session's own.
const paint = (css) => page.evaluate((c) => {
  const d = document.createElement('div');
  d.style.background = c;
  (document.querySelector('.psc-ad-page') || document.body).appendChild(d);
  const v = getComputedStyle(d).backgroundColor;
  d.remove();
  const cv = document.createElement('canvas').getContext('2d');
  cv.fillStyle = v; cv.fillRect(0, 0, 1, 1);
  return [...cv.getImageData(0, 0, 1, 1).data];
}, css);
const drawn = (el) => el.evaluate((e) => {
  const cv = document.createElement('canvas').getContext('2d');
  cv.fillStyle = getComputedStyle(e).backgroundColor; cv.fillRect(0, 0, 1, 1);
  return [...cv.getImageData(0, 0, 1, 1).data];
});
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
// The Alarm Status table takes its row tints from AlarmDemo.alarms._TINT_UNACKED (rowStyles); read them from the source.
const TINT = (() => {
  const src = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../project/ignition/script-python/AlarmDemo/alarms/code.py'), 'utf8');
  const block = src.match(/_TINT_UNACKED = \{([^}]*)\}/)[1];
  return Object.fromEntries([...block.matchAll(/"(\w+)": "([^"]+)"/g)].map((m) => [m[1], m[2]]));
})();
// One Critical and one High alarm, unacknowledged and held active: the residual is pulled under compliance and a pump
// is faulted, and both are written again every second because the plant moves them back.
const raiseCritAndHigh = async () => {
  const w = () => g.writeTags({ 'Chemical/ChlorineResidual': 0.1, 'Distribution/HighLiftPump01/Fault': true }).catch(() => {});
  await g.quietPlant();
  await w();
  const keep = setInterval(w, 1000);
  try {
    await g.until('a Critical and a High alarm, unacknowledged and active', async () => {
      const a = (await g.openAlarms()).filter((x) => g.isActive(x) && g.isUnacked(x));
      return a.some((x) => x.priority === 'Critical') && a.some((x) => x.priority === 'High');
    }, { within: 30000, every: 500 });
  } catch (e) { clearInterval(keep); throw e; }
  return () => clearInterval(keep);
};

before(async () => { L = await g.launch(); await g.ensureSetUp(L); });
after(async () => { if (page) await page.context().close().catch(() => {}); await L.close(); });

describe('sidebar', () => {
  test('each link opens its screen, and the page title says which', async () => {
    await reopen('/');
    const links = [['Alarm Status', '/status', 'Alarm Status'], ['Journal', '/journal', 'Alarm Journal'], ['Alarm Metrics', '/metrics', 'Alarm Metrics'],
      ['Analytics', '/analytics', 'Alarm Analytics'], ['Notifications', '/notifications', 'Alarm Notifications'], ['People & Shifts', '/people', 'People & Shifts'],
      ['Demo Control', '/demo', 'Demo Control'], ['Setup', '/setup', 'Setup'], ['Overview', '/', 'Plant Overview']];
    const lit = async (text) => /nav-item-active/.test(await page.locator('[data-component-path="L[0].0:1"] [class*="ad-nav-item"]', { hasText: text }).first().getAttribute('class'));
    for (const [text, path, title] of links) {
      await page.locator('[data-component-path="L[0].0:1"]').getByText(text, { exact: true }).click();
      // The link for the open screen is the lit one. Its class is a separate binding that lands up to about 350 ms
      // after the URL and the title (measured on the oci rig), so it is part of what is waited for, not read after.
      await g.until(`${text} to open with its link lit`, async () => url() === path && (await headerTitle()) === title && lit(text), { within: 10000, every: 200 });
    }
  });

  test('the rail toggle shrinks the sidebar to an icon rail and back', async () => {
    await reopen('/');
    const nav = page.locator('[data-component-path="L[0].0"]');
    const width = async () => Math.round((await nav.boundingBox()).width);
    assert.equal(await width(), 230);
    await page.getByText('☰', { exact: true }).click();
    await g.until('the rail', async () => (await width()) < 80, { within: 10000, every: 200 });
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), []);
    await page.getByText('☰', { exact: true }).click();
    await g.until('the full sidebar', async () => (await width()) === 230, { within: 10000, every: 200 });
  });

  test('the icons of the collapsed rail open their screens too', async () => {
    await reopen('/');
    await page.getByText('☰', { exact: true }).click();
    await g.until('the rail', async () => (await page.locator('[data-component-path="L[0].0"]').boundingBox()).width < 80, { within: 10000, every: 200 });
    const icons = page.locator('[data-component-path="L[0].0:1"] [class*="ad-nav-item"] [data-component="ia.display.icon"]');
    assert.equal(await icons.count(), 9);
    const order = [['/status', 'Alarm Status'], ['/journal', 'Alarm Journal'], ['/metrics', 'Alarm Metrics'], ['/analytics', 'Alarm Analytics'],
      ['/notifications', 'Alarm Notifications'], ['/people', 'People & Shifts'], ['/demo', 'Demo Control'], ['/setup', 'Setup']];
    for (const [i, [path, title]] of [...order.map((x, n) => [n + 1, x]), [0, ['/', 'Plant Overview']]]) {
      await icons.nth(i).click();
      await g.until(`icon ${i} to open ${path}`, async () => url() === path && (await headerTitle()) === title, { within: 10000, every: 200 });
    }
  });
});

describe('header', () => {
  after(async () => { await g.quietPlant(); });

  test('the site buttons work from all nine screens: the sidebar names the site and the pressed button is lit', async () => {
    const subtitle = async () => (await page.locator('[data-component-path="L[0].0:0"]').innerText()).toUpperCase();
    for (const path of ['/', '/status', '/journal', '/metrics', '/analytics', '/notifications', '/people', '/demo', '/setup']) {
      await reopen(path);
      for (const [name, says] of [['Manufacturing', 'MANUFACTURING'], ['Water Treatment', 'WATER TREATMENT PLANT']]) {
        await button(name).click();
        await g.until(`${path}: ${name} selected`, async () => (await subtitle()).includes(says) && /ad-btn-active/.test(await button(name).getAttribute('class')), { within: 10000, every: 200 });
      }
    }
  });

  test('the banner names the running scenario of the selected site, and the chips count its active alarms by priority', async () => {
    await startPumpTrips();
    await reopen('/');
    const banner = page.locator('.psc-ad-scenario-banner');
    await g.until('the banner to name the scenario', async () => /SCENARIO:\s+PUMPFAILURE/.test(await banner.innerText()), { within: 15000, every: 250 });
    const chips = async () => Object.fromEntries([...(await page.locator('[data-component-path="C.0:0:3"]').innerText()).matchAll(/(\d+)\s+(CRITICAL|HIGH|MEDIUM|LOW)/g)].map((m) => [m[2], Number(m[1])]));
    const held = async () => {
      const a = (await g.openAlarms()).filter((x) => g.isActive(x) && g.WATER.includes(x.area));
      return Object.fromEntries(['Critical', 'High', 'Medium', 'Low'].map((p) => [p.toUpperCase(), a.filter((x) => x.priority === p).length]));
    };
    await g.until('the chips to match the alarm system', async () => { const h = await held(); return h.HIGH >= 2 && JSON.stringify(await chips()) === JSON.stringify(h); }, { within: 20000, every: 500 });
    await button('Manufacturing').click();
    await g.until('the banner to follow the site', async () => /SCENARIO:\s+NONE/.test((await banner.textContent())), { within: 15000, every: 250 });
  });
});

describe('every screen', () => {
  test('none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut', async () => {
    for (const path of ['/', '/status', '/journal', '/metrics', '/analytics', '/notifications', '/people', '/demo', '/setup']) {
      await reopen(path);
      await g.settled(page);
      assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), [], `${path}, sidebar open`);
      const de = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.clientHeight]);
      assert.equal(de[0] <= de[1], true, `${path} scrolls the page: ${de}`);
      await page.getByText('☰', { exact: true }).click();
      await g.until(`${path}: the rail`, async () => Math.round((await page.locator('[data-component-path="L[0].0"]').boundingBox()).width) < 80, { within: 10000, every: 200 });
      await g.settled(page);
      assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), [], `${path}, rail`);
    }
  });
});

describe('sidebar keyboard', () => {
  test('each of the nine links takes keyboard focus and opens its screen on Enter, and on Space', async () => {
    await reopen('/');
    const links = [['Alarm Status', '/status', 'Alarm Status'], ['Journal', '/journal', 'Alarm Journal'], ['Alarm Metrics', '/metrics', 'Alarm Metrics'],
      ['Analytics', '/analytics', 'Alarm Analytics'], ['Notifications', '/notifications', 'Alarm Notifications'], ['People & Shifts', '/people', 'People & Shifts'],
      ['Demo Control', '/demo', 'Demo Control'], ['Setup', '/setup', 'Setup'], ['Overview', '/', 'Plant Overview']];
    const nav = page.locator('[data-component-path="L[0].0:1"]');
    let i = 0;
    for (const key of ['Enter', ' ']) {
      for (const [text, path, title] of links) {
        const item = nav.locator('[tabindex="0"]', { hasText: text }).first();
        await item.focus();
        // focus is on the link, not just clickable: it is the element the keyboard is on
        assert.equal(await item.evaluate((e) => e === document.activeElement), true, `${text} is focusable`);
        await page.keyboard.press(key);
        await g.until(`${text} to open on ${key === ' ' ? 'Space' : key}`, async () => url() === path && (await headerTitle()) === title, { within: 10000, every: 200 });
        i += 1;
      }
    }
    assert.equal(i, 18);
  });

  test('the rail toggle is a keyboard control: Enter shrinks the sidebar, Space brings it back', async () => {
    await reopen('/');
    const nav = page.locator('[data-component-path="L[0].0"]');
    const width = async () => Math.round((await nav.boundingBox()).width);
    // the brand row (name and ☰) is the control: it is in the tab order and takes the keys
    const toggle = page.locator('[data-component-path="L[0].0:0:0"]');
    await toggle.focus();
    assert.equal(await toggle.evaluate((e) => e === document.activeElement), true, 'the toggle can take focus');
    assert.equal(await width(), 230);
    await page.keyboard.press('Enter');
    await g.until('the rail after Enter', async () => (await width()) < 80, { within: 10000, every: 200 });
    await toggle.focus();
    await page.keyboard.press(' ');
    await g.until('the full sidebar after Space', async () => (await width()) === 230, { within: 10000, every: 200 });
  });

  test('other keys do not navigate', async () => {
    await reopen('/');
    const item = page.locator('[data-component-path="L[0].0:1"]').locator('[tabindex="0"]', { hasText: 'Journal' }).first();
    // every screen the page goes to, in order; Tab leaves the focus on the next link, and Enter there is answered
    // after the keys before it, so a screen either of them opened would be first in the list
    const seen = [];
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) seen.push(url()); });
    await item.focus();
    await page.keyboard.press('a');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await g.until('Enter on the next link to open Alarm Metrics', async () => url() === '/metrics' && (await headerTitle()) === 'Alarm Metrics', { within: 10000, every: 200 });
    assert.deepEqual(seen, ['/metrics']);
  });
});

describe('Journal and Analytics windows', () => {
  after(async () => { await g.quietPlant(); });
  const WINDOWS = [['8 hours', 8], ['24 hours', 24], ['7 days', 168], ['30 days', 720]];

  test('each Analytics window button recounts the activations over that window, for the selected site', async () => {
    await g.quietPlant();
    await reopen('/analytics');
    const total = async () => page.evaluate(() => {
      const l = [...document.querySelectorAll('[data-component="ia.display.label"]')].find((e) => e.innerText.trim() === 'TOTAL ACTIVATIONS');
      return Number(l.parentElement.innerText.split('\n')[1]);
    });
    const seen = [];
    for (const site of [['Water Treatment', g.WATER], ['Manufacturing', g.MFG]]) {
      await button(site[0]).click();
      for (const [label, hours] of WINDOWS) {
        await button(label).click();
        await g.until(`${site[0]} ${label}: the tile to match the journal table`, async () => {
          const want = Object.values((await g.probe('activations', { areas: site[1].join(','), hours: String(hours) })).byPriority).reduce((a, b) => a + b, 0);
          return (await total()) === want;
        // the tiles are polled every 30 s, so a window change can take that long to show; nothing is moving (quiet plant)
        }, { within: 40000, every: 500 });
        await g.until(`${label} to be lit`, async () => /ad-btn-active/.test(await button(label).getAttribute('class')), { within: 10000, every: 200 });
        seen.push(await total());
      }
    }
    // a longer window never counts fewer
    assert.ok(seen[0] <= seen[1] && seen[1] <= seen[2] && seen[2] <= seen[3], `water ${seen.slice(0, 4)}`);
    assert.ok(seen[3] > seen[0], 'the windows differ');
  });

  test('each Journal window button changes the table to that window, and the count is the journal\'s rows for the selected site, exactly', async () => {
    await g.quietPlant();
    await reopen('/journal');
    const head = async () => (await page.locator('[data-component="ia.display.alarmjournaltable"]').innerText()).split('\n').slice(0, 2).join(' ');
    const shown = async () => Number(((await head()).match(/(\d+)\s+alarm events/) || [])[1]);
    const exact = async (label, hours, areas) => g.until(`the journal to read Last ${label} and the SQL row count`, async () => {
      const text = await head();
      return new RegExp(`Last ${label.replace(' ', '\\s+')}$`, 'i').test(text) && (await shown()) === (await g.probe('eventrows', { hours: String(hours), areas: areas.join(',') })).rows;
    }, { within: 30000, every: 1000 });
    const counts = [];
    for (const [label, hours] of WINDOWS) {
      await button(label).click();
      await exact(label, hours, g.WATER);
      counts.push(await shown());
    }
    assert.ok(counts[0] <= counts[1] && counts[1] <= counts[2] && counts[2] <= counts[3] && counts[0] < counts[3], `windows ${counts}`);

    // Manufacturing: the same windows, exactly, then events this test causes appear in its count and in Water's not
    await button('Manufacturing').click();
    await button('8 hours').click();
    await exact('8 hours', 8, g.MFG);
    const m0 = await shown();
    const sql0 = (await g.probe('eventrows', { hours: '8', areas: g.MFG.join(',') })).rows;
    await g.quietPlant();
    await g.writeTags({ 'Utilities/DemoScenario': 'LineJam', 'Utilities/DemoScenarioActive': true });
    await g.until('the jam alarm journalled', async () => (await g.probe('eventrows', { hours: '8', areas: g.MFG.join(',') })).rows > sql0, { within: 30000, every: 500 });
    await g.quietPlant();
    await exact('8 hours', 8, g.MFG);
    const caused = (await g.probe('eventrows', { hours: '8', areas: g.MFG.join(',') })).rows - sql0;
    assert.ok(caused > 0);
    assert.equal((await shown()) - m0, caused, 'the table gained exactly the rows the test caused');
    // Water's own events keep arriving (the plant's noise), so its count is held to the journal exactly, not to its old value
    await button('Water Treatment').click();
    await exact('8 hours', 8, g.WATER);
  });
});

describe('priority colour', () => {
  test('Whole row and Priority only recolour the Alarm Status table and hold on the Journal', async () => {
    const stop = await raiseCritAndHigh();
    try {
      await reopen('/status');
      const table = page.locator('[data-component="ia.display.alarmstatustable"]');
      const rowOf = (prio) => table.locator(`.psc-ad-alm-row.psc-ad-alm-${prio}:not(.psc-ad-alm-cleared)`).first();
      await rowOf('critical').waitFor();
      await rowOf('high').waitFor();
      const clear = [0, 0, 0, 0];
      await button('Whole row').click();
      await g.until('rows mode', async () => /ad-colour-rows/.test(await table.getAttribute('class')), { within: 10000, every: 200 });
      // Whole row: the row itself carries the priority's tint from the code (Critical and High differ), every cell bare
      const critRow = await drawn(rowOf('critical'));
      const highRow = await drawn(rowOf('high'));
      assert.ok(near(critRow, await paint(TINT.critical)), `Critical row ${critRow} is ${TINT.critical}`);
      assert.ok(near(highRow, await paint(TINT.high)), `High row ${highRow} is ${TINT.high}`);
      assert.ok(!near(critRow, highRow), 'Critical and High are different colours');
      assert.deepEqual(await rowOf('critical').evaluate((e) => [...e.children].filter((c) => getComputedStyle(c).backgroundColor !== 'rgba(0, 0, 0, 0)').length), 0);
      await button('Priority only').click();
      await g.until('cells mode', async () => /ad-colour-cells/.test(await table.getAttribute('class')), { within: 10000, every: 200 });
      // Priority only: the row is bare and the priority cell is the stylesheet's tint of --crit-base / --high-base
      assert.ok(near(await drawn(rowOf('critical')), clear), 'the row is bare');
      const cell = (prio) => rowOf(prio).locator('[data-column-id="priority"]').first();
      assert.ok(near(await drawn(cell('critical')), await paint('color-mix(in srgb, var(--crit-base) 30%, var(--card))')), 'Critical cell is --crit-base at 30%');
      assert.ok(near(await drawn(cell('high')), await paint('color-mix(in srgb, var(--high-base) 18%, var(--card))')), 'High cell is --high-base at 18%');
      assert.ok(!near(await drawn(cell('critical')), await drawn(cell('high'))));
      assert.match(await button('Priority only').getAttribute('class'), /ad-btn-active/);
    } finally { stop(); }
    // the choice is the session's: the Journal opens in the same mode
    await page.locator('[data-component-path="L[0].0:1"]').getByText('Journal', { exact: true }).click();
    const journal = page.locator('[data-component="ia.display.alarmjournaltable"]');
    const mode = (name, cls) => g.until(`the journal table in ${cls}`, async () => (await journal.count()) === 1 && new RegExp(cls).test(await journal.getAttribute('class'))
      && /ad-btn-active/.test(await button(name).getAttribute('class')), { within: 10000, every: 200 });
    await mode('Priority only', 'ad-colour-cells');
    // the Critical event the test raised, as the journal lists it: an "Active" row, painted by the demo's own row styles
    const jrow = journal.locator('.ia_table__body__row.psc-ad-alm-critical:not(.psc-ad-alm-cleared)').filter({ hasText: 'Active' }).first();
    await jrow.waitFor({ timeout: 20000 });
    await g.until('the journal row bare', async () => near(await drawn(jrow), [0, 0, 0, 0]), { within: 10000, every: 200 });
    await button('Whole row').click();
    await mode('Whole row', 'ad-colour-rows');
    const want = await paint(TINT.critical);
    await g.until(`the journal row in ${TINT.critical}`, async () => near(await drawn(jrow), want), { within: 10000, every: 200 });
    await g.quietPlant();
  });
});

describe('priority colour on the Overview', () => {
  after(async () => { await g.quietPlant(); });

  test('the Overview has its own Whole row / Priority only switch, and it recolours the active-alarm table', async () => {
    const stop = await raiseCritAndHigh();
    try {
      await reopen('/');
      const table = page.locator('[data-component="ia.display.table"].psc-ad-table');
      const rowOf = (prio) => table.locator('.tr.ia_table__body__row', { has: page.locator(`.psc-ad-p-${prio}`) }).first();
      await rowOf('critical').waitFor();
      await rowOf('high').waitFor();
      const clear = [0, 0, 0, 0];
      await button('Whole row').click();
      await g.until('rows mode', async () => /colour-rows/.test(await table.getAttribute('class')), { within: 10000, every: 200 });
      // Whole row: every cell of a Critical row is --crit-base at 30% over the card, of a High row --high-base at 26%
      const cells = (prio) => rowOf(prio).locator('.ia_table__cell');
      const critWant = await paint('color-mix(in srgb, var(--crit-base) 30%, var(--card))');
      const highWant = await paint('color-mix(in srgb, var(--high-base) 26%, var(--card))');
      for (const c of await cells('critical').elementHandles()) assert.ok(near(await c.evaluate((e) => { const cv = document.createElement('canvas').getContext('2d'); cv.fillStyle = getComputedStyle(e).backgroundColor; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }), critWant), 'Critical row cell');
      for (const c of await cells('high').elementHandles()) assert.ok(near(await c.evaluate((e) => { const cv = document.createElement('canvas').getContext('2d'); cv.fillStyle = getComputedStyle(e).backgroundColor; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }), highWant), 'High row cell');
      assert.ok(!near(critWant, highWant));
      await button('Priority only').click();
      await g.until('cells mode', async () => /colour-cells/.test(await table.getAttribute('class')), { within: 10000, every: 200 });
      // Priority only: no cell is painted; the priority chip is the stylesheet's --crit-wash / --high-wash
      for (const prio of ['critical', 'high']) {
        for (const c of await cells(prio).elementHandles()) assert.ok(near(await c.evaluate((e) => { const cv = document.createElement('canvas').getContext('2d'); cv.fillStyle = getComputedStyle(e).backgroundColor; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }), clear), `${prio} cells are bare`);
      }
      assert.ok(near(await drawn(rowOf('critical').locator('.psc-ad-chip-critical').first()), await paint('var(--crit-wash)')), 'Critical chip is --crit-wash');
      assert.ok(near(await drawn(rowOf('high').locator('.psc-ad-chip-high').first()), await paint('var(--high-wash)')), 'High chip is --high-wash');
      assert.match(await button('Priority only').getAttribute('class'), /ad-btn-active/);
    } finally { stop(); }
    // the same session property drives the Alarm Status table
    await page.locator('[data-component-path="L[0].0:1"]').getByText('Alarm Status', { exact: true }).click();
    await g.until('the Status table in cells mode', async () => /ad-colour-cells/.test(await page.locator('[data-component="ia.display.alarmstatustable"]').getAttribute('class')), { within: 10000, every: 200 });
    await button('Whole row').click();
  });
});

describe('People & Shifts', () => {
  const PEOPLE = { jsmith: 'Jordan Smith', achen: 'Alex Chen', rpatel: 'Riya Patel', dwilson: 'Dana Wilson', moconnor: "Michael O'Connor", shaddad: 'Sara Haddad', tnguyen: 'Tam Nguyen' };
  const DESIGN = { jsmith: 'Day Shift', achen: 'Night Shift', rpatel: 'Afternoon Shift', dwilson: 'Day Shift', moconnor: 'Afternoon Shift', shaddad: 'Always', tnguyen: 'Day Shift' };
  const SHIFT = { Day: 'Day Shift', Arvo: 'Afternoon Shift', Night: 'Night Shift', Always: 'Always' };
  const row = (name) => page.locator('[data-component="ia.container.flex"]')
    .filter({ has: page.getByRole('button', { name: 'Night', exact: true }) }).filter({ has: page.getByText(name, { exact: true }) }).last();
  const home = async () => { for (const [u, s] of Object.entries(DESIGN)) await g.probe('setschedule', { name: u, schedule: s }); };
  before(home);
  after(home);

  test('each shift button of each of the seven people puts that person on that Ignition schedule', async () => {
    await reopen('/people');
    for (const [user, full] of Object.entries(PEOPLE)) {
      for (const [btn, schedule] of Object.entries(SHIFT)) {
        await row(full).getByRole('button', { name: btn, exact: true }).click();
        await g.until(`${full} on ${schedule}`, async () => (await g.probe('userschedule', { names: user })).schedules[user] === schedule, { within: 10000, every: 250 });
        // the page says the same, and lights the button
        await g.until(`${btn} lit for ${full}`, async () => /ad-btn-active/.test(await row(full).getByRole('button', { name: btn, exact: true }).getAttribute('class')), { within: 10000, every: 250 });
      }
    }
    // Always is on duty whatever the time; the page's on-duty column follows the schedule
    await row('Jordan Smith').getByRole('button', { name: 'Always', exact: true }).click();
    await g.until('Always shows ON DUTY', async () => /ON DUTY/.test(await row('Jordan Smith').innerText()), { within: 10000, every: 250 });
  });

  test('the page fits 1366x640', async () => {
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), []);
  });
});

describe('Escalation rules popup', () => {
  // priority -> [notifies, when, escalates to, if unacknowledged]: the design table in AlarmDemo.roster.ESCALATION
  const EXPECT = { Critical: ['Operations', 'immediately', 'Management', 'after 5 min'], High: ['Operations', 'after 2 min', 'Maintenance', 'after 15 min'],
    Medium: ['Operations', 'after 10 min', 'Maintenance', 'after 60 min'], Low: ['Operations', 'after 30 min', '-', '-'], Diagnostic: ['Maintenance', 'after 60 min', '-', '-'] };
  for (const path of ['/people', '/notifications']) {
    test(`opens from ${path} with the five priorities and who each notifies, and closes`, async () => {
      await reopen(path);
      await button('Escalation rules').click();
      const popup = page.locator('.ia_popup');
      await popup.waitFor({ timeout: 10000 });
      await g.until('the matrix to load', async () => /Critical/.test(await popup.innerText()), { within: 10000, every: 200 });
      // each priority's own row says what that priority does; a swapped mapping reads differently
      const rows = await popup.locator('.tr.ia_table__body__row').evaluateAll((els) => els.map((e) => [...e.children].map((c) => c.innerText.trim()).filter((t, i, a) => t !== '' || i < a.length - 1)));
      assert.equal(rows.length, 5);
      for (const [prio, ...cells] of rows) assert.deepEqual(cells, EXPECT[prio], `row for ${prio}`);
      assert.deepEqual(rows.map((r) => r[0]), ['Critical', 'High', 'Medium', 'Low', 'Diagnostic']);
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached', timeout: 10000 });
    });
  }
});

describe('Notifications: roster membership', () => {
  const SEED = { Operations: ['achen', 'jsmith', 'rpatel'], Maintenance: ['dwilson', 'moconnor'], Management: ['shaddad', 'tnguyen'] };
  // on each roster, who is taken off and put back: [user, name]
  const MOVE = { Operations: ['rpatel', 'Riya Patel'], Maintenance: ['moconnor', "Michael O'Connor"], Management: ['tnguyen', 'Tam Nguyen'] };
  const members = async (n) => (await g.probe('resource', { type: 'roster-config', name: n })).config.users.map((u) => u.userId).sort();
  const all = async () => Object.fromEntries(await Promise.all(Object.keys(SEED).map(async (n) => [n, await members(n)])));
  const seed = async () => { for (const [name, users] of Object.entries(SEED)) await g.probe('rosterset', { name, users: users.join(',') }); };
  before(seed);
  after(seed);

  for (const [roster, [user, full]] of Object.entries(MOVE)) {
    test(`${roster}: x removes a person from the roster and + adds one, on the gateway, and no other roster changes`, async () => {
      await reopen('/notifications');
      const card = page.locator('[data-component="ia.container.flex"]').filter({ hasText: roster }).filter({ has: page.getByRole('button', { name: '+', exact: true }) }).last();
      const personRow = card.locator('[data-component="ia.container.flex"]').filter({ hasText: full }).filter({ has: page.getByRole('button', { name: 'x', exact: true }) }).last();
      const without = { ...SEED, [roster]: SEED[roster].filter((u) => u !== user) };
      await personRow.getByRole('button', { name: 'x', exact: true }).click();
      await g.until(`${user} removed from ${roster}`, async () => JSON.stringify(await members(roster)) === JSON.stringify(without[roster]), { within: 15000, every: 500 });
      assert.deepEqual(await all(), without);
      // read straight back through the demo's own reader (the rosters route), with no waiting: the write and the read use
      // the same API, so the edit is already there
      const readBack = async (n) => (await g.admin('rosters')).cards.find((c) => c.roster === n).members.map((m) => m.username).sort();
      assert.deepEqual(await readBack(roster), without[roster]);
      const listed = () => personRow.count();
      await g.until('the card to drop that person', async () => (await listed()) === 0 || !(await personRow.isVisible()), { within: 15000, every: 500 });
      // add that person back from the dropdown
      const dd = card.locator('[data-component="ia.input.dropdown"]').first();
      const offer = page.getByText(new RegExp(`^${full}\\s+-`));
      // the eligible list is refreshed by the screen after the removal, so open it until the name is offered
      await g.until(`${full} to be offered`, async () => {
        await dd.click();
        if (await offer.count()) return true;
        await page.keyboard.press('Escape');
        return false;
      }, { within: 20000, every: 1000 });
      await offer.last().click();
      await card.getByRole('button', { name: '+', exact: true }).click();
      await g.until(`${user} back on ${roster}`, async () => JSON.stringify(await members(roster)) === JSON.stringify(SEED[roster]), { within: 15000, every: 500 });
      assert.deepEqual(await all(), SEED);
      assert.deepEqual(await readBack(roster), SEED[roster]);
      await g.until('the card to list that person', async () => (await listed()) === 1 && personRow.isVisible(), { within: 15000, every: 500 });
    });
  }
});

describe('theme picker', () => {
  test('picking a theme restyles the session, shows in the picker and survives a reload', async () => {
    try {
      await reopen('/');
      // lightness of the page background, whatever colour syntax the theme writes it in
      const lum = async () => page.evaluate(() => {
        const c = document.createElement('canvas').getContext('2d');
        c.fillStyle = getComputedStyle(document.querySelector('.psc-ad-page')).backgroundColor;
        c.fillRect(0, 0, 1, 1);
        const m = c.getImageData(0, 0, 1, 1).data;
        return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
      });
      const dd = page.locator('[data-component-path="L[0].0:2:3:1"]');
      const dark = await lum();
      assert.ok(dark < 0.3, `starts dark (${dark})`);
      assert.match(await dd.innerText(), /Dark cool/);
      await pick(dd, 'Light cool');
      await g.until('a light page', async () => (await lum()) > 0.6, { within: 15000, every: 250 });
      assert.match(await dd.innerText(), /Light cool/);
      await page.reload({ waitUntil: 'load' });
      await page.getByText('Demo Control', { exact: true }).first().waitFor({ timeout: 60000 });
      await g.until('still light after the reload', async () => (await lum()) > 0.6, { within: 15000, every: 250 });
      assert.match(await dd.innerText(), /Light cool/);
      // the theme can be on before the layout is: just after a reload the sidebar is still growing to its height
      await g.settled(page);
      assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), []);
      await pick(dd, 'Dark cool');
      await g.until('dark again', async () => (await lum()) < 0.3, { within: 15000, every: 250 });
    } catch (e) {
      // say what the page looked like when it fails
      const seen = await page.evaluate(() => ({ url: location.pathname, picker: (document.querySelector('[data-component-path="L[0].0:2:3:1"]') || {}).innerText, bg: getComputedStyle(document.querySelector('.psc-ad-page') || document.body).backgroundColor, box: (() => { const e = document.querySelector('[data-component-path="L[0].0:1"]'); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), h: Math.round(b.height), sh: e.scrollHeight, kids: [...e.children].map((k) => [k.getAttribute('data-component-path'), Math.round(k.getBoundingClientRect().height)]), text: e.innerText.slice(0, 300) }; })(), innerH: innerHeight, shell: [...document.querySelectorAll('[data-component-path="L[0].0"],[data-component-path="L[0]"],#root,body')].map((k) => [k.getAttribute('data-component-path') || k.tagName + k.id, Math.round(k.getBoundingClientRect().top), Math.round(k.getBoundingClientRect().height)]), tail: [...document.body.querySelectorAll('*')].filter((k) => k.getBoundingClientRect().bottom > 620 && k.getBoundingClientRect().height > 0 && k.getBoundingClientRect().height < 40 && k.getBoundingClientRect().width > 100).slice(0, 6).map((k) => [k.tagName, String(k.className).slice(0, 40), k.getAttribute('data-component-path'), Math.round(k.getBoundingClientRect().top), Math.round(k.getBoundingClientRect().height), k.innerText.slice(0, 40)]), above: [...document.querySelectorAll('[data-component-path="L[0].0:0"],[data-component-path="L[0].0:2"]')].map((k) => [k.getAttribute('data-component-path'), Math.round(k.getBoundingClientRect().height), k.innerText.slice(0, 80)]) })).catch((x) => String(x));
      e.message += ` [page: ${JSON.stringify(seen)}]`;
      throw e;
    }
  });
});

// ---- what the live screens show, against the alarm system and the tags --------------------------------------------
const AREAS = { Water: g.WATER, Manufacturing: g.MFG };
const siteButton = (s) => button(s === 'Water' ? 'Water Treatment' : 'Manufacturing');
const startPumpTrips = async () => {
  await g.quietPlant();
  await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true });
  await g.until('the two pump alarms', async () => (await g.openAlarms()).filter((a) => g.isActive(a) && /Motor Fault/.test(a.source)).length >= 2, { within: 20000, every: 500 });
};

describe('Overview and Alarm Metrics: what they show', () => {
  before(async () => { await startPumpTrips(); });
  after(async () => { await g.quietPlant(); });

  test('Overview: each area says how many alarms it has, the active-alarm table lists them, and the numbers are the live tags', async () => {
    await reopen('/');
    const text = () => page.locator('body').innerText();
    await g.until('Intake and Distribution to say 1 ACTIVE and the table to list both pumps', async () => {
      const t = await text();
      const active = (await g.openAlarms()).filter(g.isActive);
      const per = (area) => active.filter((a) => a.area === area).length;
      return new RegExp(`INTAKE\\s*\\n?\\s*${per('Intake')} ACTIVE`).test(t) && new RegExp(`DISTRIBUTION\\s*\\n?\\s*${per('Distribution')} ACTIVE`).test(t)
        && /Raw Water Pump 2 \/ Motor Fault/.test(t) && /High Lift Pump 1 \/ Motor Fault/.test(t);
    }, { within: 20000, every: 500 });
    // a live value on the mimic is the tag's value
    const shown = () => page.evaluate(() => {
      const l = [...document.querySelectorAll('[data-component="ia.display.label"]')].find((e) => e.innerText.trim() === 'CHLORINE RESIDUAL');
      return Number(l.parentElement.innerText.split('\n')[1]);
    });
    await g.until('the chlorine residual tile to match the tag', async () => Math.abs((await shown()) - (await g.tagValue('Chemical/ChlorineResidual')).value) < 0.06, { within: 15000, every: 500 });
    // the other site has its own mimic
    await siteButton('Manufacturing').click();
    await g.until('the Manufacturing mimic', async () => /MIXING/.test(await text()) && /PACKAGING/.test(await text()) && !/INTAKE/.test(await text()), { within: 15000, every: 500 });
  });

  test('Alarm Metrics: each area card counts the active and unacknowledged alarms and the priorities, for the selected site', async () => {
    await reopen('/metrics');
    for (const site of ['Water', 'Manufacturing']) {
      await siteButton(site).click();
      for (const area of AREAS[site]) {
        await g.until(`${site} ${area}: the card to match the alarm system`, async () => {
          const open = (await g.openAlarms()).filter((a) => a.area === area && g.isActive(a));
          const card = await page.evaluate((title) => {
            const l = [...document.querySelectorAll('[data-component="ia.display.label"]')].find((e) => e.innerText.trim() === title);
            if (!l) return null;
            let c = l;
            while (c && !/UNACKED/.test(c.innerText)) c = c.parentElement;
            return c ? c.innerText.replace(/\s+/g, ' ') : null;
          }, area.toUpperCase());
          if (!card) return false;
          const m = card.match(/(\d+) ACTIVE (\d+) UNACKED (\d+) CRIT (\d+) HIGH (\d+) MED (\d+) LOW/);
          if (!m) return false;
          const n = (p) => open.filter((a) => a.priority === p).length;
          return [open.length, open.filter(g.isUnacked).length, n('Critical'), n('High'), n('Medium'), n('Low')].join() === m.slice(1).join();
        }, { within: 20000, every: 500 });
      }
    }
  });
});

describe('area selectors and Shelve', () => {
  before(async () => { await startPumpTrips(); });
  after(async () => { await g.probe('unshelveall'); await g.quietPlant(); });

  test('the Area selector on Alarm Status shows one area\'s alarms, and All areas brings the rest back', async () => {
    await reopen('/status');
    const table = page.locator('[data-component="ia.display.alarmstatustable"]');
    const dd = page.locator('[data-component="ia.input.dropdown"]').nth(1);
    await g.until('both pumps listed', async () => /Raw Water Pump 2/.test(await table.innerText()) && /High Lift Pump 1/.test(await table.innerText()), { within: 15000, every: 500 });
    await pick(dd, 'Distribution');
    await g.until('only Distribution', async () => { const t = await table.innerText(); return /High Lift Pump 1/.test(t) && !/Raw Water Pump 2/.test(t); }, { within: 15000, every: 500 });
    await pick(dd, 'All areas');
    await g.until('both again', async () => /Raw Water Pump 2/.test(await table.innerText()) && /High Lift Pump 1/.test(await table.innerText()), { within: 15000, every: 500 });
  });

  test('the Area selector on Analytics recounts the activations for that area alone', async () => {
    // the tiles are polled every 30 s, so a selector change can take that long to show
    await g.quietPlant();
    await reopen('/analytics');
    const total = () => page.evaluate(() => {
      const l = [...document.querySelectorAll('[data-component="ia.display.label"]')].find((e) => e.innerText.trim() === 'TOTAL ACTIVATIONS');
      return Number(l.parentElement.innerText.split('\n')[1]);
    });
    const sum = (r) => Object.values(r.byPriority).reduce((a, b) => a + b, 0);
    await pick(page.locator('[data-component="ia.input.dropdown"]').nth(1), 'Intake');
    await g.until('the tile to count Intake only', async () => (await total()) === sum(await g.probe('activations', { areas: 'Intake', hours: '24' })), { within: 40000, every: 500 });
    const intake = await total();
    await pick(page.locator('[data-component="ia.input.dropdown"]').nth(1), 'All areas');
    await g.until('the tile to count the whole site', async () => (await total()) === sum(await g.probe('activations', { areas: g.WATER.join(','), hours: '24' })), { within: 40000, every: 500 });
    assert.ok((await total()) > intake, 'the whole site has more than one area');
  });

  test('Shelve on the Alarm Status table shelves the selected alarm for the chosen time, on the gateway', async () => {
    await g.probe('unshelveall');
    await startPumpTrips(); // the Area selector test before this one leaves the plant quiet
    await reopen('/status');
    const table = page.locator('[data-component="ia.display.alarmstatustable"]');
    const target = 'Intake / Raw Water Pump 2 / Motor Fault';
    await g.until('the alarm listed', async () => (await table.innerText()).includes(target), { within: 15000, every: 500 });
    await table.getByText(target, { exact: true }).first().locator("xpath=ancestor::*[.//input[@type='checkbox']][1]").locator(':scope > *').first().click();
    await table.getByRole('button', { name: /Shelve/ }).click();
    await page.getByText('5 minutes', { exact: true }).click();
    await g.until('the gateway to hold it shelved', async () => {
      const p = (await g.probe('shelved')).paths;
      return p.length === 1 && /RawWaterPump02\/Fault/.test(p[0]);
    }, { within: 15000, every: 500 });
    await g.until('the table to count 1 SHELVED', async () => /1\s*SHELVED/.test(await table.innerText()), { within: 15000, every: 500 });
    assert.match(await table.innerText(), /High Lift Pump 1/, 'the other alarm is still on the board');
  });
});

describe('Notifications: live routing', () => {
  before(async () => { await startPumpTrips(); });
  after(async () => { await g.quietPlant(); });

  test('the routing table lists each active alarm of the site with the roster it goes to', async () => {
    await reopen('/notifications');
    const rowOf = (name) => page.getByText(name, { exact: false }).filter({ hasText: 'Motor Fault' }).last().locator("xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' tr ')][1]");
    await g.until('both pump faults in the routing table, each routed to Operations', async () => {
      for (const name of ['Raw Water Pump 2', 'High Lift Pump 1']) {
        const row = rowOf(name);
        if (!(await row.count()) || !/Operations/.test(await row.innerText())) return false;
      }
      return true;
    }, { within: 20000, every: 500 });
    // the other site's alarms are not in it
    await siteButton('Manufacturing').click();
    await g.until('the water alarms to leave the table', async () => !/High Lift Pump 1/.test(await page.locator('body').innerText()), { within: 15000, every: 500 });
  });
});
