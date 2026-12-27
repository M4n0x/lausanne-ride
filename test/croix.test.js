// Temple de la Croix-d'Ouchy (w19, src/world/hero-palud/croix.js, report 135): the whole church stands where the laser survey of 2025 has it. The numbers were read from the survey once.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildCroix, coFrame, coHide, coColliders } from '../src/world/hero-palud/croix.js';
import { triangleInRings } from '../src/world/buildings/hide.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';

const F = coFrame(), hf = await Heightfield.load(), data = await assets.loadJSON('hero-palud/palud.json');
const build = (lod) => { const B = new Builder(); buildCroix(B, { lod, ground: (x, z) => hf.getHeight(x, z) }); return B; }, near = build('near'), far = build('far');
const tris = (B, only) => Object.entries(B.parts).filter(([m]) => !only || only.includes(m)).flatMap(([, { pos: P }]) => Array.from({ length: P.length / 9 }, (_, i) => [0, 3, 6].map((k) => F.inv(P.slice(9 * i + k, 9 * i + k + 3)))));
/** Highest face over (u, c). */
function top(T, u, c) {
  let best = -Infinity;
  for (const [p, q, r] of T) { const d = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]); if (Math.abs(d) < 1e-9) continue; const a = ((q[2] - r[2]) * (u - r[0]) + (r[0] - q[0]) * (c - r[2])) / d, b = ((r[2] - p[2]) * (u - r[0]) + (p[0] - r[0]) * (c - r[2])) / d; if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) best = Math.max(best, a * p[1] + b * q[1] + (1 - a - b) * r[1]); }
  return best;
}
const NEAR = tris(near), FAR = tris(far);

test("Croix-d'Ouchy: roofs, ledges and tower have the measured heights, near and from afar", () => {
  // [u, c, height]: nave (ridge, half way, eaves), transept (ridge, both ends), choir, hall (ridge, eaves), attic, porch, side porches, eaves and slope of the tower
  const M = [[0.3, -11, 424.0], [-3.85, -11, 422.33], [4.15, -11, 422.29], [-7.3, -11, 420.95], [7.3, -11, 420.96], [-10.9, -26, 424.2], [10.9, -26, 424.25], [-10.9, -20.8, 422.1], [0.3, -30, 424.15],
    [0.1, -36, 422.54], [-3.9, -36, 420.86], [4.1, -36, 420.95], [6.3, -36, 420.05], [-4.9, 1.2, 425.35], [4.6, 1.2, 425.35], [6.1, 2.6, 422.0], [0, 4, 418.75], [-2.6, 4, 418.35], [-8.5, -20.1, 417.15], [8.6, -20.1, 417.1], [2.5, -0.2, 435.2], [0.9, -0.2, 435.95]];
  for (const [u, c, y] of M) for (const [T, what] of [[NEAR, 'near'], [FAR, 'far']]) assert.ok(Math.abs(top(T, u, c) - y) <= 0.3, `${what} at ${u}, ${c}: ${top(T, u, c).toFixed(2)}, measured ${y}`);
});

test("Croix-d'Ouchy: the tower rises in the middle of the front, its steps as wide as measured", () => {
  const P = NEAR.flat(), at = (y0, y1) => P.filter((p) => p[1] > y0 && p[1] < y1), span = (q, k) => [Math.min(...q.map((p) => p[k])), Math.max(...q.map((p) => p[k]))];
  for (const [y0, y1, u, c] of [[430.65, 433.9, [-1.65, 1.65], [-2.0, 1.45]], [429.05, 429.25, [-2.2, 2.2], [-2.4, 2.06]], [435.0, 435.12, [-2.75, 2.75], [-2.92, 2.54]]]) { const q = at(y0, y1), U = span(q, 0), C = span(q, 2); for (const [a, b] of [[U[0], u[0]], [U[1], u[1]], [C[0], c[0]], [C[1], c[1]]]) assert.ok(Math.abs(a - b) <= 0.3, `${y0}: ${a.toFixed(2)}, measured ${b}`); }
  assert.ok(Math.abs(Math.max(...P.map((p) => p[1])) - 438.6) < 0.15);
});

test("Croix-d'Ouchy: walls stand on the measured lines and reach into the ground", () => {
  const W = tris(near, ['stone']), has = (k, v, box) => W.some((t) => t.every((p) => Math.abs(p[k] - v) <= 0.3) && t.some((p) => p[1] > 414.6) && t.every((p) => p[1] < 422) && t.every((p) => p[2] >= box[0] - 0.4 && p[2] <= box[1] + 0.4));
  for (const [k, v, box] of [[2, 2.05, [1.9, 2.4]], [0, -7.0, [-21, -3]], [0, 7.0, [-21, -3]], [0, -10.25, [-31, -21]], [0, 10.35, [-31, -21]], [2, -21.05, [-21.3, -20.9]], [2, -30.6, [-30.9, -30.3]]]) assert.ok(has(k, v, box), `no wall at ${'u c'[k]} = ${v}`);
  const foot = Math.min(...NEAR.flat().map((p) => p[1])); for (const [u, c] of [[-6, 2.05], [6, 2.05], [-7, -15], [7, -15], [-10, -26], [10, -26], [0, -42]]) { const p = F(u, 0, c); assert.ok(hf.getHeight(p[0], p[2]) > foot, `hangs over the ground at ${u}, ${c}`); }
});

test("Croix-d'Ouchy: nothing of the surveyed church is left in the new one, and the model is light", async () => {
  const id = data.croixouchy.block, T = (await lod2ById([id])).get(id), ring = [coHide()];
  assert.ok(T.length > 50); assert.equal(T.filter((t) => !triangleInRings(...t.v[0], ...t.v[1], ...t.v[2], ring)).length, 0);
  assert.ok(near.triangles <= 12000 && far.triangles <= 1500, `${near.triangles} near, ${far.triangles} far`);
  assert.ok([...NEAR, ...FAR].flat(2).every(Number.isFinite));
});

test("Croix-d'Ouchy: porch, side porches and hall stop the bike, no way is closed", async () => {
  const world = new CollisionWorld(hf); for (const m of ['buildings', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
  const hit = (u, c, r = 0.3) => { const p = F(u, 0, c); return world.collide(p[0], p[2], r, hf.getHeight(p[0], p[2])).hit; };
  for (const [u, c] of [[-1.8, 3.8], [1.8, 3.8], [-9.5, -19.2], [9.5, -19.2], [0, -42.6], [-7.3, -12], [7.3, -12]]) assert.ok(hit(u, c), `open at ${u}, ${c}`);
  for (const [u, c] of [[0, 6], [-9, -10], [9, -10], [-12.5, -26], [-12, 0]]) assert.equal(hit(u, c), false, `closed at ${u}, ${c}`);
  const roads = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url))), S = coColliders().solids.map((s) => s.ring);
  for (const w of roads.ways) for (let i = 0; i + 3 < w.pts.length; i += 2) { const [a, b, c, d] = w.pts.slice(i, i + 4); if (Math.min(a, c) > -290 || Math.max(a, c) < -375 || Math.min(b, d) > 360 || Math.max(b, d) < 290) continue; const n = Math.ceil(Math.hypot(c - a, d - b) / 0.3); for (let k = 0; k <= n; k++) { const x = a + ((c - a) * k) / n, z = b + ((d - b) * k) / n; for (const r of S) { let inside = false; for (let i2 = 0, j = r.length - 1; i2 < r.length; j = i2++) if ((r[i2][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i2][0]) * (z - r[i2][1])) / (r[j][1] - r[i2][1]) + r[i2][0]) inside = !inside; assert.ok(!inside, `way ${w.id} runs into the church at ${x.toFixed(1)}, ${z.toFixed(1)}`); } } }
});
