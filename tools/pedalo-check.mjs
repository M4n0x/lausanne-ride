// The pedal boats at Ouchy in the real game: they stop the bike, nobody walks through them, and a ride that was saved in the midst
// of one starts at the usual place.   node tools/pedalo-check.mjs [--base http://127.0.0.1:4390] [--outdir folder for pictures]     (about a minute)
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { pedaloRing } from '../src/world/shore/layout.js';
import { pointInRing } from '../src/physics/collision.js';
import { RIDE } from '../src/world/ride.js';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://127.0.0.1:4390'), out = arg('outdir', null);
const boats = JSON.parse(readFileSync(new URL('../public/data/shore/shore.json', import.meta.url))).pedalos, rings = boats.map((b) => pedaloRing(b).flat());
const inBoat = (x, z) => rings.findIndex((r) => pointInRing(x, z, r));
let bad = 0; const check = (what, ok, more) => { console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`, more ?? ''); if (!ok) bad++; };
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
async function open(query, saved) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.on('pageerror', (e) => check('no error in the page', false, e.message));
  if (saved) await p.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [RIDE, JSON.stringify(saved)]);
  await p.goto(`${base}/${query}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__game?.ready && window.__game.ctx.layers.shore?.stats?.blocks > 0, null, { timeout: 60000 });
  return p;
}
const me = (p) => p.evaluate(() => { const s = window.__game.ctx.player.state; return { x: s.x, z: s.z, speed: s.speed, hits: s.hits, id: s.lastHit?.id ?? null }; });

const p = await open('?skipIntro&noelie=off&lang=en');
for (const [name, x, z, i] of [['from the promenade', -411.5, 806, 37], ['at the row from the front', -424, 811, 29], ['from the end', -443, 824.5, 21], ['in the west', -486, 919, 6]]) {
  const heading = Math.atan2(boats[i][0] - x, -(boats[i][1] - z));
  await p.evaluate((a) => window.__game.teleport(...a), [x, z, heading]); await p.waitForTimeout(700); const from = await me(p);
  let into = -1; const look = async () => { const s = await me(p); into = Math.max(into, inBoat(s.x, s.z)); return s.hits > from.hits; };
  await p.keyboard.down('w'); for (let k = 0; k < 60 && !await look(); k++) await p.waitForTimeout(100);
  for (let k = 0; k < 8; k++) { await p.waitForTimeout(100); await look(); }                                 // and he goes on pedalling against it
  if (out) await p.screenshot({ path: `${out}/hit-${i}.png` });
  await p.keyboard.up('w'); const s = await me(p); check(`${name}: the boat stops the bike`, into < 0 && s.hits > from.hits && s.id === 'shore:pedalo', JSON.stringify({ into, hits: s.hits - from.hits, id: s.id }));
}
for (const [name, x, z, h] of [['yellow and blue', -424, 809, 2.6], ['white and red', -489, 915, 1.6]]) {      // 12 s of people beside them
  await p.evaluate((a) => window.__game.teleport(...a), [x, z, h]); await p.waitForTimeout(1500); let near = 0; const through = new Set();
  for (let k = 0; k < 48; k++) { const l = await p.evaluate(() => { const c = window.__game.ctx.layers.people.crowd, r = []; for (let i = 0; i < c.n; i++) if (c.active[i]) r.push([i, c.x[i], c.z[i]]); return r; });
    for (const [i, a, c] of l) { if (inBoat(a, c) >= 0) through.add(i); if (boats.some(([u, v]) => Math.hypot(u - a, v - c) < 12)) near++; } await p.waitForTimeout(250); }
  if (out) await p.screenshot({ path: `${out}/people-${name.split(' ')[0]}.png` });
  check(`${name}: nobody walks through a boat`, through.size === 0 && near > 0, `${(near / 48).toFixed(0)} people beside them, ${through.size} in one`);
}
await p.close();
for (const [name, x, z] of [['in a boat', boats[27][0], boats[27][1]], ['beside the boats', -424, 811]]) {     // a ride that was saved there
  const q = await open('?noelie=off&lang=en', { x, y: 373.2, z, heading: 1, greeted: [] }); await q.keyboard.press('Enter'); await q.waitForTimeout(3500);
  const s = await me(q), d = Math.hypot(s.x - x, s.z - z), state = await q.evaluate(() => window.__game.ctx.state); if (out) await q.screenshot({ path: `${out}/saved-${name.replace(/ /g, '-')}.png` });
  check(`a ride saved ${name}: ${name === 'in a boat' ? 'starts at the usual place' : 'goes on there'}`, inBoat(s.x, s.z) < 0 && (name === 'in a boat' ? Math.hypot(s.x + 402, s.z - 806) < 3 : d < 1), `${d.toFixed(1)} m away, ${state}`); await q.close();
}
await b.close(); console.log(bad ? `${bad} wrong` : 'all ok'); process.exit(bad ? 1 : 0);
