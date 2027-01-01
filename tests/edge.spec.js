// The Edge build, as far as it can be checked without an Edge gateway.
//
// package.sh makes two zips: the standard project and the same project with the
// tag provider renamed to `edge`, the name Ignition Edge gives its one realtime
// provider. This builds both with the repo's own package.sh (tests/lib/build.sh)
// and checks the second against the first: nothing still says AlarmDemo where
// it must say edge, nothing that must stay AlarmDemo was renamed, and the two
// differ in nothing else. It needs no gateway.
//
// WHAT THIS CANNOT CHECK, and no test here does: that Edge accepts the project
// (Edge has no Import Project page; docs/EDGE.md describes the other route), that
// the Setup screen's Edge-only row switches the visualization module, that the
// journal is Edge's own LOCAL journal, that there is no database module, that
// the provider the platform makes is called `edge`, or the Edge session limit.
// Those need a licensed Edge gateway.
//
// Run: node --test tests/edge.spec.js
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
let ws, std, edge;

function unzipTo(zip, dir) {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('unzip', ['-q', zip, '-d', dir]);
  const files = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else files[path.relative(dir, p)] = fs.readFileSync(p, 'utf8');
  } };
  walk(dir);
  return files;
}
const textFiles = (f) => Object.entries(f).filter(([n]) => /\.(json|py)$/.test(n));

before(() => {
  ws = execFileSync(path.join(ROOT, 'tests/lib/build.sh'), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-spec-'));
  std = unzipTo(path.join(ws, 'dist/Alarm_Demo.zip'), path.join(tmp, 'std'));
  edge = unzipTo(path.join(ws, 'dist/Alarm_Demo_Edge.zip'), path.join(tmp, 'edge'));
});
after(() => { if (ws) fs.rmSync(path.dirname(ws), { recursive: true, force: true }); });

describe('the Edge zip', () => {
  test('package.sh produces both zips, with the same files', () => {
    assert.ok(fs.existsSync(path.join(ws, 'dist/Alarm_Demo.zip')));
    assert.ok(fs.existsSync(path.join(ws, 'dist/Alarm_Demo_Edge.zip')));
    assert.deepEqual(Object.keys(edge).sort(), Object.keys(std).sort());
    assert.ok(Object.keys(std).length > 50, `${Object.keys(std).length} files`);
  });

  test('no tag path or alarm source filter still names the AlarmDemo provider', () => {
    for (const form of ['[AlarmDemo]', 'prov:AlarmDemo:']) {
      assert.deepEqual(textFiles(edge).filter(([, t]) => t.includes(form)).map(([n]) => n), [], `Edge still has ${form}`);
    }
    // the standard build does carry the tag-path form, so the check above can fail
    assert.ok(textFiles(std).filter(([, t]) => t.includes('[AlarmDemo]')).length >= 5);
    // the alarm-source form is built at runtime from PROVIDER (`prov:%s:`), so it is in no file as a literal
    // in either build: PROVIDER is the one place it comes from, checked in the next test
  });

  test('the stand-in packager ships exactly the files git tracks under project/', () => {
    // tests/lib/package-project.sh stands in for the shared library package.sh sources from outside this repo. What it
    // does is zip a staged copy of project/ after package.sh's own hooks have run; whatever that library would add,
    // drop or filter, this does not. So the one thing that can be checked here is that no tracked file is lost and
    // no untracked one is picked up.
    const tracked = execFileSync('git', ['ls-files', 'project/'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n')
      .map((f) => f.replace(/^project\//, '')).sort();
    assert.ok(tracked.length > 50);
    assert.deepEqual(Object.keys(std).sort(), tracked, 'standard zip vs git ls-files project/');
    assert.deepEqual(Object.keys(edge).sort(), tracked, 'Edge zip vs git ls-files project/');
  });

  test('PROVIDER is edge in the Edge build and AlarmDemo in the standard one', () => {
    const code = 'ignition/script-python/AlarmDemo/alarms/code.py';
    assert.match(edge[code], /^PROVIDER = "edge"$/m);
    assert.match(std[code], /^PROVIDER = "AlarmDemo"$/m);
    assert.match(std[code], /^VERSION = "dev"$/m);
    assert.match(edge[code], /^VERSION = "dev"$/m);
  });

  test('what must keep the demo name keeps it: the script package, the connection, the journal profile', () => {
    assert.ok(textFiles(edge).some(([, t]) => /AlarmDemo\.alarms\./.test(t)), 'script package AlarmDemo.alarms');
    assert.ok(textFiles(edge).some(([, t]) => t.includes('AlarmDemoDB')), 'AlarmDemoDB');
    assert.ok(Object.keys(edge).some((n) => n.startsWith('ignition/script-python/AlarmDemo/')), 'script-python/AlarmDemo');
    assert.ok(Object.keys(edge).some((n) => n.startsWith('com.inductiveautomation.perspective/views/AlarmDemo/')), 'views/AlarmDemo');
    const edition = edge['ignition/script-python/AlarmDemo/edition/code.py'];
    assert.match(edition, /def journalName/);
    // the journal screens ask the gateway for the journal's name at runtime rather than baking one in
    assert.match(edge['com.inductiveautomation.perspective/views/AlarmDemo/Journal/view.json'], /AlarmDemo\.edition\.journalName\(\)/);
  });

  test('the two builds differ only by the provider name, and the title and description say Edge', () => {
    const normalise = (t) => t.replace(/\[edge\]/g, '[AlarmDemo]').replace(/prov:edge:/g, 'prov:AlarmDemo:').replace(/^PROVIDER = "edge"$/m, 'PROVIDER = "AlarmDemo"');
    // package.sh stamps every resource.json with the time of the build, a second apart between the two zips
    const unstamped = (n, t) => {
      if (!n.endsWith('resource.json')) return t;
      const j = JSON.parse(t);
      delete j.attributes.lastModification.timestamp;
      return JSON.stringify(j);
    };
    const differing = [];
    for (const [n, t] of textFiles(edge)) {
      if (n === 'project.json') continue;
      if (unstamped(n, normalise(t)) !== unstamped(n, std[n])) differing.push(n);
    }
    assert.deepEqual(differing, []);
    const e = JSON.parse(edge['project.json']);
    const s = JSON.parse(std['project.json']);
    assert.equal(e.title, 'ACME Alarm Demo (Edge) (dev)');
    assert.equal(s.title, 'ACME Alarm Demo (dev)');
    assert.ok(e.description.endsWith('Built for Ignition Edge.'));
    assert.ok(!s.description.includes('Edge.'));
    const { title: _a, description: _b, ...eRest } = e;
    const { title: _c, description: _d, ...sRest } = s;
    assert.deepEqual(eRest, sRest);
  });

  test('every literal tag path in the Edge build is a tag in the tree Setup writes, under the edge provider', () => {
    const tagdata = path.join(ROOT, 'project/ignition/script-python/AlarmDemo/tagdata/code.py');
    assert.equal(edge['ignition/script-python/AlarmDemo/tagdata/code.py'], std['ignition/script-python/AlarmDemo/tagdata/code.py'], 'the tag tree is the same in both builds');
    const tree = { tags: JSON.parse(execFileSync('python3', ['-I', '-c', 'import json,sys; ns={}; exec(open(sys.argv[1]).read(), ns); print(json.dumps(ns["tags"]()))', tagdata], { encoding: 'utf8' })) };
    const exists = (p) => { let n = tree; for (const seg of p.split('/')) { n = (n.tags || []).find((c) => c.name === seg); if (!n) return false; } return true; };
    const paths = new Set();
    for (const [, t] of textFiles(edge)) for (const m of t.matchAll(/\[edge\]([A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)+)(?![A-Za-z0-9_/{%(])/g)) paths.add(m[1]);
    assert.ok(paths.size >= 3, `found ${paths.size} literal paths`);
    assert.deepEqual([...paths].filter((p) => !exists(p)), []);
  });

  test('every view in the repo is in both zips, and no stale one is', () => {
    const base = path.join(ROOT, 'project/com.inductiveautomation.perspective/views');
    const onDisk = [];
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(d, e.name)); else if (e.name === 'view.json') onDisk.push(path.relative(base, path.join(d, e.name)));
    } };
    walk(base);
    const inZip = (f) => Object.keys(f).filter((n) => n.endsWith('/view.json')).map((n) => n.replace(/^com\.inductiveautomation\.perspective\/views\//, '')).sort();
    assert.equal(onDisk.length, 22); // the 21 build_views.py writes, and the download row
    assert.deepEqual(inZip(std), onDisk.sort());
    assert.deepEqual(inZip(edge), onDisk.sort());
  });
});
