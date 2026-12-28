// The terminus of tram 5 on the Place de l'Europe as it stands since December 2026 (w19): platforms, buffer stops, shelter, and trams that stop between them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { buildSchedule, chooseTurn } from '../src/world/metro/sim.js';
import { placeCars } from '../src/world/metro/trains.js';
import { planStructures } from '../src/world/metro/structures.js';
import { TYPES } from '../src/world/metro/vehicles.js';
import { parseProps } from '../src/world/props/format.js';
import { on, off, levels, TRACK, KERB, RAIL, PIT, FULL, southKerb, BUFFER, SHELTER, MASTS, inTerminus } from '../src/world/europe/terminus-plan.js';
import { buildTerminus } from '../src/world/europe/terminus.js';
import { REGION, ATLAS } from '../src/world/europe/kit.js';
import { buildSquare } from '../src/world/europe/square.js';
import { PAVED, BEDS, isPaved, inBed, shut, beforeBeds, drape, world as places } from '../src/world/europe/square-plan.js';
import { parsePeople } from '../src/world/people/crowd.js';
import { buildPasserelle } from '../src/world/europe/passerelle.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const { world, heightfield: hf } = await loadWorld(), ground = (x, z) => hf.getHeight(x, z), L = levels(ground);
const data = read('metro/metro.json'), line = data.lines.find((l) => l.id === 't5'), S = buildSchedule(line, { turnB: chooseTurn(line).turnB });
const ends = [0, 1].map((k) => { const P = S.phases.filter((p) => p.k === k && p.dwell), run = S.phases.filter((p) => p.k === k && p.run); return { k, s: k ? run.at(-1).sB : P[0].sA }; });

function ride(from, to, t) {
  const [x, z] = on(...from), [x1, z1] = on(...to), b = createBikeState({ x, z, y: world.groundAt(x, z, 481.2).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world), out = [];
  for (let i = 0; i < t * 120; i++) { stepBike(b, { throttle: 0.6, steer: 0, brake: 0, boost: false }, 1 / 120, world); if (i % 6 === 0) out.push([...off(b.x, b.z), b.y]); }
  return out;
}

test('the trams stop beside the platforms, clear of the buffer stops', () => {
  for (const { k, s } of ends) {
    const cars = placeCars(S.tracks[k], 'tram', s), A = cars.flatMap((c) => [-1, 1].map((m) => off(c.x + m * Math.sin(c.h) * c.len / 2, c.z - m * Math.cos(c.h) * c.len / 2)));
    const near = Math.min(...A.map((p) => p[0])), far = Math.max(...A.map((p) => p[0]));
    assert.ok(near > BUFFER.a1 + 0.5 && near < 4, `track ${k}: nose at ${near.toFixed(1)}`);
    assert.ok(far < FULL.west + 1.5, `track ${k}: other end at ${far.toFixed(1)}`);
    for (const [a, b] of A) assert.ok(Math.abs(Math.abs(b) - TRACK) < 0.2 && Math.abs(b) + TYPES.tram.w / 2 < (b < 0 ? -southKerb(a) : PIT.north), `beside the kerb: ${b.toFixed(2)} at ${a.toFixed(1)}`);
  }
  assert.equal(new Set(ends.map(({ k, s }) => Math.sign(off(...Object.values((({ x, z }) => ({ x, z }))(S.tracks[k].at(s - 10, {}))))[1]))).size, 2, 'one on each track');
});

test('their floor and the platforms fit: the kerb stands 0.2 to 0.36 m over the rails', () => {
  assert.ok(Math.abs(KERB - 0.28) < 0.03);
  for (let a = -2; a <= FULL.west; a += 1.5) for (const [b, t] of [[PIT.north, TRACK], [PIT.south, -TRACK]]) {
    const k = L.top(a, b) - ground(...on(a, t)) - RAIL; assert.ok(k > 0.2 && k < 0.36, `${k.toFixed(2)} at ${a}, ${b}`);
    const g = world.groundAt(...on(a + 0.3, b * 1.1), 481.5); assert.ok(g.onDeck && Math.abs(g.y - L.top(a + 0.3, b * 1.1)) < 0.03, `ridden at ${a}`);
  }
});

test('nowhere does the ground come up through a platform or its slopes', () => {
  const P = buildTerminus(ground).near.parts.paint.pos, bad = [];
  for (let i = 0; i < P.length; i += 9) {
    const [x, y, z] = [0, 1, 2].map((k) => (P[i + k] + P[i + 3 + k] + P[i + 6 + k]) / 3), [a, b] = off(x, z), h = ground(x, z);
    if (inTerminus(x, z) && (b < PIT.south - 0.3 || b > PIT.north || a < PIT.a) && y < h + 1 && y < h - 0.005) bad.push(`${a.toFixed(1)}, ${b.toFixed(1)}: ${(h - y).toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

test('nothing stands on the rails or in the way of a tram but the buffer stops', () => {
  const inWay = (x, z, r) => { const [a, b] = off(x, z); return a > 1.9 && a < 56 && Math.abs(b) < TRACK + TYPES.tram.w / 2 + r; };
  for (const c of world.circles) if (c.yMin < 483 && c.yMax > 480.2) assert.ok(!inWay(c.x, c.z, c.r), `${c.id} at ${off(c.x, c.z).map((v) => v.toFixed(1))}`);
  for (let a = 2; a < 56; a += 0.5) for (const b of [-3, -TRACK, 0, TRACK, 3]) assert.ok(!world.insideSolid(...on(a, b), 480.4), `solid at ${a}, ${b}`);
  assert.ok(!parseProps(read('props/props.json')).shelters.some((s) => inTerminus(s.x, s.z)), 'the shelter of the old bus stop');
  for (const m of [-TRACK, TRACK]) assert.ok(world.insideSolid(...on(0, m), 480.6), 'buffer stop');
});

test('the masts stand where the photographs have them, no other in the platforms, and every track is held', () => {
  const poles = planStructures(data, hf).poles.filter((p) => { const [a, b] = off(p.x, p.z); return p.line === 't5' && a > -8 && a < 50 && Math.abs(b) < 9; });
  for (const p of poles) { const [a, b] = off(p.x, p.z); assert.ok(p.own && MASTS.some((m) => Math.hypot(m[0] - a, m[1] - b) < 0.05), `${a.toFixed(1)}, ${b.toFixed(1)}`); }
  for (const m of [-TRACK, TRACK]) assert.ok(poles.filter((p) => Math.abs(off(p.ax, p.az)[1] - m) < 0.05).length >= 3);
  for (const [a, b] of MASTS) assert.ok(b > PIT.north - 1 || b < PIT.south + 1 || a < PIT.a + 1);
});

test('one rides up from the square onto the platform, over the kerb down to the rails and up again; the shelter and the buffers hold one', () => {
  const up = ride([30, -13.5], [30, 6], 10);
  assert.ok(Math.max(...up.map((p) => p[1])) > 4.5, `stopped at b ${Math.max(...up.map((p) => p[1])).toFixed(1)}`);
  const at = (b) => up.reduce((m, p) => (Math.abs(p[1] - b) < Math.abs(m[1] - b) ? p : m)); assert.ok(at(-5)[2] - at(-1.7)[2] > 0.2 && at(4)[2] - at(1.7)[2] > 0.15, 'down and up');
  const along = ride([54, 6], [10, 6], 14); assert.ok(Math.min(...along.map((p) => p[0])) < 25, 'along the northern platform');
  const wall = ride([-9, 0], [6, 0], 5); assert.ok(Math.max(...wall.map((p) => p[0])) < SHELTER.wall.a0, 'through the wall of the shelter');
  const stop = ride([12, TRACK], [-6, TRACK], 6); assert.ok(Math.min(...stop.map((p) => p[0])) > BUFFER.a1, 'through the buffer stop');
});

test('the roofs hang high enough to ride under, the trams pass beside them', () => {
  const P = buildTerminus(ground).near.parts.paint.pos;
  for (let i = 0; i < P.length; i += 3) { const [a, b] = off(P[i], P[i + 2]); if (a > 2.3 && a < 50 && Math.abs(b) < 3.1) assert.ok(P[i + 1] < 480.6, `at ${a.toFixed(1)}, ${b.toFixed(1)}`); }
  assert.ok(SHELTER.top - SHELTER.thick - RAIL - KERB > 2.4);
});

test('near and far keep within their share of triangles, far together below 3,000', () => {
  const m = buildTerminus(ground), f = buildPasserelle(ground); assert.ok(m.near.triangles > 3000 && m.near.triangles < 20000, `near ${m.near.triangles}`);
  const q = buildSquare(ground, hf); assert.ok(q.near.triangles > 1500 && q.near.triangles < 10000, `square ${q.near.triangles}`);
  assert.ok(m.far.triangles + f.far.triangles + q.far.triangles < 3000, `far ${m.far.triangles} + ${f.far.triangles} + ${q.far.triangles}`);
});

test('no picture of the atlas lies on another (the paving once showed pieces of a sign)', () => {
  const R = Object.entries(REGION);
  R.forEach(([n, a], i) => { assert.ok(a.every((v) => v >= 0 && v <= ATLAS), n); for (const [m, b] of R.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${n} on ${m}`); });
});

test('the paving lies on the ground, drawn once: no piece on another, none under a platform or in a bed', () => {
  let area = 0;
  for (const piece of PAVED) for (const P of drape(hf, places(piece))) {
    const [x, z, y] = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length); area += Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    assert.ok(Math.abs(y - ground(x, z)) < 0.005, `${(y - ground(x, z)).toFixed(3)} m off the ground at ${off(x, z)}`);
    assert.ok(!inBed(x, z) && !inTerminus(x, z), `at ${off(x, z).map((v) => v.toFixed(1))}`);
  }
  let seen = 0; for (let a = -23; a < 47; a += 0.25) for (let b = -32; b < 9; b += 0.25) if (isPaved(...on(a, b))) seen += 1 / 16;
  assert.ok(area > 600 && Math.abs(area - seen) < 0.03 * area, `laid ${area.toFixed(0)} m2, seen from above ${seen.toFixed(0)}`);
});

test('fences hold a rider, the way between the beds is open', () => {
  const out = []; for (const [a, b, c, d] of [[34, -8, 34, -16], [20, -8, 20.5, -16]]) out.push(ride([a, b], [c, d], 7).at(-1));
  for (const [a, b] of out) assert.ok(!inBed(...on(a, b)), `in the bed at ${a.toFixed(1)}, ${b.toFixed(1)}`);
  const through = ride([29.8, -9], [24, -20], 9).at(-1); assert.ok(through[1] < -17, `stopped at ${through.map((v) => v.toFixed(1))}`);
});

test('people and test riders keep out of the beds, and still come across the square', () => {
  const net = parsePeople(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/people/people.bin.gz', import.meta.url)))), { nodes: N, edges: E } = net;
  let across = 0;
  for (let n = 0; n < N.n; n++) for (let k = net.adjStart[n]; k < net.adjStart[n + 1]; k++) {
    const e = net.adj[k], p = [N.x[E.a[e]], N.z[E.a[e]]], q = [N.x[E.b[e]], N.z[E.b[e]]]; if (N.y[E.a[e]]) continue;
    assert.ok(!shut(...p, ...q), `line ${e}`); if (isPaved(...p) || isPaved(...q) || inTerminus(...p)) across++;
  }
  assert.ok(across > 100, `${across}`);
  const way = beforeBeds(read('roads/roads.json').ways.find((w) => w.id === 864114853)); assert.equal(way.nodes.length * 2, way.pts.length);
  for (let i = 0; i + 3 < way.pts.length; i += 2) assert.ok(!shut(...way.pts.slice(i, i + 4)));
  for (const { shrubs, trees } of BEDS) for (const [a, b] of [...shrubs, ...trees]) assert.ok(inBed(...on(a, b)), `plant at ${a}, ${b}`);
});

test('paving is shaded evenly: no facets of the terrain in a low sun', () => {
  for (const m of [buildSquare(ground, hf).near, buildTerminus(ground).near]) {
    const { pos: P, nrm: N } = m.parts.paint; let n = 0;
    const tracks = (x, z) => { const [u, v] = off(x, z); return u > PIT.a - 0.01 && v > PIT.south - 0.3 && v < PIT.north - 0.01; };   // (concrete, drains and covers between the platforms)
    for (let i = 0; i < P.length; i += 3) if (!tracks(P[i], P[i + 2]) && (isPaved(P[i], P[i + 2]) || inTerminus(P[i], P[i + 2])) && N[i + 1] > 0.8 && P[i + 1] < 481.3) { n++; assert.ok(N[i + 1] > 0.9999, `${N[i + 1]}`); }
    assert.ok(n > 1000);
  }
});
