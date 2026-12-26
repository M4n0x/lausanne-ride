// Shared helpers for the cite QA rider. One browser at a time: session() opens, runs, closes.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const BASE = 'https://m4n0x.github.io/lausanne-ride/';

export async function session(query, fn, { size = [1280, 720], tag = 'run' } = {}) {
  const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
  const log = [];
  try {
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
    const cons = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) cons.push(`${m.type()}: ${m.text()}`.slice(0, 400)); });
    page.on('pageerror', (e) => cons.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
    page.on('response', (r) => { if (r.status() >= 400) cons.push(`http ${r.status()} ${r.url()}`); });
    await page.goto(BASE + query, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(1500);

    const state = () => page.evaluate(() => {
      const g = window.__game, p = g.ctx.player?.state, r = g.ctx.renderer.info.render;
      const txt = (document.body.innerText || '').replace(/\s*\n\s*/g, ' | ').slice(0, 260);
      return {
        p: p ? [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +p.heading.toFixed(2), +p.speed.toFixed(1)] : null,
        calls: r.calls, tris: r.triangles, hud: txt,
      };
    });
    const h = {
      page, log,
      wait: (ms) => page.waitForTimeout(ms),
      async shot(name, note) {
        const s = await state();
        await page.screenshot({ path: path.join(DIR, `${name}.png`) });
        const line = { name, note, ...s };
        log.push(line);
        console.log(JSON.stringify(line));
      },
      async tp(x, z, hd, ms = 2500) {
        await page.evaluate((a) => window.__game.teleport(...a), [x, z, hd]);
        await page.waitForTimeout(ms);
      },
      async cam(c, ms = 2500) {
        await page.evaluate((a) => window.__game.setCamera(...a), c);
        await page.waitForTimeout(ms);
      },
      async hold(keys, ms) {
        for (const k of keys) await page.keyboard.down(k);
        await page.waitForTimeout(ms);
        for (const k of keys.slice().reverse()) await page.keyboard.up(k);
      },
      async press(k) { await page.keyboard.press(k); await page.waitForTimeout(900); },
      // ride while sampling position every 500 ms (stuck / fall detection)
      async ride(keys, ms, label) {
        const trace = [];
        for (const k of keys) await page.keyboard.down(k);
        for (let t = 0; t < ms; t += 500) {
          await page.waitForTimeout(500);
          trace.push((await state()).p);
        }
        for (const k of keys.slice().reverse()) await page.keyboard.up(k);
        console.log(label, JSON.stringify(trace.map((p) => [p[0], p[1], p[2], p[4]])));
      },
      async fps(ms = 2000) {
        const a = await page.evaluate(() => window.__game.frames);
        await page.waitForTimeout(ms);
        const b = await page.evaluate(() => window.__game.frames);
        return +((b - a) / (ms / 1000)).toFixed(1);
      },
      eval: (f, a) => page.evaluate(f, a),
      state,
    };
    await fn(h);
    const errs = await page.evaluate(() => window.__game.errors);
    console.log('game.errors', JSON.stringify(errs));
    console.log('console', JSON.stringify(cons.slice(0, 20)));
    fs.appendFileSync(path.join(DIR, `log-${tag}.json`), JSON.stringify({ query, log, errs, cons: cons.slice(0, 40) }, null, 1));
  } finally {
    await browser.close();
  }
}
