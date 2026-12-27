// Public buildings of the centre (w19): Casino de Montbenon, Tour de l'Ale, Ancien évêché, Parlement vaudois. Shape against the 2025 laser survey, budgets,
// what is taken away from the surveyed blocks, terrace and steps to ride, fronts that stop.
// The heights were read from the survey once and written down here ([u, c, height] in the frame of the building); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildCasino, cmFrame, CM } from '../src/world/hero-palud/casino.js';
import { buildAle, TA } from '../src/world/hero-palud/ale.js';
import { buildEveche, evFrame, evHide } from '../src/world/hero-palud/eveche.js';
import { buildParlement, pvFrame, pvHide, pvHideGate, pvHideHall, PV } from '../src/world/hero-palud/parlement.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), data = await assets.loadJSON('hero-palud/palud.json');
for (const m of ['buildings', 'walls', 'stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const make = (f) => ({ near: f(new Builder(), { lod: 'near' }), far: f(new Builder(), { lod: 'far' }) });
const M = {
  casino: { F: cmFrame(), max: 19_000, far: 3600, ...{ m: make(buildCasino) } }, ale: { F: (u, y, c) => [TA.o[0] + u, y, TA.o[1] + c], max: 5000, far: 700, m: make(buildAle) },
  eveche: { F: evFrame(), max: 5000, far: 700, m: make(buildEveche) }, parlement: { F: pvFrame(), max: 7500, far: 900, m: make(buildParlement) },
};
const at = (F, [u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; };
/** Highest point of the model at (x, z). */
function top(B, x, z) {
  let best = -Infinity;
  for (const { pos: P } of Object.values(B.parts)) for (let i = 0; i < P.length; i += 9) {
    const x1 = P[i] - x, z1 = P[i + 2] - z, x2 = P[i + 3] - x, z2 = P[i + 5] - z, x3 = P[i + 6] - x, z3 = P[i + 8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    const y = (a * P[i + 1] + b * P[i + 4] + c * P[i + 7]) / (a + b + c); if (y > best) best = y;
  }
  return best;
}
/** Rides along [u, c] points in steps of 0.15 m. Fails at a wall, a step over 0.35 m or a fall. */
function ride(F, pts, y, what) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15);
    for (let k = 0; k <= n; k++) {
      const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [x, z] = at(F, q), g = world.groundAt(x, z, y + 0.35).y, w = `${what} at u ${q[0].toFixed(1)}, c ${q[1].toFixed(1)}`;
      assert.ok(Math.abs(g - y) < 0.35, `${w}: from ${y.toFixed(2)} to ${g.toFixed(2)}`); assert.equal(world.collide(x, z, 0.3, g).hit, false, `${w}, ${g.toFixed(2)}: blocked`); y = g;
    }
  }
  return y;
}
const inside = (r, [x, z]) => { let n = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) n = !n; return n; };

const LASER = {
  casino: [
    [-45, -11.8, 496.62], [-41.6, -11.8, 497.69], [-41.6, -5.6, 497.79], [-38.2, -14.9, 499.04], [-38.2, -8.7, 499.07], [-34.8, -14.9, 499.49], [-34.8, -8.7, 500.21], [-31.4, -11.8, 500.61], [-28, -8.7, 501.6], [-28, -2.5, 500.1], [-24.6, -11.8, 500.5],
    [-24.6, -5.6, 501.24], [-21.2, -14.9, 499.4], [-21.2, -8.7, 501.56], [-17.8, -2.5, 500.19], [-17.8, 3.7, 493.86], [-17.8, 6.8, 493.86], [-14.4, 3.7, 493.93], [-11, -2.5, 507.66], [-11, 0.6, 507.65], [-7.6, -5.6, 501.21], [-7.6, 3.7, 497.44],
    [-7.6, 9.9, 496.06], [-4.2, -8.7, 501.26], [-4.2, 3.7, 499.25], [-4.2, 9.9, 497.06], [-0.8, -5.6, 501.15], [-0.8, 0.6, 498.46], [-0.8, 3.7, 502.8], [-0.8, 9.9, 497.55], [-0.8, 16.1, 493.99], [2.6, 0.6, 498.07], [2.6, 16.1, 494.01],
    [6, -8.7, 501.17], [6, 0.6, 497.13], [6, 6.8, 497.98], [9.4, -5.6, 501.29], [9.4, 6.8, 496.3], [16.2, 6.8, 488.69], [16.2, 9.9, 488.66], [19.6, -8.7, 499.48], [19.6, 0.6, 498.83],
  ],
  ale: [[-3, 1.8, 525.51], [-1.8, 3, 525.48], [3.3, -0.2, 525.67]],
  eveche: [
    [2.7, -8.1, 533.21], [2.7, -6.7, 534.36], [4.3, -8.1, 533.33], [4.3, -6.7, 534.4], [5.9, -8.1, 533.44], [7.5, -8.1, 533.38], [7.5, -6.7, 534.45], [7.5, -5.3, 535.32], [7.5, -3.9, 534.95], [7.5, -2.5, 534.07], [9.1, -5.3, 535.35], [10.7, -6.7, 534.39], [10.7, -3.9, 535.01],
    [12.3, -8.1, 533.43], [12.3, -5.3, 535.31], [12.3, -2.5, 534.05], [12.3, -1.1, 533.17], [12.3, 0.3, 532.51], [13.9, -6.7, 534.37], [13.9, -3.9, 535.05], [3.0, -3.0, 537.84], [2.4, -3.6, 537.43], [1.2, -3.0, 535.16], [4.2, -3.0, 536.52], [2.4, -1.2, 536.39], [3, -0.6, 535.64],
  ],
  parlement: [
    [-5.6, -8.6, 549.38], [-5.6, -4.3, 549.29], [-3.5, -10.1, 549.07], [-3.5, -7.2, 550.35], [-3.5, -4.3, 550.43], [-1.4, -8.6, 549.77], [-1.4, -5.7, 551.06], [-1.4, -2.8, 550.8], [0.7, -7.2, 550.42], [0.7, -4.3, 550.53], [0.7, -2.8, 549.94], [2.8, -10.1, 549.07], [2.8, -5.7, 551.01],
    [2.8, -2.8, 549.83], [4.9, -8.6, 549.71], [4.9, -4.3, 550.5], [4.9, -1.4, 549.18], [7, -10.1, 548.99], [7, -7.2, 550.38], [7, -2.8, 549.8], [9.1, -8.6, 549.66], [9.1, -5.7, 550.28], [9.1, -2.8, 549.73], [11.2, -10.1, 548.95], [11.2, -5.7, 549.3], [11.2, -1.4, 549.07],
    // front: pediment, cornice, balustrade, low wall; roof over the entrance in the Rue Cité-Devant
    [-2.2, 1.4, 551.45], [-5.5, 1.4, 550.37], [1.5, 1.4, 550.24], [-11, 0.8, 549.2], [6.5, 0.7, 549.13], [-11, 0.2, 550.48], [7.2, 0.2, 550.5], [-13.7, 0, 547.42], [-28, -26, 547.35],
  ],
};

for (const [k, { F, max, far, m }] of Object.entries(M)) {
  test(`${k}: roofs as in the laser survey, near and far`, () => {
    for (const lod of ['near', 'far']) {
      const e = LASER[k].map(([u, c, y]) => [Math.abs(top(m[lod], ...at(F, [u, c])) - y), u, c]).sort((a, b) => a[0] - b[0]), bad = e.filter((q) => q[0] > 0.4);
      assert.ok(e[e.length >> 1][0] < 0.2, `${lod}: median ${e[e.length >> 1][0]}`); assert.ok(bad.length <= e.length * 0.05 && e.at(-1)[0] < 0.7, `${lod}: ${JSON.stringify(bad)}`);
    }
  });
  test(`${k}: budgets, finite geometry`, () => {
    assert.ok(m.near.triangles > 1000 && m.near.triangles <= max, `near ${m.near.triangles}`); assert.ok(m.far.triangles > 200 && m.far.triangles <= far, `far ${m.far.triangles}`);
    for (const B of [m.near, m.far]) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col']) assert.ok(p[a].every(Number.isFinite), a);
    assert.ok(Object.values(m.near.parts).filter((p) => p.pos.length).length <= 4, 'draw calls');
  });
}

test('what the models replace: whole houses, and only their part of a merged block', () => {
  assert.equal(data.casino.hide.length, 1); assert.equal(data.ale.hide.length, 1);
  for (const id of [data.eveche.block, data.parlement.block, data.parlement.gate]) assert.ok(Number.isInteger(id), `block ${id}`);
  assert.notEqual(data.parlement.block, data.parlement.gate);
  const E = evHide(), P = pvHide(), G = pvHideGate(), Fe = evFrame(), Fp = pvFrame();
  assert.ok(inside(E, at(Fe, [4, -4])) && !inside(E, at(Fe, [25, -5])) && !inside(E, at(Fe, [4, -16])), 'évêché: tower and wing, not the museum');
  assert.ok(inside(P, at(Fp, [3, -5])) && !inside(P, at(Fp, [3, -14])) && !inside(P, at(Fp, [-12, -5])), 'Parlement: the house on the esplanade, not the great roof');
  assert.ok(inside(G, at(Fp, [-27.5, -26])) && !inside(G, at(Fp, [-27.5, -31])) && !inside(G, at(Fp, [-27.5, -19])), 'Parlement: the entrance, not its neighbours');
});

test('Parlement: the great roof ends over a dark gallery, not over a house front; its planes lie on the laser of 2025', () => {
  const H = pvHideHall(), Fp = pvFrame(), { near } = M.parlement.m; assert.ok(inside(H, at(Fp, [9.5, -24])) && !inside(H, at(Fp, [3, -5])) && !inside(H, at(Fp, [-6, -20])), 'only the hall is replaced');
  const P = near.parts.roof.pos, top = (u, c) => { const [x, z] = at(Fp, [u, c]); let h = -1; for (let i = 0; i < P.length; i += 9) { const d = (P[i + 5] - P[i + 8]) * (P[i] - P[i + 6]) + (P[i + 6] - P[i + 3]) * (P[i + 2] - P[i + 8]); if (Math.abs(d) < 1e-9) continue;
    const a = ((P[i + 5] - P[i + 8]) * (x - P[i + 6]) + (P[i + 6] - P[i + 3]) * (z - P[i + 8])) / d, b = ((P[i + 8] - P[i + 2]) * (x - P[i + 6]) + (P[i] - P[i + 6]) * (z - P[i + 8])) / d; if (a >= 0 && b >= 0 && a + b <= 1) h = Math.max(h, a * P[i + 1] + b * P[i + 4] + (1 - a - b) * P[i + 7]); } return h; };
  for (const [u, c, y] of [[2, -24, 552.6], [16, -24, 554.8], [18, -24, 549.5], [9.5, -32, 550.6], [9.5, -30, 555.8], [9.5, -16, 551.3], [9.5, -18, 556.5]]) assert.ok(Math.abs(top(u, c) - y) < 0.7, `${u}, ${c}: ${top(u, c).toFixed(2)} instead of ${y}`);
  const [e0, e1, e2, e3] = PV.hall.eave; assert.ok(PV.hall.slab[1] < PV.hall.y - 3 && e1 - e0 > 20 && e3 - e2 > 20, 'a storey between gallery and eaves');
});

test('Casino de Montbenon: up both flights onto the terrace; portal, railing and towers stop', () => {
  const F = M.casino.F, T = CM.terrace.y, S = CM.stair, foot = (u, c) => world.groundAt(...at(F, [u, c]), 487.5).y;
  for (const [u, pts] of [[S.u, [[S.u, 18.5], [S.u, 11], [-13.5, 9.8]]], [CM.east2.u, [[CM.east2.u, 18.5], [CM.east2.u, 11]]]]) assert.ok(Math.abs(ride(F, pts, foot(u, 18.5), `flight at ${u}`) - T) < 0.12, `terrace at ${u}`);
  ride(F, [[-8, 14.2], [-6.5, 14.95], [6.5, 14.95], [8, 14.2]], T, 'under the canopy');
  for (const [q, what] of [[[0, 13.1], 'portal'], [[0, 18.55], 'railing'], [[-19, 10], 'railing west'], [[-13, 1.5], 'tower'], [[5.45, 18.3], 'post']]) assert.ok(world.collide(...at(F, q), 0.3, T).hit, what);
});

test('Parlement: up the steps between the columns to the oak doors, along the front; doors, walls and columns stop', () => {
  const F = M.parlement.F, f = PV.floor, y0 = world.groundAt(...at(F, [-2.3, 5]), 542.5).y;
  for (const u of [-5.9, -2.3, 1.3]) assert.ok(Math.abs(ride(F, [[u, 5], [u, 0.6]], y0, 'steps') - f) < 0.12, `floor at ${u}`);
  ride(F, [[-13.5, 0.9], [-9.5, 0.9]], world.groundAt(...at(F, [-13.5, 0.9]), 542.5).y, 'west part of the front'); // the surveyed outline stood up to 3 m further out
  ride(F, [[5.5, 1.0], [11.5, 1.0]], world.groundAt(...at(F, [5.5, 1.0]), 542.5).y, 'along the windows');
  for (const u of PV.portico.cols) assert.ok(world.collide(...at(F, [u, PV.portico.colC]), 0.3, f).hit, `column at ${u}`);
  for (const [u, what] of [[-2.2, 'door'], [-10.1, 'side door'], [-13.8, 'low wall'], [9, 'window'], [12, 'corner']]) assert.ok(world.collide(...at(F, [u, 0.1]), 0.3, 542).hit, what);
});

test('Tour de l\'Ale and tower of the évêché stop the rider', () => {
  assert.ok(world.collide(TA.o[0], TA.o[1] + TA.r + 0.1, 0.3, 503.5).hit, 'Ale');
  const y = Object.values(M.ale.m.near.parts).flatMap((p) => p.pos.filter((_, i) => i % 3 === 1)); assert.ok(Math.abs(Math.max(...y) - 533.0) < 0.2, 'finial'); assert.ok(world.collide(...at(evFrame(), [4, -0.6]), 0.3, 515).hit, 'évêché');
});
