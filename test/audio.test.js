import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/world/audio/mapping.js';
import { createGraph } from '../src/world/audio/graph.js';
import { createEngine } from '../src/world/audio/engine.js';
import { createSurfaceProbe } from '../src/world/audio/surface.js';
import * as C from '../src/world/audio/city.js';
import { createCity } from '../src/world/audio/cityEngine.js';
import { BED_SECONDS, createGusts, pinkLoop } from '../src/world/audio/wind.js';
import { CAR_VOICES, splashLoop } from '../src/world/audio/street.js';
import { splashes } from '../src/world/shore/layout.js';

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
    gain: param(), frequency: param(), Q: param(), threshold: param(), ratio: param(), attack: param(), release: param(), playbackRate: param(),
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
  for (const type of ['bell', 'player:splash', 'dock:found', 'landmark:near']) {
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

test('wind: none when standing or walking, soft in town, and never a hiss', () => {
  for (const v of [0, 1, -2, 3]) assert.equal(M.wind(v).gain, 0, `wind at ${v} m/s`);
  assert.ok(M.wind(8.3).gain < 0.4 * M.wind(16).gain, '30 km/h is far below a fast descent');
  const gusts = createGusts(() => 0.999); // the strongest gust there is
  let w;
  for (let i = 0; i < 1500; i++) w = gusts(1 / 50, M.wind(16, -0.2).gain);
  assert.ok(w.bodyF < 500 && w.airF < 1000, `low-pitched at any speed: ${w.bodyF.toFixed()} and ${w.airF.toFixed()} Hz`);
  assert.ok(w.air < w.body, 'the rush of air stays below the deep part');
  const none = gusts(1 / 50, 0);
  assert.equal(none.body, 0); assert.equal(none.air, 0);
  for (const bad of [NaN, Infinity, undefined]) Object.values(gusts(1 / 50, bad)).forEach((v) => assert.ok(Number.isFinite(v)));
});

test('wind: the gusts have no beat', () => {
  let seed = 3; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gusts = createGusts(random), x = [];
  for (let i = 0; i < 50 * 180; i++) { const g = gusts(1 / 50, 0.5).body; if (i % 10 === 0) x.push(g); } // 3 minutes, 5 values a second
  const mean = x.reduce((a, b) => a + b, 0) / x.length, d = x.map((v) => v - mean);
  const like = (lag) => { let a = 0, b = 0, c = 0; for (let i = 0; i + lag < d.length; i++) { a += d[i] * d[i + lag]; b += d[i] ** 2; c += d[i + lag] ** 2; } return a / Math.sqrt(b * c); };
  for (let lag = 25; lag <= 200; lag++) assert.ok(like(lag) < 0.5, `comes back after ${lag / 5} s`);
  assert.ok(Math.max(...x) < 2.2 * Math.min(...x), 'soft swells, no pumping');
});

test('wind: a long stereo bed of noise without a seam', () => {
  const made = [], ac = fakeContext();
  ac.sampleRate = 48000;
  ac.createBuffer = (c, n, rate) => { const ch = Array.from({ length: c }, () => new Float32Array(n)); made.push({ ch, n, rate }); return { getChannelData: (i) => ch[i] }; };
  createGraph(ac);
  assert.ok(made.every((b) => b.n / b.rate >= 6), `no noise comes round in less than 6 s: ${made.map((b) => b.n / b.rate)}`);
  const bed = made.find((b) => b.ch.length === 2);
  assert.equal(bed.n / bed.rate, BED_SECONDS);
  const [l, r] = bed.ch, dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  assert.ok(Math.abs(dot(l, r)) < 0.2 * Math.sqrt(dot(l, l) * dot(r, r)), 'left and right differ');
  assert.ok(l.every((v) => Math.abs(v) <= 1), 'nothing is cut off');
  const x = pinkLoop(new Float32Array(60000), 6000, 99);
  let step = 0; for (let i = 1; i < x.length; i++) step += (x[i] - x[i - 1]) ** 2;
  assert.ok(Math.abs(x[0] - x[x.length - 1]) < 4 * Math.sqrt(step / x.length), 'the end runs into the beginning');
});

/** A listener in an empty street; `layers` as the game has them. listen() → what the street voices do after n frames. */
function streetScene(layers, { y = 452, state = 'ride' } = {}) {
  const ac = fakeContext(), graph = createGraph(ac);
  let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const city = createCity(graph, { random });
  const ctx = { state, time: 0, clock: { hours: 14.5 }, camera: { position: { x: 0, y, z: 0 }, matrixWorld: { elements: [1, 0, 0] } }, heightfield: { getHeight: () => 450 }, config: { places: {} }, layers };
  const listen = (n, each) => { for (let i = 0; i < n; i++) { ac.currentTime += 1 / 60; ctx.time += 1 / 60; each?.(i); city.update(1 / 60, ctx); } return city.stats().street; };
  return { graph, ctx, listen };
}
const carsLayer = (list) => ({ traffic: { busesNear: () => [], carsNear: () => list } });

test('street: where nothing is, nothing sounds', () => {
  const { listen, graph } = streetScene({ ...carsLayer([]), shore: { fountains: [] }, props: { data: { fountains: [{ x: 300, z: 0, style: 1 }], tables: [{ x: 60, z: 0 }], signals: [], peds: [] } }, venues: { seats: [] }, trees: { list: [{ x: 200, z: 0, height: 12 }] } });
  const s = listen(60 * 60);
  assert.deepEqual([s.cars.length, s.fountains, graph.stats().oneShots], [0, 0, 0]);
});

test('street: a passing car swells and fades on one voice, a waiting one is silent, four at most, none from the air', () => {
  const car = { id: 7, x: -46, z: 4, heading: Math.PI / 2, speed: 10, accel: 0 }, wait = { id: 8, x: 3, z: 3, heading: 0, speed: 0, accel: 0 }, gains = [];
  const a = streetScene(carsLayer([car, wait]));
  a.listen(60 * 9.2, (i) => { car.x += 10 / 60; if (i % 12 === 11) gains.push(a.listen(0).cars[0] ?? 0); });
  const top = Math.max(...gains), at = gains.indexOf(top);
  assert.ok(top > 0.9 && gains[2] < 0.35 * top && gains.at(-1) < 0.35 * top, `${gains[2]} … ${top} … ${gains.at(-1)}`);
  for (let i = 3; i < gains.length; i++) assert.ok(i <= at ? gains[i] >= gains[i - 1] - 0.02 : gains[i] <= gains[i - 1] + 0.02, 'one swell');
  const many = Array.from({ length: 12 }, (_, i) => ({ id: i, x: i - 6, z: 5, heading: 0, speed: 9, accel: 1 }));
  assert.equal(streetScene(carsLayer(many)).listen(60).cars.length, CAR_VOICES);
  assert.equal(streetScene(carsLayer(many), { y: 700, state: 'flyover' }).listen(60).cars.length, 0);
  assert.deepEqual([C.carTone(0).road, C.carTone(0, 2).road], [0, 0]);
  assert.ok(C.carTone(25, 2, 25).roadF < 1100, 'no hiss');
  assert.ok(C.carTone(12, 0, 12).rate > C.carTone(12, 0, -12).rate, 'higher as it comes, lower as it goes');
  Object.values(C.carTone(NaN, NaN, NaN)).forEach((v) => assert.ok(Number.isFinite(v)));
});

test('street: fountains by distance and size, the lake front not twice', () => {
  const small = { x: 3, z: 0, style: 0 }, scene = (x) => streetScene({ ...carsLayer([]), shore: { fountains: [{ x, z: 0, style: 1 }] }, props: { data: { fountains: [{ ...small, x: x + 1 }], tables: [], signals: [], peds: [] } } }).listen(60).fountains;
  assert.deepEqual([scene(4), scene(40), scene(80)], [1, 1, 0]);
  const shore = splashes({ basin: { jets: [[0, 0, 10, 20, 5]], spring: [30, 40, 2] }, fountains: [{ ring: [-1, -1, 1, -1, 1, 1, -1, 1] }, { ring: [-9, -9, 9, -9, 9, 9, -9, 9] }] });
  assert.deepEqual(shore.map((f) => [f.x, f.z, f.style]), [[5, 10, 1], [30, 40, 1], [0, 0, 0], [0, 0, 1]]);
  const loop = splashLoop(new Float32Array(48000), 8000);
  let step = 0; for (let i = 1; i < loop.length; i++) step += (loop[i] - loop[i - 1]) ** 2;
  assert.ok(Math.abs(loop[0] - loop.at(-1)) < 4 * Math.sqrt(step / loop.length) && loop.every((v) => Math.abs(v) <= 1), 'no seam, nothing cut off');
});

test('street: a drinking tap makes no splash, a fountain with a model of its own sounds as large as it is', () => {
  const scene = (style, x) => streetScene({ ...carsLayer([]), shore: { fountains: [] }, props: { data: { fountains: [{ x, z: 0, style }], tables: [], signals: [], peds: [] } } }).listen(60).fountains;
  assert.deepEqual([scene(6, 1), scene(4, 4), scene(4, 40), scene(5, 40), scene(0, 4)], [0, 1, 0, 1, 1]);
});

test('street: birds only by trees and one at a time, cups only by tables', () => {
  const trees = Array.from({ length: 60 }, (_, i) => ({ x: 12 + (i % 10) * 2, z: Math.floor(i / 10) * 3, height: 12 }));
  const base = { ...carsLayer([]), shore: { fountains: [] }, venues: { seats: [] } }, furniture = (tables) => ({ props: { data: { fountains: [], tables, signals: [], peds: [] } } });
  const starts = (layers, state) => {
    const s = streetScene(layers, { state }), made = [], ac = s.graph.ac, make = ac.createOscillator;
    const buffer = ac.createBufferSource;
    s.graph.voices.lake.ready = true;
    s.graph.voices.lake.src.buffer = { duration: 22.3 };
    ac.createBufferSource = () => { made.push(ac.currentTime); return buffer(); };
    ac.createOscillator = () => { made.push(ac.currentTime); return make(); };
    s.listen(60 * 120);
    return [...new Set(made)];
  };
  const songs = starts({ ...base, ...furniture([]), trees: { list: trees } });
  assert.ok(songs.length >= 8 && songs.length <= 30, `${songs.length} songs in two minutes`);
  for (let i = 1; i < songs.length; i++) assert.ok(songs[i] - songs[i - 1] > 3.9, 'one after the other');
  const cups = starts({ ...base, ...furniture([{ x: 3, z: 1 }]), trees: { list: [] } });
  assert.ok(cups.length >= 10 && cups.length <= 50, `${cups.length} times in two minutes`);
  assert.equal(starts({ ...base, ...furniture([{ x: 3, z: 1 }]), trees: { list: trees } }, 'flyover').length, 0, 'none during the opening flight');
});

test('ambience follows the lake, coasting, tables and active pedestrians, with room for the guide', async () => {
  const ac = fakeContext(), graph = createGraph(ac), engine = createEngine(graph), city = createCity(graph, { random: () => 0.5 });
  const files = [];
  ac.decodeAudioData = async () => ({ duration: 10 });
  await graph.samples.load({ loadBinary: async (file) => { files.push(file); return new ArrayBuffer(8); } });
  assert.equal(files.length, 7);
  assert.equal(new Set(files).size, 7, 'all cars share one decoded buffer');
  const crowd = { n: 2, active: [1, 1], x: [1, 2], z: [0, 1], mode: [1, 2] };
  const state = { x: 0, y: 375, z: 0, speed: 8, grounded: true };
  const ctx = {
    state: 'ride', clock: { hours: 10.5 }, player: { state }, camera: { position: state },
    heightfield: { isLake: (x, z) => z < -5 },
    layers: { people: { crowd }, venues: { seats: [{ x: 5, z: 0 }] } },
  };
  const run = (talking = false) => {
    for (let i = 0; i < 30; i++) {
      ac.currentTime += 1 / 60;
      engine.update(1 / 60, ctx);
      city.update(1 / 60, ctx, talking);
    }
    return city.stats().street;
  };
  const near = run();
  assert.ok(near.terrace && near.conversation && near.footsteps);
  assert.ok(graph.voices.coast.out.gain.value > 0 && graph.voices.lake.out.gain.value > 0);
  crowd.active[1] = 0;
  crowd.mode[0] = 2;
  state.pedalling = true;
  const solo = run(true);
  assert.ok(solo.terrace && !solo.footsteps && !solo.conversation);
  assert.ok(city.stats().voiceGain < 0.25);
  assert.equal(graph.voices.coast.out.gain.value, 0);
  state.z = 220;
  const far = run();
  assert.equal(far.terrace + far.conversation + far.footsteps + graph.voices.lake.out.gain.value, 0);
  assert.equal(city.stats().voiceGain, 1);
  state.z = 0;
  ctx.layers.props = { data: { tables: [{ x: 2, z: 0 }] } };
  ctx.layers.venues.seats = [];
  assert.ok(run().terrace, 'street furniture and venue terraces both work');
  ctx.state = 'flyover';
  assert.equal(run().terrace, 0);
});

test('conversation has quiet gaps and is muffled behind buildings', () => {
  const scene = streetScene({ venues: { seats: [{ x: 7, z: 0 }] } });
  const level = scene.listen(30).terrace;
  assert.ok(level > 0);
  scene.ctx.collision = { raycast: () => ({ kind: 'building' }) };
  assert.ok(scene.listen(30).terrace < level / 4);
  const levels = Array.from({ length: 24 }, () => scene.listen(60).terrace);
  assert.ok(levels.includes(0) && levels.slice(levels.indexOf(0)).some((v) => v > 0));
});

test('fast descents and accelerating cars have bounded levels', () => {
  const gust = createGusts(() => 1);
  for (let i = 0; i < 500; i++) {
    const w = gust(0.1, M.wind(25, -0.2).gain);
    assert.ok(w.body < 0.18 && w.air < 0.09);
  }
  assert.ok(C.carTone(40, 5, 30).road < 0.5);
});

test('the knock: silent along a wall and at walking pace, louder the harder the hit', () => {
  const hit = (speed, angle) => M.knock({ speed, angle });
  assert.equal(hit(8, 0.05), 0); assert.equal(hit(0.8, Math.PI / 2), 0); assert.equal(M.knock(null), 0); assert.equal(hit(NaN, NaN), 0);
  assert.ok(hit(2, Math.PI / 2) > 0.1 && hit(5, Math.PI / 2) > hit(2, Math.PI / 2) && hit(12, Math.PI / 2) === 1 && hit(6, 0.5) < hit(6, 1.2));
});

test('the bike hits a wall: one knock for each hit, none for a teleport, none in the flight', () => {
  const ac = fakeContext(), graph = createGraph(ac), engine = createEngine(graph), force = [];
  graph.sounds.crash = (k) => force.push(k);
  const state = { x: 300, y: 500, z: 0, speed: 5, grounded: true, hits: 3, lastHit: { speed: 6, angle: 1.5 } };
  const ctx = { state: 'ride', player: { state, input: {} }, camera: { position: { x: 0, y: 500, z: 0 } }, focus: { x: 0, y: 500, z: 0 }, config: { places: {} } };
  const run = (n) => { for (let i = 0; i < n; i++) { ac.currentTime += 1 / 60; engine.update(1 / 60, ctx); } };
  run(30); assert.deepEqual(force, [], 'hits of before');
  state.hits = 4; run(30); assert.equal(force.length, 1); assert.ok(force[0] > 0.5);
  state.hits = 0; run(5); assert.equal(force.length, 1);
  state.hits = 1; state.lastHit = { speed: 6, angle: 0.05 }; run(30); assert.equal(force.length, 1, 'brushing past');
  ctx.state = 'flyover'; state.hits = 2; state.lastHit = { speed: 6, angle: 1.5 }; run(5); assert.equal(force.length, 1);
  const real = createGraph(fakeContext()), n = real.stats().oneShots; real.sounds.crash(1); assert.ok(real.stats().oneShots > n + 4); real.sounds.crash(NaN); real.sounds.crash(0);
});

test('while Noélie talks the tyres are softer on cobbles; asphalt, wind, lake and streets stay as they are', () => {
  const ac = fakeContext(), graph = createGraph(ac), engine = createEngine(graph), city = createCity(graph), set = [];
  const { gain } = graph.voices.tyre.g, real = gain.setTargetAtTime.bind(gain); gain.setTargetAtTime = (v, t, k) => { set.push([v, k]); real(v, t, k); };
  const way = (surface, z) => ({ kind: 'residential', surface, width: 12, pts: [250, z, 350, z] });
  const ctx = { state: 'ride', player: { state: { x: 300, y: 500, z: 0, speed: 8, grounded: true }, input: {} }, camera: { position: { x: 0, y: 500, z: 0 } }, focus: { x: 0, y: 500, z: 0 }, config: { places: {} }, roads: { ways: [way('sett', 0), way('asphalt', 200)] } };
  const run = (talking, n = 60) => { for (let i = 0; i < n; i++) { ac.currentTime += 1 / 60; engine.update(1 / 60, ctx, talking); city.update(1 / 60, ctx, talking); } const b = graph.buses; return { tyre: set.at(-1)[0], time: set.at(-1)[1], rest: [b.ambient.gain.value, b.city.gain.value, b.ride.gain.value] }; };
  const before = run(false), her = run(true), after = run(false, 5), later = run(false, 180);
  assert.ok(her.tyre < before.tyre * 0.75 && her.tyre > before.tyre * 0.4, `${before.tyre} → ${her.tyre}`); assert.deepEqual(her.rest, before.rest);
  assert.ok(Math.abs(after.tyre - before.tyre) < 1e-9 && after.time > 0.3, 'comes back slowly'); assert.equal(later.time, before.time, 'then follows the bike as always'); assert.ok(before.time <= 0.1);
  ctx.player.state.z = ctx.focus.z = 200; const street = run(false), quiet = run(true); assert.ok(street.tyre > 0); assert.equal(quiet.tyre, street.tyre, 'asphalt');
});
