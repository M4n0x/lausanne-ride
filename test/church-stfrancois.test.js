// Église Saint-François (w19): the model against the laser scan, closed eaves, solid buttresses. Reads public/data and the pipeline's measured points.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { buildStFrancois } from '../src/world/hero-stfrancois/build.js';
import { registerColliders, DATA_FILE } from '../src/world/hero-stfrancois/colliders.js';
import { registerColliders as registerHouses } from '../src/world/buildings/colliders.js';
import { toPlan, toWorld, BUTTRESSES, PIERS, NAVE, CHOIR, TOWER, EAVE, foot } from '../src/world/hero-stfrancois/church-plan.js';

const data = await assets.loadJSON(DATA_FILE);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Triangles of the model as [u, y, v] corners, those without area left out. */
const model = (lod) => {
  const out = [];
  for (const { pos } of Object.values(buildStFrancois(data, { lod, only: ['church'] }).builder.parts)) for (let i = 0; i < pos.n; i += 9) {
    const t = [0, 3, 6].map((k) => { const [u, v] = toPlan(pos.a[i + k], pos.a[i + k + 2]); return [u, pos.a[i + k + 1], v]; });
    if (Math.hypot(...cross(sub(t[1], t[0]), sub(t[2], t[0]))) > 1e-6) out.push(t);
  }
  return out;
};
const T = model('near'), box = T.map((t) => [0, 1, 2].map((k) => [Math.min(t[0][k], t[1][k], t[2][k]), Math.max(t[0][k], t[1][k], t[2][k])]));

/** Is the point within d of the triangle? (plane and edges) */
function within(p, [a, b, c], d) {
  const n = cross(sub(b, a), sub(c, a)), L = Math.hypot(...n), h = dot(sub(p, a), n) / L;
  if (Math.abs(h) > d) return false;
  const q = p.map((v, k) => v - (h * n[k]) / L);
  if ([[a, b], [b, c], [c, a]].every(([s, e]) => dot(cross(sub(e, s), sub(q, s)), n) >= 0)) return true;
  return [[a, b], [b, c], [c, a]].some(([s, e]) => { const g = sub(e, s), t = Math.max(0, Math.min(1, dot(sub(p, s), g) / dot(g, g))); return Math.hypot(...p.map((v, k) => v - s[k] - g[k] * t)) <= d; });
}
test('Saint-François: roofs, walls and buttresses stand within 0.3 m of the laser points', () => {
  const { points } = JSON.parse(fs.readFileSync(new URL('../pipeline/hero-stfrancois/church-laser.json', import.meta.url)));
  for (const [cls, share] of [[6, 0.95], [26, 0.85]]) {   // (the surveyed blocks: 63 % of the roof points, 28 % of the wall points)
    const P = points.filter((p) => p[3] === cls), ok = P.filter(([u, v, y]) => { const p = [u, y, v]; return T.some((t, i) => box[i].every(([lo, hi], k) => p[k] > lo - 0.3 && p[k] < hi + 0.3) && within(p, t, 0.3)); }).length;
    assert.ok(P.length > 250 && ok / P.length >= share, `class ${cls}: ${ok} of ${P.length}`);
  }
});

/** Distance along the ray to the first triangle, or Infinity. */
function ray(o, d) {
  let best = Infinity;
  for (const [a, b, c] of T) {
    const e = sub(b, a), f = sub(c, a), p = cross(d, f), det = dot(e, p);
    if (Math.abs(det) < 1e-9) continue;
    const s = sub(o, a), u = dot(s, p) / det, q = cross(s, e), v = dot(d, q) / det, t = dot(f, q) / det;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && t > 0 && t < best) best = t;
  }
  return best;
}
test('Saint-François: no gap between the walls and the roofs', () => {   // from 0.8 m before the wall, slanting up: boards or wall, not later
  const sides = [];   // [from, to, outward] in plan
  sides.push([[NAVE.u0, NAVE.s], [NAVE.u1, NAVE.s], [0, 1]], [[33, NAVE.n], [NAVE.u0, NAVE.n], [0, -1]], [[NAVE.u0, NAVE.n], [NAVE.u0, NAVE.s], [-1, 0]]);
  for (let i = 0; i < 4; i++) { const [a, b] = [CHOIR.ring[i], CHOIR.ring[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); sides.push([a, b, [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]]); }
  let n = 0;
  for (const [a, b, [nu, nv]] of sides) for (let t = 0.02; t < 1; t += 0.03) for (const up of [0.6, 1.2, 2.5]) {
    const u = a[0] + (b[0] - a[0]) * t + nu * 0.8, v = a[1] + (b[1] - a[1]) * t + nv * 0.8, L = Math.hypot(1, up), y = EAVE - 0.75 - up * 0.45;
    const d = ray([u, y, v], [-nu / L, up / L, -nv / L]); n++;
    assert.ok(d / L < 0.85, `one sees into the roof at u ${u.toFixed(1)}, v ${v.toFixed(1)}: ${d.toFixed(2)} m`);
  }
  assert.ok(n > 500);
});

test('Saint-François: every buttress on the ground and every pier stops the bike where it stands, the square stays free', async () => {
  const hf = await Heightfield.load(), world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf, config: {} }); await registerHouses(world, { assets });
  const D = { w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1] };
  const fronts = BUTTRESSES.filter((b) => b.prof[0][1] < 505 && !(b.n === 's' && b.at < 8)).map((b) => { const [u0, v0, u1, v1] = foot(b), d = D[b.n]; return [(u0 + u1) / 2 + (d[0] * (u1 - u0)) / 2, (v0 + v1) / 2 + (d[1] * (v1 - v0)) / 2, d]; });
  for (const u of PIERS.u) fronts.push([u, PIERS.v1 + 0.6, [0, 1]]);
  CHOIR.ring.forEach(([u, v]) => { const a = u - CHOIR.c[0], b = v - CHOIR.c[1], r = Math.hypot(a, b); fronts.push([u + (a / r) * 1.55, v + (b / r) * 1.55, [a / r, b / r]]); });
  assert.ok(fronts.length >= 20);
  for (const [u, v, d] of fronts) {
    const inside = toWorld(u - d[0] * 0.25, v - d[1] * 0.25), before = toWorld(u + d[0] * 0.5, v + d[1] * 0.5), y = hf.getHeight(...before);
    assert.ok(world.insideSolid(...inside, y + 0.5), `u ${u.toFixed(1)}, v ${v.toFixed(1)}: the bike rides into the stone`);
    assert.ok(!world.insideSolid(...before, y + 0.5), `u ${u.toFixed(1)}, v ${v.toFixed(1)}: blocked before the stone`);
  }
});

test('Saint-François: four turrets, a dial on the north face, and no heavier from afar than the surveyed blocks were', () => {
  for (const [u, v] of TOWER.turrets) { const top = Math.max(...T.flat().filter((p) => Math.hypot(p[0] - u, p[2] - v) < 0.6).map((p) => p[1])); assert.ok(top > 535.8 && top < 536.6, `turret ${top}`); }
  assert.ok(T.some((t) => t.every((p) => p[2] < -15.5 && p[2] > -15.8 && Math.abs(p[1] - 517.55) < 1.5 && Math.abs(p[0] - 40.45) < 1.5)), 'clock');
  const far = buildStFrancois(data, { lod: 'far', only: ['church'] }).stats.church, near = T.length;
  assert.ok(far <= 2132 && near < 26000, `${near} near, ${far} far`);
});

test('Place Saint-François: one field of setts from the houses in the north round the tower and the choir', async () => {
  const zlib = await import('node:zlib'), b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/roads/areas.bin.gz', import.meta.url)));
  const n = b.readInt32LE(0), [mat, nv, nt] = [0, 1, 2].map((k) => b.readInt32LE(4 + 4 * k)), o = 4 + 12 * n; assert.equal(mat, 0, 'setts first');
  const P = (i) => [b.readInt16LE(o + 4 * i) / 20, b.readInt16LE(o + 4 * i + 2) / 20], tri = (i) => [0, 1, 2].map((k) => P(b.readUInt32LE(o + 4 * nv + 12 * i + 4 * k)));
  const near = Array.from({ length: nt }, (_, i) => tri(i)).filter((t) => t[0][0] > -100 && t[0][0] < 5 && t[0][1] > -660 && t[0][1] < -598);
  const paved = (x, z) => near.some(([a, c, d]) => { const s = (p, q) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]), k = [s(a, c), s(c, d), s(d, a)]; return k.every((v) => v >= -1e-6) || k.every((v) => v <= 1e-6); });
  for (const [x, z] of [[-60, -640], [-45, -634], [-32, -636], [-20, -632], [-20, -622], [-12, -612], [-10, -604], [-23, -617.5]]) assert.ok(paved(x, z), `no setts at ${x}, ${z}`);
});
