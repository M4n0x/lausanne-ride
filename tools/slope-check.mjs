#!/usr/bin/env node
// Stopping on Lausanne's slopes, in the real game with the keys: with a foot on the ground the bike stays where it is; W, and it rolls.
//   node tools/slope-check.mjs --base http://127.0.0.1:4390 [--shots folder]
import { chromium } from 'playwright';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), shots = opt('shots', null);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const SPOTS = [['Petit-Chêne', -150, -480], ['Avenue d’Ouchy', -95, 60], ['Rue du Bourg', 60, -640], ['Vallon', 250, -1050]];
const p = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
await p.goto(`${base}/?skipIntro`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
const at = () => p.evaluate(() => { const s = window.__game.ctx.player.state; return { x: s.x, z: s.z, v: s.speed, slope: s.slope }; }), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
for (const [name, x0, z0] of SPOTS) {
  await p.evaluate(([x, z]) => { // the steepest free spot of a street within 60 m, facing down it
    const g = window.__game, { collision: c, heightfield: h } = g.ctx; let best = null;
    for (let i = -60; i <= 60; i += 6) for (let j = -60; j <= 60; j += 6) {
      const X = x + i, Z = z + j, gx = (h.getHeight(X + 4, Z) - h.getHeight(X - 4, Z)) / 8, gz = (h.getHeight(X, Z + 4) - h.getHeight(X, Z - 4)) / 8, s = Math.hypot(gx, gz);
      if (s > 0.18 || (best && s <= best.s)) continue;
      let free = true; for (let k = -2; k <= 14 && free; k++) { const a = X - (gx / s) * k, b = Z - (gz / s) * k, y = h.getHeight(a, b); free = !c.insideSolid(a, b, y) && !c.collide(a, b, 1.2, y, {}).hit && !c.groundAt(a, b, Infinity, {}).onDeck; }
      for (let k = -2; k < 14 && free; k++) { const f = h.getHeight(X - (gx / s) * k, Z - (gz / s) * k) - h.getHeight(X - (gx / s) * (k + 1), Z - (gz / s) * (k + 1)); free = f > 0.02 && f < 0.22; } // an even slope
      if (free) best = { X, Z, s, head: Math.atan2(-gx, gz) };
    }
    g.teleport(best.X, best.Z, best.head);
  }, [x0, z0]);
  await p.waitForTimeout(1500); const a = await at(); await p.waitForTimeout(2000); const b = await at();
  check(`${name}: standing, nothing pressed`, far(a, b) < 0.005, `${(-a.slope * 100).toFixed(0)} % down, ${far(a, b).toFixed(2)} m`);
  await p.keyboard.down('w'); await p.waitForTimeout(500); await p.keyboard.up('w'); await p.waitForTimeout(700); const c = await at(); check(`${name}: W, and it rolls`, c.v > 0.5, `${c.v.toFixed(1)} m/s`);
  await p.keyboard.down('Space'); await p.waitForTimeout(1200); await p.keyboard.up('Space'); const d = await at(); await p.waitForTimeout(2500); const e = await at();
  check(`${name}: braked and let go`, far(d, e) < 0.005 && e.v === 0, `${far(d, e).toFixed(2)} m`);
  if (shots) await p.screenshot({ path: `${shots}/${name.replace(/\W+/g, '-')}.png` });
}
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
