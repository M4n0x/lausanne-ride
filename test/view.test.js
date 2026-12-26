import test from 'node:test';
import assert from 'node:assert/strict';
import { createView, VIEW } from '../src/player/view.js';
import { forgetRide } from '../src/world/forget.js';
import { MODES } from '../src/player/camera-rig.js';

const store = (o = {}) => { const m = new Map(Object.entries(o)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('view: through the rider\'s own eyes until they choose, then as they chose', () => {
  const s = store(), v = createView({ storage: s });
  assert.equal(v.mode, 'first');
  v.choose('chase'); assert.equal(v.mode, 'chase'); assert.equal(createView({ storage: s }).mode, 'chase');
  v.choose('first'); assert.equal(createView({ storage: s }).mode, 'first');
});

test('view: the cinema is for a look: coming back, one rides as before it', () => {
  const s = store(), v = createView({ storage: s });
  v.choose('chase'); v.choose('cinematic');
  assert.equal(createView({ storage: s }).mode, 'chase');
});

test('view: key C is mentioned once, and never to somebody who has used it', () => {
  const s = store(), v = createView({ storage: s });
  assert.equal(v.known, false); v.told(); assert.equal(v.known, true);
  const again = createView({ storage: s }); assert.equal(again.known, true); assert.equal(again.mode, 'first');
  const t = store(); createView({ storage: t }).choose('chase'); assert.equal(createView({ storage: t }).known, true);
});

test('view: a new ride keeps it; a broken or blocked memory is no memory', () => {
  const s = store(); createView({ storage: s }).choose('chase'); forgetRide(s);
  assert.equal(createView({ storage: s }).mode, 'chase');
  for (const bad of ['{', 'null', '"chase"', '{"mode":"moon"}']) assert.equal(createView({ storage: store({ [VIEW]: bad }) }).mode, 'first', bad);
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }, v = createView({ storage: blocked });
  v.choose('chase'); v.told(); assert.equal(v.mode, 'chase');
  assert.equal(createView().mode, 'first');
});

test('view: one press of C from the rider\'s eyes shows the rider', () => assert.deepEqual(MODES, ['first', 'chase', 'cinematic']));
