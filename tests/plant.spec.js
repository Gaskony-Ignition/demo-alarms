// The demo's operator controls, on the real pages at 1366x640: pick a scenario,
// Reset plant, switch site, Acknowledge all and acknowledge from the Alarm
// Status table. Every test clicks the page and then reads the gateway - tag
// values, alarm state, journal rows - through the probe.
//
// Run: node --test tests/plant.spec.js   (a gateway with the demo and the probe
// loaded: tests/lib/load.sh; sets the demo up itself if it is not)
const { test, describe, before, after, beforeEach } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;

let L;
let page;

const SCENARIOS = [
  // key, button text, site that owns it ('' = both)
  ['None', 'Normal operation', ''],
  ['Storm', 'Storm / high raw turbidity', 'Water'],
  ['ChlorineFailure', 'Chlorine dose pump failure', 'Water'],
  ['PumpFailure', 'Pump trips', 'Water'],
  ['FilterBlinding', 'Filter B blinding', 'Water'],
  ['Chattering', 'Chattering nuisance alarm', 'Water'],
  ['LineJam', 'Case packer jam - line stops', 'Manufacturing'],
  ['ChillerFailure', 'Chiller failure', 'Manufacturing'],
  ['AirLoss', 'Instrument air loss', 'Manufacturing'],
  ['CO2Loss', 'Low CO2', 'Manufacturing'],
  ['BatchOverTemp', 'Batch over temperature', 'Manufacturing'],
  ['CommsLoss', 'PLC comms loss', ''],
];
const SCEN_TAG = { Water: 'Plant/DemoScenario', Manufacturing: 'Utilities/DemoScenario' };
const ACTIVE_TAG = { Water: 'Plant/DemoScenarioActive', Manufacturing: 'Utilities/DemoScenarioActive' };

const button = (name) => page.getByRole('button', { name, exact: true });
const reopen = async (path) => { if (page) await page.context().close(); page = await L.open(path); };
const site = async (name) => { await button(name === 'Water' ? 'Water Treatment' : 'Manufacturing').click(); };
const scen = async () => g.tagValues(['Plant/DemoScenario', 'Plant/DemoScenarioActive', 'Utilities/DemoScenario', 'Utilities/DemoScenarioActive']);
// What the sidebar says: "ACTIVE ALARMS", the count, "n unacknowledged".
const navCounts = async () => {
  const t = await page.locator('[data-component-path="L[0].0:2"]').innerText();
  return { active: Number(t.split('\n')[1]), unacked: Number(t.match(/(\d+) unacknowledged/)[1]) };
};
const states = async (area) => (await g.openAlarms()).filter((a) => (area ? g.WATER.concat(g.MFG).includes(a.area) : true));

before(async () => { L = await g.launch(); await g.ensureSetUp(L); });
after(async () => { if (page) await page.context().close().catch(() => {}); await L.close(); await g.quietPlant(); });
beforeEach(async () => { await g.quietPlant(); });

describe('Demo Control: pick a scenario', () => {
  before(async () => { await reopen('/demo'); });

  test('each scenario button writes that scenario to its own site and nowhere else', async () => {
    for (const siteName of ['Water', 'Manufacturing']) {
      await site(siteName);
      for (const [key, title, owner] of SCENARIOS) {
        if (owner && owner !== siteName) {
          await button(title).waitFor({ state: 'hidden', timeout: 10000 });
          continue;
        }
        await g.quietPlant();
        // Normal operation must have something to undo: start from a scenario that is running on the targets
        if (key === 'None') await g.writeTags({ 'Plant/DemoScenario': 'Storm', 'Plant/DemoScenarioActive': true, 'Utilities/DemoScenario': 'LineJam', 'Utilities/DemoScenarioActive': true });
        if (key === 'None') await g.until('the starting scenarios to be set', async () => (await g.tagValue('Plant/DemoScenario')).value === 'Storm', { within: 5000, every: 100 });
        await button(title).click();
        const want = key === 'None' ? 'None' : key;
        const targets = owner ? [owner] : ['Water', 'Manufacturing'];
        await g.until(`${key} to reach the tags`, async () => (await g.tagValue(SCEN_TAG[targets[0]])).value === want, { within: 10000, every: 250 });
        const t = await scen();
        for (const s of ['Water', 'Manufacturing']) {
          const mine = targets.includes(s);
          assert.equal(t[SCEN_TAG[s]].value, mine ? want : 'None', `${key}: ${SCEN_TAG[s]}`);
          assert.equal(t[ACTIVE_TAG[s]].value, mine && key !== 'None', `${key}: ${ACTIVE_TAG[s]}`);
        }
        if (key !== 'None') {
          // the page shows it: the picked button is the highlighted one
          await g.until(`${title} to be highlighted`, async () => /ad-btn-active/.test(await button(title).getAttribute('class')), { within: 10000, every: 250 });
        }
      }
    }
  });

  test('Pump trips: both pumps fault and their Motor Fault alarms go active and unacknowledged', async () => {
    await site('Water');
    await button('Pump trips').click();
    await g.until('both pump faults', async () => {
      const v = await g.tagValues(['Distribution/HighLiftPump01/Fault', 'Intake/RawWaterPump02/Fault']);
      return Object.values(v).every((x) => x.value === true);
    }, { within: 15000, every: 500 });
    await g.until('the two Motor Fault alarms', async () => {
      const a = (await g.openAlarms()).filter((x) => g.isActive(x) && g.isUnacked(x) && /Motor Fault/.test(x.source));
      return a.some((x) => /HighLiftPump01/.test(x.source)) && a.some((x) => /RawWaterPump02/.test(x.source));
    }, { within: 15000, every: 500 });
  });

  test('Case packer jam: the packer jams, the line stops and its alarms are raised', async () => {
    await site('Manufacturing');
    await button('Case packer jam - line stops').click();
    await g.until('the jam and the stopped line', async () => {
      const v = await g.tagValues(['Packaging/CasePacker/Jam', 'Packaging/LineStopped']);
      return v['Packaging/CasePacker/Jam'].value === true && v['Packaging/LineStopped'].value === true;
    }, { within: 20000, every: 500 });
    await g.until('Jam Detected and Line Stopped alarms active', async () => {
      const a = (await g.openAlarms()).filter(g.isActive);
      return a.some((x) => /CasePacker\/Jam/.test(x.source)) && a.some((x) => /LineStopped/.test(x.source));
    }, { within: 20000, every: 500 });
  });

  test('PLC comms loss: both sites flag a comms fault, and both Diagnostic alarms go active', async () => {
    await button('PLC comms loss').click();
    await g.until('both comms faults', async () => {
      const v = await g.tagValues(['Plant/SCADACommsFault', 'Utilities/LineCommsFault']);
      return v['Plant/SCADACommsFault'].value === true && v['Utilities/LineCommsFault'].value === true;
    }, { within: 15000, every: 500 });
    await g.until('both Diagnostic alarms', async () => {
      const a = (await g.openAlarms()).filter((x) => g.isActive(x) && x.priority === 'Diagnostic');
      return a.length === 2;
    }, { within: 15000, every: 500 });
  });

  test('Storm: raw turbidity climbs well above normal', async () => {
    await site('Water');
    await button('Storm / high raw turbidity').click();
    // normal is about 8 NTU; the storm drives it towards 95 with a time constant of seconds
    await g.until('turbidity above 40', async () => (await g.tagValue('Intake/RawTurbidity')).value > 40, { within: 60000, every: 1000 });
  });

  test('Chlorine dose pump failure: the residual decays until the Critical compliance alarm is active', async () => {
    await site('Water');
    await button('Chlorine dose pump failure').click();
    // the screen says "about a minute"
    await g.until('Residual Below Compliance active', async () => (await g.openAlarms())
      .some((a) => g.isActive(a) && /Residual Below Compliance/.test(a.source) && a.priority === 'Critical'), { within: 120000, every: 2000 });
    assert.ok((await g.tagValue('Chemical/ChlorineResidual')).value < 0.5);
  });

  // Each of the other six scenarios raises its own alarm; the deadlines are what they measured on a plant at rest
  // (1 s, 1 s, 1 s, 1 s, 9 s, 38 s, 76 s) with room for the simulation's randomness.
  const EFFECTS = [
    ['Water', 'Chattering nuisance alarm', /HighLiftPump03\/Fault.*Motor Fault/, 20000],
    ['Water', 'Filter B blinding', /FilterB\/DiffPressure/, 150000],
    ['Manufacturing', 'Chiller failure', /Utilities\/Chiller\/Fault/, 20000],
    ['Manufacturing', 'Instrument air loss', /AirCompressor\/Fault/, 20000],
    ['Manufacturing', 'Low CO2', /Filling\/CO2Pressure/, 120000],
    ['Manufacturing', 'Batch over temperature', /Mixing\/BatchTemperature/, 40000],
  ];
  for (const [siteName, title, re, within] of EFFECTS) {
    test(`${title}: its own alarm goes active`, async () => {
      await reopen('/demo');
      await g.quietPlant();
      await site(siteName);
      await button(title).click();
      await g.until(`the ${title} alarm`, async () => (await g.openAlarms()).some((a) => g.isActive(a) && re.test(a.source)), { within, every: 1000 });
    });
  }

  test('the Demo Control page fits 1366x640 without scrolling', async () => {
    await reopen('/demo');
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), []);
    await site('Manufacturing');
    await g.settled(page);
    assert.deepEqual(await g.layoutProblems(page), []);
  });
});

describe('Demo Control: Reset plant', () => {
  before(async () => { await reopen('/demo'); });

  test('after faults and two scenarios, Reset plant returns both plants to normal and the alarms clear', async () => {
    await site('Water');
    await button('Chlorine dose pump failure').click();
    await site('Manufacturing');
    await button('Case packer jam - line stops').click();
    // a pump fault and a decayed residual, so there is something to reset
    await g.writeTags({ 'Distribution/HighLiftPump01/Fault': true, 'Intake/RawWaterPump02/Fault': true });
    await g.until('residual to decay below 0.9', async () => (await g.tagValue('Chemical/ChlorineResidual')).value < 0.9, { within: 60000, every: 1000 });
    await g.until('a jam and a fault active', async () => {
      // the pump fault is injected by hand and the plant clears a fault now and then (about one tick in fifty), so it
      // is put back on every pass until its alarm is up; the jam is held by the scenario
      await g.writeTags({ 'Distribution/HighLiftPump01/Fault': true });
      const a = (await g.openAlarms()).filter(g.isActive);
      return a.some((x) => /CasePacker\/Jam/.test(x.source)) && a.some((x) => /HighLiftPump01\/Fault/.test(x.source));
    }, { within: 20000, every: 500 });
    const jam = await g.tagValues(['Packaging/CasePacker/Jam', 'Packaging/LineStopped']);
    assert.equal(jam['Packaging/CasePacker/Jam'].value, true, 'precondition: the packer is jammed');

    await button('Reset plant').click();

    await g.until('scenarios back to None', async () => {
      const t = await scen();
      return t['Plant/DemoScenario'].value === 'None' && t['Utilities/DemoScenario'].value === 'None';
    }, { within: 10000, every: 250 });
    const t = await scen();
    assert.equal(t['Plant/DemoScenarioActive'].value, false);
    assert.equal(t['Utilities/DemoScenarioActive'].value, false);
    const v = await g.tagValues(['Distribution/HighLiftPump01/Fault', 'Intake/RawWaterPump02/Fault', 'Packaging/CasePacker/Jam', 'Packaging/LineStopped']);
    for (const [p, x] of Object.entries(v)) assert.equal(x.value, false, `${p} after reset`);
    // values re-seeded healthy (the simulation then moves them a little each second)
    const res = (await g.tagValue('Chemical/ChlorineResidual')).value;
    assert.ok(res > 0.9 && res < 1.2, `residual ${res}`);
    // and the alarm system follows: nothing is active any more
    const injected = /Motor Fault|Jam Detected|Line Stopped|Residual Below Compliance|Residual Low/;
    await g.until('the alarms the scenarios raised to clear', async () => (await g.openAlarms()).filter((a) => g.isActive(a) && injected.test(a.source)).length === 0, { within: 30000, every: 1000 });
    // the page agrees with the alarm system about how many are left
    await g.until('the sidebar to agree', async () => (await navCounts()).active === (await g.openAlarms()).filter(g.isActive).length, { within: 15000, every: 500 });
  });
});

describe('Header: switch site', () => {
  before(async () => { await reopen('/'); });

  test('switching site rescopes the header, the sidebar counts, the scenario list and every screen', async () => {
    // Pump trips holds two Water alarms and the packer jam one Manufacturing alarm, so a mix-up cannot pass by coincidence.
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true, 'Utilities/DemoScenario': 'LineJam', 'Utilities/DemoScenarioActive': true });
    const board = async () => {
      const a = (await g.openAlarms()).filter(g.isActive);
      return { water: a.filter((x) => g.WATER.includes(x.area)).length, mfg: a.filter((x) => g.MFG.includes(x.area)).length };
    };
    // The alarm set keeps evolving as the scenarios run, so each page reading is compared with the gateway's own count
    // at the same moment, and only counted when the two sites differ - a page showing both plants could not match.
    const pageMatches = async (siteName, read) => {
      const b = await board();
      const [mine, other] = siteName === 'Water' ? [b.water, b.mfg] : [b.mfg, b.water];
      return mine !== other && (await read()) === mine;
    };
    await g.until('both plants to have alarms', async () => { const b = await board(); return b.water >= 2 && b.mfg >= 1; }, { within: 30000, every: 500 });

    await reopen('/');
    assert.match(await page.locator('[data-component-path="L[0].0:0"]').innerText(), /WATER TREATMENT PLANT/);
    await g.until('the sidebar to count Water only', () => pageMatches('Water', async () => (await navCounts()).active), { within: 30000, every: 500 });

    await site('Manufacturing');
    await g.until('the sidebar subtitle to change', async () => /MANUFACTURING/.test(await page.locator('[data-component-path="L[0].0:0"]').innerText()), { within: 10000, every: 250 });
    await g.until('the sidebar to count Manufacturing only', () => pageMatches('Manufacturing', async () => (await navCounts()).active), { within: 30000, every: 500 });
    assert.match(await page.locator('[data-component-path="C.0:0:3"]').innerText(), /MEDIUM/);

    // the choice holds across screens: Alarm Status lists only that site's alarms
    await page.getByText('Alarm Status', { exact: true }).first().click();
    const table = page.locator('[data-component="ia.display.alarmstatustable"]');
    await table.waitFor();
    const activeOnTable = async () => Number((await table.innerText()).match(/(\d+)\s*ACTIVE/)[1]);
    await g.until('the status table to count Manufacturing only', () => pageMatches('Manufacturing', activeOnTable), { within: 30000, every: 500 });
    const rows = await table.innerText();
    assert.match(rows, /Case Packer/);
    assert.doesNotMatch(rows, /High Lift Pump|Raw Water Pump/);

    // and back: Water
    await site('Water');
    await g.until('the status table to count Water only', () => pageMatches('Water', activeOnTable), { within: 30000, every: 500 });
    const water = await table.innerText();
    assert.match(water, /High Lift Pump 1/);
    assert.doesNotMatch(water, /Case Packer/);
    assert.match(await page.locator('[data-component-path="L[0].0:0"]').innerText(), /WATER TREATMENT PLANT/);
  });

  test('the selected site is the one the next scenario press applies to', async () => {
    await reopen('/demo');
    await site('Manufacturing');
    await button('Storm / high raw turbidity').waitFor({ state: 'hidden', timeout: 10000 });
    await button('Chiller failure').waitFor({ state: 'visible', timeout: 10000 });
    await site('Water');
    await button('Chiller failure').waitFor({ state: 'hidden', timeout: 10000 });
    await button('Storm / high raw turbidity').waitFor({ state: 'visible', timeout: 10000 });
  });
});

describe('Acknowledge alarms', () => {
  // Scenarios hold their faults, so the alarms stay active for the length of a test.
  const raise = async () => {
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true, 'Utilities/DemoScenario': 'LineJam', 'Utilities/DemoScenarioActive': true });
    await g.until('at least three active unacknowledged alarms on both sites', async () => {
      const a = (await g.openAlarms()).filter((x) => g.isActive(x) && g.isUnacked(x));
      return a.length >= 3 && a.some((x) => g.WATER.includes(x.area)) && a.some((x) => g.MFG.includes(x.area));
    }, { within: 30000, every: 500 });
  };

  test('Acknowledge all on Demo Control acknowledges every alarm on both sites and journals each acknowledgement', async () => {
    await raise();
    const t0 = Date.now();
    await reopen('/demo');
    const unacked = (await g.openAlarms()).filter(g.isUnacked);
    assert.ok(unacked.length >= 3);
    await button('Acknowledge all').click();
    await g.until('every alarm acknowledged', async () => { const left = (await g.openAlarms()).filter(g.isUnacked); return unacked.every((a) => !left.some((x) => x.source === a.source)); }, { within: 15000, every: 500 });
    // they are still active - acknowledged is not cleared
    for (const a of unacked) {
      const now = (await g.allAlarms()).find((x) => x.source === a.source);
      assert.ok(now, `${a.source} still on the board`);
      assert.ok(['Active, Acknowledged', 'Cleared, Acknowledged'].includes(now.state), `${a.source}: ${now.state}`);
    }
    // the journal has an acknowledgement row for each alarm that was waiting
    const acks = await g.until('acknowledgement rows in the journal', async () => {
      const r = (await g.probe('sql', { q: 'acks', since: String(t0 - 1000) })).rows;
      return unacked.every((a) => r.some((x) => x[0] === a.source)) ? r : null;
    }, { within: 30000, every: 1000 });
    assert.ok(acks.length >= unacked.length);
    // The sidebar says so: its counts are the gateway's for the Water site (the session's site), read in the same poll.
    // Not "0 unacknowledged": the scenarios keep raising knock-on alarms after the press (on the oci rig the clearwater
    // tank's Level Low and Level Critically Low went active after it), and those are rightly unacknowledged. Both
    // counts must agree, so a sidebar that stopped updating does not pass when a knock-on happens to match its old count.
    await g.until('the sidebar to count the Water alarms the gateway holds', async () => {
      const n = await navCounts();
      const w = (await g.openAlarms()).filter((x) => g.isActive(x) && g.WATER.includes(x.area));
      return n.active === w.length && n.unacked === w.filter(g.isUnacked).length;
    }, { within: 15000, every: 500 });
  });

  test('Acknowledge on the Alarm Status table acknowledges only the selected alarm', async () => {
    await g.quietPlant();
    await g.writeTags({ 'Plant/DemoScenario': 'PumpFailure', 'Plant/DemoScenarioActive': true });
    await g.until('both pump alarms unacknowledged', async () => {
      const a = (await g.openAlarms()).filter((x) => g.isActive(x) && g.isUnacked(x));
      return a.some((x) => /HighLiftPump01\/Fault/.test(x.source)) && a.some((x) => /RawWaterPump02\/Fault/.test(x.source));
    }, { within: 20000, every: 500 });
    const t0 = Date.now();
    await reopen('/status');
    const table = page.locator('[data-component="ia.display.alarmstatustable"]');
    // The rows must be the alarms that are active now: until the table refreshes it can still show the earlier
    // Cleared, Acknowledged event of the same two alarms (quietPlant cleared and acknowledged them), and a row picked
    // there has nothing to acknowledge and is replaced, with its selection, a moment later.
    const rowStates = async () => table.locator('.ia_table__body__row').evaluateAll((xs) => xs.map((x) => x.innerText.replace(/\s*\n\s*/g, ' | ')));
    await g.until('both pump rows on the table, active and unacknowledged', async () => {
      const r = await rowStates();
      return ['High Lift Pump 1', 'Raw Water Pump 2'].every((n) => r.some((x) => x.includes(`/ ${n} / Motor Fault`) && x.includes('Active, Unacknowledged')));
    }, { within: 15000, every: 500 });
    // the table rebuilds its rows whenever the alarm set changes, and a rebuild drops the selection:
    // the plant's own filter backwash alarms come and go, so click only after the set has held still
    let held = { key: '', since: 0 };
    await g.until('the alarm set to hold still for 4 s', async () => {
      const key = (await g.openAlarms()).map((x) => x.source + x.state).sort().join('|');
      if (key !== held.key) held = { key, since: Date.now() };
      return Date.now() - held.since >= 4000;
    }, { within: 90000, every: 500 });
    // the checkbox is drawn by the first cell of the row; the input itself is not clickable
    const row = table.locator('.ia_table__body__row').filter({ hasText: 'Intake / Raw Water Pump 2 / Motor Fault' }).filter({ hasText: 'Active, Unacknowledged' }).first();
    await row.locator(':scope > *').first().click();
    const ackBtn = table.getByRole('button', { name: 'Acknowledge', exact: true });
    // the button enables when a row is selected; say what the alarm and table were if it does not
    await g.until('the row to be selected (Acknowledge enabled)', async () => await ackBtn.isEnabled(), { within: 5000, every: 250 })
      .catch(async (e) => { throw new Error(`${e.message}; alarms ${JSON.stringify((await g.openAlarms()).map((x) => [x.source, x.state]))}; table ${(await table.innerText()).replace(/\n+/g, ' | ').slice(0, 500)}; checked ${await table.locator('input[type=checkbox]:checked').count()} of ${await table.locator('input[type=checkbox]').count()}; row ${(await row.innerText()).replace(/\n+/g, ' | ')}; cells ${await row.locator(':scope > *').count()}`); });
    await ackBtn.click();
    await g.until('the pump 2 alarm acknowledged', async () => (await g.openAlarms()).some((a) => /RawWaterPump02\/Fault/.test(a.source) && a.state === 'Active, Acknowledged'), { within: 15000, every: 500 });
    const a = await g.openAlarms();
    assert.equal(a.find((x) => /HighLiftPump01\/Fault/.test(x.source)).state, 'Active, Unacknowledged', 'the other alarm is untouched');
    await g.until('its acknowledgement in the journal', async () => (await g.probe('sql', { q: 'acks', since: String(t0 - 1000) })).rows.some((r) => /RawWaterPump02/.test(r[0])), { within: 30000, every: 1000 });
  });
});
