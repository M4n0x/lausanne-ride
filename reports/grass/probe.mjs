// node reports/grass/probe.mjs "<url>" "<js expression evaluated after ready (may be async)>" [waitMs]
import { chromium } from 'playwright';
const [url, expr, wait = '3000'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.text().slice(0, 300)); });
await page.goto(url);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
await page.waitForTimeout(+wait);
const out = await page.evaluate(expr).catch((e) => 'ERR ' + e.message);
console.log(JSON.stringify(out, null, 1));
if (logs.length) console.log('console:', logs.slice(0, 10));
await browser.close();
