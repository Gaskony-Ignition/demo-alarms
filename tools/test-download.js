// This demo's part of the shared download test: run it with tests/lib/download.sh (docs/TESTING.md, suite "download").
const { testDownload } = require('./download/test-download');

testDownload({
  project: 'AlarmDemo',
  zip: process.argv[2],
  home: '/',
  homeText: 'Chlorine Residual', // a tile of the plant mimic: only the working Overview has it
  row: '/setup',
  // The README's steps on the gateway the download was imported on: open Setup, press the one button.
  setup: async (page) => {
    await page.locator('[data-component-path="L[0].0:1"]').getByText('Setup', { exact: true }).click();
    await page.getByText('Set up this gateway', { exact: true }).click({ timeout: 60000 });
    await page.waitForFunction(() => {
      const chips = [...document.querySelectorAll('.psc-ad-chip')].map((e) => e.innerText.trim());
      return chips.filter((t) => t === 'READY').length === 10 && !chips.includes('MISSING');
    }, null, { timeout: 180000 });
  },
});
