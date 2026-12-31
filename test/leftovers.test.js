// Houses with a front of their own: what is left of the surveyed house before, in and over them, and where a new wall is missing (tools/leftovers.mjs).
// The limits are what is left today; a new front, a moved ring or a new survey may only make them smaller. Run `node tools/leftovers.mjs` to see where. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partsById, triangleInRings } from '../src/world/buildings/hide.js';
import { leftovers, misses, rays, roofUnder } from '../tools/leftovers.mjs';

const MAX = { front: 83, opening: 1, roof: 7, small: 0, free: 0, hole: 37, air: 6 }; // m2; holes and walls in the air: m of outline
const PLACE = 46; // the largest single place (the two end walls of the Lausanne Palace, 5 to 9 cm before the edge of the new front)

test('houses with a front of their own: the surveyed house does not stand through them, no wall is missing', async () => {
  const { list, sum } = await leftovers();
  const worst = (k) => list.filter((q) => q.kind === k).slice(0, 4).map((q) => `${q.model} ${q.house} ${q.area} at ${q.x}, ${q.y}, ${q.z}`).join('; ');
  for (const [k, max] of Object.entries(MAX)) assert.ok(sum[k] <= max, `${k}: ${sum[k]} > ${max}: ${worst(k)}`);
  assert.ok(list[0].area <= PLACE, `largest place: ${list[0].kind} ${list[0].model} ${list[0].house} ${list[0].area}`);
});

test('a wall on the edge of a replaced part goes with the house behind it, the neighbour\'s wall that looks at it stays', () => {
  const ring = [0, 0, 10, 0, 10, 10, 0, 10];
  const wall = (z, n) => { const a = [2, 0, z], b = [8, 0, z], c = [8, 6, z]; return (n > 0 ? [a, b, c] : [a, c, b]).flat(); }; // looks to z = n
  assert.ok(triangleInRings(...wall(10.1, 1), [ring]), 'south wall of the part, 10 cm outside its ring');
  assert.ok(!triangleInRings(...wall(10.1, -1), [ring]), 'wall of the house to the south');
  assert.ok(!triangleInRings(...wall(10.6, 1), [ring]), 'a wall 0.6 m away is another one');
  assert.ok(!triangleInRings(2, 5, 10.1, 8, 5, 10.1, 5, 5, 10.4, [ring]), 'a roof beside the ring stays');
});

// ------------------------------------------------------------------ the measure itself, on small models
const quad = (a, b, c, d) => [a, b, c, a, c, d].flat(); // corners anticlockwise, seen from the side it looks to
const model = (...q) => rays([{ key: 'm', tri: Float32Array.from(q.flat()) }]);
const none = model(quad([90, 0, 90], [91, 0, 90], [91, 1, 90], [90, 1, 90])), SOUTH = [0, 0, 1];
const wall = (z, y0, y1) => quad([-10, y0, z], [10, y0, z], [10, y1, z], [-10, y1, z]), lid = (y, z0, z1) => quad([-10, y, z1], [10, y, z1], [10, y, z0], [-10, y, z0]), under = (y, z0, z1) => quad([-10, y, z0], [10, y, z0], [10, y, z1], [-10, y, z1]);

test('leftovers: a look over the roof of a low part is no hole, a missing wall is one', () => {
  const R = model(wall(0, 0, 2.7));
  assert.deepEqual(misses(R, [], [0, 0, 0], SOUTH, 2.8), [], 'part 2.8 m high, its wall is there');
  assert.deepEqual(misses(R, [], [0, 0, 0], SOUTH, 9), [3], 'the house was 9 m high, its wall ends at 2.7 m');
  assert.deepEqual(misses(none, [], [0, 0, 0], SOUTH, 2.8), [0.3, 1.2], 'no wall at all');
});

test('leftovers: in a new hall one stands on its floor; a wall another layer draws counts', () => {
  const hall = [wall(0, 1.6, 6), lid(1.6, 0, 8), under(6, 0, 8)];
  assert.deepEqual(misses(model(...hall), [], [0, 0, 0], SOUTH, 9), [], 'wall from the floor of the hall up, 1.6 m over the ground');
  assert.deepEqual(misses(model(hall[0], hall[2]), [], [0, 0, 0], SOUTH, 9), [0.3, 1.2], 'the same wall without the floor hangs in the air');
  assert.deepEqual(misses(model(hall[0], hall[1]), [], [0, 0, 0], SOUTH, 9), [0.3, 1.2], 'a terrace in the open is no room');
  assert.deepEqual(misses(none, [model(wall(0, 0, 6))], [0, 0, 0], SOUTH, 9), []);
});

test('leftovers: a wall moved out to the very place the look begins at is no hole', () => {
  // (police headquarters, w27: the new front stands 1.5 m before the old outline; neither the look in nor the look out counted a wall within a centimetre)
  for (const z of [1.495, 1.5, 1.505]) assert.deepEqual(misses(model(wall(z, 0, 6)), [], [0, 0, 0], SOUTH, 9), [], `wall at ${z} m, the look begins at 1.5`);
});

test('leftovers: a ray meets what stands in the corner of a cell it crosses for a few centimetres only', () => {
  // (the triangles lie in a grid of 2 m over the plan; walked in steps of 0.7 m a ray left such corners out: two walls were counted as holes, w27)
  const d = [Math.SQRT1_2, 0, Math.SQRT1_2], post = model(quad([2.03, 0, 1.97], [2.07, 0, 1.93], [2.07, 3, 1.93], [2.03, 3, 1.97])); // the ray is in the cell 2...4, 0...2 from (2, 1.9) to (2.1, 2)
  const h = post.hit([0, 1, -0.1], d, 8.5); assert.ok(h && Math.abs(h.r - 2.05 * Math.SQRT2) < 0.01, JSON.stringify(h));
});

test('leftovers: a surveyed roof over a new ceiling stays, over a new roof it is one too many', () => {
  assert.equal(roofUnder(model(under(4, -5, 5)), [0, 4.8, 0], [0, 1, 0]), null);
  assert.ok(roofUnder(model(lid(4, -5, 5)), [0, 4.8, 0], [0, 1, 0]));
});

test('hidden parts marked `details` take balconies, awnings and doors only', () => {
  const ring = [0, 0, 1, 0, 1, 1], parts = [{ id: 5, ring, details: true }, { id: 6, ring }];
  assert.deepEqual([...partsById(parts).keys()], [6]); assert.deepEqual([...partsById(parts, true).keys()], [6]); assert.deepEqual([...partsById(parts, false, true).keys()], [5, 6]);
});
