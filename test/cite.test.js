// Under the Pont Bessières and below the cathedral (w19, reports 79, 80, 83, 84).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { at, floor, arch, W, DEEP, SPRING, inVault, frame } from '../src/world/roads/vault.js';
import { buildNamedBridge } from '../src/world/roads/bridges.js';
import { parseVenues, THING_SIZE } from '../src/world/venues/format.js';
import { CLOSED_WAYS } from '../src/world/props/parks.js';
import { buildGraph } from '../src/robot/graph.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const gz = (p) => zlib.gunzipSync(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
const { world, heightfield: hf, roads } = await loadWorld();
const venues = parseVenues(json('public/data/venues/venues.json')), walls = JSON.parse(gz('public/data/walls/walls.json.gz')).walls;
const of = (id) => walls.filter((w) => w.id === id).map((w) => Array.from({ length: w.p.length / 4 }, (_, i) => w.p.slice(4 * i, 4 * i + 4)));

/** Rides from (x, z) towards a heading, t seconds; → the states on the way */
function ride(x, z, y, dir, t, input = { throttle: 0.5 }) {
  const s = createBikeState({ x, z, y, heading: Math.atan2(dir[0], -dir[1]) }, world), out = [];
  s.y = y;
  for (let i = 0; i < t * 120; i++) { stepBike(s, { throttle: 0, steer: 0, brake: 0, boost: false, ...input }, 1 / 120, world); if (i % 12 === 0) out.push({ x: s.x, y: s.y, z: s.z }); }
  return out;
}

test('report 79: one rides from the terrace in under the bridge and out again', () => {
  const [x, z] = at(10.4, -1.2), [ix, iz] = at(10.4, 7), dir = [ix - x, iz - z];
  const way = ride(x, z, world.groundAt(x, z, 507.5).y, dir, 5), deep = Math.max(...way.map((p) => frame(p.x, p.z)[1]));
  assert.ok(deep > 3, `${deep.toFixed(1)} m in`);
  for (const p of way) if (inVault(p.x, p.z, 0.3)) assert.ok(Math.abs(p.y - floor(frame(p.x, p.z)[1])) < 0.25, `y ${p.y}`);
  const [ox, oz] = at(10.4, 5), out = ride(ox, oz, floor(5), [x - ox, z - oz], 5);
  assert.ok(Math.min(...out.map((p) => frame(p.x, p.z)[1])) < -0.5, 'out again');
});

test('report 79: walls on three sides, the street over it stays the street', () => {
  for (const [a, d, da, dd] of [[1.2, 3, -1, 0], [W - 1.2, 3, 1, 0], [W / 2, DEEP - 0.7, 0, 1]]) {
    const [x, z] = at(a, d), [x1, z1] = at(a + da, d + dd);
    assert.ok(ride(x, z, floor(d), [x1 - x, z1 - z], 4).every((p) => inVault(p.x, p.z, 0)), `through the wall at ${a}, ${d}`);
  }
  const [x, z] = at(W / 2, 6), g = world.groundAt(x, z, 515.8);
  assert.ok(g.y > 515 && g.deckKind !== 'tunnel', `${g.y}`);
});

test('report 79: the arch is open in its face, which reaches round it, and the wall behind that has the same opening', async () => {
  const s = json('public/data/roads/bridges.json').structures.find((q) => q.id === 'outline/1265082474'), Q = [];
  const kit = new Proxy({}, { get: (_, k) => (k === 'quad' ? (...q) => Q.push(q.slice(0, 4)) : () => 0) });
  buildNamedBridge({ ashlar: kit, concrete: kit, steel: kit, iron: kit, structure: kit }, hf, s, { '-1': [], 1: [] });
  const face = Q.map((q) => q.map((p) => [...frame(p[0], p[2]), p[1]])).filter((q) => q.every((p) => Math.abs(p[1]) < 0.3));
  const covers = (a, y) => face.some((q) => { const A = q.map((p) => p[0]), lo = Math.max(q[0][2], q[1][2]), hi = Math.min(q[2][2], q[3][2]); return a > Math.min(...A) - 1e-6 && a < Math.max(...A) + 1e-6 && y > lo && y < hi; });
  for (let a = 1; a < W; a += 1) {
    assert.ok(!covers(a, 508), `closed at ${a}`);
    assert.ok(covers(a, arch(a) + 0.9), `see-through over the arch at ${a}`);
  }
  for (const a of [-2, -1, W + 1]) assert.ok(covers(a, 508.5), `no masonry beside it at ${a}`);
  for (const a of [1, 4, 7, 10, 14]) {
    const [x, z] = at(a, -1), [x1, z1] = at(a, 1);
    const h = world.raycast(x, z, x1 - x, z1 - z, 2, floor(0));     // (a table may stand there)
    assert.ok(!h || h.id === 'venue', `${h?.id} stands across the opening at ${a}`);
  }
});

test('report 79: tables, bar and lights stand on the floor under the arch, not on the street over it', () => {
  const seats = venues.seats.filter((s) => inVault(s.x, s.z)), things = venues.things.filter((t) => inVault(t.x, t.z));
  assert.ok(seats.length >= 10, `${seats.length} tables`);
  assert.ok(things.some((t) => t.kind === 'counter'));
  for (const s of [...seats, ...things]) assert.ok(Math.abs(s.y - floor(frame(s.x, s.z)[1])) < 0.02, `${s.y}`);
  for (const t of things) assert.ok(inVault(t.x, t.z, Math.min(...THING_SIZE[t.kind].slice(0, 2))));
  for (const [x0, y0, z0] of venues.bulbs.filter((b) => inVault(b[0], b[2]))) assert.ok(y0 < SPRING + 0.5 && y0 > floor(0) + 2.4, `${x0}, ${z0}: ${y0}`);
});

test('report 80: the yard of the school is closed: nobody rides in, walks in or is led in', () => {
  const S = 0.25, seen = new Set(), q = [[Math.round(147 / S), Math.round(-794 / S), 505.9]];
  let inside = 0;
  while (q.length) {
    const [i, j, y] = q.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + a) * S, z = (j + b) * S, k = `${i + a},${j + b}`;
      if (seen.has(k) || x < 100 || x > 150 || z < -800 || z > -778) continue;
      const g = world.groundAt(x, z, y).y;
      if (Math.abs(g - y) > 0.35) continue;
      const h = world.collide(x, z, 0.35, g);
      if (world.insideSolid(x, z, g) || (h && (h.hit || Math.hypot((h.x ?? x) - x, (h.z ?? z) - z) > 1e-4))) continue;
      seen.add(k); q.push([i + a, j + b, g]);
      if (x < 141.5 && z > -794) inside++;
    }
  }
  assert.ok(seen.size > 60, `the landing of the stair is open (${seen.size})`);
  assert.equal(inside, 0);
  assert.ok(CLOSED_WAYS.has(342162505));
  const b = gz('public/data/people/people.bin.gz'), n = b.readUInt32LE(8), unit = b.readFloatLE(20);
  for (let k = 0; k < n; k++) { const x = b.readInt16LE(24 + 6 * k) * unit, z = b.readInt16LE(26 + 6 * k) * unit; assert.ok(!(x > 106 && x < 141 && z > -789 && z < -785), `somebody walks at ${x}, ${z}`); }
  const g = buildGraph(roads, { heightfield: hf, world });
  assert.ok(!g.areas.some((a) => a.id === 342162505), 'a route leads across it');
});

test('report 84: one level stone parapet, 1.05 m over the terrace, round the whole bastion', () => {
  const [P] = of('cathedrale-sud');
  for (const [x, , , top] of P) assert.ok(Math.abs(top - 526.8) < 0.04, `top ${top} at x ${x}`);
  let L = 0; for (let k = 1; k < P.length; k++) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  assert.ok(L > 58, `${L}`);
  for (const [x, z] of [[43.4, -931.1], [39.5, -928.4], [38.9, -926.5], [44.1, -901], [48.4, -890.9], [59, -891.9]]) {   // round both corners (laser 2025)
    const d = Math.min(...P.slice(1).map((b, k) => { const a = P[k], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); }));
    assert.ok(d < 0.5, `no parapet at ${x}, ${z}: ${d}`);
  }
  for (const [x, z, dx, dz] of [[47.5, -900, -1, 0.1], [48.6, -894, -0.7, 0.7], [54, -894.5, 0, 1]]) {
    const y = hf.getHeight(x, z);
    assert.ok(Math.abs(y - 525.8) < 0.25, `terrace ${y}`);
    for (const p of ride(x, z, y, [dx, dz], 5, { throttle: 1 })) assert.ok(p.y > 525, `over the edge at ${p.x}, ${p.z}`);
  }
  // the ground right below the wall is that of the court, no spike at the height of the terrace
  for (const x of [53, 55, 57, 59]) for (const z of [-891, -889.5]) assert.ok(hf.getHeight(x, z) < 523.4, `${hf.getHeight(x, z)} at ${x}, ${z}`);
});

test('report 83: Les Jardins: a garden with four beds round a pool, gravel, parasols, a hut', () => {
  const v = venues.venues.find((q) => q.id === 'les-jardins');
  assert.ok(v);
  const here = (o) => o.x > 38 && o.x < 55 && o.z > -903 && o.z < -868;      // (the bar at the end wall of the house: report 94, cite2.test.js)
  assert.ok(venues.parasols.filter((p) => here(p) && p.round).length >= 6);
  assert.deepEqual(venues.things.filter(here).map((t) => t.kind).sort(), ['basin', 'cask', 'hut']);
  const beds = json('pipeline/cover/cite.json').pieces.filter((p) => p.k === 'bed' && here({ x: p.p[0][0], z: p.p[0][1] })).map((p) => p.p);     // (the others: a kitchen garden, squares-planted.test.js)
  assert.equal(beds.length, 4);
  const inRing = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  for (const s of venues.seats.filter(here)) assert.ok(!beds.some((B) => inRing(s.x, s.z, B)), `a table in a bed at ${s.x}, ${s.z}`);
  const p = json('public/data/props/props.json').fountains;
  for (let i = 0; i < p.length; i += 4) assert.ok(Math.hypot(p[i] / 10 - 48.3, p[i + 1] / 10 + 876.3) > 3, 'the plain fountain stands in the pool');
});
