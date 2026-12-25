// hero-ouchy: Château d'Ouchy, Place de la Navigation clock-tower building, Beau-Rivage Palace, Hôtel d'Angleterre,
// Maison Panchaud. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, DATA_FILE, pavilionRing } from '../src/world/hero-ouchy/colliders.js';
import { buildBuilding, decodeBuilding } from '../src/world/hero-ouchy/build.js';
import { wallsOf } from '../src/world/hero-ouchy/avenue.js';
import { PLAN, wallOf } from '../src/world/hero-ouchy/port.js';
import { subtractRects } from '../src/world/hero-ouchy/geom.js';
import { patternPixels } from '../src/world/hero-ouchy/materials.js';

const data = await assets.loadJSON(DATA_FILE);
for (const b of data.buildings) decodeBuilding(b);
const byKey = Object.fromEntries(data.buildings.map((b) => [b.key, b]));

test('ouchy.json: every building, ids / parts to hide, features near the real buildings', () => {
  assert.deepEqual(byKey.chateau.ids, [2692]);
  assert.deepEqual(byKey.navigation.ids, [2656]);
  assert.deepEqual(byKey.beaurivage.ids, [2610, 3272]); // with the shelter beside it, which the model draws too
  assert.deepEqual(byKey.panchaud.ids, [2652]);
  assert.deepEqual(byKey.annex.ids, [2659]);
  // Place du Port: the row draws itself (port.js); it hides the corner block and two parts of the hotel's block
  assert.equal(byKey.port.model, 'port');
  assert.equal(byKey.port.ids.length, 1);
  assert.equal(byKey.port.parts.length, 2);
  for (const p of byKey.port.parts) assert.equal(p.id, byKey.angleterre.parts[0].id, 'same block as the Angleterre');
  // the Angleterre is part of the merged block 2667: partial hide with a ring around its centroid only
  const ang = byKey.angleterre;
  assert.deepEqual(ang.ids, []);
  assert.equal(ang.parts.length, 1);
  assert.equal(ang.parts[0].id, 2667);
  assert.ok(Math.hypot(ang.center[0] + 449, ang.center[1] - 761) < 10, 'Angleterre centre');
  assert.ok(ang.windows.length > 40 && ang.dormers.length > 6 && ang.balconies.length === 1);
  const br = byKey.beaurivage;
  assert.ok(Math.hypot(br.center[0] + 297, br.center[1] - 697) < 15, 'Beau-Rivage centre');
  assert.ok(br.windows.length > 300 && br.domes.length === 1 && br.dormers.length > 20);
  assert.ok(br.planes.some((p) => p.kind === 'slate'), 'slate mansards');
  const c = byKey.chateau;
  assert.ok(Math.hypot(c.center[0] + 515, c.center[1] - 824) < 15, 'château centre');
  assert.ok(c.windows.length > 80 && c.dormers.length > 10 && c.turrets.length === 4 && c.ivy.length >= 1);
  assert.ok(byKey.navigation.spire && byKey.navigation.spire.pts.length === 4, 'clock tower spire');
  for (const b of data.buildings) {
    for (const w of b.windows) assert.ok(w[0] >= 0 && w[0] < b.facets.length, 'window facet');
    for (const d of b.dormers) assert.ok(d[5] >= 0 && d[5] < b.planes.length, 'dormer plane');
    // facet normals are stored precisely enough for ~1 km coordinates (rounding moved windows off their holes)
    for (const f of b.facets) assert.ok(Math.abs(Math.hypot(f.n[0], f.n[1]) - 1) < 1e-5);
  }
});

test('the four houses of the Navigation block are told apart by where their walls stand, not by numbers that move with every build (report 74)', () => {
  const b = byKey.navigation, { at, off } = wallsOf(b), n = Object.values(at);
  assert.equal(new Set(n).size, n.length, 'a wall of its own for each');
  assert.ok(off < 2.5, `the worst of them is ${off.toFixed(1)} m off`);
  // the Aulac's front ends where the White Horse begins: no cornice over the lower house
  const f = b.facets[at.front], h = b.facets[at.horse];
  assert.ok(f.y[1] > 394 && f.u[1] - f.u[0] < 50 && Math.abs(f.n[0] - 1) < 0.01 && h.n[0] > 0.99, 'front on the avenue');
  const shuffled = { ...b, facets: [...b.facets].reverse() }, again = wallsOf(shuffled).at;
  for (const k of Object.keys(at)) assert.equal(shuffled.facets[again[k]], b.facets[at[k]], k);
});

test('geometry: budgets per building (near 3k–150k, far ≤ 20k triangles, ≤ 4 materials), whole layer near ≤ 345k', () => {
  let total = 0;
  for (const b of data.buildings) {
    const t0 = performance.now();
    const near = buildBuilding(b, 'near'), far = buildBuilding(b, 'far');
    const ms = performance.now() - t0;
    assert.ok(near.triangles > 3000 && near.triangles <= 150000, `${b.key} near ${near.triangles}`);
    assert.ok(far.triangles <= 20000 && far.triangles < near.triangles / 4, `${b.key} far ${far.triangles}`);
    total += near.triangles;
    assert.ok(Object.keys(near.parts).length <= 4 && Object.keys(far.parts).length <= 4);
    for (const B of [near, far]) for (const p of Object.values(B.parts)) {
      assert.equal(p.pos.length / 3, p.uv.length / 2);
      assert.equal(p.pos.length, p.col.length);
      assert.ok(p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite) && p.uv.every(Number.isFinite), `${b.key} finite`);
    }
    assert.ok(ms < 1500, `${b.key} build ${ms} ms`);
  }
  assert.ok(total <= 345000, `layer near ${total}`);
});

test('data: compact and small', async () => {
  const fs = await import('node:fs');
  const bytes = fs.statSync(new URL('../public/data/hero-ouchy/ouchy.json', import.meta.url)).size;
  assert.ok(bytes < 440 * 1024, `ouchy.json ${bytes} B`);
  for (const b of data.buildings) assert.ok(b.pos instanceof Int16Array && b.pos.length === b.tri.length * 3, `${b.key} pos`);
});

test('window cutting: polygon minus rectangles keeps the right area', () => {
  const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
  const tri = [[0, 0], [10, 0], [10, 10]];
  const pieces = subtractRects(tri, [[2, 4, 3, 6], [6, 8, 1, 2]]);
  assert.ok(Math.abs(pieces.reduce((s, p) => s + area(p), 0) - 47.5) < 1e-9);
  // openings that share an edge, or end on a corner of the wall, lose nothing (a corner on the cut went missing: a slit in the wall, w19)
  const wall = [[0, 0], [8, 0], [8, 9], [0, 9]], openings = [[0.35, 3.85, 1.35, 3.35], [0.775, 1.625, 4.05, 5.25], [0.35, 1.2, 6, 7], [0, 0.35, 6, 7], [7.65, 8, 8, 9]];
  const left = subtractRects(wall, openings).reduce((s, p) => s + area(p), 0), want = 72 - openings.reduce((s, r) => s + (r[1] - r[0]) * (r[3] - r[2]), 0);
  assert.ok(Math.abs(left - want) < 1e-9, `${left} of ${want} m2`);
  const cut = subtractRects([[0, 0], [2, 2], [4, 0], [2, -2]], [[2, 5, -3, 3]]).reduce((s, p) => s + Math.abs(area(p)), 0);
  assert.ok(Math.abs(cut - 4) < 1e-9, `half a diamond: ${cut} of 4 m2`);
});

test('tile patterns: one texel per tile, every pattern filled', () => {
  const px = patternPixels();
  assert.equal(px.length % (64 * 128 * 4), 0);
  for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) assert.fail('alpha');
});

test('colliders: the west veranda and the Beau-Rivage are solid, the quay and the park stay free', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld();
  const r = await registerColliders(world, { assets, heightfield: hf });
  assert.equal(r.colliders, 4);
  // Beau-Rivage (no generic footprint collider): Palace wing, 1861 wing and rotunda are solid; the park south of it,
  // the quay and the Chemin de Beau-Rivage north of it are free
  for (const [x, z] of [[-350, 700], [-260, 682], [-302, 715]]) assert.ok(world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `solid ${x},${z}`);
  for (const [x, z] of [[-300, 760], [-300, 800], [-300, 655]]) assert.ok(!world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `free ${x},${z}`);
  const pv = byKey.chateau.pavilions[0];
  const cx = pv.poly.reduce((a, p) => a + p[0], 0) / 4, cz = pv.poly.reduce((a, p) => a + p[1], 0) / 4;
  assert.ok(world.insideSolid(cx, cz, hf.getHeight(cx, cz)), 'veranda solid');
  const ring = pavilionRing(pv);
  assert.equal(ring.length, 8);
  // 6 m out from the veranda (lawn / promenade) is free
  assert.ok(!world.insideSolid(cx - 7, cz - 2, hf.getHeight(cx - 7, cz - 2)));
});

// ---- the row at the Place du Port (w19, report 61: "building seems half cut")
const portTris = (lod) => Object.values(buildBuilding(byKey.port, lod).parts).flatMap(({ pos: P }) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9)));
function topOf(T, x, z) {
  let best = -Infinity;
  for (const P of T) {
    const x1 = P[0] - x, z1 = P[2] - z, x2 = P[3] - x, z2 = P[5] - z, x3 = P[6] - x, z3 = P[8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    best = Math.max(best, (a * P[1] + b * P[4] + c * P[7]) / (a + b + c));
  }
  return best;
}
test('Place du Port: roofs of the seven houses and the veranda lie on the laser of 2025 (0.3 m)', () => {
  const laser = [[-503.4, 761.5, 382.98], [-501, 761, 384.48], [-493.5, 761.5, 384.95], [-497.5, 771.5, 385.39], [-500.2, 774.5, 382.63], [-491.5, 774.8, 388.91], [-491.5, 768.5, 387.85], [-487, 775.5, 383.25],
    [-487.2, 770.2, 383.91], [-483.5, 772.5, 388.0], [-479, 770.5, 390.76], [-477.8, 777.2, 389.02], [-485, 762.5, 388.23], [-481, 763, 388.28], [-472, 770.9, 387.03], [-471.6, 775.2, 386.46], [-466.9, 772.6, 386.49],
    [-463.5, 772.4, 384.46], [-474, 765.5, 386.32], [-466, 776.5, 377.47], [-470.5, 779, 377.47]];
  const T = portTris('near');
  for (const [x, z, y] of laser) assert.ok(Math.abs(topOf(T, x, z) - y) < 0.3, `(${x}, ${z}): ${topOf(T, x, z).toFixed(2)}, laser ${y}`);
});
test('Place du Port: every front stands on the pavement, no wall ends in the air', async () => {
  const hf = await Heightfield.load();
  for (const lod of ['near', 'far']) {
    const T = portTris(lod);
    for (const k of ['avenue', 'corner', 'a', 'b', 'c', 'hotel', 'hotelW', 'hotelN', 'resto', 'crepe']) {
      const w = wallOf(...PLAN[k]);
      for (let u = 0.1; u < w.L; u += 0.25) { // some piece of the front reaches below the ground here
        const [x, , z] = w.P(u, 0, 0), y = hf.getHeight(...((p) => [p[0], p[2]])(w.P(u, 0, 0.5)));
        const low = Math.min(...T.map((P) => { const f = [0, 3, 6].map((i) => [(P[i] - x) * w.nx + (P[i + 2] - z) * w.nz, (P[i] - x) * w.tx + (P[i + 2] - z) * w.tz, P[i + 1]]); return f.every((q) => Math.abs(q[0]) < 0.4) && Math.min(...f.map((q) => q[1])) < 0.02 && Math.max(...f.map((q) => q[1])) > -0.02 ? Math.min(...f.map((q) => q[2])) : Infinity; }));
        assert.ok(low < y + 0.02, `${lod} ${k} at ${u.toFixed(1)}: ${(low - y).toFixed(2)} m over the ground`);
      }
    }
  }
});
test('Place du Port: the veranda and the outside stair are solid, the pavement before them is free', async () => {
  const hf = await Heightfield.load(), world = new CollisionWorld();
  await registerColliders(world, { assets, heightfield: hf });
  for (const [x, z] of [[-468, 778.5], [-461, 776.5], [-500.4, 774.5]]) assert.ok(world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `solid ${x}, ${z}`);
  for (const [x, z] of [[-468, 782.5], [-461, 781], [-502.5, 774.5], [-478, 781]]) assert.ok(!world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `free ${x}, ${z}`);
});
