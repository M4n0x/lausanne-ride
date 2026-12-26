// Below the station (w19, reports 97 and 98): the shops of the Boulevard de Grancy 4, the Terrasse Alfred-Stucky.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { COLLIDERS } from '../src/world/layers.js';
import { parseWalls } from '../src/world/walls/format.js';
import { buildGrancy, EDGE, HOUSE, LIFTS, DECK, FRONT, at } from '../src/world/heroes/grancy.js';

const [hf, wallData] = await Promise.all([Heightfield.load(), assets.loadJSON('walls/walls.json.gz')]);
const walls = parseWalls(wallData), world = new CollisionWorld(hf);
for (const c of COLLIDERS) if (['walls', 'heroes', 'buildings', 'metro', 'underpass', 'stairs'].includes(c.name)) await (await c.load()).registerColliders(world, { assets, heightfield: hf });
const inFront = (x, z) => [(x + 224) * 0.97815885 + (z + 114.8) * 0.20785876, (x + 224) * 0.20785876 - (z + 114.8) * 0.97815885];

test('Boulevard de Grancy 4: a row of shop fronts stands before the wall, under an edge that reaches over the pavement', () => {
  const B = buildGrancy(), P = B.parts.glass.pos;
  assert.ok(B.triangles < 4500, `${B.triangles} triangles`);
  const seen = new Set();
  for (let i = 0; i < P.length; i += 3) { const [u, v] = inFront(P[i], P[i + 2]); if (v > 0.5 && v < 1.2 && P[i + 1] < 438.5 && P[i + 1] > 434) seen.add(Math.floor(u / 4)); }
  for (const u of [2, 6, 10, 14, 18, 22, 26, 40, 44, 48, 52, 62]) assert.ok(seen.has(Math.floor(u / 4)), `no window at ${u} m`);
  for (const w of walls) if (String(w.id).startsWith('grancy')) for (const { x, z } of w.pts) { const [u, v] = inFront(x, z); if (u > 1 && u < 66.05) assert.ok(v > FRONT - 0.02, `the wall behind stands in the windows at ${u.toFixed(1)} m (${v.toFixed(2)})`); }
  // nobody walks through the glass, and there is room under the edge
  for (const u of [4, 20, 45, 63]) {
    const p = at(u, 0.4), y = hf.getHeight(...p);
    assert.ok(y < 435.3, `pavement at ${u} m: ${y.toFixed(1)}`);
    for (const e of EDGE) if (u > e[0] && u < e[1]) assert.ok(e[6] - y > 3, 'head room');
  }
  for (let u = 0.5; u < 66; u += 0.5) if (u < 29.5 || u > 40) { const p = at(u, 0.1), c = world.collide(...p, 0.35, hf.getHeight(...p), {}); assert.ok(!c.hit, `something in the way on the pavement at ${u} m: ${c.id}`); }
  for (const u of [4, 20, 36, 50, 62]) assert.ok(hf.getHeight(...at(u, 4)) > 438.6, `terrace at ${u} m: ${hf.getHeight(...at(u, 4)).toFixed(1)}`);
});

test('Boulevard de Grancy 4: the stair leads over a landing onto the terrace, there is no hole at its head', () => {
  for (const [x, z] of [[-194.6, -109.4], [-195.6, -109.6], [-195, -108.7], [-194.4, -110.4], [-193.6, -110.6], [-195.2, -111.5]]) { const y = world.groundAt(x, z, 440).y; assert.ok(Math.abs(y - 439.07) < 0.15, `${y.toFixed(2)} at ${x}, ${z}, laser 438.97 to 439.08`); }
  const way = [[-186.6, -105.6], [-187, -107.6], [-190.4, -108.43], [-194.6, -109.35], [-195.2, -112.5]]; let y = 435;
  for (let k = 0; k + 1 < way.length; k++) for (let f = 0; f <= 1; f += 0.04) {
    const x = way[k][0] + (way[k + 1][0] - way[k][0]) * f, z = way[k][1] + (way[k + 1][1] - way[k][1]) * f, g = world.groundAt(x, z, y + 0.6).y, c = world.collide(x, z, 0.3, g, {});
    assert.ok(Math.abs(g - y) < 0.45, `a step of ${(g - y).toFixed(2)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`); assert.ok(!c.hit, `something in the way at ${x.toFixed(1)}, ${z.toFixed(1)}: ${c.id}`); y = g;
  }
  assert.ok(y > 438.9, `up at ${y.toFixed(2)}`);
});

test('Terrasse Alfred-Stucky: level, with its brick house and the two lift houses, and an edge down to the lane', () => {
  for (const [x, z] of [[-392, -121], [-385, -119], [-379, -118]]) assert.ok(Math.abs(hf.getHeight(x, z) - DECK) < 0.3, `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
  assert.ok(walls.some((w) => String(w.id).startsWith('stucky') && w.rail), 'a railing along the edge');
  assert.ok(HOUSE.eave > DECK + 4 && LIFTS.every((l) => l.top - DECK > 4 && l.top - DECK < 5));
});
