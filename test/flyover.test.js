// Flyover: path clearance, landing pose, duration, skip. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../src/core/config.js';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { Events } from '../src/core/events.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders } from '../src/world/buildings/colliders.js';
import { registerColliders as registerTrees } from '../src/world/trees/colliders.js';
import { createBikeState } from '../src/physics/bike-physics.js';
import { createChaseCamera } from '../src/player/chase-camera.js';
import { createFlyover } from '../src/intro/flyover.js';
import { buildFlyoverPath, MIN_CLEARANCE } from '../src/intro/path.js';

const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
await registerTrees(world, { assets, heightfield: hf, config: CONFIG }); // plane-tree canopies count as obstacles

function makeCtx(spawn) {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 60000);
  const ctx = {
    THREE, camera, config: CONFIG, heightfield: hf, collision: world, events: new Events(),
    focus: new THREE.Vector3(), state: 'flyover', spawn,
  };
  const state = createBikeState(spawn, world);
  const rig = createChaseCamera(ctx);
  ctx.player = { renderState: { ...state }, state, cameraRig: rig };
  return ctx;
}

// spawn cases: the Ouchy quay start (and a variant), the old cathedral dock, the fallback (Riponne),
// and an odd one (far north-east corner) for the generic far-spawn logic
const SPAWNS = {
  ouchyQuay: { x: -400, z: 815, heading: 2.705 },
  ouchyQuay2: { x: -352, z: 795, heading: 2.95 },
  cathedral: { x: 112.1, z: -890, heading: 2.606 },
  riponne: { ...CONFIG.fallbackSpawn },
  corner: { x: 1200, z: -1450, heading: 2 },
};
const LIMIT = { corner: 60 };

for (const [name, spawn] of Object.entries(SPAWNS)) {
  test(`flyover (${name}): >= ${MIN_CLEARANCE} m above ground/buildings before the descent, never inside an obstacle`, () => {
    const ctx = makeCtx(spawn);
    const fly = createFlyover(ctx, { landing: spawn });
    const path = fly.path;
    assert.ok(path.descentStart > 20, `descent starts at ${path.descentStart}`);
    let minCruise = Infinity, minAll = Infinity;
    for (let t = 0; t <= path.duration - 0.3; t += 0.05) { // (the last 0.3 s: the chase pose itself)
      const p = path.pose(t);
      for (const v of Object.values(p)) assert.ok(Number.isFinite(v), `non-finite pose at ${t}`);
      const c = p.py - path.obstacleTop(p.px, p.pz);
      if (t <= path.descentStart) minCruise = Math.min(minCruise, c);
      minAll = Math.min(minAll, c);
    }
    assert.ok(minCruise >= MIN_CLEARANCE, `cruise clearance ${minCruise.toFixed(1)} m`);
    assert.ok(minAll >= 0.5, `camera goes into an obstacle (clearance ${minAll.toFixed(2)} m)`);
  });

  test(`flyover (${name}): ends on the chase-camera pose, duration in range`, () => {
    const ctx = makeCtx(spawn);
    const fly = createFlyover(ctx, { landing: spawn });
    assert.ok(fly.duration >= 25 && fly.duration <= (LIMIT[name] ?? 40), `duration ${fly.duration}`);
    // expected: where the chase camera snaps to
    const cam = ctx.camera;
    ctx.player.cameraRig.snap(ctx.player.renderState);
    const exp = cam.position.clone();
    const expDir = new THREE.Vector3(); cam.getWorldDirection(expDir);
    let steps = 0, done = false;
    while (!done && steps < 10000) { done = fly.update(1 / 60); steps++; }
    assert.ok(done, 'flyover finished');
    assert.ok(Math.abs(steps / 60 - fly.duration) < 0.1, `ran ${steps / 60}s vs ${fly.duration}`);
    // the pose just before the end equals the end (no snap)
    const pre = fly.path.pose(fly.duration - 1 / 60);
    const d = Math.hypot(pre.px - exp.x, pre.py - exp.y, pre.pz - exp.z);
    assert.ok(d < 0.5, `pose 1 frame before the end is ${d.toFixed(2)} m from the chase pose`);
    assert.ok(cam.position.distanceTo(exp) < 0.5, `final camera ${cam.position.distanceTo(exp).toFixed(2)} m from chase pose`);
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    assert.ok(dir.angleTo(expDir) < 0.05, `final direction off by ${dir.angleTo(expDir)} rad`);
    // the bike is in front of the camera
    const st = ctx.player.renderState;
    const toBike = new THREE.Vector3(st.x - cam.position.x, 0, st.z - cam.position.z);
    assert.ok(toBike.length() > 1 && toBike.length() < 12, `camera-bike distance ${toBike.length()}`);
  });
}

test('flyover: captions (ending with Ouchy, English instructions), smooth look direction, focus leads the camera', () => {
  const spawn = SPAWNS.ouchyQuay;
  const ctx = makeCtx(spawn);
  const got = [];
  const subs = [];
  ctx.events.on('caption', (c) => { got.push(c.title); subs.push(c.subtitle); });
  const fly = createFlyover(ctx, { landing: spawn });
  const dir = new THREE.Vector3(), prev = new THREE.Vector3();
  let maxTurn = 0, ahead = 0, n = 0;
  for (let i = 0; !fly.update(1 / 60); i++) {
    ctx.camera.getWorldDirection(dir);
    if (i > 0) maxTurn = Math.max(maxTurn, dir.angleTo(prev) * 60);
    prev.copy(dir);
    // focus is ahead: closer to the camera's future position than to its current one
    if (fly.time < fly.path.descentStart) {
      const fut = fly.path.pose(Math.min(fly.time + 3, fly.duration));
      const dNow = Math.hypot(fly.focus.x - ctx.camera.position.x, fly.focus.z - ctx.camera.position.z);
      const dFut = Math.hypot(fly.focus.x - fut.px, fly.focus.z - fut.pz);
      if (dFut <= dNow) ahead++;
      n++;
    }
  }
  assert.ok(maxTurn < 1.2, `max turn rate ${maxTurn.toFixed(2)} rad/s`);
  assert.ok(ahead / n > 0.9, `focus ahead ${ahead}/${n}`);
  assert.ok(fly.duration >= 30 && fly.duration <= 40, `duration ${fly.duration}`);
  for (const t of ['Ça monte', 'Ouchy', 'Le Flon', 'Cathédrale']) assert.ok(got.includes(t), `caption ${t} (${got})`);
  assert.equal(got[got.length - 1], 'Ouchy');
  assert.equal(subs[subs.length - 1], '↑ / W to pedal');
  assert.ok(!subs.some((x) => /pédaler|En selle/.test(x)) && !got.includes('En selle'));
  // the end of the cathedral orbit: cathedral in front, landing (lake) beyond it
  const p = fly.path;
  const tE = p.descentStart;
  assert.ok(tE > 15 && tE < p.duration - 4, `descent at ${tE}`);
});

test('flyover: skip eases to the landing pose in ~1 s; seek works', () => {
  const spawn = SPAWNS.riponne;
  const ctx = makeCtx(spawn);
  const fly = createFlyover(ctx, { landing: spawn });
  fly.seek(12);
  const p = fly.path.pose(12);
  assert.ok(ctx.camera.position.distanceTo(new THREE.Vector3(p.px, p.py, p.pz)) < 1e-6);
  fly.skip();
  let steps = 0;
  while (!fly.update(1 / 60)) steps++;
  assert.ok(steps >= 55 && steps <= 62, `skip took ${steps} frames`);
  const f = fly.path.finalPose;
  assert.ok(ctx.camera.position.distanceTo(new THREE.Vector3(f.px, f.py, f.pz)) < 0.5);
});

test('flyover path: works without collision / places / landing', () => {
  const path = buildFlyoverPath({ heightfield: hf });
  assert.ok(path.duration > 25 && path.duration <= 40, `duration ${path.duration}`);
  for (let t = 0; t <= path.duration; t += 0.5) assert.ok(Object.values(path.pose(t)).every(Number.isFinite));
});
