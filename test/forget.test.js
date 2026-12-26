import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { forgetRide, DOCKS } from '../src/world/forget.js';
import { createTracker } from '../src/world/landmarks/logic.js';

test('a new ride forgets the stories and the docks, not the settings', () => {
  const kept = new Map([['ca-monte:lang', 'de'], ['ca-monte.sound', 'off'], [DOCKS, '["a"]']]);
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const sights = [{ id: 'gare', post: [0, 0, 0] }];
  createTracker(sights, { storage }).update(0.1, { x: 0, y: 0, z: 0 });
  assert.equal(createTracker(sights, { storage, emit() {} }).discovered.size, 1);
  forgetRide(storage);
  assert.equal(createTracker(sights, { storage, emit() {} }).discovered.size, 0);
  assert.deepEqual([...kept.keys()], ['ca-monte:lang', 'ca-monte.sound']); // and the place: test/ride.test.js
  forgetRide(null); forgetRide({ removeItem() { throw new Error('blocked'); } });
});

test('the docks are kept where forget.js looks for them', () => {
  assert.match(fs.readFileSync(new URL('../src/world/docks/index.js', import.meta.url), 'utf8'), /DOCKS as STORE_KEY/);
});
