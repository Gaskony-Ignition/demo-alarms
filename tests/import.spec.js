// tools/import-project.js must fail when the import did not happen. The dialog closing is not proof (a dropped or
// refused import closes it too), and the project's name must match exactly in the Projects list (AlarmDemoProbe is not
// AlarmDemo). Run: node --test tests/import.spec.js   (IGN_ADMIN_PASSWORD set, the probe loaded)
const { test, before, after } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TOOLS = path.resolve(__dirname, '../tools');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-spec-'));
const goodZip = path.join(dir, 'good.zip');
const badZip = path.join(dir, 'corrupt.zip');
fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ title: 'import test', description: 'made by tests/import.spec.js', enabled: true, inheritable: false, parent: '' }));
execFileSync('zip', ['-qj', goodZip, path.join(dir, 'project.json')]);
fs.writeFileSync(badZip, 'this is not a zip file');
const imp = (zip, name) => spawnSync('node', [path.join(TOOLS, 'import-project.js'), '--gateway', 'local', '--zip', zip, '--name', name], { env: process.env, encoding: 'utf8' });
const names = async () => (await g.probe('projects')).projects;
// Remove a project this spec made and require it to be gone; also at the start, in case an earlier run died.
const remove = async (n) => { if ((await names()).includes(n)) { spawnSync('node', [path.join(TOOLS, 'delete-project.js'), '--name', n], { env: process.env, encoding: 'utf8' }); assert.ok(!(await names()).includes(n), `${n} was not deleted`); } };
before(async () => { for (const n of ['ZzImportCheck', 'ZzImportCheckX', 'ZzImport']) await remove(n); });
after(async () => { for (const n of ['ZzImportCheck', 'ZzImportCheckX', 'ZzImport']) await remove(n); fs.rmSync(dir, { recursive: true, force: true }); });

test('a good zip imports, the tool says so and exits 0, and the project is on the gateway', async () => {
  const r = imp(goodZip, 'ZzImportCheck');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /listed=true/);
  assert.ok((await names()).includes('ZzImportCheck'));
});

test('a corrupt zip is not an import: the tool exits non-zero and nothing is on the gateway', async () => {
  const r = imp(badZip, 'ZzImport');
  assert.notEqual(r.status, 0, r.stdout + r.stderr);
  assert.ok(!(await names()).includes('ZzImport'));
});

test('a longer name already listed does not stand in for the one imported (exact match)', async () => {
  assert.ok((await names()).includes('ZzImportCheck'), 'the longer-named project is there');
  const r = imp(badZip, 'ZzImport');
  assert.notEqual(r.status, 0);
  assert.doesNotMatch(r.stdout, /listed=true/);
});
