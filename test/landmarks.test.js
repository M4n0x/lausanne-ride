import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/config.js';
import { loadJSON } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { createTracker, STORAGE_KEY } from '../src/world/landmarks/logic.js';

const data = await loadJSON('landmarks/landmarks.json');
const list = data.landmarks;

test('landmarks.json: schema, count, inside the core area', () => {
  assert.equal(data.version, 1);
  assert.ok(list.length >= 15 && list.length <= 20);
  assert.equal(new Set(list.map((l) => l.id)).size, list.length);
  const b = CONFIG.bounds;
  for (const l of list) {
    for (const k of ['id', 'name', 'blurb']) assert.ok(typeof l[k] === 'string' && l[k], `${l.id}.${k}`);
    for (const k of ['x', 'y', 'z', 'radius', 'clear']) assert.ok(Number.isFinite(l[k]), `${l.id}.${k}`);
    assert.ok(l.anchor.length === 3 && l.anchor.every(Number.isFinite), `${l.id} anchor`);
    assert.ok(l.anchor[1] > l.y && Math.hypot(l.anchor[0] - l.x, l.anchor[2] - l.z) < 45, `${l.id} anchor placement`);
    assert.ok(l.radius >= 30 && l.radius <= 80, `${l.id} radius`);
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

test('every radius reaches a mapped street or path', async () => {
  const { ways } = await loadJSON('roads/roads.json');
  for (const l of list) {
    const ok = ways.some((w) => !w.tunnel && !w.indoor && w.pts.some((x, i) => i % 2 === 0 && Math.hypot(x - l.x, w.pts[i + 1] - l.z) <= l.radius));
    assert.ok(ok, `${l.id} unreachable`);
  }
});

test('tracker: once per visit, cooldown, persistence', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const lm = [{ id: 'a', x: 0, z: 0, radius: 50 }];
  const events = [];
  const emit = (type, p) => events.push({ type, ...p });
  const t = createTracker(lm, { storage, emit });
  t.update(100, 0, 0);
  t.update(10, 0, 1);
  t.update(20, 0, 2);
  t.update(55, 0, 3); // inside the exit margin
  t.update(10, 0, 100);
  assert.equal(events.length, 1);
  assert.deepEqual([events[0].type, events[0].discovered, events[0].total], ['landmark:near', 1, 1]);
  t.update(100, 0, 101);
  t.update(0, 0, 102); // new visit after the cooldown
  assert.equal(events.length, 2);
  t.update(100, 0, 103);
  t.update(0, 0, 104); // too soon
  assert.equal(events.length, 2);
  assert.deepEqual(JSON.parse(store.get(STORAGE_KEY)), ['a']);
  assert.equal(createTracker(lm, { storage, emit }).discovered.has('a'), true);
});

test('19 sights; the pool is none, not even in saved progress', () => {
  assert.equal(list.length, 19);
  const storage = { getItem: () => '["piscine-mon-repos","gare"]', setItem() {} };
  assert.deepEqual([...createTracker(list, { storage, emit() {} }).discovered], ['gare']);
});
