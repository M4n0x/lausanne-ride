#!/usr/bin/env node
// Finds surfaces that flicker while one rides past: a relief or a pattern finer than the screen, or two surfaces in the same place.
// (w17: the slates of the first roof at the start were black and white grain against the sun, and no other scan looks for that.)
// Every view is drawn twice, the second time from 3 mm further to the side: real detail hardly changes, grain changes completely.
// Plants, people, vehicles and water are hidden.
//
//   node tools/speckle-scan.mjs --url http://127.0.0.1:5173/ --out <dir> [--step 40] [--part 1/3] [--keep 24] [--box x0,z0,x1,z1]
//   node tools/speckle-scan.mjs --url … --out <dir> --views views.json     (cameras [{ name, cam: [x,y,z,tx,ty,tz] }] instead)
//
// The picture is cut in patches of 24 × 24 pixels; the value of a view is the mean change of brightness (0-255) in its worst patch.
// Writes speckles-<part>.json ([{ x, y, z, tx, ty, tz, way, value, px, py }]) and pictures of the worst places, one per 25 m; prints them.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { Heightfield } from '../src/core/heightfield.js';

const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const url = opt('url'), out = opt('out');
if (!url || !out) { console.error('need --url and --out'); process.exit(2); }
const step = Number(opt('step', 40)), keep = Number(opt('keep', 24)), [part, parts] = opt('part', '1/1').split('/').map(Number);
const only = opt('box') ? opt('box').split(',').map(Number) : null, W = 1200, H = 675;
fs.mkdirSync(out, { recursive: true });

const views = [];
if (opt('views')) {
  for (const v of JSON.parse(fs.readFileSync(opt('views'), 'utf8'))) if (v.cam) views.push({ way: v.name, cam: v.cam });
} else {
  const hf = await Heightfield.load(), { ways } = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url)));
  for (const w of ways) {
    if (w.indoor || w.area || w.tunnel || ['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind)) continue;
    let next = step / 3, s = 0;
    for (let k = 0; k + 3 < w.pts.length; k += 2) {
      const [ax, az, bx, bz] = w.pts.slice(k, k + 4), L = Math.hypot(bx - ax, bz - az);
      for (; next < s + L; next += step) {
        const t = (next - s) / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (Math.abs(x) > 1230 || Math.abs(z) > 1480 || (only && (x < only[0] || x > only[2] || z < only[1] || z > only[3]))) continue;
        const y = (w.ys ? w.ys[k / 2] + (w.ys[k / 2 + 1] - w.ys[k / 2]) * t : hf.getHeight(x, z)) + 2.6;
        for (const d of [1, -1]) views.push({ way: w.id, cam: [x, y, z, x + ((bx - ax) / L) * d * 10, y, z + ((bz - az) / L) * d * 10] });
      }
      s += L;
    }
  }
}
const mine = views.filter((_, i) => (i >> 1) % parts === part - 1);
console.log(`${mine.length} of ${views.length} views`);

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.goto(`${url.replace(/\/?$/, '/')}?skipIntro&nohud`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await page.waitForTimeout(12000); // late layers and textures
await page.evaluate(() => {
  const { scene, renderer } = window.__game.ctx;
  const hide = () => { for (const o of scene.children) if (/tree|grass|green|plant|hedge|people|traffic|boat|water|bird|dock/.test(o.name) && o.name !== 'water:quays') o.visible = false; };
  hide(); setInterval(hide, 200);
  const gl = renderer.domElement, c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height;
  const g = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height, B = 24, Y = new Float32Array(w * h);
  const luma = (Y) => { g.drawImage(gl, 0, 0); const d = g.getImageData(0, 0, w, h).data; for (let i = 0; i < Y.length; i++) Y[i] = 0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2]; };
  const Z = new Float32Array(w * h), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
  window.__speckle = async ([x, y, z, tx, ty, tz]) => {
    const l = Math.hypot(tx - x, tz - z) || 1, ax = (-(tz - z) / l) * 0.003, az = ((tx - x) / l) * 0.003;
    await frames(2); luma(Y);
    window.__game.setCamera(x + ax, y, z + az, tx + ax, ty, tz + az);
    await frames(3); luma(Z);
    let best = [0, 0, 0];
    for (let y0 = 0; y0 + B < h; y0 += B / 2) for (let x0 = 0; x0 + B < w; x0 += B / 2) {
      let s = 0;
      for (let y = y0; y < y0 + B; y++) for (let i = y * w + x0; i < y * w + x0 + B; i++) s += Math.abs(Y[i] - Z[i]);
      s /= B * B;
      if (s > best[0]) best = [s, x0, y0];
    }
    return best;
  };
});
const found = [];
for (const v of mine) {
  await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  await page.waitForTimeout(450);
  const [value, px, py] = await page.evaluate((c) => window.__speckle(c), v.cam);
  const [x, y, z, tx, ty, tz] = v.cam.map((q) => +q.toFixed(2));
  found.push({ x, y, z, tx, ty, tz, way: v.way, value: +value.toFixed(1), px, py });
}
found.sort((a, b) => b.value - a.value);
fs.writeFileSync(path.join(out, `speckles-${part}.json`), JSON.stringify(found));
for (const lim of [12, 16, 20, 30]) console.log(`over ${lim}: ${found.filter((f) => f.value > lim).length} views`);
const seen = [];
for (const f of found) {
  if (seen.length >= keep) break;
  if (seen.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < 25)) continue;
  seen.push(f);
  await page.evaluate((c) => window.__game.setCamera(...c), [f.x, f.y, f.z, f.tx, f.ty, f.tz]);
  await page.waitForTimeout(500);
  await page.evaluate(([x, y]) => { const e = document.createElement('div'); e.id = 'spk'; e.style.cssText = `position:fixed;z-index:9999;left:${x - 12}px;top:${y - 12}px;width:48px;height:48px;border:2px solid #f0f;pointer-events:none`; document.body.append(e); }, [f.px, f.py]);
  await page.screenshot({ path: path.join(out, `${part}-${String(seen.length).padStart(2, '0')}_${f.way}.png`) });
  await page.evaluate(() => document.getElementById('spk').remove());
  console.log(`  ${f.value}  way ${f.way}  from (${f.x}, ${f.y}, ${f.z}) looking at (${f.tx}, ${f.ty}, ${f.tz}), pixel ${f.px},${f.py}`);
}
await browser.close();
