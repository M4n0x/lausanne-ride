// The rider (src/player/rider, public/data/rider): a real person's body on the bike. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { createBikeModel } from '../src/player/bike-model.js';
import { parseRider } from '../src/player/rider/data.js';

const FILE = new URL('../public/data/rider/rider.bin.gz', import.meta.url);
const load = () => parseRider(gunzipSync(readFileSync(FILE)));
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
const finger = (s, f) => [`${s} Finger${f}`, `${s} Finger${f}1`, `${s} Finger${f}2`];

test('rider file: within 1.5 MB, complete, finite, with the library\'s licence', () => {
  assert.ok(statSync(FILE).size < 1.5e6);
  assert.match(readFileSync(new URL('../public/data/rider/LICENSE-rocketbox.txt', import.meta.url), 'utf8'), /MIT License/);
  assert.equal(B.length, 56); assert.equal(R.bind.length, 56);
  for (const k of ['body', 'pack', 'helmet']) {
    const { attributes: A, index } = R[k], n = A.position[0].length / 3;
    assert.ok(index.every((i) => i < n), k);
    assert.ok(A.position[0].every(Number.isFinite));
    for (let i = 0; i < n; i++) assert.equal(A.skinWeight[0][i * 4] + A.skinWeight[0][i * 4 + 1] + A.skinWeight[0][i * 4 + 2] + A.skinWeight[0][i * 4 + 3], 255);
    assert.ok(A.skinIndex[0].every((b) => b < 56));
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

test('rider: the stand-in is the picture until the file is there, then gives way in one step; first person shows arms and legs only', () => {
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
  assert.ok(!get('rider-helmet').visible && !get('rider-pack').visible);
  const arms = get('rider-body').geometry.drawRange.count;
  assert.ok(arms > 3000 && arms < R.body.index.length);
  m.setFirstPerson(false);
  assert.ok(get('rider-helmet').visible && get('rider-pack').visible);
  let calls = 0, tris = 0;
  m.object3D.traverse((o) => { if (o.isMesh && o.visible) { calls++; tris += Math.min(o.geometry.index.count, o.geometry.drawRange.count) / 3; } });
  console.log(`bike with rider: ${tris} triangles, ${calls} draw calls`);
  assert.ok(calls <= 8 && tris <= 90000);
  m.dispose();
  assert.equal(get('rider-body'), undefined);
});

test('rider: garbage states never produce NaN', () => {
  const o = rider();
  for (const s of [{ speed: NaN, pedalPhase: Infinity, steer: NaN, lean: 1e9, pitch: -1e9, slope: NaN }, { speed: 26, steer: 1, lean: 0.62, pitch: 0.6, slope: 0.7, pedalling: true }, { speed: -1.4, pushing: true, pitch: 0.7 }]) {
    o.run(s, 40); o.m.update(s, NaN); o.m.update(s, 1e6);
    assert.ok(o.S.M.every((m) => m.elements.every(Number.isFinite)), JSON.stringify(s));
  }
  o.m.dispose();
});
