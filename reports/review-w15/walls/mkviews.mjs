// Views on the walls with the most teeth (teeth-before.json): from the low side, and riding along them.
import fs from 'node:fs';
import { Heightfield } from '../../../src/core/heightfield.js';
import { loadScene } from '../../../tools/wall-teeth.mjs';
const { walls, ways } = await loadScene(), hf = await Heightfield.load();
const views = [];
const SPOTS = [ // name, x, z on or near the wall
  ['europe', -290, -821], ['europe2', -275, -801], ['villard'], ['savoie'], ['montbenon', -640, -581], ['derriere-bourg', 177, -506], ['vigie'], ['gd-pont'],
];
const street = { villard: 'Chemin de Villard', savoie: 'Avenue de Savoie', vigie: 'Rue de la Vigie', 'gd-pont': 'Rue du Grand-Pont' };
const before = JSON.parse(fs.readFileSync(new URL('./teeth-before.json', import.meta.url))).worst;
for (const [name, X, Z] of SPOTS) {
  let c = before;
  if (street[name]) {
    const pts = ways.filter((w) => w.name === street[name]).flatMap((w) => Array.from({ length: w.pts.length / 2 }, (_, k) => [w.pts[2 * k], w.pts[2 * k + 1]]));
    c = before.filter((p) => pts.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 14));
  } else c = before.filter((p) => Math.hypot(p.x - X, p.z - Z) < 25).sort((a, b) => Math.hypot(a.x - X, a.z - Z) - Math.hypot(b.x - X, b.z - Z));
  if (!c.length) { console.error('no teeth near', name); continue; }
  add(name, c[0]);
}
let n = 0;
for (const p of before) {
  if (n >= 8) break;
  if (views.some((v) => Math.hypot(v.at[0] - p.x, v.at[1] - p.z) < 80) || p.rise > 6) continue;
  add(`w${p.wall}`, p); n++;
}
function add(name, p) {
  const w = walls[p.wall];
  let q = null, best = 1e9;
  for (let k = 0; k + 1 < w.pts.length; k++) { const a = w.pts[k], b = w.pts[k + 1], d = Math.hypot((a.x + b.x) / 2 - p.x, (a.z + b.z) / 2 - p.z); if (d < best) { best = d; q = [a, b]; } }
  const [a, b] = q, L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L, nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2;
  const foot = hf.getHeight(p.x + nx, p.z + nz);
  const cx = p.x + nx * 5 - tx * 6, cz = p.z + nz * 5 - tz * 6;
  views.push({ name, at: [p.x, p.z], cam: [cx, Math.max(hf.getHeight(cx, cz), foot) + 2.2, cz, p.x, foot + 0.8, p.z], wait: 700 });
  // riding along the wall on its low side
  const rx = p.x + nx * 2.2 - tx * 5, rz = p.z + nz * 2.2 - tz * 5;
  views.push({ name: `${name}-ride`, at: [p.x, p.z], teleport: [rx, rz, Math.atan2(tx, -tz)], wait: 1200 });
}
views[0].wait = 5500;
fs.writeFileSync(new URL('./views.json', import.meta.url), JSON.stringify(views));
console.log(views.map((v) => `${v.name} ${v.at}`).join('\n'));
