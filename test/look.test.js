// Looking around with the mouse. Run: node --test test/look.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLook } from '../src/player/look.js';
import { createCameraRig } from '../src/player/camera-rig.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { setLang } from '../src/lang/index.js';

const run = (look, s, speed, o) => { for (let i = 0; i < s * 60; i++) look.update(1 / 60, speed, o); };

test('look: right is right, up is up, and it stays while standing', () => {
  const look = createLook();
  look.hold(); look.drag(200, -100); look.release(); run(look, 10, 0);
  assert.ok(look.yaw > 0.7 && look.yaw < 1.1, `${look.yaw}`);
  assert.ok(look.pitch > 0.35 && look.pitch < 0.55, `${look.pitch}`);
});

test('look: riding, it waits a moment and then drifts back to the road; never while the button is held', () => {
  const look = createLook();
  look.hold(); look.drag(300, -150); run(look, 5, 6);
  const held = look.yaw; assert.ok(held > 1.2);
  look.release(); run(look, 1.3, 6); assert.ok(Math.abs(look.yaw - held) < 0.01, 'still there');
  run(look, 1, 6); assert.ok(look.yaw < held && look.yaw > 0.05, 'on the way');
  run(look, 5, 6); assert.equal(look.yaw, 0); assert.equal(look.pitch, 0);
});

test('look: all the way round comes back the short way; limits up, down and for a neck', () => {
  const look = createLook();
  look.hold(); for (let i = 0; i < 100; i++) { look.drag(14, 0); look.update(1 / 60, 5); } look.release(); // more than a full turn
  run(look, 1, 0); assert.ok(Math.abs(look.yaw) <= Math.PI + 1e-6, `${look.yaw}`);
  look.reset(); assert.equal(look.yaw, 0);
  look.hold(); look.drag(0, -5000); run(look, 1, 0); assert.ok(look.pitch <= 1.2 && look.pitch > 1); look.drag(0, 9000); run(look, 1, 0); assert.ok(look.pitch >= -0.55);
  look.drag(5000, 0); run(look, 1, 0, { first: true }); assert.ok(look.yaw <= 1.95 && look.yaw > 1.5, `${look.yaw}`);
});

test('look: remembers that somebody has looked up once', () => {
  const look = createLook();
  look.hold(); look.drag(300, 40); run(look, 0.5, 0); assert.equal(look.knows, false);
  look.drag(0, -160); run(look, 0.5, 0); assert.equal(look.knows, true);
  look.reset(); assert.equal(look.knows, true);
});

function rigOn(setup = () => {}) {
  const flat = { getHeight: () => 500, lakeLevel: 372.13 }, world = new CollisionWorld(flat), said = [];
  setup(world);
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.25, 1000);
  const rig = createCameraRig({ THREE, camera, collision: world, heightfield: flat, state: 'ride', events: { emit: (type, p) => said.push([type, p.text]) } });
  const st = { x: 0, y: 500, z: 0, heading: 0, speed: 0 };
  rig.snap(st);
  const go = (s) => { for (let i = 0; i < s * 60; i++) rig.update(1 / 60, st); };
  const view = () => camera.getWorldDirection(new THREE.Vector3());
  return { rig, camera, st, go, view, said };
}

test('camera: dragging turns the chase camera round the rider and looks up a tower', () => {
  const { rig, camera, go, view } = rigOn();
  go(1); assert.ok(view().z < -0.9, 'north, as the bike');
  rig.look.hold(); rig.look.drag(Math.round(Math.PI / 2 / 0.0045), 0); go(2);
  assert.ok(view().x > 0.9, `east: ${view().toArray()}`); assert.ok(camera.position.x < -3, 'the camera went to the other side of the rider');
  rig.look.reset(); go(2); rig.look.hold(); rig.look.drag(0, -220); go(2);
  assert.ok(view().y > 0.6, `up: ${view().y}`); assert.ok(camera.position.y > 500.5, 'above the ground');
  rig.dispose();
});

test('camera: looking round never puts the camera into a wall', () => {
  const { rig, camera, go } = rigOn((w) => w.addWall(-2.5, -20, -2.5, 20, { yMin: 400, yMax: 600, kind: 'building' }));
  rig.look.hold();
  for (let i = 0; i < 60; i++) { rig.look.drag(14, 0); go(0.1); assert.ok(camera.position.x > -2.3, `x ${camera.position.x}`); }
  rig.dispose();
});

test('camera: the one on the helmet sees further up the road than the eyes, and its lens comes and goes with it', () => {
  const { rig, camera, go, view } = rigOn();
  rig.setMode('first'); go(2); const y = view().y, at = camera.position.clone(); assert.equal(rig.lens, 0);
  rig.setMode('helmet'); go(0.4); assert.ok(rig.lens > 0.2 && rig.lens < 0.8, `half way ${rig.lens}`);
  go(2); assert.equal(rig.lens, 1); assert.ok(view().y > y + 0.12, `${y} -> ${view().y}`); assert.ok(camera.position.distanceTo(at) < 0.05, 'on the same head');
  const a = view(); go(0.5); const shake = a.angleTo(view()); assert.ok(shake > 0 && shake < 0.05, `shake ${shake}`);
  rig.setMode('cinematic'); go(2); assert.equal(rig.lens, 0);
  rig.dispose();
});

test('camera: first person and the slow orbit look around too', () => {
  const { rig, go, view } = rigOn();
  rig.setMode('first'); go(2); const y = view().y;
  rig.look.hold(); rig.look.drag(200, -300); go(1); assert.ok(view().y > y + 0.7 && view().x > 0.4, `${view().toArray()}`);
  rig.setMode('cinematic'); assert.equal(rig.look.yaw, 0, 'another camera starts straight ahead'); go(2);
  const a = view(); rig.look.hold(); rig.look.drag(350, 0); go(1); assert.ok(a.angleTo(view()) > 0.8);
  rig.dispose();
});

test('camera: its message speaks the language of the game', () => {
  const { rig, said } = rigOn();
  try { setLang('de'); rig.cycle(); setLang('en'); rig.cycle(); setLang('fr'); rig.cycle(); } finally { setLang('en'); }
  assert.deepEqual(said.map(([, s]) => s), ['Kamera: Ich-Sicht', 'Camera: helmet cam', 'Caméra\u00a0: cinéma']);
  rig.dispose();
});

test('camera: turned to somebody on a tower it settles on them and comes closer, and lets go again', () => {
  const { rig, camera, go, view } = rigOn();
  const her = { x: 0, y: 545, z: -60 }, off = () => new THREE.Vector3(her.x, her.y, her.z).sub(camera.position).normalize().angleTo(view());
  rig.look.focus = her; go(1); assert.equal(rig.look.gaze, 0, 'not while the rider looks at the road');
  rig.look.hold(); rig.look.drag(18, -165); go(3);
  assert.ok(rig.look.gaze > 0.9, `${rig.look.gaze}`); assert.ok(off() < 0.03, `${off()}`); assert.ok(camera.fov < 20 && camera.fov > 14.9, `${camera.fov}`);
  rig.look.drag(150, 60); go(3); assert.ok(rig.look.gaze < 0.02); assert.ok(camera.fov > 55);
  rig.look.reset(); rig.look.hold(); rig.look.drag(18, -165); go(3); rig.look.focus = null; go(3); assert.ok(camera.fov > 55, 'she has gone');
  rig.dispose();
});
