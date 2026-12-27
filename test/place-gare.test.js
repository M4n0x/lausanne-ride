// The Place de la Gare as in spring 2020 (w19, report 125): two roads, one for each direction, the island between them, a roundabout at each end.
// pipeline/roads/gare_2020.json, street_survey.json, src/world/hero-gare/square.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { squareSolids, ROOFS, DISCS, JETS, fountain } from '../src/world/hero-gare/square.js';
import { makeFrame } from '../src/world/hero-gare/layout.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';

const field = await Heightfield.load();
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url));
const json = (p) => JSON.parse(p.endsWith('.gz') ? zlib.gunzipSync(read(p)) : read(p));
const ways = new Map(json('public/data/roads/roads.json').ways.map((w) => [w.id, w]));
const survey = json('pipeline/roads/street_survey.json');
const old = json('pipeline/roads/gare_2020.json');
const WEST = [28358589, 29001078], EAST = [59688021, 29001079], RING = 28358583;
const frame = makeFrame(json('public/data/hero-gare/gare.json').frame);
const S = (u, v) => frame.toWorld(u + 26.36, v - 30.84);       // the square's own measure: u to the east, v to the station
const inS = (x, z) => { const [u, v] = frame.toLocal(x, z); return [u - 26.36, v + 30.84]; };
const pts = (w) => Array.from({ length: w.pts.length / 2 }, (_, i) => [w.pts[2 * i], w.pts[2 * i + 1]]);
const joined = (a, b) => a.nodes[a.nodes.length - 1] === b.nodes[0];

test('one road for each direction, joined to both roundabouts; the road of the building years is gone', () => {
  for (const id of old.gone) assert.ok(!ways.has(id), `${id} is still there`);
  for (const id of [...WEST, ...EAST, RING]) assert.ok(ways.get(id)?.oneway, `${id} is no one-way road`);
  const [a, b] = WEST.map((i) => ways.get(i)), [c, d] = EAST.map((i) => ways.get(i)), ring = ways.get(RING);
  assert.ok(joined(a, b) && joined(c, d));
  assert.ok(ring.nodes.includes(a.nodes[0]) && ring.nodes.includes(d.nodes[d.nodes.length - 1]), 'both on the roundabout in the east');
  const west = [...ways.values()].filter((w) => [24969087, 1039680644, 1551456328, 1039680645].includes(w.id)).flatMap((w) => w.nodes);
  assert.ok(west.includes(b.nodes[b.nodes.length - 1]) && west.includes(c.nodes[0]), 'both on the roundabout in the west');
  const mean = (w, k) => { const p = pts(w).map(([x, z]) => inS(x, z)[k]); return p[p.length - 1] - p[0]; };
  assert.ok(mean(a, 0) < -50 && mean(b, 0) < -50, 'the northern road runs west');
  assert.ok(mean(c, 0) > 50 && mean(d, 0) > 50, 'the southern road runs east');
  for (const id of WEST) for (const [x, z] of pts(ways.get(id)).slice(1, -1)) assert.ok(inS(x, z)[1] < -4, 'the northern road is in the north');
  for (const id of EAST) for (const [x, z] of pts(ways.get(id)).slice(1, -1)) assert.ok(inS(x, z)[1] > 7, 'the southern road is in the south');
});

test('kerbs and crossings lie where the photo of 2020 has them', () => {
  // [way, place along the square, v of its left and right kerb]
  for (const [id, u, l, r] of [[29001078, 40, -1.8, -9.0], [28358589, 120, -4.3, -11.1], [59688021, 40, 7.6, 14.4], [29001079, 120, 5.1, 12.15]]) {
    const w = ways.get(id), p = pts(w).map(([x, z]) => inS(x, z)); let s = 0, hit = null;
    for (let k = 0; k + 1 < p.length && !hit; k++) {
      const L = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]), f = (u - p[k][0]) / (p[k + 1][0] - p[k][0]);
      if (f >= 0 && f <= 1) hit = [s + f * L, p[k][1] + f * (p[k + 1][1] - p[k][1])]; else s += L;
    }
    const e = w.e, at = (k) => { let j = 0; while (j + 5 < e.length && e[j + 5] <= hit[0] * 10) j += 5; return e[j + k] / 100; };
    const dir = WEST.includes(id) ? -1 : 1;
    assert.ok(Math.abs(hit[1] - dir * at(1) - l) < 0.35, `${id}: left kerb at ${hit[1] - dir * at(1)}, not ${l}`);
    assert.ok(Math.abs(hit[1] + dir * at(2) - r) < 0.35, `${id}: right kerb at ${hit[1] + dir * at(2)}, not ${r}`);
  }
  const z = survey.zebras.filter((q) => [...WEST, ...EAST].includes(q[1]));
  assert.equal(z.length, 4, 'two pairs of stripes on each road');
  for (const q of z) { const [u] = inS((q[2] + q[4]) / 2, (q[3] + q[5]) / 2); assert.ok(u > 77 && u < 85, `a crossing at ${u}`); }
  const flush = json('public/data/roads/render.json').flush;
  for (const id of [...WEST, ...EAST]) for (const side of [-1, 1]) assert.ok(flush.some((q) => q[0] === id && q[1] === side), `${id}: the kerb on side ${side} is lowered at the crossing`);
});

test('the buses keep to the right: to the Blecherette in the south, from there in the north', () => {
  const lines = json('public/data/traffic/lines.json'), net = json('public/data/traffic/network.json');
  const seen = { 1: new Set(), 21: new Set() };
  for (const l of lines.lines) {
    if (!seen[l.ref]) continue;
    const run = [];
    for (let k = 0; k < l.hops.length; k += 2) { let p = net.links[l.hops[k]][8]; if (l.hops[k + 1] < 0) p = p.reduce((o, v, i) => (i % 2 ? o : [p[i], p[i + 1], ...o]), []); for (let i = 0; i < p.length; i += 2) run.push(inS(p[i], p[i + 1])); }
    const on = run.filter(([u, v]) => u > 15 && u < 145 && Math.abs(v) < 16);
    if (on.length < 4) continue;
    const east = on[on.length - 1][0] > on[0][0];
    seen[l.ref].add(east);
    for (const [u, v] of on) assert.ok(east ? v > 7 : v < -4, `line ${l.ref} to ${l.to}: at ${u.toFixed(0)}, ${v.toFixed(1)} on the wrong road`);
    const names = l.stops.map((s) => lines.names[s[2]]);
    assert.ok(names.some((n) => /Gare$/.test(n)), `line ${l.ref} to ${l.to} stops at the station`);
  }
  for (const k of [1, 21]) assert.equal(seen[k].size, 2, `line ${k} runs both ways`);
});

test('nothing solid stands in a lane, and the ground has no step across one', () => {
  const { walls, circles } = squareSolids(), hf = field, h = (u, v) => hf.getHeight(...S(u, v));
  const lanes = [];
  for (const id of [...WEST, ...EAST, 44204233, 44204234, 180285328, 416077947]) {
    const p = pts(ways.get(id)).map(([x, z]) => inS(x, z));
    for (let k = 0; k + 1 < p.length; k++) { const L = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]); for (let s = 0; s < L; s += 0.5) lanes.push([p[k][0] + (p[k + 1][0] - p[k][0]) * s / L, p[k][1] + (p[k + 1][1] - p[k][1]) * s / L, id, k, s]); }
  }
  const far = (u, v, a, b, c, d) => { const L = (c - a) ** 2 + (d - b) ** 2, f = L ? Math.max(0, Math.min(1, ((u - a) * (c - a) + (v - b) * (d - b)) / L)) : 0; return Math.hypot(u - a - f * (c - a), v - b - f * (d - b)); };
  const o = [26.36, -30.84];
  for (const [u, v, id] of lanes) {
    for (const [a, b, c, d] of walls) assert.ok(far(u, v, a - o[0], b - o[1], c - o[0], d - o[1]) > 1.2, `a wall in ${id} at ${u.toFixed(1)}, ${v.toFixed(1)}`);
    for (const [a, b, r] of circles) assert.ok(Math.hypot(u - a + o[0], v - b + o[1]) > r + 0.9, `a post in ${id} at ${u.toFixed(1)}, ${v.toFixed(1)}`);
  }
  for (let k = 1; k < lanes.length; k++) {
    const [u, v, id] = lanes[k], [a, b, other] = lanes[k - 1];
    if (id === other && Math.hypot(u - a, v - b) < 0.6) assert.ok(Math.abs(h(u, v) - h(a, b)) < 0.12, `a step in ${id} at ${u.toFixed(1)}, ${v.toFixed(1)}`);
  }
  assert.equal(ROOFS.length, 4); assert.equal(DISCS.length, 2);
});

test('what stood on the square in 2020 stands there: a pole at a stop of each road, bicycle stands and ten plane trees between the roads', () => {
  const P = json('public/data/props/props.json'), at = (a, n) => Array.from({ length: a.length / n }, (_, i) => inS(a[i * n] / 10, a[i * n + 1] / 10));
  const on = (list, v0, v1) => list.filter(([u, v]) => u > 12 && u < 150 && v > v0 && v < v1).length;
  assert.equal(on(at(P.stops, 5), -14, -8), 1, 'north'); assert.equal(on(at(P.stops, 5), 11, 16), 1, 'south');
  assert.ok(on(at(P.racks, 4), -2, 3) >= 5, 'bicycle stands');
  const buf = zlib.gunzipSync(read(`public/data/${TREES_FILE}`)), trees = parseTrees(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(on(trees.map((t) => inS(t.x, t.z)), -2, 5), 10, 'plane trees');
  assert.equal(on(trees.map((t) => inS(t.x, t.z)), 5, 24), 0, 'no tree of the building years at the southern stops');
});

// ------------------------------------------------------------------------------------------------ on the bicycle
const { world } = await loadWorld();
/** Rides along points of the square, pedalling, steering at a point 3 m ahead: m short of the end, and where it stopped. */
function ride(P, seconds = 90) {
  P = P.map(([u, v]) => S(u, v));
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum.at(-1), at = (s) => { let i = 1; while (i < P.length - 1 && cum[i] < s) i++; const f = Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1])); return P[i].map((v, k) => P[i - 1][k] + f * (v - P[i - 1][k])); };
  const a = at(0), b = at(2), st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world);
  let s = 0;
  for (let t = 0; t < seconds && L - s > 1.5; t += STEP) {
    for (let d = s + 0.5; d > s && d <= L; d += 0.5) { const p = at(d), q = at(s); if (Math.hypot(p[0] - st.x, p[1] - st.z) < Math.hypot(q[0] - st.x, q[1] - st.z)) s = d; else break; }
    const to = at(Math.min(L, s + 2.5)), want = Math.atan2(to[0] - st.x, -(to[1] - st.z)), e = Math.atan2(Math.sin(want - st.heading), Math.cos(want - st.heading));
    stepBike(st, { throttle: st.speed < 4 ? 1 : 0, brake: st.speed > 5 ? 1 : 0, steer: Math.max(-1, Math.min(1, 2.5 * e)) }, STEP, world);
  }
  return { left: L - s, at: inS(st.x, st.z).map((q) => q.toFixed(1)).join(', ') };
}
const line = (...ids) => ids.flatMap((i) => pts(ways.get(i)).map(([x, z]) => inS(x, z)));

test('a rider crosses the square both ways, over the crossings, on to every pavement, to the metro and into the station', () => {
  const N = [80.8, -13], I = [80.8, 1.7], G = [80.8, 18];
  for (const [what, P] of [
    ['west to east on the southern road', line(...EAST)], ['east to west on the northern road', line(...WEST)],
    ['through the taxi lane, between the waiting taxis', [[163, 11.2], [158, 15.5], [154, 18.5], [149, 20.4], [98, 20.5], [94, 17.4], [91, 13], [90.3, 9.2]]], ['along the station', line(180285328)], ['the lane in the island, west', line(44204234)], ['the lane in the island, east, along the parked cars', [[137.8, -7.6], [135.5, -5], [132, -3.6], [104, -3.5], [99, -2.7], [94, -2.1], [91.2, -0.3], [90.3, 2.4], [90.2, 9]]],
    ['from the north to the station', [N, I, G]], ['from the station to the north', [G, I, N]],
    ['from the crossing along the stop in the south-west', [I, [80.8, 13.6], [72, 16.2], [62, 17.1], [12, 17.1]]], ['along the stop in the south-east', [I, [80.8, 13.6], [92, 14.6], [102, 16.5], [142, 16.5]]],
    ['along the island, west', [I, [68, 0], [28, 0.4]]], ['along the island, east', [I, [92, 2.0], [135, 2.4]]],
    ['from the crossing to the metro\'s stair', [[80.8, 1.7], [80.8, -12.5], [82.5, -14], [84.6, -14]]],
    ...[88.3, 97.9, 110.6].map((u) => [`to the metro\'s door at ${u}`, [[80.8, 1.7], [80.8, -13], [80.8, -17.6], [83, -18.6], [u - 2, -18.6], [u, -19.4]]]),
    ['from the crossing into the hall of the station', [[80.8, 1.7], [80.8, 18], [81.1, 26], [81.1, 36]]], ['out of the hall again', [[81.1, 36], [81.1, 26], [80.8, 18], [80.8, 1.7]]],
    ['over the avenue', [[181.3, -12], [181.4, -2.9], [181.9, 5.5]]],
  ]) { const r = ride(P); assert.ok(r.left < 2, `${what}: stopped ${r.left.toFixed(1)} m short, at ${r.at}`); }
});

test('the western fountain runs: five rows of five low jets on the crossings of its joints, a film of water on the disc (w20)', () => {
  const env = { ground: (u, v) => field.getHeight(...frame.toWorld(u, v)) }, F = fountain(env), [u0, v0, r] = DISCS[0];
  assert.equal(F.jets.length, 25);
  for (const p of F.jets) assert.ok(Math.hypot(p[0] - F.at[0], p[1] - F.at[1]) < r - 0.6, 'every jet falls back on the disc');
  const gap = Math.min(...F.jets.flatMap((p, i) => F.jets.slice(0, i).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
  assert.ok(Math.abs(gap - JETS.step) < 1e-9, 'one step of the joints between two jets');
  assert.ok(F.r < r && F.r > r - 0.4, 'the water ends just inside the stone rim');
  const street = Array.from({ length: 24 }, (_, k) => env.ground(F.at[0] + (r + 0.3) * Math.cos(k * Math.PI / 12), F.at[1] + (r + 0.3) * Math.sin(k * Math.PI / 12)));
  assert.ok(F.y > Math.max(...street) + 0.2 && F.y < Math.min(...street) + 0.9, `on top of the disc: ${F.y.toFixed(2)}, street ${Math.min(...street).toFixed(2)} to ${Math.max(...street).toFixed(2)}`);
  assert.deepEqual([F.at[0] - 26.36, F.at[1] + 30.84].map((q) => +q.toFixed(2)), [u0, v0], 'in the roundabout in the west');
});

test('the glass roofs on the square are milky, its glass walls and the platform hall are not (w20)', async () => {
  const { Builder } = await import('../src/world/hero-gare/geom.js'), { buildSquare } = await import('../src/world/hero-gare/square.js');
  for (const lod of ['near', 'far']) {
    const B = new Builder(); buildSquare(B, { ground: (u, v) => field.getHeight(...frame.toWorld(u, v)) }, lod);
    const p = B.parts.glazing; let roof = 0, wall = 0;
    for (let i = 0; i < p.n; i++) { const flat = Math.abs(p.nrm[3 * i + 1]) > 0.9; assert.equal(p.jt[i], flat ? 1 : 0, `${lod}: ${flat ? 'a roof pane' : 'a wall'}`); if (flat) roof++; else wall++; }
    assert.ok(roof >= 4 * (4 * 2 * 2 + 2 * 4) && wall > 40, `${lod}: ${roof} corners of roofs, ${wall} of walls`);
    assert.equal(B.jt, 0, 'nothing after it is milky');
  }
  const m = String(read('src/world/hero-gare/materials.js'));
  assert.match(m, /milkyGlass\(mats\.glazing\)/); assert.match(m, /vec4\(vColor\.rgb \*/, 'vColor has four parts in three.js r188');
});
