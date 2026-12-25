// The terrace of the Hôtel de la Paix (w19, report 59): heights and edges against the 2025 laser survey, budgets, what it replaces, the way under the terrace.
// The heights were read from the survey once and written down here ([run, u, c, height] in the frame of the run); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { PH, buildPaix, phCeiling, phGround, phHide, phOpen } from '../src/world/hero-palud/paix.js';
import { inRing } from '../src/world/buildings/hide.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), data = await assets.loadJSON('hero-palud/palud.json');
for (const m of ['buildings', 'walls', 'stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const at = (R, u, c) => { const p = PH[R].F(u, 0, c); return [p[0], p[2]]; }, make = (lod) => buildPaix(new Builder(), { lod }), M = { near: make('near'), far: make('far') };
/** Highest point of the model at (x, z). */
function top(B, x, z) {
  let best = -Infinity;
  for (const { pos: P } of Object.values(B.parts)) for (let i = 0; i < P.length; i += 9) {
    const x1 = P[i] - x, z1 = P[i + 2] - z, x2 = P[i + 3] - x, z2 = P[i + 5] - z, x3 = P[i + 6] - x, z3 = P[i + 8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    best = Math.max(best, (a * P[i + 1] + b * P[i + 4] + c * P[i + 7]) / (a + b + c));
  }
  return best;
}
// open terrace of the pavilion; green awnings; brown awnings of the restaurant; awnings of the top floor
const LASER = [
  ['A', 1, -1, 507.7], ['A', 5, -1, 507.7], ['A', 9, -1, 507.7],
  ['A', 13, 0.1, 510.7], ['A', 13, -1.1, 511.1], ['A', 13, -2.75, 511.7], ['A', 19, 0.1, 510.7], ['A', 19, -1.6, 511.3], ['A', 25, -0.6, 510.9], ['A', 25, -2.1, 511.5], ['A', 29, 0.1, 510.7], ['A', 29, -1.6, 511.3], ['A', 32, -0.6, 510.9], ['A', 32, -2.1, 511.5],
  ['B', 3, -0.7, 511.3], ['B', 5, -1.6, 511.5], ['B', 9, -0.7, 511.3], ['B', 9, -2.6, 511.7], ['B', 15, -1.1, 511.4], ['B', 15, -2.1, 511.6],
  ['A', 1, 1.2, 505.4], ['A', 7, 1.2, 505.4], ['A', 11, 1.2, 505.4], ['A', 18, 1.2, 505.4],
  ['A', 13, -4.2, 525.6], ['A', 19, -4.2, 525.6], ['A', 25, -4.2, 525.6], ['B', 3, -4.2, 525.7], ['B', 9, -4.2, 525.7], ['B', 13, -4.2, 525.7],
];

test('terrace and awnings as in the laser survey, near and far', () => {
  for (const lod of ['near', 'far']) for (const [R, u, c, y] of LASER) { const h = top(M[lod], ...at(R, u, c)); assert.ok(Math.abs(h - y) < 0.3, `${lod} ${R} u ${u}, c ${c}: ${h.toFixed(2)}, measured ${y}`); }
});

test('the edge of the terrace stands where the survey has it', () => {
  const on = (R, u, c) => top(M.near, ...at(R, u, c)) > 507.5;
  for (const u of [22.6, 26, 30]) assert.ok(on('A', u, 0.6) && !on('A', u, 1.0), `long part at ${u}`);
  for (const u of [2.5, 6, 13]) assert.ok(on('B', u, 0.15) && !on('B', u, 0.6), `east part at ${u}`);
  assert.ok(on('A', -0.5, -1) && !on('A', -1.1, -1), 'west end'); assert.ok(on('B', 17.8, -1) && !on('B', 18.4, -1), 'east end');
});

test('budgets, finite geometry', () => {
  assert.ok(M.near.triangles > 2000 && M.near.triangles <= 6000, `near ${M.near.triangles}`); assert.ok(M.far.triangles <= 800, `far ${M.far.triangles}`);
  for (const B of Object.values(M)) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col']) assert.ok(p[a].every(Number.isFinite), a);
  assert.deepEqual(Object.keys(M.far.parts).filter((k) => !['stone', 'paint', 'glass'].includes(k)), [], 'the far model has only what the pool draws');
});

test('what it replaces: the box under the terrace, not the walls above it', () => {
  assert.ok(Number.isInteger(data.paix.block)); const gone = (R, u, c) => phHide().some((r) => inRing(...at(R, u, c), r));
  for (const [R, u, c] of [['A', 5, 0], ['A', 5, -2], ['A', 20, 0], ['A', 20, -3], ['B', 9, 0], ['B', 9, -3], ['B', 17.7, -1.7]]) assert.ok(gone(R, u, c), `${R} ${u}, ${c}`);
  for (const [R, u, c] of [['A', 5, -2.9], ['A', 20, -3.6], ['B', 9, -3.6], ['A', 20, -10]]) assert.ok(!gone(R, u, c), `${R} ${u}, ${c} stays`);
});

test('one walks along under the terrace; its walls and the restaurant stop', () => {
  for (const [R, a, b] of [['A', 20.9, 34], ['B', 0.6, 17]]) for (let u = a; u <= b; u += 0.2) {
    const [x, z] = at(R, u, -0.6), y = world.groundAt(x, z, phGround(PH[R], u) + 0.5).y; assert.ok(Math.abs(y - phGround(PH[R], u)) < 0.2, `${R} ${u}: ground ${y.toFixed(2)}`); assert.equal(world.collide(x, z, 0.35, y).hit, false, `${R} ${u} is blocked`);
  }
  for (const [R, u, c] of [['A', 25, -1.75], ['B', 9, -1.75], ['A', 10, -0.3], ['A', 20, -1]]) { const [x, z] = at(R, u, c); assert.equal(world.collide(x, z, 0.35, phGround(PH[R], u) + 0.1).hit, true, `${R} ${u}, ${c} lets one through`); }
  assert.equal(phOpen().length, 7); const c = phCeiling(); assert.ok(c(...at('A', 25, -1)) < PH.A.soffit); assert.ok(c(...at('B', 9, -1)) < PH.B.soffit); assert.equal(c(...at('A', 10, -1)), null); assert.equal(c(...at('B', 9, 1)), null);
});

test('no trolley wire is tied to the open terrace', async () => {
  const r = (await assets.loadJSON('traffic/wires.json')).rosettes;
  for (let i = 0; i < r.length; i += 5) for (const R of ['A', 'B']) { const [u, , c] = PH[R].F.inv([r[i], 0, r[i + 1]]); assert.ok(!(u > PH[R].u0 && u < PH[R].u1 && c > -3.4 && c < 1), `rosette at ${r[i]}, ${r[i + 1]}`); }
});
