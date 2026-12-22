// People layer probe: load the game, visit views (cam or teleport), print the layer's stats
// (live counts per mode, LOD counts, triangles, CPU ms) and frame timing.
//   node reports/people/probe.mjs <url> <views.json> [waitMs]
import fs from 'node:fs';
import { chromium } from 'playwright';
const [url, viewsFile, waitArg] = process.argv.slice(2);
const wait = Number(waitArg || 3000);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' && /people/i.test(m.text())) errs.push(m.text().slice(0, 300)); });
await page.goto(url);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8'));
for (const v of views) {
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
  await page.waitForTimeout(v.wait || wait);
  const s = await page.evaluate(async () => {
    const t = []; let last = performance.now();
    for (let i = 0; i < 30; i++) { await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); t.push(now - last); last = now; }
    t.sort((a, b) => a - b);
    const st = window.__game.ctx.layers.people?.stats;
    const info = window.__game.ctx.renderer.info.render;
    return { people: st && Object.fromEntries(Object.entries(st).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])), frameMsMedian: +t[15].toFixed(1), calls: info.calls, tris: info.triangles };
  });
  console.log(v.name, JSON.stringify(s));
}
if (errs.length) console.log('errors', errs);
await browser.close();
