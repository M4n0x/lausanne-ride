// Piscine de Montchoisi and the water of the open-air pools (w24): the model against the laser survey of 2025, budgets, the ride round the basins, nobody on the water, pools level with their rims.
// The heights were read from the survey once and written down here ([u, c, height] in the frame of the model); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld, pointInRing } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { flattenFar } from '../src/world/hero-palud/index.js';
import { buildMontchoisi } from '../src/world/hero-palud/montchoisi.js';
import { MO, moFrame, deckY, depthAt } from '../src/world/hero-palud/montchoisi-plan.js';
import { poolArrays, ears, BELOW, UP } from '../src/world/water/pools.js';
import { POOLS } from '../src/world/water/pools-plan.js';
import { BUSHES, parseBushes, parseHedges } from '../src/world/grass/format.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), F = moFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
for (const m of ['buildings', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const make = (lod) => { const B = new Builder(); buildMontchoisi(B, { lod }); return B; }, near = make('near'), far = flattenFar(make('far'));
/** Highest triangle over (x, z), below `max`. */
function top(P, x, z, max = 999) {
  let best = -Infinity;
  for (let i = 0; i < P.length; i += 9) {
    const x1 = P[i] - x, z1 = P[i + 2] - z, x2 = P[i + 3] - x, z2 = P[i + 5] - z, x3 = P[i + 6] - x, z3 = P[i + 8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    const y = (a * P[i + 1] + b * P[i + 4] + c * P[i + 7]) / (a + b + c); if (y > best && y <= max) best = y;
  }
  return best;
}
const all = Object.values(near.parts).flatMap((p) => p.pos), farAll = Object.values(far.parts).flatMap((p) => p.pos);

test('Montchoisi: budgets, finite numbers', () => {
  assert.ok(near.triangles > 8000 && near.triangles <= 25_000, `near ${near.triangles}`); assert.ok(far.triangles <= 1500, `far ${far.triangles}`);
  assert.ok(Object.keys(near.parts).length <= 6); for (const P of [all, farAll]) assert.ok(P.every(Number.isFinite));
});

test('Montchoisi: roofs and decks lie where the laser of 2025 has them', () => {
  const L = [[10, -5, 428.31], [26, -1, 428.4], [46, -9.3, 428.22], [62, -5, 428.31], [0, -17, 422.25], [-4, -8, 423.2], [-8.7, -7, 419.88], [47, -15, 422.1], [70, -8, 427.6], [73, 3, 424.58], [70, 25, 422.0], [74.5, 40, 421.78],
    [20, 3.4, 417.31], [50, 3.4, 417.43], [5, 40, 417.38], [51, 33.5, 417.53], [-6, 20, 417.63], [65.5, 15, 417.78], [30, 26, 417.36]];
  for (const [u, c, y] of L) { const t = top(all, ...at(u, c)); assert.ok(Math.abs(t - y) < 0.1, `(${u}, ${c}) drawn at ${t.toFixed(2)}, measured ${y}`); }
  for (const [u, c, y] of L.slice(0, 10)) assert.ok(Math.abs(top(farAll, ...at(u, c)) - y) < 0.2, `far (${u}, ${c})`);
});

test('Montchoisi: the deck carries where it is drawn, over the ground; the ground stays under the water', () => {
  for (const [u, c] of [[-6, 20], [5, 40], [20, 3.4], [40, 26.2], [61.5, 10], [65.5, 30], [22, 40], [-6, 45], [61.8, 47]]) {
    const [x, z] = at(u, c), g = world.groundAt(x, z, deckY(u, c) + 0.3).y; assert.ok(Math.abs(g - deckY(u, c)) < 0.03, `stands at ${g.toFixed(2)} on (${u}, ${c})`); assert.ok(Math.abs(top(all, x, z, g + 0.2) - g) < 0.05, `drawn elsewhere at (${u}, ${c})`); assert.ok(hf.getHeight(x, z) < g - 0.03, `ground through the deck at (${u}, ${c})`);
  }
  for (const { at: [a, b, c, d] } of Object.values(MO.basins)) for (let u = a + 0.2; u < b; u += 1) for (let v = c + 0.2; v < d; v += 1) assert.ok(hf.getHeight(...at(u, v)) < MO.water - 0.05, `ground over the water at (${u}, ${v})`);
  assert.ok(depthAt(MO.basins.big, 12) < 1.7 && depthAt(MO.basins.big, 50) > 5 && depthAt(MO.basins.small, 4) < 1.1);
});

/** Rides along [u, c] points; the first obstacle or step over 0.35 m stops. */
function ride(pts) {
  let y = deckY(...pts[0]); for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15);
    for (let k = 0; k <= n; k++) { const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [x, z] = at(...q), g = world.groundAt(x, z, y + 0.35).y; if (world.collide(x, z, 0.3, g).hit || Math.abs(g - y) > 0.35) return q; y = g; } }
  return null;
}
test('Montchoisi: one rides from the lawn through the gates round both basins, and never on to the water', () => {
  assert.equal(ride([[-12, 38], [-6, 38], [-6, 27.9], [-1.35, 27.9], [-1.35, 26.6], [62, 26.6], [62, 28.1], [65, 28.1], [65, 3.4], [61.9, 3.4], [-1.5, 3.3], [-6, 3.3], [-6, 27.9]]), null);
  assert.equal(ride([[-1.35, 26.9], [-1.35, 30], [0, 34], [10, 38.8], [61.9, 39], [61.9, 27.9]]), null, 'the sun deck');
  for (const p of [[[20, 26.6], [20, 20]], [[30, 3.4], [30, 9]], [[62, 15], [55, 15]], [[-6, 15], [3, 15]], [[5, 26.6], [5, 20]], [[9.75, 26.6], [9.75, 20]]]) assert.ok(ride(p), `on to the water at ${p[1]}`);
});

test('pools: every sheet of water lies 0.1 m under its rim, faces up and covers its outline; the coping stands on the rim', () => {
  const { water: W, stone: S } = poolArrays(), area = (R) => Math.abs(R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  assert.ok(POOLS.length >= 12); let sum = 0; for (let i = 0; i < W.pos.length; i += 9) { const P = W.pos.slice(i, i + 9), a = ((P[5] - P[2]) * (P[6] - P[0]) - (P[3] - P[0]) * (P[8] - P[2])) / 2; assert.ok(a > 0, 'a triangle faces down'); sum += a; }
  const want = POOLS.reduce((s, p) => s + area(p.ring), 0) + Object.values(MO.basins).reduce((s, { at: [a, b, c, d] }) => s + (b - a) * (d - c), 0); assert.ok(Math.abs(sum - want) < 0.5, `${sum} of ${want} m2`);
  for (const p of POOLS) { const x = p.ring.reduce((s, q) => s + q[0], 0) / p.ring.length, z = p.ring.reduce((s, q) => s + q[1], 0) / p.ring.length; assert.ok(Math.abs(top(W.pos, x, z) - (p.rim - BELOW)) < 0.01, `pool ${p.id}`); assert.ok(ears(p.ring).length >= p.ring.length - 3); assert.ok(hf.getHeight(x, z) < p.rim - BELOW, `ground over pool ${p.id}`); }
  assert.ok(S.pos.length / 9 < 1500); for (let i = 1; i < S.pos.length; i += 3) assert.ok(POOLS.some((p) => S.pos[i] <= p.rim + UP + 1e-6 && S.pos[i] > p.rim - 0.6));
});

test('pools: the ground stays under the water right up to the edge', () => {
  for (const { id, rim, ring } of POOLS) {
    const r = ring.flat(), xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]); let over = -Infinity;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.2) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.2) if (pointInRing(x, z, r)) over = Math.max(over, hf.getHeight(x, z) - (rim - BELOW));
    assert.ok(over < -0.03, `pool ${id}: ground ${over.toFixed(2)} m over the water`);
  }
});

test('pools: no tree, bush or hedge grows out of the water', () => {
  const gz = (p) => { const b = gunzipSync(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, mid = (s) => [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2];
  const t = parseTrees(gz(TREES_FILE)), plants = [...(t.trees ?? t)].map((q) => [q.x, q.z]).concat([...parseBushes(new Uint8Array(gz(BUSHES))), ...parseHedges(new Uint8Array(gz('grass/hedges.bin.gz')))].map(mid));
  assert.ok(plants.length > 50000);
  assert.deepEqual(plants.filter(([x, z]) => POOLS.some((p) => pointInRing(x, z, p.ring.flat()))), []);
});
