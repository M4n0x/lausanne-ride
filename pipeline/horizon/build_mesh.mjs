// Build the horizon meshes from the baked height grids (run bake.py first):
//   node pipeline/horizon/build_mesh.mjs
// RTIN (right-triangulated irregular network, "Martini" algorithm) with a view-dependent error
// budget: the allowed vertical error grows with the distance from the playable core, so the
// mesh is dense near the core and along silhouettes, sparse far away / on the flat lake.
// Output: public/data/horizon/{ring,far}.bin.gz (meshopt-encoded vertex + index buffers) and
// public/data/horizon/horizon.json (layout + decode parameters).
//
// Vertex (8 bytes): u16 i, u16 j (grid indices), u16 hq (height = hOff + hq*hScale), i8 nx, i8 nz.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BUILD = path.join(ROOT, 'data-raw', 'horizon', 'build');
const OUT = path.join(ROOT, 'public', 'data', 'horizon');
const G = JSON.parse(fs.readFileSync(path.join(BUILD, 'grids.json'), 'utf8'));
const LAKE = G.lake;

function loadGrid(name, n) {
  const b = fs.readFileSync(path.join(BUILD, name));
  const a = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  if (a.length !== n * n) throw new Error(`${name}: ${a.length} != ${n * n}`);
  return a;
}

/** RTIN on an n×n grid (n = 2^k + 1). tol[idx] = allowed error at that grid point (Infinity = don't care).
 *  drop(a, b, c) -> true to omit a triangle (hole). Returns { verts: grid idx[], tris: Uint32Array }. */
function rtin(h, n, tol, drop) {
  const max = n - 1;
  const errors = new Float32Array(n * n);
  // iterate triangles bottom-up (smallest first), as in mapbox/martini
  const numTriangles = max * max * 2 - 2;
  const numParent = numTriangles - max * max;
  for (let i = numTriangles - 1; i >= 0; i--) {
    let id = i + 2;
    let ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0;
    if (id & 1) { bx = by = cx = max; } else { ax = ay = cy = max; }
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
      if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
      cx = mx; cy = my;
    }
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    const mid = my * n + mx;
    const t = tol[mid];
    const e = t === Infinity ? 0 : Math.abs((h[ay * n + ax] + h[by * n + bx]) / 2 - h[mid]) / t;
    let err = Math.max(errors[mid], e);
    if (i < numParent) {
      const ccx = mx + my - ay, ccy = my + ax - mx;
      const l = ((ay + ccy) >> 1) * n + ((ax + ccx) >> 1);
      const r = ((by + ccy) >> 1) * n + ((bx + ccx) >> 1);
      err = Math.max(err, errors[l], errors[r]);
    }
    errors[mid] = err;
  }
  const vmap = new Int32Array(n * n).fill(-1);
  const verts = [];
  const tris = [];
  const vid = (x, y) => {
    const k = y * n + x;
    if (vmap[k] < 0) { vmap[k] = verts.length; verts.push(k); }
    return vmap[k];
  };
  const stack = [[0, 0, max, max, max, 0], [max, max, 0, 0, 0, max]];
  while (stack.length) {
    const [ax, ay, bx, by, cx, cy] = stack.pop();
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && errors[my * n + mx] > 1) {
      stack.push([cx, cy, ax, ay, mx, my], [bx, by, cx, cy, mx, my]);
    } else {
      if (drop(ay * n + ax, by * n + bx, cy * n + cx)) continue;
      // +y normals: x = column, z = row (south +). cross((b-a),(c-a)).y = dz1*dx2 - dx1*dz2
      const s = (by - ay) * (cx - ax) - (bx - ax) * (cy - ay);
      const A = vid(ax, ay), B = vid(bx, by), C = vid(cx, cy);
      if (s > 0) tris.push(A, B, C); else tris.push(A, C, B);
    }
  }
  return { verts, tris: Uint32Array.from(tris) };
}

function normalsAt(h, n, res, k, isLake) {
  const i = k % n, j = (k / n) | 0;
  if (isLake(h[k])) return [0, 0];
  const il = Math.max(0, i - 1), ir = Math.min(n - 1, i + 1), ju = Math.max(0, j - 1), jd = Math.min(n - 1, j + 1);
  const dx = (h[j * n + ir] - h[j * n + il]) / ((ir - il) * res);
  const dz = (h[jd * n + i] - h[ju * n + i]) / ((jd - ju) * res);
  const inv = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
  return [-dx * inv, -dz * inv];
}

async function encode(name, spec, h, mesh, hOff, hScale, isLake) {
  await MeshoptEncoder.ready;
  const n = spec.n;
  const [remap, unique] = MeshoptEncoder.reorderMesh(mesh.tris, true, true);
  const vb = new ArrayBuffer(unique * 8);
  const dv = new DataView(vb);
  for (let v = 0; v < mesh.verts.length; v++) {
    const k = mesh.verts[v];
    const o = remap[v] * 8;
    const hq = Math.round((h[k] - hOff) / hScale);
    if (hq < 0 || hq > 65535) throw new Error(`${name}: height out of range ${h[k]}`);
    const [nx, nz] = normalsAt(h, n, spec.res, k, isLake);
    dv.setUint16(o, k % n, true); dv.setUint16(o + 2, (k / n) | 0, true); dv.setUint16(o + 4, hq, true);
    dv.setInt8(o + 6, Math.round(nx * 127)); dv.setInt8(o + 7, Math.round(nz * 127));
  }
  const ev = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(vb), unique, 8);
  const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(mesh.tris.buffer), mesh.tris.length, 4);
  const blob = Buffer.concat([Buffer.from(ev), Buffer.from(ei)]);
  const gz = zlib.gzipSync(blob, { level: 9 });
  fs.writeFileSync(path.join(OUT, `${name}.bin.gz`), gz);
  console.log(`${name}: ${unique} verts, ${mesh.tris.length / 3} tris, vb ${ev.length} B, ib ${ei.length} B, gz ${gz.length} B`);
  return { file: `${name}.bin.gz`, vertexCount: unique, indexCount: mesh.tris.length, vertexBytes: ev.length, indexBytes: ei.length,
    x0: spec.x0, z0: spec.z0, res: spec.res, n, hOff, hScale };
}

// ---------------------------------------------------------------- ring
const R = G.ring, C = G.core;
const ringH = loadGrid('ring_h.f32', R.n);
const ringTol = new Float32Array(R.n * R.n);
const ringIn = new Float32Array(R.n * R.n); // depth inside the core (m), negative outside
for (let j = 0; j < R.n; j++) for (let i = 0; i < R.n; i++) {
  const x = R.x0 + i * R.res, z = R.z0 + j * R.res;
  const dx = Math.max(C.x0 - x, x - C.x1), dz = Math.max(C.z0 - z, z - C.z1);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  const depth = -Math.max(dx, dz);
  const k = j * R.n + i;
  ringIn[k] = depth;
  if (depth > 45) ringTol[k] = Infinity;
  else if (outside < 70) ringTol[k] = 0.02; // full resolution along the seam
  else ringTol[k] = Math.max(0.35, Number(process.env.RING_K || 0.0028) * outside);
}
const ringMesh = rtin(ringH, R.n, ringTol, (a, b, c) => ringIn[a] > 30 && ringIn[b] > 30 && ringIn[c] > 30);

// ---------------------------------------------------------------- far
const F = G.far;
const farH = loadGrid('far_h.f32', F.n);
const farTol = new Float32Array(F.n * F.n);
const farIn = new Float32Array(F.n * F.n); // depth inside the ring square
for (let j = 0; j < F.n; j++) for (let i = 0; i < F.n; i++) {
  const x = F.x0 + i * F.res, z = F.z0 + j * F.res;
  const rdx = Math.max(R.x0 - x, x - (R.x0 + (R.n - 1) * R.res)), rdz = Math.max(R.z0 - z, z - (R.z0 + (R.n - 1) * R.res));
  const depth = -Math.max(rdx, rdz);
  const dx = Math.max(C.x0 - x, x - C.x1, 0), dz = Math.max(C.z0 - z, z - C.z1, 0);
  const d = Math.hypot(dx, dz);
  const k = j * F.n + i;
  farIn[k] = depth;
  if (depth > 200) farTol[k] = Infinity;
  else if (Math.abs(depth) <= 200) farTol[k] = 0.05; // tight seam with the ring
  else {
    // mountains form the skyline: tighter error up high, looser on the lowlands/plateau
    const hi = Math.min(1, Math.max(0, (farH[k] - 900) / 700));
    const f = Number(process.env.FAR_LO || 2.0) + (Number(process.env.FAR_HI || 0.45) - Number(process.env.FAR_LO || 2.0)) * hi;
    farTol[k] = Math.max(1.0, Number(process.env.FAR_K || 0.0016) * f * d);
  }
}
const farMesh = rtin(farH, F.n, farTol, (a, b, c) => farIn[a] > 100 && farIn[b] > 100 && farIn[c] > 100);

// ---------------------------------------------------------------- ring buildings (optional)
const TRI_BUDGET = Number(process.env.TRI_BUDGET || 299000);
async function encodeBuildings(maxTris) {
  const p = path.join(BUILD, 'bld.bin');
  if (!fs.existsSync(p)) return null;
  await MeshoptEncoder.ready;
  const all = fs.readFileSync(p);
  const total = all.length / (20 * 12);
  const count = Math.max(0, Math.min(total, Math.floor(maxTris / 10)));
  const vb = new Uint8Array(all.buffer, all.byteOffset, count * 20 * 12);
  const dv = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  const P = (v) => [dv.getInt16(v * 12, true) / 4, dv.getUint16(v * 12 + 4, true) / 20, dv.getInt16(v * 12 + 2, true) / 4];
  const idx = new Uint32Array(count * 30);
  let o = 0;
  for (let b = 0; b < count; b++) {
    const base = b * 20;
    const quads = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [16, 17, 18, 19]];
    for (const q of quads) {
      const [a, c, d] = [P(base + q[0]), P(base + q[1]), P(base + q[2])];
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const k = (base + q[0]) * 12;
      const nx = dv.getInt8(k + 6) / 127, nz = dv.getInt8(k + 7) / 127, ny = (nx === 0 && nz === 0) ? 1 : 0;
      const t = [base + q[0], base + q[1], base + q[2], base + q[0], base + q[2], base + q[3]];
      if (n[0] * nx + n[1] * ny + n[2] * nz < 0) { [t[1], t[2]] = [t[2], t[1]]; [t[4], t[5]] = [t[5], t[4]]; }
      idx.set(t, o); o += 6;
    }
  }
  const ev = MeshoptEncoder.encodeVertexBuffer(vb, count * 20, 12);
  const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4);
  const gz = zlib.gzipSync(Buffer.concat([Buffer.from(ev), Buffer.from(ei)]), { level: 9 });
  fs.writeFileSync(path.join(OUT, 'buildings.bin.gz'), gz);
  console.log(`buildings: ${count}/${total} boxes, ${idx.length / 3} tris, gz ${gz.length} B`);
  return { file: 'buildings.bin.gz', count, vertexCount: count * 20, indexCount: idx.length, vertexBytes: ev.length, indexBytes: ei.length,
    xyScale: 0.25, hOff: 300, hScale: 0.05 };
}

const isLakeRing = (y) => y <= LAKE - 2.4;
const isLakeFar = (y) => y <= LAKE - 39.9;
const meta = {
  version: 1,
  generated: new Date().toISOString().slice(0, 10),
  lakeLevel: LAKE,
  ring: { ...(await encode('ring', R, ringH, ringMesh, 300, 0.01, isLakeRing)), texture: 'ring.webp', tex: G.ringTex },
  far: { ...(await encode('far', F, farH, farMesh, 0, 0.1, isLakeFar)), texture: 'far.webp', tex: G.farTex },
  sources: [
    'Overture Maps Foundation buildings (ring blocks; CDLA-Permissive-2.0 / ODbL where derived from OSM)',
    'swissALTI3D 2 m (ring terrain) © swisstopo',
    'SWISSIMAGE (ring imagery, WMTS 2.5 m) © swisstopo',
    'Terrain Tiles on AWS (terrarium; SRTM, EU-DEM, … ) — far terrain',
    'Sentinel-2 cloudless 2016 by EOX IT Services GmbH (CC BY 4.0; contains modified Copernicus Sentinel data 2016) — far imagery',
  ],
};
meta.buildings = await encodeBuildings(TRI_BUDGET - (ringMesh.tris.length + farMesh.tris.length) / 3);
fs.writeFileSync(path.join(OUT, 'horizon.json'), JSON.stringify(meta, null, 1));
let total = 0;
for (const f of fs.readdirSync(OUT)) total += fs.statSync(path.join(OUT, f)).size;
console.log('public/data/horizon total', total, 'bytes');
