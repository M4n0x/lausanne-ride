// Boats layer cost per view (draw calls + submitted triangles of the boats layer, main pass) + screenshots.
//   node pipeline/boats/measure.mjs --url http://127.0.0.1:5259/?skipIntro&nohud --views '<json>' --outdir reports/boats/x
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url'), outdir = arg('outdir'), views = JSON.parse(arg('views'));
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' && /boat/i.test(m.text())) errs.push(m.text().slice(0, 300)); });
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
if (arg('eval')) await page.evaluate(arg('eval'));
await page.waitForFunction(() => window.__game.ctx.layers.boats?.ready, null, { timeout: 30000 });
const out = [];
for (const v of views) {
  // other agents' edits can hot-reload the page: wait until the game and the boats are back
  await page.waitForFunction(() => window.__game?.ready === true && window.__game.ctx.layers.boats?.ready, null, { timeout: 180000, polling: 250 });
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
  if (v.eval) await page.evaluate(v.eval);
  await page.waitForTimeout(v.wait ?? 2500);
  if (outdir) { fs.mkdirSync(outdir, { recursive: true }); await page.screenshot({ path: path.join(outdir, `${v.name}.png`) }); }
  const s = await page.evaluate(() => {
    const g = window.__game; const r = g.ctx.renderer.info.render;
    return { boats: g.ctx.layers.boats.stats, frameCalls: r.calls, frameTris: r.triangles };
  });
  out.push({ name: v.name, ...s });
}
await browser.close();
console.log(JSON.stringify({ errors: errs, views: out }, null, 1));
