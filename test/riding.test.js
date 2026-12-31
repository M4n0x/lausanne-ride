// How it feels to ride: turning, braking, hopping; what Sam's body and the view do with it. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, steerMax, PARAMS, STEP } from '../src/physics/bike-physics.js';
import { createBikeModel } from '../src/player/bike-model.js';
import { createCameraRig } from '../src/player/camera-rig.js';
import { parseRider } from '../src/player/rider/data.js';

const DEG = 180 / Math.PI, flat = () => new CollisionWorld({ getHeight: () => 1000, lakeLevel: 372.13 });
const load = () => parseRider(gunzipSync(readFileSync(new URL('../public/data/rider/rider.bin.gz', import.meta.url))));
const BONES = load().rest.bones, I = Object.fromEntries(BONES.map((n, i) => [n, i]));

/** Real physics, real body, real camera: go(seconds, input) rides on, 60 pictures a second. keep: m/s held. */
function sam({ w = flat(), mode = 'first', speed = 0, keep = false, aspect = 16 / 9 } = {}) {
  const m = createBikeModel(THREE), file = load(); m.rider.setModel(file); m.rider.show();
  const S = m.setRider(file.rest), st = createBikeState({ x: 0, z: 0, heading: 0 }, w), camera = new THREE.PerspectiveCamera(60, aspect, 0.06, 1e4);
  const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), view: { mode }, player: { model: m }, heightfield: w.hf, events: { emit() {}, on() {} }, state: 'ride' });
  const body = m.object3D.getObjectByName('rider-body').parent, v = new THREE.Vector3(), q = new THREE.Quaternion();
  const place = () => { m.object3D.parent?.updateMatrixWorld(true); root.position.set(st.x, st.y + st.yVisOffset, st.z); root.rotation.y = -st.heading; root.updateMatrixWorld(true); };
  const root = new THREE.Group(); root.add(m.object3D); st.speed = speed;
  const show = () => ({ ...st, y: st.y + st.yVisOffset });
  const o = {
    m, S, st, rig, camera, w,
    go(seconds, input = {}, each = () => {}) {
      for (let i = 0, n = Math.round(seconds * 60); i < n; i++) {
        for (let k = 0; k < 2; k++) { stepBike(st, { throttle: 0, steer: 0, brake: false, boost: false, ...input, hop: !!input.hop && i === 0 && k === 0 }, STEP, w); if (keep) st.speed = speed; }
        m.update(show(), 1 / 60); place(); rig.update(1 / 60, show()); each(i / 60);
      }
      return o;
    },
    /** Tilt to the right against the world, degrees. */
    tilt: (bone) => { v.set(0, 1, 0).applyQuaternion(q.copy(S.q[I[bone]])).transformDirection(body.matrixWorld); const h = st.heading; return Math.atan2(v.x * Math.cos(h) + v.z * Math.sin(h), v.y) * DEG; },
    bike: () => { v.set(0, 1, 0).transformDirection(body.matrixWorld); const h = st.heading; return Math.atan2(v.x * Math.cos(h) + v.z * Math.sin(h), v.y) * DEG; },
    /** Where a joint is in the picture: −1..1; behind the camera: null. */
    seen: (bone) => { const p = S.p[I[bone]].clone().applyMatrix4(body.matrixWorld); if (p.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.05) return null; return p.project(camera); },
    joint: (bone) => S.p[I[bone]].clone().applyMatrix4(body.matrixWorld),
    end() { rig.dispose(); m.dispose(); },
  };
  place(); rig.snap(show()); m.update(show(), 1 / 60);
  return o;
}
const ride = (st, w, seconds, input, each) => { for (let i = 0, n = Math.round(seconds / STEP); i < n; i++) { stepBike(st, { throttle: 0, steer: 0, brake: false, boost: false, ...input }, STEP, w); each?.(st, i * STEP); } return st; };
const at = (kmh, w = flat()) => { const s = createBikeState({ x: 0, z: 0, heading: 0 }, w); s.speed = kmh / 3.6; return s; };

// ---------------------------------------------------------------------------------------------- turning
test('turning: a key held down is the tightest bend at that speed, half of it is half the bend (no half that does nothing)', () => {
  for (const kmh of [8, 15, 25, 30, 45]) {
    const v = kmh / 3.6, full = v * Math.tan(steerMax(v)) / PARAMS.wheelbase, old = Math.min(v * Math.tan(PARAMS.maxSteerLow / (1 + (v / PARAMS.steerSpeedRef) ** 2)) / PARAMS.wheelbase, PARAMS.latAccelMax / v);
    assert.ok(Math.abs(full - old) < 1e-6, `${kmh} km/h: as tight as ever, ${(full * DEG).toFixed(1)} against ${(old * DEG).toFixed(1)}°/s`);
    const half = v * Math.tan(0.5 * steerMax(v)) / PARAMS.wheelbase; assert.ok(half / full > 0.42 && half / full < 0.52, `${kmh} km/h: half the way ${(half / full).toFixed(2)} of the bend`);
  }
});

test('turning: a short press is a small correction, and the bike does not fall into a bend', () => {
  for (const kmh of [20, 30, 45]) {
    const w = flat(), tap = at(kmh, w); let most = 0; ride(tap, w, 0.12, { steer: 1 }); ride(tap, w, 1, {}, (s) => { most = Math.max(most, s.lean); });
    assert.ok(most * DEG > 1.5 && most * DEG < 14, `${kmh} km/h: a tap leans ${(most * DEG).toFixed(0)}°`);
    const s = at(kmh, w), v = s.speed; let fastest = 0, last = 0, full = null;
    ride(s, w, 1.6, { steer: 1 }, (b, t) => { b.speed = v; fastest = Math.max(fastest, Math.abs(b.lean - last) / STEP); last = b.lean; if (full === null && b.lean * DEG > 30) full = t; });
    assert.ok(fastest * DEG < 115, `${kmh} km/h: tips at up to ${(fastest * DEG).toFixed(0)}°/s`); assert.ok(full > 0.4 && full < 0.85, `${kmh} km/h: fully leaning after ${full?.toFixed(2)} s`);
    // it answers at once all the same, and lets go at once
    const a = at(kmh, w); ride(a, w, 0.15, { steer: 1 }); const early = a.yawRate; assert.ok(early > 0.2 * PARAMS.latAccelMax / v, `${kmh} km/h: turns after 0.15 s`);
    ride(s, w, 0.1, {}); assert.ok(s.yawRate < 0.8 * PARAMS.latAccelMax / v, `${kmh} km/h: straightens 0.1 s after letting go`);
  }
});

test('turning: Sam stays over the bike: the chest tips less than the bike, the head stays nearly level', () => {
  for (const kmh of [12, 20, 30, 45]) for (const steer of [1, -1]) {
    const o = sam({ mode: 'chase', speed: kmh / 3.6, keep: true }).go(1.5, { steer }), what = `${kmh} km/h ${steer > 0 ? 'right' : 'left'}`;
    const bike = o.bike() * steer, chest = o.tilt('Spine2') * steer, head = o.tilt('Head') * steer;
    assert.ok(bike > 10, `${what}: the bike leans ${bike.toFixed(0)}°`);
    assert.ok(chest < bike - 1 && chest > 0.4 * bike, `${what}: chest ${chest.toFixed(0)}° with the bike at ${bike.toFixed(0)}°`);
    assert.ok(head < 0.45 * bike && head > -3, `${what}: head ${head.toFixed(0)}° with the bike at ${bike.toFixed(0)}°`);
    o.end();
  }
});

test('turning: the body moves smoothly, also when the key is let go or changed', () => {
  for (const kmh of [12, 25]) {
    const o = sam({ mode: 'chase', speed: kmh / 3.6, keep: true }); o.go(0.5);
    const names = ['Head', 'L Forearm', 'R Forearm', 'L UpperArm', 'R UpperArm'];
    let was = null, step = null, worst = 0, who = '';
    const each = () => { const p = names.map((n) => o.S.p[I[n]].clone()); if (was) { const d = p.map((a, i) => a.clone().sub(was[i])); if (step) d.forEach((a, i) => { const j = a.distanceTo(step[i]); if (j > worst) { worst = j; who = names[i]; } }); step = d; } was = p; };
    o.go(1, { steer: 1 }, each).go(0.6, {}, each).go(0.8, { steer: -1 }, each).go(0.8, { steer: 1 }, each);
    assert.ok(worst < 0.006, `${kmh} km/h: ${who} changes its way by ${(worst * 1000).toFixed(1)} mm from one picture to the next`);
    o.end();
  }
});

test('turning, through Sam\'s eyes: both hands stay on the bar in the picture, and no sleeve ends in it', () => {
  for (const aspect of [16 / 9, 4 / 3]) for (const kmh of [5, 8, 12, 18, 25, 35, 45]) for (const steer of [1, -1]) {
    const o = sam({ speed: kmh / 3.6, keep: true, aspect }), what = `${kmh} km/h ${steer > 0 ? 'right' : 'left'} ${aspect.toFixed(2)}`; let low = 1, elbow = -9;
    o.go(0.6).go(1.4, { steer }, () => {
      for (const n of ['L Hand', 'R Hand']) { const p = o.seen(n); assert.ok(p && Math.abs(p.x) < 0.98, `${what}: ${n} beside the picture`); low = Math.min(low, p.y); }
      for (const n of ['L Forearm', 'R Forearm']) { const p = o.seen(n); if (p && Math.abs(p.x) < 1) elbow = Math.max(elbow, p.y); }
    });
    assert.ok(low > -1, `${what}: a hand at ${low.toFixed(2)}, under the picture`); assert.ok(elbow < -0.86, `${what}: an elbow at ${elbow.toFixed(2)}, up in the picture`);
    o.end();
  }
});
