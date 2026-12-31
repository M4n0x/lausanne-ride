// Esplanade de Montbenon (report 157): the water mirror opened in May 2024 where the old basin was, and the south edge of the esplanade round it: long beams of concrete to sit
// on, the ramp, the planted bank, the wide steps, 17 young pines. src/world/shore/{montbenon-plan,montbenon}.js. Heights: medians of the laser survey of April 2025 within 0.25 m,
// as [u, v, height over 480]; u runs along the edge to the east, v up to the Palais de justice, from (-600, -624.5), turned by 18 degrees.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { pointInRing } from '../src/physics/collision.js';
import { buildAll } from '../src/world/shore/geometry.js';
import { groundPools, splashes } from '../src/world/shore/layout.js';
import { parseCover, classAt, KIND } from '../src/world/terrain/cover.js';
import { TYPE, parseTrees } from '../src/world/trees/format.js';
import { look } from './rays.js';
import { parseParks } from '../src/world/props/parks.js';
import { parseProps } from '../src/world/props/format.js';
import { STREET_MODELS } from '../src/world/props/street-models.js';
import { pieces, edgeGap } from '../src/world/roads/edges.js';
import * as THREE from 'three';
import { poolMaterial } from '../src/world/water/pool.js';
import { FILM } from '../src/world/shore/montbenon.js';

const file = (f) => readFileSync(new URL(`../public/data/${f}`, import.meta.url)), json = (f) => JSON.parse(f.endsWith('.gz') ? gunzipSync(file(f)) : file(f));
const data = json('shore/shore.json'), { world, heightfield: hf } = await loadWorld(), ground = (x, z) => hf.getHeight(x, z);
const T = 18 * Math.PI / 180, c = Math.cos(T), s = Math.sin(T), P = (u, v) => [-600 + u * c + v * s, -624.5 + u * s - v * c], Q = (x, z) => [(x + 600) * c + (z + 624.5) * s, (x + 600) * s - (z + 624.5) * c];
const OLD = 44387371;                                     // the basin as the map still has it
const groups = new Map([...buildAll(data, ground)].filter((g) => g?.kit).map((g) => [g.name, g])), near = groups.get('fountain-montbenon'), far = groups.get('fountain-montbenon-far');
const tris = (g) => Object.entries(g?.kit.parts ?? {}).flatMap(([part, { pos }]) => Array.from({ length: pos.length / 9 }, (_, i) => Object.assign(pos.slice(9 * i, 9 * i + 9), { part })));
const N = tris(near), F = tris(far), top = (L, u, v, from = 489) => { const [x, z] = P(u, v), h = look(L, [x, from, z], [0, -1, 0], 12); return h ? from - h.t : NaN; };
const off = (rows, at, tol) => rows.map(([u, v, y]) => [u, v, at(u, v) - 480 - y]).filter(([, , d]) => !(Math.abs(d) <= tol)).map(([u, v, d]) => `(${u}, ${v}) ${d.toFixed(2)}`);
const g = (u, v) => ground(...P(u, v));

const SLAB = [[1, 1, 7.38], [8, 0.8, 7.39], [28, 0.6, 7.37], [35, 0.5, 7.38], [30, 7, 7.31], [18, 10.3, 7.35], [30, 10.5, 7.37], [35, 6, 7.33], [0, 8, 7.36], [25, 4, 7.25], [15, 4, 7.25], [10, 6.5, 7.28]];
const STEPS = [[3, -0.12, 7.15], [9, -0.12, 7.15], [15, -0.12, 7.15], [20, -0.12, 7.16], [-0.75, 4, 7.17], [48.5, -0.1, 7.18], [55.1, 3, 7.18], [55.1, 7, 7.17]], SEAT = [[24, -0.1, 7.36], [30, -0.1, 7.37], [38, 0.05, 7.38], [42, 0.05, 7.37], [45.5, 0.05, 7.37]];
const BEAMS = [[-12, -8.4, 7.55], [8, -8.4, 7.56], [28, -8.4, 7.55], [37, -8.4, 7.56], [39, -4.5, 7.55], [51, -4.5, 7.55], [55.5, -4.5, 7.57], [57.5, -13.6, 7.53], [65, -13.6, 7.54], [53, -13.7, 6.42], [54.6, -13.7, 7], [55.8, -13.7, 7.32], [47.8, -15.8, 5.16], [49.6, -15.8, 5.74], [52, -15.8, 6.18], [53.8, -15.8, 6.17]];
const BANK = [[-28, -14.9, 5.41], [-24, -15.5, 4.78], [-13, -13.7, 5.46], [-10.5, -14.4, 4.74], [2, -14.2, 5], [8, -14.3, 4.88], [14, -14.4, 4.74], [20, -14.6, 4.56]];

test('Esplanade de Montbenon: the basin of the map is gone, the slab of 2024 with its steps lies as in the laser, near and far', () => {
  assert.ok(!groups.has(`fountain-${OLD}`), 'the old basin still stands');
  assert.ok(near && far, 'no new one');
  for (const [name, L] of [['near', N], ['far', F]]) {
    assert.deepEqual(off(SLAB.filter(([u, v]) => !(u > 2 && u < 34 && v > 2.5 && v < 8.4)), (u, v) => top(L, u, v), 0.04), [], `slab, ${name}`);
    assert.deepEqual(off(STEPS, (u, v) => top(L, u, v), 0.06), [], `lower step, ${name}`); assert.deepEqual(off(SEAT, (u, v) => top(L, u, v), 0.05), [], `seat wall, ${name}`);
  }
  // a film of water in the hollow of the slab: the laser has the floor
  const wet = SLAB.filter(([u, v]) => u > 2 && u < 34 && v > 2.5 && v < 8.4), W = wet.map(([u, v]) => top(N, u, v));
  assert.ok(wet.length >= 4 && Math.max(...W) - Math.min(...W) < 1e-6, `level: ${W}`);
  for (const [i, [u, v, y]] of wet.entries()) assert.ok(W[i] - 480 - y > 0.005 && W[i] - 480 - y < 0.11, `water ${(W[i] - 480 - y).toFixed(3)} m deep at (${u}, ${v})`);
});

test('Esplanade de Montbenon: beams, walls under them, planted bank and steps as in the laser', () => {
  assert.deepEqual(off(BEAMS, (u, v) => top(N, u, v), 0.09), [], 'near'); assert.deepEqual(off(BEAMS, (u, v) => top(F, u, v), 0.09), [], 'far'); assert.deepEqual(off(BANK, (u, v) => top(N, u, v), 0.2), [], 'bank');
  // one looks through under a beam, between its feet
  let open = 0; for (let u = -13; u < 38; u += 0.4) { const [x, z] = P(u, -7), h = look(N, [x, 486.95, z], [-s, 0, c], 3); if (!h) open++; } assert.ok(open > 70 && open < 115, `${open} of 128 rays pass under the first beam`);
  // the walls that hold the esplanade over the ramp and the square below, from the laser: v of the face
  const W = json('walls/walls.json.gz').walls, faces = (u, v0, v1, y) => { const hit = []; for (const w of W) for (let i = 0; i + 7 < w.p.length; i += 4) { const a = Q(w.p[i], w.p[i + 1]), b = Q(w.p[i + 4], w.p[i + 5]); if ((a[0] - u) * (b[0] - u) > 0) continue; const t = (u - a[0]) / (b[0] - a[0]), v = a[1] + (b[1] - a[1]) * t; if (v > v0 && v < v1 && w.p[i + 2] < y && w.p[i + 3] > y) hit.push(v); } return hit; };
  for (const [u, v, y] of [[12, -9.27, 486], [20, -9.29, 486], [28, -9.31, 486], [36, -9.28, 485], [41, -5.46, 485], [44, -5.46, 485], [50, -5.43, 486], [58, -14.5, 485.5], [65.5, -15.03, 485.5]]) {
    for (const [name, L] of [['near', N], ['far', F]]) { const [x, z] = P(u, v - 1), h = look(L, [x, y, z], [s, 0, -c], 2); assert.ok(h && Math.abs(h.t - 1) < 0.12, `${name}: face at u ${u}: v ${h ? (v - 1 + h.t).toFixed(2) : 'none'}, measured ${v}`); }
    const h = faces(u, v - 1.6, v + 1.6, y); if (u === 50) assert.ok(h.length <= 1, 'beside the steps their opening is the edge'); else assert.ok(h.length === 1 && Math.abs(h[0] - v) < 0.12, `wall at u ${u}: v ${h.map((q) => q.toFixed(2))}, measured ${v}`);
  }
  // two flights of ten with a landing, as wide as from the wall to the beam in the south
  for (const v of [-6, -8, -11, -13]) for (const [u, y] of [[46.6, 3.96], [51.7, 5.32], [56.9, 6.7]]) assert.ok(Math.abs(g(u, v) - 480 - y) < 0.1, `steps at (${u}, ${v}): ${(g(u, v) - 480).toFixed(2)}, measured ${y}`);
  for (const v of [-6, -8, -11, -13]) for (const [u, y] of [[48.95, 4.64], [54.5, 6]]) assert.ok(Math.abs(g(u, v) - 480 - y) < 0.14, `steps at (${u}, ${v}): ${(g(u, v) - 480).toFixed(2)}, measured ${y}`);
});

test('Esplanade de Montbenon: the ground runs up to the slab and the walls on its measured level, nothing of it comes through', () => {
  const ROWS = [[15, -1.5, 6.76], [25, -1.2, 6.75], [34, -1.2, 6.78], [42, -1.5, 6.78], [5, -5, 6.72], [20, -5, 6.72], [35, -5, 6.76], [-10, -7, 6.67], [-22, -8, 6.65], [-28, -11, 6.72], [-2.2, 2, 6.91], [-2.2, 4, 7.01], [-2.2, 6, 7.14], [5, 12.2, 7.41], [20, 12.5, 7.46], [34, 12.5, 7.48], [37, 8, 7.42],
    [38, 3, 7.41], [45, 2, 7.43], [52, 3, 7.43], [57, 0, 6.77], [58, 5, 6.9], [58, -8, 6.69], [60, 10, 7.05], [-10, -10.5, 6.62], [-4, -10.5, 6.28], [3, -11, 5.87], [11, -11.2, 5.4], [19, -11.4, 4.95], [27, -11.6, 4.46], [34, -11.8, 4.07], [41, -8, 3.96], [43, -14, 3.9], [38, -16, 3.89], [-25, -18, 4.02], [-10, -17.5, 4.03], [5, -17.5, 4.04], [15, -17, 4.01]];
  assert.deepEqual(off(ROWS, g, 0.12), []);
  for (let u = 1; u < 46; u += 0.7) assert.ok(Math.abs(g(u, -0.7) - 486.77) < 0.09, `gravel at the foot of the steps, u ${u.toFixed(1)}: ${g(u, -0.7).toFixed(2)}`);
  for (let u = 0; u < 35.5; u += 0.7) assert.ok(Math.abs(g(u, 11.5) - top(N, u, 11.1)) < 0.09, `lawn at the slab's upper edge, u ${u.toFixed(1)}: ${(g(u, 11.5) - top(N, u, 11.1)).toFixed(2)}`);
  for (let v = 1; v < 11; v += 0.7) assert.ok(Math.abs(g(36.3, v) - top(N, 35.9, v)) < 0.09, `lawn at its east end, v ${v.toFixed(1)}: ${(g(36.3, v) - top(N, 35.9, v)).toFixed(2)}`);
  const ring = groundPools(data).find((p) => p.id === 'montbenon')?.ring; assert.ok(ring, 'the slab lies in an opening of the ground');
  const { pits, cols, x0, z0, res } = hf; let n = 0;
  for (const [k] of pits.cells) { const i = k % cols, j = (k - i) / cols; if (Math.hypot(x0 + i * res + 582, z0 + j * res + 624) > 40) continue;
    pits.faces(k, (poly) => { n++; const m = poly.reduce((a, q) => [a[0] + q[0] / poly.length, a[1] + q[1] / poly.length], [0, 0]), x = x0 + (i + m[0]) * res, z = z0 + (j + m[1]) * res; assert.ok(!pointInRing(x, z, ring.flat()), `ground in the slab at ${Q(x, z).map((v) => v.toFixed(1))}`); }); }
  assert.ok(n > 40, `${n} pieces of ground round it`);
  // from afar the grid is drawn whole: it stays below the slab
  for (let j = 0; j < hf.rows; j++) for (let i = 0; i < cols; i++) { const x = x0 + i * res, z = z0 + j * res; if (Math.abs(x + 582) < 25 && Math.abs(z + 624) < 25 && pointInRing(x, z, ring.flat())) { const [u, v] = Q(x, z), y = top(F, u, v); assert.ok(hf.data[j * cols + i] < y - 0.02, `grid at (${u.toFixed(1)}, ${v.toFixed(1)}): ${(hf.data[j * cols + i] - y).toFixed(2)}`); } }
});

/** Rides along [u, v] points in steps of 0.15 m: where it ends, and what stops it (null: nothing). */
function ride(pts, r = 0.3) {
  let y = g(...pts[0]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15);
    for (let k = 0; k <= n; k++) {
      const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], [x, z] = P(...q), h = world.groundAt(x, z, y + 0.35).y;
      if (Math.abs(h - y) > 0.33) return { at: q, y, why: `a step from ${y.toFixed(2)} to ${h.toFixed(2)}` };
      if (world.collide(x, z, r, h).hit) return { at: q, y: h, why: 'blocked' };
      y = h;
    }
  }
  return { at: pts.at(-1), y, why: null };
}
test('Esplanade de Montbenon: one rides over the slab from the lawn, along the gravel, down the ramp and round; steps, beams and edges stop', () => {
  for (const [what, pts] of [['over the slab', [[10, 16], [10, 3], [30, 3], [38, 6]]], ['along the gravel', [[-20, -9], [-8, -5], [30, -4], [36, -2.6], [53, -2.4], [58, -2.4]]], ['down the ramp', [[-17, -9.5], [0, -11.3], [36, -11.9], [42, -12], [40, -17], [-25, -18]]], ['up the wide steps in the north', [[45, -7], [58.5, -7]]], ['and in the south', [[45, -12], [58.5, -12]]], ['up the path in the east', [[59.5, -11], [59.5, 14]]], ['round the slab in the west', [[-2.6, -3], [-2.6, 14], [5, 14]]]]) {
    const r = ride(pts); assert.equal(r.why, null, `${what}: ${r.why} at ${r.at.map((v) => v.toFixed(1))}`);
  }
  for (const [what, pts, v] of [['up the low steps', [[10, -3], [10, 3]], (q) => q[1] < 0], ['up the seat wall', [[40, -2.5], [40, 3]], (q) => q[1] < 0], ['under the first beam', [[10, -5], [10, -11]], (q) => q[1] > -8.2], ['under the second', [[44, -2.5], [44, -7]], (q) => q[1] > -4.3], ['under the third', [[60, -11], [60, -16]], (q) => q[1] > -13.4], ['over the railing of the ramp', [[10, -11], [10, -16]], (q) => q[1] > -13.8], ['up the bank', [[-10, -18], [-10, -12]], (q) => q[1] < -14.4], ['over the end of the promenade', [[36.5, -6.4], [42, -6.4]], (q) => q[0] < 39.5]]) {
    const r = ride(pts); assert.ok(r.why && v(r.at), `${what}: ${r.why} at ${r.at.map((q) => q.toFixed(1))}`);
  }
});

test('Esplanade de Montbenon: pale gravel up to the slab, asphalt on the ramp and below, lawn round it; the ways of the map draw no strip across', () => {
  const C = parseCover(gunzipSync(file('terrain/cover.bin.gz'))), name = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k])), wrong = [];
  for (const [kind, L] of [['loose', [[-28, -9], [-20, -11], [-10, -6], [-20, 1], [5, -4], [20, -2], [33, -6], [38, -3], [50, -2], [-2.2, 8], [-2, 15]]], ['asphalt', [[-12, -10.5], [0, -11.5], [30, -11.5], [40, -8], [43, -14], [38, -17], [-25, -18.5], [5, -18.8], [25, -17], [59, -5], [58, 4], [60, 9], [-6.3, -15]]], ['grass', [[2, 13], [20, 14], [37.5, 5], [45, 3], [53, 6], [20, -20], [30, -19.5], [0, -22], [-25, -22]]]])
    for (const [u, v] of L) { const is = name[classAt(C, ...P(u, v))]; if (is !== kind) wrong.push(`(${u}, ${v}) ${is}, not ${kind}`); }
  assert.deepEqual(wrong, []);
  const { yards } = json('roads/render.json'), W = new Map(json('roads/roads.json').ways.map((w) => [w.id, w]));
  for (const id of [333458761, 45780037, 44387879]) { const w = W.get(id), p = w.pts; let at = 0; for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); for (let d = 0.5; d < l; d += 1) { const [u, v] = Q(p[i] + (p[i + 2] - p[i]) * d / l, p[i + 1] + (p[i + 3] - p[i + 1]) * d / l); if (u > -31 && u < 62 && v > -19 && v < 12) assert.ok(yards[id]?.some(([a, b]) => at + d > a - 0.3 && at + d < b + 0.3), `way ${id} draws a strip at (${u.toFixed(1)}, ${v.toFixed(1)})`); } at += l; } }
});

test('Esplanade de Montbenon: 24 jets of up to 2 m in the hollow, 17 young pines on the lawn, no tree in the slab', () => {
  const J = near.kit.jets.filter((j) => j.h >= 0.4); assert.equal(J.length, 24);
  for (const j of J) { const [u, v] = Q(j.x, j.z); assert.ok(u > 2.5 && u < 33.5 && v > 2.4 && v < 8.4 && j.h <= 2.01 && j.y < 487.36, `jet at (${u.toFixed(1)}, ${v.toFixed(1)}), ${j.h} m`); }
  assert.equal(far.kit.jets.length, 24); assert.ok(near.kit.triangles <= 14000 && far.kit.triangles < near.kit.triangles / 3, `${near.kit.triangles}, ${far.kit.triangles}`); assert.equal(near.reach, far.from); assert.deepEqual(near.at, far.at);
  for (const q of [near, far]) for (const [part, p] of Object.entries(q.kit.parts)) assert.ok([...p.pos, ...p.nrm, ...p.uv].every(Number.isFinite), `${q.name} ${part}`);
  assert.deepEqual(splashes(data).map((q) => Q(q.x, q.z)).filter(([u, v]) => u > -2 && u < 40 && v > -2 && v < 14).length, 1, 'it is heard once');
  const b = gunzipSync(file('trees/trees.bin.gz')), trees = parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).map((t) => ({ ...t, q: Q(t.x, t.z) }));
  const PINES = [[38.9, 10.6, 3], [39.6, 3.1, 2.7], [41.1, 4.9, 4.9], [41.6, 29.1, 2.9], [42.1, 2.4, 4.6], [42.9, 20.4, 4.4], [44.1, 7.9, 3], [44.4, 23.6, 2.7], [45.1, 12.6, 4.5], [46.4, 5.3, 4.7], [47.1, 9.1, 3], [47.4, 15.6, 2.8], [47.4, 21.4, 3], [47.9, 28.6, 4.6], [48.6, 12.1, 3.2], [51.1, 3.6, 2.9], [51.9, 8.4, 2.9]];
  const own = PINES.map(([u, v, h]) => trees.filter((t) => Math.hypot(t.q[0] - u, t.q[1] - v) < 0.8 && Math.abs(t.height - h) < 0.5));
  assert.deepEqual(own.map((l, i) => [i, l.length]).filter(([, n]) => n !== 1), [], 'each once'); for (const [t] of own) assert.ok(t.type === TYPE.PINE && t.radius <= 1.6, `${JSON.stringify(t)}`);
  assert.equal(trees.filter(({ q: [u, v], height }) => u > 37 && u < 53 && v > 1 && v < 31 && height < 6).length, 17, 'and no other small one');
  assert.deepEqual(trees.filter(({ q: [u, v] }) => u > -1.2 && u < 36.2 && v > -0.6 && v < 11.4).map((t) => t.q), []);
});

test('Esplanade de Montbenon: lamps with two globes each beside the steps and the path in the east, two benches before the bank', () => {
  // the laser saw the heads: [u, v] of the mast, the arms' direction in these axes, 3.4 m over the ground, 1.6 m from globe to globe
  const LAMPS = [[51.7, -9.44, 0, 1], [62.32, -9.37, 0, 1], [62.57, 37.55, 0, 1], [68.77, 41.87, 1, 0]], park = parseParks(json('props/props.json')), made = {};
  STREET_MODELS.twinGlobe({ lathe() {}, tube() {}, cyl() {}, ball: (m, r, x, y, z) => { (made[m] ??= []).push([r, x, y, z]); } });
  assert.equal(made.globe.length, 2); for (const [r, x, y] of made.globe) assert.ok(Math.abs(Math.abs(x) - 0.79) < 0.05 && Math.abs(y + r - 3.67) < 0.06, `globe at ${x}, top ${y + r}`);
  for (const [u, v, du, dv] of LAMPS) {
    const [x, z] = P(u, v), L = park.filter((p) => p.kind === 'twinGlobe' && Math.hypot(p.x - x, p.z - z) < 0.3); assert.equal(L.length, 1, `lamp at (${u}, ${v})`);
    const a = [Math.cos(L[0].heading), Math.sin(L[0].heading)], d = [du * c + dv * s, du * s - dv * c]; assert.ok(Math.abs(a[0] * d[0] + a[1] * d[1]) > 0.99, `its arms at (${u}, ${v})`);
    assert.ok(world.collide(x, z, 0.3, g(u, v)).hit, `its mast at (${u}, ${v}) is solid`);
  }
  for (const u of [-0.5, 2.8]) { const [x, z] = P(u, -15.72), L = parseProps(json('props/props.json')).benches.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.3); assert.equal(L.length, 1, `bench at u ${u}`); const [nx, nz] = [Math.sin(L[0].heading), -Math.cos(L[0].heading)]; assert.ok(nx * -s + nz * c > 0.99, 'its back to the bank'); }
});

test('Esplanade de Montbenon: no earth leans on the wall over the ramp, and the ramp is as wide as it is (a tunnel falls away under it, 8 m down)', () => {
  const bad = [];
  for (let u = -8; u < 38.6; u += 0.4) for (const v of [-9.45, -9.7, -10]) { const d = g(u, v) - g(u, -10.9); if (Math.abs(d) > 0.12) bad.push(`(${u.toFixed(1)}, ${v}) ${d.toFixed(2)}`); }
  assert.deepEqual(bad, []);
  const w = pieces(json('roads/roads.json').ways.find((o) => o.id === 45780037)), on = (u, v) => { const [x, z] = P(u, v); return w.some((q) => edgeGap(q, x, z) < 0); }, cover = parseCover(gunzipSync(file('terrain/cover.bin.gz')));
  for (const [u, v0, v1] of [[-6, -12.4, -9.4], [4, -12.95, -9.4], [16, -13.6, -9.4], [28, -14.2, -9.4], [35, -14.6, -9.4]]) {       // (the edges: the railing and the wall)
    for (const v of [v0 - 0.1, v1 + 0.1]) assert.ok(!on(u, v), `the way goes over the edge at (${u}, ${v})`);
    const V = Array.from({ length: Math.round((v1 - v0) * 10) - 1 }, (_, i) => v0 + (i + 1) / 10), n = V.filter((v) => on(u, v)).length / 10; assert.ok(n > 2.7, `${n} m of the way on the ramp at u ${u}: its line knows one width, the narrowest`);
    assert.deepEqual(V.filter((v) => v > v0 + 0.3 && v < v1 - 0.3 && classAt(cover, ...P(u, v)) !== KIND.asphalt).map((v) => v.toFixed(1)), [], `no asphalt on the whole ramp at u ${u}`);
  }
});

test('Esplanade de Montbenon: the railing follows the whole upper edge of the planted bank, and none stands under the beams, which are the parapet there', () => {
  const lines = parseProps(json('props/props.json')).fences.map((f) => f.pts.map(([x, z]) => Q(x, z))), at = (u, v) => Math.min(...lines.flatMap((L) => L.slice(1).map((b, i) => { const a = L[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(u - a[0] - dx * t, v - a[1] - dz * t); })));
  const EDGE = [[-31.6, 5], [-31.6, -4], [-31.6, -12.5], [-25, -13.3], [-19.6, -13.3], [-17, -12.15], [-13, -12.15], [-8, -12.35], [-3, -12.55], [2, -12.8], [8, -13.1], [14, -13.45], [20, -13.75], [26, -14.05], [31, -14.35], [34.5, -14.55]];
  assert.deepEqual(EDGE.filter(([u, v]) => !(at(u, v) < 0.45)).map(([u, v]) => `(${u}, ${v}) ${at(u, v).toFixed(1)}`), [], 'gaps in the railing');
  const under = []; for (const [u0, u1, v] of [[-14, 37.4, -8.4], [39.9, 55, -4.5], [57.5, 66, -13.6]]) for (let u = u0; u <= u1; u += 0.5) if (at(u, v) < 0.95) under.push(`(${u}, ${v})`);
  assert.deepEqual(under, [], 'a railing under a beam');                 // (the short one between the first two beams ends at the corner of the second, u 39.4)
  assert.ok(at(38.6, -6.4) < 0.3, 'none between the ends of the first two beams');
});

test('Esplanade de Montbenon: no grass grows under the slab, its steps and the wall to sit on (its tips came through them)', () => {
  const cover = parseCover(gunzipSync(file('terrain/cover.bin.gz'))), rows = [...SLAB, ...STEPS, ...SEAT, [2, 11, 0], [34, 11, 0], [35.8, 2, 0], [-1, 10.9, 0]];
  assert.deepEqual(rows.filter(([u, v]) => classAt(cover, ...P(u, v)) === KIND.grass).map(([u, v]) => `(${u}, ${v})`), []);
  for (const [u, v] of [[10, 12], [37, 4], [30, 12.2]]) assert.equal(classAt(cover, ...P(u, v)), KIND.grass, `the lawn goes up to the slab at (${u}, ${v})`);
});

test('Esplanade de Montbenon: the plants of the bank are a closed cover of leaves, not single facets and spikes', () => {
  for (const [name, k] of [['near', near.kit], ['far', far.kit]]) {
    const { pos = [], nrm = [], uv = [] } = k.parts.leaves ?? {}, at = new Map(); let m2 = 0; assert.ok(pos.length > 0, `${name}: no leaves`);
    for (let i = 0; i < pos.length; i += 9) { const [a, b, c] = [0, 3, 6].map((o) => pos.slice(i + o, i + o + 3)), e = b.map((q, j) => q - a[j]), f = c.map((q, j) => q - a[j]); m2 += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; }
    assert.ok(m2 > 110 && m2 < 330, `${name}: ${m2.toFixed(0)} m2 of plants`);
    let hard = 0; for (let i = 0; i < pos.length; i += 3) { const key = pos.slice(i, i + 3).map((q) => q.toFixed(3)).join(), n = nrm.slice(i, i + 3), o = at.get(key); if (o && n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0.94) hard++; at.set(key, n); }
    assert.ok(hard < at.size * 0.12, `${name}: ${hard} of ${at.size} corners with an edge between two facets`);
    for (let i = 0; i < pos.length / 9; i++) { const U = uv.slice(6 * i, 6 * i + 6), Q3 = pos.slice(9 * i, 9 * i + 9), d = Math.hypot(...[0, 1, 2].map((j) => Q3[3 + j] - Q3[j])), t = Math.hypot(U[2] - U[0], U[3] - U[1]); assert.ok(Math.abs(d - t) < 0.3 * d + 0.12, `the leaves' own size: ${t.toFixed(2)} for ${d.toFixed(2)} m`); }
  }
  assert.equal(N.filter((q) => q.part === 'paint' && q[1] < 487 && [0, 3, 6].every((o) => { const [u, v] = Q(q[o], q[o + 2]); return v < -11.5 && u < 36; }) && Math.max(q[1], q[4], q[7]) - Math.min(q[1], q[4], q[7]) < 0.12 && Math.hypot(q[3] - q[0], q[5] - q[2]) < 0.35).length, 0, 'loose triangles on the bank');
});

test('a film of water throws no net of light on its floor, a basin does: the ripples of the mirror are a few centimetres over the slab', () => {
  const net = (depth) => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; poolMaterial({ THREE }, { depth }).onBeforeCompile(sh); assert.match(sh.fragmentShader, /div \* uPoolNet/); return sh.uniforms.uPoolNet.value; };
  assert.ok(FILM > 0.03 && FILM < 0.1 && net(FILM * 0.7) < 0.15, `${net(FILM * 0.7)}`); assert.equal(net(0.2), net(0.9)); assert.ok(net(0.2) > 0.4);
});
