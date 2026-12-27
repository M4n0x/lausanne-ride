// University hospital (w19, report 58): the slab of the CHUV with its wings, and Rue du Bugnon 44 with the helicopter decks. Shape against the 2025 laser survey, balconies and
// ends of the slab, budgets, what is taken away, the pavement under the hanging storey, posts and doors that stop.
// The heights were read from the survey once and written down here ([x, z, height], roofs flat over 2 m); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildChuv, BH } from '../src/world/hero-palud/chuv.js';
import { buildBugnon44, buFrame, BU } from '../src/world/hero-palud/bugnon44.js';
import { buildEnfants, HE } from '../src/world/hero-palud/enfants.js';
import { buildMaternite, mtHide, MT } from '../src/world/hero-palud/maternite.js';
import { buildNestle, nsHide, NS } from '../src/world/hero-palud/nestle.js';
import { buildInstituts, instHide, INST } from '../src/world/hero-palud/instituts.js';
import { inRing } from '../src/world/buildings/hide.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';
import { HOUSES, findPlaces, placeList } from '../src/ui/report/places.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), data = await assets.loadJSON('hero-palud/palud.json');
for (const m of ['buildings', 'walls', 'stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const make = (f) => ({ near: f(new Builder(), { lod: 'near' }), far: f(new Builder(), { lod: 'far' }) });
const M = { chuv: { m: make(buildChuv), max: 25_000, far: 2000 }, bugnon44: { m: make(buildBugnon44), max: 6000, far: 1000 }, enfants: { m: make(buildEnfants), max: 5000, far: 1000 }, maternite: { m: make(buildMaternite), max: 5000, far: 1000, least: 100 } };
const NESTLE = make(buildNestle);
const F = buFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
function top(B, x, z) {
  let best = -Infinity;
  for (const { pos: P } of Object.values(B.parts)) for (let i = 0; i < P.length; i += 9) {
    const x1 = P[i] - x, z1 = P[i + 2] - z, x2 = P[i + 3] - x, z2 = P[i + 5] - z, x3 = P[i + 6] - x, z3 = P[i + 8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    const y = (a * P[i + 1] + b * P[i + 4] + c * P[i + 7]) / (a + b + c); if (y > best) best = y;
  }
  return best;
}
const LASER = {
  maternite: [[657, -1373, 590.69], [657, -1357, 590.68], [659, -1367, 590.69], [661, -1377, 590.7], [661, -1361, 590.69], [663, -1371, 590.69], [663, -1355, 590.68], [665, -1365, 590.69], [667, -1379, 591.01], [667, -1361, 590.69], [669, -1373, 590.69], [669, -1351, 590.7], [671, -1355, 590.69], [673, -1359, 590.69], [675, -1363, 590.69], [675, -1341, 610.44], [677, -1365, 590.69], [679, -1373, 590.69], [679, -1345, 610.44], [681, -1369, 590.69], [681, -1337, 610.42], [685, -1347, 610.45], [687, -1343, 610.43], [689, -1339, 610.42], [693, -1347, 610.44], [699, -1343, 612.73], [705, -1345, 612.58], [709, -1339, 610.43], [711, -1335, 610.43], [715, -1343, 610.43], [717, -1339, 610.42], [719, -1335, 610.42], [723, -1343, 610.43], [725, -1337, 610.41]],
  enfants: [[577, -1315, 598.96], [583, -1345, 598.92], [585, -1307, 598.89], [589, -1363, 598.99], [593, -1365, 598.94], [597, -1327, 598.96], [607, -1369, 598.88], [609, -1323, 598.88], [611, -1345, 598.89], [613, -1359, 598.89], [615, -1311, 587.41], [617, -1317, 587.41], [619, -1309, 587.41], [623, -1327, 587.41], [627, -1325, 587.41], [629, -1303, 587.41], [635, -1325, 587.41], [639, -1305, 587.41], [645, -1307, 587.45], [651, -1323, 587.41], [657, -1325, 587.41], [659, -1301, 587.41], [665, -1321, 587.4], [667, -1301, 587.41], [675, -1311, 587.41], [677, -1301, 587.42], [681, -1299, 587.41], [687, -1323, 587.41], [691, -1323, 587.4], [695, -1307, 587.83], [699, -1303, 587.46], [703, -1319, 587.39], [705, -1313, 587.4], [707, -1303, 587.43], [711, -1301, 587.49], [717, -1301, 587.49], [723, -1319, 587.41], [727, -1321, 587.41], [731, -1319, 587.45], [735, -1319, 587.48], [739, -1321, 587.42], [741, -1307, 587.54]],
  bugnon44: [[534, -1125, 580.31], [542, -1161, 580.27], [542, -1147, 581.02], [546, -1171, 581.05], [546, -1153, 581.07], [546, -1143, 581.05], [548, -1153, 581.07], [550, -1171, 581.02], [550, -1151, 581.06], [550, -1147, 581.06], [554, -1173, 581.06], [556, -1177, 580.27],
    [566, -1197, 583.24], [566, -1193, 583.23], [566, -1185, 585.97], [586, -1201, 580.4], [588, -1193, 583.25], [590, -1191, 583.25], [600, -1197, 580.28], [600, -1187, 580.31], [604, -1193, 583.26], [610, -1201, 580.4], [614, -1193, 580.34], [620, -1193, 580.31], [628, -1195, 583.24]],
  chuv: [[568, -1175, 571.89], [568, -1133, 577.17], [570, -1161, 571.88], [576, -1139, 580.43], [594, -1127, 580.41], [596, -1133, 580.41], [614, -1131, 577.98], [618, -1143, 577.16], [622, -1167, 578.84], [624, -1141, 577.19], [628, -1137, 577.21], [646, -1127, 576.29], [650, -1155, 578.9],
    [650, -1121, 576.31], [666, -1213, 595.62], [666, -1191, 588.93], [672, -1211, 595.62], [672, -1161, 585.26], [678, -1167, 585.1], [678, -1127, 576.37], [680, -1135, 576.4], [684, -1215, 595.61], [692, -1199, 592.13], [700, -1203, 592.13], [712, -1201, 625.2], [716, -1223, 625.18],
    [720, -1251, 621.45], [720, -1153, 621.5], [726, -1133, 621.48], [730, -1235, 621.46], [730, -1177, 625.18], [734, -1179, 624.46], [734, -1125, 581.27], [736, -1229, 581.15], [736, -1175, 624.25], [740, -1241, 581.43], [750, -1193, 584.98], [750, -1173, 588.54], [762, -1171, 586.28], [774, -1171, 587.63], [780, -1169, 587.62]],
};

for (const [k, { m, max, far, least = 300 }] of Object.entries(M)) {
  test(`${k}: roofs as in the laser survey, near and far`, () => {
    for (const lod of ['near', 'far']) {
      const e = LASER[k].map(([x, z, y]) => [Math.abs(top(m[lod], x, z) - y), x, z]).sort((a, b) => a[0] - b[0]), bad = e.filter((q) => !(q[0] <= 0.3));
      assert.ok(e[e.length >> 1][0] < 0.1, `${lod}: median ${e[e.length >> 1][0]}`); assert.ok(bad.length <= e.length * 0.04, `${lod}: ${JSON.stringify(bad)}`);
    }
  });
  test(`${k}: budgets, finite geometry`, () => {
    assert.ok(m.near.triangles > 1000 && m.near.triangles <= max, `near ${m.near.triangles}`); assert.ok(m.far.triangles > least && m.far.triangles <= far, `far ${m.far.triangles}`);
    for (const B of [m.near, m.far]) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col', 'pat']) assert.ok(p[a].every(Number.isFinite), a);
    assert.ok(Object.values(m.near.parts).filter((p) => p.pos.length).length <= 4, 'draw calls');
  });
}

test('CHUV: outline of the slab and its balconies, storey by storey, as measured', () => {
  // edges of the balconies in the survey: [side of the axis, laser]; tops of the bands 3.2 m apart from 617.5 down to 585.5
  const P = M.chuv.m.near.parts.stone.pos, V = []; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > 583 && P[i + 1] < 618) V.push([P[i], P[i + 1], P[i + 2]]);
  const X = V.filter((v) => v[1] > 600), lim = (i, f) => f(...X.map((v) => v[i]));
  for (const [got, want, what] of [[lim(2, Math.min), -1256.1, 'north'], [lim(0, Math.max), 740.65, 'east'], [Math.max(...X.filter((v) => v[2] < -1206).map((v) => v[0])), 733.45, 'east, north part'], [Math.min(...X.filter((v) => v[2] < -1180).map((v) => v[0])), 702.1, 'west'], [lim(2, Math.max), -1128.95, 'south']]) assert.ok(Math.abs(got - want) < 0.3, `${what}: ${got} for ${want}`);
  const tops = new Set(V.filter((v) => Math.abs(v[2] + 1256.05) < 0.2).map((v) => +v[1].toFixed(1)));
  for (let k = 0; k < 11; k++) assert.ok(tops.has(+(617.5 - 3.2 * k).toFixed(1)), `band ${k}`);
  assert.ok(Math.abs(Math.max(...Object.values(M.chuv.m.near.parts).flatMap((p) => p.pos.filter((_, i) => i % 3 === 1))) - 641) < 0.3, 'mast');
});

test('the block of the survey goes once for both models, with the old roofs of the entrance', () => {
  assert.ok(data.chuv.hide.length === 2 && data.chuv.hide.every(Number.isInteger)); assert.deepEqual(data.bugnon44.hide, [data.chuv.hide[0]]);
});

test("children's hospital: bands and roofs at the measured levels, round corners, the old roof on posts gone", () => {
  assert.equal(data.enfants.hide.length, 3, 'the house, the roof on posts, the low house inside the new wing'); const V = M.enfants.m.near.parts.stone.pos, X = []; for (let i = 0; i < V.length; i += 3) if (V[i + 1] > 595.3 && V[i + 1] < 598.9) X.push([V[i], V[i + 2]]);
  // edges of the upper storeys in the survey, 0.5 m rows: west at z -1345 and -1321, east at -1345, north at x 602
  const W = (z) => 573.3 + (12.6 * (-1305.9 - z)) / 68.1; assert.ok(Math.abs(W(-1345) - 580.4) < 0.3 && Math.abs(W(-1321) - 576) < 0.3);
  for (const [x, z] of X) assert.ok(x > W(z) - 0.35 && x < 616.8 && z > -1374.4 && z < -1302, `${x}, ${z}`);
  for (const c of HE.main.plan) assert.ok(Math.min(...X.map(([x, z]) => Math.hypot(x - c[0], z - c[1]))) > 0.5, `corner ${c} is round`);
});

test("children's hospital: the terrace in the west and the porch of the emergency carry, nobody falls through to the tracks; walls, columns and lifts stop", () => {
  const go = (x, z, y) => { const g = world.groundAt(x, z, y + 0.35).y; return { g, hit: world.collide(x, z, 0.3, g).hit }; };
  let y = HE.ledge.y; for (let z = -1373.6; z < -1352; z += 0.25) { const x = 584 - (-1373.6 - z) * -0.172, r = go(x, z, y); assert.ok(!r.hit && Math.abs(r.g - y) < 0.35, `terrace at ${x.toFixed(1)}, ${z}: ${r.g.toFixed(2)}`); y = r.g; }
  y = HE.porch.floor; for (let x = 589; x < 613; x += 0.25) { const z = -1373.75 + (x - 586) * 0.079 + 1.9, r = go(x, z, y); assert.ok(!r.hit && Math.abs(r.g - y) < 0.35, `porch at ${x}: ${r.g.toFixed(2)}`); y = r.g; }
  for (let z = -1373; z < -1350; z += 0.7) assert.ok(world.collide(582.2 + (z + 1376.3) * -0.144, z, 0.3, HE.ledge.y).hit, `glass railing at ${z.toFixed(1)}`);
  // past the free-standing lift tower on the terrace of the metro hall, on the street side and between tower and porch
  y = HE.porch.floor; for (let x = 589; x < 605; x += 0.25) { const r = go(x, -1379.2, y); assert.ok(!r.hit && Math.abs(r.g - y) < 0.35, `before the lift at ${x}`); y = r.g; }
  // from the terrace eastwards and from the porch southwards there is a wall before the ground ends
  const stops = (x, z, dx, dz, y0, what) => { let yy = y0; for (let s = 0; s < 6; s += 0.1) { const r = go(x + dx * s, z + dz * s, yy); if (r.hit) return; assert.ok(r.g > yy - 0.6, `${what}: falls to ${r.g.toFixed(1)}`); yy = r.g; } assert.fail(`${what}: no wall`); };
  for (let z = -1373; z < -1350; z += 0.7) stops(583.2 - (-1374 - z) * -0.172, z, 1, 0, HE.ledge.y, `terrace ${z.toFixed(1)}`);
  for (let x = 588; x < 613; x += 0.7) stops(x, -1373, 0, 1, HE.porch.floor, `porch ${x.toFixed(1)}`);
  for (const { r: [a, b, c, d], y0 } of HE.lifts) assert.ok(world.collide(a, (c + d) / 2, 0.4, y0 + 0.5).hit && world.collide((a + b) / 2, c, 0.4, y0 + 0.5).hit, 'lift tower');
});

test('Maternité: every surveyed roof that goes has a new one at its height, the rest of the block stays', async () => {
  assert.ok(Number.isInteger(data.maternite.block)); const T = (await lod2ById([data.maternite.block])).get(data.maternite.block), R = mtHide(); let gone = 0, stay = 0;
  for (const { v } of T) {
    const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3), flat = Math.max(...v.map((q) => q[1])) - Math.min(...v.map((q) => q[1])) < 0.3, hid = R.some((r) => inRing(c[0], c[2], r));
    if (!hid) { stay++; continue; } if (!flat) continue; gone++;
    assert.ok(top(M.maternite.m.near, c[0], c[2]) > c[1] - 0.35, `a hole at ${c.map((q) => q.toFixed(1))}`);
  }
  assert.ok(gone >= 10 && stay > 300, `${gone} gone, ${stay} stay`);
  // roof over the glazed storey: the edge of the slab in the survey (z at x 678 and 720, x at z -1342)
  const V = M.maternite.m.near.parts.stone.pos, X = []; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i + 1] - MT.slab.top) < 0.05) X.push([V[i], V[i + 2]]);
  const line = ([a, b], [c, d], x) => b + ((d - b) * (x - a)) / (c - a), [sw, se, ne, nw] = MT.slab.plan;
  for (const [got, want] of [[line(nw, ne, 678), -1350.3], [line(nw, ne, 720), -1347.8], [line(sw, se, 678), -1332.5], [line(sw, se, 720), -1329.8]]) assert.ok(Math.abs(got - want) < 0.3, `${got} for ${want}`);
  for (const c of MT.slab.plan) assert.ok(X.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 0.05), `corner ${c}`);
});

/** Fronts only: every roof edge that goes with the walls in the rings R of block `id` has a new one, every wall a new front in its plane. Returns the number of walls. */
async function frontsInPlace(id, R, near, open = () => false) {
  const T = (await lod2ById([id])).get(id), P = near.parts.stone.pos, N = [];
  for (let i = 0; i < P.length; i += 9) { const a = P.slice(i, i + 9), n = [(a[4] - a[1]) * (a[8] - a[2]) - (a[5] - a[2]) * (a[7] - a[1]), 0, (a[3] - a[0]) * (a[7] - a[1]) - (a[4] - a[1]) * (a[6] - a[0])], l = Math.hypot(n[0], n[2]); if (l > 3) N.push({ a, n: [n[0] / l, n[2] / l] }); }
  let gone = 0;
  for (const { v } of T) {
    const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3); if (!R.some((r) => inRing(c[0], c[2], r))) continue;
    const e = v[1].map((q, i) => q - v[0][i]), f = v[2].map((q, i) => q - v[0][i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n); if (l < 0.4) continue;
    if (Math.abs(n[1]) / l > 0.3) { assert.ok(top(near, c[0], c[2]) > c[1] - 0.3, `a hole in the roof at ${c.map((q) => q.toFixed(1))}`); continue; } gone++;
    if (open(c[0], c[2])) continue;
    const front = N.some(({ a, n: m }) => { const x = [a[0], a[3], a[6]], z = [a[2], a[5], a[8]], y = [a[1], a[4], a[7]]; return Math.abs((c[0] - a[0]) * m[0] + (c[2] - a[2]) * m[1]) < 0.5 && c[0] > Math.min(...x) - 0.6 && c[0] < Math.max(...x) + 0.6 && c[2] > Math.min(...z) - 0.6 && c[2] < Math.max(...z) + 0.6 && c[1] > Math.min(...y) - 0.3 && c[1] < Math.max(...y) + 0.6; });
    assert.ok(front, `no new front at ${c.map((q) => q.toFixed(1))}`);
  }
  return gone;
}

test('Hôpital Nestlé: no hole in the roofs, and a new front stands in the plane of each; the porch at the west end is open up to its doors', async () => {
  const gone = await frontsInPlace(data.nestle.block, nsHide(), NESTLE.near, (x) => x < 619.5); // (posts of the porch: open now)
  assert.ok(gone >= 25, `${gone} walls`); assert.ok(NESTLE.near.triangles < 3000 && NESTLE.far.triangles < 500 && NESTLE.far.triangles > 50);
  for (const B of [NESTLE.near, NESTLE.far]) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col', 'pat']) assert.ok(p[a].every(Number.isFinite), a);
  const { x: [x0, x1], z: [z0, z1], floor } = NS.porch, m = (z0 + z1) / 2; let y = floor;
  for (let x = x0 - 1.5; x < x1 - 0.45; x += 0.2) { const g = world.groundAt(x, m, y + 0.35).y; assert.ok(Math.abs(g - y) < 0.35 && !world.collide(x, m, 0.3, g).hit, `porch at ${x.toFixed(1)}: ${g.toFixed(2)}`); y = g; }
  assert.ok(world.collide(x1, m, 0.3, y).hit, 'doors'); for (const [x, z] of [[612.3, z0 + 0.6], [611.8, z1 - 0.6]]) assert.ok(world.collide(x, z, 0.3, y).hit, 'pier');
});

test('laboratories, pathology, microbiology: new fronts in the planes of the old walls, no hole in the roofs, budgets', async () => {
  const m = make(buildInstituts); assert.ok(m.near.triangles < 6000 && m.far.triangles < 900 && m.far.triangles > 200, `${m.near.triangles}, ${m.far.triangles}`);
  for (const B of [m.near, m.far]) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col', 'pat']) assert.ok(p[a].every(Number.isFinite), a);
  for (const k of Object.keys(INST)) { assert.ok(Number.isInteger(data.instituts[k]), k); const n = await frontsInPlace(data.instituts[k], instHide(k), m.near); assert.ok(n >= 10, `${k}: ${n} walls`); }
});

test('Rue du Bugnon 44: the pavement runs on under the hanging storey, up the steps to the doors; piers, doors and columns stop', () => {
  let y = null; const E = BU.entrance;
  const step = (u, c, what) => { const [x, z] = at(u, c), g = world.groundAt(x, z, (y ?? hf.getHeight(x, z)) + 0.35).y; if (y != null) assert.ok(Math.abs(g - y) < 0.35, `${what} at u ${u.toFixed(1)}, c ${c.toFixed(1)}: ${y.toFixed(2)} to ${g.toFixed(2)}`); assert.equal(world.collide(x, z, 0.3, g).hit, false, `${what} at u ${u.toFixed(1)}, c ${c.toFixed(1)}: blocked`); y = g; };
  for (let u = 1; u < 95; u += 0.2) step(u, -1.5, 'pavement');
  y = null; const u = E.u0 + 5.1; for (let c = 0.5; c > E.c + 0.5; c -= 0.15) step(u, c, 'steps'); assert.ok(Math.abs(y - 563.6) < 0.1, `floor ${y}`);
  for (const [a, c, what] of [[20, -2.4, 'wall'], [80, -2.4, 'piers'], [u, E.c, 'doors'], [E.u0 + 0.9, BU.wall - 0.15, 'column']]) { const [x, z] = at(a, c); assert.ok(world.collide(x, z, 0.3, what === 'doors' ? 563.6 : hf.getHeight(x, z)).hit, what); }
});

test('CHUV: the main entrance stands free, its posts, the round door and the walls stop', () => {
  const y = BH.entrance.floor; for (const p of [[664, -1262], [669.2, -1258.5], [677, -1242.5]]) assert.equal(world.collide(...p, 0.3, y).hit, false, `free at ${p}`);
  for (const [p, what] of [[BH.entrance.posts[0], 'post'], [BH.entrance.drum.slice(0, 2), 'round door'], [[671, -1240.5], 'front'], [[720, -1258.2], 'podium'], [[720, -1263.3], 'edge of the glass roof'], [[690, -1240.6], 'main block']]) assert.ok(world.collide(...p, 0.4, y).hit, what);
});

test('"Go to" knows the hospital and puts one on free ground', () => {
  const list = placeList({ houses: HOUSES }), got = findPlaces(list, 'chuv').map((p) => p.name); assert.ok(got.includes('CHUV, main entrance') && got.includes('CHUV, Rue du Bugnon 44'), String(got));
  for (const [n, , x, z] of HOUSES) assert.equal(world.collide(x, z, 0.5, world.groundAt(x, z, hf.getHeight(x, z) + 0.5).y).hit, false, n);
});

test('smooth plaster has no grain of stone (pattern -1): the ochre wings of the Hôpital Nestlé, the pathology, the Maternité; the lift towers of the metro are clear glass', () => {
  for (const [k, B, y0, y1] of [['nestle', NESTLE.near, 590, 604], ['maternite', M.maternite.m.near, 592, 605], ['instituts', make(buildInstituts).near, 577, 583]]) {
    const { pos, pat } = B.parts.stone; let smooth = 0, rough = 0;
    for (let i = 0; i < pat.length; i += 3) { const y = (pos[3 * i + 1] + pos[3 * i + 4] + pos[3 * i + 7]) / 3; if (y > y0 && y < y1) { if (pat[i] === -1) smooth++; else if (pat[i] === 0) rough++; } }
    assert.ok(smooth > 20 && rough < smooth * 0.2, `${k}: ${smooth} smooth, ${rough} with the grain of stone`);
  }
  const p = M.enfants.m.near.parts.pane; assert.ok(p && p.pos.length >= 8 * 2 * 9, 'panes to look through'); assert.ok(!M.enfants.m.far.parts.pane, 'none in the far model');
});
