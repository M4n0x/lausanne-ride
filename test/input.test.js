// The held bike: Noélie keeps a first ride where it is until the bell rings. Run: node --test test/input.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { stay } from '../src/player/input.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { CollisionWorld } from '../src/physics/collision.js';

test('held: no key moves the bike, not even down a hill, and it says that somebody wants to ride', () => {
  const world = new CollisionWorld({ getHeight: (x, z) => 500 + z * 0.08, lakeLevel: 372.13 }), state = createBikeState({ x: 0, z: 0, heading: 0 }, world);
  for (const [keys, wants] of [[{ throttle: 1, steer: 1, boost: true }, true], [{ throttle: -1 }, true], [{ throttle: 0, steer: -1 }, false], [{ throttle: 0 }, false]]) {
    for (let i = 0; i < 240; i++) { const input = { throttle: 0, steer: 0, brake: false, boost: false, ...keys }; assert.equal(stay(input), wants); assert.deepEqual(input, { throttle: 0, steer: 0, brake: true, boost: false }); stepBike(state, input, STEP, world); }
    assert.ok(Math.hypot(state.x, state.z) < 0.02, `${JSON.stringify(keys)}: ${state.x} ${state.z}`);
  }
});

test('keyboard: S and the arrow brake, Space is one hop for each press and no brake; what was pressed in the menu does nothing on the ride', async () => {
  const { createKeyboard } = await import('../src/player/input.js'), on = {}, doc = globalThis.document; globalThis.document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  try {
    const k = createKeyboard({ addEventListener: (t, f) => { on[t] = f; }, removeEventListener() {} }), key = (type, code, more = {}) => on[type]({ code, preventDefault() {}, ...more }), input = {};
    key('keydown', 'Space'); k.read(input); assert.equal(input.brake, false); assert.equal(k.consume('Space'), true); assert.equal(k.consume('Space'), false);
    key('keydown', 'Space', { repeat: true }); assert.equal(k.consume('Space'), false, 'held down'); key('keyup', 'Space');
    key('keydown', 'KeyS'); k.read(input); assert.equal(input.throttle, -1); key('keyup', 'KeyS'); key('keydown', 'ArrowDown'); k.read(input); assert.equal(input.throttle, -1); key('keyup', 'ArrowDown');
    key('keydown', 'Space'); k.clear(); assert.equal(k.consume('Space'), false, 'pressed before the ride'); k.dispose();
  } finally { globalThis.document = doc; }
});
