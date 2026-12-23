// The other screen controls, on the real pages at 1366x640, each checked where it lands: the sidebar links, the
// Journal and Analytics windows, the priority-colour switch, the shift buttons on People & Shifts, the Escalation
// rules popup, roster add and remove on Notifications, and the theme picker.
//
// Run: node --test tests/screens.spec.js   (gateway with the demo and the probe loaded, PROBE_TOKEN set)
const { test, describe, before, after, beforeEach } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;

let L, page;
const reopen = async (path) => { if (page) await page.context().close(); page = await L.open(path); };
const button = (name) => page.getByRole('button', { name, exact: true });
const url = () => new URL(page.url()).pathname.replace(`/data/perspective/client/${g.PROJECT}`, '') || '/';
const headerTitle = async () => (await page.locator('[data-component-path="C.0:0:0"]').innerText()).split('\n')[0].trim();
const pick = async (dropdown, text) => { await dropdown.click(); await page.getByText(text, { exact: typeof text === 'string' }).last().click(); };

before(async () => { L = await g.launch(); await g.ensureSetUp(L); });
after(async () => { if (page) await page.context().close().catch(() => {}); await L.close(); });

describe('sidebar', () => {
  test('each link opens its screen, and the page title says which', async () => {
    await reopen('/');
    const links = [['Alarm Status', '/status', 'Alarm Status'], ['Journal', '/journal', 'Alarm Journal'], ['Alarm Metrics', '/metrics', 'Alarm Metrics'],
      ['Analytics', '/analytics', 'Alarm Analytics'], ['Notifications', '/notifications', 'Alarm Notifications'], ['People & Shifts', '/people', 'People & Shifts'],
      ['Demo Control', '/demo', 'Demo Control'], ['Setup', '/setup', 'Setup'], ['Overview', '/', 'Plant Overview']];
    for (const [text, path, title] of links) {
      await page.locator('[data-component-path="L[0].0:1"]').getByText(text, { exact: true }).click();
      await g.until(`${text} to open`, async () => url() === path && (await headerTitle()) === title, { within: 10000, every: 200 });
      // the link for the open screen is the lit one
      assert.match(await page.locator('[data-component-path="L[0].0:1"] [class*="ad-nav-item"]', { hasText: text }).first().getAttribute('class'), /nav-item-active/);
    }
  });

  test('the rail toggle shrinks the sidebar to an icon rail and back', async () => {
    await reopen('/');
    const nav = page.locator('[data-component-path="L[0].0"]');
    const width = async () => Math.round((await nav.boundingBox()).width);
    assert.equal(await width(), 230);
    await page.getByText('☰', { exact: true }).click();
    await g.until('the rail', async () => (await width()) < 80, { within: 10000, every: 200 });
    assert.deepEqual(await g.layoutProblems(page), []);
    await page.getByText('☰', { exact: true }).click();
    await g.until('the full sidebar', async () => (await width()) === 230, { within: 10000, every: 200 });
  });
});

describe('every screen', () => {
  test('none scrolls the page or grows a hairline scroll bar at 1366x640, sidebar open or shut', async () => {
    for (const path of ['/', '/status', '/journal', '/metrics', '/analytics', '/notifications', '/people', '/demo', '/setup']) {
      await reopen(path);
      await page.waitForTimeout(2500);
      assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), [], `${path}, sidebar open`);
      const de = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.clientHeight]);
      assert.equal(de[0] <= de[1], true, `${path} scrolls the page: ${de}`);
      await page.getByText('☰', { exact: true }).click();
      await page.waitForTimeout(1200);
      assert.deepEqual(await g.layoutProblems(page, { hairlineOnly: true }), [], `${path}, rail`);
    }
  });
});

describe('Journal and Analytics windows', () => {
  const WINDOWS = [['8 hours', 8], ['24 hours', 24], ['7 days', 168], ['30 days', 720]];

  test('each Analytics window button recounts the activations over that window, for the selected site', async () => {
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
        }, { within: 20000, every: 500 });
        assert.match(await button(label).getAttribute('class'), /ad-btn-active/);
        seen.push(await total());
      }
    }
    // a longer window never counts fewer
    assert.ok(seen[0] <= seen[1] && seen[1] <= seen[2] && seen[2] <= seen[3], `water ${seen.slice(0, 4)}`);
    assert.ok(seen[3] > seen[0], 'the windows differ');
  });

  test('each Journal window button changes the table to that window, for the selected site', async () => {
    await reopen('/journal');
    const head = async () => (await page.locator('[data-component="ia.display.alarmjournaltable"]').innerText()).split('\n').slice(0, 2).join(' ');
    const counts = [];
    for (const [label, hours] of WINDOWS) {
      await button(label).click();
      // The stock table counts events its own way, and the window's edge moves as it runs, so the count is held to
      // the gateway's own count for that site and window within 10% (or 6 events), not to the digit.
      const n = await g.until(`the journal to read Last ${label}`, async () => {
        const text = await head();
        if (!new RegExp(`Last ${label.replace(' ', '\\s+')}$`, 'i').test(text)) return 0;
        const got = Number((text.match(/(\d+)\s+alarm events/) || [])[1]);
        const want = (await g.probe('journalcount', { hours: String(hours), areas: g.WATER.join(',') })).count;
        return Math.abs(got - want) <= Math.max(6, want * 0.1) ? got + 1 : 0;
      }, { within: 30000, every: 1000 }) - 1;
      counts.push(n);
    }
    assert.ok(counts[0] <= counts[1] && counts[1] <= counts[2] && counts[2] <= counts[3] && counts[0] < counts[3], `windows ${counts}`);
    await button('Manufacturing').click();
    await g.until('the Manufacturing journal to differ', async () => Number(((await head()).match(/(\d+)\s+alarm events/) || [])[1]) !== counts[3], { within: 20000, every: 500 });
  });
});

describe('priority colour', () => {
  test('Whole row and Priority only recolour the Alarm Status table and hold on the Journal', async () => {
    await g.quietPlant();
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true });
    await g.until('an active alarm', async () => (await g.openAlarms()).some(g.isActive), { within: 20000, every: 500 });
    await reopen('/status');
    const table = page.locator('[data-component="ia.display.alarmstatustable"]');
    const activeRow = table.locator('.psc-ad-alm-row', { hasText: 'Motor Fault' }).first();
    await activeRow.waitFor();
    // background of each of the row's cells, in each mode
    const fills = () => activeRow.evaluate((e) => ({ row: getComputedStyle(e).backgroundColor, cells: [...e.children].map((c) => getComputedStyle(c).backgroundColor) }));
    const clear = 'rgba(0, 0, 0, 0)';
    await button('Whole row').click();
    await g.until('rows mode', async () => /ad-colour-rows/.test(await table.getAttribute('class')), { within: 10000, every: 200 });
    const rowsFills = await fills();
    await button('Priority only').click();
    await g.until('cells mode', async () => /ad-colour-cells/.test(await table.getAttribute('class')), { within: 10000, every: 200 });
    const cellsFills = await fills();
    // Whole row paints every cell of the row; Priority only paints the priority cell alone
    assert.notEqual(rowsFills.row, clear, 'whole row paints the row');
    assert.equal(rowsFills.cells.filter((f) => f !== clear).length, 0);
    assert.equal(cellsFills.row, clear, 'priority only leaves the row bare');
    assert.equal(cellsFills.cells.filter((f) => f !== clear).length, 1, `priority only paints one cell: ${cellsFills.cells}`);
    assert.match(await button('Priority only').getAttribute('class'), /ad-btn-active/);
    // the choice is the session's: the Journal opens in the same mode
    await page.locator('[data-component-path="L[0].0:1"]').getByText('Journal', { exact: true }).click();
    await g.until('the journal in cells mode', async () => /ad-btn-active/.test(await button('Priority only').getAttribute('class')), { within: 10000, every: 200 });
    await button('Whole row').click();
    await g.until('rows mode on the journal', async () => /ad-btn-active/.test(await button('Whole row').getAttribute('class')), { within: 10000, every: 200 });
    await g.quietPlant();
  });
});

describe('People & Shifts', () => {
  const PEOPLE = { jsmith: 'Jordan Smith', achen: 'Alex Chen' };
  const SHIFT = { Day: 'Day Shift', Arvo: 'Afternoon Shift', Night: 'Night Shift', Always: 'Always' };
  const row = (name) => page.locator('[data-component="ia.container.flex"]')
    .filter({ has: page.getByRole('button', { name: 'Night', exact: true }) }).filter({ has: page.getByText(name, { exact: true }) }).last();
  const home = async () => { for (const [u, s] of [['jsmith', 'Day Shift'], ['achen', 'Night Shift']]) await g.probe('setschedule', { name: u, schedule: s }); };
  before(home);
  after(home);

  test('each shift button puts that person on that Ignition schedule', async () => {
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

  test('the page fits 1366x640', async () => { assert.deepEqual(await g.layoutProblems(page), []); });
});

describe('Escalation rules popup', () => {
  const EXPECT = [['Critical', 'Operations', 'Management'], ['High', 'Operations', 'Maintenance'], ['Medium', 'Operations', 'Maintenance'], ['Low', 'Operations'], ['Diagnostic', 'Maintenance']];
  for (const path of ['/people', '/notifications']) {
    test(`opens from ${path} with the five priorities and who each notifies, and closes`, async () => {
      await reopen(path);
      await button('Escalation rules').click();
      const popup = page.locator('.ia_popup');
      await popup.waitFor({ timeout: 10000 });
      await g.until('the matrix to load', async () => /Critical/.test(await popup.innerText()), { within: 10000, every: 200 });
      const text = await popup.innerText();
      for (const [prio, ...rest] of EXPECT) {
        const line = text.split('\n').join(' ');
        assert.ok(line.includes(prio), `${prio} in the popup`);
        for (const r of rest) assert.ok(line.includes(r), `${prio}: ${r}`);
      }
      assert.match(text, /after 5 min/);
      assert.match(text, /after 60 min/);
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached', timeout: 10000 });
    });
  }
});

describe('Notifications: roster membership', () => {
  const members = async (n) => (await g.probe('resource', { type: 'roster-config', name: n })).config.users.map((u) => u.userId).sort();
  after(async () => { await g.probe('rosterset', { name: 'Operations', users: 'achen,jsmith,rpatel' }); });

  test('x removes a person from a roster and + adds one, on the gateway', async () => {
    await g.probe('rosterset', { name: 'Operations', users: 'achen,jsmith,rpatel' });
    await reopen('/notifications');
    const card = page.locator('[data-component="ia.container.flex"]').filter({ hasText: 'Operations' }).filter({ has: page.getByRole('button', { name: '+', exact: true }) }).last();
    const personRow = card.locator('[data-component="ia.container.flex"]').filter({ hasText: 'Riya Patel' }).filter({ has: page.getByRole('button', { name: 'x', exact: true }) }).last();
    await personRow.getByRole('button', { name: 'x', exact: true }).click();
    await g.until('rpatel removed from Operations', async () => JSON.stringify(await members('Operations')) === JSON.stringify(['achen', 'jsmith']), { within: 15000, every: 500 });
    await g.until('the card to drop her', async () => !/Riya Patel/.test(await card.innerText()), { within: 15000, every: 500 });
    // add her back from the dropdown
    const dd = card.locator('[data-component="ia.input.dropdown"]').first();
    // the eligible list is refreshed by the screen after the removal, so open it until she is offered
    await g.until('Riya Patel to be offered', async () => {
      await dd.click();
      if (await page.getByText(/^Riya Patel\s+-/).count()) return true;
      await page.keyboard.press('Escape');
      return false;
    }, { within: 20000, every: 1000 });
    await page.getByText(/^Riya Patel\s+-/).last().click();
    await card.getByRole('button', { name: '+', exact: true }).click();
    await g.until('rpatel back on Operations', async () => JSON.stringify(await members('Operations')) === JSON.stringify(['achen', 'jsmith', 'rpatel']), { within: 15000, every: 500 });
    await g.until('the card to list her', async () => /Riya Patel/.test(await card.innerText()), { within: 15000, every: 500 });
    // the other rosters were not touched
    assert.deepEqual(await members('Maintenance'), ['dwilson', 'moconnor']);
  });
});

describe('theme picker', () => {
  test('picking a theme restyles the session, shows in the picker and survives a reload', async () => {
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
    assert.deepEqual(await g.layoutProblems(page), []);
    await pick(dd, 'Dark cool');
    await g.until('dark again', async () => (await lum()) < 0.3, { within: 15000, every: 250 });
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
    await reopen('/analytics');
    const total = () => page.evaluate(() => {
      const l = [...document.querySelectorAll('[data-component="ia.display.label"]')].find((e) => e.innerText.trim() === 'TOTAL ACTIVATIONS');
      return Number(l.parentElement.innerText.split('\n')[1]);
    });
    const sum = (r) => Object.values(r.byPriority).reduce((a, b) => a + b, 0);
    await pick(page.locator('[data-component="ia.input.dropdown"]').nth(1), 'Intake');
    await g.until('the tile to count Intake only', async () => (await total()) === sum(await g.probe('activations', { areas: 'Intake', hours: '24' })), { within: 20000, every: 500 });
    const intake = await total();
    await pick(page.locator('[data-component="ia.input.dropdown"]').nth(1), 'All areas');
    await g.until('the tile to count the whole site', async () => (await total()) === sum(await g.probe('activations', { areas: g.WATER.join(','), hours: '24' })), { within: 20000, every: 500 });
    assert.ok((await total()) > intake, 'the whole site has more than one area');
  });

  test('Shelve on the Alarm Status table shelves the selected alarm for the chosen time, on the gateway', async () => {
    await g.probe('unshelveall');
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
