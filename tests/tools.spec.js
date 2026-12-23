// tools/import-project.js: where the gateway and the login come from. No gateway needed: --dry-run prints the
// resolved gateway and user and exits before the browser starts.
//
// Run: node --test tests/tools.spec.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TOOL = path.resolve(__dirname, '../tools/import-project.js');
const ZIP = path.resolve(__dirname, '../package.sh'); // any existing file: the zip is only checked for existing
function run(env, args = []) {
  const clean = { PATH: process.env.PATH, NODE_PATH: process.env.NODE_PATH || '' };
  return spawnSync('node', [TOOL, '--gateway', 'local', '--zip', ZIP, '--dry-run', ...args], { env: { ...clean, ...env }, encoding: 'utf8' });
}
const credsFile = (text) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'creds-')); const f = path.join(d, 'creds'); fs.writeFileSync(f, text); return f; };

test('the environment login is used when nothing else names the gateway', () => {
  const r = run({ IGN_ADMIN_PASSWORD: 'x', GATEWAY_URL: 'http://gw.example:9000' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /would use http:\/\/gw\.example:9000 as admin/);
});

test('a credentials file with no entry for the gateway does not shadow the environment login', () => {
  const f = credsFile('other.url=http://elsewhere:1\nother.user=bob\nother.password=pw\n');
  const r = run({ IGNITION_SCAN_CREDS: f, IGN_ADMIN_PASSWORD: 'x', IGN_ADMIN_USER: 'ops', GATEWAY_URL: 'http://gw.example:9000' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /would use http:\/\/gw\.example:9000 as ops/);
});

test('a credentials file entry for the gateway wins over the environment', () => {
  const f = credsFile('local.url=http://filegw:8088\nlocal.user=filer\nlocal.password=pw\n');
  const r = run({ IGNITION_SCAN_CREDS: f, IGN_ADMIN_PASSWORD: 'x', GATEWAY_URL: 'http://gw.example:9000' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /would use http:\/\/filegw:8088 as filer/);
});

test('--url wins over the file and the environment for the address', () => {
  const f = credsFile('local.url=http://filegw:8088\nlocal.user=filer\nlocal.password=pw\n');
  const r = run({ IGNITION_SCAN_CREDS: f, GATEWAY_URL: 'http://gw.example:9000' }, ['--url', 'http://flag:1']);
  assert.match(r.stdout, /would use http:\/\/flag:1 as filer/);
});

test('with no login anywhere it refuses, and says so', () => {
  const r = run({});
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no url\/credentials for "local"/);
});

test('the password is never printed', () => {
  const r = run({ IGN_ADMIN_PASSWORD: 'sekret-value', GATEWAY_URL: 'http://gw.example:9000' });
  assert.doesNotMatch(r.stdout + r.stderr, /sekret-value/);
});
