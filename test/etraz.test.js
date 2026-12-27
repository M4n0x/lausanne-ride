// Rue Etraz 2 and 4 (w19, src/world/hero-palud/etraz.js): the folded grid and the bays where the 2025 laser survey has them, the pavement free under the bays, the entrance with
// its gold letters and the word mark, "Go to". Budgets, holes and ways: test/hero-known.test.js. Heights and depths were read from the survey once and written down here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder, rgb } from '../src/world/hero-palud/geom.js';
import { buildEtraz, ezFrame, EZ } from '../src/world/hero-palud/etraz.js';
import { findPlaces, placeList } from '../src/ui/report/places.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), F = ezFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
for (const m of ['buildings', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const model = (lod) => { const B = new Builder(); buildEtraz(B, { lod }); return B; }, near = model('near'), far = model('far');
const local = (B, only = null) => Object.entries(B.parts).filter(([m]) => m !== 'pane' && (!only || m === only)).flatMap(([, { pos: P, col: C }]) => Array.from({ length: P.length / 9 }, (_, i) => ({ v: [0, 3, 6].map((k) => F.inv(P.slice(9 * i + k, 9 * i + k + 3))), col: C.slice(9 * i, 9 * i + 3) })));
/** Outermost face at (u, y), looked at from the street. */
function face(T, u, y) {
  let best = -Infinity;
  for (const { v: [p, q, r] } of T) {
    const d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]); if (Math.abs(d) < 1e-9) continue;
    const a = ((q[1] - r[1]) * (u - r[0]) + (r[0] - q[0]) * (y - r[1])) / d, b = ((r[1] - p[1]) * (u - r[0]) + (p[0] - r[0]) * (y - r[1])) / d; if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue;
    best = Math.max(best, a * p[2] + b * q[2] + (1 - a - b) * r[2]);
  }
  return best;
}
const N = local(near), LASER = [ // u, y, depth before the surveyed wall
  // number 4: beams, a pillar at its fold, the window plane, the smooth pier
  [3.1, 506.65, 1.06], [3.1, 512.65, 1.1], [10.85, 515.65, 1.05], [18.6, 518.65, 1.03], [14.7, 521.65, 1.07], [20.5, 517.4, 1.05], [20.48, 520.5, 1.05], [16.65, 511.0, 1.0], [3.6, 517.3, 0.55], [11.4, 511.3, 0.55], [25.34, 519, 1.06],
  // number 2: front, ledge, bays and their floor slab
  [28.4, 513.4, 1.11], [28.6, 516.3, 1.13], [28.4, 519.6, 1.13], [44.5, 513.5, 1.33], [44.7, 516.3, 1.3], [44.5, 519.8, 1.29], [28.8, 510.2, 1.0], [44.3, 510.3, 1.11], [28, 512.8, 1.34], [36.7, 512.8, 2.5], [33.9, 516.3, 2.08], [34, 522.2, 2.09], [38.3, 513.4, 2.14], [38.3, 519.3, 2.19],
];

test('the faces of both fronts stand within 0.3 m of the laser survey', () => {
  const e = LASER.map(([u, y, c]) => [Math.abs(face(N, u, y) - c), u, y]).sort((a, b) => a[0] - b[0]);
  assert.ok(e.at(-1)[0] < 0.3, JSON.stringify(e.slice(-3))); assert.ok(e[e.length >> 1][0] < 0.13, `median ${e[e.length >> 1][0]}`);
});
test('number 4: seven pillars and beams 3.0 m apart fold: the pillar is widest a third of the way up, the front of the beam narrowest in the middle of the bay', () => {
  const f = EZ.four, wide = (u, y) => { let n = 0; for (let d = -0.4; d <= 0.4; d += 0.02) if (face(N, u + d, y) > 0.95) n++; return n * 0.02; }, high = (u, y) => { let n = 0; for (let d = 0; d <= 0.8; d += 0.02) if (face(N, u, y - d) > 1.0) n++; return n * 0.02; };
  for (let i = 0; i <= f.n; i++) { const u = f.p0 + i * f.w; assert.ok(wide(u + 0.02, 513.85) > wide(u + 0.02, 515.2) + 0.1, `pillar ${i}`); }
  for (let i = 0; i < f.n; i++) { const u = f.p0 + i * f.w; assert.ok(high(u + 0.12, 516) > high(u + f.w / 2, 516) + 0.1, `beam ${i}`); }
});
test('the pavement under the bays is free, the fronts stop the rider, the bays are solid above', () => {
  const y = (u, c) => world.groundAt(...at(u, c), 506).y;
  for (let u = 26; u <= 48; u += 0.5) { assert.equal(world.collide(...at(u, 1.75), 0.3, y(u, 1.75)).hit, false, `pavement at ${u}`); assert.ok(world.collide(...at(u, 1.35), 0.3, y(u, 1.35)).hit, `front at ${u}`); }
  for (let u = 0.5; u < 25.7; u += 0.7) { assert.equal(world.collide(...at(u, 1.75), 0.3, y(u, 1.75)).hit, false, `pavement at ${u}`); assert.ok(world.collide(...at(u, 1.25), 0.3, y(u, 1.25)).hit, `grid at ${u}`); }
  assert.ok(world.collide(...at(36, 2.4), 0.3, 516).hit, 'bay'); assert.ok(!N.some(({ v }) => v.some((p) => p[0] > 26 && p[2] > 1.6 && p[1] < 512.5)), 'something of number 2 stands on the pavement');
});
test('the word mark on the glass of the door and nowhere else, the gold letters in the middle of the lintel, nothing before them', () => {
  const same = (a, b) => a.every((x, k) => Math.abs(x - b[k]) < 1e-6), span = (T, k) => [Math.min(...T.flatMap(({ v }) => v.map((p) => p[k]))), Math.max(...T.flatMap(({ v }) => v.map((p) => p[k])))], P = local(near, 'paint'), bay = [20.8, 24.15], middle = (bay[0] + bay[1]) / 2;
  const white = P.filter(({ v, col }) => same(col, rgb('#f3f3ef')) && v.every((p) => p[0] > bay[0] && p[0] < bay[1])), gold = P.filter(({ col }) => same(col, rgb('#d9b45a')));
  const [a, b] = span(white, 0), [p, q] = span(white, 1); assert.ok(b - a > 0.7 && a > middle - 0.55 && b < middle + 0.45, `on the leaf: ${a}..${b}, middle ${middle}`); assert.ok(Math.abs((b - a) / (q - p) - 198.6 / 70.35) < 0.03, 'proportions'); assert.ok(p > 504.6 && q < 505.5, `at eye height: ${p}..${q}`);
  const g = span(gold, 0), h = span(gold, 1); assert.ok(Math.abs((g[0] + g[1]) / 2 - middle) < 0.02 && h[0] > 505.7 && h[1] < 506.5, `letters ${g}, ${h}`);
  for (const T of [white, gold]) { let seen = 0, all = 0; for (const { v } of T) { const m = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3); all++; if (face(N, m[0], m[1]) < m[2] + 0.002) seen++; } assert.ok(seen / all > 0.97, `${seen} of ${all} parts seen from the street`); }
});
test('the ground stays under the step of the entrance of number 4', () => {      // (a lump of the pavement stood in it until w19x)
  for (let u = 20.85; u < 24.1; u += 0.2) for (const c of [-0.35, 0, 0.45]) { const y = hf.getHeight(...at(u, c)); assert.ok(y < 503.57, `u ${u.toFixed(2)}, c ${c}: ground ${y.toFixed(2)}`); }
});
test('far model: the same outline', () => { const f = local(far); for (const [u, y, c] of [[10, 511.5, 1.1], [29, 516.5, 1.2], [34, 518, 2.2], [36.4, 512.75, 2.6]]) assert.ok(Math.abs(face(f, u, y) - c) < 0.15, `${u}, ${y}: ${face(f, u, y)}`); });
test('"Go to" finds the agency before its door', () => { const [p] = findPlaces(placeList({}), 'liip'); assert.equal(p?.name, 'Liip, Rue Etraz 4'); const [u, , c] = F.inv([p.x, 0, p.z]); assert.ok(u > 20 && u < 25 && c > 1.5 && c < 5); });
