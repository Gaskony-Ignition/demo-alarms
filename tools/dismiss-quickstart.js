// Dismiss the "Enable Quick Start" modal a fresh standard gateway shows.
// Its scrim covers the whole page, so every headless click - including the
// scan tool's "Log In" - times out on an element that is plainly visible.
// Playwright is not vendored here: point PLAYWRIGHT at an install, or
// run this from a directory that has one.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1500, height: 1100 } })).newPage();
  // The page asks the gateway whether Quick Start is still to do, and shows the modal when it is: wait for the answer.
  const answer = p.waitForResponse((r) => r.url().endsWith('/quickstart/currentStep') && r.ok(), { timeout: 30000 });
  answer.catch(() => {}); // awaited below; a page that fails to load reports its own error first
  await p.goto((process.argv[2] || 'http://localhost:8688') + '/web/home',
               { waitUntil: 'load', timeout: 30000 });
  const no = p.locator('button:has-text("No thanks")').first();
  if ((await (await answer).json()).inProgress) {
    await no.waitFor({ timeout: 30000 });
    await Promise.all([p.waitForResponse((r) => r.url().endsWith('/quickstart/finish') && r.ok(), { timeout: 30000 }), no.click()]);
    console.log('quickstart: dismissed');
  } else {
    console.log('quickstart: no modal');
  }
  await b.close();
})();
