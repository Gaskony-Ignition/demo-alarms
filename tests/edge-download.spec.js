// The download row on Ignition Edge, which has no Import Project: the file a signed-in visitor gets goes in as the
// project folder of a second, blank Edge gateway, and that gateway is set up from it. Brings up its own two gateways
// (tests/lib/rig.sh) and removes them.
//
// Run: node --test tests/edge-download.spec.js      (EDGE_ZIP=<zip> tests that build instead of a dev build of the tree)
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');

const REPO = path.resolve(__dirname, '..');
const RIG = path.join(__dirname, 'lib/rig.sh');
const sh = promisify(execFile);
const NAMES = [`edge-from-${process.pid}`, `edge-to-${process.pid}`];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-download-'));
let gate; // [{ name, url, pass }, ...]
let zip, chromium, pageLib;

const install = (gw, file) => sh(path.join(__dirname, 'lib/load-edge.sh'), ['--zip', file, '--no-probe'],
  { env: { ...process.env, IGN_EDGE_CONTAINER: `rig-${gw.name}`, EDGE_URL: gw.url } });
const admin = async (gw, cmd) => (await fetch(`${gw.url}/system/webdev/Edge/admin?cmd=${cmd}`, { headers: { Connection: 'close' } })).json();
// {file: hash} of a zip, without what the gateway rewrites as it takes a project in: white space and the modification
// stamps of the JSON files, and the order of a resource's file list.
const contents = (file) => JSON.parse(execFileSync('python3', ['-I', '-c', `
import hashlib, json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); out = {}
if z.testzip(): sys.exit('damaged: ' + z.testzip())
for n in z.namelist():
    if n.endswith('/'): continue
    d = z.read(n)
    if n == 'project.json' or n.endswith('/resource.json'):
        j = json.loads(d)
        for k in ('lastModification', 'lastModificationSignature'): j.get('attributes', {}).pop(k, None)
        if 'files' in j: j['files'].sort()
        d = json.dumps(j, sort_keys=True).encode()
    out[n] = hashlib.sha256(d).hexdigest()
print(json.dumps(out, sort_keys=True))`, file], { encoding: 'utf8' }));

// The words in a compressed settings file of a zip, sorted.
const words = (file, name) => JSON.parse(execFileSync('python3', ['-I', '-c', `
import gzip, json, re, sys, zipfile
d = gzip.decompress(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))
print(json.dumps(sorted(set(w.decode() for w in re.findall(rb'[A-Za-z][A-Za-z.-]{3,}', d)))))`, file, name], { encoding: 'utf8' }));

// The Setup page of a gateway, in a browser of its own, signed out.
async function setupPage(gw) {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 640 } })).newPage();
  const got = [];
  page.on('download', (d) => got.push(d));
  await page.goto(`${gw.url}/data/perspective/client/Edge/setup`, { waitUntil: 'load' });
  await pageLib.live(page);
  return { browser, page, got, row: page.locator('.psc-ad-download') };
}
async function signInAndDownload(gw, s, name) {
  const { page, got } = s;
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/idp\//, { timeout: 30000 });
  assert.equal(got.length, 0, 'signed out, pressing it gives no file');
  await page.locator('input[name=username]').fill('admin');
  await page.locator('input[name=username]').press('Enter');
  await page.locator('input[name=password]').fill(gw.pass);
  await page.locator('input[name=password]').press('Enter');
  const button = page.getByRole('button', { name: 'Download', exact: true });
  await button.waitFor({ timeout: 30000 });
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), button.click()]);
  const file = path.join(tmp, name);
  await d.saveAs(file);
  return { file, name: d.suggestedFilename(), url: d.url() };
}

before(async () => {
  ({ chromium } = require(process.env.PLAYWRIGHT || 'playwright'));
  pageLib = require('../tools/lib/page.js');
  gate = await Promise.all(NAMES.map(async (name) => {
    const { stdout } = await sh(RIG, ['up', name, '--edition', 'edge']);
    return { name, url: stdout.match(/\(direct ([^)]*)\)/)[1], pass: execFileSync(RIG, ['pass', name], { encoding: 'utf8' }).trim() };
  }));
  if (process.env.EDGE_ZIP) zip = path.resolve(process.env.EDGE_ZIP);
  else {
    const ws = execFileSync(path.join(__dirname, 'lib/build.sh'), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    zip = path.join(tmp, 'build.zip');
    fs.copyFileSync(path.join(ws, 'dist/Alarm_Demo_Edge.zip'), zip);
    fs.rmSync(path.dirname(ws), { recursive: true, force: true });
  }
});
after(async () => {
  for (const name of NAMES) await sh(RIG, ['down', name]).catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('Download on Ignition Edge', () => {
  let first;

  test('signed out the row asks for a sign-in; signed in it gives the Edge build that is running, and the page does not scroll', async () => {
    await install(gate[0], zip);
    assert.equal((await admin(gate[0], 'setup')).setup.ok, true);
    const s = await setupPage(gate[0]);
    try {
      // the words for this edition come with the checklist, a moment after the page
      await s.row.getByText(/^Sign in to download this project\. Edge has no Import Project: unzip it into the other Edge gateway's project folder/).waitFor({ timeout: 20000 });
      first = await signInAndDownload(gate[0], s, 'first.zip');
      const version = (await admin(gate[0], 'version')).version;
      assert.equal(first.name, version === 'dev' ? 'Edge-dev.zip' : `Edge-v${version}.zip`);
      await pageLib.settled(s.page);
      assert.equal(await s.page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => {
        const c = getComputedStyle(e);
        return e === document.documentElement ? e.scrollHeight > e.clientHeight : c.visibility !== 'hidden' && e.clientHeight > 0 && /auto|scroll/.test(c.overflowY) && e.scrollHeight > e.clientHeight;
      }).length), 0, 'nothing scrolls at 1366x640');
      // the address the browser was sent to gives nothing to anybody signed out
      const again = await fetch(first.url, { headers: { Connection: 'close' } });
      assert.equal(again.status, 401);
    } finally { await s.browser.close(); }
    const got = contents(first.file), want = contents(zip);
    const hash = (f) => execFileSync('sha256sum', [path.join(REPO, f)], { encoding: 'utf8' }).split(' ')[0];
    for (const f of ['LICENSE', 'NOTICE.md']) { assert.equal(got[f], hash(f), `${f}, as the repo has it`); delete got[f]; }
    // Edge itself writes one setting into the project: its own provider, `edge`, as the default tag provider. That file is
    // compared by the words in it; every other file is the build's, byte for byte.
    const PROPS = 'ignition/global-props/data.bin';
    assert.deepEqual(words(first.file, PROPS).filter((w) => !words(zip, PROPS).includes(w)), ['edge', 'setDefaultSQLTagsProviderName']);
    assert.deepEqual(words(zip, PROPS).filter((w) => !words(first.file, PROPS).includes(w)), []);
    delete got[PROPS]; delete want[PROPS];
    assert.deepEqual(got, want, 'and beside them the build that was installed, file for file');
  });

  test('that file, unzipped as the project folder of a blank Edge gateway, sets it up, runs the demo and gives the same file again', async () => {
    await install(gate[1], first.file);
    const r = (await admin(gate[1], 'setup')).setup;
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    const s = await setupPage(gate[1]);
    try {
      await s.page.getByText('30 days of history', { exact: true }).waitFor({ timeout: 30000 });
      const chips = await s.page.locator('.psc-ad-chip').evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.innerText.trim()));
      assert.deepEqual([chips.filter((t) => t === 'READY').length, chips.includes('MISSING')], [11, false]);
      // the plant runs there: a value the timer writes each second moves
      const residual = async () => (await admin(gate[1], 'status')).tags['Intake/RawTurbidity'];
      const was = await residual();
      assert.equal(was.quality, 'Good');
      for (const deadline = Date.now() + 20000; (await residual()).value === was.value;) {
        assert.ok(Date.now() < deadline, 'the raw turbidity never moved');
        await new Promise((ok) => setTimeout(ok, 500));
      }
      const again = await signInAndDownload(gate[1], s, 'again.zip');
      assert.deepEqual(contents(again.file), contents(first.file));
    } finally { await s.browser.close(); }
  });
});
