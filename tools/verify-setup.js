// Measure the Setup screen, and screenshot it, in ONE Perspective session.
//
//   PLAYWRIGHT=<path> node tools/verify-setup.js http://host:8588 Edge out.png
//   EXPECT_EDITION=edge node tools/verify-setup.js ...        (default standard; exits 1 on any FAIL line)
//
// TWO things this exists for.
//
// One: Ignition Edge caps concurrent Perspective sessions and every page load
// takes one, so a verification that opens a page to measure and another to
// photograph it does not get two answers - it gets "Sessions Exceeded", which
// looks nothing like a session limit and tells you nothing about the screen.
//
// Two: `innerText` is NOT a visibility test. For an element that is not being
// rendered it falls back to textContent, so a `display: none` button reads as
// present and a hidden card reads as showing. Ask getComputedStyle instead.
// That mistake reported a Rebuild button on an Edge gateway that was not on
// the screen at all.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { live, settled } = require('./lib/page.js');

const TITLES = ["Edge visualization module", "WebDev module", "Database connection",
                "Tag provider", "Plant tags", "Journal tables",
                "Alarm journal profile", "Shift schedules", "People",
                "On-call rosters", "30 days of history"];

(async () => {
  const [base, project, out] = process.argv.slice(2);
  const b = await chromium.launch();
  // Edge caps concurrent sessions and keeps a closed page's session for a while, so wait (up to four minutes) for the
  // nav bar to appear rather than measure a "Sessions Exceeded" page. Nothing is measured until a session is live.
  let p;
  for (let i = 0; i < 16; i++) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 640 } });
    p = await ctx.newPage();
    await p.goto(`${base}/data/perspective/client/${project}/setup`, { waitUntil: 'load', timeout: 45000 });
    if (await p.getByText('Demo Control', { exact: true }).first().waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
    await ctx.close();
    if (i === 15) { console.error('verify-setup: no Perspective session opened in four minutes'); await b.close(); process.exit(2); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  await live(p);
  // the checklist is one answer from the gateway, which comes after the page: the last row's title is there once it is
  await p.getByText(TITLES[TITLES.length - 1], { exact: true }).waitFor({ timeout: 30000 });
  await settled(p);

  const res = await p.evaluate((titles) => {
    const shown = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const smallestWith = (text) => {
      const hits = [...document.querySelectorAll('*')].filter(
        e => e.children.length === 0 && (e.textContent || '').trim() === text);
      return hits.length ? hits[hits.length - 1] : null;
    };
    const o = { viewport: window.innerHeight, rows: [], visible: {} };
    for (const t of titles) {
      const el = smallestWith(t);
      if (!el) { o.rows.push({ title: t, present: false }); continue; }
      let row = el;
      for (let k = 0; k < 4 && row.parentElement; k++) {
        if ((row.textContent || '').split(t)[1]) break;
        row = row.parentElement;
      }
      const r = row.getBoundingClientRect();
      o.rows.push({ title: t, present: shown(el), top: Math.round(r.top),
                    bottom: Math.round(r.bottom) });
    }
    o.scrolls = [];
    const de = document.documentElement;
    if (de.scrollHeight > de.clientHeight) o.scrolls.push('page ' + de.scrollHeight + '>' + de.clientHeight);
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.visibility !== 'hidden' && (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight && el.clientHeight > 0) o.scrolls.push(el.className.toString().slice(0, 30) + ' ' + el.scrollHeight + '>' + el.clientHeight);
    }
    o.visible.rebuildButton = shown(smallestWith('Rebuild 30-day history'));
    o.visible.setUpButton = shown(smallestWith('Set up this gateway'));
    // The card's own heading, which the demo renders in upper case, versus the
    // checklist row of the same name.
    const heads = [...document.querySelectorAll('*')].filter(
      e => e.children.length === 0
           && (e.textContent || '').trim().toLowerCase() === 'database connection');
    o.visible.databaseCardHeadings = heads.filter(shown).length;
    return o;
  }, TITLES);

  const seen = res.rows.filter(r => r.present);
  const clipped = seen.filter(r => r.bottom > res.viewport);
  console.log(`rows visible: ${seen.length}/${TITLES.length}` +
              `  (absent: ${res.rows.filter(r => !r.present).map(r => r.title).join(', ') || 'none'})`);
  console.log(`rows clipped by the viewport: ${clipped.length}` +
              (clipped.length ? ' -> ' + clipped.map(r => r.title).join(', ') : ''));
  console.log('visible controls:', JSON.stringify(res.visible));
  if (out) { await p.screenshot({ path: out }); console.log('shot:', out); }

  // Assertions, so no person has to read the numbers. EXPECT_EDITION=standard (default) or edge.
  const edge = (process.env.EXPECT_EDITION || 'standard') === 'edge';
  const absent = res.rows.filter((r) => !r.present).map((r) => r.title);
  // On Edge every row is on screen (the database ones say what Edge does instead); off Edge the Edge-only row is hidden.
  const wantAbsent = edge ? [] : ['Edge visualization module'];
  const fails = [];
  const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
  check(JSON.stringify(absent.sort()) === JSON.stringify(wantAbsent.slice().sort()),
        `rows absent are exactly [${wantAbsent.join(', ')}] (got [${absent.join(', ')}])`);
  check(seen.length === TITLES.length - wantAbsent.length, `${TITLES.length - wantAbsent.length} rows visible (got ${seen.length})`);
  check(clipped.length === 0, 'no row is clipped by the viewport');
  check(res.visible.setUpButton === true, 'Set up this gateway is on screen');
  check(res.visible.rebuildButton === !edge, `Rebuild 30-day history is ${edge ? 'absent' : 'on screen'}`);
  // "Database connection" is the checklist row's title and, off Edge, the card's heading too
  check(res.visible.databaseCardHeadings === (edge ? 1 : 2), `the database card is ${edge ? 'absent (only the row names it)' : 'on screen'} (${res.visible.databaseCardHeadings} headings)`);
  check(res.scrolls.length === 0, `no scroll bar on the page or inside it (got ${JSON.stringify(res.scrolls)})`);
  await b.close();
  process.exit(fails.length ? 1 : 0);
})();
