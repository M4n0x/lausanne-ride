import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide, stands, RIDE } from '../src/world/ride.js';
import { STORAGE_KEY as STORIES } from '../src/world/landmarks/logic.js';
import { forgetRide } from '../src/world/forget.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, respawnBike } from '../src/physics/bike-physics.js';

function shelf(first = {}) {
  const kept = new Map(Object.entries(first)); let writes = 0;
  return { kept, writes: () => writes, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { writes++; kept.set(k, v); }, removeItem: (k) => kept.delete(k) };
}
/** Rides s seconds along x; the physics leaves a safe spot now and then. */
function go(ride, s, { from = 0, speed = 5, held = false } = {}) {
  let x = from;
  for (let i = 0; i < s * 10; i++) { x += speed * 0.1; ride.update(0.1, { speed, safe: [{ x: 1, y: 2, z: 3, heading: 0 }, { x, y: 400, z: 7, heading: 1.5, t: 9 }] }, held); }
  return x;
}

test('a ride is remembered where it was, and goes on there', () => {
  const s = shelf(), ride = createRide({ storage: s });
  assert.deepEqual([ride.begun, ride.at, ride.greeted], [false, null, []]);
  const x = go(ride, 10), next = createRide({ storage: s });
  assert.equal(next.begun, true); assert.ok(Math.abs(next.at.x - x) <= 6, `${next.at.x} ${x}`);
  assert.deepEqual([next.at.y, next.at.z, next.at.heading], [400, 7, 1.5]);
  assert.ok(s.writes() <= 11, 'about once a second'); const n = s.writes(); go(ride, 30, { from: next.at.x, speed: 0 }); assert.ok(s.writes() <= n + 1, 'standing still writes nothing');
  assert.equal(ride.begun, false, 'this one began as a first ride');
});

test('it begins with the first metres or with the bell, not while the bike waits', () => {
  let s = shelf(), ride = createRide({ storage: s });
  go(ride, 5, { speed: 0 }); assert.equal(s.kept.has(RIDE), false, 'looked at the start, and left');
  ride.rang(); go(ride, 2, { speed: 0, held: true }); assert.equal(s.kept.has(RIDE), false, 'rang too early');
  go(ride, 2, { speed: 0 }); assert.equal(createRide({ storage: s }).begun, true, 'rang');
  s = shelf(); ride = createRide({ storage: s, keep: false }); go(ride, 5); assert.equal(s.writes(), 0, 'a tool rides');
  s = shelf({ [RIDE]: '{"x":1,"y":2,"z":3,"heading":0}' }); assert.ok(createRide({ storage: s }).at); assert.equal(createRide({ storage: s, keep: false }).at, null);
});

test('stories found before places were remembered: the ride goes on, from the start', () => {
  const ride = createRide({ storage: shelf({ [STORIES]: '["gare"]' }) });
  assert.deepEqual([ride.begun, ride.at], [true, null]);
  assert.equal(createRide({ storage: shelf({ [STORIES]: '[]' }) }).begun, false);
});

test('her greetings are remembered, the latest last; a new ride forgets everything', () => {
  const s = shelf(); let ride = createRide({ storage: s }); go(ride, 3);
  ride = createRide({ storage: s }); ride.greet('a'); ride.greet('b'); ride.greet('a');
  ride = createRide({ storage: s }); assert.deepEqual(ride.greeted, ['b', 'a']); assert.ok(ride.at, 'and the place is still there');
  forgetRide(s); assert.equal(createRide({ storage: s }).begun, false);
});

test('blocked or broken storage: a first ride', () => {
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  for (const storage of [null, blocked, shelf({ [RIDE]: '{' }), shelf({ [RIDE]: 'null' })]) { const ride = createRide({ storage }); assert.equal(ride.begun, false); go(ride, 3); ride.greet('a'); }
  assert.equal(createRide({ storage: shelf({ [RIDE]: '{"x":"1","y":2,"z":null,"greeted":7}' }) }).at, null);
});

const flat = (h) => new CollisionWorld({ getHeight: () => h, lakeLevel: 372.13 });
test('the place is still one to stand on', () => {
  const c = flat(400); c.addPolygon([[10, 10], [20, 10], [20, 20], [10, 20]], { yMin: 395, yMax: 420 });
  assert.equal(stands(c, { x: 0, y: 400.6, z: 0 }), true, 'the ground was built again, a little lower');
  assert.equal(stands(c, { x: 0, y: 420, z: 0 }), false, 'what it stood on is gone');
  assert.equal(stands(c, { x: 15, y: 400, z: 15 }), false, 'a house stands there now');
  assert.equal(stands(flat(300), { x: 0, y: 300, z: 0 }), false, 'water');
});

test('under a bridge one comes back under the bridge', () => {
  const world = { groundAt: (x, z, y, out = {}) => Object.assign(out, y + 0.5 >= 410 ? { y: 410, kind: 'deck', onDeck: true, id: 'b' } : { y: 400, kind: 'terrain', onDeck: false, id: null }) };
  assert.equal(createBikeState({ x: 0, z: 0 }, world).y, 410);
  const s = createBikeState({ x: 0, y: 400.1, z: 0 }, world); assert.equal(s.y, 400);
  respawnBike(s, world, 'key'); assert.equal(s.y, 400, 'and R keeps them there'); respawnBike(s, world, 'key'); assert.equal(s.y, 400, 'every time');
});
