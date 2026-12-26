// Bike physics: synthetic worlds + the real heightfield. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/collision.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CONFIG } from '../src/core/config.js';
import { createBikeState, stepBike, respawnBike, PARAMS, STEP } from '../src/physics/bike-physics.js';

const world = (fn) => new CollisionWorld({ getHeight: fn, lakeLevel: 372.13 });
const flat = () => world(() => 1000);
// rises towards the north (heading 0 = −z) with grade s
const slope = (s) => world((x, z) => 3000 + s * -z);

function ride(w, st, input, seconds, each) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    const inp = typeof input === 'function' ? input(st, i * STEP) : input;
    stepBike(st, inp, STEP, w);
    each?.(st, i * STEP);
  }
  return st;
}
const kmh = (v) => v * 3.6;
const finite = (st) => ['x', 'y', 'z', 'speed', 'vy', 'heading', 'lean', 'pitch', 'steer'].every((k) => Number.isFinite(st[k]));

test('flat: pedalling reaches ≈30 km/h in a sensible time, e-assist ≈45 km/h', () => {
  const w = flat();
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  assert.equal(st.y, 1000);
  let t20 = null;
  ride(w, st, { throttle: 1 }, 20, (s, t) => { if (t20 === null && kmh(s.speed) >= 27) t20 = t; });
  assert.ok(kmh(st.speed) > 28 && kmh(st.speed) < 32, `top ${kmh(st.speed)}`);
  assert.ok(t20 !== null && t20 > 3 && t20 < 12, `90 % of top speed after ${t20}s`);
  assert.ok(st.z < -100 && Math.abs(st.x) < 1e-6, 'went north in a straight line');
  const sb = ride(w, createBikeState({ x: 0, z: 0, heading: 0 }, w), { throttle: 1, boost: true }, 25);
  assert.ok(kmh(sb.speed) > 42 && kmh(sb.speed) < 47, `boost top ${kmh(sb.speed)}`);
});

test('12 % climb: ≈10–12 km/h unassisted, e-assist much faster; coasting down 10 % ≈ 55–60 km/h', () => {
  const up = slope(0.12);
  const a = ride(up, createBikeState({ x: 0, z: 0, heading: 0 }, up), { throttle: 1 }, 15);
  assert.ok(kmh(a.speed) > 9.5 && kmh(a.speed) < 12.5, `12 % unassisted ${kmh(a.speed)}`);
  assert.ok(a.y > 3000 + 0.12 * 30, 'climbed');
  assert.ok(Math.abs(a.pitch - Math.atan(0.12)) < 0.01, `pitch ${a.pitch}`);
  const b = ride(up, createBikeState({ x: 0, z: 0, heading: 0 }, up), { throttle: 1, boost: true }, 15);
  assert.ok(b.speed > a.speed * 1.6, `boost ${kmh(b.speed)} vs ${kmh(a.speed)}`);
  const down = slope(-0.10);
  const c = ride(down, ride(down, createBikeState({ x: 0, z: 0, heading: 0 }, down), { throttle: 1 }, 0.5), {}, 60); // (a push: standing, a foot holds the bike)
  assert.ok(kmh(c.speed) > 54 && kmh(c.speed) < 61, `coast ${kmh(c.speed)}`);
  // stopped on the climb with no input: feet down, no rolling backwards
  const h = ride(up, createBikeState({ x: 0, z: 0, heading: 0 }, up), {}, 3);
  assert.equal(h.speed, 0);
});

test('turbo: with the e-assist ≈80 km/h, soon, also up a hill; without it nothing changes', () => {
  const start = (w) => createBikeState({ x: 0, z: 0, heading: 0 }, w), w = flat(), up = slope(0.1), turbo = { throttle: 1, boost: true, turbo: true };
  let t70 = null; const a = ride(w, start(w), turbo, 20, (s, t) => { if (t70 === null && kmh(s.speed) >= 70) t70 = t; });
  assert.ok(kmh(a.speed) > 78 && kmh(a.speed) < 82, `flat ${kmh(a.speed)}`); assert.ok(t70 > 2.5 && t70 < 8, `70 km/h after ${t70} s`);
  const b = ride(up, start(up), turbo, 20); assert.ok(kmh(b.speed) > 74, `up 10 % ${kmh(b.speed)}`);
  const c = ride(w, start(w), { throttle: 1, turbo: true }, 20); assert.ok(kmh(c.speed) < 32, `only pedalling ${kmh(c.speed)}`);
  // head-on into a thin wall at full speed: this side of it, and stopped
  const v = flat(); v.addWall(-20, -300, 20, -300, { yMin: 990, yMax: 1010, kind: 'wall' }); let most = 0;
  const d = ride(v, start(v), turbo, 25, (s) => { most = Math.max(most, s.speed); }); assert.ok(kmh(most) > 78 && d.z > -300, `${kmh(most)} km/h, z ${d.z}`); assert.ok(finite(d));
});

test('brakes are strong; S when stopped walks the bike backwards slowly', () => {
  const w = flat();
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  st.speed = 12;
  let tStop = null;
  ride(w, st, { brake: true }, 4, (s, t) => { if (tStop === null && s.speed === 0) tStop = t; });
  assert.ok(tStop !== null && tStop < 2.2, `stopped after ${tStop}`);
  const z0 = st.z;
  ride(w, st, { throttle: -1 }, 4);
  assert.ok(st.speed < 0 && st.speed >= -1.5, `reverse ${st.speed}`);
  assert.ok(st.z > z0 + 2, 'moved backwards (south)');
});

test('steering: tight at walking pace, stable at speed, lean ≈ atan(v²/(r·g))', () => {
  const w = flat();
  const slow = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  slow.speed = 2.5;
  ride(w, slow, { throttle: 0.3, steer: 1 }, 2);
  const rSlow = Math.abs(slow.speed / slow.yawRate);
  const fast = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  fast.speed = 12;
  ride(w, fast, { throttle: 1, boost: true, steer: 1 }, 2);
  const rFast = Math.abs(fast.speed / fast.yawRate);
  assert.ok(rSlow < 4, `slow radius ${rSlow}`);
  assert.ok(rFast > 15, `fast radius ${rFast}`);
  assert.ok(fast.lean > 0.3 && fast.lean <= PARAMS.maxLean + 1e-9, `lean right ${fast.lean}`);
  const expect = Math.atan(fast.speed ** 2 / (rFast * PARAMS.g));
  assert.ok(Math.abs(fast.lean - Math.min(expect, PARAMS.maxLean)) < 0.05, `lean ${fast.lean} vs ${expect}`);
  // keyboard ramp: steer reaches the input gradually
  const r = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  ride(w, r, { steer: -1 }, 0.1);
  assert.ok(r.steer < 0 && r.steer > -0.5, `ramp ${r.steer}`);
});

test('cannot ride up a 60° terrain wall (retaining wall in the DTM)', () => {
  const t60 = Math.tan((60 * Math.PI) / 180);
  const w = world((x, z) => 1000 + Math.max(0, -20 - z) * t60); // wall foot at z = −20, rises northwards
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  let maxY = st.y;
  ride(w, st, { throttle: 1, boost: true }, 10, (s) => { maxY = Math.max(maxY, s.y); });
  assert.ok(maxY < 1000 + PARAMS.stepUp, `climbed to ${maxY}`);
  assert.ok(st.z > -21 && st.z < -18.5, `stopped at the foot: z=${st.z}`);
  assert.ok(st.lastHit?.kind === 'terrain');
  // at 45° to the wall it slides along it instead
  const s2 = createBikeState({ x: 0, z: -18, heading: -Math.PI / 4 }, w);
  s2.speed = 8;
  ride(w, s2, { throttle: 1 }, 2);
  assert.ok(s2.x < -8 && s2.y < 1000 + PARAMS.stepUp, `slid west along the wall x=${s2.x} y=${s2.y}`);
});

test('collider wall at 45°: slides along keeping > 40 % of speed; head-on stops with a small bounce', () => {
  const w = flat();
  w.addWall(-100, -10, 100, -10, { kind: 'building', id: 'b' }); // east–west wall north of us
  const st = createBikeState({ x: 0, z: 0, heading: Math.PI / 4 }, w); // heading NE → 45° into the wall
  st.speed = 10;
  let hitSpeed = null, minZ = Infinity;
  ride(w, st, {}, 3, (s) => { minZ = Math.min(minZ, s.z); if (hitSpeed === null && s.lastHit) hitSpeed = s.speed; });
  assert.ok(hitSpeed !== null, 'hit the wall');
  assert.ok(hitSpeed > 0.4 * 10, `kept ${hitSpeed} m/s`);
  assert.ok(minZ >= -10 + PARAMS.radius - 1e-6, `no penetration ${minZ}`);
  assert.ok(Math.abs(st.heading - Math.PI / 2) < 0.05, `now heading east along the wall ${st.heading}`);
  assert.ok(st.x > 15, 'kept sliding east');
  // head-on
  const h = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  h.speed = 8;
  let minSpeed = 0;
  ride(w, h, {}, 2, (s) => { minSpeed = Math.min(minSpeed, s.speed); });
  assert.ok(minSpeed < 0 && minSpeed >= -PARAMS.bounceMax, `bounce ${minSpeed}`);
  assert.equal(h.speed, 0);
  assert.ok(h.z > -10 + PARAMS.radius - 1e-6 && h.z < -8, `stopped at the wall z=${h.z}`);
  // no sticking: steering away afterwards works
  const z1 = h.z;
  ride(w, h, { throttle: 1, steer: 1 }, 1.5);
  ride(w, h, { throttle: 1 }, 2);
  assert.ok(Math.hypot(h.x, h.z - z1) > 3 && h.speed > 1, `rode away ${h.x},${h.z}`);
});

test('wall sliding is jitter-free (heading stable while scraping along)', () => {
  const w = flat();
  w.addWall(-100, -10, 300, -10, { kind: 'wall' });
  const st = createBikeState({ x: 0, z: -9, heading: Math.PI / 2 - 0.2 }, w); // slightly into the wall
  st.speed = 8;
  const hs = [];
  let firstHit = -1;
  ride(w, st, { throttle: 1, steer: -0.3 }, 4, (s) => { hs.push(s.heading); if (firstHit < 0 && s.lastHit) firstHit = hs.length; });
  assert.ok(firstHit > 0, 'touched the wall');
  // after the first contact (heading snaps to the wall tangent once) no oscillation / jitter
  let maxJump = 0;
  for (let i = firstHit + 1; i < hs.length; i++) maxJump = Math.max(maxJump, Math.abs(hs[i] - hs[i - 1]));
  assert.ok(maxJump < 0.02, `heading jump ${maxJump}`);
  assert.ok(Math.abs(st.heading - Math.PI / 2) < 0.03, `riding along the wall ${st.heading}`);
  assert.ok(st.speed > 5, `still riding ${st.speed}`);
  assert.ok(st.z >= -10 + PARAMS.radius - 1e-6);
});

test('riding off a 3 m ledge: airborne, lands, keeps going', () => {
  // DTM-like ledge: 3 m drop over 2 m (56°) at z = −20 → −22
  const w = world((x, z) => 1000 - 3 * Math.min(1, Math.max(0, (-20 - z) / 2)));
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  st.speed = 7;
  let air = false, landed = false, minClear = Infinity;
  ride(w, st, { throttle: 1 }, 6, (s) => {
    if (!s.grounded) air = true;
    if (air && s.grounded) landed = true;
    minClear = Math.min(minClear, s.y - w.hf.getHeight(s.x, s.z));
  });
  assert.ok(air && landed, 'flew and landed');
  assert.ok(minClear > -0.05, `never below ground ${minClear}`);
  assert.ok(Math.abs(st.y - 997) < 1e-6 && st.z < -40 && st.speed > 6, `kept going y=${st.y} z=${st.z} v=${st.speed}`);
});

test('decks: ride onto a bridge, under it, and drop off its end onto the ground', () => {
  const w = flat();
  w.addDeck([{ x: 0, z: -10, y: 1000 }, { x: 0, z: -40, y: 1003 }, { x: 0, z: -60, y: 1003 }], 6, { railings: true, id: 'pont' });
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  let maxY = 0, sawDeck = false, air = false;
  let joints = 0;
  ride(w, st, { throttle: 1, boost: true }, 14, (s) => { maxY = Math.max(maxY, s.y); if (s.onDeck) sawDeck = true; if (!s.grounded && s.z > -55) joints++; if (!s.grounded) air = true; });
  assert.equal(joints, 0, 'no hops at the deck start / joints');
  assert.ok(sawDeck && maxY > 1002.9, `rode the deck ${maxY}`);
  assert.ok(air && st.grounded && st.y === 1000 && st.z < -70, 'dropped off the end and landed');
  // riding under the deck along the ground (spawn below, deck is > STEP_UP above)
  const u = createBikeState({ x: 10, z: -50, heading: -Math.PI / 2 }, w);
  u.y = 1000; // force ground level (spawn picks the topmost surface)
  ride(w, u, { throttle: 1 }, 6);
  assert.equal(u.y, 1000);
  assert.ok(u.x < -10, `passed under the bridge x=${u.x}`);
});

test('water: splash, then respawn on land facing away from the water', () => {
  // land south of z = −30, quay slope into the lake north of it
  const w = world((x, z) => (z > -30 ? 380 : Math.max(372.13 - 2, 380 + (z + 30) * 2)));
  const st = createBikeState({ x: 0, z: 30, heading: 0 }, w);
  const events = [];
  for (let i = 0; i < 20 * 120; i++) {
    const e = stepBike(st, { throttle: 1 }, STEP, w);
    if (e) events.push([e, st.time]);
    if (events.length >= 2) break;
  }
  assert.deepEqual(events.map((e) => e[0]), ['splash', 'respawn']);
  assert.ok(Math.abs(events[1][1] - events[0][1] - PARAMS.splashTime) < 0.02, 'about 1 s in the water');
  assert.ok(!st.splashed && st.grounded && st.surface === 'terrain' && st.y === 380, JSON.stringify({ y: st.y, s: st.surface }));
  assert.ok(st.z > -26, `respawned on land z=${st.z}`);
  assert.ok(Math.abs(Math.abs(st.heading) - Math.PI) < 0.4, `facing south, away from the water: ${st.heading}`);
  assert.equal(st.speed, 0);
  // R key: respawn at an older safe position
  ride(w, st, { throttle: 1, steer: 0.2 }, 4);
  const before = { x: st.x, z: st.z };
  respawnBike(st, w, 'key');
  assert.ok(Math.hypot(st.x - before.x, st.z - before.z) > 3, 'moved back');
});

test('determinism: identical inputs give identical states', () => {
  const run = () => {
    const w = world((x, z) => 1000 + 3 * Math.sin(x / 17) + 2 * Math.cos(z / 11));
    w.addCircle(15, -40, 1, { kind: 'tree' });
    w.addWall(-30, -80, 40, -70, {});
    const st = createBikeState({ x: 0, z: 0, heading: 0.1 }, w);
    ride(w, st, (s, t) => ({ throttle: t % 7 < 5 ? 1 : -1, steer: Math.sin(t * 0.9), boost: t % 11 > 6, brake: t % 13 > 12 }), 30);
    const { safe, lastHit, ...rest } = st;
    return JSON.stringify(rest);
  };
  assert.equal(run(), run());
});

test('dt spikes: a 5-minute dt does not produce NaN or tunnel through a wall', () => {
  const w = flat();
  w.addWall(-50, -5, 50, -5, {});
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, w);
  st.speed = 25;
  stepBike(st, { throttle: 1, boost: true }, 300, w);
  assert.ok(finite(st), JSON.stringify(st));
  assert.ok(st.z > -5, `tunnelled: z=${st.z}`);
  // garbage input / dt
  stepBike(st, { throttle: NaN, steer: Infinity }, NaN, w);
  stepBike(st, { throttle: NaN, steer: Infinity }, 1 / 120, w);
  stepBike(st, null, Infinity, w);
  assert.ok(finite(st));
});

test('real heightfield: from the cathedral terrace, pedal and steer for 60 s — finite, never below ground', async () => {
  const hf = await Heightfield.load();
  const w = new CollisionWorld(hf);
  const b = CONFIG.bounds;
  w.addBounds({ xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 });
  const p = CONFIG.places.cathedralTerrace;
  const st = createBikeState({ x: p.x, z: p.z, heading: Math.PI }, w);
  assert.ok(Math.abs(st.y - hf.getHeight(p.x, p.z)) < 1e-6);
  let minClear = Infinity, maxV = 0;
  ride(w, st, (s, t) => ({ throttle: 1, steer: Math.sin(t * 0.37) * 0.6, boost: t > 30 }), 60, (s) => {
    minClear = Math.min(minClear, s.y - hf.getHeight(s.x, s.z));
    maxV = Math.max(maxV, s.speed);
    assert.ok(finite(s));
  });
  assert.ok(minClear > -0.05, `below terrain by ${minClear}`);
  assert.ok(maxV > 3, `moved (max ${maxV})`);
});
