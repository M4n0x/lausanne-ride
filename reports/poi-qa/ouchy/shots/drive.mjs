// QA driver: node drive.mjs steps.json
// steps: {cam:[..6]} | {tp:[x,z,h]} | {hold:['KeyW'],ms} | {press:'KeyC'} | {wait:ms} | {shot:'name'} | {eval:'js',label} | {goto:'query'}
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'https://m4n0x.github.io/lausanne-ride/';
const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl'] });
const logs = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (['error','warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`.slice(0,300)); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${String(e.stack||e).slice(0,500)}`));
  page.on('response', (r) => { if (r.status() >= 400) logs.push(`http ${r.status()} ${r.url()}`); });
  const load = async (q) => {
    await page.goto(BASE + q, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(3000);
  };
  const info = () => page.evaluate(() => {
    const g = window.__game, p = g.ctx.player?.state, r = g.ctx.renderer.info.render;
    const f = (v) => typeof v === 'number' ? +v.toFixed(2) : v;
    return { x: f(p?.x), y: f(p?.y), z: f(p?.z), h: f(p?.heading), v: f(p?.speed), surf: p?.surface, ground: f(g.ctx.heightfield.getHeight(p.x,p.z)), calls: r.calls, tri: r.triangles };
  });
  await load(steps[0].goto ?? '?skipIntro');
  for (const s of steps) {
    try {
      if (s.goto !== undefined && s !== steps[0]) await load(s.goto);
      if (s.cam) { await page.evaluate((c) => window.__game.setCamera(...c), s.cam); await page.waitForTimeout(s.ms ?? 2500); }
      if (s.tp) { await page.evaluate((t) => window.__game.teleport(...t), s.tp); await page.waitForTimeout(s.ms ?? 2500); console.log('tp', JSON.stringify(s.tp), JSON.stringify(await info())); }
      if (s.hold) {
        for (const k of s.hold) await page.keyboard.down(k);
        const n = Math.max(1, Math.round(s.ms / 1000));
        const trace = [];
        for (let i = 0; i < n; i++) { await page.waitForTimeout(s.ms / n); trace.push(await info()); }
        for (const k of s.hold) await page.keyboard.up(k);
        console.log('hold', s.hold.join('+'), s.ms, trace.map((t) => `(${t.x},${t.y},${t.z} h${t.h} v${t.v} ${t.surf ?? ''})`).join(' '));
      }
      if (s.press) { await page.keyboard.press(s.press); await page.waitForTimeout(s.ms ?? 1200); }
      if (s.wait) await page.waitForTimeout(s.wait);
      if (s.eval) console.log(s.label ?? 'eval', JSON.stringify(await page.evaluate(s.eval)));
      if (s.shot) { await page.screenshot({ path: path.join(dir, `${s.shot}.png`) }); console.log('shot', s.shot, JSON.stringify(await info())); }
    } catch (e) { console.log('step error', JSON.stringify(s), e.message); }
  }
  console.log('errors', JSON.stringify(await page.evaluate(() => window.__game.errors)));
} finally {
  console.log('console', JSON.stringify([...new Set(logs)].slice(0,20), null, 1));
  await browser.close();
}
