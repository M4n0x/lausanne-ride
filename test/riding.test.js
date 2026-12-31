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

// ---------------------------------------------------------------------------------------------- braking
test('braking: hard in a bend the back wheel slides out and the bike comes round further; straight on, slowly, or by the robot\'s brake it does not', () => {
  const stop = (kmh, input, turn = 1) => { const w = flat(), s = at(kmh, w); ride(s, w, 0.7, { steer: turn, throttle: 1 }); const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let most = 0, jump = 0, last = s.heading + s.slide, h = s.heading, turned = 0, dist = 0; ride(s, w, 2.5, { steer: turn, ...input }, (b) => { most = Math.max(most, b.slide * (turn || 1)); jump = Math.max(jump, Math.abs(wrap(b.heading + b.slide - last))); last = b.heading + b.slide; turned += wrap(b.heading - h); h = b.heading; dist += Math.abs(b.speed) * STEP; assert.ok(Number.isFinite(b.x + b.z + b.heading)); }); return { most, jump, dist, turned: Math.abs(turned), s }; };
  for (const turn of [1, -1]) {
    const a = stop(28, { throttle: -1 }, turn), b = stop(28, { brake: true }, turn);
    assert.ok(a.most > 0.25 && a.most < 0.6, `the back is ${(a.most * DEG).toFixed(0)}° out`); assert.ok(a.turned > 1.2 * b.turned, `round by ${(a.turned * DEG).toFixed(0)}° instead of ${(b.turned * DEG).toFixed(0)}°`);
    assert.ok(a.jump < 0.06, `never at once: ${(a.jump * DEG).toFixed(1)}° in a step`); assert.ok(Math.abs(a.s.slide) < 0.01 && a.s.skid === 0, 'over when it stands'); assert.equal(b.most, 0, 'not with the robot\'s brake');
    assert.ok(a.dist < 6, `stopped after ${a.dist.toFixed(1)} m`);
  }
  assert.equal(stop(28, { throttle: -1 }, 0).most, 0, 'straight on'); assert.equal(stop(11, { throttle: -1 }).most, 0, 'slowly');
});

test('braking: S held to a stop stands still for a moment; pressed again it walks the bike back at once', () => {
  const w = flat(), s = at(28, w); let stood = null, back = null;
  ride(s, w, 4, { throttle: -1 }, (b, t) => { if (stood === null && b.speed === 0) stood = t; if (back === null && b.speed < -0.01) back = t; });
  assert.ok(stood < 1.4 && back - stood > 0.9, `stopped after ${stood?.toFixed(2)} s, went back ${(back - stood).toFixed(2)} s later`);
  const a = at(28, w); ride(a, w, 1.5, { throttle: -1 }); ride(a, w, 0.05, {}); ride(a, w, 0.4, { throttle: -1 }); assert.ok(a.speed < -0.1, 'let go and pressed again');
});

test('braking, through Sam\'s eyes: the view dips and comes back; the horizon stays level, the hands in the picture; still for who asked for less motion', () => {
  const dip = () => {
    const o = sam({ speed: 28 / 3.6 }); o.go(0.8); const up = () => -Math.asin(o.camera.matrixWorld.elements[9]) * DEG, before = up(); let low = 9, roll = 0, high = -9;
    o.go(1.3, { throttle: -1 }, (t) => { low = Math.min(low, up()); if (t > 1.1) high = Math.max(high, up()); roll = Math.max(roll, Math.abs(Math.asin(o.camera.matrixWorld.elements[1]) * DEG)); for (const n of ['L Hand', 'R Hand']) { const p = o.seen(n); assert.ok(p && Math.abs(p.x) < 0.9 && p.y > -1 && p.y < -0.35, `${n} at ${p?.y.toFixed(2)}`); } });
    o.go(1); const after = up(); o.end(); return { down: before - low, after: Math.abs(after - before), roll, high: high - before };
  };
  const a = dip(); assert.ok(a.down > 1.6 && a.down < 4, `dips by ${a.down.toFixed(1)}°`); assert.ok(a.after < 0.3 && a.roll < 0.5, JSON.stringify(a));
  globalThis.matchMedia = () => ({ matches: true }); try { assert.ok(dip().down < 0.3); } finally { delete globalThis.matchMedia; }
});

test('braking: rolling down a steep street with the brakes dragging, the view does not hang down', () => {
  const w = new CollisionWorld({ getHeight: (x, z) => 1000 + 0.35 * z, lakeLevel: 372.13 }), o = sam({ w, speed: 11 }); o.go(3); assert.ok(o.st.braking); const e = o.camera.matrixWorld.elements, up = -Math.asin(e[9]) * DEG;
  const c = sam({ w, speed: 11 }); globalThis.matchMedia = () => ({ matches: true }); let still; try { const d = sam({ w, speed: 11 }); d.go(3); still = -Math.asin(d.camera.matrixWorld.elements[9]) * DEG; d.end(); } finally { delete globalThis.matchMedia; }
  assert.ok(Math.abs(up - still) < 0.5, `${up.toFixed(1)}° against ${still.toFixed(1)}°`); o.end(); c.end();
});

test('braking: the sliding wheel leaves a mark on the ground that fades; none without sliding', async () => {
  const { createMarks } = await import('../src/player/marks.js'), marks = createMarks(THREE, { life: 5 }), drawn = () => marks.mesh.geometry.drawRange.count / 6;
  for (let i = 0; i < 40; i++) { marks.roll({ x: i * 0.1, y: 2, z: 0 }, i >= 10 && i < 30 ? 1 : 0); marks.update(1 / 60); }
  assert.ok(marks.length > 1.5 && marks.length < 2.2, `${marks.length.toFixed(2)} m of mark`); assert.ok(drawn() > 5);
  const p = marks.mesh.geometry.attributes.position; for (let i = 0; i < drawn() * 4; i++) { assert.ok(p.getX(i) > 0.85 && p.getX(i) < 3.05 && Math.abs(p.getZ(i)) < 0.05 && p.getY(i) > 2 && p.getY(i) < 2.05, `${p.getX(i)}, ${p.getY(i)}, ${p.getZ(i)}`); }
  for (let i = 0; i < 400; i++) marks.update(1 / 60); assert.equal(marks.length, 0, 'gone'); assert.equal(drawn(), 0);
  // far more than there is room for: the oldest give way; a teleport is no mark
  for (let i = 0; i < 5000; i++) marks.roll({ x: i * 0.1, y: 0, z: 0 }, 1); const full = marks.length; marks.roll({ x: 9000, y: 0, z: 0 }, 1); assert.ok(marks.length <= full + 0.01); marks.dispose();
});

test('braking: the tyre is heard, loud when it slides, quiet when it only brakes, silent in the air and standing', async () => {
  const { scrub } = await import('../src/world/audio/mapping.js');
  assert.ok(scrub(7, 1, true, true).gain > 3 * scrub(7, 0, true, true).gain && scrub(7, 0, true, true).gain > 0.01); assert.equal(scrub(7, 0, false, true).gain, 0); assert.equal(scrub(7, 1, true, false).gain, 0); assert.equal(scrub(0, 0, true, true).gain, 0);
  assert.ok(Number.isFinite(scrub(NaN, NaN).gain + scrub(NaN, NaN).freq));
});
