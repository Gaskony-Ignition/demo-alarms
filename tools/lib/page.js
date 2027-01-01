// Waits on a Perspective page of this demo, shared by the tools and the tests. Each waits for something the page
// shows; none asserts anything, so what the page settles to is still there to be measured.

// The page is live: the gateway has sent this page's title, which is a binding, so the session is up and its bindings
// are being answered. The header's title label is the first thing on every screen. (Ignition's "No Connection to
// Gateway" strip stays in the page, slid out of sight, when there is a connection: its text says nothing.)
// Views inside the page arrive one by one after it, so it is open once the number of components has stopped growing.
async function live(page, { timeout = 60000 } = {}) {
  await page.getByText('Demo Control', { exact: true }).first().waitFor({ timeout });
  await page.waitForFunction(() => document.querySelector('[data-component-path="C.0:0:0"]')?.innerText.trim(), null, { timeout });
  let last = -1, same = 0;
  for (const deadline = Date.now() + timeout; same < 5;) {
    const now = await page.locator('[data-component-path]').count();
    same = now === last ? same + 1 : 0;
    last = now;
    if (Date.now() > deadline) throw new Error(`timed out after ${timeout} ms waiting for the page's views to arrive`);
    await new Promise((r) => setTimeout(r, 100)); // the sampling interval: this one measures time
  }
}

// Every component's box and scroll size read the same `samples` times in a row, `every` ms apart.
async function settled(page, { within = 15000, every = 250, samples = 4 } = {}) {
  let last = null, same = 0;
  for (const deadline = Date.now() + within; ;) {
    const now = await page.evaluate(() => {
      const de = document.documentElement;
      const parts = [`${de.scrollWidth}x${de.scrollHeight}/${de.clientWidth}x${de.clientHeight}`];
      for (const el of document.querySelectorAll('[data-component-path]')) {
        const b = el.getBoundingClientRect();
        parts.push(`${el.getAttribute('data-component-path')}:${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)},${Math.round(b.height)},${el.scrollWidth},${el.scrollHeight}`);
      }
      return parts.join(';');
    });
    same = now === last ? same + 1 : 1;
    last = now;
    if (same >= samples) return;
    if (Date.now() > deadline) throw new Error(`timed out after ${within} ms waiting for the layout to settle`);
    await new Promise((r) => setTimeout(r, every)); // the sampling interval: this one measures time
  }
}

module.exports = { live, settled };
