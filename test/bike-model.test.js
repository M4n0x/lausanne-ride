// Bike model + camera rig (wave 2). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBikeModel } from '../src/player/bike-model.js';
import { createCameraRig, MODES } from '../src/player/camera-rig.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { CONFIG } from '../src/core/config.js';
import assets from '../src/core/assets.js';
import { registerColliders } from '../src/world/buildings/colliders.js';

const finiteTree = (obj) => {
  let ok = true;
  obj.updateMatrixWorld(true);
  obj.traverse((o) => { if (!o.matrixWorld.elements.every(Number.isFinite)) ok = false; });
  return ok;
};

test('bike model: builds within budget (≤ 60 k triangles, ≤ 6 draw calls), shadows on', () => {
  const m = createBikeModel(THREE);
  let tris = 0, calls = 0;
  m.object3D.traverse((o) => {
    if (o.isMesh && !o.name.startsWith('rider-') && o.name !== 'bike-display') { // the three rider meshes are empty until their file is there (rider.test.js); the screen: display.test.js
      calls++;
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      if (o.material.type !== 'MeshBasicMaterial') assert.ok(o.castShadow, `${o.name} casts shadows`);
      assert.ok(o.isSkinnedMesh);
      for (const a of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) assert.ok(o.geometry.attributes[a], a);
      assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    }
  });
  assert.equal(tris, m.stats.triangles);
  assert.ok(tris <= 60000, `triangles ${tris}`);
  assert.ok(calls <= 6, `draw calls ${calls}`);
  console.log(`bike model: ${tris} triangles, ${calls} draw calls, ${m.stats.bones} bones`);
  m.dispose();
});

test('bike model: extreme / garbage states never produce NaN; feet stay near the pedals', () => {
  const m = createBikeModel(THREE);
  const states = [
    {},
    { speed: 26, pedalPhase: 6.28, wheelAngle: 6.28, steer: 1, lean: 0.62, pitch: 0.6, pedalling: true, boosting: true, slope: 0.7 },
    { speed: -1.4, steer: -1, lean: -0.62, pitch: -0.6, slope: -0.7, grounded: false },
    { speed: 0, stopTimer: 5, steer: 0.3 },
    { speed: NaN, pedalPhase: Infinity, wheelAngle: -Infinity, steer: NaN, lean: 1e9, pitch: -1e9, slope: NaN },
  ];
  for (const s of states) {
    for (let i = 0; i < 30; i++) m.update(s, 1 / 60);
    m.update(s, NaN); m.update(s, 1e6); m.update(s, -1);
    assert.ok(finiteTree(m.object3D), JSON.stringify(s));
    const e = m.getEye(new THREE.Vector3());
    assert.ok(Number.isFinite(e.x + e.y + e.z));
    assert.ok(e.y > 0.8 && e.y < 2.0, `eye height ${e.y}`);
  }
  // braking: a sudden deceleration is detected → torso shifts back (eye moves +z)
  const fresh = createBikeModel(THREE);
  for (let i = 0; i < 60; i++) fresh.update({ speed: 8, pedalling: true, pedalPhase: i * 0.1, slope: 0 }, 1 / 60);
  const before = fresh.getEye(new THREE.Vector3()).z;
  for (let i = 0; i < 30; i++) fresh.update({ speed: 8 - i * 0.12, slope: 0 }, 1 / 60);
  assert.ok(fresh.getEye(new THREE.Vector3()).z > before + 0.02, 'brake pose leans back');
  // first-person hides the head
  fresh.setFirstPerson(true);
  assert.ok(fresh.object3D.getObjectByName('head').scale.x < 0.01);
  fresh.setFirstPerson(false);
  assert.ok(fresh.object3D.getObjectByName('head').scale.x === 1);
});

test('bike model: push pose and explicit braking flag', () => {
  const m = createBikeModel(THREE);
  const tris = m.stats.triangles;
  const eye = () => m.getEye(new THREE.Vector3());
  for (let i = 0; i < 60; i++) m.update({ speed: 1.3, pushing: true, pitch: 0.3, slope: 0.35, lean: 0.4, pedalPhase: 1 }, 1 / 60);
  assert.ok(finiteTree(m.object3D));
  const e = eye();
  assert.ok(e.x < -0.25, `rider walks on the left (eye x ${e.x})`);
  assert.ok(Math.abs(m.object3D.children[0].children[0].rotation.z) < 1e-6, 'bike upright while pushed');
  // walking feet move with distance
  const foot = m.object3D.getObjectByName('footL');
  const z0 = foot.position.z;
  for (let i = 0; i < 20; i++) m.update({ speed: 1.3, pushing: true }, 1 / 60);
  assert.ok(Math.abs(foot.position.z - z0) > 0.02, 'left foot steps');
  // garbage while pushing
  m.update({ speed: NaN, pushing: true, pitch: Infinity, steer: NaN }, 1e6);
  assert.ok(finiteTree(m.object3D));
  // blend out in ≈0.55 s → back on the bike
  for (let i = 0; i < 34; i++) m.update({ speed: 3, pushing: false, pedalling: true, pedalPhase: i * 0.1 }, 1 / 60);
  assert.ok(Math.abs(eye().x) < 0.1, `back on the saddle (eye x ${eye().x})`);
  assert.equal(m.stats.triangles, tris);
  // explicit braking flag wins over inference: steady speed + braking:true → lean back
  const b = createBikeModel(THREE);
  for (let i = 0; i < 60; i++) b.update({ speed: 6, braking: false }, 1 / 60);
  const z1 = b.getEye(new THREE.Vector3()).z;
  for (let i = 0; i < 30; i++) b.update({ speed: 6, braking: true }, 1 / 60);
  assert.ok(b.getEye(new THREE.Vector3()).z > z1 + 0.02, 'braking flag → brake pose');
  // braking:false suppresses the inference even on a hard deceleration
  const c = createBikeModel(THREE);
  for (let i = 0; i < 30; i++) c.update({ speed: 8, braking: false }, 1 / 60);
  const z2 = c.getEye(new THREE.Vector3()).z;
  for (let i = 0; i < 30; i++) c.update({ speed: 8 - i * 0.12, braking: false }, 1 / 60);
  assert.ok(Math.abs(c.getEye(new THREE.Vector3()).z - z2) < 0.01, 'no inferred brake when flag is false');
});

test('camera rig: above ground and outside buildings for a sweep of states on the real heightfield', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const b = CONFIG.bounds;
  world.addBounds({ xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 });
  await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.25, 60000);
  const model = createBikeModel(THREE);
  const ctx = { THREE, camera, collision: world, heightfield: hf, state: 'ride', events: { emit() {} }, player: { model } };
  const rig = createCameraRig(ctx);
  let n = 0, worstClear = Infinity, inside = 0;
  const places = Object.values(CONFIG.places).filter((p) => p && Number.isFinite(p.x));
  for (const mode of MODES) {
    rig.setMode(mode);
    for (const p of places) {
      for (let k = 0; k < 8; k++) {
        const heading = (k / 8) * Math.PI * 2;
        const x = p.x + Math.sin(k * 1.7) * 6, z = p.z + Math.cos(k * 2.3) * 6;
        const g = world.groundAt(x, z, Infinity, {});
        if (g.kind === 'water' || world.insideSolid(x, z, g.y)) continue;
        const st = { x, y: g.y, z, heading, speed: (k % 4) * 4, pitch: hf.slopeAt ? 0 : 0, lean: (k - 4) * 0.1, steer: 0, yawRate: (k - 4) * 0.2, grounded: true };
        model.object3D.position.set(x, g.y, z);
        model.object3D.rotation.y = -heading;
        model.update(st, 1 / 60);
        rig.snap(st);
        for (let f = 0; f < 40; f++) { st.heading += 0.01; model.object3D.rotation.y = -st.heading; model.update(st, 1 / 60); rig.update(1 / 60, st); }
        const c = camera.position;
        assert.ok(Number.isFinite(c.x + c.y + c.z), 'finite camera');
        const clear = c.y - hf.getHeight(c.x, c.z);
        worstClear = Math.min(worstClear, clear);
        if (mode !== 'first' && world.insideSolid(c.x, c.z, c.y - 1.0)) { inside++; console.log('inside', mode, x.toFixed(1), z.toFixed(1), heading.toFixed(2), c.x.toFixed(1), c.y.toFixed(1), c.z.toFixed(1), (c.y - g.y).toFixed(1)); }
        n++;
      }
    }
  }
  console.log(`camera rig: ${n} samples, min clearance ${worstClear.toFixed(2)} m, inside buildings ${inside}`);
  assert.ok(n > 50, `samples ${n}`);
  assert.ok(worstClear > 0.25, `camera below/at ground: ${worstClear}`);
  assert.ok(inside <= Math.ceil(n * 0.02), `camera inside a building in ${inside}/${n} samples`);
  rig.dispose();
});

test('camera rig: chase pulls in in front of a wall', () => {
  const flat = { getHeight: () => 500, lakeLevel: 372.13 };
  const world = new CollisionWorld(flat);
  world.addWall(-20, 2, 20, 2, { yMin: 400, yMax: 600, kind: 'building' }); // 2 m behind the bike (heading north)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1000);
  const rig = createCameraRig({ THREE, camera, collision: world, heightfield: flat, state: 'ride' });
  const st = { x: 0, y: 500, z: 0, heading: 0, speed: 5 };
  rig.snap(st);
  for (let i = 0; i < 60; i++) rig.update(1 / 60, st);
  assert.ok(camera.position.z < 2 && camera.position.z > 0, `camera z ${camera.position.z}`);
  rig.dispose();
});

test('camera rig: sphere cast + push-out keep the chase camera out of kiosks and wall slabs beside it', () => {
  const flat = { getHeight: () => 500, lakeLevel: 372.13 };
  const run = (setup) => {
    const world = new CollisionWorld(flat);
    setup(world);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1000);
    const rig = createCameraRig({ THREE, camera, collision: world, heightfield: flat, state: 'ride' });
    const st = { x: 0, y: 500, z: 0, heading: 0, speed: 3 };
    rig.snap(st);
    const xs = [];
    for (let i = 0; i < 120; i++) { rig.update(1 / 60, st); xs.push(camera.position.clone()); }
    rig.dispose();
    return xs;
  };
  // dock kiosk (2.2 m tall circle) just off the line behind the rider
  const kiosk = run((w) => w.addCircle(0.6, 3, 0.4, { yMin: 499.7, yMax: 502.2, kind: 'dock' }));
  for (const p of kiosk) assert.ok(Math.hypot(p.x - 0.6, p.z - 3) > 0.4 + 0.3, `inside kiosk ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
  // wall slab parallel to the line, right beside where the camera wants to be
  const slab = run((w) => w.addWall(0.3, 2.5, 0.3, 9, { yMin: 495, yMax: 520, kind: 'building' }));
  for (const p of slab) assert.ok(0.3 - p.x >= 0.4, `camera too close to slab: x ${p.x.toFixed(2)}`);
  // smooth: no frame-to-frame jumps once settled
  for (let i = 31; i < slab.length; i++) assert.ok(slab[i].distanceTo(slab[i - 1]) < 0.05, 'no jitter');
  // tall wall behind (above the old 0.75–2.4 m band only): still pulls in
  const high = run((w) => w.addWall(-20, 3, 20, 3, { yMin: 502.2, yMax: 530, kind: 'building' }));
  assert.ok(high.at(-1).z < 3, `camera z ${high.at(-1).z}`);
});

test('camera rig: stays ≥ 0.3 m under camera ceilings (fake covered strip), smooth in and out', () => {
  const flat = { getHeight: () => 500, lakeLevel: 372.13 };
  const world = new CollisionWorld(flat);
  const ROOF = 502.6; // 2.6 m roof over a 4 m wide strip, z ∈ [−40, 0]
  const roof = (x, z) => (Math.abs(x) < 2 && z < 0 && z > -40 ? ROOF : null);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1000);
  for (const mode of ['chase', 'cinematic']) {
    const ctx = { THREE, camera, collision: world, heightfield: flat, state: 'ride', cameraCeilings: [roof] };
    const rig = createCameraRig(ctx);
    rig.setMode(mode);
    const st = { x: 0, y: 500, z: 20, heading: 0, speed: 4 };
    rig.snap(st);
    let prev = camera.position.clone(), covered = 0, maxStep = 0;
    for (let i = 0; i < 60 * 20; i++) {  // ride north through the strip and out the other side
      st.z -= st.speed / 60;
      rig.update(1 / 60, st);
      const c = camera.position;
      const under = roof(c.x, c.z);
      if (under !== null) { covered++; assert.ok(c.y <= under - 0.3 + 1e-6, `${mode}: camera ${c.y.toFixed(2)} vs roof ${under}`); }
      if (mode === 'chase' && roof(st.x, st.z) !== null) assert.ok(c.y <= ROOF - 0.3 + 1e-6, 'rider covered → camera under the roof');
      if (i > 0) maxStep = Math.max(maxStep, Math.abs(c.y - prev.y));
      prev = c.clone();
    }
    if (mode === "chase") assert.ok(covered > 60, `${mode}: camera spent time under the roof (${covered})`);
    assert.ok(maxStep < 0.08, `${mode}: no height pop (max ${maxStep.toFixed(3)} m/frame)`);
    rig.dispose();
  }
  // empty / missing arrays: no effect, no errors
  for (const cameraCeilings of [[], undefined]) {
    const rig = createCameraRig({ THREE, camera, collision: world, heightfield: flat, state: 'ride', cameraCeilings });
    rig.snap({ x: 0, y: 500, z: 0, heading: 0, speed: 10 });
    assert.ok(camera.position.y > 502.2);
    rig.dispose();
  }
});

test('camera rig: trunks / posts between camera and rider → swing or ease in; foliage never pulls it into the rider; no pops', () => {
  const flat = { getHeight: () => 500, lakeLevel: 372.13 };
  // sight line rider (1.25 m) → camera vs a vertical cylinder (r, up to top)
  const blocks = (st, c, t) => {
    const ax = st.x, az = st.z, bx = c.x - ax, bz = c.z - az, L2 = bx * bx + bz * bz;
    const s = Math.max(0, Math.min(1, ((t.x - ax) * bx + (t.z - az) * bz) / L2));
    const y = 501.25 + (c.y - 501.25) * s;
    return s > 0.05 && y < t.top && Math.hypot(ax + bx * s - t.x, az + bz * s - t.z) < t.r;
  };
  for (const CB of [504.2, 501.0]) {  // plane-tree avenue; then low-hanging foliage (not an obstacle)
    const trees = [];
    for (let z = -400; z < 40; z += 9) {
      trees.push({ x: 0.15 * Math.sin(z), z, r: 0.45, top: CB, crownR: 3.5 });
      trees.push({ x: 3.5, z: z + 4, r: 0.12, top: 503.5 }); // lamp posts
    }
    for (const mode of ['chase', 'cinematic']) {
      const world = new CollisionWorld(flat);
      for (const t of trees) {
        const k = world.addCircle(t.x, t.z, t.r, { yMin: 499.5, yMax: t.crownR ? Math.min(504, CB) : t.top, kind: t.crownR ? 'tree' : 'prop' });
        if (t.crownR) Object.assign(world.circles[k], { top: 510, crownBase: CB, crownR: t.crownR });
      }
      const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1000);
      const rig = createCameraRig({ THREE, camera, collision: world, heightfield: flat, state: 'ride' });
      rig.setMode(mode);
      // slalom through the trunk row so trunks keep crossing the camera → rider line
      const v = 5, st = { x: 0.9, y: 500, z: 30, heading: 0, speed: v, yawRate: 0 };
      rig.snap(st);
      let prev = camera.position.clone(), hidden = 0, maxStep = 0, n = 0, ph = 0;
      for (let i = 0; i < 60 * 60; i++) {
        const h = Math.atan2((2.2 / 110) * Math.cos(i / 110) * 60, v);
        st.yawRate = (h - ph) * 60; ph = h; st.heading = h;
        st.x = 2.2 * Math.sin(i / 110) + 0.9; st.z -= (v / 60) * Math.cos(h);
        rig.update(1 / 60, st);
        const c = camera.position;
        if (i > 120) {
          n++;
          if (trees.some((t) => blocks(st, c, t))) hidden++;
          // never inside the rider / bike box (bike-local ±0.5 across, ±1.0 along, up to 2.05 m)
          const fx = Math.sin(st.heading), fz = -Math.cos(st.heading), dx = c.x - st.x, dz = c.z - st.z;
          const inBox = Math.abs(dx * -fz + dz * fx) < 0.5 - 1e-6 && Math.abs(dx * fx + dz * fz) < 1.0 - 1e-6 && c.y < 502.05;
          assert.ok(!inBox, `${mode}: camera inside the rider/bike`);
          if (mode === 'chase') assert.ok(Math.hypot(dx, dz) > 1.0, `${mode}: pulled into the rider (${Math.hypot(dx, dz).toFixed(2)} m)`);
          maxStep = Math.max(maxStep, c.distanceTo(prev));
        }
        prev = c.clone();
      }
      // before wave 8: chase 7.7 %, cinematic 9.1 % hidden
      const lim = mode === 'chase' ? 0.03 : 0.06;
      assert.ok(hidden / n < lim, `${mode}: rider hidden behind a trunk/post ${(100 * hidden / n).toFixed(1)}% of frames`);
      if (mode === 'chase') assert.ok(maxStep < 0.25, `${mode}: camera pop ${maxStep.toFixed(3)} m/frame`);
      rig.dispose();
    }
  }
});

test('camera rig: wall right behind + low roof → camera still never inside the rider / bike', () => {
  const flat = { getHeight: () => 500, lakeLevel: 372.13 };
  const world = new CollisionWorld(flat);
  world.addWall(-20, 0.9, 20, 0.9, { yMin: 495, yMax: 520, kind: 'building' }); // 0.9 m behind the contact point
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1000);
  for (const pushing of [false, true]) {
    const rig = createCameraRig({ THREE, camera, collision: world, heightfield: flat, state: 'ride', cameraCeilings: [() => 502.2] });
    const st = { x: 0, y: 500, z: 0, heading: 0, speed: 0.5, pushing };
    rig.snap(st);
    for (let i = 0; i < 180; i++) {
      rig.update(1 / 60, st);
      const c = camera.position;
      const inBox = Math.abs(c.x) < (pushing && c.x < 0 ? 0.95 : 0.5) - 1e-6 && Math.abs(c.z) < 1.0 - 1e-6 && c.y < 502.05;
      assert.ok(!inBox, `inside the rider/bike at ${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)} (pushing ${pushing})`);
    }
    rig.dispose();
  }
});
