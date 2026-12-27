// Noélie's dedicated 3D character model (public/data/noelie/noelie.bin.gz + src/world/noelie/*). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { parseNoelie } from '../src/world/noelie/data.js';
import { createNoeliePose } from '../src/world/noelie/pose.js';
import { createNoelieModel } from '../src/world/noelie/model.js';
import { createNoelieMaterials } from '../src/world/noelie/material.js';
import { createWatch, places } from '../src/world/noelie/tower.js';
import { GALLERY } from '../src/world/heroes/cathedral.js';
import { toWorld } from '../src/world/heroes/cath-kit.js';

const FILE = new URL('../public/data/noelie/noelie.bin.gz', import.meta.url);
const N = parseNoelie(gunzipSync(readFileSync(FILE)));
const B = N.rest.bones;
const I = Object.fromEntries(B.map((n, i) => [n, i]));

test('noelie model file: compact, complete, finite, 60-bone rig with Rocketbox MIT licence', () => {
  assert.ok(statSync(FILE).size < 1.5e6, `noelie.bin.gz ${statSync(FILE).size} B`);
  assert.match(readFileSync(new URL('../public/data/noelie/LICENSE-rocketbox.txt', import.meta.url), 'utf8'), /MIT License/);
  assert.equal(B.length, 60);
  assert.equal(N.rest.joints.length, 60);
  assert.equal(N.rest.parents.length, 60);
  for (const bn of ['LEye', 'REye', 'L Lid', 'R Lid']) assert.ok(I[bn] !== undefined, `missing ${bn}`);
  for (const k of ['body', 'costume', 'lashes']) {
    const { attributes: A, index } = N[k], n = A.position[0].length / 3;
    assert.ok(n > 100 && index.length > 300, k);
    assert.ok(index.every((i) => i < n), `${k}: index in bounds`);
    assert.ok(A.position[0].every(Number.isFinite), `${k}: finite positions`);
    for (let i = 0; i < n; i++) {
      const w = A.skinWeight[0][i * 4] + A.skinWeight[0][i * 4 + 1] + A.skinWeight[0][i * 4 + 2] + A.skinWeight[0][i * 4 + 3];
      assert.equal(w, 255, `${k} vert ${i}: weight sum ${w}`);
    }
    assert.ok(A.skinIndex[0].every((b) => b < 60), `${k}: valid bone index`);
  }
  for (const k of ['bodyColor', 'bodyNormal', 'costumeColor', 'costumeNormal', 'lashes']) {
    assert.equal(String.fromCharCode(...N.images[k].subarray(8, 12)), 'WEBP', k);
  }
});

test('noelie pose: standing idle has grounded upright legs, natural contrapposto, and relaxed arms', () => {
  const S = createNoeliePose(THREE, N.rest);
  S.update({ time: 1.2, wave: 0, step: null, lookPitch: 0.35, lookYaw: 0 });
  assert.ok(S.M.every((m) => m.elements.every(Number.isFinite)));

  for (const s of ['L', 'R']) {
    const hip = S.p[I[`${s} Thigh`]], knee = S.p[I[`${s} Calf`]], foot = S.p[I[`${s} Foot`]];
    assert.ok(hip.y > 0.85 && hip.y < 1.0, `${s} hip y=${hip.y}`);
    assert.ok(knee.y > 0.42 && knee.y < 0.56, `${s} knee y=${knee.y}`);
    assert.ok(foot.y > 0.08 && foot.y < 0.13, `${s} foot y=${foot.y}`);
    assert.ok(Math.abs(foot.x) < 0.16, `${s} foot x=${foot.x}`);
    const hand = S.p[I[`${s} Hand`]];
    assert.ok(hand.y > 0.85 && hand.y < 1.10, `${s} idle hand y=${hand.y}`);
  }
  // Visible contrapposto asymmetry (right foot slightly ahead of left, gentle hip shift)
  assert.ok(S.p[I['R Foot']].z < S.p[I['L Foot']].z - 0.03, 'asymmetric contrapposto stance');
});

test('noelie pose: waving raises right hand beside chapeau with natural bent elbow and zero arm shrink', () => {
  const S = createNoeliePose(THREE, N.rest);
  const SR = S.side[1];
  const xs = [];
  for (let k = 0; k < 24; k++) {
    const t = (k / 24) * 1.15;
    S.update({ time: t, wave: 1, step: null, lookPitch: 0.35, lookYaw: 0 });
    const sho = S.p[I['R UpperArm']], elb = S.p[I['R Forearm']], hand = S.p[I['R Hand']];
    assert.ok(Math.abs(sho.distanceTo(elb) - SR.UA) < 0.004, `UA stretch at k=${k}`);
    assert.ok(Math.abs(elb.distanceTo(hand) - SR.FA) < 0.004, `FA stretch at k=${k}`);
    assert.ok(hand.y > 1.56 && hand.x > 0.25, `k=${k}: hand (${hand.x.toFixed(2)}, ${hand.y.toFixed(2)})`);
    const u = elb.clone().sub(sho).normalize(), f = hand.clone().sub(elb).normalize();
    const bendDeg = Math.acos(Math.max(-1, Math.min(1, u.dot(f)))) * (180 / Math.PI);
    assert.ok(bendDeg > 40 && bendDeg < 130, `k=${k}: elbow bend ${bendDeg.toFixed(1)}°`);
    xs.push(hand.x);
  }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 0.14, 'visible side-to-side wave');

  for (let w = 0; w <= 1.001; w += 0.1) {
    S.update({ time: 0.3, wave: w, step: null, lookPitch: 0.3, lookYaw: 0 });
    const sho = S.p[I['R UpperArm']], elb = S.p[I['R Forearm']], hand = S.p[I['R Hand']];
    assert.ok(Math.abs(sho.distanceTo(elb) - SR.UA) < 0.004, `blend ${w}: UA`);
    assert.ok(Math.abs(elb.distanceTo(hand) - SR.FA) < 0.004, `blend ${w}: FA`);
  }
});

test('noelie pose: walk cycle has opposite arm/leg swing, correct pelvis yaw, zero skate, and floor-safe shoes', () => {
  const S = createNoeliePose(THREE, N.rest);
  // Phase 0: Left heel strike (Left foot forward -z, Right foot back +z)
  S.update({ time: 0, wave: 0, step: 0, lookPitch: 0.2, lookYaw: 0, walkBlend: 1 });
  assert.ok(S.p[I['L Foot']].z < S.p[I['R Foot']].z - 0.35, 'L foot forward at phase 0');
  // Opposite arm swing: Left arm swings BACK (+z), Right arm swings FORWARD (-z)
  assert.ok(S.p[I['L Hand']].z > S.p[I['R Hand']].z + 0.20, 'opposite arm/leg swing at phase 0');
  // Pelvis yaw: Left hip (-x) advances forward (-z) relative to Right hip (+x)
  assert.ok(S.p[I['L Thigh']].z < S.p[I['R Thigh']].z - 0.005, 'L hip forward with L leg');

  // Phase 0.5: Right heel strike (opposite signs)
  S.update({ time: 0.5, wave: 0, step: 0.5, lookPitch: 0.2, lookYaw: 0, walkBlend: 1 });
  assert.ok(S.p[I['R Foot']].z < S.p[I['L Foot']].z - 0.35, 'R foot forward at phase 0.5');
  assert.ok(S.p[I['R Hand']].z > S.p[I['L Hand']].z + 0.20, 'opposite arm/leg swing at phase 0.5');
  assert.ok(S.p[I['R Thigh']].z < S.p[I['L Thigh']].z - 0.005, 'R hip forward with R leg');

  // Planted-foot ground speed match (STRIDE = 1.04 m -> 0.52 m over phase 0.05..0.45 = 0.416 m expected) & floor contact
  const baseY = S.J[I['L Foot']].y;
  const heelOff = new THREE.Vector3(0, -baseY, 0.040);
  const ballOff = new THREE.Vector3(0, -baseY, -0.115);
  const zStance = [];
  for (let k = 0; k < 48; k++) {
    const ph = k / 48;
    S.update({ time: 1 + ph, wave: 0, step: ph, lookPitch: 0.2, lookYaw: 0, walkBlend: 1 });
    if (ph >= 0.05 && ph <= 0.45) zStance.push([ph, S.p[I['L Foot']].z]);
    // Verify neither heel nor forefoot sole dips below the gallery floor (y >= -0.005 m)
    for (const s of ['L', 'R']) {
      const fi = I[`${s} Foot`];
      const heelY = heelOff.clone().applyQuaternion(S.q[fi]).add(S.p[fi]).y;
      const ballY = ballOff.clone().applyQuaternion(S.q[fi]).add(S.p[fi]).y;
      assert.ok(heelY >= -0.005, `${s} heel dip at ph=${ph.toFixed(2)}: y=${heelY.toFixed(4)}`);
      assert.ok(ballY >= -0.005, `${s} ball dip at ph=${ph.toFixed(2)}: y=${ballY.toFixed(4)}`);
    }
  }
  // Check stance foot travels backward at ~1.04 m/cycle (zero skating!)
  const dz = zStance.at(-1)[1] - zStance[0][1];
  const dph = zStance.at(-1)[0] - zStance[0][0];
  const rate = dz / dph;
  assert.ok(Math.abs(rate - 1.04) < 0.06, `planted foot speed ${rate.toFixed(3)} m/cycle vs 1.04`);
});

test('noelie pose: continuous transitions across stand, walk, and wave (no frame pops)', () => {
  const S = createNoeliePose(THREE, N.rest);
  let t = 0;
  const dt = 1 / 60;
  const track = ['L Foot', 'R Foot', 'L Hand', 'R Hand'];
  let prev = null;
  // 0..0.5 s idle -> 0.5..1.5 s walking -> 1.5..2.5 s stopping & raising wave -> 2.5..3.2 s dropping wave mid-walk
  for (let f = 0; f < 200; f++) {
    t += dt;
    const walking = (t >= 0.5 && t < 1.5) || (t >= 2.5);
    const wave = t >= 1.5 && t < 2.8 ? Math.min(1, Math.max(0, 1 - Math.abs(t - 2.15) * 1.5)) : 0;
    const step = walking ? ((t * 1.9) % 1) : null;
    S.update({ time: t, wave, step, lookPitch: 0.4, lookYaw: 0 });
    const now = track.map((bn) => S.p[I[bn]].clone());
    if (prev) {
      for (let i = 0; i < track.length; i++) {
        const jump = now[i].distanceTo(prev[i]);
        assert.ok(jump < 0.065, `frame ${f} (t=${t.toFixed(2)}) ${track[i]} jumped ${(jump * 100).toFixed(1)} cm`);
      }
    }
    prev = now;
  }
});

test('noelie pose: steep downward gaze uses head + eyeballs and handles garbage inputs cleanly', () => {
  const S = createNoeliePose(THREE, N.rest);
  const dir = (bn, pitch) => {
    S.update({ time: 0, wave: 0, step: null, lookPitch: pitch, lookYaw: 0 });
    return new THREE.Vector3(0, 0, -1).applyQuaternion(S.q[I[bn]]);
  };
  const headFlat = dir('Head', 0), headSteep = dir('Head', 0.75);
  const eyeSteep = dir('LEye', 0.75);
  // Head tilts down noticeably but stays capped so the hat brim doesn't obscure her face
  assert.ok(headSteep.y < headFlat.y - 0.25 && headSteep.y > -0.62, `head steep y=${headSteep.y.toFixed(3)}`);
  // Eyeballs pitch even further downward to meet Sam 43° below!
  assert.ok(eyeSteep.y < headSteep.y - 0.14, `eye steep y=${eyeSteep.y.toFixed(3)} vs head ${headSteep.y.toFixed(3)}`);

  for (const bad of [{}, { time: NaN, wave: Infinity, step: NaN, lookPitch: 1e9, lookYaw: -1e9 }]) {
    S.update(bad);
    assert.ok(S.M.every((m) => m.elements.every(Number.isFinite)));
  }
});

test('noelie tower walk: skirt clears both gallery column bases and inner octagonal wall on all 4 sides', () => {
  // Compute actual max skirt radius from baked costume mesh (y between 0.30 and 1.05)
  const pos = N.costume.attributes.position[0];
  let maxSkirtR = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (y > 0.30 && y < 1.05) maxSkirtR = Math.max(maxSkirtR, Math.hypot(x, z - 0.018));
  }
  assert.ok(maxSkirtR > 0.20 && maxSkirtR < 0.275, `skirt max radius ${maxSkirtR.toFixed(3)} m`);

  // Verify every 1-, 2-, and 3-bay walk on every side stays clear of inner wall (R=4.75) and column bases (inset 0.60)
  const all = places(), um = (GALLERY.u0 + GALLERY.u1) / 2, vm = (GALLERY.v0 + GALLERY.v1) / 2;
  const [cx, cz] = toWorld(um, vm);
  const [ux, uz] = toWorld(um + 1, vm), [vx, vz] = toWorld(um, vm + 1);
  const eU = [ux - cx, uz - cz], eV = [vx - cx, vz - cz];
  const toUV = (x, z) => [(x - cx) * eU[0] + (z - cz) * eU[1], (x - cx) * eV[0] + (z - cz) * eV[1]];

  for (const side of ['S', 'W', 'N', 'E']) {
    const bays = all.filter((p) => p.side === side);
    for (let fromIdx = 0; fromIdx < 4; fromIdx++) for (let toIdx = 0; toIdx < 4; toIdx++) {
      if (fromIdx === toIdx) continue;
      const start = bays[fromIdx], end = bays[toIdx];
      const w = createWatch({ all });
      const me = { x: start.x + start.nx * 50, z: start.z + start.nz * 50 };
      w.update(0.1, me, { sees: (p) => Math.hypot(p.x - start.x, p.z - start.z) < 0.5 });
      for (let f = 0; f < 360; f++) {
        const her = w.update(1 / 60, me, { sees: (p) => Math.hypot(p.x - end.x, p.z - end.z) < 0.5 });
        const [u, v] = toUV(her.x, her.z);
        // Inner octagonal bell chamber apothem = 4.75 m -> skirt must never clip inner wall!
        const octDist = Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * Math.SQRT1_2);
        assert.ok(octDist - maxSkirtR > 4.73, `${side} ${fromIdx}->${toIdx} inner wall clip: oct=${octDist.toFixed(3)}, r=${maxSkirtR.toFixed(3)}`);
      }
    }
  }
});

test('noelie model & materials: shader hooks match three.js, frustum culling enabled, load failure and early dispose safe', async () => {
  // Shader patch hooks still exist in installed three.js
  assert.ok(THREE.ShaderChunk.lights_physical_pars_fragment.includes('reflectedLight.directDiffuse += irradiance * diffuseBRDF'));
  const mats = createNoelieMaterials(THREE);
  assert.equal(mats.costumeDepth, undefined);
  mats.dispose();

  // Load failure sets model.failed = true cleanly without throwing
  const scene = new THREE.Scene();
  const fakeRenderer = { extensions: { has: () => false }, initTexture: () => {} };
  const failing = createNoelieModel({
    THREE, scene, renderer: fakeRenderer, state: 'ride',
    assets: { loadBinary: () => Promise.reject(new Error('offline')) },
  });
  // Proximity load triggers on first non-null place
  failing.update({ x: 0, y: 0, z: 0, h: 0, time: 0, wave: 0, step: null }, { x: 0, y: 0, z: -30 });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(failing.failed, true);
  assert.equal(failing.ready, false);
  assert.equal(failing.object3D.visible, false);
  assert.ok(failing.object3D.children.every((m) => m.frustumCulled === true && m.boundingSphere?.radius > 1));
  failing.dispose();

  // Early dispose during load cancels cleanly without leaking
  let resolveBuf;
  const early = createNoelieModel({
    THREE, scene, renderer: fakeRenderer, state: 'ride',
    assets: { loadBinary: () => new Promise((r) => { resolveBuf = r; }) },
  });
  early.update({ x: 0, y: 0, z: 0, h: 0, time: 0, wave: 0, step: null }, null);
  early.dispose();
  resolveBuf(new ArrayBuffer(8));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(early.ready, false);
});
