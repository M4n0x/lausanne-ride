// One-storey shop fronts under a terrace (wave 19, report 118): pipeline/buildings/podiums.json -> houses, signs, shop windows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { groundFronts } from '../tools/ground-fronts.mjs';
import { loadWorld } from '../src/robot/load-world.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const asked = read('pipeline/buildings/podiums.json').fronts;
const built = read('public/data/buildings/meta.json').podiums ?? [];
const signs = read('public/data/signs/shopfronts.json').shopfronts;
const { world, heightfield: hf } = await loadWorld();
const walls = await groundFronts();                  // [building, x0, z0, x1, z1, shop, base, foot, top, ...]
const mid = ([x0, z0, x1, z1]) => [(x0 + x1) / 2, (z0 + z1) / 2];
const out = ([x0, z0, x1, z1]) => { const l = Math.hypot(x1 - x0, z1 - z0) || 1; return [(z1 - z0) / l, -(x1 - x0) / l]; };

test('fronts under a terrace: every one that is asked for is built, behind all other houses', () => {
  assert.deepEqual(built.map((p) => p.id), asked.map((p) => p.id));
  for (const p of built) assert.ok(p.b > 2753, `${p.id}: number ${p.b}`);
});

test('fronts under a terrace: Avenue de la Gare 20 reaches from the pavement to the garden at 462.0', () => {
  const p = built.find((q) => q.id === 'gare-20');
  assert.ok(p, 'built');
  const w = walls.filter((f) => f[0] === p.b);
  assert.ok(w.length > 0, 'a house front');
  assert.ok(Math.abs(Math.max(...w.map((f) => f[8])) - 462.0) < 0.5, `top ${Math.max(...w.map((f) => f[8]))}`);
  const [nx, nz] = out([-24.9, -325.1, -42.2, -326.8]), street = hf.getHeight(-30 + nx * 1.5, -325.6 + nz * 1.5);
  assert.ok(Math.min(...w.map((f) => f[7])) <= street + 0.1, `foot ${Math.min(...w.map((f) => f[7]))}, pavement ${street}`);
});

test('fronts under a terrace: their shops stand on the pavement and nowhere above it', () => {
  assert.ok(built.length > 0, 'no front is built');
  for (const p of built) for (const s of p.shops) {
    const own = signs.filter((q) => q.name === s.name && Math.hypot(...mid(s.seg).map((v, i) => v - mid([q.x0, q.z0, q.x1, q.z1])[i])) < 60);
    assert.ok(own.length > 0, `${p.id}: ${s.name} has no sign`);
    const [x, z] = mid(s.seg), [nx, nz] = out(s.seg), street = hf.getHeight(x + nx * 1.2, z + nz * 1.2);
    for (const q of own) {
      assert.equal(q.building, p.b, `${s.name}: on house ${q.building}`);
      const [a, b] = mid([q.x0, q.z0, q.x1, q.z1]), up = hf.getHeight(a + nx * 1.2, b + nz * 1.2) - street;
      assert.ok(Math.abs(up) < 1, `${s.name}: ${up.toFixed(1)} m above the pavement`);
      assert.ok(q.y - street > 2 && q.y < p.roof + 0.6, `${s.name}: sign at ${q.y}, pavement ${street.toFixed(1)}, roof ${p.roof}`);
    }
  }
});

test('fronts under a terrace: free ground in front of every shop and door, and one cannot ride into the front', () => {
  assert.ok(built.length > 0, 'no front is built');
  const bad = [];
  for (const p of built) for (const [what, seg] of [...p.shops.map((s) => [s.name, s.seg]), ...p.doors.map((d) => ['door', d])]) {
    const [x, z] = mid(seg), [nx, nz] = out(seg), y = hf.getHeight(x + nx * 1.2, z + nz * 1.2);
    if (world.collide(x + nx * 0.8, z + nz * 0.8, 0.35, y + 0.2).hit) bad.push(`${p.id} ${what} at ${x.toFixed(1)},${z.toFixed(1)}: something stands before it`);
    if (!world.collide(x - nx * 0.1, z - nz * 0.1, 0.35, y + 0.2).hit) bad.push(`${p.id} ${what} at ${x.toFixed(1)},${z.toFixed(1)}: open`);
  }
  assert.deepEqual(bad, []);
});

test('fronts under a terrace: the shopping centre Rue de la Borde 3 stands on the street, with a row of windows over the shops', () => {
  const east = built.find((p) => p.id === 'borde-3'), south = built.find((p) => p.id === 'borde-3-sud');
  assert.deepEqual(east?.shops.map((s) => s.name).sort(), ['Istanbul Market', 'Migros', 'Non Stop Gym', 'Restaurant Thai Délices']);
  assert.deepEqual(south?.shops.map((s) => s.name), ['Denner']);
  assert.ok(east.panels.filter((p) => p[7] > 522 && p[7] < 523).length >= 10, 'windows upstairs');
  assert.deepEqual(signs.filter((q) => q.building === 102 && q.x0 > -62 && q.z0 > -1470).map((q) => q.name), [], 'shops still up on the garden');
});

test('fronts under a terrace: the pharmacy Petit-Chêne 9bis, Avenue d\'Ouchy 7 and Avenue Tissot 17 are down on the street', () => {
  for (const [name, house] of [['Geny', 1145], ['Pif', 1549], ['Coiffure de la nouvelle poste', 1549], ['Tamara Coiffure Esthétique und Onglerie', 1638]]) {
    assert.ok(built.some((p) => p.shops.some((s) => s.name === name)), `${name}: no bay`);
    assert.ok(!signs.some((q) => q.name === name && q.building === house), `${name}: on the house above the terrace`);
  }
});
