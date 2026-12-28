#!/usr/bin/env node
// Floor lines of the rendered facades (QA w11 gare-11 / oldtown-10): where the buildings layer's facade shader puts
// the ground floor and the first-floor windows, and where the rendered wall really is, for given wall segments.
// The signs (build.py) keep their boards under the first-floor sills, and the shopfront panels
// (pipeline/buildings/shopfronts.mjs) keep their glazing under them and sit on the rendered wall.
//
// Reads public/data/buildings/buildings.bin.gz (meshopt chunks; per-vertex ext = [v·100 + 10000, flags, era<<13 | H·20, w],
// colour alpha = kind·64 + seed6; header chunk.bld = [[footprint id, triStart, triCount]]) and the facade dimensions of
// src/world/buildings/facade.js (facadeDims: same as the shader's bDims).
//
//   node pipeline/signs/floorlines.mjs <req.json> <res.json>
//   req: [[key, buildingId, ax, az, bx, bz], ...]   (a wall segment; outward = left of a->b, (dz, -dx))
//   res: { key: { base, plinth, pitch, era, sill, shop, off, top } | null }
//     base   street level of the facade's floor lines (m a.s.l., y - v of its vertices)
//     sill   lowest first-floor window sill over the segment (m a.s.l.) = base + plinth + era sill height
//     off    signed distance of the frontmost rendered facade plane from the segment, along the outward normal (m)
//     shop   1 when the facade shader draws its own shop windows + fascia band there
//     bay, u0, du  window grid: U(along) = u0 + du·along (bay units; windows centred on U + 0.5, piers at integer U);
//            bay 0 = no regular grid
//     cov    [a, b]: the longest run of the segment (m along a->b) that the frontmost wall plane really backs down to
//            the ground floor (a panel past a wall corner / over a gap would stand free: QA w12 flon-27, gare-11)
// Also importable: floorLines(requests) -> Map(key -> result).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { facadeDims } from '../../src/world/buildings/facade.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'public/data/buildings/buildings.bin.gz');
// first-floor window sill above the floor line, per era (facade.js: sillH)
const SILL = { 1: 0.85, 2: 0.75, 4: 0.95, 5: 0.35 };
const F_SHOP = 1024, F_FACADE = 4096, F_TALL = 8192;

let cache = null;
export async function loadBuildings() {
  if (cache) return cache;
  await MeshoptDecoder.ready;
  const buf = zlib.gunzipSync(fs.readFileSync(FILE));
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
  const blob = 8 + len;
  const byId = new Map();   // building id -> [{chunk, triStart, triCount}]
  const chunks = header.chunks.map((c) => ({ c, dec: null }));
  chunks.forEach((ch, i) => {
    for (const [id, s0, n] of ch.c.bld || []) {
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push([i, s0, n]);
    }
  });
  const decode = (ch) => {
    if (ch.dec) return ch.dec;
    const c = ch.c;
    const src = (r) => bytes.subarray(blob + r[0], blob + r[0] + r[1]);
    const pos = new Uint16Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
    const col = new Uint8Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
    const ext = new Uint16Array(c.verts * 4);
    if (c.ext && header.extStride === 8) MeshoptDecoder.decodeVertexBuffer(new Uint8Array(ext.buffer), c.verts, 8, src(c.ext));
    const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
    ch.dec = { pos, col, ext, idx, o: c.origin, s: c.scale };
    return ch.dec;
  };
  cache = { byId, chunks, decode };
  return cache;
}

/** requests: [[key, id, ax, az, bx, bz]] -> Map(key -> result | null) */
export async function floorLines(requests) {
  const { byId, chunks, decode } = await loadBuildings();
  const out = new Map();
  const P = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const [key, id, ax, az, bx, bz] of requests) {
    const runs = byId.get(id);
    const L = Math.hypot(bx - ax, bz - az);
    if (!runs || L < 0.1) { out.set(key, null); continue; }
    const tx = (bx - ax) / L, tz = (bz - az) / L, nx = tz, nz = -tx;   // outward = (dz, -dx)
    let sill = Infinity, base = -Infinity, plinth = 0, pitch = 0, era = 0, shop = 0, top = -Infinity, bay = 0;
    let sx = 0, su = 0, sxx = 0, sxu = 0, sn = 0;
    let best = null;   // frontmost plane: { off, area }
    const planes = [], spans = [];
    for (const [ci, s0, n] of runs) {
      const d = decode(chunks[ci]);
      const { pos, col, ext, idx, o, s } = d;
      for (let t = s0; t < s0 + n; t++) {
        const a = idx[3 * t], fl = ext[4 * a + 1];
        if (!(fl & F_FACADE)) continue;
        for (let k = 0; k < 3; k++) {
          const v = idx[3 * t + k];
          P[3 * k] = o[0] + pos[4 * v] * s; P[3 * k + 1] = o[1] + pos[4 * v + 1] * s; P[3 * k + 2] = o[2] + pos[4 * v + 2] * s;
        }
        // triangle normal (horizontal walls only), parallel to the segment
        const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], wx = P[6] - P[0], wy = P[7] - P[1], wz = P[8] - P[2];
        let cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
        const cl = Math.hypot(cx, cy, cz);
        if (cl < 1e-4) continue;
        cx /= cl; cy /= cl; cz /= cl;
        if (Math.abs(cy) > 0.2 || Math.abs(cx * nx + cz * nz) < 0.94) continue;
        // centroid over the segment, within 3 m of it
        const mx = (P[0] + P[3] + P[6]) / 3, mz = (P[2] + P[5] + P[8]) / 3;
        const along = (mx - ax) * tx + (mz - az) * tz;
        const off = (mx - ax) * nx + (mz - az) * nz;
        const xs = [P[0], P[3], P[6]].map((x, k) => (x - ax) * tx + (P[3 * k + 2] - az) * tz);
        if (Math.max(...xs) < 0.3 || Math.min(...xs) > L - 0.3 || Math.abs(off) > 3.0) continue;
        const ymin = Math.min(P[1], P[4], P[7]);
        const vv = ext[4 * a] * 0.01 - 100.0;
        const b = P[3 * 0 + 1] - vv;            // y - v: the facade's floor-line base
        // any triangle over the segment (coverage), with the spread of its vertices' offsets (a wall turning away)
        const vo = [0, 1, 2].map((k) => (P[3 * k] - ax) * nx + (P[3 * k + 2] - az) * nz);
        spans.push([off, Math.min(...xs), Math.max(...xs), ymin - b, Math.min(...vo), Math.max(...vo)]);
        if (along < -1.0 || along > L + 1.0) continue;
        const seed6 = col[4 * a + 3] & 63;
        const e = ext[4 * a + 2] >> 13;
        const tall = !!(fl & F_TALL);
        const dims = facadeDims(seed6, tall, e, col[4 * a + 3] >> 6 === 1 && !(fl & 16384) && (ext[4 * a + 3] & 1) === 1, (fl & 6144) === 6144);
        const sh = tall ? 0.7 : (SILL[e] ?? 0.9);
        const area = 0.5 * cl;
        const us = [0, 1, 2].map((k) => pos[4 * idx[3 * t + k] + 3] * 0.01);   // aU: bay units on windowed facades
        planes.push({ off, b, dims, e, sh, shop: fl & F_SHOP ? 1 : 0, ymin, ymax: Math.max(P[1], P[4], P[7]), area,
          bay: (fl & 1023) / 100, xs, us });
      }
    }
    if (!planes.length) { out.set(key, null); continue; }
    // the frontmost plane (largest outward offset with real area) is the wall the street sees
    planes.sort((p, q) => q.off - p.off);
    let acc = 0;
    for (const p of planes) { acc += p.area; if (acc >= 1.0) { best = p; break; } }
    best ??= planes[planes.length - 1];
    for (const p of planes) {
      if (Math.abs(p.off - best.off) > 0.35) continue;        // the same wall plane (not a recess / upper storey)
      if (p.ymin > p.b + p.dims.plinth + 0.5) continue;       // reaches down to the ground floor
      const s1 = p.b + p.dims.plinth + p.sh;
      if (s1 < sill) { sill = s1; plinth = p.dims.plinth; pitch = p.dims.pitch; era = p.e; }
      base = Math.max(base, p.b);
      shop = Math.max(shop, p.shop);
      top = Math.max(top, p.ymax);
      if (p.bay > 0) {
        bay = p.bay;
        for (let k = 0; k < 3; k++) { sx += p.xs[k]; su += p.us[k]; sxx += p.xs[k] * p.xs[k]; sxu += p.xs[k] * p.us[k]; sn++; }
      }
    }
    // window grid along the segment: U(along) = u0 + along / bay (windows centred on half-integer U, piers on integers)
    let u0 = null, du = 0;
    if (sn >= 3) {
      const den = sn * sxx - sx * sx;
      if (Math.abs(den) > 1e-6) { du = (sn * sxu - sx * su) / den; u0 = (su - du * sx) / sn; }
      if (Math.abs(Math.abs(du) * bay - 1) > 0.05) u0 = null;   // not one plane with a regular grid
    }
    if (!Number.isFinite(sill)) { out.set(key, null); continue; }
    const r2 = (x) => Math.round(x * 100) / 100;
    // coverage: along-intervals of the frontmost plane's triangles that reach the ground floor, merged
    const iv = spans.filter((q) => q[4] >= best.off - 0.35 && q[5] <= best.off + 0.35 && q[3] <= plinth + 0.5)
      .map((q) => [Math.max(0, q[1]), Math.min(L, q[2])]).filter((q) => q[1] > q[0]).sort((p, q) => p[0] - q[0]);
    let cov = [0, 0], cur = null;
    for (const q of iv) {
      if (cur && q[0] <= cur[1] + 0.15) cur[1] = Math.max(cur[1], q[1]);
      else cur = [q[0], q[1]];
      if (cur[1] - cur[0] > cov[1] - cov[0]) cov = [cur[0], cur[1]];
    }
    out.set(key, { base: r2(base), plinth: r2(plinth), pitch: r2(pitch), era, sill: r2(sill), shop, off: r2(best.off), top: r2(top),
      cov: [r2(cov[0]), r2(cov[1])],
      bay: u0 === null ? 0 : bay, u0: u0 === null ? 0 : Math.round(u0 * 1000) / 1000, du: Math.round(du * 10000) / 10000 });
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [reqF, resF] = process.argv.slice(2);
  const req = JSON.parse(fs.readFileSync(reqF, 'utf8'));
  const t0 = Date.now();
  const res = await floorLines(req);
  fs.writeFileSync(resF, JSON.stringify(Object.fromEntries(res)));
  const hit = [...res.values()].filter(Boolean).length;
  console.log(`floorlines: ${hit}/${req.length} segments on a rendered facade (${Date.now() - t0} ms)`);
}
