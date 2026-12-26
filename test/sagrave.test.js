// The gravel works at the Quai des Chalands and the boats on land round the port (w19, reports 109, 110). Reads public/data. Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CollisionWorld } from '../src/physics/collision.js';
import { COLLIDERS, LAYERS } from '../src/world/layers.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as assets from '../src/core/assets.js';
import { parseFootprints } from '../src/world/buildings/colliders.js';
import { at, uv, BINS, LONG, FENCE_V, ashore } from '../src/world/sagrave/plan.js';
import { binHouses } from '../src/world/sagrave/index.js';
import { buildSagrave } from '../src/world/sagrave/mesh.js';
import { LAMPS, SIGNS, pr } from '../src/world/sagrave/parking.js';
import { YARD, ABC } from '../src/world/sagrave/heaps.js';

const file = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url));
let world, hf, model;
const ground = (x, z) => hf.getHeight(x, z);
before(async () => {
  hf = await Heightfield.load(); world = new CollisionWorld(hf);
  for (const c of COLLIDERS) await (await c.load()).registerColliders(world, { assets: assets.assets ?? assets.default ?? assets, heightfield: hf, config: CONFIG });
  model = buildSagrave(ground);
});

test('the yard is level: no heap and no wall of the survey left in the ground', () => {
  const inBins = (u, v) => u > BINS.u0 - 3 && u < BINS.u1 + 3 && v > BINS.v0 - 3 && v < BINS.v1 + 3, inHouse = (u, v) => u > 60 && u < 112 && v < 15;
  for (let u = 3; u < LONG - 6; u += 1) for (let v = 4; v < FENCE_V - 1; v += 1) {
    if (inBins(u, v) || inHouse(u, v) || (u > 172 && v < 17)) continue;
    const h = ground(...at(u, v)), s = Math.hypot(ground(...at(u + 1, v)) - h, ground(...at(u, v + 1)) - h);
    assert.ok(h > 372.5 && h < 374.7 && s < 0.4, `u ${u}, v ${v}: ${h.toFixed(2)} m, step ${s.toFixed(2)}`);
  }
});

test('the bins are found among the houses of the survey and hidden as one', () => {
  const b = file('buildings/footprints.bin.gz'), raw = b[0] === 0x1f ? new Uint8Array(gunzipSync(b)) : new Uint8Array(b);
  const ids = binHouses(parseFootprints(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
  assert.equal(ids.length, 1);
  assert.ok(LAYERS.some((l) => l.name === 'sagrave') && COLLIDERS.some((l) => l.name === 'sagrave'));
});

test('heaps lie on the ground, bins stand in it, all of it within 30,000 triangles', () => {
  let n = 0, high = 0;
  YARD.rows.forEach((r, j) => [...r].forEach((c, i) => {
    if (c === '.') return;
    const y = YARD.base + YARD.step * ABC.indexOf(c), g = ground(...at(YARD.u + i, YARD.v + j));
    n++; high = Math.max(high, y - g);
    const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => (YARD.rows[j + b]?.[i + a] ?? '.') === '.');
    if (!rim) assert.ok(y > g - 0.5, `heap under the ground at ${i}, ${j}`);
  }));
  assert.ok(n > 1800 && high > 5 && high < 8, `${n} corners, ${high.toFixed(1)} m high`);
  const t = Object.values(model).map((k) => k.triangles);
  assert.ok(t.reduce((a, b) => a + b) < 30000, `${t}`);
  for (const k of Object.values(model)) for (const p of Object.values(k.parts)) assert.ok(p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite));
  let top = 0; const { pos } = model.whole.parts.concrete; for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i]);
  assert.ok(Math.abs(top - BINS.top) < 0.01);
});

/** Does a wall cross the way from a to b at a rider's height? */
const shut = (ax, az, bx, bz, ids = null) => world.walls.some((w) => {
  if (ids && !ids(w.id)) return false;
  const o = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px)), y = ground(ax, az) + 0.6;
  return w.yMin < y && w.yMax > y && o(ax, az, bx, bz, w.x0, w.z0) * o(ax, az, bx, bz, w.x1, w.z1) <= 0 && o(w.x0, w.z0, w.x1, w.z1, ax, az) * o(w.x0, w.z0, w.x1, w.z1, bx, bz) <= 0;
});

test('nobody rides into the yard, and nobody is caught beside it', () => {
  // the walls near by, then a flood over a 1 m grid from the middle of the yard
  const all = world.walls; world.walls = all.filter((w) => { const [u, v] = uv((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2); return u > -25 && u < LONG + 25 && v > -20 && v < 75; });
  try {
    const seen = new Set(['30,30']), todo = [[30, 30]];
    while (todo.length) {
      const [u, v] = todo.pop();
      assert.ok(u > -1 && u < LONG + 1 && v > -1 && v < FENCE_V + 1, `a way out of the yard at u ${u}, v ${v}`);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${u + a},${v + b}`; if (!seen.has(k) && !shut(...at(u, v), ...at(u + a, v + b))) { seen.add(k); todo.push([u + a, v + b]); } }
    }
    assert.ok(seen.size > 6000, `${seen.size} m2 of yard`);
    for (const v of [51, -3]) for (let u = 2; u < LONG - 4; u += 1) assert.ok(!shut(...at(u, v), ...at(u + 1, v), (id) => String(id).startsWith('sagrave')), `path shut at u ${u}, v ${v}`);
  } finally { world.walls = all; }
});

test('boats on land stand clear of the ways and of each other', () => {
  const ways = JSON.parse(file('roads/roads.json')).ways, B = ashore();
  for (const b of B) {
    assert.ok(ground(b.x, b.z) > 372.4, `boat in the lake at ${b.x}, ${b.z}`);
    for (const w of ways) for (let i = 2; i < w.pts.length; i += 2) {
      const [ax, az, bx, bz] = w.pts.slice(i - 2, i + 2); if (Math.min(Math.abs(ax - b.x), Math.abs(bx - b.x)) > 60) continue;
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((b.x - ax) * ex + (b.z - az) * ez) / (ex * ex + ez * ez || 1)));
      const d = Math.hypot(b.x - ax - t * ex, b.z - az - t * ez);
      assert.ok(d > 1.6 || w.tunnel || (w.layer ?? 0) < 0 || w.id === 108521163, `boat at ${b.x}, ${b.z} on ${w.name ?? w.id}: ${d.toFixed(1)} m`);
    }
  }
  B.forEach((b, i) => B.slice(i + 1).forEach((c) => assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > 1.4, `${b.x}, ${b.z} and ${c.x}, ${c.z}`)));
});

test('the ramp to the Parking du Port d\'Ouchy lies free between its walls, the promenade with the kebab bar stands over the square', () => {
  // laser of 2025: the middle of the ramp, the square beside it, the promenade above
  for (const [x, z, y, off] of [[-856, 656, 374.2, 0.35], [-850, 661, 373.4, 0.35], [-847, 664.6, 372.8, 0.45], [-852.5, 668.5, 374.25, 0.35], [-838, 663, 375.2, 0.35], [-831, 661, 375.2, 0.35], [-830, 670, 374.2, 0.35], [-804, 670, 375.3, 0.35], [-808, 677, 374.2, 0.35]])
    assert.ok(Math.abs(ground(x, z) - y) < off, `${x}, ${z}: ${ground(x, z).toFixed(2)} m, laser ${y}`);
  for (const [a, b] of [[[-829, 663], [-829, 669]], [[-802, 673], [-803.5, 678.5]], [[-849.5, 663], [-852.5, 667.5]], [[-838, 663], [-846, 666]]]) assert.ok(shut(...a, ...b) && shut(...b, ...a), `no wall or railing between ${a} and ${b}`);
  for (const [a, b] of [[[-783.1, 683.4], [-784, 687.2]]]) assert.ok(!shut(...a, ...b), `steps shut at ${a}`);
});

test('six lamp masts at the park and ride, signs at its three drives and before the ramp, none on a bay or on a drive', () => {
  assert.equal(LAMPS.length, 6);
  const ways = JSON.parse(file('roads/roads.json')).ways.filter((w) => w.kind === 'service');
  for (const [u, v] of [...LAMPS, ...SIGNS]) {
    const [x, z] = pr(u, v);
    for (const w of ways) for (let i = 2; i < w.pts.length; i += 2) {
      const [ax, az, bx, bz] = w.pts.slice(i - 2, i + 2), ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      const d = Math.hypot(x - ax - t * ex, z - az - t * ez); assert.ok(d > 2.4, `u ${u}, v ${v}: ${d.toFixed(1)} m from the drive ${w.id}`);
    }
    const top = model.whole.parts.paint.pos.concat(model.fine.parts.paint.pos), y = ground(x, z); let h = 0;
    for (let i = 0; i < top.length; i += 3) if (Math.hypot(top[i] - x, top[i + 2] - z) < 0.6) h = Math.max(h, top[i + 1] - y);
    assert.ok(h > 2.5, `nothing stands at u ${u}, v ${v}`);
  }
});

test('the footpath beside the kebab bar leads down its ramp to the square with the boats (OSM 956063200)', () => {
  const line = [[-826.9, 661.8], [-827.6, 663.3], [-845.2, 681.1]], P = [line[0]];
  for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 1; k <= n; k++) P.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  P.forEach((q, i) => {
    if (!i) return;
    const o = P[i - 1], h = ground(...o), g = ground(...q);
    assert.ok(!shut(...o, ...q), `path shut at ${q.map((v) => v.toFixed(1))}`);
    assert.ok(g < h + 0.06 && g > h - 0.22, `step from ${h.toFixed(2)} to ${g.toFixed(2)} m at ${q.map((v) => v.toFixed(1))}`);
  });
  assert.ok(ground(...P[0]) > 375.1 && ground(...P.at(-1)) < 374.2);
  for (const [a, b] of [[[-832, 670.6], [-834.4, 668.2]], [[-830, 669], [-832, 667]]]) assert.ok(shut(...a, ...b), `no wall between the square and the ramp at ${a}`);
});
