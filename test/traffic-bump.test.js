// Meeting the traffic: a car or a bus on its way stands in the way of the bike like a wall that may drive off. (Before, one rode
// through it and it was taken out of the picture meanwhile.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { createTraffic } from '../src/world/traffic/sim.js';
import { parseNetwork, parseLines, BUS_SECTIONS } from '../src/world/traffic/format.js';
import { createCameraRig } from '../src/player/camera-rig.js';

const flat = { getHeight: () => 400, lakeLevel: 372 };
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/traffic/${f}`, import.meta.url), 'utf8'));
const car = (o = {}) => ({ x: 0, z: 0, dx: 0, dz: -1, hl: 2.2, hw: 0.9, yMin: 400, yMax: 401.5, vx: 0, vz: 0, kind: 'car', id: 'car', ...o });
const street = (...moving) => { const w = new CollisionWorld(flat); w.moving = moving; return w; };
/** how far (x, z) is in a body, < 0: beside it */
const inside = (b, x, z) => { const X = x - b.x, Z = z - b.z; return Math.min(b.hl - Math.abs(X * b.dx + Z * b.dz), b.hw - Math.abs(X * b.dz - Z * b.dx)); };
function ride(w, s, seconds, input, each) { for (let t = 0; t < seconds; t += STEP) { for (const m of w.moving) { m.x += m.vx * STEP; m.z += m.vz * STEP; } stepBike(s, typeof input === 'function' ? input(s) : input, STEP, w); each?.(s, t); } return s; }

test('riding into a car that stands in the street: one bump, never in it, and back out again', () => {
  const m = car(), w = street(m), s = createBikeState({ x: 0.2, z: 14, heading: 0 }, w);
  let deepest = -9; s.speed = 7;
  ride(w, s, 4, { throttle: 1, steer: 0 }, (b) => { deepest = Math.max(deepest, inside(m, b.x, b.z)); });
  assert.ok(deepest < -0.85, `${deepest.toFixed(2)} m from its bumper at the least: the front wheel is not in it`);
  assert.ok(s.hits <= 2 && s.hits >= 1, `${s.hits} bumps`);
  assert.equal(s.lastHit.id, 'car'); assert.ok(s.lastHit.speed < 9);
  assert.ok(Math.abs(s.speed) < 0.1, 'it stands there');
  const z = s.z; ride(w, s, 2.5, { throttle: -1, steer: 0 }); assert.ok(s.z > z + 1.5, 'and rolls back');
  s.heading = Math.PI; s.speed = -1.4; ride(w, s, 4, { throttle: -1, steer: 0 }, (b) => assert.ok(inside(m, b.x, b.z) < -0.85, 'nor the rear wheel')); assert.ok(s.z < 3.2, 'it got there');
  const at = s.z; ride(w, s, 1.5, { throttle: 0, steer: 1 }); assert.ok(Math.abs(s.heading - Math.PI) > 0.5 && Math.abs(s.z - at) < 0.6, 'and it can turn there');
});

test('along the side of a car: a scrape, not a stop', () => {
  const m = car({ hl: 5 }), w = street(m), s = createBikeState({ x: 2.2, z: 6, heading: -0.3 }, w); let deepest = -9; s.speed = 6;
  ride(w, s, 2, { throttle: 1, steer: 0 }, (b) => { deepest = Math.max(deepest, inside(m, b.x, b.z)); });
  assert.ok(deepest < -0.4 && s.z < -5, `past it (z ${s.z.toFixed(1)}), ${deepest.toFixed(2)}`); assert.equal(s.hits, 1);
});

test('behind a slower car: at its speed, no crash after crash', () => {
  const m = car({ vz: -4 }), w = street(m), s = createBikeState({ x: 0, z: 8, heading: 0 }, w); let deepest = -9; s.speed = 6;
  ride(w, s, 8, { throttle: 1, steer: 0 }, (b) => { deepest = Math.max(deepest, inside(m, b.x, b.z)); });
  assert.ok(deepest < -0.4, `${deepest.toFixed(2)}`); assert.ok(Math.abs(s.speed - 4) < 0.6, `${s.speed.toFixed(1)} m/s`); assert.ok(s.hits <= 1, `${s.hits} bumps`);
});

test('a bus whose tail swings against a standing bike shifts it, but not through a wall', () => {
  const m = car({ x: -3, dx: 0, hl: 6, hw: 1.27, yMax: 403.2, vx: 0.8, kind: 'bus' }), w = street(m); w.addWall(1.2, -20, 1.2, 20, { yMin: 399, yMax: 405 });
  const s = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  ride(w, s, 1.6, {}); assert.ok(s.x > 0 && inside(m, s.x, s.z) <= -0.44, `shifted to ${s.x.toFixed(2)}`);
  ride(w, s, 1.5, {}, (b) => assert.ok(b.x <= 1.2 - 0.44, `x ${b.x.toFixed(2)}: in the wall`));
  const z = s.z; m.vx = 0; ride(w, s, 3, { throttle: 1 }); assert.ok(s.z < z - 2, `not stuck: ${(z - s.z).toFixed(1)} m on`); assert.ok(s.x <= 1.2 - 0.44);
});

test('a car on the bridge above or in the street below is no obstacle', () => {
  for (const y of [406, 394]) { const w = street(car({ yMin: y, yMax: y + 1.5 })), s = createBikeState({ x: 0, z: 8, heading: 0 }, w); s.speed = 6; ride(w, s, 3, { throttle: 1 }); assert.ok(s.z < -4 && s.hits === 0, `at ${y}`); }
});

const NET = parseNetwork(read('network.json')), LINES = parseLines(read('lines.json')).lines;
test('the sim tells the bodies near the rider: each car once, a bus by its sections, where they are after the step', () => {
  const sim = createTraffic(NET, { seed: 9, maxCars: 150, heightAt: () => 0, lines: LINES, maxBuses: 8 }), view = { x: -150, z: -250 };
  let buses = 0;
  for (let i = 0; i < 60 * 40; i++) {
    sim.step(1 / 60, view); if (i % 120) continue;
    const c = sim.cars.find((o) => o.bus && o.secs.length && !buses) ?? sim.cars[i % sim.cars.length], all = sim.bodies(c.x, c.z, 25), own = all.filter((b) => b.car === c.id);
    assert.equal(own.length, c.bus ? BUS_SECTIONS[c.type].length : 1); if (c.bus) buses++;
    assert.ok(inside(own[0], c.x, c.z) > 0.7, 'around its middle'); assert.equal(own[0].kind, c.bus ? 'bus' : c.T.H > 2.2 ? 'van' : 'car');
    assert.ok(Math.abs(Math.hypot(own[0].vx, own[0].vz) - c.v) < 1e-6); assert.ok(own[0].yMax - own[0].yMin > 1.3);
    const nose = Math.max(...own.map((b) => (b.x - c.x) * Math.sin(c.heading) - (b.z - c.z) * Math.cos(c.heading) + b.hl)); // no air in front of it
    assert.ok(Math.abs(nose - c.front) < 0.02, `the nose at ${nose.toFixed(2)} m, not ${c.front.toFixed(2)}`);
    if (own.length < 2) assert.ok(Math.abs(2 * own[0].hl - c.T.L) < 0.02); else { const [a, b] = own; assert.ok(inside(b, a.x - a.dx * (a.hl + 0.1), a.z - a.dz * (a.hl + 0.1)) > 0, 'no gap at the bellows'); }
    for (const o of sim.cars) if (Math.hypot(o.x - c.x, o.z - c.z) < 15) assert.ok(all.some((b) => b.car === o.id), 'none is missing');
  }
  assert.ok(buses > 0, 'a bus among them');
});

test('chasing the traffic for minutes: the bike is never in a car', () => {
  const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 400, lines: LINES, maxBuses: 8 }), w = street(), s = createBikeState({ x: -150, z: -250, heading: 0 }, w);
  let deepest = -9, met = 0, prey = null, since = 0;
  for (let i = 0; i < 60 * 150; i++) {
    sim.step(1 / 60, { x: s.x, z: s.z }, s); w.moving = sim.bodies(s.x, s.z, 30);
    if (!prey || !sim.cars.includes(prey) || i - since > 60 * 12) { since = i; prey = sim.cars.filter((c) => c !== prey).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[i % 3] ?? null; }
    const want = prey ? Math.atan2(prey.x - s.x, -(prey.z - s.z)) : 0, d = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
    const input = { throttle: i - since < 90 && met ? -1 : 1, steer: Math.max(-1, Math.min(1, d * 2)), boost: true };
    for (let k = 0; k < 2; k++) stepBike(s, input, STEP, w);
    // (a car on a bridge carries the height of its deck: it may well drive over the bike in this flat street)
    for (const b of w.moving) if (b.yMin < s.y + 1.5 && b.yMax > s.y + 0.3) deepest = Math.max(deepest, inside(b, s.x, s.z));
    if (s.lastHit?.id === 'car' && s.hits > met) met = s.hits;
  }
  assert.ok(met > 8, `${met} bumps`); assert.ok(deepest < -0.2, `${deepest.toFixed(2)} m: at the least beside its body`);
});

test('a bus between the rider and the camera: the camera comes to the rider, the bus stays; it is never in a car', () => {
  const seen = (m) => {
    const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000), w = street(m), rig = createCameraRig({ THREE, camera, collision: w, heightfield: flat, state: 'ride' });
    const s = { x: 0, y: 400, z: 0, heading: 0, speed: 0, lean: 0, pitch: 0 }; rig.snap(s); for (let i = 0; i < 120; i++) rig.update(1 / 60, s);
    return camera.position;
  };
  const bus = car({ dx: 1, dz: 0, z: 3, hl: 9, hw: 1.27, yMax: 403.2, kind: 'bus' }), p = seen(bus); // across the street behind the rider
  assert.ok(p.z < 3 - 1.27 && inside(bus, p.x, p.z) < 0, `camera at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  const c = car({ z: 5, x: 0.3 }), q = seen(c); assert.ok(inside(c, q.x, q.z) < -0.2, `camera at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
});
