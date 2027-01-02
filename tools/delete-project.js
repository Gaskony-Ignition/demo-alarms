#!/usr/bin/env node
/*
 * Delete a project through the gateway's own Config -> Platform -> Projects page,
 * the counterpart of import-project.js. Used by tests/lib/unload.sh to remove the
 * test probe after a run.
 *
 *   IGN_ADMIN_PASSWORD=... node tools/delete-project.js --name AlarmDemoProbe
 *
 * Gateway and login come from the environment, never from argv: GATEWAY_URL
 * (default http://localhost:8088), IGN_ADMIN_USER (default admin), IGN_ADMIN_PASSWORD.
 * Exit 0 when the project is gone from the list, 1 when it is not, 2 on usage.
 */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : undefined; };
const NAME = arg('name');
const URL_ = (process.env.GATEWAY_URL || 'http://localhost:8088').replace(/\/+$/, '');
const USER = process.env.IGN_ADMIN_USER || 'admin';
const PASS = process.env.IGN_ADMIN_PASSWORD;
if (!NAME || !PASS) { console.error('usage: IGN_ADMIN_PASSWORD=... node tools/delete-project.js --name <project>'); process.exit(2); }

(async () => {
  const browser = await chromium.launch();
  const pg = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  let code = 1;
  try {
    await pg.goto(`${URL_}/web/home`, { waitUntil: 'load', timeout: 30000 });
    await pg.click('text=Log In', { timeout: 20000 });
    const u = pg.locator('input').first();
    await u.fill(USER); await u.press('Enter');
    const p = pg.locator('input[type="password"]').first();
    await p.waitFor({ state: 'visible', timeout: 20000 });
    await p.fill(PASS); await p.press('Enter');
    await pg.click('text=Platform', { timeout: 20000 });
    await pg.click('text=Projects', { timeout: 20000 });
    const row = pg.getByText(NAME, { exact: true }).first().locator('xpath=ancestor::*[.//button][1]');
    await row.waitFor({ timeout: 20000 });
    await row.locator('button').last().click();
    await pg.getByText('Delete', { exact: true }).first().click({ timeout: 10000 });
    const modal = pg.locator('.MuiModal-root').last();
    await modal.getByRole('button', { name: /delete/i }).last().click({ timeout: 10000 });
    // gone from the page altogether: the dialog, which names the project too, and its row in the list
    code = await pg.waitForFunction((n) => ![...document.querySelectorAll('*')].some((e) => e.children.length === 0 && e.textContent.trim() === n), NAME, { timeout: 20000 }).then(() => 0, () => 1);
    console.log(`delete-project: ${NAME} ${code === 0 ? 'deleted' : 'still listed'}`);
  } catch (e) {
    console.error('delete-project: FAILED -', e.message.split('\n')[0]);
  } finally {
    await browser.close();
  }
  process.exit(code);
})();
