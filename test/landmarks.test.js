import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/config.js';
import { loadJSON } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { createTracker, STORAGE_KEY } from '../src/world/landmarks/logic.js';
import { ZONE, LEVEL, inZone, inPicture } from '../src/world/landmarks/spot.js';
import { createSight } from '../src/world/sight.js';
import { dockLayout, RANGE } from '../src/world/docks/layout.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { loadWorld } from '../src/robot/load-world.js';

const data = await loadJSON('landmarks/landmarks.json');
const list = data.landmarks;

test('landmarks.json: schema, count, inside the core area', () => {
  assert.equal(data.version, 1);
  assert.ok(list.length >= 15 && list.length <= 30);
  assert.equal(new Set(list.map((l) => l.id)).size, list.length);
  const b = CONFIG.bounds;
  for (const l of list) {
    for (const k of ['id', 'name', 'blurb']) assert.ok(typeof l[k] === 'string' && l[k], `${l.id}.${k}`);
    for (const k of ['x', 'y', 'z', 'clear']) assert.ok(Number.isFinite(l[k]), `${l.id}.${k}`);
    assert.ok(l.anchor.length === 3 && l.anchor.every(Number.isFinite), `${l.id} anchor`);
    assert.ok(l.anchor[1] > l.y && Math.hypot(l.anchor[0] - l.x, l.anchor[2] - l.z) < 45, `${l.id} anchor placement`);
    assert.ok(!('radius' in l), `${l.id}: no more invisible circles`);
    for (const p of [l.post, l.look]) assert.ok(p?.length === 3 && p.every(Number.isFinite), `${l.id} post, look`);
    const away = Math.hypot(l.look[0] - l.post[0], l.look[2] - l.post[2]);
    assert.ok(away > ZONE + l.open && away < 110 && l.open > 0, `${l.id}: ${away.toFixed(0)} m to look`);
    assert.ok((l.look[1] - l.post[1] - 2) / away < 0.36, `${l.id}: in the picture without looking up`);
    assert.ok(l.x > b.xMin && l.x < b.xMax && l.z > b.zMin && l.z < b.zMax, `${l.id} bounds`);
  }
});

test('cathedral is where CONFIG says', () => {
  const c = list.find((l) => l.id === 'cathedrale');
  assert.ok(Math.hypot(c.x - CONFIG.places.cathedral.x, c.z - CONFIG.places.cathedral.z) <= 40);
});

test('y matches the heightfield', async () => {
  const hf = await Heightfield.load();
  for (const l of list) assert.ok(Math.abs(l.y - hf.getHeight(l.x, l.z)) < 0.05, `${l.id}: ${l.y}`);
});

test('posts: on the ground, on even ground, beside a street or path, clear of docks and of each other', async () => {
  const hf = await Heightfield.load(), { ways } = await loadJSON('roads/roads.json'), { docks } = await loadJSON('docks/docks.json');
  for (const l of list) {
    const [x, y, z] = l.post;
    assert.ok(Math.abs(y - hf.getHeight(x, z)) < 0.05, `${l.id}: ${y}`);
    const near = (r) => ways.some((w) => !w.tunnel && !w.indoor && !w.steps && w.pts.some((v, i) => { if (i % 2 || i + 3 >= w.pts.length) return false; const dx = w.pts[i + 2] - v, dz = w.pts[i + 3] - w.pts[i + 1], k = Math.max(0, Math.min(1, ((x - v) * dx + (z - w.pts[i + 1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - v - dx * k, z - w.pts[i + 1] - dz * k) <= r; }));
    assert.ok(near(25), `${l.id}: nobody rides there`);
    for (const d of docks) assert.ok(dockLayout(d).distance(x, z) > RANGE + ZONE, `${l.id}: the key E at the dock ${d.id}`);
    for (const o of list) assert.ok(o === l || Math.hypot(o.post[0] - x, o.post[2] - z) > 25, `${l.id}, ${o.id}`);
  }
});

test('no ring runs into a wall or a house: a rider gets round the post (report 149: two fifths of the ring at the Tribunal fédéral lay behind the wall)', async () => {
  const hf = await Heightfield.load(), w = await loadWorld(), world = w.world ?? w, shut = (x, y, z) => {
    let n = 0;
    for (let k = 0; k < 72; k++) {
      const a = k / 72 * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a);
      for (let r = 0.9; r <= ZONE; r += 0.2) { const c = world.collide(x + dx * r, z + dz * r, 0.1, hf.getHeight(x + dx * r, z + dz * r)); if (c.hit && /^(wall|building)$/.test(c.kind)) { n++; break; } }
    }
    return n / 72;
  };
  assert.ok(shut(738.5, 523.37, -577.35) > 0.25, 'the place it had');
  for (const l of list) assert.ok(shut(...l.post) < 0.05, `${l.id}: ${(100 * shut(...l.post)).toFixed(0)} % of its ring behind a wall`);
});

const A = { id: 'a', post: [0, 100, 0], look: [0, 103, -30], open: 2 };
const at = (x, z, y = 100) => ({ x, y, z });

test('the ring one sees is the ring that counts, on its own level only', () => {
  assert.ok(inZone(A, at(0, ZONE - 0.1)) && !inZone(A, at(0, ZONE + 0.2)));
  assert.ok(!inZone(A, at(0, 1, 100 + LEVEL + 1)) && !inZone(A, at(0, 1, 100 - LEVEL - 1)), 'on the bridge above, in the street below');
});

test('in the picture: not beside it, not behind the camera, not at its very edge', () => {
  const f = 1 / Math.tan(Math.PI / 6), P = [f / (16 / 9), 0, 0, 0, 0, f, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; // a camera at 0 that looks along -z
  const see = (x, y, z) => inPicture({ projectionMatrix: { elements: P }, matrixWorldInverse: { elements: I } }, [x, y, z]);
  assert.ok(see(0, 0, -20) && see(12, 4, -20) && !see(20, 0, -20) && !see(0, 0, 20) && !see(0, 11.4, -20) && !see(0, 30, -20));
});

test('nothing hides it: ground, houses, walls, tree crowns; the sight itself does not count', () => {
  const world = new CollisionWorld({ getHeight: (x) => (x > 50 ? 110 : 100), lakeLevel: 0 }), sight = createSight({ heightfield: world.hf, collision: world }, { x: 0, z: 0, reach: 200 }), cam = { x: 0, y: 102.3, z: 5 };
  assert.ok(sight(cam, { x: 0, y: 103, z: -30 }, 2), 'free');
  assert.ok(!sight({ x: 100, y: 112, z: 0 }, { x: 40, y: 101, z: 0 }, 2) && sight({ x: 100, y: 112, z: 0 }, { x: 40, y: 125, z: 0 }, 2), 'the hill');
  world.addPolygon([[-4, -34], [4, -34], [4, -28], [-4, -28]], { yMin: 99, yMax: 120, kind: 'building' });
  assert.ok(sight(cam, { x: 0, y: 103, z: -30 }, 4) && !sight(cam, { x: 0, y: 103, z: -30 }, 1), 'its own walls');
  world.addPolygon([[-4, -14], [4, -14], [4, -10], [-4, -10]], { yMin: 99, yMax: 104, kind: 'building' });
  assert.ok(!sight(cam, { x: 0, y: 103, z: -30 }, 4), 'a house'); assert.ok(sight(cam, { x: 0, y: 118, z: -30 }, 4), 'over its roof');
  world.addCircle(20, -12, 0.3, { yMin: 99, yMax: 103, kind: 'tree' }); Object.assign(world.circles.at(-1), { top: 110, crownBase: 101, crownR: 4 });
  assert.ok(!sight({ x: 20, y: 102.3, z: 5 }, { x: 20, y: 104, z: -30 }, 2), 'a crown'); assert.ok(sight({ x: 30, y: 102.3, z: 5 }, { x: 30, y: 104, z: -30 }, 2), 'beside it');
});

/** A rider between two posts; sees, free and told are what the game would say. */
function city({ saved = null, told = true } = {}) {
  const store = new Map(saved ? [[STORAGE_KEY, saved]] : []), log = [], B = { id: 'b', post: [60, 100, 0], look: [60, 103, -30], open: 2 };
  const c = { store, log, sees: true, free: true, told, ask: 0 };
  c.t = createTracker([A, B], { storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, emit: (type, p) => log.push([type, p.landmark.id, p.discovered, p.total]), sees: () => { c.ask++; return c.sees; }, free: () => c.free, heard: () => c.told });
  c.go = (s, x, z, y) => { for (let i = 0; i < s * 20; i++) c.t.update(0.05, at(x, z, y)); return c.t.here; };
  return c;
}

test('a story starts in the ring, by itself, once', () => {
  const c = city(); c.go(1, 0, 9); assert.deepEqual([c.log, c.ask], [[], 0], 'near is not there, and costs nothing');
  c.go(0.1, 0, 2); assert.deepEqual(c.log, [['landmark:near', 'a', 1, 2]]); assert.deepEqual(JSON.parse(c.store.get(STORAGE_KEY)), ['a']);
  c.go(5, 1, 1); c.go(5, 0, 30); c.go(5, 0, 2); assert.equal(c.log.length, 1, 'heard: street furniture'); assert.ok(!c.t.lit(A));
  assert.deepEqual([...city({ saved: '["a","gone"]' }).t.discovered], ['a']); assert.deepEqual([...city({ saved: '{broken' }).t.discovered], []);
});

test('it waits until the rider sees it, and says so after a moment', () => {
  const c = city(); c.sees = false; c.go(0.5, 0, 2); assert.deepEqual([c.log, c.t.blind], [[], null], 'just rolled in');
  c.go(1, 0, 2); assert.equal(c.t.blind, A); c.sees = true; c.go(0.2, 0, 2); assert.deepEqual([c.log.length, c.t.blind], [1, null]);
  const d = city(); d.sees = false; d.go(3, 0, 2); d.go(0.1, 0, 20); assert.equal(d.t.blind, null, 'rode on'); d.go(0.3, 60, 1); assert.equal(d.t.blind, null, 'another ring, another moment');
  const e = city(); e.go(3, 0, 2, 112); assert.deepEqual([e.log, e.t.blind], [[], null], 'on the bridge over it');
});

test('it waits for another story to end, and stays lit until it was really told', () => {
  const c = city({ told: false }); c.free = false; c.go(4, 0, 2); assert.deepEqual([c.log, c.t.blind], [[], null]); c.free = true; c.go(0.1, 0, 2); assert.equal(c.log.length, 1);
  assert.ok(c.t.lit(A), 'she is telling it'); c.go(3, 0, 2); assert.equal(c.log.length, 1, 'once per visit');
  c.go(1, 0, 30); c.go(0.1, 0, 2); assert.equal(c.log.length, 2, 'cut off: again on the next visit'); c.told = true; assert.ok(!c.t.lit(A)); c.go(1, 0, 30); c.go(1, 0, 2); assert.equal(c.log.length, 2);
  const d = city({ saved: '["a"]', told: false }); assert.ok(!d.t.lit(A), 'found on an earlier day'); d.go(1, 0, 2); assert.equal(d.log.length, 0);
});

test('here: the post beside the rider, for the key E', () => {
  const c = city(); assert.equal(c.go(0.1, 0, 2), A); assert.equal(c.go(0.1, 0, 20), null); assert.equal(c.go(0.1, 61, 1).id, 'b');
});

test('Parc de Milan is told on the lawn, Montriond at the very top of the hill beside it, with the lake before it', async () => {
  const hf = await Heightfield.load(), get = (id) => list.find((l) => l.id === id), lawn = get('parc-de-milan'), hill = get('montriond'), [x, y, z] = hill.post;
  let top = 0; for (let a = x - 90; a <= x + 90; a += 3) for (let b = z - 90; b <= z + 90; b += 3) top = Math.max(top, hf.getHeight(a, b));
  assert.ok(top - y < 1.5, `"You did": ${(top - y).toFixed(1)} m below the top`);
  assert.ok(y - lawn.post[1] > 25 && Math.hypot(x - lawn.post[0], z - lawn.post[2]) < 260, 'extra time is up on the hill');
  assert.ok(hill.look[2] - z > 0.9 * Math.hypot(hill.look[0] - x, hill.look[2] - z), 'the view is to the south'); assert.ok(hill.look[1] - hf.getHeight(hill.look[0], hill.look[2]) > 10, 'over the slope, not at it');
});

test('21 sights; the pool is none, not even in saved progress', () => {
  assert.equal(list.length, 21);
  const storage = { getItem: () => '["piscine-mon-repos","gare"]', setItem() {} };
  assert.deepEqual([...createTracker(list, { storage }).discovered], ['gare']);
});
