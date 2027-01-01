// Fail if the demo's tag provider has the reference store on, or the gateway writes too much disk.
//
//   node tools/check-gateway-writes.js --container fresh-gw [--minutes 5] [--max-mib 5]
//
// WHY THIS EXISTS. The provider's reference store (references.idb) is rewritten on every script tag read or
// write, and Database value persistence fsyncs valueStore.idb on every memory tag write, even of the same
// value. The PlantSim timer writes a hundred or so tags a second, so either costs the disk a megabyte or more
// a minute for nothing. Nothing in the UI shows it; /proc/<pid>/io does.
//
// It reads the provider's config resource from a gateway run with plain docker, holds a Perspective session
// open on the project's main page (the sessions a real gateway has are part of the load), and samples the
// gateway JVM's write_bytes once a minute. It also reads the valuePersistence of three tags the PlantSim timer
// writes every second (through the admin endpoint) and fails unless each is None, so a persistence-only
// regression with the store off fails too. Exit 0 when the store is off, those tags are not persisted and the
// mean is at or under --max-mib; 1 otherwise; 2 when the check cannot be run (gateway unreadable, Playwright
// missing). Playwright is not vendored here: point PLAYWRIGHT at an install, or pass --no-session and say so in
// whatever you report.
const { execFileSync } = require('child_process');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes('--' + n);

const CONTAINER = arg('container');
const PROVIDER = arg('provider', 'AlarmDemo');
const PROJECT = arg('project', 'AlarmDemo');
const URL = (arg('gateway-url', 'http://localhost:8088')).replace(/\/$/, '');
const MINUTES = parseInt(arg('minutes', '5'), 10);
const MAX_MIB = parseFloat(arg('max-mib', '5'));
const DATA = '/usr/local/bin/ignition/data';
const MIB = 1024 * 1024;
// Written by the timer every second, one from each of the water plant, the line and the Live folder.
const TICK_TAGS = ['Intake/RawTurbidity', 'Mixing/BatchTemperature', 'Live/Water/ActiveAlarms'];

// Finds the gateway JVM by its command line, so it needs no ps and no pid file. It runs as the image's own
// user, which is the JVM's: even root is refused /proc/<pid>/io of another user in a container.
const FIND_JAVA = 'for p in /proc/[0-9]*; do case "$(tr "\\0" "\\n" < $p/cmdline 2>/dev/null | head -n1)" in */bin/java) echo ${p#/proc/}; break;; esac; done';

const sh = (script) => execFileSync('docker', ['exec', CONTAINER, 'sh', '-c', script], { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function writeBytes(pid) {
  const m = sh(`cat /proc/${pid}/io`).match(/^write_bytes:\s*(\d+)/m);
  if (!m) throw new Error(`no write_bytes in /proc/${pid}/io`);
  return Number(m[1]);
}

(async () => {
  if (!CONTAINER) { console.error('usage: node tools/check-gateway-writes.js --container <name>'); process.exit(2); }
  let chromium;
  if (!flag('no-session')) {
    try {
      ({ chromium } = require(process.env.PLAYWRIGHT || 'playwright'));
    } catch (e) {
      console.log('cannot run the check: playwright is not resolvable (set PLAYWRIGHT to an install), or pass --no-session');
      process.exit(2);
    }
  }
  let store, persistence, pid, last, tagModes;
  try {
    const cfg = JSON.parse(sh(`cat '${DATA}/config/resources/core/ignition/tag-provider/${PROVIDER}/config.json'`));
    store = cfg.profile.enableTagReferenceStore;
    persistence = cfg.settings.valuePersistence;
    pid = sh(FIND_JAVA).trim();
    if (!pid) throw new Error(`no java process in ${CONTAINER}`);
    last = writeBytes(pid);
    const reply = await fetch(`${URL}/system/webdev/${PROJECT}/admin?cmd=persistence&paths=${TICK_TAGS.join(',')}`);
    tagModes = (await reply.json()).persistence;
    if (!tagModes) throw new Error('the admin endpoint did not report tag persistence');
  } catch (e) {
    console.log(`cannot read the gateway: ${String(e.message).split('\n')[0]}`);
    process.exit(2);
  }
  console.log(`provider ${PROVIDER}: enableTagReferenceStore=${store} valuePersistence=${persistence}`);
  console.log(`tick-written tags: ${JSON.stringify(tagModes)}`);

  let browser = null;
  if (!flag('no-session')) {
    browser = await chromium.launch();
    const page = await (await browser.newContext()).newPage();
    await page.goto(`${URL}/data/perspective/client/${PROJECT}/`, { waitUntil: 'domcontentloaded' });
    console.log(`session open on ${URL}/data/perspective/client/${PROJECT}/`);
  } else {
    console.log('no session open (--no-session)');
  }

  const rates = [];
  try {
    for (let minute = 1; minute <= MINUTES; minute++) {
      await sleep(60000); // measures time on purpose: the figure is MiB written in this minute
      const now = writeBytes(pid);
      rates.push((now - last) / MIB);
      last = now;
      console.log(`minute ${minute}: ${rates[rates.length - 1].toFixed(2)} MiB written`);
    }
  } finally {
    if (browser) await browser.close();
  }

  const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
  console.log(`mean ${mean.toFixed(2)} MiB/min over ${rates.length} min (limit ${MAX_MIB})`);
  let failed = false;
  if (store !== false) { console.log('FAIL: the reference store is on'); failed = true; }
  const persisted = Object.keys(tagModes).filter((t) => tagModes[t] !== 'None');
  if (persisted.length) { console.log(`FAIL: tick-written tags are persisted: ${persisted.join(', ')}`); failed = true; }
  if (mean > MAX_MIB) { console.log(`FAIL: writing ${mean.toFixed(2)} MiB/min`); failed = true; }
  console.log(failed ? 'FAIL' : 'PASS');
  process.exit(failed ? 1 : 0);
})();
