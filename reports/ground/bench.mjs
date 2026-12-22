#!/usr/bin/env node
// Ground bench: screenshots + GPU-synced render time per view. Owner: terrain agent.
//   node reports/ground/bench.mjs <outdir> [port]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const outdir = process.argv[2] || 'reports/ground/out';
const port = process.argv[3] || 5222;
const extra = process.argv[4] || '';
const views = JSON.parse(fs.readFileSync(new URL('./views.json', import.meta.url)));
fs.mkdirSync(outdir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
await page.goto(`http://127.0.0.1:${port}/?skipIntro&nohud${extra}`);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
// wait for the lazily loaded ground PBR sets (unless disabled)
if (!/nopbr|noground/.test(extra)) await page.waitForFunction(() => !!window.__game.ctx.layers.terrain?.groundPbr, null, { timeout: 30000, polling: 250 }).catch(() => errs.push('groundPbr not loaded'));
const res = [];
for (const v of views) {
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
  await page.waitForTimeout(v.wait ?? 3000);
  await page.screenshot({ path: path.join(outdir, `${v.name}.png`) });
  const m = await page.evaluate(() => {
    const g = window.__game, r = g.ctx.renderer, gl = r.getContext();
    const px = new Uint8Array(4);
    const once = () => { g.renderOnce(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const run = () => {
      for (let i = 0; i < 10; i++) once();
      const N = 60, t = [];
      for (let i = 0; i < N; i++) { const a = performance.now(); once(); t.push(performance.now() - a); }
      t.sort((a, b) => a - b);
      return [+t[N >> 1].toFixed(2), +t[6].toFixed(2)];
    };
    const [median, p10] = run();
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    // GPU-bound variant: 4x the pixels (2560x1440) so fragment cost dominates
    const pr = r.getPixelRatio();
    r.setPixelRatio(pr * 2);
    const [median4k, p10_4k] = run();
    r.setPixelRatio(pr);
    once();
    return { median, p10, median1440p: median4k, p10_1440p: p10_4k, calls, tris };
  });
  res.push({ view: v.name, ...m });
}
await browser.close();
const out = { results: res, errors: errs.slice(0, 10) };
fs.writeFileSync(path.join(outdir, 'bench.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
