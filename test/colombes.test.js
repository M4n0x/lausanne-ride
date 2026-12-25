// Sentier des Colombes (w19): an open roof over stairs and a platform, not a house; one walks from the pavement to the path above.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders as houses } from '../src/world/buildings/colliders.js';
import { registerColliders as walls } from '../src/world/walls/colliders.js';
import { assets } from '../src/core/assets.js';
import { buildColombes, colombesColliders, colombesCeiling, roofAt, COLOMBES, P, Q } from '../src/world/heroes/colombes.js';

const hf = await Heightfield.load();
const plan = JSON.parse(fs.readFileSync(new URL('../pipeline/heroes/colombes.json', import.meta.url), 'utf8'));

async function world() {
  const w = new CollisionWorld(hf);
  await houses(w, { assets, heightfield: hf });
  await walls(w, { assets, heightfield: hf });
  colombesColliders(w);
  return w;
}
/** Walks a line in steps of 5 cm; returns the heights, fails at a wall or a step over 0.4 m. */
function walk(w, line, y) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
    for (let k = 0; k <= n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, g = w.groundAt(x, z, y + 0.05);
      assert.ok(Math.abs(g.y - y) < 0.4, `step of ${(g.y - y).toFixed(2)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      y = g.y;
      const c = w.collide(x, z, 0.4, y);
      assert.ok(!c.hit, `${c.id} in the way at ${x.toFixed(2)}, ${z.toFixed(2)} (y ${y.toFixed(2)})`);
      const r = roofAt(x, z);
      assert.ok(r === null || r - y > 2.0, `the roof is ${(r - y).toFixed(2)} m over the way at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  return y;
}

test('colombes: from the pavement over both stairs to the platform, and on to the path above', async () => {
  const w = await world();
  const north = walk(w, [Q(-3.2, -0.2), Q(7.6, -0.2), P(1.5, -3)], 514.1);
  assert.ok(Math.abs(north - COLOMBES.floor) < 0.02);
  const south = walk(w, [P(12.95, 2.0), P(12.95, -2.65), P(4.4, -2.65), P(2.5, -3)], 514.1);
  assert.ok(Math.abs(south - COLOMBES.floor) < 0.02);
  const top = walk(w, [P(2.5, -4.6), P(-6.5, -4.6)], COLOMBES.floor);
  assert.ok(Math.abs(top - COLOMBES.path) < 0.15, `the path at ${top}`);
});

test('colombes: the ways of the map have the levels of the model', async () => {
  const w = await world(), { ways } = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url), 'utf8'));
  for (const id of COLOMBES.ways) {
    const way = ways.find((q) => q.id === id), own = plan.ways[id];
    assert.deepEqual(way.ys.map((y) => +y.toFixed(2)), own.map((q) => q[2]), `way ${id}`);
    for (let i = 0; i < own.length; i++) { const g = w.groundAt(own[i][0], own[i][1], own[i][2] + 0.3); assert.ok(Math.abs(g.y - own[i][2]) < 0.35, `way ${id}, point ${i}: ${g.y.toFixed(2)}`); }
  }
});

test('colombes: a roof on posts as measured, no house', () => {
  const B = buildColombes((x, z) => hf.getHeight(x, z));
  assert.ok(B.triangles > 3000 && B.triangles < 9000, `${B.triangles} triangles`);
  // laser: ridge of the hip, eaves over the street, the wings that go down with the stairs
  assert.ok(Math.abs(roofAt(19.9, -957.5) - 524.4) < 0.4, `ridge ${roofAt(19.9, -957.5)}`);
  assert.ok(Math.abs(roofAt(...P(4, 0.8)) - 521.0) < 0.15);
  assert.ok(roofAt(...Q(7, 0)) - roofAt(...Q(0, 0)) > 2.5);
  assert.equal(colombesCeiling(...P(4, 3)), null);
  const bytes = JSON.stringify(Object.keys(B.parts));
  for (const part of ['ashlar', 'tiles', 'wood', 'water']) assert.ok(bytes.includes(part), part);
});
