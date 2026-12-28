// Scooters and motorbikes in their parking places (pipeline/traffic/motos.mjs, src/world/traffic/motos.js, moto-models.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MOTOS, MOTO_TRIANGLES, motoMesh } from '../src/world/traffic/moto-models.js';
import { MOTOS_FILE, MOTO_FAR, GROUP, MOTO_SOLID, parseMotos, motoBox, motoPose, motoVersions, motoGroups, addMotoColliders } from '../src/world/traffic/motos.js';
import { segRectDistance, parseNetwork } from '../src/world/traffic/format.js';
import { boxGap, PROP_R, MOVING_HALF, BUS_HALF } from '../src/world/traffic/placement.js';
import { buildLanes } from '../src/world/traffic/sim.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { loadPlacementEnv, readJSON } from '../pipeline/traffic/placement-env.mjs';
import { carBoxes, houseDoors } from '../pipeline/traffic/motos.mjs';

const file = new URL(`../public/data/${MOTOS_FILE}`, import.meta.url);
const text = fs.readFileSync(file), LIST = parseMotos(JSON.parse(text)), env = await loadPlacementEnv();
const at = (x, z) => env.heightfield.getHeight(x, z);
const dist = (a, b, c, d, m) => segRectDistance(a, b, c, d, m.x, m.z, m.h, m.hl, m.hw);
const BOXES = LIST.map((m) => motoBox(m));
/** how many boxes come closer than `clear` to a line [x, z, …] */
const touched = (pts, clear) => {
  let n = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) for (const b of BOXES) {
    const [x0, z0, x1, z1] = pts.slice(i, i + 4), r = clear + 1.3;
    if (b.x < Math.min(x0, x1) - r || b.x > Math.max(x0, x1) + r || b.z < Math.min(z0, z1) - r || b.z > Math.max(z0, z1) + r) continue;
    if (dist(x0, z0, x1, z1, b) < clear) n++;
  }
  return n;
};

test('motos: at least 900 stand in Lausanne, of every kind, in a small file', () => {
  assert.ok(LIST.length >= 900, `${LIST.length}`);
  assert.ok(zlib.gzipSync(text).length < 60000);
  MOTOS.forEach((T, k) => assert.ok(LIST.filter((m) => m.kind === k).length > 15, T.name));
  assert.ok(new Set(LIST.map((m) => m.colour)).size >= 8, 'paints');
});

test('motos: none on a driving lane, a zebra, stairs or the line of a footway', () => {
  for (const l of buildLanes(parseNetwork(readJSON('public/data/traffic/network.json'))).lanes) assert.equal(touched(l.pts, l.bus ? BUS_HALF : MOVING_HALF), 0, 'a car would touch it');
  for (const w of env.roads.ways) {
    if (w.tunnel || w.indoor || w.area) continue;
    if (w.footway === 'crossing') assert.equal(touched(w.pts, 2), 0, `crossing ${w.id}`);
    else if (w.kind === 'steps' || w.steps) assert.equal(touched(w.pts, 0.8), 0, `stairs ${w.id}`);
    else if (['footway', 'path', 'pedestrian', 'cycleway'].includes(w.kind)) assert.equal(touched(w.pts, 0.25), 0, `footway ${w.id}`);
  }
});

test('motos: clear of parked cars, trees, posts, furniture, walls, houses and doors', () => {
  const cars = carBoxes(readJSON('public/data/traffic/parked.json')), bad = [];
  const doors = houseDoors();
  LIST.forEach((m, i) => {
    const b = BOXES[i], y = at(m.x, m.z);
    if (cars.some((c) => Math.abs(c.x - m.x) < 6 && Math.abs(c.z - m.z) < 6 && boxGap(c, b) < 0.3)) bad.push(['car', m.x, m.z]);
    for (const k of ['lamps', 'signals', 'peds', 'roadsigns', 'stops', 'bollards', 'benches']) for (const p of env.props[k] || []) if (Math.abs(p.x - m.x) < 4 && Math.abs(p.z - m.z) < 4 && dist(p.x, p.z, p.x, p.z, b) < PROP_R[k] + 0.29) bad.push([k, m.x, m.z]);
    for (const p of env.poles) if (Math.abs(p.x - m.x) < 4 && dist(p.x, p.z, p.x, p.z, b) < 0.3) bad.push(['pole', m.x, m.z]);
    for (const p of doors) if (Math.abs(p[0] - m.x) < 4 && Math.abs(p[2] - y) < 1.5 && dist(p[0], p[1], p[0], p[1], b) < 0.95) bad.push(['door', m.x, m.z]);
    env.obstacles.grid.near(m.x, m.z, 2, (o) => {
      if (o.yMax < y + 0.15 || o.yMin > y + 1) return;
      if (o.t === 'circle' ? dist(o.x, o.z, o.x, o.z, b) < o.r + 0.29 : o.t === 'wall' && dist(...o.s, b) < 0.05) bad.push([o.kind, m.x, m.z]);
    });
  });
  assert.deepEqual(bad.slice(0, 5), []);
  assert.equal(LIST.filter((m, i) => LIST.some((o, k) => k > i && Math.abs(o.x - m.x) < 2.5 && Math.abs(o.z - m.z) < 2.5 && boxGap({ ...BOXES[i], hw: 0.3 }, { ...BOXES[k], hw: 0.3 }) === 0)).length, 0, 'one in the other');
});

test('motos: both wheels stand on the ground, on less than 8 % across', () => {
  for (const m of LIST) {
    const T = MOTOS[m.kind], p = motoPose(m, at), s = Math.sin(m.heading), c = -Math.cos(m.heading);
    for (const f of [-1, 1]) {                                  // the foot of a wheel as drawn: turned by the pitch, leaning about its own line
      const w = (f * T.WB) / 2, y = p.y + w * Math.sin(p.pitch), g = at(m.x + s * w * Math.cos(p.pitch), m.z + c * w * Math.cos(p.pitch));
      assert.ok(Math.abs(y - g) < 0.03, `${m.x},${m.z}: ${(y - g).toFixed(3)}`);
    }
    const across = [-1, 1].reduce((a, f) => a + at(m.x + s * f * T.WB / 2 - c * 0.35, m.z + c * f * T.WB / 2 + s * 0.35) - at(m.x + s * f * T.WB / 2 + c * 0.35, m.z + c * f * T.WB / 2 - s * 0.35), 0) / 1.4;
    assert.ok(Math.abs(across) < 0.085, `${m.x},${m.z}: ${across.toFixed(3)} across`);
  }
});

test('motos: models within their triangles, wheels round and on the ground, faces outwards', () => {
  MOTOS.forEach((T, k) => {
    MOTO_TRIANGLES.forEach((most, lod) => {
      const g = motoMesh(k, lod).build(), n = g.index.length / 3, ys = g.position.filter((_, i) => i % 3 === 1), zs = g.position.filter((_, i) => i % 3 === 2);
      assert.ok(n > most * 0.5 && n <= most, `${T.name} ${lod}: ${n} triangles`);
      assert.ok(Math.abs(Math.min(...ys)) < 0.01 && Math.max(...ys) > 0.95 && Math.max(...ys) < 1.5, `${T.name} ${lod}: height`);
      assert.ok(Math.max(...zs) - Math.min(...zs) < T.L + 0.1 && Math.max(...zs) - Math.min(...zs) > T.L - 0.35, `${T.name} ${lod}: length`);
      let vol = 0;                                               // a closed body the right way round encloses a positive volume
      for (let i = 0; i < g.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => g.position.subarray(3 * g.index[i + j], 3 * g.index[i + j] + 3)); vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
      assert.ok(vol > 0.05, `${T.name} ${lod}: ${vol.toFixed(3)} m³`);
    });
    const g = motoMesh(k, 0).build(), R = []; // the rear tyre: its edge is a circle of the right radius
    for (let i = 0; i < g.position.length; i += 3) { const r = Math.hypot(g.position[i + 1] - T.R, g.position[i + 2] - T.WB / 2); if (Math.abs(r - T.R) < 0.001) R.push(Math.atan2(g.position[i + 1] - T.R, g.position[i + 2] - T.WB / 2)); }
    assert.ok(new Set(R.map((a) => a.toFixed(2))).size >= 16, `${T.name}: round`);
  });
});

test('motos: less than 70,000 triangles wherever one stands', () => {
  const tris = MOTOS.map((_, k) => [0, 1, 2].map((l) => motoMesh(k, l).idx.length / 3)), list = LIST.map((m) => ({ ...m, y: at(m.x, m.z) }));
  let most = 0;
  for (const c of list) {
    const v = motoVersions(list, c.x, c.y + 1.6, c.z);
    most = Math.max(most, list.reduce((n, m, i) => n + (v[i] < 3 ? tris[m.kind][v[i]] : 0), 0));
  }
  assert.ok(most > 10000 && most < 70000, `${most}`);
  assert.deepEqual([...motoVersions([{ x: 5, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }, { x: 200, y: 0, z: 0 }, { x: MOTO_FAR + 1, y: 0, z: 0 }], 0, 0, 0)], [0, 1, 2, 3]);
});

test('motos: a row stops the rider, who passes beside it and between two rows', () => {
  const row = (z, n, r) => Array.from({ length: n }, (_, i) => ({ x: i, z, heading: 0, kind: 3, colour: 0, row: r }));
  const groups = motoGroups([...row(0, 8, 0), ...row(6, 3, 1)]);
  assert.deepEqual(groups.map((g) => g.list.length), [GROUP, 2, 3]);
  const w = new CollisionWorld(null);
  addMotoColliders(w, [...row(0, 8, 0), ...row(6, 3, 1)], { getHeight: () => 400 });
  const hit = (x, z, y = 400) => { const r = w.collide(x, z, 0.35, y); return !!r && (r.hit ?? Math.hypot((r.x ?? x) - x, (r.z ?? z) - z) > 1e-6); };
  assert.ok(hit(3, 1.2), 'against the row'); assert.ok(hit(5.5, 0.9), 'no way through where two groups meet');
  assert.ok(!hit(3, 3), 'between the rows'); assert.ok(!hit(-1.2, 0), 'beside it'); assert.ok(!hit(3, 1.2, 400 + MOTO_SOLID + 0.2), 'over it');
  const flat = { getHeight: () => 400, lakeLevel: 372 }, street = new CollisionWorld(flat);
  addMotoColliders(street, [...row(0, 8, 0), ...row(6, 3, 1)], flat);
  const ride = (x) => { const s = createBikeState({ x, z: -12, heading: Math.PI }, street); s.speed = 5; for (let t = 0; t < 5; t += STEP) stepBike(s, { throttle: 1, steer: 0 }, STEP, street); return s; };
  const into = ride(2.5), past = ride(9.5);
  assert.ok(into.z < -1.4 && into.hits >= 1 && into.lastHit.id === 'moto', `stands at ${into.z.toFixed(1)}`);
  assert.ok(past.z > 8 && past.hits === 0, `rode by to ${past.z.toFixed(1)}`);
  // the real ones: solid in the middle of every fifth
  const real = new CollisionWorld(env.heightfield);
  assert.ok(addMotoColliders(real, LIST, env.heightfield) > 150);
  for (let i = 0; i < LIST.length; i += 5) assert.ok(real.insideSolid(LIST[i].x, LIST[i].z, at(LIST[i].x, LIST[i].z)), `${LIST[i].x},${LIST[i].z}`);
});
