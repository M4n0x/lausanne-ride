// Screenshot of the first flyover frame (and +1 s, +3 s) under 25 Mbit throttling, flyover clock held at t=0.
//   node reports/perf-boot/first-frame-shot.mjs http://127.0.0.1:4181/?nohud out-prefix
import { chromium } from 'playwright';
const [url, prefix] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.__game?.ctx?.flyover && window.__game.state === 'flyover', null, { timeout: 120000, polling: 'raf' });
await page.evaluate(() => { const f = window.__game.ctx.flyover; f.hold = true; f.seek(0); });
const tReady = Date.now() - t0;
for (const [name, ms] of [['ff', 0], ['ff+1s', 1000], ['ff+3s', 2000]]) {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${prefix}-${name}.png` });
}
console.log(JSON.stringify({ tReady, errs }));
await browser.close();
