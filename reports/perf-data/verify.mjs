// A/B check of a dist: heightfield bytes hash, flyover screenshots, data requests (flyover sweep + robot ride).
//   node reports/perf-data/verify.mjs /tmp/perf-dist-data 4182 reports/perf-data/shots-after
import { chromium } from 'playwright';
import fs from 'node:fs';
import { startStaticServer } from '../../tools/static-server.mjs';
const [dist, port = 4182, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = await startStaticServer({ root: dist, port: Number(port) });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const reqs = new Set();
const result = { errors: [] };
async function open(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.includes('/data/')) reqs.add(u.pathname.replace(/^.*\/data\//, '')); });
  page.on('pageerror', (e) => result.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') result.errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/${q}`);
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
  return page;
}
let page = await open('?nohud');
await page.waitForFunction(() => window.__game.ctx.flyover, null, { timeout: 60000 });
result.heights = await page.evaluate(() => {
  const d = new Uint8Array(window.__game.ctx.heightfield.data.buffer);
  let h = 0x811c9dc5; for (let k = 0; k < d.length; k++) h = Math.imul(h ^ d[k], 0x01000193);
  return { n: d.length, fnv: (h >>> 0).toString(16) };
});
const dur = await page.evaluate(() => window.__game.ctx.flyover.duration);
for (const t of [0, 10, 20, 30, 40].filter((t) => t < dur - 1)) {
  await page.evaluate((t) => { const f = window.__game.ctx.flyover; f.hold = true; f.seek(t); }, t);
  await page.waitForTimeout(t === 0 ? 6000 : 4000);
  await page.screenshot({ path: `${out}/flyover-t${String(t).padStart(2, '0')}.png` });
}
await page.close();
page = await open('?robot=1&nohud');
await page.waitForTimeout(25000);
await page.screenshot({ path: `${out}/ride-robot.png` });
await page.close();
result.dataRequests = [...reqs].sort();
fs.writeFileSync(`${out}/verify.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify({ heights: result.heights, errors: result.errors.length, requests: result.dataRequests.length }));
await browser.close(); srv.close(); process.exit(0);
