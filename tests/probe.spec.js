// The test probe's own guards (docs/TESTING.md, "The probe is test-only"): it answers only the gateway
// Administrator, writes only the demo's providers, wipes only on a gateway that holds nothing else.
//
// Run: node --test tests/probe.spec.js   (IGN_ADMIN_PASSWORD set, the probe loaded)
const { test, describe, before, after } = require('node:test');
const g = require('./lib/gw.js');
const { assert } = g;
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const raw = async (cmd, params, auth) => {
  const u = new URL(g.PROBE);
  u.searchParams.set('cmd', cmd);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const res = await fetch(u, { headers: auth === undefined ? {} : { Authorization: 'Basic ' + Buffer.from(auth).toString('base64') } });
  return { status: res.status, text: await res.text() };
};
const ADMIN = `${process.env.IGN_ADMIN_USER || 'admin'}:${process.env.IGN_ADMIN_PASSWORD}`;
const TOOLS = path.resolve(__dirname, '../tools');

describe('probe guards', () => {
  test('it answers nobody without the administrator login', async () => {
    assert.equal((await raw('resources', { type: 'tag-provider' })).status, 401);
    assert.equal((await raw('resources', { type: 'tag-provider' }, 'admin:not-the-password')).status, 401);
    assert.equal((await raw('wipe', { confirm: 'wipe-the-demo' })).status, 401);
    assert.equal((await raw('resources', { type: 'tag-provider' }, ADMIN)).status, 200);
  });

  test('it writes only the demo\'s own providers', async () => {
    const r = JSON.parse((await raw('write', { paths: '[default]ProbeMustNotWrite', values: '[1]' }, ADMIN)).text);
    assert.equal(r.ok, false);
    assert.match(r.error, /limited to the demo providers/);
  });

  test('wipe needs its confirmation', async () => {
    const r = JSON.parse((await raw('wipe', {}, ADMIN)).text);
    assert.equal(r.ok, false);
    assert.match(r.error, /needs confirm=wipe-the-demo/);
  });

  describe('on a gateway that holds another project', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'other-project-'));
    const env = { ...process.env };
    const remove = async () => {
      if ((await g.probe('projects')).projects.includes('ZzOtherProject')) spawnSync('node', [path.join(TOOLS, 'delete-project.js'), '--name', 'ZzOtherProject'], { env, encoding: 'utf8' });
      assert.ok(!(await g.probe('projects')).projects.includes('ZzOtherProject'), 'ZzOtherProject was not deleted');
    };
    before(remove);
    after(remove);

    test('wipe refuses, and nothing the demo has is deleted', async () => {
      fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ title: 'someone else', description: 'a project this test made', enabled: true, inheritable: false, parent: '' }));
      const zip = path.join(dir, 'other.zip');
      execFileSync('zip', ['-qj', zip, path.join(dir, 'project.json')]);
      const imp = spawnSync('node', [path.join(TOOLS, 'import-project.js'), '--gateway', 'local', '--zip', zip, '--name', 'ZzOtherProject'], { env, encoding: 'utf8' });
      assert.equal(imp.status, 0, imp.stderr + imp.stdout);
      const before = (await g.probe('resources', { type: 'tag-provider' })).names;
      const r = JSON.parse((await raw('wipe', { confirm: 'wipe-the-demo' }, ADMIN)).text);
      assert.equal(r.ok, false);
      assert.match(r.error, /refusing to wipe a gateway that also holds: .*project ZzOtherProject/);
      assert.deepEqual((await g.probe('resources', { type: 'tag-provider' })).names, before);
    });
  });
});
