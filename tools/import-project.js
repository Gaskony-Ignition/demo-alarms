#!/usr/bin/env node
/*
 * Import the packaged project zip onto a gateway through its own web UI,
 * headlessly - the same Config -> Platform -> Projects -> Import Project a
 * person would use, driven rather than described.
 *
 * It exists so that "importing this zip onto a gateway that has never seen it
 * works" is something the repo can PROVE on demand, not something a README
 * asserts. That is the whole claim of a standalone project.
 *
 *   node tools/import-project.js --gateway module-testing \
 *        --zip dist/Alarm_Demo-v2.0.0.zip --name AlarmDemo [--overwrite]
 *
 * Credentials come from the same 0600 stanza file the toolkit's scan tool
 * uses (<gateway>.url / .user / .password), never from argv - argv is readable
 * by every process on the host.
 *
 * Import dialog specifics, all learned the hard way and none of them guessable:
 *   * there is no [role=dialog] - the modal is .MuiModal-root, and a loosely
 *     scoped `input` selector matches the page BEHIND the backdrop, so the
 *     click times out instead of failing usefully;
 *   * the project-name box is a React controlled input, so fill() sets the DOM
 *     value without firing the events React listens for: the field looks
 *     filled, the component's state stays empty, and Import stays disabled.
 *     pressSequentially() types it properly;
 *   * Allow Overwrite is a full resource-level REPLACE - any resource type the
 *     zip does not carry is deleted from the target. Left off, an import onto
 *     an existing name is refused outright, which is the safe default.
 */
const fs = require('fs');
const path = require('path');

function loadPlaywright() {
  const b = process.env.IGNITION_TOOLKIT || '';
  const candidates = [null,
    path.join(b, 'plugins/ignition/skills/verify-view/tool/node_modules/playwright'),
    path.join(b, 'plugins/ignition/skills/scan/tool/node_modules/playwright')];
  for (const c of candidates) {
    try { return c ? require(c) : require('playwright'); } catch (e) { /* next */ }
  }
  console.error('import: playwright not found');
  process.exit(2);
}

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : undefined; };
const has = (n) => process.argv.indexOf('--' + n) > -1;

const CREDS = arg('creds') || process.env.IGNITION_SCAN_CREDS
  || process.env.IGNITION_GATEWAYS_ENV;
const NAME = arg('gateway');
const ZIP = path.resolve(arg('zip') || '');
const PROJECT = arg('name') || 'AlarmDemo';
const OVERWRITE = has('overwrite');
const STEP = parseInt(process.env.TIMEOUT_MS || '20000', 10);

// Where the gateway and the login come from, strongest first: --url; the credentials file's entries for --gateway
// (IGNITION_SCAN_CREDS and friends, or --creds); the environment (GATEWAY_URL, IGN_ADMIN_USER, IGN_ADMIN_PASSWORD),
// which is how tests/lib/load.sh and the suite commands in docs/TESTING.md call this. A credentials file that has no
// entry for the gateway name does not shadow the environment.
let url = arg('url'), user, pass;
if (CREDS && fs.existsSync(CREDS) && NAME) {
  const kv = {};
  for (const line of fs.readFileSync(CREDS, 'utf8').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0 && !line.trim().startsWith('#')) kv[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  url = url || kv[`${NAME}.url`];
  user = kv[`${NAME}.user`];
  pass = kv[`${NAME}.password`];
}
if ((!user || !pass) && process.env.IGN_ADMIN_PASSWORD) { user = process.env.IGN_ADMIN_USER || 'admin'; pass = process.env.IGN_ADMIN_PASSWORD; }
if (!url && process.env.IGN_ADMIN_PASSWORD) url = process.env.GATEWAY_URL || 'http://localhost:8088';
if (!url || !user || !pass) { console.error(`import: no url/credentials for "${NAME}" in ${CREDS || 'the credentials file'} or the environment`); process.exit(2); }
if (has('dry-run')) { console.log(`import: would use ${url.replace(/\/+$/, '')} as ${user}`); process.exit(0); }
if (!fs.existsSync(ZIP)) { console.error(`import: no such zip: ${ZIP}`); process.exit(2); }
url = url.replace(/\/+$/, '');

const { chromium } = loadPlaywright();

(async () => {
  const browser = await chromium.launch({ headless: !process.env.HEADFUL });
  const pg = await (await browser.newContext({ viewport: { width: 1500, height: 1100 } })).newPage();
  let code = 1;
  try {
    await pg.goto(`${url}/web/home`, { waitUntil: 'load', timeout: 30000 });

    // Login is TWO pages: username, Enter, then the password field appears.
    await pg.click('text=Log In', { timeout: STEP });
    const u = pg.locator('input').first();
    await u.waitFor({ state: 'visible', timeout: STEP });
    await u.fill(user); await u.press('Enter');
    const p = pg.locator('input[type="password"]').first();
    await p.waitFor({ state: 'visible', timeout: STEP });
    await p.fill(pass); await p.press('Enter');
    await pg.waitForLoadState('networkidle', { timeout: STEP }).catch(() => {});

    await pg.click('text=Platform', { timeout: STEP });
    await pg.click('text=Projects', { timeout: STEP });
    await pg.waitForLoadState('networkidle', { timeout: STEP }).catch(() => {});

    await pg.click('button:has-text("Import Project")', { timeout: STEP });
    const modal = pg.locator('.MuiModal-root').last();
    await modal.waitFor({ state: 'visible', timeout: STEP });

    await modal.locator('#project-file-id-input').setInputFiles(ZIP);
    const nameBox = modal.locator('#project-name-id-input');
    await nameBox.click();
    await nameBox.fill('');
    await nameBox.pressSequentially(PROJECT, { delay: 25 });
    if (OVERWRITE) await modal.locator('#allow-overwrite-id').click();

    await pg.waitForTimeout(500);
    const btn = modal.locator('button:has-text("Import")').last();
    if (await btn.isDisabled()) throw new Error('the Import button stayed disabled - the name or the file did not register');
    await btn.click({ timeout: STEP });

    for (let i = 0; i < 60; i++) {
      if (!(await modal.isVisible().catch(() => false))) { code = 0; break; }
      await pg.waitForTimeout(1000);
    }
    if (code === 0) {
      // The dialog closing is not the import finishing: a dropped or refused import closes it too. The project has to
      // be in the Projects list under exactly this name (a substring match let AlarmDemoProbe stand in for AlarmDemo).
      // When --overwrite replaces a project that was already listed, the list cannot tell a new import from an old
      // project, so only an import of a NEW name is proven by it.
      let listed = false;
      for (let i = 0; i < 30 && !listed; i++) {
        listed = (await pg.getByText(PROJECT, { exact: true }).count()) > 0;
        if (!listed) await pg.waitForTimeout(1000);
      }
      console.log(`import: ${path.basename(ZIP)} -> ${PROJECT} on ${NAME} (${url}); listed=${listed}`);
      if (!listed) { code = 1; console.error(`import: the dialog closed but "${PROJECT}" is not in the Projects list: the import did not happen`); }
    } else {
      const shot = `/tmp/import-stuck-${PROJECT}.png`;
      await pg.screenshot({ path: shot });
      console.error(`import: the dialog never closed - screenshot at ${shot}`);
    }
  } catch (e) {
    const shot = `/tmp/import-error-${PROJECT}.png`;
    try { await pg.screenshot({ path: shot }); } catch (_) {}
    console.error('import: FAILED -', e.message.split('\n')[0], `(screenshot at ${shot})`);
  } finally {
    await browser.close();
  }
  process.exit(code);
})();
