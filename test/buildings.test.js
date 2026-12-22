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
