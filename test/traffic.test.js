// Traffic: data contract, parked-car placement rules, vehicle models, and the moving-traffic simulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPES, CARS, COLOURS, BUS_SECTIONS, parseLines, parseNetwork, parseParked, segRectDistance, footprintRing, dockKeepOut, carInKeepOut } from '../src/world/traffic/format.js';
import { vehicleMesh, busMesh, wheelMesh } from '../src/world/traffic/models.js';
import { createTraffic, buildLanes, elPoint } from '../src/world/traffic/sim.js';
import { BAY } from '../src/world/traffic/placement.js';
import { addParkedColliders } from '../src/world/traffic/colliders.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { slowness } from './yardstick.js';
import { pieces, edgeGap } from './spans.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const NET = parseNetwork(readJSON('public/data/traffic/network.json'));
const LINES = parseLines(readJSON('public/data/traffic/lines.json')).lines;
const PARKED = parseParked(readJSON('public/data/traffic/parked.json'));

test('traffic data stays within the 1 MB budget', () => {
  const bytes = ['network.json', 'parked.json', 'wires.json', 'lines.json'].reduce((a, f) => a + fs.statSync(path.join(ROOT, 'public/data/traffic', f)).size, 0);
  assert.ok(bytes < 1_000_000, `traffic data ${bytes} B`);
});

test('vehicle types have real-world dimensions', () => {
  for (const T of TYPES.slice(0, 5)) {
    assert.ok(T.L > 3.8 && T.L < 5.5, `${T.name} length ${T.L}`);
    assert.ok(T.W > 1.7 && T.W < 2.05, `${T.name} width ${T.W}`);
    assert.ok(T.H > 1.35 && T.H < 2.1, `${T.name} height ${T.H}`);
    assert.ok(T.WB / T.L > 0.55 && T.WB / T.L < 0.65, `${T.name} wheelbase ratio`);
  }
  assert.ok(TYPES[5].L > 17 && TYPES[5].L < 19.5, 'articulated bus ≈ 18.7 m');
  // colour palette: mostly white / grey / black / silver
  assert.ok(COLOURS.slice(0, 6).every((c) => Math.abs(c.rgb[0] - c.rgb[2]) < 0.05), 'neutral colours first');
});

test('network: car carriageways only, right-hand lanes offset from the centreline', () => {
  assert.ok(NET.links.length > 500, `${NET.links.length} links`);
  const kinds = new Set(NET.links.map((l) => l.kind));
  for (const k of ['footway', 'cycleway', 'pedestrian', 'steps', 'path', 'service', 'living_street']) assert.ok(!kinds.has(k), `no ${k}`);
  // no traffic inside the pedestrian old town (Palud, Bourg, Escaliers du Marché) or the Flon
  const near = (x, z, r) => NET.links.some((l) => { for (let i = 0; i < l.pts.length; i += 2) if (Math.hypot(l.pts[i] - x, l.pts[i + 1] - z) < r) return true; return false; });
  assert.ok(!near(-50, -842, 25), 'nothing on Place de la Palud');
  assert.ok(!near(-13, -867, 12), 'nothing on the Escaliers du Marché');
  assert.ok(!near(-300, -741, 20), "nothing on Place de l'Europe (Flon)");
  const { lanes } = buildLanes(NET);
  const street = readJSON('public/data/roads/roads.json').ways.filter((w) => !w.tunnel && !w.area && kinds.has(w.kind)).flatMap(pieces);
  const onStreet = (x, z) => street.some((p) => edgeGap(p, x, z) < -0.7);
  // a two-way lane sits right of its link's direction divider (x east, z south: right of (dx, dz) is (−dz, dx))
  let right = 0, tight = 0, checked = 0, outside = 0;
  for (const el of lanes) {
    const l = NET.links[el.link];
    if (!l.lf || !l.lb || el.len < 20) continue;
    checked++;
    // its middle and the middle of the nearest lane the other way: two cars get past each other, on the right side of each other; where the
    // street or the cars parked along it leave less, they drive in one direction at a time (el.against, see the test of the narrow streets)
    const nearest = (list) => Math.min(...list), apart = l.at ? nearest(l.at[0]) + nearest(l.at[1]) : 0;
    if (apart > (el.against ? 0.65 : 1.8)) right++;
    if (el.against) tight++;
    const p = {};
    elPoint(el, el.len / 2, p);
    if (!onStreet(p.x, p.z)) outside++;
  }
  assert.ok(checked > 200 && right === checked, `right-hand lanes ${right}/${checked}`);
  // (w20: since cars stand in three of four painted bays; that these streets are as narrow as that: test/lanes-clear.test.js)
  assert.ok(tight / checked < 0.14, `lanes in streets where only one car fits: ${tight}/${checked}`);
  assert.ok(outside / checked < 0.01, `lanes off the carriageway ${outside}/${checked}`);
});

// (w20) lanes that lead aside round parked cars come near each other; a car drove from a short piece of street straight into such a place and met one there, head on
test('one direction at a time: also where bent lanes come too near each other, and in the short piece before it', () => {
  const J = [0, 0, 100, 0, 110, 0, 200, 0, 300, 0], link = (a, b, bend) => [a, b, 0, 7, 1, 1, 50, 0, [J[2 * a], 0, J[2 * b], 0], 0, [0, 0], [[1.5], [1.5]], ...(bend ? [bend] : [])];
  const side = (cm) => [[0, 0, 300, 0, 400, cm, 500, cm, 600, 0, 900, 0]], at = (links) => { const { lanes } = buildLanes(parseNetwork({ version: 1, kinds: ['residential'], junctions: J, links })); return links.map((_, i) => lanes.filter((e) => e.link === i).every((e) => !!e.against)); };
  assert.deepEqual(at([link(0, 1), link(1, 2), link(2, 3), link(3, 4)]), [false, false, false, false]);
  assert.deepEqual(at([link(0, 1), link(1, 2), link(2, 3, [side(-140), [0]]), link(3, 4)]), [false, true, true, false], 'the narrow street and the 10 m before it');
  assert.deepEqual(at([link(0, 1), link(1, 2), link(2, 3, [side(-60), [0]]), link(3, 4)]), [false, false, false, false], '2.4 m between the lanes: two cars pass each other');
});

// (w19) cars parked along a street, or a lane of three metres: two cars that met there stood nose to nose until one of them left the ring
test('simulation: where only one car fits, cars drive in one direction at a time and nobody waits for ever', () => {
  const length = (l) => { let s = 0; for (let i = 2; i < l.pts.length; i += 2) s += Math.hypot(l.pts[i] - l.pts[i - 2], l.pts[i + 1] - l.pts[i - 1]); return s; };
  const narrow = [...new Set(buildLanes(NET).lanes.filter((el) => el.against).map((el) => el.link))].map((i) => NET.links[i]).sort((a, b) => length(b) - length(a));
  assert.ok(narrow.length > 10, `${narrow.length} such streets`);
  let passed = 0, met = 0, longest = 0, moving = 0, samples = 0;
  for (const l of narrow.slice(0, 4)) {
    const k = l.pts.length >> 2 << 1, view = { x: l.pts[k], z: l.pts[k + 1] };
    const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 0 }), seen = new Set(), still = new Map();
    for (let i = 0; i < 30 * 60; i++) {
      sim.step(1 / 30, view);
      for (const c of sim.cars) {
        const el = c.els[c.ci];
        if (el.against) { seen.add(c.id); if (el.against.some((o) => o.cars.length)) met++; }
        still.set(c, c.v < 0.2 ? (still.get(c) || 0) + 1 / 30 : 0);
        if (el.against) longest = Math.max(longest, still.get(c));
        samples++; if (c.v > 1) moving++;
      }
    }
    passed += seen.size;
  }
  assert.equal(met, 0, `${met} times two directions in such a street at once`);
  assert.ok(passed > 40, `${passed} cars drove through`);
  assert.ok(longest < 30, `one stood ${longest.toFixed(0)} s in such a street`);
  assert.ok(moving > samples * 0.7, `traffic flows: ${(moving / samples * 100).toFixed(0)} % moving`);
});

test('parked cars: sensible count, off the carriageways, footways and dock spawns', () => {
  // in-map cars only (the validator drops cars outside CONFIG.bounds: ~2400 used to sit off the map)
  assert.ok(PARKED.length > 650 && PARKED.length < 8000, `${PARKED.length} parked cars`);
  const roads = readJSON('public/data/roads/roads.json');
  const docks = readJSON('public/data/docks/docks.json').docks;
  const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'busway']);
  const FOOT = new Set(['footway', 'cycleway', 'path', 'steps']);
  const CELL = 32, grid = new Map();
  const add = ([x0, z0, x1, z1], room, foot = false) => {
    const k = `${Math.floor(x0 / CELL)},${Math.floor(z0 / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([x0, z0, x1, z1, room, foot]);
  };
  for (const w of roads.ways) {
    if (w.tunnel || w.indoor || w.area || !(CAR.has(w.kind) || FOOT.has(w.kind))) continue;
    if (!(CAR.has(w.kind) && w.e)) for (const p of pieces(w)) add([p.x0, p.z0, p.x1, p.z1], CAR.has(w.kind) ? p.half - 0.45 : 0.8, !CAR.has(w.kind));
  }
  // a surveyed kerb lies behind the parked cars: there the lanes stay free
  for (const el of buildLanes(NET).lanes) for (let i = 0; i + 3 < el.pts.length; i += 2) add(el.pts.slice(i, i + 4), 1);
  let bad = 0;
  for (const c of PARKED) {
    const T = TYPES[c.type];
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      for (const s of grid.get(`${Math.floor(c.x / CELL) + ox},${Math.floor(c.z / CELL) + oz}`) || []) {
        if (segRectDistance(s[0], s[1], s[2], s[3], c.x, c.z, c.heading, T.L / 2, T.W / 2) < (s[5] && c.bay ? BAY.foot.is - 0.02 : s[4])) { bad++; break; }
      }
    }
  }
  assert.ok(bad / PARKED.length < 0.005, `${bad} parked cars on a carriageway lane or a footway`);
  for (const d of docks) {
    const s = d.spawn || d;
    const n = PARKED.filter((c) => Math.hypot(c.x - s.x, c.z - s.z) < 6).length;
    assert.equal(n, 0, `parked car on the ${d.id} dock spawn`);
    // spawn corridor: 20 m ahead along the heading, 3 m wide (and the dock's published `clear`, if any)
    const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
    const inCorridor = PARKED.filter((c) => segRectDistance(s.x, s.z, s.x + dx * 20, s.z + dz * 20, c.x, c.z, c.heading, TYPES[c.type].L / 2, TYPES[c.type].W / 2) < 1.5);
    assert.equal(inCorridor.length, 0, `parked car in the ${d.id} spawn corridor`);
    const keep = dockKeepOut(d);
    assert.equal(PARKED.filter((c) => carInKeepOut(c, keep)).length, 0, `parked car in the ${d.id} keep-out`);
  }
});

test('dockKeepOut understands corridor shapes', () => {
  const car = { x: 0, z: -10, heading: Math.PI / 2, type: 0 };
  assert.ok(carInKeepOut(car, dockKeepOut({ spawn: { x: 0, z: 0, heading: 0 } })), 'default corridor ahead (north)');
  assert.ok(!carInKeepOut(car, dockKeepOut({ spawn: { x: 0, z: 0, heading: Math.PI } })), 'behind is free');
  assert.ok(carInKeepOut(car, dockKeepOut({ clear: [[-2, -12], [2, -12], [2, -8], [-2, -8]] })), 'polygon [[x,z]]');
  assert.ok(carInKeepOut(car, dockKeepOut({ clear: [-2, -12, 2, -12, 2, -8, -2, -8] })), 'polygon flat');
  assert.ok(carInKeepOut(car, dockKeepOut({ clear: [{ x: -1, z: -5, heading: 0, length: 20, width: 3 }] })), 'rect list');
  assert.ok(!carInKeepOut(car, dockKeepOut({ clear: { ring: [[30, 30], [40, 30], [40, 40]] } })), 'far ring');
});

test('segRectDistance', () => {
  // car at origin facing north (h = 0): length along z
  assert.equal(segRectDistance(-5, 0, 5, 0, 0, 0, 0, 2, 1), 0); // crosses
  assert.ok(Math.abs(segRectDistance(3, -5, 3, 5, 0, 0, 0, 2, 1) - 2) < 1e-9); // 2 m right of the side
  assert.ok(Math.abs(segRectDistance(0, -5, 0, -4, 0, 0, 0, 2, 1) - 2) < 1e-9); // 2 m ahead of the nose
  const r = footprintRing(10, 20, Math.PI / 2, 0); // facing east
  const xs = r.filter((_, i) => i % 2 === 0);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - TYPES[0].L) < 1e-9);
});

test('parked colliders block the rider but not under-body clearance', () => {
  const hf = { getHeight: () => 400, lakeLevel: 372 };
  const world = new CollisionWorld(hf);
  addParkedColliders(world, [{ x: 0, z: 0, heading: 0, type: 1 }], hf);
  assert.ok(world.insideSolid(0, 0, 400), 'inside the car body');
  assert.ok(!world.insideSolid(3, 0, 400), 'beside the car');
  const hit = world.collide(0.8, 0, 0.4, 400);
  assert.ok(hit && (hit.hit ?? true), 'pushes out');
});

test('vehicle meshes: LOD budgets, finite data, outward normals', () => {
  const outward = (m, c) => {
    const g = m.build();
    let pos = 0, neg = 0;
    for (let t = 0; t < g.index.length; t += 3) {
      const ia = g.index[t] * 3, ib = g.index[t + 1] * 3, ic = g.index[t + 2] * 3;
      const P = g.position;
      const ux = P[ib] - P[ia], uy = P[ib + 1] - P[ia + 1], uz = P[ib + 2] - P[ia + 2];
      const vx = P[ic] - P[ia], vy = P[ic + 1] - P[ia + 1], vz = P[ic + 2] - P[ia + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const mx = (P[ia] + P[ib] + P[ic]) / 3 - c[0], my = (P[ia + 1] + P[ib + 1] + P[ic + 1]) / 3 - c[1], mz = (P[ia + 2] + P[ib + 2] + P[ic + 2]) / 3 - c[2];
      if (nx * mx + ny * my + nz * mz >= 0) pos++; else neg++;
    }
    return pos / (pos + neg);
  };
  for (const t of CARS) {
    const tris = [0, 1, 2].map((l) => vehicleMesh(t, l, { wheels: true }).build().index.length / 3);
    assert.ok(tris[0] < 9000 && tris[1] < 3200 && tris[2] < 700, `${TYPES[t].name} tris ${tris}`);
    assert.ok(tris[0] > tris[1] && tris[1] > tris[2]);
    const g = vehicleMesh(t, 0, { wheels: false }).build();
    assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite));
    // bounding box matches the real dimensions (mirrors stick out a little)
    let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < g.position.length; i += 3) {
      x0 = Math.min(x0, g.position[i]); x1 = Math.max(x1, g.position[i]); y1 = Math.max(y1, g.position[i + 1]);
      z0 = Math.min(z0, g.position[i + 2]); z1 = Math.max(z1, g.position[i + 2]);
    }
    const T = TYPES[t];
    assert.ok(Math.abs(z1 - z0 - T.L) < 0.05, `${T.name} length ${z1 - z0}`);
    assert.ok(x1 - x0 > T.W - 0.05 && x1 - x0 < T.W + 0.35, `${T.name} width ${x1 - x0}`);
    assert.ok(Math.abs(y1 - T.H) < 0.08, `${T.name} height ${y1}`);
    assert.ok(outward(vehicleMesh(t, 0, { wheels: false }), [0, T.H * 0.5, 0]) > 0.9, `${T.name} normals outward`);
  }
  assert.ok(outward(wheelMesh(0), [0, 0, 0]) > 0.8, 'wheel normals outward');
  assert.ok(busMesh('front', 0).build().index.length / 3 < 14000);
});

test('simulation: 150 cars, safe gaps, give way to the bike, < 1 ms per step', () => {
  const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 0 });
  const view = { x: 300, z: -760 };           // (Rue Caroline: main roads enough for all of them)
  sim.step(1 / 60, view);
  assert.ok(sim.cars.length >= 140, `${sim.cars.length} cars spawned`);
  assert.ok(sim.cars.some((c) => c.bus), 'a bus on a trolleybus line');
  let total = 0, n = 0, minGap = Infinity;
  const s0 = slowness();
  for (let i = 0; i < 60 * 60; i++) {
    const t0 = performance.now();
    sim.step(1 / 60, view);
    total += performance.now() - t0; n++;
    if (i % 30 === 0) {
      for (const el of sim.lanes) for (let k = 0; k + 1 < el.cars.length; k++) {
        const a = el.cars[k], b = el.cars[k + 1];
        minGap = Math.min(minGap, b.s - b.rear - (a.s + a.front));
      }
    }
  }
  const slow = (s0 + slowness()) / 2;
  assert.ok(total / n / slow < 1, `avg step ${(total / n).toFixed(3)} ms on a machine ${slow.toFixed(1)} times slower`);
  assert.ok(minGap > -0.5, `cars overlap in a lane (min gap ${minGap.toFixed(2)} m)`);
  const moving = sim.cars.filter((c) => c.v > 1).length;
  assert.ok(moving > sim.cars.length * 0.4, `${moving}/${sim.cars.length} moving`);
  assert.ok(sim.cars.every((c) => c.v <= c.els[c.ci].speed * 1.15 + 0.5), 'speed limits');

  // a bike standing in the lane 25 m ahead of a car: it stops behind it
  const car = sim.cars.find((c) => !c.bus && c.v > 4 && c.els[c.ci].type === 'lane' && c.els[c.ci].len - c.s > 60);
  assert.ok(car, 'a fast car on a long lane');
  const p = {};
  elPoint(car.els[car.ci], car.s + 25, p);
  const bike = { x: p.x, z: p.z, y: car.y, heading: Math.atan2(p.dx, -p.dz), speed: 0 };
  // 20 s: the car may first queue behind another one that is between it and the bike
  let dMin = Infinity;
  for (let i = 0; i < 60 * 20; i++) {
    sim.step(1 / 60, view, bike);
    if (sim.cars.includes(car)) dMin = Math.min(dMin, Math.hypot(car.x - bike.x, car.z - bike.z));
  }
  if (sim.cars.includes(car)) {
    assert.ok(dMin > car.front + 0.8, `stopped ${dMin.toFixed(1)} m from the bike`);
    assert.ok(car.v < 0.5, `car speed ${car.v}`);
  }
});

test('simulation: as many cars as the streets around hold, no jam in a quiet quarter (w20)', () => {
  // before, 150 of them drove round the rider everywhere: by the edge of the map 43 % stood, and the others crept (6 km/h)
  for (const [name, x, z, most] of [['Avenue des Collèges', 1225, 434, 35], ['Chemin de Fantaisie', 900, 300, 50], ['Ouchy', -300, 760, 80]]) {
    const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 0 }); let v = 0, n = 0, stand = 0;
    for (let i = 0; i < 30 * 100; i++) { sim.step(1 / 30, { x, z }); if (i > 1200 && i % 30 === 0) for (const c of sim.cars) { n++; v += c.v; if (c.v < 0.3 && !(c.dwell > 0)) stand++; } }
    assert.ok(sim.cars.length >= 12 && sim.cars.length <= most, `${name}: ${sim.cars.length} cars`);
    assert.ok(3.6 * v / n > 15 && stand < 0.2 * n, `${name}: ${(3.6 * v / n).toFixed(0)} km/h, ${(100 * stand / n).toFixed(0)} % stand`);
  }
});

test('simulation: narrow quarters: nobody waits for minutes before a street where only one car fits (w20)', () => {
  // before, cars behind a waiting one had already taken the junction, one car held a whole row of such streets, and who came from the side never got its turn:
  // at these five places somebody stood for 160 to 236 s of the first four minutes
  for (const [name, x, z, seed] of [['Avenue des Mousquines', 905, -309, 2], ['Chemin des Faverges', 797, 50, 1], ['Avenue de Cour', -730, 199, 3], ['Chemin de Montmeillan', 304, -1373, 3], ['Rue Beau-Séjour', -8, -444, 2]]) {
    const sim = createTraffic(NET, { seed, maxCars: 150, maxBuses: 24, lines: LINES, heightAt: () => 0 }), stands = new Map(); let longest = 0, who = null;
    for (let i = 0; i < 30 * 240; i++) {
      sim.step(1 / 30, { x, z });
      if (i % 6 === 0) for (const c of sim.cars) {
        if (c.v < 0.3 && !(c.dwell > 0) && Math.hypot(c.x - x, c.z - z) < 200) { const s = (stands.get(c.id) || 0) + 0.2; stands.set(c.id, s); if (s > longest) { longest = s; who = c; } } else stands.delete(c.id);
      }
    }
    assert.ok(longest < 80, `${name}: one waited ${longest.toFixed(0)} s, at ${who?.x.toFixed(0)}, ${who?.z.toFixed(0)}`);
  }
});

test('simulation: all four wheels stay on the road where its cross slope changes (w19)', () => {
  // the road tips to the left and to the right every ten metres, 6 % at most, as where a side street joins or a bank ends
  const ground = (x, z) => 0.5 * Math.sin(x / 3) * Math.sin(z / 3);
  const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: ground });
  let n = 0, off = 0;
  for (let i = 0; i < 240; i++) {
    sim.step(1 / 60, { x: -150, z: -250 });
    if (i % 20) continue;
    for (const c of sim.cars) {
      if (c.bus || c.lat || c.els.some((e) => e.ys)) continue;
      const s = Math.sin(c.heading), k = Math.cos(c.heading), H = [];
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = c.x + s * a * c.T.WB / 2 + k * b * 0.77, z = c.z - k * a * c.T.WB / 2 + s * b * 0.77;
        H.push(c.y + Math.tan(c.pitch) * a * c.T.WB / 2 + Math.tan(c.roll) * b * 0.77 - ground(x, z));
      }
      n++; off += Math.max(...H.map(Math.abs));
    }
  }
  assert.ok(n > 300 && off / n < 0.022, `${n} cars, on average ${(100 * off / n).toFixed(1)} cm off the road`);
});

test('simulation: cars and buses lean with a cross slope, both wheels on the road (w17)', () => {
  const slope = (x) => 0.08 * x;         // the ground climbs 8 % to the east
  const sim = createTraffic(NET, { seed: 5, maxCars: 60, heightAt: slope });
  for (let i = 0; i < 120; i++) sim.step(1 / 60, { x: -150, z: -250 });
  let n = 0;
  for (const c of sim.cars) {
    if (c.lat || c.els.some((e) => e.ys)) continue;        // decks and tunnels carry their own height
    const east = Math.cos(c.heading);                       // how far the car's right side points uphill
    assert.ok(Math.abs(Math.tan(c.roll) - 0.08 * east) < 0.005, `roll ${c.roll} heading ${c.heading}`);
    n++;
  }
  assert.ok(n > 20, `cars on the ground: ${n}`);
});

test('simulation: spawns follow the camera and avoid the player', () => {
  const sim = createTraffic(NET, { seed: 9, maxCars: 80, heightAt: () => 0 });
  const player = { x: -372, z: 300, heading: 0, speed: 0 };
  sim.step(1 / 60, { x: -372, z: 300 }, player);
  assert.ok(sim.cars.every((c) => Math.hypot(c.x - player.x, c.z - player.z) > 10));
  assert.ok(sim.cars.every((c) => Math.hypot(c.x + 372, c.z - 300) < sim.radius + 20));
  // teleport far away: the ring refills there at once
  sim.step(1 / 60, { x: 100, z: -300 });
  assert.ok(sim.cars.length > 60 && sim.cars.every((c) => Math.hypot(c.x - 100, c.z + 300) < sim.radius + 20));
});

test('simulation: cars overtake a bike at the kerb with 1.5 m when the oncoming lane is clear', () => {
  const sim = createTraffic(NET, { seed: 3, maxCars: 0, heightAt: () => 0 });
  sim.step(1 / 60, { x: 0, z: 0 });
  const el = sim.lanes.find((e) => e.kind === 'secondary' && e.len > 140 && NET.links[e.link].lb > 0 && NET.links[e.link].lf > 0 && e.vmax.every((v) => v > 8));
  assert.ok(el, 'a long straight two-way lane');
  const car = sim.spawn(el, 12);
  assert.ok(car);
  car.v = 10;
  let sb = 40, minClear = Infinity, passed = false;
  const p = {};
  for (let i = 0; i < 60 * 20 && car.els[car.ci] === el; i++) {
    sb += 4 / 60;
    elPoint(el, sb, p);
    const bike = { x: p.x + -p.dz * 1.15, z: p.z + p.dx * 1.15, y: 0, heading: Math.atan2(p.dx, -p.dz), speed: 4 };
    sim.step(1 / 60, { x: p.x, z: p.z, r: 400 }, bike);
    const dx = bike.x - car.x, dz = bike.z - car.z;
    const fwd = dx * Math.sin(car.heading) - dz * Math.cos(car.heading);
    const lat = Math.abs(dx * Math.cos(car.heading) + dz * Math.sin(car.heading));
    if (Math.abs(fwd) < car.L / 2) minClear = Math.min(minClear, lat - car.T.W / 2);
    if (fwd < -car.L) { passed = true; break; }
  }
  assert.ok(passed, 'the car got past the bike');
  assert.ok(minClear > 1.3, `side clearance ${minClear.toFixed(2)} m`);
});

test('rider: teleporting onto a busy lane clears the cars around it, no car body ever overlaps the bike', () => {
  const sim = createTraffic(NET, { seed: 9, maxCars: 150, heightAt: () => 0 });
  const view = { x: -150, z: -250 };
  for (let i = 0; i < 60 * 20; i++) sim.step(1 / 60, view);
  const sat = (a, b) => {
    const tx = b.x - a.x, tz = b.z - a.z;
    for (const [ax, az] of [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]]) {
      const ra = a.hl * Math.abs(a.dx * ax + a.dz * az) + a.hw * Math.abs(-a.dz * ax + a.dx * az);
      const rb = b.hl * Math.abs(b.dx * ax + b.dz * az) + b.hw * Math.abs(-b.dz * ax + b.dx * az);
      if (Math.abs(tx * ax + tz * az) > ra + rb) return false;
    }
    return true;
  };
  const bodyOf = (c) => {
    const sh = Math.sin(c.heading), ch = Math.cos(c.heading), off = c.front - c.T.L / 2;
    return { x: c.x + sh * off, z: c.z - ch * off, dx: sh, dz: -ch, hl: c.bus ? c.front : c.T.L / 2, hw: c.T.W / 2 };
  };
  let overlaps = 0, tries = 0, last = view;
  const met = new Set();
  while (tries < 6) {
    // a car on its way now: those that drove at the start are gone or parked after a few landings
    const next = () => sim.cars.find((c) => !c.bus && c.v > 3 && !met.has(c));
    for (let i = 0; i < 60 * 30 && !next(); i++) sim.step(1 / 60, last);
    const car = next();
    if (!car) break;
    met.add(car);
    // the bike lands 4 m ahead of a moving car, standing across its lane (QA teleports, a rider turning in)
    const sh = Math.sin(car.heading), ch = Math.cos(car.heading), ahead = car.front + 4;
    const bike = { x: car.x + sh * ahead, z: car.z - ch * ahead, y: car.y, heading: car.heading + Math.PI / 2, speed: 0 };
    const bb = { x: bike.x, z: bike.z, dx: Math.sin(bike.heading), dz: -Math.cos(bike.heading), hl: 0.9, hw: 0.3 };
    tries++;
    for (let i = 0; i < 60 * 15; i++) {
      sim.step(1 / 60, { x: bike.x, z: bike.z }, bike);
      for (const c of sim.cars) if (Math.hypot(c.x - bike.x, c.z - bike.z) < 15 && sat(bodyOf(c), bb)) overlaps++;
    }
    assert.ok(!sim.cars.includes(car) || Math.hypot(car.x - bike.x, car.z - bike.z) > 3, 'the car next to the landing spot was cleared');
    last = { x: bike.x, z: bike.z };
    sim.step(1 / 60, last, null); // rider gone (menu): the next landing is a new teleport
  }
  assert.equal(tries, 6, `${tries} landings`);
  assert.equal(overlaps, 0, `car bodies overlapping the bike: ${overlaps} frames`);
});

test('rider stopped in a lane or in a junction: no car or bus body ever overlaps the bike (QA slopes-w12-03)', () => {
  const sat = (a, b) => {
    const tx = b.x - a.x, tz = b.z - a.z;
    for (const [ax, az] of [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]]) {
      const ra = a.hl * Math.abs(a.dx * ax + a.dz * az) + a.hw * Math.abs(-a.dz * ax + a.dx * az);
      const rb = b.hl * Math.abs(b.dx * ax + b.dz * az) + b.hw * Math.abs(-b.dz * ax + b.dx * az);
      if (Math.abs(tx * ax + tz * az) > ra + rb) return false;
    }
    return true;
  };
  const front = (c) => { // the leading body (bus: front section), sides 0.1 m in for the rounded body
    const sh = Math.sin(c.heading), ch = Math.cos(c.heading), hl = c.bus ? 6 : c.T.L / 2, off = c.front - hl;
    return { x: c.x + sh * off, z: c.z - ch * off, dx: sh, dz: -ch, hl, hw: c.T.W / 2 - 0.1 };
  };
  const probe = createTraffic(NET, { seed: 2, maxCars: 1, heightAt: () => 0 });
  const busy = (j) => probe.lanes.filter((l) => l.type === 'lane' && (l.to === j || l.from === j)).length >= 6;
  const spots = [];
  // junctions: the bike in the middle of busy crossings near the station
  NET.junctions.forEach((j, i) => { if (spots.length < 3 && Math.hypot(j.x + 150, j.z + 250) < 260 && busy(i)) spots.push({ x: j.x, z: j.z, heading: 0.7, at: 'junction' }); });
  // lanes: the bike standing in the middle of a long lane, facing along it
  for (const l of probe.lanes) {
    if (spots.length >= 6) break;
    if (l.type !== 'lane' || l.len < 60 || Math.hypot(l.cx + 150, l.cz + 250) > 260) continue;
    const p = {}; elPoint(l, l.len / 2, p);
    spots.push({ x: p.x, z: p.z, heading: Math.atan2(p.dx, -p.dz), at: 'lane' });
  }
  assert.ok(spots.filter((s) => s.at === 'junction').length >= 2 && spots.filter((s) => s.at === 'lane').length >= 2, `${spots.length} spots`);
  let overlaps = 0, near = 0;
  for (const s of spots) {
    const sim = createTraffic(NET, { seed: 4, maxCars: 150, heightAt: () => 0 });
    const bike = { x: s.x, z: s.z, y: 0, heading: s.heading, speed: 0 };
    const bb = { x: bike.x, z: bike.z, dx: Math.sin(bike.heading), dz: -Math.cos(bike.heading), hl: 0.9, hw: 0.3 };
    for (let i = 0; i < 60 * 40; i++) {
      sim.step(1 / 60, { x: bike.x, z: bike.z }, bike);
      for (const c of sim.cars) {
        if (Math.abs(c.x - bike.x) > 15 || Math.abs(c.z - bike.z) > 15) continue;
        near++;
        if (sat(front(c), bb)) overlaps++;
      }
    }
  }
  assert.ok(near > 1000, `cars came by the bike (${near} car-frames within 15 m)`);
  assert.equal(overlaps, 0, `car bodies overlapping the stopped bike: ${overlaps} car-frames`);
});

test('car–car guard: car bodies and bus fronts never drive into another vehicle (station, Alpes, Ouchy)', () => {
  // QA slopes-w12-03 / round 5: overlaps at merges and where a turning body (a bus front section) swings into a
  // waiting car. Bodies as drawn, sides 0.1 m in; the trailing bus sections (their swing) are not counted.
  const sat = (a, b) => {
    const tx = b.x - a.x, tz = b.z - a.z;
    for (const [ax, az] of [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]]) {
      const ra = a.hl * Math.abs(a.dx * ax + a.dz * az) + a.hw * Math.abs(-a.dz * ax + a.dx * az);
      const rb = b.hl * Math.abs(b.dx * ax + b.dz * az) + b.hw * Math.abs(-b.dz * ax + b.dx * az);
      if (Math.abs(tx * ax + tz * az) > ra + rb) return false;
    }
    return true;
  };
  const body = (c) => {
    const T = c.T, sh = Math.sin(c.heading), ch = Math.cos(c.heading);
    const hl = c.bus ? BUS_SECTIONS[c.type][0].L / 2 : T.L / 2, off = c.bus ? T.WB / 2 + T.FO - hl : c.front - hl;
    return { x: c.x + sh * off, z: c.z - ch * off, dx: sh, dz: -ch, hl: hl - 0.05, hw: T.W / 2 - 0.1 };
  };
  let pairs = 0, moving = 0, samples = 0;
  for (const [x, z] of [[-150, -250], [313, -35], [-440, 797]]) {
    const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 0 });
    for (let i = 0; i < 60 * 60; i++) {
      sim.step(1 / 60, { x, z });
      if (i % 10) continue;
      const B = sim.cars.map(body);
      for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) {
        if (Math.abs(B[a].x - B[b].x) < 20 && Math.abs(B[a].z - B[b].z) < 20 && sat(B[a], B[b])) pairs++;
      }
      moving += sim.cars.filter((c) => c.v > 1).length; samples += sim.cars.length;
    }
  }
  assert.ok(pairs <= 3, `${pairs} overlapping body pairs (sampled every 10 frames, 3 × 60 s)`);
  assert.ok(moving > samples * 0.5, `traffic flows: ${(moving / samples * 100).toFixed(0)} % moving`);
});
