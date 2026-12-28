// Traffic: the parked-car placement validator (src/world/traffic/placement.js, pipeline/traffic/validate.mjs)
// and the moving traffic against the parked cars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseParked, parseLines, TYPES, BUS_SECTIONS, isBus } from '../src/world/traffic/format.js';
import { createTraffic } from '../src/world/traffic/sim.js';
import { carBox, boxGap, buildRules, createChecker, validateParked, violations, createCarIndex, laneClearance, GAP_CARS, GAP_BAYS, MIRROR, BAY } from '../src/world/traffic/placement.js';
import { loadPlacementEnv, readJSON, surfaceCheck, wheelsHit, BAY_SURFACE } from '../pipeline/traffic/placement-env.mjs';

const env = await loadPlacementEnv({ slack: true });
const PARKED = parseParked(readJSON('public/data/traffic/parked.json'));
const LINES = parseLines(readJSON('public/data/traffic/lines.json'));
const D = Math.PI / 180;

test('placement: box gap', () => {
  const a = carBox({ x: 0, z: 0, heading: 0, type: 0 }, 0, false);
  const b = carBox({ x: 1.79 + 1, z: 0, heading: 0, type: 0 }, 0, false);
  assert.ok(Math.abs(boxGap(a, b) - 1) < 1e-6);
  assert.equal(boxGap(a, carBox({ x: 1, z: 1, heading: 30 * D, type: 1 }, 0, false)), 0);
  // nose to tail, one rotated by 90°
  const c = carBox({ x: 0, z: -(4.28 / 2 + 0.6 + 1.79 / 2), heading: 90 * D, type: 0 }, 0, false);
  assert.ok(Math.abs(boxGap(a, c) - 0.6) < 1e-6, String(boxGap(a, c)));
});

test('placement: rules on a synthetic street (lane, kerb alignment, car gaps)', () => {
  // one two-way residential street along +x (lanes 1.375 m either side of the centreline)
  const net = { kinds: [], junctions: [{ x: 0, z: 0 }, { x: 100, z: 0 }], links: [{ a: 0, b: 1, kind: 'residential', width: 5.5, lf: 1, lb: 1, speed: 30 / 3.6, flags: 0, pts: [0, 0, 100, 0], ys: null }] };
  const check = createChecker(buildRules({ net, roads: { ways: [] } }));
  const E = 90 * D;
  assert.equal(check({ x: 50, z: 0, heading: 0, type: 1 }), 'lane', 'across the road');
  assert.equal(check({ x: 50, z: 3.4, heading: E, type: 1 }), 'lane', 'parallel but in the lane');
  assert.equal(check({ x: 50, z: 4.0, heading: E, type: 1 }), null, 'parallel at the kerb');
  assert.equal(check({ x: 50, z: 5.4, heading: 30 * D, type: 1 }), 'angle', 'at an angle next to the lane');
  assert.equal(check({ x: 50, z: 5.4, heading: 45 * D, type: 1 }), null, 'diagonal bay');
  const cars = [
    { x: 30, z: 4.0, heading: E, type: 1, colour: 0 },
    { x: 34, z: 4.0, heading: E, type: 2, colour: 0 },   // overlaps the first: moves back or goes
    { x: 60, z: 3.5, heading: E, type: 4, colour: 0 },   // van in the lane: moves to the kerb
    { x: 70, z: 0.5, heading: 0, type: 3, colour: 0 },   // across the road: dropped
  ];
  const res = validateParked(cars, check);
  assert.equal(violations(res.cars, check).length, 0);
  assert.ok(!res.cars.some((c) => c.x === 70), 'car across the road dropped');
  assert.ok(res.cars.some((c) => Math.abs(c.x - 60) < 2 && c.z >= 3.5), 'van moved out of the lane');
  const idx = createCarIndex();
  for (const c of res.cars) { assert.ok(idx.gap(c) >= GAP_CARS, 'cars ≥ 0.5 m apart'); idx.add(c); }
});

// (w20: two in three of the 4,468 measured bays stood empty: the rules made for cars parked by guess left no room for a car in them)
test('placement: in a painted bay a car stands nearer to a lane, a footway, a corner and the next car than a guessed one', () => {
  const link = (x0, x1, a, b) => ({ a, b, kind: 'residential', width: 5.5, lf: 1, lb: 1, speed: 30 / 3.6, flags: 0, pts: [x0, 0, x1, 0], ys: null }), E = 90 * D;
  const net = { kinds: [], junctions: [{ x: 0, z: 0 }, { x: 100, z: 0 }], links: [link(0, 100, 0, 1)] };
  const check = createChecker(buildRules({ net, roads: { ways: [{ id: 1, kind: 'footway', pts: [0, 8, 100, 8] }] } }));
  const at = (z, bay) => check({ x: 50, z, heading: E, type: 0, bay }), half = TYPES[0].W / 2 + MIRROR, lane = 1.375 + laneClearance({}) + half, foot = 8 - half;
  assert.equal(at(lane + 0.05), null); assert.equal(at(lane - 0.1), 'lane'); assert.equal(at(lane - 0.1, true), null, 'mirror to mirror 0.1 m'); assert.equal(at(lane - BAY.lane.less - 0.1, true), 'lane');
  assert.equal(at(foot - 0.5), 'foot'); assert.equal(at(foot - 0.5, true), null, 'room for a body'); assert.equal(at(foot - 0.25, true), 'foot');
  // near a crossing of three streets
  const three = { kinds: [], junctions: [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 50, z: -60 }, { x: 50, z: 0 }], links: [link(0, 50, 0, 3), link(50, 100, 3, 1), { ...link(0, 0, 3, 2), pts: [50, 0, 50, -60] }] };
  const near = createChecker(buildRules({ net: three, roads: { ways: [] } })), car = { x: 44.5, z: 5.6, heading: E, type: 0 };
  assert.ok(near(car), 'not by guess'); assert.equal(near({ ...car, bay: true }), null, 'where a bay is painted');
  // two cars side by side, and nose to tail
  const pair = (gap, bay) => { const i = createCarIndex(); i.add({ x: 0, z: 0, heading: 0, type: 0, bay }); return i.tight({ x: TYPES[0].W + gap, z: 0, heading: 0, type: 0, bay }); };
  assert.ok(GAP_BAYS < GAP_CARS && pair(0.4, false) && !pair(0.4, true) && pair(0.2, true));
});

test('placement: a smaller car stands where the first does not fit, and every one passes as the file holds it', () => {
  const check = (c) => (TYPES[c.type].L > 4.1 ? 'kerb' : null), bay = { x: 0.04, z: 0, heading: 0, type: 11, colour: 3, bay: true };
  const { cars } = validateParked([bay, { ...bay, x: 40, bay: false }], check);
  assert.deepEqual(cars.map((c) => TYPES[c.type].name), ['supermini'], 'in a bay down to the supermini; a guessed car is a hatch at the smallest');
  // a place 0.24 m deep with 0.1 m steps in the file: what is accepted passes after rounding too
  const snap = (c) => ({ ...c, x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10 }), deep = (c) => (Math.abs(c.x - 0.16) <= 0.05 ? null : 'lane');
  const r = validateParked([{ x: 0.11, z: 0, heading: 0, type: 0, bay: true, room: { x: 0.11, z: 0, heading: 0, L: 4.6, W: 2.2 } }], deep, snap);
  for (const c of r.cars) assert.equal(deep(snap(c)), null);
});

test('placement: in a bay the nose of a car hangs over the kerb, no wheel stands on it', () => {
  const T = TYPES[0], key = (i, j) => `${i},${j}`, kerb = (...s) => { const grid = new Map(); for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) grid.set(key(i, j), [s]); return { grid, key }; };
  const car = { x: 0, z: 0, heading: 0, type: 0 }, nose = -T.L / 2, side = T.T / 2 + 0.09;
  assert.equal(wheelsHit(car, kerb(-9, nose + 0.4, 9, nose + 0.4)), false, 'half the overhang over the pavement');
  assert.equal(wheelsHit(car, kerb(-9, nose + T.FO, 9, nose + T.FO)), true, 'a kerb under the front axle');
  assert.equal(wheelsHit(car, kerb(side + 0.03, -9, side + 0.03, 9)), false, 'along the kerb');
  assert.equal(wheelsHit(car, kerb(side - 0.1, -9, side - 0.1, 9)), true, 'a tyre on the kerb');
  assert.equal(wheelsHit(car, kerb(0, -0.5, 0, 0.5)), true, 'a stone between the wheels');
  assert.equal(wheelsHit({ ...car, heading: 90 * D }, kerb(-9, nose + 0.4, 9, nose + 0.4)), false);
});

test('placement: a car in a painted bay stands as steep as the bay, no wheel in the air', () => {
  const on = (h, lim) => surfaceCheck({ x: 0, z: 0, heading: 0, type: 0 }, (x, z) => 500 + h(x, z), null, 372, lim);
  const across = (x) => 0.08 * x, along = (x, z) => 0.15 * z;
  assert.equal(on(across), 'slope', 'at the kerb: 4 % across at most');
  assert.equal(on(along), 'slope', 'at the kerb: 12 % along at most');
  assert.equal(on(across, BAY_SURFACE), null, 'in a bay on 8 % across');
  assert.equal(on(along, BAY_SURFACE), null, 'in a bay on 15 % along');
  assert.equal(on((x) => 0.14 * x, BAY_SURFACE), 'slope', 'too steep for a bay as well');
  assert.equal(on((x, z) => (x > 0 && z > 0 ? -0.24 : 0), BAY_SURFACE), 'slope', 'one wheel over a hole');
});

test('placement: shipped parked cars pass every rule', () => {
  assert.ok(PARKED.length > 650, `${PARKED.length} parked cars (in the map bounds; kerb, asphalt and slope rules)`);
  assert.ok(env.obstacles.n > 50000, `${env.obstacles.n} obstacles`);
  const v = violations(PARKED, env.check);
  const by = {};
  for (const x of v) by[x.reason] = (by[x.reason] || 0) + 1;
  assert.equal(v.length, 0, `violations ${JSON.stringify(by)} e.g. ${JSON.stringify(v.slice(0, 3))}`);
});

test('placement: three of four painted bays have a car (w20: 39 % had one; after a full rebuild)', () => {
  let places = 0;
  for (const [, , , , ...q] of readJSON('pipeline/roads/street_survey.json').stalls) for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i]) < 1235 && Math.abs(q[i + 1]) < 1485) places++;
  const taken = PARKED.filter((c) => c.bay).length;       // (82 % are given one; the others have a tree, a post, a slope of more than 10 % across ... or are painted out)
  assert.ok(taken / places > 0.7, `${taken} of ${places}`);
});

/** body boxes of a moving vehicle (car: one; bus: one per section) */
function movingBoxes(c) {
  const out = [];
  if (!isBus(c.type)) {
    const T = TYPES[c.type], off = T.WB / 2 + T.FO - T.L / 2;
    out.push(carBox({ x: c.x + Math.sin(c.heading) * off, z: c.z - Math.cos(c.heading) * off, heading: c.heading, type: c.type }, 0, true));
    return out;
  }
  const secs = BUS_SECTIONS[c.type], T = TYPES[c.type];
  const box = (x, z, h, L, ahead) => ({ x: x + Math.sin(h) * ahead, z: z - Math.cos(h) * ahead, h, dx: Math.sin(h), dz: -Math.cos(h), hl: L / 2, hw: T.W / 2 + 0.1 });
  out.push(box(c.x, c.z, c.heading, secs[0].L, T.WB / 2 + T.FO - secs[0].L / 2));
  secs.slice(1).forEach((s, k) => { const o = c.secs[k]; out.push(box(o.x, o.z, o.h, s.L, s.axles[0] - s.L / 2)); });
  return out;
}

test('placement: moving traffic never spawns in or drives through parked cars or each other', (t) => {
  const parked = createCarIndex();
  for (const c of PARKED) parked.add(c);
  const near = (b) => {
    let d = Infinity;
    // parked index stores body boxes (no mirrors); the moving box has its mirrors
    for (const o of parked.boxes) if (Math.abs(o.x - b.x) < 16 && Math.abs(o.z - b.z) < 16) d = Math.min(d, boxGap(b, o));
    return d;
  };
  const views = [
    { x: -535.4, z: 661.6 },  // Rue du Liseron (perpendicular bays both sides)
    { x: -466.4, z: 513.2 },  // Avenue d'Ouchy
    { x: 87.0, z: -748.7 },   // Rue Centrale
    { x: -625, z: -1021 },    // Chauderon
  ];
  let minParked = Infinity, minSpawn = Infinity, samples = 0, spawned = 0;
  let worst = null;
  for (const view of views) {
    const sim = createTraffic(env.net, { seed: 5, maxCars: 150, maxBuses: 10, lines: LINES.lines, heightAt: () => 0, radius: 260 });
    const seen = new Set();
    for (let f = 0; f < 30 * 90; f++) {
      sim.step(1 / 30, view);
      const fresh = sim.cars.filter((c) => !seen.has(c.id));
      for (const c of fresh) {
        seen.add(c.id); spawned++;
        const bs = movingBoxes(c);
        for (const o of sim.cars) {
          if (o === c) continue;
          for (const b of bs) for (const ob of movingBoxes(o)) minSpawn = Math.min(minSpawn, boxGap(b, ob));
        }
      }
      if (f % 3) continue;
      for (const c of sim.cars) {
        if (Math.hypot(c.x - view.x, c.z - view.z) > 260) continue;
        for (const b of movingBoxes(c)) {
          const d = near(b);
          samples++;
          if (d < minParked) { minParked = d; worst = { x: +c.x.toFixed(1), z: +c.z.toFixed(1), type: c.type, el: c.els[c.ci].type }; }
        }
      }
    }
  }
  t.diagnostic(`spawns ${spawned}, samples ${samples}, min spawn gap ${minSpawn.toFixed(2)} m, closest pass to parked ${minParked.toFixed(2)} m`);
  assert.ok(spawned > 100 && samples > 10000, `${spawned} spawns, ${samples} samples`);
  assert.ok(minSpawn > 0.5, `spawn gap to other vehicles ${minSpawn.toFixed(2)} m`);
  assert.ok(minParked > 0.1, `closest pass to a parked car ${minParked.toFixed(2)} m at ${JSON.stringify(worst)}`);
});
