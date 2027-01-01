// Stands in for the sign-in helper tools/download/test-download.js loads, which is not in this repo: the login of each
// gateway from the private file test-download.sh writes, and signing a page of this demo in the way a visitor does.
const fs = require('node:fs');

function credentials(name) {
  const kv = Object.fromEntries(fs.readFileSync(process.env.IGNITION_SCAN_CREDS, 'utf8').split('\n').filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  return { url: kv[`${name}.url`], user: kv[`${name}.user`], pass: kv[`${name}.password`] };
}

// The demo's only Sign in button is the download row's, on Setup: go there by the sidebar, sign in on the gateway's own
// page, and go back to the screen the page was on.
async function signInToProject(page, gateway) {
  const { user, pass } = credentials(`${gateway}.signin`);
  const link = (text) => page.locator('[data-component-path="L[0].0:1"]').getByText(text, { exact: true });
  const wasOnSetup = new URL(page.url()).pathname.endsWith('/setup');
  if (!wasOnSetup) await link('Setup').click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click({ timeout: 60000 });
  await page.waitForURL(/\/idp\//, { timeout: 60000 });
  await page.locator('input[name=username]').fill(user);
  await page.locator('input[name=username]').press('Enter');
  await page.locator('input[name=password]').fill(pass);
  await page.locator('input[name=password]').press('Enter');
  await page.getByRole('button', { name: 'Download', exact: true }).waitFor({ timeout: 60000 });
  if (!wasOnSetup) {
    await link('Overview').click();
    await page.waitForFunction(() => /Plant Overview/.test(document.querySelector('[data-component-path="C.0:0:0"]')?.innerText || ''), null, { timeout: 60000 });
  }
}
module.exports = { credentials, signInToProject };
