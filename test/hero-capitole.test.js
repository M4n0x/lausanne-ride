// The Capitole with the bank and the end of Coop City (w19, report 59): roofs against the 2025 laser survey, budgets, what it replaces, the way under
// the canopy and into the hall. The heights were read from the survey once and written down here ([u, c, height] in the frame of the front); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildCapitole, cpFrame, cpHide, cpCeiling, cpOpen, paveAt, CP } from '../src/world/hero-palud/capitole.js';
import { SCRIPT, canWrite } from '../src/world/hero-palud/capitole-text.js';
import { inRing } from '../src/world/buildings/hide.js';
import { placeList, findPlaces } from '../src/ui/report/places.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), data = await assets.loadJSON('hero-palud/palud.json');
for (const m of ['buildings', 'walls', 'stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const F = cpFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, make = (lod) => buildCapitole(new Builder(), { lod }), M = { near: make('near'), far: make('far') };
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
const LASER = [
  [3, -0.9, 495.35], [3, -2.2, 495.31], [3, -4.5, 495.5], [3, -9, 495.48], [3, -20, 495.68], [3, -27, 495.6], [3, -33, 495.56], [8.7, -0.9, 495.35], [8.7, -2.2, 495.33], [8.7, -4.5, 495.49], [8.7, -9, 496.46], [8.7, -14, 496.57], [8.7, -20, 495.64], [8.7, -27, 495.6],
  [14.4, -0.9, 495.36], [14.4, -2.2, 495.35], [14.4, -4.5, 495.49], [14.4, -9, 495.51], [14.4, -14, 495.48], [14.4, -20, 495.48], [20.1, -0.9, 495.36], [20.1, -2.2, 495.33], [20.1, -4.5, 495.46], [20.1, -9, 495.4], [20.1, -20, 495.43], [20.1, -27, 495.48], [20.1, -33, 495.51],
  [25.8, -0.9, 495.32], [25.8, -2.2, 495.3], [25.8, -4.5, 495.52], [25.8, -20, 495.54], [25.8, -27, 495.59], [25.8, -33, 495.56], [31.5, -0.9, 495.32], [31.5, -2.2, 495.3], [31.5, -4.5, 495.6], [31.5, -9, 494.62], [31.5, -14, 495.58], [31.5, -20, 495.51], [31.5, -27, 495.49], [31.5, -33, 495.46],
  [37.2, -0.9, 495.33], [37.2, -2.2, 495.3], [37.2, -4.5, 495.49], [37.2, -9, 495.48], [37.2, -14, 495.47], [42.9, -0.9, 495.37], [42.9, -2.2, 495.37], [42.9, -4.5, 495.37], [48.6, -0.9, 495.49], [48.6, -2.2, 495.47], [54.3, -0.9, 495.5], [54.3, -2.2, 495.48],
];

test('roofs, canopies, lantern and sunk yard as in the laser survey, near and far', () => {
  for (const lod of ['near', 'far']) for (const [u, c, y] of LASER) { const h = top(M[lod], ...at(u, c)); assert.ok(Math.abs(h - y) < 0.3, `${lod} u ${u}, c ${c}: ${h.toFixed(2)}, measured ${y}`); }
});

test('outline: the canopies end where the survey ends', () => {
  const roof = (u, c) => top(M.near, ...at(u, c)) > 494;
  for (const u of [1, 10, 20, 30, 41]) assert.ok(roof(u, -0.3) && !roof(u, 0.3), `street edge at ${u}`);
  for (const u of [44, 52, 60]) assert.ok(roof(u, -0.75) && !roof(u, -0.15), `edge of the dark canopy at ${u}`);
  assert.ok(roof(61.0, -2) && !roof(61.6, -2), 'upper end'); assert.ok(!roof(-0.6, -1), 'corner at the park');
  for (const [x, z, what] of [[122.6, -480], [140, -455]].map((p) => [...p, 'court'])) assert.ok(top(M.near, x, z) < 494, `${what} at ${x}, ${z}`);
});

test('budgets, finite geometry', () => {
  assert.ok(M.near.triangles > 3000 && M.near.triangles <= 12_000, `near ${M.near.triangles}`); assert.ok(M.far.triangles > 200 && M.far.triangles <= 800, `far ${M.far.triangles}`);
  for (const B of Object.values(M)) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col']) assert.ok(p[a].every(Number.isFinite), a);
  assert.deepEqual(Object.keys(M.far.parts).filter((k) => !['stone', 'paint', 'glass'].includes(k)), [], 'the far model has only what the pool draws');
});

test('the neon script reads from the street: on the green glass, a metre high, bright', () => {
  const p = SCRIPT.flat(), us = p.map((q) => q[0]), ys = p.map((q) => q[1]), P = CP.panel;
  assert.ok(Math.min(...us) > P.u0 + 1 && Math.max(...us) < P.u1 - 1 && Math.min(...ys) > P.y0 && Math.max(...ys) < P.y1, 'on the glass');
  assert.ok(Math.max(...us) - Math.min(...us) > 4 && Math.max(...ys) - Math.min(...ys) > 0.9, 'size'); assert.ok(M.near.parts.neon.pos.length > 900, 'lit tubes');
  assert.ok(canWrite('cinémathèque suisse') && canWrite('Piguet Galland & Cie') && canWrite('IMPORT PARFUMERIE') && canWrite('coop city restaurant'));
});

test('what it replaces: everything under this roof, not the rest of the block', () => {
  assert.ok(Number.isInteger(data.capitole.block));
  const [R, S] = cpHide(), inside = (r, u, c) => inRing(...at(u, c), r);
  for (const [u, c] of [[10, -0.7], [30, -0.7], [30, -20], [3, -30]]) assert.ok(inside(R, u, c), `${u}, ${c}`);
  assert.ok(inside(S, 52, -3.4) && !inside(R, 52, -8) && !inside(S, 52, -8), 'of the upper part only the front'); assert.ok(!inRing(145, -437, R), 'the lower wing at the back stays');
});

test('one rides along under the canopy and into the hall; walls, columns and windows stop', () => {
  const ride = (pts, what) => {
    let y = world.groundAt(...at(...pts[0]), paveAt(pts[0][0]) + 0.4).y;
    for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15); for (let k = 0; k <= n; k++) { const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [x, z] = at(...q), g = world.groundAt(x, z, y + 0.35).y, w = `${what} at u ${q[0].toFixed(1)}, c ${q[1].toFixed(1)}`; assert.ok(Math.abs(g - y) < 0.2, `${w}: from ${y.toFixed(2)} to ${g.toFixed(2)}`); assert.equal(world.collide(x, z, 0.3, g).hit, false, `${w}, ${g.toFixed(2)}: blocked`); y = g; } }
    return y;
  };
  ride([[3, -1.4], [57, -1.4]], 'under the canopy');
  assert.ok(Math.abs(ride([[29, 2], [29, -8.3]], 'into the hall') - paveAt(29)) < 0.1); ride([[41, 1], [41, -5.8]], 'recess at Coop City');
  for (const [u, c, what] of [[...CP.cols[0], 'column'], [...CP.cols[1], 'column'], [29, -9.2, 'back of the hall'], [11, -3, 'door of the flats'], [16, -3, 'pillar'], [22, -3, 'window'], [35.5, -3, 'window'], [41, -6.7, 'doors of Coop City'], [50, -3.6, 'display window']]) assert.ok(world.collide(...at(u, c), 0.3, paveAt(u)).hit, what);
  for (const [u, c] of cpOpen().map(([x, z]) => { const p = F.inv([x, 0, z]); return [p[0], p[2]]; })) assert.ok(c < 1.1 && c > -9.1 && u > -5.1 && u < 47.5);
});

test('camera ceiling under canopy and hall; "Go to" knows the name', async () => {
  const c = cpCeiling(); assert.ok(c(...at(28, -1)) < CP.soffit[0] && c(...at(28, -6)) <= CP.hall.top); assert.equal(c(...at(28, 1)), null); assert.equal(c(...at(10, -10)), null);
  const got = findPlaces(placeList({ quarters: [['Flon', 0, 0]] }), 'capitole'); assert.deepEqual(got.map((p) => p.what), ['Cinema, Avenue du Théâtre']);
  assert.ok(Math.hypot(got[0].x - at(29, 2)[0], got[0].z - at(29, 2)[1]) < 1, `${got[0].x}, ${got[0].z}`);
});
