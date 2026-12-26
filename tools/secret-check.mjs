#!/usr/bin/env node
// The word nobody is told, typed in the real game: its message, no other key of it at work, ≈80 km/h with the e-assist on a long free street, and off again.
//   node tools/secret-check.mjs --base http://127.0.0.1:4390 [--lang fr] [--shots dir]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { setLang, t } from '../src/lang/index.js';
import { RIDE } from '../src/world/ride.js';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), shots = opt('shots', ''); setLang(lang); if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(`${lang} ${what}`, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
await p.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ x: -51.6, y: 489.27, z: -825, heading: 0.15, greeted: [] })), RIDE);
await p.goto(`${base}/?skipIntro&noelie=${lang}&lang=${lang}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 90000 }); await p.waitForTimeout(6000);
const street = await p.evaluate(() => { // the longest free line along a street, not steep, from where the roads are
  const { ctx } = window.__game, C = ctx.collision; let best = null;
  for (const r of ctx.roads.ways) {
    if (r.area || r.tunnel || r.indoor || r.steps) continue;
    const q = r.pts ?? r.points, flat = typeof q[0] === 'number', n = flat ? q.length / 2 : q.length, at = (i) => (flat ? [q[i * 2], q[i * 2 + 1]] : q[i]), a = at(0), b = at(n - 1);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 150) continue;
    const h = Math.atan2(b[0] - a[0], -(b[1] - a[1])), x = a[0] + Math.sin(h) * 6, z = a[1] - Math.cos(h) * 6, y = C.groundAt(x, z, Infinity, {}).y, y2 = C.groundAt(b[0], b[1], Infinity, {}).y;
    if (Math.abs(y2 - y) / L > 0.05 || C.insideSolid(x, z, y + 0.5)) continue;
    let g = y, free = Math.min(C.raycast(x, z, Math.sin(h), -Math.cos(h), 400, y + 0.6)?.dist ?? 400, 400);
    for (let d = 4; d < free; d += 4) { const o = C.groundAt(x + Math.sin(h) * d, z - Math.cos(h) * d, g + 0.6, {}); if (o.kind === 'water' || Math.abs(o.y - g) > 0.3 || C.insideSolid(x + Math.sin(h) * d, z - Math.cos(h) * d, o.y + 0.5)) free = d; else g = o.y; }
    if (!best || free > best.free) best = { x, z, h, free, name: r.name };
  }
  return best;
});
const see = () => p.evaluate(() => { const { ctx } = window.__game, s = ctx.player.state; return { kmh: Math.round(s.speed * 3.6), turbo: ctx.player.turbo, heading: s.heading, toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).join('|'), help: !!ctx.hud?.help?.open, hers: ctx.layers.noelie.stats().playing }; });
const run = async (seconds) => { // W and Shift on that street → the best speed, the longest picture
  await p.evaluate((s) => window.__game.teleport(s.x, s.z, s.h), street); await p.waitForTimeout(1500); await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft');
  const r = await p.evaluate((ms) => new Promise((ok) => { const s = window.__game.ctx.player.state, t0 = performance.now(); let most = 0, last = t0, slow = 0, n = 0; const f = () => { const now = performance.now(); most = Math.max(most, s.speed); slow = Math.max(slow, now - last); last = now; n++; now - t0 > ms ? ok({ kmh: Math.round(most * 3.6), pictures: Math.round(n / (ms / 1000)), slow: Math.round(slow) }) : requestAnimationFrame(f); }; f(); }), seconds * 1000);
  return r;
};
const stop = async () => { await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW'); };
check('a long street', street?.free > 120, JSON.stringify(street)); let r = await run(8); await stop(); check('the e-assist as ever', r.kmh > 30 && r.kmh < 52, JSON.stringify(r));
await p.waitForTimeout(3000); const was = await see(); await p.keyboard.type('!tdah', { delay: 120 }); await p.waitForTimeout(500); let v = await see();
check('typed: on, with its message', v.turbo && v.toast.includes(t('turbo.on')), JSON.stringify(v)); check('typed: no help, no hint, no steering', !v.help && !/^hint-/.test(v.hers) && Math.abs(v.heading - was.heading) < 0.01, JSON.stringify(v)); if (shots) await p.screenshot({ path: `${shots}/${lang}-on.png` });
r = await run(8); if (shots) await p.screenshot({ path: `${shots}/${lang}-80.png` }); check('80 km/h', r.kmh > 74 && r.kmh < 90, JSON.stringify(r)); await stop();
await p.waitForTimeout(4500); await p.keyboard.type('!TDAH', { delay: 120 }); await p.waitForTimeout(500); v = await see(); check('typed again: off', !v.turbo && v.toast.includes(t('turbo.off')), JSON.stringify(v));
await p.keyboard.press('KeyH'); await p.waitForTimeout(300); check('H is the help again', (await see()).help);
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
