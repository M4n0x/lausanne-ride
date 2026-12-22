// Ad-hoc page probe for the water agent: node reports/water/w5/probe.mjs <url> "<js expression>"
import { chromium } from 'playwright';
const [url, expr] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e.stack || e)));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
await p.goto(url);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(expr), null, 1));
console.log('errors:', [...new Set(errs)].slice(0, 8).join('\n'));
await b.close();
