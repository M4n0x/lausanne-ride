// Ground floors as they are (wave 19): shop windows only where a shop is, plain fronts under gardens, gates where drives end.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { groundFronts } from '../tools/ground-fronts.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const fronts = await groundFronts();                 // [building, x0, z0, x1, z1, shop, base, foot, top, era, bay, doors, kind]
const len = (f) => Math.hypot(f[3] - f[1], f[4] - f[2]);
const near = (f, x, z, r) => Math.hypot((f[1] + f[3]) / 2 - x, (f[2] + f[4]) / 2 - z) < r;

test('ground floors: shop windows stand in front of a shop, not along the whole block', () => {
  const panels = read('public/data/signs/shopfronts.json').shopfronts.map((p) => [p.x0, p.z0, p.x1, p.z1]);
  const cells = new Map();
  for (const p of panels) for (let s = 0; s <= 1.001; s += 0.125) {
    const x = p[0] + (p[2] - p[0]) * s, z = p[1] + (p[3] - p[1]) * s, k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push([x, z]);
  }
  let all = 0, bare = 0;
  const long = [];
  for (const f of fronts) {
    if (!f[5]) continue;
    const L = len(f), n = Math.max(1, Math.round(L));
    let run = 0, worst = 0;
    for (let i = 0; i < n; i++) {                    // metre by metre: a panel within a bay's width
      const x = f[1] + ((f[3] - f[1]) * (i + 0.5)) / n, z = f[2] + ((f[4] - f[2]) * (i + 0.5)) / n;
      let has = false;
      for (let a = -1; a <= 1 && !has; a++) for (let b = -1; b <= 1 && !has; b++)
        has = (cells.get(`${Math.floor(x / 8) + a},${Math.floor(z / 8) + b}`) ?? []).some((q) => Math.hypot(q[0] - x, q[1] - z) < 5);
      all += L / n;
      run = has ? 0 : run + L / n;
      if (!has) bare += L / n;
      worst = Math.max(worst, run);
    }
    if (worst > 26) long.push([f[0], f[1], f[2], Math.round(worst)]);      // (three shops of the map side by side that got no panel)
  }
  assert.ok(all > 8000, `${all.toFixed(0)} m of shop window`);
  assert.deepEqual(long, [], 'long runs of shop windows without a shop');
  assert.ok(bare < 0.2 * all, `${bare.toFixed(0)} of ${all.toFixed(0)} m have no shop`);
});

test('ground floors: no shop on the back of the Métropole, Rue de Genève (report 27)', () => {
  assert.ok(fronts.some((f) => f[0] === 742 && near(f, -560.5, -929.3, 17)), 'the front is drawn');
  assert.deepEqual(fronts.filter((f) => f[5] && near(f, -560.5, -929.3, 14)), []);
});
