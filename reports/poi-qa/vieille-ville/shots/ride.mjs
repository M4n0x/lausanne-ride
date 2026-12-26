// Scenario runner: node ride.mjs scenario.json [startQuery]
// step: {shot, cam:[x,y,z,tx,ty,tz]} | {tp:[x,z,h]} | {keys:["KeyW"], ms} | {press:"KeyC"} | {wait} | {eval} | {shot}
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const url = 'https://m4n0x.github.io/lausanne-ride/' + (process.argv[3] ?? '?skipIntro');
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const msgs = [];
page.on('console', m => { if (['error','warning'].includes(m.type())) msgs.push(m.type()+': '+m.text().slice(0,300)); });
page.on('pageerror', e => msgs.push('pageerror: '+String(e.stack||e).slice(0,500)));
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 120000, polling: 250 });
  await page.waitForTimeout(1500);
  const info = () => page.evaluate(() => {
    const g = window.__game, p = g.ctx.player?.state, r = g.ctx.renderer.info.render, c = g.ctx.camera.position;
    return { st: g.state, p: p && [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +p.heading.toFixed(2), +(p.speed||0).toFixed(1)],
      gy: p && +g.ctx.heightfield.getHeight(p.x,p.z).toFixed(1), cam:[+c.x.toFixed(1),+c.y.toFixed(1),+c.z.toFixed(1)], calls: r.calls, tris: r.triangles };
  });
  for (const s of steps) {
    if (s.cam) await page.evaluate(c => window.__game.setCamera(...c), s.cam);
    if (s.tp) await page.evaluate(t => window.__game.teleport(...t), s.tp);
    if (s.press) { await page.keyboard.press(s.press); }
    if (s.keys) {
      for (const k of s.keys) await page.keyboard.down(k);
      const n = Math.max(1, Math.round((s.ms ?? 1000) / 500)); const trace = [];
      for (let i = 0; i < n; i++) { await page.waitForTimeout((s.ms ?? 1000) / n); trace.push((await info()).p); }
      if (s.holdShot) await page.screenshot({ path: path.join(dir, s.holdShot + '.png') });
      for (const k of s.keys) await page.keyboard.up(k);
      console.log('ride', s.keys.join('+'), s.ms, JSON.stringify(trace));
    }
    if (s.eval) console.log('eval', s.label ?? '', JSON.stringify(await page.evaluate(s.eval)));
    if (s.fps) console.log('fps', s.fps, await page.evaluate(async () => { const a = window.__game.frames; const t = performance.now(); await new Promise(r=>setTimeout(r,3000)); return +((window.__game.frames-a)/((performance.now()-t)/1000)).toFixed(1); }));
    if (s.wait) await page.waitForTimeout(s.wait); else if (s.tp || s.cam) await page.waitForTimeout(2500);
    if (s.shot) { await page.screenshot({ path: path.join(dir, s.shot + '.png') }); console.log(s.shot, JSON.stringify(await info())); }
  }
  console.log('errors', JSON.stringify(await page.evaluate(() => window.__game.errors)));
} finally {
  console.log('console', JSON.stringify([...new Set(msgs)].slice(0,20)));
  await browser.close();
}
