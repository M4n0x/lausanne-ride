// Bike physics, wave 4: push mode, wall scrapes, kerbs, recovery, braking. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, PARAMS, STEP } from '../src/physics/bike-physics.js';

const world = (fn) => new CollisionWorld({ getHeight: fn, lakeLevel: 372.13 });
const flat = () => world(() => 1000);

function ride(w, st, input, seconds, each) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    const inp = typeof input === 'function' ? input(st, i * STEP) : input;
    stepBike(st, inp, STEP, w);
    if (each?.(st, i * STEP) === false) break;
  }
  return st;
}
const angDiff = (a, b) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);

test('push mode: a 35 % ramp is walked up at 1.2–1.5 m/s (with and without e-assist), entered and left smoothly', () => {
  // flat for 10 m, 35 % ramp for 20 m (7 m up), then flat again (towards −z = north)
  const h = (x, z) => 1000 + 0.35 * Math.min(20, Math.max(0, -10 - z));
  for (const boost of [false, true]) {
    const w = world(h);
    const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
    let pushedAt = null, pushT = null, maxDv = 0, prevV = 0, minPushV = Infinity, maxPushV = 0, leftAt = null;
    ride(w, st, { throttle: 1, boost }, 40, (s, t) => {
      maxDv = Math.max(maxDv, Math.abs(s.speed - prevV)); prevV = s.speed;
      if (s.pushing && pushedAt === null) { pushedAt = s.z; pushT = t; }
      if (s.pushing && t > pushT + 0.5 && s.z > -29.5) { minPushV = Math.min(minPushV, s.speed); maxPushV = Math.max(maxPushV, s.speed); }
      if (pushedAt !== null && !s.pushing && leftAt === null) leftAt = s.z;
    });
    // the momentum carries the rider some way up first (further with e-assist), then they hop off
    assert.ok(pushedAt !== null && pushedAt > (boost ? -28 : -17), `hopped off on the ramp once the momentum is gone (z=${pushedAt})`);
    assert.ok(minPushV >= 1.15 && maxPushV <= 1.55, `walking pace ${minPushV.toFixed(2)}–${maxPushV.toFixed(2)} m/s (boost ${boost})`);
    assert.ok(leftAt !== null && leftAt < -29, `back on the bike at the top (z=${leftAt})`);
    assert.ok(st.y === 1007 && st.z < -40 && st.speed > 4, `rode on at the top: y=${st.y} z=${st.z.toFixed(1)} v=${st.speed.toFixed(1)}`);
    assert.ok(maxDv < 0.1, `no speed jumps (max Δv/step ${maxDv.toFixed(3)})`);
  }
});

test('push mode: steps (0.16 m risers) are walked up to the top, physics y exact, visuals smooth', () => {
  // 20 steps, 0.16 m rise every 0.30 m (53 %), from z = −5 northwards; landing at the top
  const stair = (x, z) => 1000 + 0.16 * Math.min(20, Math.max(0, Math.floor((-5 - z) / 0.3) + 1));
  const w = world(stair);
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  let pushed = false, maxVisStep = 0, prevVis = st.y, below = 0, t9 = null;
  ride(w, st, { throttle: 1, boost: true }, 20, (s, t) => {
    if (s.pushing) pushed = true;
    const vis = s.y + s.yVisOffset;
    maxVisStep = Math.max(maxVisStep, Math.abs(vis - prevVis)); prevVis = vis;
    below = Math.min(below, s.y - stair(s.x, s.z));
    if (t9 === null && s.y >= 1003.2) t9 = t;
  });
  assert.ok(pushed, 'pushed up the steps');
  assert.ok(st.y === 1003.2 && st.z < -12, `reached the top: y=${st.y} z=${st.z.toFixed(1)}`);
  assert.ok(t9 !== null && t9 < 9, `6 m of stairs in ${t9?.toFixed(1)} s`);
  assert.equal(below, 0, 'physics y is exactly the ground');
  assert.ok(maxVisStep < 0.06, `visual height moves smoothly (max ${maxVisStep.toFixed(3)} m per step vs 0.16 m risers)`);
});

test('steep descent: speed is capped (rider brakes), never launched off a 50 % slope', () => {
  const w = world((x, z) => 1000 - 0.5 * Math.max(0, -z)); // falls 50 % northwards from z = 0
  const st = createBikeState({ x: 0, z: 10, heading: 0 }, w);
  st.speed = 6;
  let air = false, maxV = 0, braked = false;
  ride(w, st, {}, 15, (s) => { if (!s.grounded) air = true; maxV = Math.max(maxV, s.speed); if (s.braking) braked = true; });
  const cap = PARAMS.downCapMax - (Math.atan(0.5) > 0 ? (0.5 - PARAMS.downCapFrom) * PARAMS.downCapPerGrade : 0);
  assert.ok(!air, 'stayed on the ground over the crest and down the slope');
  assert.ok(maxV < cap + 0.3, `max ${maxV.toFixed(2)} m/s (cap ${cap.toFixed(2)})`);
  assert.ok(st.speed > cap - 0.5, `still rolling at the cap ${st.speed.toFixed(2)}`);
  assert.ok(braked && st.braking, 'state.braking while dragging the brakes');
});

test('braking flag: brake key / S while rolling, not while coasting or pedalling', () => {
  const w = flat();
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  st.speed = 8;
  ride(w, st, {}, 0.2); assert.equal(st.braking, false);
  ride(w, st, { throttle: 1 }, 0.2); assert.equal(st.braking, false);
  ride(w, st, { brake: true }, 0.2); assert.equal(st.braking, true);
  ride(w, st, { throttle: -1 }, 0.2); assert.equal(st.braking, true);
  ride(w, st, { brake: true }, 3); assert.equal(st.speed, 0); assert.equal(st.braking, false, 'stopped: no longer braking');
});

test('wall scrape at 45°: heading turns smoothly onto the wall (no snap), slides on, no penetration', () => {
  const w = flat();
  w.addWall(-100, -10, 200, -10, { kind: 'building', id: 'b' });
  const st = createBikeState({ x: 0, z: 0, heading: Math.PI / 4 }, w);
  st.speed = 8;
  let maxJump = 0, prev = st.heading, minZ = Infinity, hitSpeed = null;
  ride(w, st, { throttle: 1 }, 4, (s) => {
    maxJump = Math.max(maxJump, angDiff(s.heading, prev)); prev = s.heading;
    minZ = Math.min(minZ, s.z);
    if (hitSpeed === null && s.lastHit) hitSpeed = s.speed;
  });
  assert.ok(maxJump < 0.06, `heading changes by at most ${maxJump.toFixed(3)} rad per step (a snap would be 0.785)`);
  assert.ok(hitSpeed > 4 && hitSpeed < 8, `lost some speed on impact: ${hitSpeed?.toFixed(2)}`);
  assert.ok(angDiff(st.heading, Math.PI / 2) < 0.01, `aligned with the wall ${st.heading}`);
  assert.ok(minZ >= -10 + PARAMS.radius - 1e-6, `no penetration ${minZ}`);
  assert.ok(st.x > 20 && st.speed > 5, `kept riding along the wall x=${st.x.toFixed(1)} v=${st.speed.toFixed(1)}`);
  assert.equal(st.hits, 1, 'one impact, then a continuous scrape (no re-hits)');
});

test('inside corner: riding into a 90° corner stops cleanly, no jitter, then you can ride out', () => {
  const w = flat();
  w.addWall(-50, -10, 10, -10, { kind: 'wall' }); // north wall
  w.addWall(10, -10, 10, 50, { kind: 'wall' });   // east wall
  const st = createBikeState({ x: 0, z: 0, heading: Math.PI / 4 }, w);
  st.speed = 6;
  const hs = [];
  ride(w, st, { throttle: 1 }, 4, (s) => { hs.push(s.heading); });
  let flips = 0;
  for (let i = 2; i < hs.length; i++) if ((hs[i] - hs[i - 1]) * (hs[i - 1] - hs[i - 2]) < -1e-8) flips++;
  assert.ok(flips < 4, `heading does not flip-flop between the two walls (${flips} reversals)`);
  assert.ok(st.speed < 0.5, `stopped in the corner (${st.speed.toFixed(2)})`);
  assert.ok(st.x <= 10 - PARAMS.radius + 1e-6 && st.z >= -10 + PARAMS.radius - 1e-6, 'not inside either wall');
  assert.ok(st.hits < 6, `a few impacts, not one per step (${st.hits})`);
  ride(w, st, { throttle: -1, steer: 1 }, 1.5);
  ride(w, st, { throttle: 1, steer: -1 }, 1.2);
  ride(w, st, { throttle: 1 }, 2);
  assert.ok(st.speed > 2 && Math.hypot(st.x - 10, st.z + 10) > 4, `rode out (${st.x.toFixed(1)}, ${st.z.toFixed(1)})`);
});

test('kerb: a 0.12 m kerb costs a little speed; physics y exact, render offset filters the pop', () => {
  const w = world((x, z) => (z < -20 ? 1000.12 : 1000));
  const st = createBikeState({ x: 0, z: -12, heading: 0 }, w);
  st.speed = 6;
  let before = null, after = null, offAtKerb = null, maxVisStep = 0, prevVis = st.y, tKerb = null, offLater = null;
  ride(w, st, {}, 2, (s, t) => {
    if (before === null && s.z < -19.6) before = s.speed;
    if (tKerb === null && s.y > 1000.1) { tKerb = t; after = s.speed; offAtKerb = s.yVisOffset; assert.equal(s.y, 1000.12); }
    if (tKerb !== null && offLater === null && t > tKerb + 0.4) offLater = s.yVisOffset;
    const vis = s.y + s.yVisOffset;
    maxVisStep = Math.max(maxVisStep, Math.abs(vis - prevVis)); prevVis = vis;
  });
  const loss = 1 - after / before;
  assert.ok(loss > 0.03 && loss < 0.1, `kerb cost ${(loss * 100).toFixed(1)} % of the speed`);
  assert.ok(Math.abs(offAtKerb + 0.12) < 0.02, `render offset ≈ −0.12 at the kerb (${offAtKerb})`);
  assert.ok(Math.abs(offLater) < 0.01, `offset decayed (${offLater})`);
  assert.ok(maxVisStep < 0.02, `visual y moves smoothly (${maxVisStep.toFixed(3)} m/step)`);
});

test('recovery: placed inside a solid → pushed to the nearest free point (≤ 4 m), counted; never rides into one', () => {
  const w = flat();
  w.addPolygon([[0, -20], [10, -20], [10, -10], [0, -10]], { kind: 'building', id: 'house', walls: false });
  const st = createBikeState({ x: 9, z: -15, heading: 0 }, w); // 1 m inside the east side
  stepBike(st, {}, STEP, w);
  assert.ok(!w.insideSolid(st.x, st.z, st.y), `out of the solid (${st.x.toFixed(2)}, ${st.z.toFixed(2)})`);
  assert.ok(Math.hypot(st.x - 9, st.z + 15) < 2, 'moved only a little');
  assert.equal(st.recovered, 1);
  // a solid without walls (the walls were dropped / a seam): riding into it stops at the edge
  const r = createBikeState({ x: 5, z: 0, heading: 0 }, w);
  let inside = false;
  ride(w, r, { throttle: 1 }, 6, (s) => { if (w.insideSolid(s.x, s.z, s.y)) inside = true; });
  assert.ok(!inside, 'never inside the solid');
  assert.ok(r.z > -10.01 && r.z < -9, `stopped at its edge z=${r.z.toFixed(2)}`);
  assert.ok(r.recovered > 0);
});

test('push mode does not climb a 60° retaining wall, and S walks the bike back down a steep slope', () => {
  const t60 = Math.tan(Math.PI / 3);
  const w = world((x, z) => 1000 + Math.max(0, -20 - z) * t60 + 0.4 * Math.max(0, -z));
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  let maxY = st.y;
  ride(w, st, { throttle: 1, boost: true }, 30, (s) => { maxY = Math.max(maxY, s.y); });
  assert.ok(st.pushing, 'walking the 40 % ramp');
  assert.ok(st.z > -21 && maxY < 1000 + 0.4 * 21 + PARAMS.stepUp, `stopped at the wall foot z=${st.z.toFixed(2)} y=${maxY.toFixed(2)}`);
  const z0 = st.z;
  ride(w, st, { throttle: -1 }, 3);
  assert.ok(st.z > z0 + 2 && st.speed < 0 && st.speed >= -PARAMS.reverseSpeed - 1e-9, `walked backwards down (${(st.z - z0).toFixed(2)} m, v=${st.speed.toFixed(2)})`);
});

/** A street that falls by `grade` along the heading 0. */
const falling = (grade) => new CollisionWorld({ getHeight: (x, z) => 600 + grade * z, lakeLevel: 372 });
const roll = (s, w, seconds, input = {}, each) => { for (let t = 0; t < seconds; t += STEP) { stepBike(s, input, STEP, w); each?.(s); } return s; };

test('a foot on the ground holds the bike on any slope, until the rider pedals', () => {
  for (const grade of [0.015, 0.04, 0.08, 0.15, 0.25, 0.5]) {
    const w = falling(grade), s = createBikeState({ x: 0, z: 0, heading: 0 }, w), at = `${grade * 100} % down`;
    s.speed = 4; roll(s, w, 3, { brake: true }); const z = s.z;
    roll(s, w, 5); assert.ok(Math.abs(s.z - z) < 0.001 && s.speed === 0, `${at}: braked, let go, rolled ${(z - s.z).toFixed(2)} m`);
    roll(s, w, 1, { steer: 1 }); assert.ok(Math.abs(s.z - z) < 0.001 && Math.abs(s.heading) > 0.3, `${at}: turning on the spot is fine`); roll(s, w, 1, { steer: -1 });
    roll(s, w, 1.5, { throttle: -1 }); assert.ok(s.z > z + 0.3, `${at}: S walks it back up`);
    roll(s, w, 0.5); const up = s.z; roll(s, w, 3); assert.ok(Math.abs(s.z - up) < 0.001, `${at}: and it stays there`);
    roll(s, w, 0.25, { throttle: 1 }); roll(s, w, 3); assert.ok(s.speed > 0.4 && s.z < up - 1, `${at}: a push and it rolls (${s.speed.toFixed(2)} m/s)`);
  }
});

test('rolling out: the last bit goes quickly, so that no foot is dragged along', () => {
  for (const grade of [0, 0.005, 0.008, -0.01, -0.03]) {
    const w = falling(grade), s = createBikeState({ x: 0, z: 0, heading: 0 }, w); s.speed = 0.4; let slow = 0;
    roll(s, w, 12, {}, (b) => { if (b.speed > 0 && b.speed < 0.25) slow += STEP; });
    assert.equal(s.speed, 0, `${grade * 100} %`); assert.ok(slow < 0.35, `${grade * 100} %: ${slow.toFixed(2)} s at a crawl`);
  }
  const w = falling(0.05), s = createBikeState({ x: 0, z: 0, heading: 0 }, w); s.speed = 0.15; roll(s, w, 2); assert.ok(s.speed > 0.8, 'but a slope that carries it goes on carrying it');
});
