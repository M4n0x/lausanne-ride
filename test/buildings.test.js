// Buildings layer: data + collider contract tests. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/core/config.js';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld, pointInRing } from '../src/physics/collision.js';
import { registerColliders, parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { parseDetails } from '../src/world/buildings/details.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'buildings');
const meta = JSON.parse(fs.readFileSync(path.join(DATA, 'meta.json'), 'utf8'));

function ringArea(r) {
  let a = 0;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1];
  return Math.abs(a) / 2;
}

function distToRing(x, z, r) {
  let best = Infinity;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const x0 = r[2 * j], z0 = r[2 * j + 1], x1 = r[2 * i], z1 = r[2 * i + 1];
    const dx = x1 - x0, dz = z1 - z0;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
  }
  return best;
}

const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE));

test('buildings: every footprint ring is valid (>= 3 points, finite, non-zero area, inside the map)', () => {
  assert.ok(rings.length > 1000, `rings: ${rings.length}`);
  const b = CONFIG.bounds;
  for (const r of rings) {
    assert.ok(r.ring.length >= 6, `ring ${r.id} has ${r.ring.length / 2} points`);
    for (const v of r.ring) assert.ok(Number.isFinite(v), `ring ${r.id} non-finite`);
    assert.ok(ringArea(r.ring) > 0.5, `ring ${r.id} area ${ringArea(r.ring)}`);
    assert.ok(Number.isFinite(r.yMin) && Number.isFinite(r.yMax) && r.yMax > r.yMin + 2, `ring ${r.id} y ${r.yMin}..${r.yMax}`);
    assert.ok(r.yMin > 300 && r.yMax < 800, `ring ${r.id} heights a.s.l. ${r.yMin}..${r.yMax}`);
    const x = r.ring[0], z = r.ring[1];
    assert.ok(x > b.xMin - 200 && x < b.xMax + 200 && z > b.zMin - 200 && z < b.zMax + 200, `ring ${r.id} far outside`);
  }
});

test('buildings: cathedral footprint contains (or is within 15 m of) CONFIG.places.cathedral', () => {
  const { x, z } = CONFIG.places.cathedral;
  const cat = meta.landmarks.find((l) => /Cath[ée]drale/.test(l.name));
  assert.ok(cat, 'cathedral listed in meta.landmarks');
  const mine = rings.filter((r) => cat.ids.includes(r.id));
  assert.ok(mine.length > 0, 'cathedral has collider rings');
  const inside = mine.some((r) => pointInRing(x, z, r.ring));
  const d = Math.min(...mine.map((r) => distToRing(x, z, r.ring)));
  assert.ok(inside || d <= 15, `cathedral ring distance ${d.toFixed(1)} m`);
  assert.ok(cat.top > 580, `cathedral spire top ${cat.top} m a.s.l.`);
  const chateau = meta.landmarks.find((l) => /Saint-Maire/.test(l.name));
  assert.ok(chateau, 'Château Saint-Maire listed');
  assert.ok(Math.hypot(chateau.x - CONFIG.places.chateauStMaire.x, chateau.z - CONFIG.places.chateauStMaire.z) < 25);
});

test('buildings: colliders.js loads in Node and registers > 1000 polygons; buildings block, passages open', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const res = await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  const n = world.stats().polys;
  assert.ok(n > 1000, `polys: ${n}`);
  assert.equal(res.polygons, n);
  // the cathedral blocks a rider standing next to it at ground level
  const cat = meta.landmarks.find((l) => /Cath[ée]drale/.test(l.name));
  const y = hf.getHeight(cat.x, cat.z);
  assert.ok(world.insideSolid(cat.x, cat.z, y), 'cathedral centre is solid');
  // building passages: the cut-out corridor must not be solid at ground level
  let open = 0;
  for (const p of meta.passages) {
    const gy = hf.getHeight(p.x, p.z);
    if (!world.insideSolid(p.x, p.z, gy)) open++;
  }
  assert.ok(open >= 0.9 * meta.passages.length, `open passages ${open}/${meta.passages.length}`);
});

test('buildings: mesh file decodes and respects the budgets', async () => {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  const buf = await assets.loadBinary(meta.mesh.file);
  const dv = new DataView(buf);
  assert.equal(String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)), 'CMB1');
  const len = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  const blob = new Uint8Array(buf, 8 + len);
  let tris = 0;
  for (const c of header.chunks) tris += c.tris;
  assert.equal(tris, meta.mesh.triangles);
  assert.ok(tris <= 1.5e6, `triangles ${tris}`);
  assert.ok(header.chunks.length <= 150, `draw calls ${header.chunks.length}`);
  assert.ok(meta.totalBytes <= 8 * 1024 * 1024, `bytes ${meta.totalBytes}`);
  // decode the cathedral's chunk and check that positions fall in/near that chunk
  const cat = meta.landmarks.find((l) => /Cath[ée]drale/.test(l.name));
  const cx = Math.floor((cat.x - CONFIG.bounds.xMin) / 250), cz = Math.floor((cat.z - CONFIG.bounds.zMin) / 250);
  const c = header.chunks.find((k) => k.cx === cx && k.cz === cz);
  assert.ok(c, 'cathedral chunk present');
  const pos = new Uint16Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, blob.subarray(c.pos[0], c.pos[0] + c.pos[1]));
  const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, blob.subarray(c.idx[0], c.idx[0] + c.idx[1]));
  let maxY = -Infinity;
  for (let i = 0; i < c.verts; i++) {
    const x = c.origin[0] + pos[4 * i] * c.scale, y = c.origin[1] + pos[4 * i + 1] * c.scale, z = c.origin[2] + pos[4 * i + 2] * c.scale;
    assert.ok(x > CONFIG.bounds.xMin + cx * 250 - 250 && x < CONFIG.bounds.xMin + cx * 250 + 500, `x ${x}`);
    assert.ok(z > CONFIG.bounds.zMin + cz * 250 - 250 && z < CONFIG.bounds.zMin + cz * 250 + 500, `z ${z}`);
    maxY = Math.max(maxY, y);
  }
  for (const i of idx) assert.ok(i < c.verts);
  assert.ok(maxY > 590, `cathedral chunk max height ${maxY}`);
});

// ---- ground colliders (buildings-fix): solid interiors, open passages / courtyards / roof plazas
test('buildings: colliders stay solid deep inside ordinary buildings (500 probes)', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  assert.ok(meta.solidProbes?.length >= 450, `probes: ${meta.solidProbes?.length}`);
  const bad = [];
  for (const [x, z, id] of meta.solidProbes) {
    const p = world.insideSolid(x, z, hf.getHeight(x, z));
    if (!p) bad.push(`building:${id} (${x}, ${z})`);
  }
  assert.equal(bad.length, 0, `open probes: ${bad.slice(0, 10).join(' ')}`);
});

test('buildings: houses the survey files as open buildings, or without a roof, are solid all the same (w19)', async () => {
  // about a hundred of them had walls and a roof to see and nothing to ride against: a place inside each of these seven
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  const places = [[683, -824], [-433, 317], [-881, -1179], [-1030, -927], [-84, 244], [761, 803], [-413, -1120]];
  const open = places.filter(([x, z]) => !world.insideSolid(x, z, hf.getHeight(x, z)));
  assert.deepEqual(open, []);
});

test('buildings: split seams get no walls, roof walkways become decks', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const res = await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  let edges = 0;
  for (const r of rings) edges += r.ring.length / 2;
  assert.ok(res.sharedEdges > 0 && res.walls === edges - 2 * res.sharedEdges, `walls ${res.walls} edges ${edges} shared ${res.sharedEdges}`);
  assert.equal(res.decks, meta.roofWalkways);
  const rw = JSON.parse(fs.readFileSync(path.join(DATA, 'roofways.json'), 'utf8'));
  for (const d of rw.decks) {
    const m = d.pts[Math.floor(d.pts.length / 2)];
    const g = world.groundAt(m[0], m[2], m[1]);
    // (on the roof, or on a bank of the ground that lies a hand's breadth over it)
    assert.ok((g.onDeck || g.y > m[1]) && Math.abs(g.y - m[1]) < 0.3, `roofway ${d.way} ground ${g.y} vs ${m[1]}`);
    assert.ok(!world.insideSolid(m[0], m[2], m[1]), `roofway ${d.way} inside a building`);
  }
});

test('buildings: a terrace less than 2 m up that ends at a house is ridden on, not dug under (w17, Avenue de Grancy)', async () => {
  // way 1317376414 runs over the terrace of building 1665 (433.6 m) and ends there; it was a corridor cut through below it
  const rw = JSON.parse(fs.readFileSync(path.join(DATA, 'roofways.json'), 'utf8'));
  const d = rw.decks.find((q) => q.way === 1317376414);
  // (since w19 the terrace is ground: no deck over it, the way lies on the ground at the same height, from the street behind to the house)
  assert.ok(!d, 'no deck: the terrace is ground');
  const hf = await Heightfield.load();
  for (const [x, z] of [[-350, -113.4], [-353, -103.9], [-357, -88.1], [-360.5, -73.7]]) { const y = hf.getHeight(x, z); assert.ok(y > 433.2 && y < 434, `terrace at (${x}, ${z}): ${y.toFixed(2)}`); }
  const op = JSON.parse(fs.readFileSync(path.join(DATA, 'openings.json'), 'utf8'));
  const over = new Set(rw.decks.map((q) => q.way));
  for (const o of Array.isArray(op) ? op : Object.values(op).find(Array.isArray)) assert.ok(!over.has(o.way), `way ${o.way} runs over the roof and has an opening below`);
});

test('buildings: known passages are open (robot spots), canopies and covered bridges have no ground collider', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  const open = (x, z) => !world.insideSolid(x, z, hf.getHeight(x, z));
  // service road into building:893 (Rue Centrale), pavement under its eaves, lane under building bridge 741,
  // path at the Pont-du-Diable bridge head (covered bridge building:2441)
  for (const [x, z, what] of [[109.7, -735.5, 'service into 893'], [100.7, -740.6, 'pavement at 893'],
    [-646.2, -920.5, 'lane under 741'], [410.0, 532.6, 'covered bridge 2441']]) {
    assert.ok(open(x, z), `${what} (${x}, ${z}) is solid`);
  }
  for (const r of rings) assert.ok(r.id !== 2441, 'covered bridge has a ring');
  // landmarks stay solid at their centre (cathedral, Château Saint-Maire)
  for (const l of meta.landmarks) assert.ok(!open(l.x, l.z), `${l.name} open`);
});

// round 6 (fix-w13): spot cuts of the shipped collider rings (pipeline/buildings/collider_patch.py) are in the
// shipped file: no ring of the patched building covers the way centreline near the robot spot
test('buildings: collider patches are applied (ways clear of their building ring at the robot spots)', async () => {
  const patches = JSON.parse(fs.readFileSync(path.resolve(DATA, '../../../pipeline/buildings/collider_patches.json'), 'utf8')).patches;
  const roads = JSON.parse(fs.readFileSync(path.resolve(DATA, '../roads/roads.json'), 'utf8')).ways;
  const byId = new Map(roads.map((w) => [w.id, w]));
  for (const p of patches.filter((q) => q.op === 'cut')) {
    const w = byId.get(p.way);
    if (!w) continue;   // the way left roads.json: nothing to keep open
    // (`under`: a deck over a lower part of the building, which stays solid below it)
    const mine = rings.filter((r) => r.id === p.building && r.yMax > (p.under ?? -Infinity) + 0.05);
    let bad = 0;
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = w.pts[i] + (w.pts[i + 2] - w.pts[i]) * t, z = w.pts[i + 1] + (w.pts[i + 3] - w.pts[i + 1]) * t;
        if (Math.hypot(x - p.at[0], z - p.at[1]) > p.radius - 0.2) continue;
        if (mine.some((r) => pointInRing(x, z, r.ring) && distToRing(x, z, r.ring) > 0.05)) bad++;
      }
    }
    assert.equal(bad, 0, `building ${p.building} still covers way ${p.way} near ${p.at}`);
  }
});

// w15: the ground moved after the buildings were built; doors hung 5 m up on the car park's front below the Montbenon terrace
test('buildings: street doors stand on the ground in front of them', async () => {
  const hf = await Heightfield.load(), d = parseDetails(await assets.loadBinary('buildings/details.bin.gz'));
  const off = [];
  let n = 0;
  for (let i = 0; i < d.n; i++) {
    if (d.kind[i] !== 3) continue;
    n++;
    // the highest ground under the sill, half a metre out
    const sx = Math.sin(d.h[i]), sz = -Math.cos(d.h[i]);
    const y = Math.max(...[-0.5, 0, 0.5].map((u) => hf.getHeight(d.x[i] + sx * 0.5 - sz * u, d.z[i] + sz * 0.5 + sx * u)));
    if (d.y[i] - y > 0.5) off.push(`${(d.y[i] - y).toFixed(1)} m at (${d.x[i].toFixed(0)}, ${d.z[i].toFixed(0)})`);
  }
  assert.ok(n > 4_500 && n < 6_000, `${n} doors`);     // (w19: one per entrance of the register; 15,393 were invented)
  assert.ok(off.length <= 3, `${off.length} doors hang in the air: ${off.slice(0, 8).join(', ')}`);
});
