// Robust single/multi shot for a busy dev server: one page per shot, retried when the page reloads (HMR) between
// `ready` and the screenshot. node reports/facades/qshot.mjs outdir "name cam" ... | or lines on stdin
import fs from 'node:fs';
import { chromium } from 'playwright';
const [outdir, ...args] = process.argv.slice(2);
let jobs = args.length ? args : fs.readFileSync(0, 'utf8').split('\n').filter(Boolean);
jobs = jobs.map((l) => l.trim().split(/\s+/));
fs.mkdirSync(outdir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
for (const [name, cam, extra0 = '', ...ev] of jobs) {
  const extra = extra0 === '-' ? '' : extra0, evalJs = ev.join(' ');
  let ok = false;
  for (let attempt = 0; attempt < 4 && !ok; attempt++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    let navs = 0;
    if (process.env.QS_LOG) page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('  [' + m.type() + ']', m.text().slice(0, 600)); });
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs++; });
    try {
      await page.goto(`http://127.0.0.1:5236/?nohud&cam=${cam}${extra}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
      await page.waitForFunction(() => window.__game && window.__game.ready === true, null, { timeout: 240000, polling: 250 });
      const n0 = navs;
      if (evalJs) await page.evaluate(evalJs);
      await page.waitForTimeout(7000);
      const still = await page.evaluate(() => !!(window.__game && window.__game.ready)).catch(() => false);
      if (still && navs === n0) { await page.screenshot({ path: `${outdir}/${name}.png` }); ok = true; }
    } catch (e) { /* retry */ }
    await page.close();
  }
  console.log(name, ok ? 'ok' : 'FAILED');
}
await browser.close();
