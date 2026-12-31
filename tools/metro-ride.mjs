#!/usr/bin/env node
// Takes the m2 in the real game with the keys a player has: rides up to a station, down (U), on board, along, up again. Tells every error, every long frame and every
// shader that was linked while drawing; pictures of each phase.
//   node tools/metro-ride.mjs --base http://127.0.0.1:4480 [--from 5 --to 8] [--shots folder] [--leap] [--q low] [--view chase] [--see: leaps only out of the stations]
import { chromium } from 'playwright';
import fs from 'node:fs';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.includes(`--${n}`);
const base = opt('base', 'http://127.0.0.1:4480'), shots = opt('shots', null), from = Number(opt('from', 5)), to = Number(opt('to', 8));
if (shots) fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: opt('lang', 'fr') })).newPage();
p.on('pageerror', (e) => check('error', false, e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|preload/.test(m.text())) check('console', false, m.text().slice(0, 300)); });
await p.goto(`${base}/?skipIntro&q=${opt('q', 'high')}`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__game?.ready && window.__game.ctx.layers.metro?.ready && window.__game.ctx.player.model.rider?.on, null, { timeout: 120000 });
const shot = async (n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
const J = () => p.evaluate(() => { const r = window.__game.ctx.layers.metro.internals.stations.ride, j = r?.journey; return j && { phase: j.phase, at: j.at, to: j.to, k: j.k, next: j.next, standing: j.standing, door: +j.door.toFixed(2), s: +j.s.toFixed(1), dark: +j.dark.toFixed(2), wait: j.wait, canBoard: j.canBoard, canLeap: j.canLeap, open: r.line.toOpen(r.line.along(j.k, Math.max(0, j.s))) }; });
const until = async (fn, ms = 60000) => { const t = Date.now(); for (;;) { const j = await J(); if (j && fn(j)) return j; if (Date.now() - t > ms) { check('waited too long', false, JSON.stringify(j)); await shot('stuck'); await browser.close(); process.exit(1); } await p.waitForTimeout(60); } };
await p.evaluate(() => { window.__gaps = []; let l = performance.now(); const f = (t) => { window.__gaps.push([Math.round(t), Math.round(t - l)]); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const long = async (what) => { const g = await p.evaluate(() => { const g = window.__gaps; window.__gaps = []; return g; }); const m = g.map((x) => x[1]).sort((a, b) => b - a); const mid = m[m.length >> 1]; check(`${what}: longest frames ${m.slice(0, 4).join(' ')} ms, usual ${mid} ms`, m[0] < 120); };
const { STATIONS } = await import('../src/world/metro/ride/stations-plan.js');
const [x, z, h] = STATIONS[from].exit[0];
if (has('plain')) { const [a, b, c] = STATIONS[to].exit[0]; await p.waitForTimeout(3000); await long('before'); await p.evaluate((q) => window.__game.teleport(...q), [a + Math.sin(c) * 3, b - Math.cos(c) * 3, c]); await p.waitForTimeout(3000); await long('a plain leap over the map'); console.log(JSON.stringify(await p.evaluate(() => window.__game.warm.unplanned))); await browser.close(); process.exit(0); }
await p.evaluate(([a, b, c]) => window.__game.teleport(a, b, c), [x + Math.sin(h) * 4, z - Math.cos(h) * 4, h + Math.PI]);
await p.waitForFunction(() => document.querySelector('.mr-hint.is-in'), null, { timeout: 30000 }).catch(() => check('hint at the entrance', false));
if (opt('view', 'first') !== 'first') { await p.keyboard.press('KeyC'); await p.waitForFunction((v) => window.__game.ctx.player.cameraRig.mode === v, opt('view')); }
await p.waitForTimeout(3000); await shot('1-hint'); await long('near the station');
const unplanned = await p.evaluate(() => window.__game.warm.unplanned.length); // (the leap to the station over the map links three of its own: not ours)
await p.keyboard.press('KeyU'); await until((j) => j.phase === 'platform' && !j.dark);
for (let n = 0; n < 12; n++) { const j = await J(); if (j.to === to) break; await p.keyboard.press(j.to < to ? 'ArrowRight' : 'ArrowLeft'); await p.waitForTimeout(700); }
await until((j) => j.phase === 'platform' && !j.dark); await p.waitForTimeout(400); await shot('2-platform'); await long('down');
if ((await until((j) => j.standing || (j.s > -1e3 && j.wait < 3.5))).standing === false) await shot('3-train-comes');
await until((j) => j.canBoard); await p.waitForTimeout(300); await shot('4-train-here'); await long('platform');
await p.keyboard.press('KeyU'); await until((j) => j.phase === 'ride' && !j.dark); await p.waitForTimeout(500); await shot('5-inside'); await long('getting on');
const eyes = () => p.evaluate(() => { const c = window.__game.ctx, a = c.camera.position, b = c.player.model.getEye(a.clone()); return +a.distanceTo(b).toFixed(2); }); // m from the camera to the rider's eyes
for (const [name, min, max] of [['saloon', 2, 6], ['outside', 4, 14], ['eyes', 0, 0.5]]) { await p.keyboard.press('KeyC'); await p.waitForTimeout(900); const d = await eyes(); check(`view ${name}`, d >= min && d <= max, `${d} m`); await shot(`5-view-${name}`); await long(`view ${name}`); }
let last = -1, tunnel = 0, open = 0;
for (;;) {
  const j = await J(); if (j.phase !== 'ride') break;
  if (j.standing && j.next !== last && j.door > 0.9) { last = j.next; await shot(`7-stop-${STATIONS[last].name.replace(/\W+/g, '-')}`); await long(`stop ${STATIONS[last].name}`); }
  if (!j.standing && j.open > 40 && tunnel < 3 && !j.dark) { tunnel++; await p.waitForTimeout(has('leap') ? 200 : 3500); await shot(`6-tunnel-${tunnel}`); }
  if (!j.standing && j.open === 0 && open < 4) { open++; await shot(`6-open-${open}`); await p.waitForTimeout(3000); }
  if (has('leap') && j.canLeap && !(has('see') && !j.standing)) { await p.keyboard.press('Space'); await p.waitForTimeout(900); }
  await p.waitForTimeout(60);
}
await until((j) => j.phase === 'alight' && !j.dark && j.at === to); await p.waitForTimeout(500); await shot('8-got-off');
await until((j) => j.phase === 'off'); await p.waitForTimeout(1500); await shot('9-street'); await long('getting off');
const end = await p.evaluate(() => { const c = window.__game.ctx; return { x: +c.player.state.x.toFixed(1), z: +c.player.state.z.toFixed(1), mask: c.camera.layers.mask, state: c.state, carried: !!c.player.carried, unplanned: window.__game.warm.unplanned.slice(-12), errors: window.__game.errors }; });
check('the rider is up again', !end.carried && end.state === 'ride' && !end.errors.length, JSON.stringify(end)); check('no shader linked while drawing', end.unplanned.length <= unplanned, JSON.stringify(end.unplanned));
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
