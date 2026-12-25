// Building replacement (ARCHITECTURE §5.6): ctx.hiddenBuildings + 'buildings:hidden' drop a building's render
// geometry (walls, roof, details, shadow proxies / casters), never its colliders. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import assets from '../src/core/assets.js';
import { Events } from '../src/core/events.js';
import { CONFIG } from '../src/core/config.js';
import buildingsLayer from '../src/world/buildings/index.js';
import { parseDetails } from '../src/world/buildings/details.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';

function makeCtx(hidden) {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 20000);
  camera.position.set(0, 600, 0);
  camera.updateMatrixWorld(true);
  const ctx = {
    THREE, assets, scene: new THREE.Scene(), camera, config: CONFIG, quality: { shadows: true },
    events: new Events(), state: 'loading', progress() {},
  };
  if (hidden) ctx.hiddenBuildings = new Set(hidden);
  return ctx;
}

const tris = (L, key) => L.groups.reduce((s, g) => s + g[key].index.count / 3, 0);
/** Triangles of a building in a group: its mesh run and the run of its roof parts (roofs.js). */
const trisOf = (g, id) => {
  const out = [];
  for (let r = 0; r < g.bld.length; r += 3) if (g.bld[r] === id) for (let t = g.bld[r + 1]; t < g.bld[r + 1] + g.bld[r + 2]; t++) out.push(t);
  return out;
};
const groupOf = (L, id) => L.groups.find((g) => g.ids.has(id));

test('buildings: every footprint id with a mesh is one contiguous triangle run per chunk, plus one of roof parts', async () => {
  const L = await buildingsLayer.load(makeCtx());
  const fpIds = new Set(parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)).map((r) => r.id));
  let withMesh = 0;
  for (const g of L.groups) {
    let t = 0;
    for (let r = 0; r < g.bld.length; r += 3) { assert.ok(g.bld[r + 1] >= t, 'runs sorted, no overlap'); t = g.bld[r + 1] + g.bld[r + 2]; }
    assert.equal(t, g.src.areas.length, 'runs cover the group');
    for (const id of g.ids) if (fpIds.has(id)) withMesh++;
  }
  assert.ok(withMesh > 2000, `footprint ids with a mesh: ${withMesh}`);
  L.dispose();
});

test('buildings: hiddenBuildings at build time and on the buildings:hidden event drop the render geometry', async () => {
  const base = await buildingsLayer.load(makeCtx());
  // two big buildings from different groups
  const runs = [];
  for (const g of base.groups) for (const id of g.ids) runs.push({ g, id, n: trisOf(g, id).length });
  runs.sort((a, b) => b.n - a.n);
  const a = runs[0], b = runs.find((r) => r.g !== a.g);
  const fullBase = tris(base, 'full');

  // build time
  const L1 = await buildingsLayer.load(makeCtx([a.id]));
  assert.equal(tris(L1, 'full'), fullBase - a.n);
  assert.ok(tris(L1, 'shadow') < tris(base, 'shadow'));
  assert.ok(tris(L1, 'far') < tris(base, 'far'));
  assert.deepEqual(L1.stats.hidden, { buildings: 1, triangles: a.n, partTriangles: 0 });
  // the hidden building's triangles are really gone (no index of the new buffer points only at its vertices)
  const g1 = groupOf(L1, a.id);
  const src = g1.src.idx;
  const removed = new Set();
  for (const t of trisOf(g1, a.id)) removed.add(`${src[3 * t]},${src[3 * t + 1]},${src[3 * t + 2]}`);
  const ix = g1.full.index.array;
  for (let k = 0; k < ix.length; k += 3) assert.ok(!removed.has(`${ix[k]},${ix[k + 1]},${ix[k + 2]}`), 'hidden triangle still drawn');
  // per-chunk shadow casters follow the new index, ranges add up
  const casterTris = g1.casters.reduce((s, cm) => s + cm.geometry.drawRange.count / 3, 0);
  assert.equal(casterTris, ix.length / 3);
  for (const cm of g1.casters) assert.equal(cm.geometry.index, g1.full.index);

  // event (after the layer is up), via the §5.6 recipe
  const ctx2 = makeCtx([a.id]);
  const L2 = await buildingsLayer.load(ctx2);
  (ctx2.hiddenBuildings ??= new Set()).add(b.id);
  ctx2.events.emit('buildings:hidden', { ids: [b.id] });
  assert.equal(tris(L2, 'full'), fullBase - a.n - b.n);
  assert.deepEqual(L2.stats.hidden, { buildings: 2, triangles: a.n + b.n, partTriangles: 0 });
  // un-hiding works too (applyHidden re-reads the set)
  ctx2.hiddenBuildings.clear();
  L2.applyHidden();
  assert.equal(tris(L2, 'full'), fullBase);
  for (const L of [base, L1, L2]) L.dispose();
});

test('buildings: details carry their footprint id (so balconies / awnings of hidden buildings are skipped)', async () => {
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz'));
  const fpIds = new Set(parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)).map((r) => r.id));
  let known = 0;
  for (let i = 0; i < d.n; i++) if (d.building[i] >= 0) { known++; assert.ok(fpIds.has(d.building[i]) || d.building[i] < 4000); }
  assert.equal(known, d.n, 'every detail has a building');
});

test('buildings: shopfront panels match the signs layer (one per shopfront, outward, under the sign, kinds)', async () => {
  const fs = await import('node:fs');
  const { parseShopfronts, SHOP_KINDS } = await import('../src/world/buildings/shopfronts.js');
  const { pointInRing } = await import('../src/physics/collision.js');
  const src = JSON.parse(fs.readFileSync(new URL('../public/data/signs/shopfronts.json', import.meta.url), 'utf8')).shopfronts;
  const d = parseShopfronts(await assets.loadBinary('buildings/shopfronts.bin.gz'));
  // the signs layer may move on between our rebuilds: allow a small drift, then re-run pipeline/buildings/shopfronts.mjs
  assert.ok(Math.abs(d.n - src.length) <= Math.max(5, src.length * 0.02), `panels ${d.n} vs shopfronts ${src.length}`);
  const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE));
  const by = new Map(); for (const r of rings) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  let outward = 0;
  const kinds = new Set();
  for (let i = 0; i < d.n; i++) {
    const [x0, z0, x1, z1, yb0, yb1, ytop] = d.f.slice(7 * i, 7 * i + 7);
    const L = Math.hypot(x1 - x0, z1 - z0);
    assert.ok(L > 0.5 && L < 200, `panel ${i} length ${L}`);
    // glazing ≥ 1.9 m (kept under the sign board: signs' ybot − 0.1) and a ground-floor shop, not two storeys
    assert.ok(ytop - Math.max(yb0, yb1) >= 1.89 && ytop - Math.max(yb0, yb1) <= 5.01, `panel ${i} height`);
    const nx = (z1 - z0) / L, nz = -(x1 - x0) / L, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (!(by.get(d.building[i]) || []).some((r) => pointInRing(mx + nx * 0.6, mz + nz * 0.6, r.ring))) outward++;
    kinds.add(SHOP_KINDS[d.kind[i]]);
  }
  assert.ok(outward / d.n > 0.97, `outward-facing panels ${outward}/${d.n}`);
  for (const k of ['supermarket', 'cafe', 'pharmacy', 'bank', 'shop', 'salon', 'display', 'office']) assert.ok(kinds.has(k), `interior kind ${k}`);
});

test('buildings: hiddenBuildingParts drop only the triangles of that building inside the ring (§5.6, block 814)', async () => {
  const { inRing, isHiddenAt, partsById, triangleInRings } = await import('../src/world/buildings/hide.js');
  const base = await buildingsLayer.load(makeCtx());
  assert.equal(base.hiddenParts, true);
  const g0 = groupOf(base, 814);
  assert.ok(g0, 'block 814 (Palud, Hôtel de Ville) has a mesh');
  const own = trisOf(g0, 814), n = own.length;
  // world centroids of block 814's triangles; ring = the west half of its bounding box
  const P = g0.full.attributes.position, sc = g0.mesh.scale.x, o = g0.mesh.position, ix = g0.src.idx;
  const cen = [];
  for (const t of own) {
    let x = 0, z = 0;
    for (let k = 0; k < 3; k++) { x += P.getX(ix[3 * t + k]); z += P.getZ(ix[3 * t + k]); }
    cen.push([o.x + (x / 3) * sc, o.z + (z / 3) * sc]);
  }
  const xs = cen.map((c) => c[0]), zs = cen.map((c) => c[1]);
  const xm = (Math.min(...xs) + Math.max(...xs)) / 2;
  const ring = [Math.min(...xs) - 1, Math.min(...zs) - 1, xm, Math.min(...zs) - 1, xm, Math.max(...zs) + 1, Math.min(...xs) - 1, Math.max(...zs) + 1];
  // a wall right on the ring goes with the house behind it (its centre may lie a few centimetres outside)
  const corner = (t) => [0, 1, 2].flatMap((k) => { const v = ix[3 * t + k]; return [o.x + P.getX(v) * sc, o.y + P.getY(v) * sc, o.z + P.getZ(v) * sc]; });
  const inside = own.filter((t) => triangleInRings(...corner(t), [ring])).length, centres = cen.filter(([x, z]) => inRing(x, z, ring)).length;
  assert.ok(inside >= centres && inside - centres < 0.02 * n, `${centres} centres in the ring, ${inside} triangles go`);
  assert.ok(inside > 0 && inside < n, `part ${inside}/${n}`);

  const ctx = makeCtx();
  const L = await buildingsLayer.load(ctx);
  const fullBase = tris(L, 'full');
  let applied = null;
  ctx.events.on('buildings:parts-applied', (e) => { applied = e; });
  (ctx.hiddenBuildingParts ??= []).push({ id: 814, ring });
  ctx.events.emit('buildings:hidden', { ids: [] });
  assert.equal(tris(L, 'full'), fullBase - inside, 'only the part inside the ring goes, and the walls on its edge');
  assert.ok(tris(L, 'shadow') < tris(base, 'shadow'));
  assert.deepEqual(applied, { ids: [814], triangles: inside });
  assert.equal(L.stats.hidden.partTriangles, inside);
  const g = groupOf(L, 814);
  assert.equal(g.casters.reduce((s, cm) => s + cm.geometry.drawRange.count / 3, 0), g.full.index.count / 3);
  // details / shopfronts test their anchor the same way
  const parts = partsById(ctx.hiddenBuildingParts);
  assert.ok(isHiddenAt(814, cen.find(([x, z]) => inRing(x, z, ring))[0], cen.find(([x, z]) => inRing(x, z, ring))[1], null, parts));
  assert.ok(!isHiddenAt(814, xm + 50, zs[0], null, parts));
  assert.ok(!isHiddenAt(813, cen[0][0], cen[0][1], null, parts), 'other buildings untouched');
  // removing the part restores the block
  ctx.hiddenBuildingParts.length = 0;
  L.applyHidden();
  assert.equal(tris(L, 'full'), fullBase);
  base.dispose(); L.dispose();
});
