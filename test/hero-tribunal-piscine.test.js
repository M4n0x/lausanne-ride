// Tribunal fédéral (report 50) and Piscine de Mon-Repos (report 49): shape against the 2025 laser survey, budgets, closed fronts, the way in.
// The heights were read from the survey once and written down here ([u, c, height] in the frame of the building); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildTribunal, tfFrame, TF } from '../src/world/hero-palud/tribunal.js';
import { buildPiscine, pmFrame, pmHide, PM } from '../src/world/hero-palud/piscine.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf);
for (const m of ['buildings', 'walls', 'stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const make = (f, lod) => { const B = new Builder(); f(B, { lod }); return B; };
const M = { tribunal: { F: tfFrame(), near: make(buildTribunal, 'near'), far: make(buildTribunal, 'far') }, piscine: { F: pmFrame(), near: make(buildPiscine, 'near'), far: make(buildPiscine, 'far') } };
const at = (F, [u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; };

/** Highest point of the model at (x, z), below `max`. */
function top(B, x, z, max = 999) {
  let best = -Infinity;
  for (const { pos: P } of Object.values(B.parts)) for (let i = 0; i < P.length; i += 9) {
    const x1 = P[i] - x, z1 = P[i + 2] - z, x2 = P[i + 3] - x, z2 = P[i + 5] - z, x3 = P[i + 6] - x, z3 = P[i + 8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    const y = (a * P[i + 1] + b * P[i + 4] + c * P[i + 7]) / (a + b + c); if (y > best && y <= max) best = y;
  }
  return best;
}
/** Distance to the first surface along a ray; panes one looks through do not count. */
function hit(B, o, d) {
  let best = Infinity;
  for (const [m, { pos: P }] of Object.entries(B.parts)) if (m !== 'pane') for (let i = 0; i < P.length; i += 9) {
    const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
    const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-9) continue;
    const tx = o[0] - P[i], ty = o[1] - P[i + 1], tz = o[2] - P[i + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
    const t = (bx * qx + by * qy + bz * qz) / det; if (t > 0 && t < best) best = t;
  }
  return best;
}
/** Rides along [u, c] points in steps of 0.15 m; → the heights. Fails at a wall, a step over 0.35 m or a fall. */
function ride(F, pts, y, what) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15);
    for (let k = 0; k <= n; k++) {
      const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [x, z] = at(F, q), g = world.groundAt(x, z, y + 0.35).y, w = `${what} at u ${q[0].toFixed(1)}, c ${q[1].toFixed(1)}`;
      assert.ok(Math.abs(g - y) < 0.35, `${w}: from ${y.toFixed(2)} to ${g.toFixed(2)}`);
      assert.equal(world.collide(x, z, 0.3, g).hit, false, `${w}, ${g.toFixed(2)}: blocked`);
      y = g;
    }
    out.push(y);
  }
  return out;
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)}, measured ${b}`);

const LASER = {
  tribunal: [
    [-55.0, -41.8, 549.68], [-51.3, -32.5, 549.73], [-51.3, -13.9, 553.4], [-47.6, -41.8, 549.68], [-47.6, -26.3, 549.73], [-47.6, -4.6, 554.11], [-43.9, -7.7, 552.88], [-40.2, -35.6, 549.74],
    [-36.5, -41.8, 549.68], [-36.5, -4.6, 554.12], [-32.8, -7.7, 552.88], [-29.1, -32.5, 549.72], [-25.4, -29.4, 549.75], [-21.7, -7.7, 552.99], [-18.0, -41.8, 549.76], [-18.0, -4.6, 554.17],
    [-14.3, -35.6, 551.45], [-14.3, -4.6, 554.1], [-10.6, -35.6, 551.42], [-6.9, -41.8, 550.88], [-6.9, -13.9, 548.43], [-3.2, -38.7, 552.92], [-3.2, -23.2, 549.77], [0.5, -48.0, 550.05],
    [0.5, -29.4, 551.63], [0.5, -13.9, 551.46], [4.2, -38.7, 552.68], [4.2, -23.2, 549.16], [4.2, 7.8, 552.1], [7.9, -35.6, 551.39], [7.9, 7.8, 550.68], [11.6, -32.5, 549.48],
    [11.6, 1.6, 549.76], [15.3, -35.6, 551.4], [15.3, -4.6, 553.95], [19.0, -41.8, 549.08], [22.7, -7.7, 552.91], [26.4, -29.4, 549.91], [30.1, -35.6, 549.74], [33.8, -41.8, 549.71],
    [33.8, -1.5, 551.97], [37.5, -7.7, 552.83], [41.2, -35.6, 549.74], [44.9, -41.8, 549.71], [44.9, -10.8, 551.23], [48.6, -35.6, 549.72], [48.6, -17.0, 552.59], [48.6, -1.5, 552.09],
    [52.3, -23.2, 549.75], [52.3, -4.6, 552.77], [56.0, -32.5, 549.71], [56.0, -17.0, 549.76], [56.0, -1.5, 549.76],
  ],
  piscine: [
    [-31.8, -7.5, 524.24], [-27.5, -7.5, 524.26], [-23.2, -7.5, 524.26], [-18.9, -17.4, 524.65], [-18.9, 5.7, 524.32], [-14.6, 5.7, 524.37], [-10.3, -0.9, 525.63], [-10.3, 18.9, 525.86],
    [-10.3, 35.4, 525.87], [-6.0, -4.2, 525.83], [-6.0, 12.3, 525.81], [-6.0, 28.8, 525.81], [-1.7, -7.5, 525.83], [-1.7, 9.0, 525.75], [-1.7, 25.5, 525.7], [2.6, -10.8, 525.68],
    [2.6, 5.7, 525.71], [2.6, 28.8, 525.78], [6.9, -4.2, 525.82], [6.9, 12.3, 525.8], [6.9, 28.8, 525.79], [11.2, -10.8, 525.74], [11.2, 5.7, 525.71], [11.2, 22.2, 525.7],
    [15.5, -14.1, 525.87], [15.5, 2.4, 525.86], [15.5, 18.9, 525.86], [19.8, -14.1, 525.89], [19.8, 2.4, 525.88], [19.8, 18.9, 525.86], [24.1, -14.1, 525.85], [24.1, 2.4, 525.87],
    [24.1, 18.9, 525.82], [28.4, -14.1, 525.87], [28.4, 2.4, 525.82], [28.4, 18.9, 525.8], [32.7, -14.1, 525.86], [32.7, 9.0, 525.72], [32.7, 25.5, 525.69], [37.0, -10.8, 525.72],
    [37.0, 9.0, 525.74], [37.0, 25.5, 525.74],
  ],
};

for (const [k, m] of Object.entries(M)) {
  test(`${k}: roofs as in the laser survey, near and far`, () => {
    for (const lod of ['near', 'far']) {
      const e = LASER[k].map(([u, c, y]) => [Math.abs(top(m[lod], ...at(m.F, [u, c])) - y), u, c]).sort((a, b) => a[0] - b[0]), bad = e.filter((q) => q[0] > 0.3);
      assert.ok(e[e.length >> 1][0] < 0.15, `${lod}: median ${e[e.length >> 1][0]}`);
      assert.ok(bad.length <= 1 && e.at(-1)[0] < 0.35, `${lod}: ${JSON.stringify(bad)}`);
    }
  });
  test(`${k}: budgets, finite geometry`, () => {
    assert.ok(m.near.triangles > 5000 && m.near.triangles <= 40_000, `near ${m.near.triangles}`);
    assert.ok(m.far.triangles > 300 && m.far.triangles <= 3000, `far ${m.far.triangles}`);
    for (const B of [m.near, m.far]) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col']) assert.ok(p[a].every(Number.isFinite), a);
    assert.ok(Object.values(m.near.parts).filter((p) => p.pos.length).length <= 4, 'draw calls');
  });
}

test('no front lets one look through the building', () => {
  // rays level with the ground against every front; inside, they have to meet a surface before they leave on the far side
  const H = PM.hall, L = PM.low, T = TF, runs = [
    ['piscine', 'lake front', (s) => [H.u0 + 0.3 + s * (H.u1 - H.u0 - 0.6), H.c1 + 3], [0, -1], H.c1 - H.c0 + 3, [511.6, 525.7]], ['piscine', 'street front', (s) => [H.u0 + 0.3 + s * (H.u1 - H.u0 - 0.6), H.c0 - 3], [0, 1], 8, [512.5, 525.7]],
    ['piscine', 'entrance', (s) => [L.u0 - 4, L.c0 + 0.1 + s * (L.c1 - L.c0 - 0.2)], [1, 0], 5.5, [518.2, 524.2]], ['piscine', 'park side', (s) => [L.u0 + 0.1 + s * (L.u1 - L.u0 - 0.4), L.c1 + 3], [0, -1], 5, [512, 524.2]], ['piscine', 'terrace', (s) => [PM.terrace.u0 + 0.1 + s * 13, PM.terrace.c1 + 2], [0, -1], 3, [512, 517.9]],
    ['tribunal', 'front', (s) => [-T.half + 0.1 + s * (2 * T.half - 0.2), 25], [0, -1], 27, [528, 549.5]], ['tribunal', 'right side', (s) => [T.half + 3, T.end + 0.1 + s * (T.wall - T.end - 0.2)], [-1, 0], 5, [530, 549.5]], ['tribunal', 'left side', (s) => [-T.half - 3, T.end + 0.1 + s * (T.wall - T.end - 0.2)], [1, 0], 5, [530, 549.5]],
    ['tribunal', 'library', (s) => [-T.library.half + 0.1 + s * (2 * T.library.half - 0.2), T.library.c1 - 12], [0, 1], 14.5, [535, 546.6]],
  ];
  for (const [k, what, p, d, depth, [y0, y1]] of runs) {
    const { F, near: B } = M[k], v = F.dir(d[0], 0, d[1]);
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 5; j++) { const [u, c] = p((i + 0.37) / 14.8), y = y0 + ((y1 - y0) * (j + 0.41)) / 5.9, t = hit(B, F(u, y, c), v); assert.ok(t < depth, `${k}, ${what}: open at u ${u.toFixed(1)}, c ${c.toFixed(1)}, height ${y.toFixed(1)} (${t.toFixed(1)} m)`); }
  }
});

test('Piscine de Mon-Repos: closed glass by default; with `see` one sees the water from the lawn, no ground stands in the hall', () => {
  const { F } = M.piscine, B = new Builder(); buildPiscine(B, { lod: 'near', see: true }); assert.ok(B.triangles < 40_000 && Object.values(B.parts).filter((p) => p.pos.length).length <= 4);
  const P = PM.pools.main, f = PM.inside.floor;
  assert.ok(B.parts.pane.pos.length > 0 && !M.piscine.near.parts.pane?.pos.length && !M.piscine.far.parts.pane?.pos.length, 'panes only with `see`');
  const [x, z] = at(F, [1, 20]); near(top(B, x, z, 514), f - 0.08, 0.1, 'water');
  // (outside, the ground stands higher to the west, north and east: there it stays behind the closed corners, the steps and the plinth)
  for (let u = PM.hall.u0 + 1; u < PM.hall.u1 - 1; u += 1) for (let c = PM.inside.north + 0.2; c < PM.hall.c1 - 1; c += 1) {
    const [w, c1, e, c2] = PM.inside.closed; if ((u < w && c < c1) || (u > e && c < c2)) continue; // the closed corners
    const y = hf.getHeight(...at(F, [u, c])), edge = u < -9.6 && c > 3 ? 1.2 : u > PM.hall.u1 - 2.7 && c < 10 ? 0.9 : 0; assert.ok(y < f + edge, `ground ${y.toFixed(2)} at u ${u.toFixed(1)}, c ${c.toFixed(1)}`);
  }
  // the part of the merged block that is taken away covers the hall and leaves the car park
  const r = pmHide(), inside = ([px, pz]) => { let n = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > pz) !== (r[j + 1] > pz) && px < ((r[j] - r[i]) * (pz - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) n = !n; return n; };
  for (const q of [[-12.5, -20], [39, 35.5], [-35, 8.5], [-49, 9]]) assert.ok(inside(at(F, q)), `kept at ${q}`);
  assert.ok(!inside(at(F, [-30, 20])) && P[1] > P[0]);
});

test('Piscine de Mon-Repos: up the steps, over the terrace to the door; walls, glass and railing stop', () => {
  const F = M.piscine.F, T = PM.terrace, y0 = world.groundAt(...at(F, [-54, -3.4]), 519).y;
  const y = ride(F, [[-54, -3.4], [-48.5, -3.4], [-38.4, -3.4], [-47.2, 1.5], [-47.2, 7.9], [-42.5, 7.9]], y0, 'terrace'); for (const h of y) near(h, T.y, 0.1, 'terrace');
  for (const [q, h, what] of [[[-37.6, -3], T.y, 'door'], [[-35.3, 5], T.y, 'restaurant'], [[-44, 9.0], T.y, 'railing'], [[-49.05, 5], T.y, 'west edge'], [[10, 35.4], 512, 'lake front'], [[39, 5], 513, 'east front'], [[-20, 9], 512.5, 'foot of the low wing']]) assert.ok(world.collide(...at(F, q), 0.3, h).hit, what);
  assert.equal(world.collide(...at(F, [10, 38]), 0.3, 512).hit, false, 'the lawn before the hall is open');
});

test('Tribunal fédéral: up the stairs into the portico; columns, pedestals and front stop', () => {
  const F = M.tribunal.F, P = TF.portico, S = TF.stairs;
  for (const u of [-5.6, 0, 5.6]) near(ride(F, [[u, 17], [u, 5.5]], world.groundAt(...at(F, [u, 17]), 529).y, 'stairs')[0], P.floor, 0.05, 'portico');
  ride(F, [[0, 7.5], [0, 3.2], [-5.7, 3.2]], P.floor, 'between the columns');
  for (const c of [8, 10, 12, 13.5]) { const [x, z] = at(F, [0, c]), g = world.groundAt(x, z, 531.1).y; near(top(M.tribunal.near, x, z, g + 0.4), g, 0.2, `stairs drawn at c ${c}`); assert.ok(hf.getHeight(x, z) < g, `ground above the stairs at c ${c}`); }
  for (const u of P.cols) assert.ok(world.collide(...at(F, [u, P.c]), 0.3, P.floor).hit, `column at ${u}`);
  for (const s of [-1, 1]) for (const [q, what] of [[[s * (S.half + 0.2), 10], 'pedestal'], [[s * (S.out - 0.2), 10], 'pedestal'], [[s * 30, 0.7], 'wing'], [[s * 55.65, -10], 'side']]) assert.ok(world.collide(...at(F, q), 0.3, 530).hit, what);
  assert.ok(world.collide(...at(F, [0, 1.9]), 0.3, P.floor).hit, 'door');
});
