// The real test of "Download this project", for any project that carries the shared script and view.
//
//   const { testDownload } = require('./download/test-download');
//   testDownload({ project: 'Demo_Grain', zip: process.argv[2], home: '/', homeText: 'Overview', row: '/settings',
//                  setup: async (page) => { ...press what the README says... } });
//
// Run it through test-download.sh, which brings up the two gateways it needs and writes their credentials:
// `rig` runs the project, `rig2` starts empty and takes the downloaded file. Exits 0 only if every check passes.
//
//   project   the project's name on the gateway
//   zip       the build under test, as package.sh wrote it (a release or a dev build)
//   home      the path of the home page
//   homeText  text only the working home page shows
//   row       the path of the page that holds the row (default: home)
//   openRow   async (page) => {}   optional: what to press on that page before the row shows (a tab, a drawer)
//   setup     async (page) => {}   the README's Setup steps, on the new gateway, signed in as an Administrator;
//             it must wait for its own result
//   repo      the folder that holds the project's LICENSE and NOTICE.md (default: the one tools/ is in)
//   accept    console messages that are not faults: [{text, at, reason}], each matched by its exact text and the path of
//             the file it names; anything else a page logs as an error fails the test
//   ownAudit  true when Setup makes the audit profile <project>_Audit: a download there must be recorded in it
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, execFile } = require('child_process');
const { chromium } = require('playwright');
const TOOLKIT = process.env.IGNITION_TOOLKIT || '/Home-Claude/ignition-claude-toolkit';
const { credentials, signInToProject } = require(path.join(TOOLKIT, 'plugins/ignition/skills/verify-view/tool/signin'));
const WS = process.env.IGNITION_WORKSPACE;
const T = 60000;
const PERSPECTIVE = 'com.inductiveautomation.perspective/';
const SAYS = {
  signIn: 'Sign in to download this project.',
  busy: 'Another download is being prepared. Try again in a moment.',
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const py = (code, ...args) => execFileSync('python3', ['-I', '-c', code, ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });

// {name: content hash} of a zip's files, with what a gateway rewrites on import taken out: the white space of
// project.json and resource.json, the order of a resource's file list, and its lastModification and signature.
const contents = (zip) => JSON.parse(py(`
import hashlib, json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); out = {}
if z.testzip(): sys.exit('damaged: ' + z.testzip())
for n in z.namelist():
    if n.endswith('/'): continue
    if n in out: sys.exit('twice in the zip: ' + n)
    d = z.read(n)
    if n == 'project.json' or n.endswith('/resource.json'):
        j = json.loads(d)
        for k in ('lastModification', 'lastModificationSignature'): j.get('attributes', {}).pop(k, None)
        if 'files' in j: j['files'].sort()
        d = json.dumps(j, sort_keys=True).encode()
    out[n] = hashlib.sha256(d).hexdigest()
print(json.dumps(out, sort_keys=True))`, zip));
// A file of a zip as base64, or null.
const inZip = (zip, name) => JSON.parse(py('import base64,json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nprint(json.dumps(base64.b64encode(z.read(sys.argv[2])).decode() if sys.argv[2] in z.namelist() else None))', zip, name));
const same = (a, b) => JSON.stringify(contents(a)) === JSON.stringify(contents(b));
const titleOf = (zip) => JSON.parse(py('import sys,zipfile\nprint(zipfile.ZipFile(sys.argv[1]).read("project.json").decode())', zip)).title;
const versionOf = (title) => { const m = /(?:^|\s)v?(\d+\.\d+\.\d+)$/.exec(title); return m ? 'v' + m[1] : 'dev'; };

// Every console error and uncaught exception of the pages given to add(). ACCEPTED holds for every project.
const ACCEPTED = [];
const consoleWatch = (accept = []) => {
  const seen = [], ok = ACCEPTED.concat(accept), short = (u) => { try { return new URL(u).pathname; } catch (e) { return ''; } };
  if (ok.some(a => !a.text || !a.reason)) throw new Error('an accepted console message needs its text and a reason');
  const known = (e) => ok.find(a => a.text === e.text && (a.at || '') === e.at);
  return {
    add(page) {
      page.on('console', m => { if (m.type() === 'error') seen.push({ text: m.text(), at: short(m.location().url), page: short(page.url()) }); });
      page.on('pageerror', e => seen.push({ text: `uncaught ${e.message}`, at: '', page: short(page.url()) }));
      return page;
    },
    faults: (from = 0) => seen.slice(from).filter(e => !known(e)),
    count: () => seen.length,
    judge(check) {
      const bad = this.faults();
      check('no page logged a console error', !bad.length, `${bad.length}: ` + [...new Set(bad.map(e => JSON.stringify(e)))].slice(0, 5).join(' | '));
      for (const a of new Set(seen.map(known).filter(Boolean))) console.log(`note accepted in the console: "${a.text}" ${a.at || ''} (${a.reason})`);
    },
  };
};

// A resource folder for a test view, as [name, text] pairs.
const viewFiles = (name, view) => [[`${PERSPECTIVE}views/${name}/view.json`, JSON.stringify(view)],
  [`${PERSPECTIVE}views/${name}/resource.json`, JSON.stringify({ scope: 'G', version: 1, restricted: false, overridable: true, files: ['view.json'], attributes: {} })]];
const flexView = (children, extra) => Object.assign({ custom: {}, params: {}, props: {},
  root: { type: 'ia.container.flex', meta: { name: 'root' }, props: { direction: 'column' }, children } }, extra);
// A page with a button that calls send() with nothing in front of it, and numbers each answer.
const PROBE = flexView([
  { type: 'ia.input.button', meta: { name: 'Call' }, props: { text: 'Call send' }, events: { component: { onActionPerformed: { scope: 'G', type: 'script',
    config: { script: '\timport projectdownload\n\tsaid = projectdownload.send(self.session, self.page)\n\tself.view.custom.calls += 1\n' +
      "\tself.getSibling('Said').props.text = 'said %d: %s' % (self.view.custom.calls, said)" } } } } },
  { type: 'ia.display.label', meta: { name: 'Said' }, props: { text: 'not called' } }], { custom: { calls: 0 } });

// The build with changes, for a throwaway gateway: open (no session permissions), pages {path: view name}, files
// [[name, text]], json (changes to project.json), edit {file: [[from, to]]}, pad: MB of random files to add.
const variant = (zip, out, { open = true, pages = {}, files = [], json = {}, edit = {}, pad = 0 }) => execFileSync('python3', ['-I', '-c', `
import json, os, sys, zipfile
P = '${PERSPECTIVE}'; o = json.load(sys.stdin)
src, dst = zipfile.ZipFile(sys.argv[1]), zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_DEFLATED)
for n in src.namelist():
    if n.endswith('/') or (o['open'] and n.startswith(P + 'session-permissions/')): continue
    d = src.read(n)
    if n == P + 'page-config/config.json':
        j = json.loads(d); j['pages'].update({k: {'title': k, 'viewPath': v} for k, v in o['pages'].items()}); d = json.dumps(j)
    if n == 'project.json': d = json.dumps(dict(json.loads(d), **o['json']))
    for a, b in o['edit'].get(n, []):
        d = d.decode() if isinstance(d, bytes) else d
        if d.count(a) != 1: sys.exit('%s: %r is there %d times' % (n, a, d.count(a)))
        d = d.replace(a, b)
    dst.writestr(n, d)
for n, d in o['files']: dst.writestr(n, d)
for i in range(o['pad'] // 5):
    r = 'com.inductiveautomation.webdev/resources/pad%d/' % i
    dst.writestr(r + 'pad.bin', os.urandom(5 << 20)); dst.writestr(r + 'config.json', '{"resource-type": "file-resource"}')
    dst.writestr(r + 'resource.json', json.dumps({'scope': 'G', 'version': 1, 'restricted': False, 'overridable': True, 'files': ['config.json', 'pad.bin'], 'attributes': {}}))
dst.close()`, zip, out], { input: JSON.stringify({ open, pages, files, json, edit, pad }) });

// The throwaway project Download_Users: its startup script makes the test user, an Administrator, and
// the audit profiles named; its open page /ask answers what the test cannot see from outside.
const usersZip = (out, s, profiles = []) => {
  const ask = "\tfrom java.lang import System\n\tfrom java.lang.management import ManagementFactory\n\twhat = self.params.what\n" +
    "\tif what == 'heap':\n\t\tSystem.gc()\n\t\treturn 'answer: ' + str(ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed() / 1048576)\n" +
    "\tif what == 'users':\n\t\treturn 'answer: ' + system.util.jsonEncode([unicode(u.get(u.Username)) for u in system.user.getUsers('default')])\n" +
    "\tif what.startswith('title-'):\n\t\tfrom com.inductiveautomation.ignition.gateway import IgnitionGateway\n" +
    "\t\treturn 'answer: ' + system.util.jsonEncode({'title': IgnitionGateway.get().getProjectManager().getManifests()[what[6:]].title()})\n" +
    "\trows = system.util.queryAuditLog(auditProfileName=what)\n\tname = lambda r, c: unicode(rows.getValueAt(r, c))\n" +
    "\treturn 'answer: ' + system.util.jsonEncode([dict((c, name(r, c)) for c in ('Actor', 'Actor Host', 'Action', 'Action Target', 'Action Value')) for r in range(rows.getRowCount())])";
  const view = flexView([{ type: 'ia.display.label', meta: { name: 'Answer' }, props: { text: '' }, propConfig: { 'props.text': { binding: { type: 'property',
    config: { path: 'view.params.what' }, transforms: [{ type: 'script', code: ask.replace('self.params.what', 'value') }] } } } }],
  { params: { what: '' }, propConfig: { 'params.what': { paramDirection: 'input', persistent: true } } });
  const res = (files, attributes = {}) => JSON.stringify({ scope: 'G', version: 1, restricted: false, overridable: true, files, attributes });
  const start = `def onStartup():\n\tif 'Administrator' not in [str(r) for r in system.user.getRoles('default')]:\n\t\tsystem.user.addRole('default', 'Administrator')\n` +
    `\tu = system.user.getNewUser('default', ${JSON.stringify(s.user)})\n\tu.set(u.Password, ${JSON.stringify(s.pass)})\n\tu.addRoles(['Administrator'])\n\tr = system.user.addUser('default', u)\n` +
    "\tsystem.util.getLogger('download.test').info('test user: errors %s' % list(r.getErrors()))\n" +
    profiles.map(profile => `\tsystem.config.create(moduleId='ignition', typeId='audit-profile', name=${JSON.stringify(profile)}, config={'profile': {'type': 'local', 'retentionDays': 90}, 'settings': {}}, description=u'', actor='test')\n`).join('');
  execFileSync('python3', ['-I', '-c', 'import json, sys, zipfile\nz = zipfile.ZipFile(sys.argv[1], "w")\nfor n, d in json.load(sys.stdin): z.writestr(n, d)\nz.close()', out], { input: JSON.stringify([
    ['project.json', JSON.stringify({ title: 'test users', description: '', enabled: true, inheritable: false })],
    ['ignition/startup/onStartup.py', start], ['ignition/startup/resource.json', res(['onStartup.py'], { enabled: true })],
    [`${PERSPECTIVE}page-config/config.json`, JSON.stringify({ pages: { '/ask/:what': { title: 'ask', viewPath: 'Ask' } } })],
    [`${PERSPECTIVE}page-config/resource.json`, res(['config.json'])], ...viewFiles('Ask', view)]) });
};

// A shell command on the machine a gateway runs on; and that gateway's log.
const at = (gateway) => process.env['DOWNLOAD_AT_' + gateway].split(' ');
const sh = (gateway, cmd) => { const [on, box] = at(gateway); return execFileSync(process.env.RIG, ['sh', '--rig', on, cmd.replace(/BOX/g, box)], { encoding: 'utf8', maxBuffer: 1 << 28 }); };
const log = (gateway) => sh(gateway, 'docker logs BOX 2>&1');
const userLog = (gateway) => log(gateway).split('\n').filter(l => /test user|UserSource|user source|Idp|IdentityProvider|auth/i.test(l)).slice(-12).join('\n');
const until = async (fn, ms = T) => { for (const end = Date.now() + ms; ;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(250); } };

// Imported means served: the Projects page lists a project a moment before the gateway starts it, and answers 404 till then.
const importZip = async (gateway, file, name, overwrite) => {
  await new Promise((done, bad) => execFile('node', [path.join(WS, 'modules/import-project.js'), '--gateway', gateway, '--zip', file, '--name', name].concat(overwrite ? ['--overwrite'] : []),
    (e, so, se) => e ? bad(new Error(`import of ${name}: ${(se || e.message).trim()}`)) : done()));
  const client = `${credentials(gateway).url}/data/perspective/client/${name}`;
  if (!await until(async () => (await fetch(client)).status === 200)) throw new Error(`${name} was imported on ${gateway} but is not served`);
};

// One run: its browser, its temp folder and its count of failures.
async function start(o) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'download-test-'));
  const browser = await chromium.launch();
  const watch = consoleWatch(o.accept);
  const run = { tmp, watch, failed: 0 };
  run.check = (what, ok, detail) => { console.log((ok ? 'pass ' : 'FAIL ') + what + (!ok && detail ? '  ' + detail : '')); if (!ok) run.failed++; return ok; };
  // An error inside a section (a wait that ran out) is a failure of that section; the rest still runs.
  run.section = async (name, fn) => { try { await fn(); } catch (e) { run.check(name, false, e.message.split('\n')[0]); await run.shots(name); } };
  // DOWNLOAD_SHOTS=<folder>: what every open page showed when a section failed.
  run.shots = async (name) => {
    if (!process.env.DOWNLOAD_SHOTS) return;
    const pages = browser.contexts().flatMap(c => c.pages());
    for (const [i, p] of pages.entries()) await p.screenshot({ path: path.join(process.env.DOWNLOAD_SHOTS, `${name.replace(/\W+/g, '-')}-${i}.png`) }).catch(() => {});
  };
run.users = async (gateway, profiles) => {
    const f = path.join(tmp, gateway + '-users.zip'), user = credentials(gateway + '.signin').user;
    usersZip(f, credentials(gateway + '.signin'), profiles);
    await importZip(gateway, f, 'Download_Users');
    let there = [];
    if (!await until(async () => { there = await run.ask(gateway, 'users'); return there.includes(user); })) throw new Error(`${gateway} has no user ${user}, only ${there}: ${userLog(gateway)}`);
  };
  // A page of a project in a browser of its own; signed in when signIn is true.
  run.open = async (gateway, project, p, signIn) => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 640 }, acceptDownloads: true });
    const page = await context.newPage();
    const s = { page, context, got: [], sent: [] };
    page.on('download', d => s.got.push(d));
    page.on('websocket', w => w.on('framesent', f => s.sent.push(String(f.payload))));
    watch.add(page);
    await page.addInitScript(() => {
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function (d) { window.__socket = this; return send.call(this, d); };
    });
    await page.goto(`${credentials(gateway).url}/data/perspective/client/${project}${p}`, { waitUntil: 'load', timeout: T });
    if (signIn) {
      try { await signInToProject(page, gateway); } catch (e) {
        // Seen once, cause not found: say what the gateway knew of the user at that moment.
        console.log(`note sign-in on ${gateway}: users ${await run.ask(gateway, 'users').catch(x => x.message)}; ${userLog(gateway)}`);
        throw e;
      }
    }
    return s;
  };
  run.row = (page) => page.locator('[data-component-path]').filter({ hasText: /^Download this project \(/ }).first();
  run.openAtRow = async (gateway, project, signIn) => {
    const s = await run.open(gateway, project, o.row, signIn);
    await o.openRow(s.page);
    await run.row(s.page).waitFor({ state: 'visible', timeout: T });
    return s;
  };
  // Press Download: the file, or the words the row shows instead. Words left from the press before are not an answer.
  run.press = async (s, name) => {
    const words = async () => (await run.row(s.page).innerText()).split('\n').find(l => /^(Another|You have|The file|Sign in)/.test(l));
    const n = s.got.length, old = await words();
    await run.row(s.page).getByRole('button', { name: 'Download', exact: true }).click();
    const now = await until(async () => { if (s.got.length > n) return 'file'; const w = await words(); return w !== old && w; });
    if (now !== 'file') return { words: now || 'no answer' };
    const file = path.join(tmp, name);
    await s.got[n].saveAs(file);
    return { file, name: s.got[n].suggestedFilename() };
  };
  // Press the probe's button: call n's own answer proves the gateway has dealt with call n.
  run.callSend = async (s, n) => {
    await s.page.getByRole('button', { name: 'Call send' }).click();
    const said = s.page.getByText(new RegExp(`^said ${n}: `));
    await said.waitFor({ timeout: T });
    return (await said.innerText()).replace(/^said \d+: ?/, '');
  };
  // Import over a project that is there. The old one is served until the new one takes its place, and a page opened in between
  // is told to update as it loads, which Ignition's own client answers with an error: so wait for the new Title.
  run.importOver = async (gateway, file, name) => {
    await importZip(gateway, file, name, true);
    if (!await until(async () => (await run.ask(gateway, 'title-' + name)).title === titleOf(file))) throw new Error(`${name} on ${gateway} never became ${titleOf(file)}`);
  };
  run.ask = async (gateway, what) => {
    const s = await run.open(gateway, 'Download_Users', '/ask/' + what);
    const a = s.page.getByText(/^answer: /);
    await a.waitFor({ timeout: T });
    const text = (await a.innerText()).slice(8);
    await s.context.close();
    return JSON.parse(text);
  };
  // The row where it stands: on screen, the page not scrolling, no text or box of it cut off or outside it.
  run.fit = (page) => run.row(page).evaluate((row) => {
    const e = document.scrollingElement, box = row.querySelector('button').closest('[data-component="ia.container.flex"]'), r = box.getBoundingClientRect();
    // What on the page has a scroll bar, with the row and then without it: a bar only the row brings is a fault.
    const bars = () => [...document.querySelectorAll('*')].filter(x => { const c = getComputedStyle(x), on = (v) => v === 'auto' || v === 'scroll';
      return x !== e && x.clientHeight && ((on(c.overflowY) && x.scrollHeight > x.clientHeight + 1) || (on(c.overflowX) && x.scrollWidth > x.clientWidth + 1)); });
    const withRow = bars();
    let host = box; while (host.parentElement && host.parentElement.children.length === 1) host = host.parentElement;
    const was = host.style.display; host.style.display = 'none';
    const without = bars(); host.style.display = was;
    const fresh = withRow.filter(x => !without.includes(x) && !box.contains(x));
    const cut = [box, ...box.querySelectorAll('*')].filter(x => (x.clientHeight && x.scrollHeight > x.clientHeight + 1) || (x.clientWidth && x.scrollWidth > x.clientWidth + 1));
    const out = [...box.querySelectorAll('*')].filter(x => { const q = x.getBoundingClientRect(); return q.width && (q.top < r.top - 1 || q.bottom > r.bottom + 1 || q.left < r.left - 1 || q.right > r.right + 1); });
    const line = [...box.querySelectorAll('[data-component="ia.display.label"]')].pop();
    return { ok: e.scrollWidth <= innerWidth && e.scrollHeight <= innerHeight && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && !cut.length && !out.length && !fresh.length,
      width: Math.round(r.width), height: Math.round(r.height), lineHeight: Math.round(line.getBoundingClientRect().height), bottom: Math.round(r.bottom),
      bars: fresh.map(x => String(x.className)).slice(0, 2), cut: cut.map(x => String(x.className)).slice(0, 2), out: out.map(x => String(x.className)).slice(0, 2) };
  });
  run.finish = async () => {
    watch.judge(run.check);
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(run.failed ? `${run.failed} check(s) failed` : 'all checks passed');
    process.exitCode = run.failed ? 1 : 0;
    return run.failed;
  };
  return run;
}

async function testDownload(opts) {
  const o = Object.assign({ home: '/', repo: path.resolve(__dirname, '../..'), setup: async () => {}, openRow: async () => {} }, opts);
  o.row = o.row || o.home;
  const zip = path.resolve(o.zip), version = versionOf(titleOf(zip));
  const run = await start(o);
  const { check, section, open, openAtRow, press, callSend, ask, watch, tmp } = run;
  const user = credentials('rig.signin').user;
  // The audit records of a project's downloads with this result.
  const records = async (gateway, project, result) => (await ask(gateway, project + '_Audit'))
    .filter(r => r.Action === 'Download project' && r['Action Target'] === project && r['Action Value'] === `${version}: ${result}`);

  // LICENSE and NOTICE.md at the top of a download, byte for byte the repo's; one the repo has not got must not be there.
  const carries = (zip) => ['LICENSE', 'NOTICE.md'].filter(n => { const f = path.join(o.repo, n);
    return inZip(zip, n) !== (fs.existsSync(f) ? fs.readFileSync(f).toString('base64') : null); });
  const notices = ['LICENSE', 'NOTICE.md'].filter(n => fs.existsSync(path.join(o.repo, n)));

  try {
    await Promise.all([run.users('rig', [o.project + '_Audit', o.project + '_Open_Audit']), run.users('rig2')]);
    await importZip('rig', zip, o.project);
    const openZip = path.join(tmp, 'open.zip');
    variant(zip, openZip, { pages: { '/download-probe': 'DownloadProbe' }, files: viewFiles('DownloadProbe', PROBE) });
    await importZip('rig', openZip, o.project + '_Open');

    let first;
    await section('signed in: the button gives the file', async () => {
      const s = await openAtRow('rig', o.project, true);
      const text = await run.row(s.page).innerText();
      check('the row names the version', text.includes(`(${version})`), text);
      const fit = await run.fit(s.page);
      check('at 1366x640 the row is all on screen, nothing scrolls or is cut', fit.ok, JSON.stringify(fit));
      first = await press(s, 'first.zip');
      if (!check('pressing Download gives a file', !!first.file, first.words)) return;
      check(`the file is ${o.project}-${version}.zip`, first.name === `${o.project}-${version}.zip`, first.name);
      const got = contents(first.file), built = contents(zip);
      const wrong = carries(first.file);
      check(`the repo's ${notices.join(' and ')} ${notices.length > 1 ? 'are' : 'is'} at the top of it, byte for byte`, notices.length > 0 && !wrong.length, wrong.join(', '));
      // Beside those it holds what the gateway keeps of the build: nothing at the top but project.json.
      for (const f of Object.keys(built)) if (!f.includes('/') && f !== 'project.json') delete built[f];
      for (const f of notices) delete got[f];
      const differ = [...new Set([...Object.keys(got), ...Object.keys(built)])].filter(n => got[n] !== built[n]);
      check(`beside them it holds the build's ${Object.keys(built).length} files and no others`, !differ.length && !!got['project.json'], differ.join(', '));
    });

    await section('the download is on record', async () => {
      const line = await until(() => log('rig').split('\n').find(l => l.includes(` asked for ${o.project} ${version}: ok`)));
      const from = / from (\S+) asked/.exec(line || '');
      check("the gateway's log says who took what, which version, from where and that it worked",
        !!from && line.includes(`]: ${user} from `) && from[1] !== 'unknown', line);
      const rows = await until(async () => { const r = await records('rig', o.project, 'ok'); return r.length && r; });
      check(`the audit profile ${o.project}_Audit has the same`, !!rows && rows.length === 1 && rows[0].Actor === user && rows[0]['Actor Host'] === from[1], JSON.stringify(rows));
    });

    await section('two at once', async () => {
      const both = await Promise.all([1, 2].map(() => openAtRow('rig', o.project, true)));
      const got = await Promise.all(both.map((s, i) => press(s, `both${i}.zip`)));
      const told = got.filter(g => !g.file);
      // One is built at a time: a press that met the other is told so, and its user presses again.
      check('two pressed at once: each gets the file or is told another is being prepared', told.length < 2 && told.every(g => g.words === SAYS.busy), JSON.stringify(told));
      for (const i of [0, 1]) if (!got[i].file) got[i] = await press(both[i], `both${i}.zip`);
      check('both end with the whole file, and the same one', got.every(g => g.file && same(g.file, first.file)), JSON.stringify(got));
    });

    await section('signed out', async () => {
      const s = await openAtRow('rig', o.project + '_Open');
      check('signed out, the row asks for a sign-in', (await run.row(s.page).innerText()).includes(SAYS.signIn));
      const fit = await run.fit(s.page);
      check('signed out, the longer words are all on screen too, and the page has no new scroll bar', fit.ok, JSON.stringify(fit));
      await run.row(s.page).getByRole('button', { name: 'Sign in', exact: true }).click();
      await s.page.waitForURL(/\/idp\//, { timeout: T });
      check('signed out, pressing goes to the sign-in page and gives no file', s.got.length === 0);

      const p = await open('rig', o.project + '_Open', '/download-probe');
      let said = await callSend(p, 1);
      check('signed out, calling send() itself gives no file', said === SAYS.signIn && !p.got.length, said);
      // A page that claims to be signed in: the write a changed client would send, then the call again. The gateway's
      // own line proves the write arrived and was refused, not lost.
      const refused = () => log('rig').split('\n').filter(l => /Write from Browser rejected: "auth\.authenticated"/.test(l) && l.includes(`project-name=${o.project}_Open`)).length;
      const before = refused();
      const last = p.sent.filter(f => f.startsWith('sync:')).map(f => JSON.parse(f.slice(5)).sync).pop();
      await p.page.evaluate((n) => window.__socket.send('sync:' + JSON.stringify({ sync: n, views: {}, page: {}, events: [],
        session: { props: { 'auth.authenticated': { $: ['qv', 0, Date.now()], $v: true } } } })), last + 1);
      said = await callSend(p, 2);
      check('signed out, a page that writes itself signed in gets no file', said === SAYS.signIn && !p.got.length, said);
      const rows = await until(async () => { const r = await records('rig', o.project + '_Open', 'refused'); return r.length >= 3 && r; });
      check('each refusal is on record, as not signed in', !!rows && rows.length === 3 && rows.every(r => r.Actor === '(not signed in)' && /\d/.test(r['Actor Host']))
        && log('rig').includes(`]: (not signed in) from ${rows[0]['Actor Host']} asked for ${o.project}_Open ${version}: refused`), JSON.stringify(rows));
      check('and the gateway logged that it refused that write', await until(() => refused() === before + 1, 15000), `${refused() - before} lines`);
    });

    await section('the file on an empty gateway', async () => {
      await importZip('rig2', first.file, o.project);
      const s = await open('rig2', o.project, o.home, true);
      await o.setup(s.page);
      await s.context.close();
      const before = watch.count();
      const h = await open('rig2', o.project, o.home, true);
      await h.page.getByText(o.homeText, { exact: true }).first().waitFor({ state: 'visible', timeout: T });
      const bad = await h.page.locator('.ia_componentQualityOverlay, .component-error, .ia_viewComponent--error').count();
      check('after Setup the home page opens there with no error', !watch.faults(before).length && !bad, JSON.stringify(watch.faults(before).slice(0, 3)) + ` ${bad} bad components`);
    });
    await section('the new gateway gives it in its turn', async () => {
      const r = await openAtRow('rig2', o.project, true);
      const text = await run.row(r.page).innerText();
      check("the new gateway's Title carries the version", text.includes(`(${version})`), text);
      const again = await press(r, 'again.zip');
      check('a download from the new gateway is the same file again', !!again.file && same(again.file, first.file), again.words);
      const wrong = again.file ? carries(again.file) : notices;
      check(`and still carries ${notices.join(' and ')}`, notices.length > 0 && !wrong.length, wrong.join(', '));
      if (o.ownAudit) {
        const rows = await until(async () => { const a = await records('rig2', o.project, 'ok'); return a.length && a; });
        check("it is in the audit profile the project's Setup made", !!rows && rows[0].Actor === user, JSON.stringify(rows));
      }
    });
  } catch (e) {
    check('the test ran to the end', false, e.message.split('\n')[0]);
  }
  return run.finish();
}

module.exports = { testDownload, consoleWatch, start, variant, viewFiles, flexView, importZip, contents, same, sh, log, until, sleep, PROBE, SAYS, T };
