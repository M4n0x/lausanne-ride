// Houses one can ride through (tools/ride-through.mjs): each wall and each post of the houses that is drawn in the height of a rider stops one. The colliders of the houses are
// rings round their outlines; what has none (a pavilion on an underground car park, the posts of a canopy) or stands out of it is closed by pipeline/buildings/holds.mjs.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/collision.js';
import { loadWorld } from '../src/robot/load-world.js';
import { holes, lowWalls, metres, replaced, stops } from '../tools/ride-through.mjs';
import { FREE, deckAt, onWay, passable, ways } from '../pipeline/buildings/holds.mjs';

const { world, heightfield: hf, roads } = await loadWorld(), WAY = 3; // m of drawn wall that would close a way today, or stand on a bridge: there the way stays free; may only become less

test('holds: every wall of a house that is drawn in the height of a rider stops one', async () => {
  const list = holes(await lowWalls((x, z) => hf.getHeight(x, z)), world, await replaced(hf)), on = onWay(ways(roads)), open = list.map((h) => ({ ...h, at: h.at.filter((p) => !on(p)) })).filter((h) => h.at.length);
  const sum = (l) => l.reduce((s, h) => s + metres(h), 0), worst = [...open].sort((a, b) => metres(b) - metres(a)).slice(0, 5).map((h) => `house ${h.id} ${metres(h).toFixed(1)} m at ${h.at[0][0].toFixed(1)}, ${h.at[0][1].toFixed(1)}`).join('; ');
  assert.ok(sum(open) < 1, `one rides through ${sum(open).toFixed(0)} m of ${open.length} walls: ${worst}`);
  assert.ok(sum(list) <= WAY, `${sum(list).toFixed(0)} m of drawn wall stand across ways`);
});

test('holds: the pavilion on the underground car park of Montbenon and the posts of a canopy are solid, the ground before them is free', () => {
  const at = (x, z) => world.collide(x, z, 0.3, hf.getHeight(x, z), {}).hit;
  /** m a rider gets from a to b before something stops him */
  const ride = ([x, z], [p, q]) => { const l = Math.hypot(p - x, q - z); for (let s = 0; s <= l; s += 0.1) if (at(x + ((p - x) * s) / l, z + ((q - z) * s) / l)) return s; return Infinity; };
  for (const [what, x, z, n] of [['its south front', -529.4, -586.05, [-0.31, 0.95]], ['its east front', -515.5, -591.1, [0.95, 0.31]], ['a post, from the south', -57.97, -1126.97, [-0.42, 0.91]], ['a post, from the north', -57.97, -1126.97, [0.42, -0.91]]]) {
    const m = ride([x + n[0] * 2, z + n[1] * 2], [x - n[0], z - n[1]]); assert.ok(m > 1.3 && m < 2.1, `${what}: a rider is stopped after ${m} m of 2`);
  }
});

test('holds: the measure itself: a wall without a collider is a hole, one with a ring round it is none, and nobody stands inside a house', () => {
  const at = [0, 1, 2, 3].map((k) => [2 + k * 0.5, 10, 0, -1, 3, 0.25]), wall = [{ id: 1, d: [1, 0], n: [0, 1], at }], W = () => new CollisionWorld({ getHeight: () => 0, lakeLevel: -9 }), box = [0, 0, 10, 0, 10, 10, 0, 10];
  const none = W(); assert.equal(holes(wall, none).length, 1); assert.equal(metres(holes(wall, none)[0]), 2); assert.equal(holes(wall, none, () => true).length, 0, 'a wall a model has replaced');
  const ring = W(); ring.addPolygon(box, { yMin: -1, yMax: 5, id: 'building:1' }); assert.equal(holes(wall, ring).length, 0);
  const back = W(); back.addPolygon([0, 0, 10, 0, 10, 8.6, 0, 8.6], { yMin: -1, yMax: 5 }); assert.equal(holes(wall, back).length, 1, 'the ring stands 1.4 m behind the wall');
  assert.equal(stops(ring, [5, 5, 0], [0, 1]), null, 'a wall in the middle of the house');
  const low = W(); low.addWall(0, 10, 10, 10, { yMin: -1, yMax: 0.1 }); assert.equal(holes(wall, low).length, 1, 'a kerb holds nobody');
});

// (w31) The middle of a way used to stay free whatever stood there. The laser of 2025 has nearly all those walls: fronts right beside the line of a way, posts of a canopy, a step of 1 m at the end of a lane.
test('holds: a front beside the line of a way, a post on a platform and the wall at the end of a lane are solid too, and the way goes on past them', () => {
  const hit = (x, z) => world.collide(x, z, 0.3, hf.getHeight(x, z), {}).hit;
  for (const [what, x, z] of [['depot front beside the lane', 389.02, -1302.85], ['post on the platform at Saint-François', -45.18, -573.28], ['the step at the end of the lane at house 465', -445.44, -1220.97], ['terrace beside the plaza', -310.24, -1160.14]]) assert.ok(hit(x, z), `${what}: nothing stops a rider`);
  const g = (x, z) => hf.getHeight(x, z); for (const [what, a, b] of [['lane between the depots', [393.2, -1306.9], [386.6, -1301.4]], ['platform', [-48.5, -573.9], [-42, -572.7]], ['plaza', [-307.5, -1164.8], [-313.2, -1158.2]]]) assert.ok(passable(world, g, a, b), `${what}: closed`);
});

test('holds: is a way closed? a wall right across it, with and without a gap', () => {
  const W = () => new CollisionWorld({ getHeight: () => 0, lakeLevel: -9 }), g = () => 0, side = (w) => { for (const x of [-2, 2]) w.addWall(x, -9, x, 9, { yMin: 0, yMax: 3 }); return w; };
  const open = side(W()); assert.ok(passable(open, g, [0, -3], [0, 3])); const shut = side(W()); shut.addWall(-2, 0, 2, 0, { yMin: 0, yMax: 3 }); assert.ok(!passable(shut, g, [0, -3], [0, 3]));
  const gap = side(W()); gap.addWall(-2, 0, 1, 0, { yMin: 0, yMax: 3 }); assert.ok(passable(gap, g, [0, -3], [0, 3]), 'a gap of 1 m'); assert.ok(FREE > 1);
});

test('holds: the foot of a ramp is a way like any other, further up its deck is a bridge', () => {
  const w = { pts: [0, 0, 10, 0, 10, 10], ys: [5, 7, 7] }; assert.equal(deckAt(w, [0, 1]), 5); assert.equal(deckAt(w, [5, -0.5]), 6); assert.equal(deckAt(w, [11, 5]), 7);
});
