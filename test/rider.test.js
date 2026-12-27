// The rider (src/player/rider, public/data/rider): a real person's body on the bike. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { createBikeModel } from '../src/player/bike-model.js';
import { createCameraRig } from '../src/player/camera-rig.js';
import { parseRider } from '../src/player/rider/data.js';

const FILE = new URL('../public/data/rider/rider.bin.gz', import.meta.url);
const load = () => parseRider(gunzipSync(readFileSync(FILE)));
/** How much of one of the rider's meshes `camera` is shown: as the renderer asks, and then draws. */
const shown = (mesh, camera) => { mesh.onBeforeRender(null, null, camera); return Math.min(mesh.geometry.index.count, mesh.geometry.drawRange.count); };
const R = load(), B = R.rest.bones, I = Object.fromEntries(B.map((n, i) => [n, i]));

const RIDE = { speed: 5, pedalPhase: Math.PI / 2 };
const STATES = {
  ride: RIDE, brake: { ...RIDE, braking: true }, climb: { ...RIDE, speed: 2, pedalling: true, slope: 0.15, boosting: true },
  left: { ...RIDE, speed: 0.6, steer: -1 }, right: { ...RIDE, speed: 0.6, steer: 1 }, lean: { ...RIDE, speed: 12, steer: 0.4, lean: 0.5 },
};
/** A model with the rider on it, settled in a state; T = the last input of the solver. */
function rider(state, n = 180) {
  const m = createBikeModel(THREE);
  m.rider.setModel(load()); m.rider.show();
  const S = m.setRider(R.rest), solve = S.update, o = { m, S, T: null };
  S.update = (T) => { o.T = T; solve(T); };
  o.run = (s, k = n, dt = 1 / 60) => { for (let i = 0; i < k; i++) m.update(s, dt); return o; };
  return state ? o.run(state) : o;
}
const inv = R.bind.map((a) => new THREE.Matrix4().fromArray(a).invert());
/** Skinned vertices of the body, only those that belong to `bones` (weight > min). */
function skinned(S, bones, min = 0.5) {
  const { position: [p], skinIndex: [si], skinWeight: [sw] } = R.body.attributes, set = new Set(bones.map((b) => I[b]));
  const mats = S.M.map((m, i) => m.clone().multiply(inv[i])), out = [], v = new THREE.Vector3();
  for (let i = 0; i < p.length / 3; i++) {
    let own = 0;
    for (let k = 0; k < 4; k++) if (set.has(si[i * 4 + k])) own += sw[i * 4 + k] / 255;
    if (own < min) continue;
    const q = new THREE.Vector3();
    for (let k = 0; k < 4; k++) if (sw[i * 4 + k]) q.addScaledVector(v.fromArray(p, i * 3).applyMatrix4(mats[si[i * 4 + k]]), sw[i * 4 + k] / 255);
    out.push(q);
  }
  return out;
}
/** Signed distance of points to a bike mesh on one bone (dense samples with their triangle's normal; good near the surface). */
function solid(m, mesh, bone, keep = () => true, step = 0.0012) {
  const o = m.object3D.getObjectByName(mesh), g = o.geometry, ix = g.index.array, S = [], b = m.object3D.getObjectByName(bone), n = new THREE.Vector3();
  b.updateMatrix();
  const M = b.matrix.clone().multiply(o.skeleton.boneInverses[o.skeleton.bones.indexOf(b)]);
  for (let i = 0; i < ix.length; i += 3) {
    if (o.skeleton.bones[g.attributes.skinIndex.getX(ix[i])] !== b) continue;
    const t = new THREE.Triangle(...[0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, ix[i + j]).applyMatrix4(M)));
    if (!keep(t.a) || !(t.getArea() > 1e-9)) continue;
    t.getNormal(n);
    const k = Math.min(40, Math.ceil(Math.max(t.a.distanceTo(t.b), t.b.distanceTo(t.c), t.c.distanceTo(t.a)) / step));
    for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
      const a = u / k, c = v / k, e = 1 - a - c;
      S.push(t.a.x * a + t.b.x * c + t.c.x * e, t.a.y * a + t.b.y * c + t.c.y * e, t.a.z * a + t.b.z * c + t.c.z * e, n.x, n.y, n.z);
    }
  }
  return (P) => P.reduce((low, q) => {
    let d = 9, s = 1;
    for (let i = 0; i < S.length; i += 6) {
      const x = q.x - S[i], y = q.y - S[i + 1], z = q.z - S[i + 2], e = x * x + y * y + z * z;
      if (e < d) { d = e; s = x * S[i + 3] + y * S[i + 4] + z * S[i + 5] < 0 ? -1 : 1; }
    }
    return Math.min(low, Math.sqrt(d) * (d > 4e-4 ? 1 : s)); // farther than 2 cm the nearest triangle's side says nothing
  }, 9);
}
const bend = (o, a, b, c, d) => o.S.p[I[b]].clone().sub(o.S.p[I[a]]).angleTo(o.S.p[I[d]].clone().sub(o.S.p[I[c]])) * 180 / Math.PI;
const finger = (s, f) => [`${s} Finger${f}`, `${s} Finger${f}1`, `${s} Finger${f}2`];

test('rider file: within 1.5 MB, complete, finite, with the library\'s licence', () => {
  assert.ok(statSync(FILE).size < 1.5e6);
  assert.match(readFileSync(new URL('../public/data/rider/LICENSE-rocketbox.txt', import.meta.url), 'utf8'), /MIT License/);
  assert.equal(B.length, 58); assert.equal(R.bind.length, 58); // 56 of the skeleton, two eyelids
  for (const k of ['body', 'pack', 'helmet']) {
    const { attributes: A, index } = R[k], n = A.position[0].length / 3;
    assert.ok(index.every((i) => i < n), k);
    assert.ok(A.position[0].every(Number.isFinite));
    for (let i = 0; i < n; i++) assert.equal(A.skinWeight[0][i * 4] + A.skinWeight[0][i * 4 + 1] + A.skinWeight[0][i * 4 + 2] + A.skinWeight[0][i * 4 + 3], 255);
    assert.ok(A.skinIndex[0].every((b) => b < 58));
  }
  for (const k of ['color', 'normal']) assert.equal(String.fromCharCode(...R.images[k].subarray(8, 12)), 'WEBP');
});

test('rider: hands stay closed round the grips, at rest, braking and at both steering locks', () => {
  for (const [name, state] of Object.entries(STATES)) {
    const { S, T, m } = rider(state);
    ['L', 'R'].forEach((s, k) => {
      const grip = T.hands[k].clone().invert(), r = (v) => Math.hypot(v.y, v.z);
      for (let f = 0; f < 5; f++) {
        const p = skinned(S, finger(s, f)).map((v) => v.applyMatrix4(grip)).filter((v) => Math.abs(v.x) < 0.07);
        const near = Math.min(...p.map(r));
        assert.ok(near > 0.0165 - 0.003, `${name} ${s} finger ${f}: ${(near * 1000).toFixed(1)} mm from the bar's axis`);
        const braking = name === 'brake' && (f === 1 || (f === 2 && k === 1));
        if (!braking) assert.ok(near < 0.0165 + 0.003, `${name} ${s} finger ${f} touches the leather (${(near * 1000).toFixed(1)} mm)`);
      }
      // the thumb's tip is under the bar, the fingertips come round from the front
      const thumb = skinned(S, [`${s} Finger02`]).map((v) => v.applyMatrix4(grip));
      assert.ok(thumb.reduce((a, v) => a + v.z, 0) / thumb.length > 0, `${name} ${s}: thumb under the bar`);
      // no gap at the wrist
      const w = S.p[I[`${s} Hand`]], e = S.p[I[`${s} Forearm`]];
      assert.ok(Math.abs(w.distanceTo(e) - S.side[k].FA) < 0.006, `${name} ${s}: forearm ends at the wrist (${((w.distanceTo(e) - S.side[k].FA) * 1000).toFixed(1)} mm)`);
    });
    m.dispose();
  }
});

test('rider: braking stretches index and middle finger to the right lever, the index finger to the left one', () => {
  const o = rider(RIDE), at = () => ['L', 'R'].map((s, k) => [1, 2, 3, 4].map((f) => o.S.p[I[`${s} Finger${f}2`]].clone().applyMatrix4(o.T.hands[k].clone().invert())));
  const a = at(); o.run({ ...RIDE, braking: true }); const b = at();
  const moved = a.map((h, k) => h.map((v, f) => v.distanceTo(b[k][f]) > 0.008));
  assert.deepEqual(moved, [[true, false, false, false], [true, true, false, false]]);
  o.m.dispose();
});

test('rider: the fingers go over the brake lever without touching it and stay on the blade while it moves', () => {
  for (const [s, f] of [['L', 1], ['R', 1], ['R', 2]]) {
    const o = rider(RIDE);
    let reach = 9, off = 0, deep = 0;
    for (let i = 0; i < 40; i++) {
      o.run({ ...RIDE, braking: true }, 1, 1 / 90);
      const d = solid(o.m, 'bike-metal', `lever${s}`)(skinned(o.S, finger(s, f)));
      if (o.T.pull < 0.36) reach = Math.min(reach, d); else deep = Math.min(deep, d);
      if (o.T.pull > 0.42) off = Math.max(off, d);
    }
    assert.ok(o.T.pull > 0.9);
    assert.ok(reach > 0.0015, `${s}${f}: ${(reach * 1000).toFixed(1)} mm from the lever on the way`);
    assert.ok(deep > -0.0013 && off < 0.0013, `${s}${f}: pad ${(deep * 1000).toFixed(1)} … ${(off * 1000).toFixed(1)} mm from the blade`);
    o.m.dispose();
  }
});

test('rider: pushing up and down stairs the wrists stay under 50° and the elbow never flips', () => {
  const o = rider({ speed: 1.3, pushing: true, pitch: -0.5 }), last = new THREE.Vector3().copy(o.S.p[I['L Forearm']]);
  for (let pitch = -0.5; pitch <= 0.6; pitch += 0.02) {
    o.run({ speed: 1.3, pushing: true, pitch }, 3);
    for (const s of ['L', 'R']) { const a = bend(o, `${s} Forearm`, `${s} Hand`, `${s} Hand`, `${s} Finger2`); assert.ok(a < 50, `${s} wrist ${a.toFixed(0)}° at pitch ${pitch.toFixed(2)}`); }
    const e = o.S.p[I['L Forearm']], d = e.distanceTo(last); last.copy(e);
    assert.ok(d < 0.09, `elbow moves ${(d * 1000).toFixed(0)} mm at pitch ${pitch.toFixed(2)}`);
  }
  // the right hand lies on the saddle
  o.run({ speed: 1.3, pushing: true }, 60);
  const saddle = solid(o.m, 'bike-rubber', 'frame', (v) => v.y > 0.86 && v.y < 0.99 && v.z > 0.15 && v.z < 0.5, 0.003);
  for (let f = 0; f < 5; f++) { const d = saddle(skinned(o.S, finger('R', f))); assert.ok(Math.abs(d) < 0.003, `finger ${f} ${(d * 1000).toFixed(1)} mm from the saddle`); }
  o.m.dispose();
});

test('rider: over the frame and down on the foot: shin clear of the seat tube, no locked knee, sole on the ground, slow lift', () => {
  for (const pedalPhase of [Math.PI / 2, 0]) for (const off of [true, false]) {
    const o = rider({ speed: 1, pedalPhase, pushing: !off });
    const tubes = solid(o.m, 'bike-paint', 'frame', (v) => Math.abs(v.x) < 0.035 && v.z > -0.42 && v.z < 0.3 && v.y > 0.3, 0.008);
    for (let i = 0; i < 36; i++) {
      o.run({ speed: 1, pedalPhase, pushing: off }, 1);
      const knee = bend(o, 'L Thigh', 'L Calf', 'L Calf', 'L Foot');
      assert.ok(knee > 11, `left knee ${knee.toFixed(0)}° from straight`);
      if (i % 3 === 0) { const d = tubes(skinned(o.S, ['R Foot', 'R Toe0', 'R Calf']).filter((_, j) => j % 4 === 0)); assert.ok(d > 0.004, `right leg ${(d * 1000).toFixed(1)} mm from the frame`); }
    }
    o.m.dispose();
  }
  const o = rider({ speed: 0, stopTimer: 5 }), sole = () => {
    o.m.object3D.updateMatrixWorld(true); // the bike leans on that leg
    return Math.min(...skinned(o.S, ['L Foot', 'L Toe0']).map((v) => v.applyMatrix4(o.m.object3D.getObjectByName('rider-body').parent.matrixWorld).y));
  };
  let y = sole();
  assert.ok(Math.abs(y) < 0.005, `sole ${(y * 1000).toFixed(1)} mm above the ground`);
  for (let i = 0; i < 20; i++) { o.run({ speed: 1, pedalPhase: 1 }, 1); const n = sole(); assert.ok(n - y < 0.02, `foot lifts ${((n - y) * 1000).toFixed(0)} mm in frame ${i}`); y = n; }
  o.m.dispose();
});

test('rider: no foot on the ground while the bike still rolls (it would be dragged along), and it stays on it at a stop', () => {
  for (const speed of [0.2, 0.1, -0.2]) { const o = rider({ speed, stopTimer: 5 }); assert.equal(o.T.F, 0, `at ${speed} m/s`); o.m.dispose(); }
  const o = rider({ speed: 0, stopTimer: 5 }); assert.equal(o.T.F, 1); o.m.dispose();
});

test('rider: first person looks out of the person\'s own eyes', () => {
  const o = rider(RIDE), e = o.m.getEye(new THREE.Vector3()), c = new THREE.Vector3();
  for (const s of ['L', 'R']) c.addScaledVector(o.S.p[I[`${s} Lid`]], 0.5);
  o.m.object3D.updateMatrixWorld(true);
  assert.ok(e.distanceTo(c) < 0.03, `${(e.distanceTo(c) * 1000).toFixed(0)} mm from the eyes`);
  const was = e.clone(); o.m.setFirstPerson(true); o.run(RIDE, 1);
  assert.ok(o.m.getEye(e).distanceTo(was) < 0.002);
  // changing from the chase camera and back: the head goes just before the camera enters it and is back once it is out
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 1e4), st = { ...RIDE, x: 0, y: 0, z: 0, heading: 0, pitch: 0, lean: 0, steer: 0 };
  const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), player: { model: o.m }, heightfield: { getHeight: () => 0 }, events: { emit() {}, on() {} }, state: 'ride' });
  const helmet = o.m.object3D.getObjectByName('rider-helmet');
  for (let i = 0; i < 60; i++) rig.update(1 / 60, st);
  assert.ok(shown(helmet, camera) > 0 && !rig.inHead);
  for (const to of ['first', 'chase']) {
    rig.setMode(to);
    for (let i = 0; i < 70; i++) {
      rig.update(1 / 60, st);
      const d = camera.position.distanceTo(o.m.getEye(e));
      assert.equal(shown(helmet, camera) > 0, d >= 0.55, `${to}, frame ${i}: camera ${d.toFixed(2)} m from the eye`);
    }
    if (to === 'first') {
      const d = () => camera.position.distanceTo(o.m.getEye(e)), go = () => { for (let i = 0; i < 90; i++) rig.update(1 / 60, st); };
      assert.ok(d() < 0.4, `${d().toFixed(2)} m from the eyes, looking ahead`);
      const body = o.m.object3D.getObjectByName('rider-body'), own = o.m.object3D.getObjectByName('rider-own');
      assert.ok(own.visible && shown(own, camera) > 3000 && !shown(body, camera), 'from within the chest: forearms, hands and legs');
      for (const [x, y] of [[300, 0], [0, 200], [0, -300]]) { // a head turns round its neck: the eyes move 0.19 m for each radian
        rig.look.hold(); rig.look.drag(x, y); go();
        const { yaw, pitch } = rig.look; assert.ok(Math.hypot(yaw, pitch) > 0.4 && d() < 0.19 * Math.hypot(yaw, pitch) + 0.02, `where the eyes are with the head turned by ${yaw.toFixed(2)}, ${pitch.toFixed(2)}: ${d().toFixed(3)} m`);
        assert.ok(!own.visible && shown(body, camera) === R.body.headless, `${x}, ${y}: with the head turned one sees one's own body`);
        rig.look.reset(); go();
      }
    }
  }
  o.m.dispose();
});

/** The camera with a rider on the bike; ride(state, s) goes on for s seconds, at 60 pictures a second */
function eyes(mode, state = {}) {
  const o = rider({ ...RIDE, ...state }), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.06, 1e4), toasts = [];
  const st = { ...RIDE, x: 0, y: 0, z: 0, heading: 0, pitch: 0, lean: 0, steer: 0, ...state };
  const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), view: { mode }, player: { model: o.m }, heightfield: { getHeight: () => 0 }, events: { emit: (n, e) => toasts.push(n, e), on() {} }, state: 'ride' });
  const place = () => { o.m.object3D.position.set(st.x, st.y, st.z); o.m.object3D.rotation.y = -st.heading; o.m.object3D.updateMatrixWorld(true); };
  const ride = (seconds, each = () => {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { st.x += Math.sin(st.heading) * st.speed / 60; st.z -= Math.cos(st.heading) * st.speed / 60; o.run(st, 1); place(); rig.update(1 / 60, st); each(i / 60); }
  };
  place(); const v = new THREE.Vector3(), deg = 180 / Math.PI;
  return { o, st, rig, camera, toasts, ride,
    roll: () => Math.asin(camera.matrixWorld.elements[1]) * deg, up: () => -Math.asin(camera.matrixWorld.elements[9]) * deg,
    aside: () => { camera.getWorldDirection(v); return Math.atan2(v.x, -v.z) * deg - st.heading * deg; },
    bar: () => o.m.getBar(new THREE.Vector3()).project(camera), eye: () => camera.position.distanceTo(o.m.getEye(v)), behind: () => (camera.position.z - st.z) };
}

/** The elbows, where the sleeves of one's own arms end: never up in the picture. */
function sleeves(e, what) {
  for (const n of ['L Forearm', 'R Forearm']) {
    const q = e.o.S.p[I[n]].clone().applyMatrix4(e.o.m.object3D.getObjectByName('rider-body').parent.matrixWorld), front = q.clone().applyMatrix4(e.camera.matrixWorldInverse).z < -0.05;
    q.project(e.camera); assert.ok(!front || q.y < -0.7 || Math.abs(q.x) > 1, `${what}: ${n} at ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`);
  }
}

test('first person: in a turn the horizon stays almost level and the bar stays in the picture', () => {
  for (const lean of [0.57, -0.57, 0.3]) {
    const e = eyes('first', { speed: 5, lean, steer: Math.sign(lean) * 0.6 }); e.rig.snap(e.st); e.ride(1.5);
    assert.ok(Math.abs(e.roll()) < 4.5, `leaning ${lean}: the horizon at ${e.roll().toFixed(1)}°`);
    const b = e.bar(); assert.ok(Math.abs(b.x) < 0.2 && b.y > -1 && b.y < -0.4, `leaning ${lean}: the bar at ${b.x.toFixed(2)}, ${b.y.toFixed(2)}`);
    sleeves(e, `leaning ${lean}`);
    e.o.m.dispose();
  }
});

test('first person: walking the bike uphill one looks up the street, not at the ground', () => {
  const e = eyes('first', { speed: 1.2, pitch: 0.12, pushing: true, pedalling: false }); e.rig.snap(e.st); e.ride(1.5);
  assert.ok(e.up() > -7 && e.up() < 8, `${e.up().toFixed(1)}° up`); assert.ok(Math.abs(e.aside()) < 9, `${e.aside().toFixed(1)}° off the street`);
  sleeves(e, 'walking');
  e.o.m.dispose();
});

test('the opening flight lands behind the rider, then the view glides into their eyes', () => {
  const e = eyes('first', { speed: 0, stopTimer: 5 });
  e.rig.arrive(); e.rig.snap(e.st);
  assert.ok(e.behind() > 2 && !e.rig.inHead, 'behind the rider'); e.ride(3); assert.ok(e.behind() > 2, 'time to see them');
  let was = e.camera.position.clone(), most = 0;
  e.ride(3, () => { most = Math.max(most, e.camera.position.distanceTo(was)); was = e.camera.position.clone(); });
  assert.ok(e.rig.inHead && e.rig.mode === 'first' && e.eye() < 0.45, `${e.eye().toFixed(2)} m from the eyes`);
  assert.ok(most < 0.12, `a step of ${most.toFixed(2)} m`); assert.deepEqual(e.toasts, []);
  e.o.m.dispose();
});

test('the opening: whoever rides off is in the saddle at once; who rides behind the bike stays there', () => {
  const e = eyes('first', { speed: 0 }); e.rig.arrive(); e.rig.snap(e.st); e.ride(0.5); e.st.speed = 4; e.ride(2.4);
  assert.ok(e.rig.inHead, 'in the saddle'); e.o.m.dispose();
  const c = eyes('chase', { speed: 0 }); c.rig.arrive(); c.rig.snap(c.st); c.ride(7); assert.equal(c.rig.mode, 'chase'); assert.ok(c.behind() > 2); c.o.m.dispose();
});

test('changing the view while riding, the camera comes along and does not stay behind', () => {
  const e = eyes('chase', { speed: 8 }); e.rig.snap(e.st); e.ride(2); const far = e.behind(); let most = 0;
  for (const to of ['first', 'chase']) { e.rig.setMode(to); e.ride(1, () => { most = Math.max(most, e.behind()); }); }
  assert.ok(most < far + 0.6, `${most.toFixed(1)} m behind instead of ${far.toFixed(1)}`); e.o.m.dispose();
});

test('rider: feet stay on the pedals all the way round, legs neither overstretched nor locked', () => {
  const o = rider(RIDE), J = I;
  for (let i = 0; i < 24; i++) {
    const ph = i / 24 * 2 * Math.PI;
    o.run({ ...RIDE, pedalling: true, pedalPhase: ph }, 1);
    ['L', 'R'].forEach((s, k) => {
      const a = ph + (k ? 0 : Math.PI), foot = o.S.p[J[`${s} Foot`]], q = o.S.q[J[`${s} Foot`]];
      const pedal = new THREE.Vector3(0.138 * (k ? 1 : -1), 0.28 + 0.17 * Math.cos(a), 0.12 - 0.17 * Math.sin(a));
      const local = pedal.sub(foot).applyAxisAngle(new THREE.Vector3(1, 0, 0), -o.S.side[k].fp);
      assert.ok(Math.abs(local.y + 0.121) < 0.004 && Math.abs(local.z + 0.104) < 0.004, `${s} at ${i}: pedal under the ball of the foot ${local.toArray().map((v) => v.toFixed(3))}`);
      const knee = o.S.p[J[`${s} Calf`]], hip = o.S.p[J[`${s} Thigh`]];
      const ang = knee.clone().sub(hip).angleTo(foot.clone().sub(knee)) * 180 / Math.PI; // 0 = straight
      assert.ok(ang > 12 && ang < 125, `${s} knee ${ang.toFixed(0)}°`);
      assert.ok(q.length() > 0.999);
    });
  }
  o.m.dispose();
});

test('rider: elbows stay out of the chest, knees clear of the bar', () => {
  const chest = new THREE.Quaternion(), v = new THREE.Vector3();
  for (const [name, state] of Object.entries(STATES)) {
    const o = rider(state, 120);
    for (let i = 0; i < 12; i++) {
      o.run({ ...state, pedalPhase: i / 12 * 2 * Math.PI }, 1);
      chest.copy(o.S.q[I.Spine2]).invert();
      for (const s of ['L', 'R']) {
        v.copy(o.S.p[I[`${s} Forearm`]]).sub(o.S.p[I.Spine2]).applyQuaternion(chest);
        assert.ok(v.y < -0.42 || (v.x / 0.2) ** 2 + (v.z / 0.15) ** 2 > 1, `${name} ${s} elbow in the chest`);
        for (const h of o.T.hands) {
          v.copy(o.S.p[I[`${s} Calf`]]).applyMatrix4(h.clone().invert());
          assert.ok(Math.abs(v.x) > 0.06 || Math.hypot(v.y, v.z) > 0.085, `${name} ${s} knee at the grip: ${v.toArray().map((x) => x.toFixed(3))}`);
        }
      }
    }
    o.m.dispose();
  }
});

test('rider: getting off, pushing and getting on again without jumps; walking feet do not slide', () => {
  const o = rider({ speed: 1, pedalPhase: 1 }), prev = o.S.p.map((p) => p.clone());
  let worst = 0, slide = 0, held = null;
  for (let i = 0; i < 240; i++) {
    o.run({ speed: 1, pushing: i < 160, pedalPhase: 1 }, 1);
    for (let j = 0; j < 22; j++) { worst = Math.max(worst, o.S.p[j].distanceTo(prev[j])); prev[j].copy(o.S.p[j]); }
    if (i > 60 && i < 150) { // the lower foot moves back with the ground: 1 m/s
      const f = ['L Foot', 'R Foot'].map((n) => o.S.p[I[n]]), k = f[0].y < f[1].y ? 0 : 1;
      if (held?.k === k && f[k].y < 0.115 && held.y < 0.115) slide = Math.max(slide, Math.abs(f[k].z - held.z - 1 / 60));
      held = { k, z: f[k].z, y: f[k].y };
    }
  }
  assert.ok(worst < 0.12, `largest step of a joint in one frame ${worst.toFixed(3)} m`);
  assert.ok(slide < 0.006, `slide ${slide.toFixed(4)} m per frame`);
  o.m.dispose();
});

test('first person: the eyes are on the town, the hands on the bar at the lower edge, and the sleeves end in an elbow', () => {
  const G = R.body, own = G.own, [sw] = G.attributes.skinWeight, pos = G.attributes.position[0];
  assert.ok(own.index.length > 3000 && own.index.length < G.index.length);
  const key = (v) => `${pos[v * 3].toFixed(4)},${pos[v * 3 + 1].toFixed(4)},${pos[v * 3 + 2].toFixed(4)}`;
  const rims = (index) => { const n = new Map(); for (let i = 0; i < index.length; i += 3) for (let c = 0; c < 3; c++) { const p = index[i + c], q = index[i + (c + 1) % 3], k = [key(p), key(q)].sort().join('|'); n.set(k, n.has(k) ? null : [p, q]); } return n; };
  const whole = rims(G.index), sleeve = new Set(['L', 'R'].flatMap((s) => ['Forearm', 'ForeTwist', 'UpperArm', 'UpperTwist'].map((b) => I[`${s} ${b}`]))), si = G.attributes.skinIndex[0];
  const arm = (v) => [0, 1, 2, 3].some((k) => sw[v * 4 + k] > 60 && sleeve.has(si[v * 4 + k]));
  const cut = [...rims(own.index)].filter(([k, e]) => e && !whole.get(k) && e.every(arm)).map(([, e]) => e); // edges where the sleeve went on
  assert.ok(cut.length > 20, `${cut.length} edges round the two ends`);
  const states = { stand: { speed: 0, stopTimer: 5 }, roll: RIDE, pedal: { ...RIDE, pedalling: true }, brake: STATES.brake, climb: STATES.climb, lean: STATES.lean };
  for (const [name, s] of Object.entries(states)) {
    const o = rider(s), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.06, 1e4), st = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, lean: 0, steer: 0, ...s };
    const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), player: { model: o.m }, heightfield: { getHeight: () => 0 }, events: { emit() {}, on() {} }, state: 'ride' });
    rig.setMode('first'); for (let i = 0; i < 180; i++) { o.run(st, 1); rig.update(1 / 60, st); }
    o.m.object3D.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const mesh = o.m.object3D.getObjectByName('rider-own'), frame = mesh.parent.matrixWorld, at = (v) => v.applyMatrix4(frame).project(camera);
    const far = new THREE.Vector3(0, camera.position.y, -1e3).project(camera), horizon = (1 - far.y) / 2;
    assert.ok(horizon > 0.36 && horizon < 0.48, `${name}: the horizon at ${(horizon * 100).toFixed(0)} % from the top`);
    if (!s.steer) { const h = ['L Hand', 'R Hand'].map((b) => at(o.S.p[I[b]].clone())); assert.ok(h.every((p) => Math.abs(p.x) < 0.9 && p.y < -0.6) && Math.max(...h.map((p) => p.y)) > -0.95, `${name}: hands at ${h.map((p) => p.toArray().slice(0, 2).map((x) => x.toFixed(2)))}`); }
    const bones = mesh.skeleton.bones.map((b, i) => b.matrixWorld.clone().multiply(mesh.skeleton.boneInverses[i])), a = new THREE.Vector3();
    const place = (v) => { const out = new THREE.Vector3(); a.fromArray(pos, v * 3); let all = 0; for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k]; if (w) { out.addScaledVector(a.clone().applyMatrix4(bones[own.skinIndex[v * 4 + k]]), w); all += w; } } return out.multiplyScalar(1 / all); };
    for (const [p, q] of cut) { const d = place(p).distanceTo(place(q)); assert.ok(d < 0.002, `${name}: a sleeve is open, ${(d * 1000).toFixed(0)} mm`); }
    rig.look.hold(); rig.look.drag(0, 2000); for (let i = 0; i < 90; i++) rig.update(1 / 60, st);
    camera.updateMatrixWorld(true); if (name === 'roll') { const p = at(o.S.p[I['R Hand']].clone()); assert.ok(p.y > -0.75, `the head goes down to the bar on request, ${p.y.toFixed(2)}`); }
    rig.dispose(); o.m.dispose();
  }
});

test('rider: the stand-in is the picture until the file is there, then gives way in one step', () => {
  const m = createBikeModel(THREE), get = (n) => m.object3D.getObjectByName(n);
  assert.equal(m.rider.on, false);
  assert.ok(get('bike-skin').visible && get('bike-cloth').visible);
  assert.equal(get('rider-body').geometry.index.count, 3);
  m.update(RIDE, 1 / 60);
  m.setFirstPerson(true);
  m.rider.setModel(load()); m.update(RIDE, 1 / 60);
  assert.ok(get('bike-skin').visible, 'still the stand-in');
  m.rider.show();
  assert.ok(!get('bike-skin').visible && !get('bike-cloth').visible);
  assert.ok(Number.isFinite(get('bike-paint').geometry.drawRange.count), 'old helmet cut out of the paint');
  m.setFirstPerson(false);
  for (const n of ['body', 'pack', 'helmet']) shown(get(`rider-${n}`), null);
  let calls = 0, tris = 0;
  m.object3D.traverse((o) => { if (o.isMesh && o.visible) { calls++; tris += Math.min(o.geometry.index.count, o.geometry.drawRange.count) / 3; } });
  console.log(`bike with rider: ${tris} triangles, ${calls} draw calls`);
  assert.ok(calls <= 8 && tris <= 90000);
  m.dispose();
  assert.equal(get('rider-body'), undefined);
});

test('rider: their own eyes see the whole person but the head; the sun and the mirror of the lake see that too (w20: the shadow had arms and legs, and light between them)', () => {
  const m = createBikeModel(THREE), get = (n) => m.object3D.getObjectByName(`rider-${n}`), eye = new THREE.PerspectiveCamera(), mirror = new THREE.PerspectiveCamera();
  m.rider.setModel(load()); m.rider.show(); m.update(RIDE, 1 / 60);
  const all = (n) => R[n].index.length, parts = ['body', 'pack', 'helmet'];
  m.setFirstPerson(true, eye);
  assert.deepEqual(parts.map((n) => shown(get(n), eye)), [R.body.headless, all('pack'), 0]);
  assert.deepEqual(parts.map((n) => shown(get(n), mirror)), parts.map(all), 'the mirror');
  for (const n of parts) {
    const mesh = get(n); shown(mesh, eye);
    assert.ok(mesh.visible && mesh.castShadow, n);
    mesh.onBeforeShadow(null, mesh, eye, null, mesh.geometry);
    assert.ok(mesh.geometry.drawRange.count >= all(n), `the shadow of the ${n}`);
  }
  // looking ahead the camera stands behind the eyes, in the chest: only forearms, hands and legs, for this camera only
  const own = get('own'); assert.ok(!own.visible && !own.castShadow);
  m.setFirstPerson(true, eye, true);
  assert.deepEqual(parts.map((n) => shown(get(n), eye)), [0, 0, 0]);
  assert.ok(own.visible && shown(own, eye) === R.body.own.index.length);
  assert.deepEqual([shown(own, mirror), ...parts.map((n) => shown(get(n), mirror))], [0, ...parts.map(all)], 'the mirror');
  for (const n of parts) { const mesh = get(n); shown(mesh, eye); mesh.onBeforeShadow(null, mesh, eye, null, mesh.geometry); assert.ok(mesh.visible && mesh.castShadow && mesh.geometry.drawRange.count >= all(n), `the shadow of the ${n}`); }
  m.setFirstPerson(false, eye);
  assert.deepEqual(parts.map((n) => shown(get(n), eye)), parts.map(all), 'from outside');
  assert.ok(!own.visible);
  m.dispose();
});

test('rider: what their own eyes see of the body has no head or neck, has a chest, and is closed at the collar (w20)', () => {
  const { index, headless, attributes: A } = R.body, P = A.position[0], W = (v, re) => { let w = 0; for (let k = 4 * v; k < 4 * v + 4; k++) if (re.test(B[A.skinIndex[0][k]])) w += A.skinWeight[0][k]; return w / 255; };
  const at = (v) => [0, 1, 2].map((k) => Math.round(P[3 * v + k] * 2e3)).join(), E = new Map(); let chest = 0;
  assert.ok(headless % 3 === 0 && index.length - headless > 9000, `${(index.length - headless) / 3} triangles of head and neck`);
  for (let t = 0; t < headless; t += 3) {
    if (W(index[t], /^Spine/) > 0.5) chest++;
    for (let k = 0; k < 3; k++) {
      const a = index[t + k], b = index[t + (k + 1) % 3];
      assert.ok(W(a, /^(Head|Neck|[LR] Lid)$/) <= 0.5, `corner ${a} is head`);
      const [p, q] = [at(a), at(b)]; if (P[3 * a + 1] > 1.5 && Math.abs(P[3 * a]) < 0.1 && p !== q) { E.set(`${p}|${q}`, (E.get(`${p}|${q}`) ?? 0) + 1); }
    }
  }
  assert.ok(chest > 1000, `${chest} triangles of chest and back`);
  const open = [...E.keys()].filter((e) => { const [p, q] = e.split('|'); return !E.has(`${q}|${p}`) && +q.split(',')[1] > 3000 && Math.abs(+q.split(',')[0]) < 200; });
  assert.deepEqual(open, [], 'edges with nothing beyond them round the collar');
});

test('rider: garbage states never produce NaN', () => {
  const o = rider();
  for (const s of [{ speed: NaN, pedalPhase: Infinity, steer: NaN, lean: 1e9, pitch: -1e9, slope: NaN }, { speed: 26, steer: 1, lean: 0.62, pitch: 0.6, slope: 0.7, pedalling: true }, { speed: -1.4, pushing: true, pitch: 0.7 }]) {
    o.run(s, 40); o.m.update(s, NaN); o.m.update(s, 1e6);
    assert.ok(o.S.M.every((m) => m.elements.every(Number.isFinite)), JSON.stringify(s));
  }
  o.m.dispose();
});
