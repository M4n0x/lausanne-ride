// hero-ouchy: Château d'Ouchy, Place de la Navigation clock-tower building, Beau-Rivage Palace, Hôtel d'Angleterre,
// Maison Panchaud. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, DATA_FILE, pavilionRing } from '../src/world/hero-ouchy/colliders.js';
import { buildBuilding, decodeBuilding } from '../src/world/hero-ouchy/build.js';
import { subtractRects } from '../src/world/hero-ouchy/geom.js';
import { patternPixels } from '../src/world/hero-ouchy/materials.js';

const data = await assets.loadJSON(DATA_FILE);
for (const b of data.buildings) decodeBuilding(b);
const byKey = Object.fromEntries(data.buildings.map((b) => [b.key, b]));

test('ouchy.json: every building, ids / parts to hide, features near the real buildings', () => {
  assert.deepEqual(byKey.chateau.ids, [2692]);
  assert.deepEqual(byKey.navigation.ids, [2656]);
  assert.deepEqual(byKey.beaurivage.ids, [2610]);
  assert.deepEqual(byKey.panchaud.ids, [2652]);
  assert.deepEqual(byKey.corner.ids, [2670]);
  assert.deepEqual(byKey.annex.ids, [2659]);
  // Place du Port: the rest of 2667 east (west of the Angleterre) and the quay house of 2667 west, partial hides
  for (const k of ['creperie', 'portw']) {
    assert.deepEqual(byKey[k].ids, []);
    assert.equal(byKey[k].parts.length, 1);
    assert.equal(byKey[k].parts[0].id, 2667);
    assert.ok(byKey[k].windows.length > 10, `${k} windows`);
  }
  assert.ok(byKey.portw.parts[0].ring.every((v, i) => i % 2 === 0 || v >= 756.9), 'back block of 2667 west stays generic');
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
  assert.equal(r.colliders, 2);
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
