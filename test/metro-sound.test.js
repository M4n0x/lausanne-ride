// What one hears on the m2 (src/world/metro/ride/sound.js): only what one sees, softly, and the street stays up there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGraph } from '../src/world/audio/graph.js';
import { createEngine } from '../src/world/audio/engine.js';
import { createCity } from '../src/world/audio/cityEngine.js';
import { tyre } from '../src/world/audio/mapping.js';
import { createRideSound, mixOf } from '../src/world/metro/ride/sound.js';

function fakeContext() {
  const ok = (...a) => a.forEach((v) => assert.ok(Number.isFinite(v), `non-finite audio value ${v}`));
  const param = () => ({ value: 0, setTargetAtTime(v, t, c) { ok(v, t, c); this.value = v; }, setValueAtTime(v, t) { ok(v, t); }, linearRampToValueAtTime(v, t) { ok(v, t); }, exponentialRampToValueAtTime(v, t) { ok(v, t); assert.ok(v > 0); } });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), threshold: param(), ratio: param(), attack: param(), release: param(), playbackRate: param(), pan: param(), connect() {}, disconnect() {}, start(...a) { ok(...a); }, stop(...a) { ok(...a); } });
  return { currentTime: 0, sampleRate: 8000, destination: {}, createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createDynamicsCompressor: node, createStereoPanner: node, createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; } };
}
const train = (o = {}) => ({ riding: false, speed: 0, door: 0, dist: 4, pan: 0, day: 0, dark: 0, other: null, ...o });

test('metro sound: a standing train is silent, a moving one is not, and nothing drones on', () => {
  for (const riding of [true, false]) {
    assert.equal(mixOf(train({ riding })).roll, 0); assert.equal(mixOf(train({ riding })).whine, 0);
    assert.ok(mixOf(train({ riding, speed: 10 })).roll > 0);
  }
  const even = mixOf(train({ riding: true, speed: 13 })), away = mixOf(train({ riding: true, speed: 7, accel: 1 }));
  assert.equal(even.whine, 0, 'the motors are heard when it pulls or brakes');
  assert.ok(away.whine > 0);
  for (let v = 0; v < 22; v += 0.5) assert.ok(mixOf(train({ riding: true, speed: v })).roll <= tyre(5).gain, `the ride at ${v} m/s is softer than one's own tyres at 18 km/h`);
});

test('metro sound: the train is heard as it comes nearer, from its side', () => {
  let last = 0;
  for (const dist of [200, 120, 80, 40, 10]) { const m = mixOf(train({ speed: 8, dist, pan: -0.5 })); assert.ok(m.roll >= last); assert.equal(m.pan, -0.5); last = m.roll; }
  assert.equal(mixOf(train({ speed: 8, dist: 200 })).roll, 0); assert.ok(last > 0);
});

test('metro sound: broken numbers make no broken sound', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined]) for (const v of Object.values(mixOf(train({ speed: bad, dist: bad, accel: bad, pan: bad, day: bad, dark: bad, riding: true })))) assert.ok(Number.isFinite(v));
});

test('metro sound: doors open once, warn once and close once at a stop', () => {
  const g = createGraph(fakeContext()), heard = [];
  const s = createRideSound({ layers: { audio: { graph: () => g } } }, { heard: (n) => heard.push(n) });
  const door = (t) => Math.max(0, Math.min(1, t < 10 ? t - 2 : 15 - t));
  for (let t = 0; t < 20; t += 1 / 60) { g.ac.currentTime = t; s.update(1 / 60, train({ door: door(t) })); }
  assert.deepEqual(heard, ['open', 'warn', 'close']);
  s.update(1 / 60, train({ speed: 9, dist: 10 })); assert.ok(s.levels().roll > 0);
  s.quiet(); assert.equal(s.levels().roll, 0); assert.equal(s.levels().whine, 0);
});

test('metro sound: without sound (key N, no gesture yet) nothing is made', () => {
  const s = createRideSound({ layers: { audio: { graph: () => null } } }); s.on('platform', 1); s.update(1 / 60, train({ speed: 9 })); s.quiet(); s.dispose();
  const t = createRideSound({ layers: {} }); t.update(1 / 60, train({ speed: 9 })); t.dispose();
});

test('metro sound: the street is not heard down there', () => {
  const g = createGraph(fakeContext()), e = createEngine(g), c = createCity(g);
  const ctx = { state: 'ride', player: { state: { x: 0, z: 0, y: 500, speed: 0, grounded: true }, input: {} }, camera: { position: { x: 0, y: 480, z: 0 } }, config: {} };
  e.update(1 / 60, ctx); c.update(1 / 60, ctx); const up = [g.buses.ambient.gain.value, g.buses.city.gain.value]; assert.ok(up[0] > 0 && up[1] > 0);
  ctx.player.carried = { hush: 1 }; e.update(1 / 60, ctx); c.update(1 / 60, ctx);
  assert.deepEqual([g.buses.ambient.gain.value, g.buses.city.gain.value], [0, 0]);
  ctx.player.carried = { hush: 0.6 }; e.update(1 / 60, ctx); assert.ok(Math.abs(g.buses.ambient.gain.value - 0.4 * up[0]) < 1e-9);
  ctx.player.carried = null; e.update(1 / 60, ctx); c.update(1 / 60, ctx); assert.deepEqual([g.buses.ambient.gain.value, g.buses.city.gain.value], up);
});
