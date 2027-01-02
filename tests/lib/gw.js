// Shared helpers for the gateway tests (tests/*.spec.js).
//
// The tests drive the real Perspective pages with Playwright and then read the
// result from where it landed - tag values, alarm state, journal rows and config
// resources - through the PROBE, a second WebDev project (tests/probe/) that
// uses the platform's own system.* calls and none of the demo's scripts, so a
// bug in AlarmDemo.* cannot hide itself from the check that is looking for it.
//
// Environment: GATEWAY_URL (default http://localhost:8088), PLAYWRIGHT (path to a
// playwright install, if `require('playwright')` does not resolve on its own).
// The probe is a WebDev resource that requires the gateway's Administrator login, so the specs need IGN_ADMIN_PASSWORD
// (and IGN_ADMIN_USER, default admin) in the environment: never in a file, never printed.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { live, settled } = require('../../tools/lib/page.js');

const GATEWAY = (process.env.GATEWAY_URL || 'http://localhost:8088').replace(/\/$/, '');
const PROJECT = process.env.DEMO_PROJECT || 'AlarmDemo';
const PROBE = `${GATEWAY}/system/webdev/${process.env.PROBE_PROJECT || 'AlarmDemoProbe'}/probe`; // PROBE_PROJECT=Edge on an Edge gateway
const ADMIN = `${GATEWAY}/system/webdev/${PROJECT}/admin`;
// The laptop the demo is built for: every screen must fit it without page scroll.
const VIEWPORT = { width: 1366, height: 640 };
const PROVIDER = process.env.DEMO_PROVIDER || 'AlarmDemo'; // `edge` when the specs are pointed at an Ignition Edge gateway
const JOURNAL = process.env.DEMO_JOURNAL || 'AlarmDemo';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); // the interval between two looks in until()

async function getJson(url, params) {
  const u = new URL(url);
  if (url === PROBE) { u.searchParams.set('provider', PROVIDER); u.searchParams.set('journal', JOURNAL); }
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  // A fresh connection for every call: the gateway closes idle keep-alive sockets (a spec that waits a minute on a
  // dialog then fails its next fetch with "fetch failed" on the dead one).
  const headers = { Connection: 'close' };
  if (url === PROBE) {
    // the probe requires the gateway's Administrator login (HTTP Basic)
    if (!process.env.IGN_ADMIN_PASSWORD) throw new Error('IGN_ADMIN_PASSWORD is not set: the probe answers only to the gateway administrator');
    headers.Authorization = 'Basic ' + Buffer.from(`${process.env.IGN_ADMIN_USER || 'admin'}:${process.env.IGN_ADMIN_PASSWORD}`).toString('base64');
  }
  const res = await fetch(u, { headers, signal: AbortSignal.timeout(120000) });
  const text = await res.text();
  try { return JSON.parse(text); } catch (e) { throw new Error(`${u.pathname}${u.search}: HTTP ${res.status}, not JSON: ${text.slice(0, 200)}`); }
}

// One probe call; throws if the probe itself reports a failure.
async function probe(cmd, params) {
  const r = await getJson(PROBE, { cmd, ...(params || {}) });
  assert.equal(r.ok, true, `probe ${cmd} failed: ${r.error}`);
  return r;
}

const wipe = () => probe('wipe', { confirm: 'wipe-the-demo' });
// The demo's headless endpoint. Route tests use this; page tests never do.
const admin = (cmd, params) => getJson(ADMIN, { cmd, ...(params || {}) });

// Wait for `fn` to return a truthy value, polling every `every` ms, and fail with
// `what` after `within` ms. This waits for a gateway to do something; it never
// re-runs a failed assertion.
async function until(what, fn, { within, every = 500 }) {
  const deadline = Date.now() + within;
  let last;
  for (;;) {
    last = await fn();
    if (last) return last;
    if (Date.now() > deadline) throw new Error(`timed out after ${within} ms waiting for ${what}`);
    await sleep(every);
  }
}

async function tagValues(paths) {
  const r = await probe('tags', { paths: paths.map((p) => `[${PROVIDER}]${p}`).join(',') });
  const out = {};
  for (const p of paths) out[p] = r.tags[`[${PROVIDER}]${p}`];
  return out;
}
async function writeTags(map) {
  const paths = Object.keys(map);
  await probe('write', { paths: paths.map((p) => `[${PROVIDER}]${p}`).join(','), values: JSON.stringify(paths.map((p) => map[p])) });
}
// Open (not Cleared+Acknowledged) alarms, with the area taken from the source path.
async function openAlarms() {
  const r = await probe('alarms', { open: '1' });
  return r.alarms.map((a) => ({ ...a, area: (a.source.match(/\/tag:([^/]+)\//) || [])[1] }));
}
const WATER = ['Intake', 'Filtration', 'Chemical', 'Distribution', 'Plant'];
const MFG = ['Mixing', 'Filling', 'Packaging', 'Utilities'];
const isActive = (a) => a.state.startsWith('Active');
const isUnacked = (a) => a.state.endsWith('Unacknowledged');
// Every alarm in the status table, cleared and acknowledged ones included.
async function allAlarms() {
  const r = await probe('alarms');
  return r.alarms.map((a) => ({ ...a, area: (a.source.match(/\/tag:([^/]+)\//) || [])[1] }));
}
async function tagValue(path) { return (await tagValues([path]))[path]; }

// Launch a browser with one page on the demo, sized like the laptop screen.
async function open(page_, path, { timeout = 60000 } = {}) {
  const ctx = await page_.browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`${GATEWAY}/data/perspective/client/${PROJECT}${path}`, { waitUntil: 'load' });
    await live(page, { timeout });
  } catch (e) { await ctx.close(); throw e; }
  page.errors = errors;
  return page;
}

async function launch() {
  const browser = await chromium.launch();
  return { browser, open: (path, opts) => open({ browser }, path, opts), close: () => browser.close() };
}

// Wait for the page's layout to stop moving: every component's box and scroll size read the same `samples` times in
// a row, `every` ms apart (so for at least (samples - 1) * every ms). Perspective lays a page out over several frames
// after a load or a reload - after a reload the sidebar grows from about 378 to 394 px in under half a second - and a
// layout assertion made inside that moment measures one frame, not the page. This waits for the page to be still; it
// asserts nothing, so a layout that settles with a scroll bar still has it afterwards and the assertion fails.
// (settled() is in tools/lib/page.js, which the tools use too.)

// Does the page scroll, or does any element scroll inside it? Same threshold as
// tools/layout-check.js: an overflow of 1-4 px on an auto/scroll axis is a bug.
async function layoutProblems(page, { hairlineOnly = false } = {}) {
  return page.evaluate((hairlineOnly) => {
    const out = [];
    const de = document.documentElement;
    if (de.scrollHeight > de.clientHeight || de.scrollWidth > de.clientWidth) out.push(`page scrolls ${de.scrollHeight}x${de.scrollWidth} > ${de.clientHeight}x${de.clientWidth}`);
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue; // Ignition's own closed modal is laid out but not shown
      for (const [ov, sc, cl, ax] of [[cs.overflowY, el.scrollHeight, el.clientHeight, 'y'], [cs.overflowX, el.scrollWidth, el.clientWidth, 'x']]) {
        if ((ov === 'auto' || ov === 'scroll') && sc > cl && cl > 0 && (!hairlineOnly || sc - cl <= 4)) {
          let own = el;
          while (own && !own.getAttribute('data-component-path')) own = own.parentElement;
          out.push(`${(own && own.getAttribute('data-component-path')) || el.className} scrolls on ${ax}: ${sc} > ${cl}`);
        }
      }
    }
    return out;
  }, hairlineOnly);
}

module.exports = { JOURNAL, wipe, allAlarms, writeTags, openAlarms, WATER, MFG, isActive, isUnacked, GATEWAY, PROJECT, PROVIDER, VIEWPORT, ADMIN, PROBE, sleep, getJson, probe, admin, until, tagValue, tagValues, launch, layoutProblems, settled, assert };

// ---- the stock Alarm Status table --------------------------------------------
// Tick the row of one active alarm, once `listed` (display paths) are all on the table as active and unacknowledged, and
// wait for the button that acts on it to be enabled.
// The rows must be the alarms that are active now: until the table refreshes it can still show the earlier Cleared,
// Acknowledged event of the same alarm (quietPlant cleared and acknowledged it), and a row picked there is replaced, with
// its selection, a moment later. The table also rebuilds its rows whenever the alarm set changes, and a rebuild drops the
// selection: the plant's own filter backwash alarms come and go, so click only after the set has held still.
async function selectAlarm(table, listed, path, button) {
  const rows = () => table.locator('.ia_table__body__row').evaluateAll((xs) => xs.map((x) => x.innerText.replace(/\s*\n\s*/g, ' | ')));
  await until('the rows on the table, active and unacknowledged', async () => {
    const r = await rows();
    return listed.every((n) => r.some((x) => x.includes(n) && x.includes('Active, Unacknowledged')));
  }, { within: 15000, every: 500 });
  let held = { key: '', since: 0 };
  await until('the alarm set to hold still for 4 s', async () => {
    const key = (await openAlarms()).map((x) => x.source + x.state).sort().join('|');
    if (key !== held.key) held = { key, since: Date.now() };
    return Date.now() - held.since >= 4000;
  }, { within: 90000, every: 500 });
  // the checkbox is drawn by the first cell of the row; the input itself is not clickable
  const row = table.locator('.ia_table__body__row').filter({ hasText: path }).filter({ hasText: 'Active, Unacknowledged' }).first();
  await row.locator(':scope > *').first().click();
  const act = table.getByRole('button', { name: button });
  // the button enables when a row is selected; say what the alarms and the table were if it does not
  await until(`the row to be selected (${button} enabled)`, async () => act.isEnabled(), { within: 5000, every: 250 })
    .catch(async (e) => { throw new Error(`${e.message}; alarms ${JSON.stringify((await openAlarms()).map((x) => [x.source, x.state]))}; table ${(await table.innerText()).replace(/\n+/g, ' | ').slice(0, 500)}; checked ${await table.locator('input[type=checkbox]:checked').count()} of ${await table.locator('input[type=checkbox]').count()}`); });
}
Object.assign(module.exports, { selectAlarm });

// ---- the Setup screen ------------------------------------------------------
// One checklist row, found by its title. A checklist row is the flex container whose own first child is the status
// chip; nothing else on the screen is. Matching on "a container with this text and a button" also found the Database
// connection card above the list (same title, its own button), and before the checklist state came back from the
// gateway the rows' titles were still empty, so the card was the only match and its title was read as the status.
function setupRow(page, title) {
  return page.locator('[data-component="ia.container.flex"]:has(> [data-component="ia.display.label"].psc-ad-chip)')
    .filter({ has: page.getByText(title, { exact: true }) });
}
// A row's labels are bound to the same answer from the gateway but are drawn one by one, so a row that is found by its
// title can still have an empty status: wait for the label to have its text rather than read whatever is there.
async function rowLabel(page, title, n) {
  const label = setupRow(page, title).locator('[data-component="ia.display.label"]').nth(n);
  return until(`label ${n} of the row "${title}"`, async () => (await label.count()) === 1 && (await label.innerText()).trim(), { within: 20000, every: 100 });
}
const rowStatus = (page, title) => rowLabel(page, title, 0);
const rowDetail = (page, title) => rowLabel(page, title, 2);
// The line beside the action buttons, where a press reports what it did.
const busyLine = (page) => page.locator('[data-component="ia.container.flex"]')
  .filter({ has: page.getByText('Set up this gateway', { exact: true }) })
  .last().locator('[data-component="ia.display.label"]').last();
const clickCreate = (page, title) => setupRow(page, title).getByText('Create', { exact: true }).click();
// Sign in to the project the way a visitor does: the Sign in button of the download row on Setup, then the gateway's
// own sign-in page. Ends back on Setup, signed in (the row offers Download).
async function signIn(page, user = process.env.IGN_ADMIN_USER || 'admin', password = process.env.IGN_ADMIN_PASSWORD) {
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/idp\//, { timeout: 30000 });
  await page.locator('input[name=username]').fill(user);
  await page.locator('input[name=username]').press('Enter');
  await page.locator('input[name=password]').fill(password);
  await page.locator('input[name=password]').press('Enter');
  await live(page);
  await page.getByRole('button', { name: 'Download', exact: true }).waitFor({ timeout: 30000 });
}
Object.assign(module.exports, { signIn });
Object.assign(module.exports, { setupRow, rowStatus, rowDetail, busyLine, clickCreate });

// ---- a gateway the demo has been set up on ----------------------------------
// Preconditions for the screens that need a running demo. If the probe finds
// anything missing, the real Setup button is pressed; a gateway that is already
// complete is left alone.
async function setUpState() {
  const has = async (type, name) => (await probe('resource', { type, name })).exists;
  if (!(await has('database-connection', 'AlarmDemoDB')) || !(await has('tag-provider', PROVIDER)) || !(await has('alarm-journal', PROVIDER))) return false;
  const t = await probe('tagtree');
  const ppl = await probe('people');
  const rosters = (await probe('resources', { type: 'roster-config' })).names || [];
  const tables = (await probe('sql', { q: 'tables' })).rows.flat();
  const rows = tables.includes('alarm_events') ? (await probe('sql', { q: 'count' })).rows[0][0] : 0;
  return t.counts.alarms === 76 && t.counts.tags >= 138 && ['Operations', 'Maintenance', 'Management'].every((n) => rosters.includes(n))
    && ['jsmith', 'tnguyen'].every((u) => ppl.users.map((x) => x.toLowerCase()).includes(u)) && rows >= 100;
}
async function ensureSetUp(L) {
  if (await setUpState()) return;
  const page = await L.open('/setup');
  await page.getByText('Set up this gateway', { exact: true }).click();
  await until('Setup to finish', async () => /created|written|nothing to do/.test(await busyLine(page).innerText()), { within: 180000, every: 1000 });
  await page.context().close();
  assert.equal(await setUpState(), true, 'the gateway is still not set up after pressing Set up this gateway');
}

// A quiet plant: scenarios off, faults cleared, every alarm acknowledged. Written
// straight to the tags and the alarm system, not through the demo's Reset. The
// simulation's own noise still raises a low-level alarm now and then (a residual
// drifting past its limit), so "quiet" means nothing waiting to be acknowledged,
// not nothing active.
const FAULTS = ['Mixing/Mixer01/Fault', 'Mixing/Mixer02/Fault', 'Mixing/Mixer01/Jam', 'Mixing/Mixer02/Jam', 'Filling/Filler/Fault', 'Filling/Filler/Jam',
  'Filling/Capper/Fault', 'Filling/Capper/Jam', 'Packaging/Labeller/Fault', 'Packaging/Labeller/Jam', 'Packaging/CasePacker/Fault', 'Packaging/CasePacker/Jam',
  'Packaging/Palletiser/Fault', 'Packaging/Palletiser/Jam', 'Utilities/AirCompressor/Fault', 'Utilities/Chiller/Fault', 'Intake/RawWaterPump01/Fault',
  'Intake/RawWaterPump02/Fault', 'Distribution/HighLiftPump01/Fault', 'Distribution/HighLiftPump02/Fault', 'Distribution/HighLiftPump03/Fault',
  'Chemical/Chlorine/PumpFault', 'Chemical/Fluoride/PumpFault', 'Chemical/Coagulant/PumpFault'];
async function quietPlant() {
  const w = { 'Plant/DemoScenario': 'None', 'Plant/DemoScenarioActive': false, 'Utilities/DemoScenario': 'None', 'Utilities/DemoScenarioActive': false,
    'Chemical/ChlorineResidual': 1.05, 'Intake/RawTurbidity': 8.0, 'Packaging/OEE': 87.0, 'Mixing/BatchTemperature': 22.5 };
  for (const f of FAULTS) w[f] = false;
  // The plant also breaks down at random (a fault or a jam every few minutes), so the faults are cleared again on
  // every pass rather than once. And its tick reads the tags, works, and writes them back: one that was under way when a
  // pass wrote puts a fault back, whose alarm is then acknowledged and never clears, so a test that raises it again waits
  // for a new alarm that cannot come. So the plant is quiet when, a second after a pass, every fault is still clear.
  let passes = 0;
  await until('the faults to stay clear and nothing to be waiting for acknowledgement', async () => {
    const stayed = passes++ > 0 && Object.values(await tagValues(FAULTS)).every((t) => t.value === false);
    await writeTags(w);
    await probe('ackall');
    return stayed && (await openAlarms()).filter(isUnacked).length === 0;
  }, { within: 30000, every: 1000 });
}
Object.assign(module.exports, { setUpState, ensureSetUp, quietPlant, FAULTS });
