// The rider down in the m2 (src/world/metro/ride/twins.js): the same person as on the street, seen by the same eyes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { createBikeModel } from '../src/player/bike-model.js';
import { parseRider } from '../src/player/rider/data.js';
import { createCameraRig } from '../src/player/camera-rig.js';
import { createTwins } from '../src/world/metro/ride/twins.js';

const load = () => parseRider(gunzipSync(readFileSync(new URL('../public/data/rider/rider.bin.gz', import.meta.url))));
const RIDE = { x: 0, y: 0, z: 0, heading: 0, speed: 0, steer: 0, lean: 0, pitch: 0, grounded: true };
const PARTS = ['body', 'pack', 'helmet', 'own'], twinsOf = () => createTwins({ layer: 12, order: 60, level: { value: 1 } });
/** triangles' corners the renderer draws of a mesh for a camera */
const drawn = (o, camera) => { o.onBeforeRender(null, null, camera, o.geometry, o.material, null); return Math.min(o.geometry.index.count, o.geometry.drawRange.count); };
function person({ early = false } = {}) {
  const m = createBikeModel(THREE), twins = twinsOf(), file = load();
  if (early) twins.of(m.object3D);
  m.rider.setModel(file); m.rider.show(); m.update(RIDE, 1 / 60);
  if (!early) twins.of(m.object3D);
  twins.follow();
  return { m, twins, file, street: (n) => m.object3D.getObjectByName(`rider-${n}`), below: (n) => m.object3D.getObjectByName(`rider-${n}:lamp`) };
}

test('metro twins: whoever comes down from the view behind the bike does not sit in their own head on the train', () => {
  const { m, street, below, file } = person(), eye = new THREE.PerspectiveCamera();
  m.setFirstPerson(false); for (const n of PARTS) drawn(street(n), eye); // the last picture on the street: the whole person
  m.setFirstPerson(true, eye, true);
  assert.deepEqual(PARTS.map((n) => drawn(below(n), eye)), [0, 0, 0, file.body.own.index.length], 'looking ahead: forearms, hands and legs');
  m.setFirstPerson(true, eye, false);
  assert.deepEqual(PARTS.slice(0, 3).map((n) => drawn(below(n), eye)), [file.body.headless, file.pack.index.length, 0], 'looking round: no head, no helmet');
});

test('metro twins: a rider whose file arrives after the station is the one on the platform too', () => {
  const { street, below, m, twins } = person({ early: true });
  for (const n of PARTS) { assert.ok(below(n).geometry === street(n).geometry, `${n}: another shape`); assert.ok(below(n).skeleton === street(n).skeleton, `${n}: other bones`); }
  const photo = new THREE.Texture(), skin = street('body').material; skin.map = photo; twins.follow();
  assert.ok(below('body').material.map === photo, 'the photographed skin and clothes, not the grey they start with');
  m.dispose();
});

test('metro view: on the train one looks out as on the street, whatever view one came in with, and gets that view back', () => {
  const at = { ...RIDE, x: 12, y: 3, z: -40, heading: 0.7, pitch: 0.05 };
  const seen = (mode, go) => {
    const m = createBikeModel(THREE), camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.06, 1000), model = m.object3D;
    m.rider.setModel(load()); m.rider.show();
    model.position.set(at.x, at.y, at.z); model.rotation.y = -at.heading; for (let i = 0; i < 120; i++) m.update(at, 1 / 60);
    const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), view: { mode }, player: { model: m }, heightfield: { getHeight: () => 0 }, events: { emit() {}, on() {} }, state: 'ride' });
    go(rig); camera.updateMatrixWorld();
    return { rig, camera, bar: m.getBar().project(camera) };
  };
  const street = seen('first', (rig) => rig.snap(at));
  for (const mode of ['first', 'chase']) {
    const train = seen(mode, (rig) => rig.carry(1 / 60, at));
    assert.ok(train.camera.position.distanceTo(street.camera.position) < 1e-6 && train.camera.quaternion.angleTo(street.camera.quaternion) < 1e-6 && train.camera.fov === street.camera.fov, `another picture than on the street (${mode})`);
    assert.ok(Math.abs(train.bar.x) < 0.05, `the bar is off the middle: ${train.bar.x}`);
    assert.equal(train.rig.mode, mode);
  }
});

test('metro view: other eyes on the train (key C): the camera is where they say, the rider has a head again, and gets their own eyes back', () => {
  const at = { ...RIDE, x: 12, y: 3, z: -40, heading: 0.7 }, m = createBikeModel(THREE), camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.06, 1000), calls = []; m.rider.setModel(load()); m.rider.show();
  const own = m.setFirstPerson; m.setFirstPerson = (v, ...r) => { calls.push(v); own(v, ...r); };
  const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), view: { mode: 'chase' }, player: { model: m }, heightfield: { getHeight: () => 0 }, events: { emit() {}, on() {} }, state: 'ride' });
  rig.look.drag(600, 0); let turned = 0; const pose = { pos: [1, 2, 3], yaw: 0.5, pitch: -0.2, fov: 61 };
  for (let i = 0; i < 60; i++) rig.carry(1 / 60, at, { first: false, at: (look) => { turned = look.yaw; return pose; } });
  camera.updateMatrixWorld(); const d = camera.getWorldDirection(new THREE.Vector3()), e = [Math.sin(0.5) * Math.cos(0.2), -Math.sin(0.2), -Math.cos(0.5) * Math.cos(0.2)];
  assert.deepEqual(camera.position.toArray(), [1, 2, 3]); assert.ok(d.distanceTo(new THREE.Vector3(...e)) < 1e-6); assert.equal(camera.fov, 61); assert.equal(calls.at(-1), false); assert.ok(Math.abs(turned) > 2.5, `one can turn all the way round, not ${turned}`);
  rig.look.reset(); rig.look.drag(600, 0); for (let i = 0; i < 60; i++) rig.carry(1 / 60, at, { first: true, at: (look) => { turned = look.yaw; return pose; } }); assert.ok(turned < 1.91, 'not here');
  rig.carry(1 / 60, at); assert.equal(calls.at(-1), true); assert.equal(rig.mode, 'chase');
});
