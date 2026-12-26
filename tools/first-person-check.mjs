#!/usr/bin/env node
// The view through the rider's eyes, in the real game: the town in the picture and not the ground, the hands on the bar at the
// lower edge, on flat, falling and rising streets. Prints how much there is to draw, next to the chase camera.
//   node tools/first-person-check.mjs --base http://127.0.0.1:4390 [--shots folder]
import { chromium } from 'playwright';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), shots = opt('shots', null);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
await p.goto(`${base}/?skipIntro`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__game?.ready && window.__game.ctx.player.model.rider?.on, null, { timeout: 120000 });
const shot = (n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const frames = () => p.evaluate(async () => { // over 1.5 s
  const r = window.__game.ctx.renderer; let n = 0; const t = performance.now(); while (performance.now() - t < 1500) { await new Promise((f) => requestAnimationFrame(f)); n++; }
  return `${(n / 1.5).toFixed(0)} pictures/s${r ? `, ${r.info.render.calls} calls, ${(r.info.render.triangles / 1e6).toFixed(1)} M triangles` : ''}`;
});
/** Horizon and end of the street 40 m on: share of the picture from the top. bar: the middle of the handlebar. */
const view = () => p.evaluate(() => {
  const { camera, player, heightfield } = window.__game.ctx, s = player.state, e = camera.matrixWorld.elements, pitch = Math.asin(-e[9]);
  const at = (x, y, z) => { const v = camera.position.clone().set(x, y, z).project(camera); return +((1 - v.y) / 2).toFixed(2); }, dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
  return { horizon: +(0.5 + Math.tan(pitch) / (2 * Math.tan(camera.fov * Math.PI / 360))).toFixed(2), street: at(s.x + dx * 40, heightfield.getHeight(s.x + dx * 40, s.z + dz * 40), s.z + dz * 40),
    bar: at(s.x + dx * 0.4, s.y + 1.08, s.z + dz * 0.4), fov: Math.round(camera.fov), slope: Math.round(s.slope * 100), kmh: Math.round(s.speed * 3.6), walking: s.pushing };
});
const SPOTS = [['Ouchy', -402, 806, 1.57], ['Saint-François', -30.1, -582.2, 1.75], ['Rue de Bourg, down', 36, -658, -1.52], ['Louis-Agassiz, up', -174, -450, 0.358]];
for (const [name, x, z, h] of SPOTS) {
  const file = name.replace(/\W+/g, '-'); await p.evaluate(([a, b, c]) => window.__game.teleport(a, b, c), [x, z, h]); await p.waitForTimeout(2500);
  if (name === 'Saint-François') { // C: behind the rider, the cinema, and back
    console.log('first:', await frames()); await p.keyboard.press('KeyC'); await p.waitForTimeout(1300); console.log('chase:', await frames()); await p.keyboard.press('KeyC'); await p.keyboard.press('KeyC'); await p.waitForTimeout(1300);
  }
  for (const how of ['standing', 'riding']) {
    if (how === 'riding') { await p.keyboard.down('w'); await p.waitForTimeout(1600); }
    const v = await view(); check(`${name}, ${how}`, v.horizon > 0.3 && v.horizon < (v.walking ? 0.57 : 0.52) && (v.walking || (v.bar > 0.7 && v.bar < 0.97)), JSON.stringify(v)); await shot(`${file}-${how}`);
  }
  await p.keyboard.up('w');
}
// a sharp turn: the horizon stays almost level, the bar in the picture
for (const key of ['a', 'd']) {
  await p.evaluate(() => window.__game.teleport(-30.1, -582.2, 1.75)); await p.waitForTimeout(700); await p.keyboard.down('w'); await p.waitForTimeout(2600); await p.keyboard.down(key); await p.waitForTimeout(600);
  const v = await p.evaluate(() => { const { camera, player } = window.__game.ctx, b = player.model.getBar().project(camera); return { lean: Math.round(player.state.lean * 57.3), horizon: +(Math.asin(camera.matrixWorld.elements[1]) * 57.3).toFixed(1), bar: [+b.x.toFixed(2), +b.y.toFixed(2)] }; });
  check(`turning, ${key}`, Math.abs(v.lean) > 15 && Math.abs(v.horizon) < 4.5 && Math.abs(v.bar[0]) < 0.25 && v.bar[1] > -1 && v.bar[1] < -0.4, JSON.stringify(v)); await shot(`turn-${key}`); await p.keyboard.up(key); await p.keyboard.up('w');
}
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
