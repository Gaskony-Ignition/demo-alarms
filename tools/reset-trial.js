#!/usr/bin/env node
/*
 * Press Reset Trial on a gateway's Config -> Platform -> Licensing page. A gateway in trial mode lapses after two
 * hours and then answers 402 "Trial Expired" to Perspective and WebDev, which looks like random test failures from
 * the first minute it happens. The suites take longer than two hours between them, so run this before each one.
 *
 *   IGN_ADMIN_PASSWORD=... GATEWAY_URL=http://localhost:8088 node tools/reset-trial.js
 *
 * Login from the environment (GATEWAY_URL, IGN_ADMIN_USER default admin, IGN_ADMIN_PASSWORD). Exit 0 when the trial
 * banner no longer says Expired, 1 otherwise.
 */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const URL_ = (process.env.GATEWAY_URL || 'http://localhost:8088').replace(/\/+$/, '');
const PASS = process.env.IGN_ADMIN_PASSWORD;
if (!PASS) { console.error('usage: IGN_ADMIN_PASSWORD=... node tools/reset-trial.js'); process.exit(2); }
(async () => {
  const b = await chromium.launch();
  const pg = await (await b.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  let code = 1;
  try {
    await pg.goto(`${URL_}/web/home`, { waitUntil: 'load', timeout: 30000 });
    await pg.click('text=Log In', { timeout: 20000 });
    const u = pg.locator('input').first();
    await u.fill(process.env.IGN_ADMIN_USER || 'admin'); await u.press('Enter');
    const p = pg.locator('input[type="password"]').first();
    await p.waitFor({ state: 'visible', timeout: 20000 });
    await p.fill(PASS); await p.press('Enter');
    await pg.click('text=Platform', { timeout: 20000 });
    await pg.click('text=Licensing', { timeout: 20000 });
    await pg.waitForTimeout(2000);
    const reset = pg.getByRole('button', { name: 'Reset Trial' });
    if (await reset.count()) { await reset.first().click(); await pg.waitForTimeout(2500); }
    const expired = await pg.getByText('Trial Expired').count();
    console.log(`reset-trial: ${expired ? 'still expired' : 'trial running'} on ${URL_}`);
    code = expired ? 1 : 0;
  } catch (e) { console.error('reset-trial: FAILED -', e.message.split('\n')[0]); }
  await b.close();
  process.exit(code);
})();
