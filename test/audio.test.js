import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/world/audio/mapping.js';
import { createGraph } from '../src/world/audio/graph.js';
import { createEngine } from '../src/world/audio/engine.js';
import { createSurfaceProbe } from '../src/world/audio/surface.js';
import * as C from '../src/world/audio/city.js';
import { createCity } from '../src/world/audio/cityEngine.js';

// Minimal AudioContext fake: every AudioParam rejects non-finite values, like the real one.
function fakeContext() {
  const ok = (...a) => a.forEach((v) => assert.ok(Number.isFinite(v), `non-finite audio value ${v}`));
  const param = () => ({
    value: 0,
    setTargetAtTime(v, t, c) { ok(v, t, c); this.value = v; },
    setValueAtTime(v, t) { ok(v, t); },
    linearRampToValueAtTime(v, t) { ok(v, t); },
    exponentialRampToValueAtTime(v, t) { ok(v, t); assert.ok(v > 0); },
  });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), threshold: param(), ratio: param(), attack: param(), release: param(),
    connect() {}, disconnect() {}, start(...a) { ok(...a); }, stop(...a) { ok(...a); },
  });
  return {
    currentTime: 0, sampleRate: 8000, destination: {},
    createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createDynamicsCompressor: node,
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; },
  };
}

test('speed mappings rise and stay finite on garbage', () => {
  assert.ok(M.wind(12).gain > M.wind(4).gain);
  assert.ok(M.wind(12, -0.1).gain > M.wind(12, 0).gain, 'louder downhill');
  assert.ok(M.tyre(8, true, 1).gain > M.tyre(8, true, 0).gain);
  assert.equal(M.tyre(8, false, 0).gain, 0);
  assert.ok(M.motor(10, true).freq > M.motor(2, true).freq);
  assert.equal(M.motor(10, false).gain, 0);
  assert.equal(M.squeal(2, true).gain, 0);
  assert.ok(M.squeal(9, true).gain > 0);
  for (const bad of [NaN, Infinity, -Infinity, undefined]) {
    for (const o of [M.wind(bad, bad), M.tyre(bad, true, bad), M.squeal(bad, true), M.motor(bad, true)]) {
      Object.values(o).forEach((v) => assert.ok(Number.isFinite(v)));
    }
    [M.tickRate(bad), M.pedalRate(bad, true), M.lapping(bad, bad), M.cityHum(bad, bad)].forEach((v) => assert.ok(Number.isFinite(v)));
  }
});

test('freewheel ticks only when coasting, rate follows wheel speed', () => {
  assert.equal(M.tickRate(6, true), 0);
  assert.equal(M.tickRate(6, false, true), 0);
  assert.equal(M.tickRate(0.2), 0);
  assert.equal(M.tickRate(-3), 0);
  assert.ok(M.tickRate(6) > M.tickRate(3));
  assert.ok(M.tickRate(100) <= 42);
});

test('surface probe: steps, asphalt over a paved square', () => {
  const probe = createSurfaceProbe({ ways: [
    { kind: 'steps', steps: true, width: 3, pts: [0, 0, 20, 0] },
    { kind: 'pedestrian', area: true, surface: 'sett', pts: [100, 100, 140, 100, 140, 140, 100, 140] },
    { kind: 'primary', surface: 'asphalt', width: 8, pts: [100, 120, 140, 120] },
  ] });
  assert.equal(probe(10, 0.5), 1);
  assert.equal(probe(120, 108), 0.9);
  assert.equal(probe(120, 121), 0);
  assert.equal(probe(500, 500), 0);
});

test('engine drives the graph through every state and event without NaN', () => {
  const ac = fakeContext();
  const graph = createGraph(ac);
  const engine = createEngine(graph);
  const state = { x: 61, y: 525, z: -900, speed: 0, pitch: 0, grounded: true, pedalling: false, boosting: false };
  const ctx = {
    state: 'flyover', player: { state, input: { throttle: 0, brake: false } },
    camera: { position: { x: 0, y: 900, z: 2000 } }, focus: { x: 0, y: 450, z: 0 },
    heightfield: { isLake: (x, z) => z > 850 }, config: { lakeLevel: 372.13, places: { cathedral: { x: 61, z: -911 } } }, roads: null,
  };
  const run = (n = 30) => { for (let i = 0; i < n; i++) { ac.currentTime += 1 / 60; ctx.camera.position.x += 2; engine.update(1 / 60, ctx); } };
  run();
  assert.equal(graph.buses.ride.gain.value, 0);
  assert.equal(graph.stats().oneShots, 0, 'flyover: no bike or event sounds');
  ctx.state = 'ride';
  run(1);
  assert.ok(graph.stats().oneShots > 0, 'cathedral toll on arrival');
  const tolled = graph.stats().oneShots;
  engine.event('landmark:near', { landmark: { id: 'cathedrale' } }, 'ride');
  assert.equal(graph.stats().oneShots, tolled, 'tolls once');
  for (const [speed, pedalling, boosting, brake] of [[0, false, false, false], [7, true, true, false], [12, false, false, false], [9, false, false, true], [NaN, true, false, false]]) {
    Object.assign(state, { speed, pedalling, boosting }); ctx.player.input.brake = brake; run();
  }
  for (const type of ['bell', 'player:splash', 'dock:checkin', 'landmark:near']) {
    const n = graph.stats().oneShots;
    engine.event(type, {}, 'ride');
    assert.ok(graph.stats().oneShots > n, type);
    engine.event(type, {}, 'paused');
  }
  state.z = 840; state.y = 373; state.x = NaN; run();
  ctx.state = 'paused'; run(2);
  assert.equal(graph.buses.master.gain.value, 0);
});

test('street helpers: attenuation, pan, tones, strokes, quays', () => {
  assert.equal(C.attenuation(200, 6, 70), 0);
  assert.equal(C.attenuation(3, 6, 70), 1);
  assert.ok(C.attenuation(10, 6, 70) > C.attenuation(40, 6, 70));
  assert.ok(C.panOf(10, 0, 1, 0) > 0 && C.panOf(-10, 0, 1, 0) < 0);
  for (const kind of Object.keys(C.RANGE)) {
    Object.values(C.vehicleTone(kind, NaN)).forEach((v) => typeof v === 'number' && assert.ok(Number.isFinite(v)));
  }
  assert.deepEqual([0, 1, 12, 13, 23].map(C.strokes), [12, 1, 12, 1, 11]);
  assert.equal(C.nearestQuay(new Int16Array([0, 200, 40, 200, 50]), 1, 0).dist, 10);
});

test('city: pooled voices, stop sounds, signals, hour bells, no NaN, no node growth', () => {
  const ac = fakeContext();
  let made = 0;
  for (const k of ['createGain', 'createOscillator', 'createBiquadFilter', 'createBufferSource', 'createStereoPanner']) {
    const f = ac[k]; ac[k] = () => { made++; return f(); };
  }
  const graph = createGraph(ac);
  const city = createCity(graph, { random: () => 0.01 });
  const bus = { x: 10, z: 0, heading: 0, line: '60', stopped: false, doorsOpen: false, doors: [{ x: 9, z: 0 }] };
  const clock = { hours: 14.999 };
  const ctx = {
    state: 'ride', time: 0, clock, camera: { position: { x: 0, y: 375, z: 0 } }, config: { places: { cathedral: { x: 61, z: -911 } } },
    assets: { loadBinary: async () => new Int16Array([0, 100, 40, 100, 50]).buffer },
    layers: {
      traffic: { busesNear: () => [{ ...bus }, ...Array.from({ length: 12 }, (_, i) => ({ ...bus, x: 20 + i * 3, line: '9' }))] },
      metro: { trainsNear: () => [{ x: 30, z: 5, speed: 9, line: 'm2' }, { x: 1, z: 1, speed: 9, line: 'm2', underground: true }] },
      rail: { trainsNear: () => [{ x: 40, z: 5, speed: 6 }] },
      props: { data: { signals: [{ x: 5, z: 5, heading: 0 }], peds: [{ x: 4, z: 4, heading: 1.57 }] } },
      people: { crowd: { n: 3, active: [1, 1, 1], x: [1, 2, 3], z: [0, 0, 0] } },
    },
  };
  const run = (n) => { for (let i = 0; i < n; i++) { ac.currentTime += 1 / 60; ctx.time += 1 / 60; bus.x += 0.1; city.update(1 / 60, ctx); } };
  run(20);
  const base = graph.stats().persistentNodes;
  bus.stopped = true; run(12); bus.doorsOpen = true;
  let before = graph.stats().oneShots; run(12);
  assert.ok(graph.stats().oneShots > before, 'door chime and kneel');
  assert.equal(city.stats().vehicles.length, 6);
  assert.ok(['walk', 'wait'].includes(city.stats().signal));
  before = made; clock.hours = 15.001; run(12);
  assert.ok(made - before >= 3 * 5 * 2, 'three strokes at 15:00');
  run(600);
  assert.equal(graph.stats().persistentNodes, base);
  ctx.layers = {}; run(30);
  assert.equal(city.stats().vehicles.length, 0);
});
