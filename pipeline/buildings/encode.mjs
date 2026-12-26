#!/usr/bin/env node
// Buildings pipeline, step 2: raw chunk meshes (data-raw/buildings/build/, from build.py) ->
// public/data/buildings/buildings.bin.gz  (quantized + meshopt-compressed, gzipped) and meta.json.
//
// File layout (after gunzip):
//   'CMB1' | u32 headerBytes | header JSON (utf8, padded to 4) | blob
//   header.chunks[i] = { cx, cz, origin:[x,y,z], scale, verts, tris, indexSize,
//                        pos:[offset,bytes], col:[offset,bytes], idx:[offset,bytes],   (offsets into blob)
//                        bld:[[footprint id, triStart, triCount], ...] }  — each building's triangles are one run
//                        (footprint ids of footprints.bin.gz; the runtime drops runs of hidden buildings, §5.6)
//   pos: meshopt vertex stream, u16 x,y,z,u (8 B/vertex)  -> local = origin + q * scale;
//        u = metres along the wall plane × 100 (window shader), 0 on roofs
//   col: meshopt vertex stream, u8 r,g,b (sRGB), info (kind << 6 | seed) (4 B/vertex)
//   idx: meshopt index stream (triangle list, indexSize 2 or 4 bytes)
//   ext: meshopt vertex stream, u16 v, u16 flags, u16 dtop, u16 hroof (8 B/vertex) — facade shader attributes:
//        v = (metres above the facade's street level + 100) × 100 (walls) / across-axis metres (shed roofs);
//        flags = bay width cm (bits 0-9) | 1<<10 shopfront | 1<<11 shed roof | 1<<12 facade (v valid)
//        H = facade height (top - street level) × 100 (walls, constant per facade); hroof = roof height above the
//        DTM × 2 (roofs, 0.5 m steps)
//        (on windowed walls, u = bay units × 100 instead of metres)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { outward } from './outward.mjs';
import { undouble } from './undouble.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAW = path.join(ROOT, 'data-raw', 'buildings', 'build');
const OUT = path.join(ROOT, 'public', 'data', 'buildings');

await MeshoptEncoder.ready;
const index = JSON.parse(fs.readFileSync(path.join(RAW, 'chunks.json'), 'utf8'));
const raw = fs.readFileSync(path.join(RAW, 'chunks.bin'));
const view = (off, bytes, T) => new T(raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + bytes));

const parts = [];
let blobLen = 0;
const chunks = [];
let totalTris = 0, totalVerts = 0;
const doubled = {};
const meshes = index.chunks.map((c) => ({ pos: view(c.pos[0], c.pos[1], Float32Array), col: view(c.col[0], c.col[1], Uint8Array), idx: view(c.idx[0], c.idx[1], Uint32Array),
  ext: c.ext ? view(c.ext[0], c.ext[1], Uint16Array) : new Uint16Array(c.verts * 4) }));
const facing = outward(meshes);          // over all chunks at once: before walls that stand twice are looked for
for (const [k, c] of index.chunks.entries()) {
  let { pos, col, idx, ext } = meshes[k];
  if (c.bld) {
    if (c.bld.reduce((a, r) => a + r[2], 0) !== idx.length / 3) throw new Error(`encode: triangles without a building in chunk ${c.cx},${c.cz}`);
    const u = undouble({ pos, col, ext, idx, bld: c.bld });
    ({ pos, col, ext, idx } = u); c.bld = u.bld; c.verts = u.verts;
    for (const k of Object.keys(u.stats)) doubled[k] = (doubled[k] || 0) + u.stats[k];
  }
  const n = c.verts;
  // building (footprint id) per triangle, from build.py's contiguous runs [id, triStart, triCount]
  const nT = idx.length / 3;
  const tb = new Int32Array(nT).fill(-1);
  const bldOrder = new Map();
  for (const [id, s, n] of c.bld || []) { tb.fill(id, s, s + n); if (!bldOrder.has(id)) bldOrder.set(id, bldOrder.size); }
  const orig = idx.slice();
  // optimise for vertex cache + fetch (reorders triangles across buildings)
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, false);
  // then regroup the triangles by building (stable: keeps the cache order inside each building) so a
  // building's render geometry is one index range the runtime can drop (ARCHITECTURE §5.6)
  let bld = null;
  if (c.bld) {
    const triKey = (a, b, d) => { const m = [a, b, d].sort((x, y) => x - y); return `${m[0]},${m[1]},${m[2]}`; };
    const owner = new Map();
    for (let t = 0; t < nT; t++) {
      const k = triKey(remap[orig[3 * t]], remap[orig[3 * t + 1]], remap[orig[3 * t + 2]]);
      const l = owner.get(k); if (l) l.push(tb[t]); else owner.set(k, [tb[t]]);
    }
    const newB = new Int32Array(nT);
    for (let t = 0; t < nT; t++) {
      const l = owner.get(triKey(idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]));
      newB[t] = l && l.length ? l.shift() : -1;
      if (newB[t] < 0) throw new Error(`encode: lost the building of a triangle in chunk ${c.cx},${c.cz}`);
    }
    const order = Array.from({ length: nT }, (_, t) => t).sort((x, y) => (bldOrder.get(newB[x]) - bldOrder.get(newB[y])) || (x - y));
    const sorted = new Uint32Array(idx.length);
    bld = [];
    for (let k = 0; k < nT; k++) {
      const t = order[k];
      sorted[3 * k] = idx[3 * t]; sorted[3 * k + 1] = idx[3 * t + 1]; sorted[3 * k + 2] = idx[3 * t + 2];
      const last = bld[bld.length - 1];
      if (last && last[0] === newB[t]) last[2]++; else bld.push([newB[t], k, 1]);
    }
    idx.set(sorted);
  }
  const P = new Float32Array(unique * 4);
  const C = new Uint8Array(unique * 4);
  const X = new Uint16Array(unique * 4);
  for (let i = 0; i < n; i++) {
    const r = remap[i];
    if (r === 0xffffffff) continue;
    for (let k = 0; k < 4; k++) P[4 * r + k] = pos[4 * i + k];
    for (let k = 0; k < 4; k++) X[4 * r + k] = ext[4 * i + k];
    C[4 * r] = col[4 * i]; C[4 * r + 1] = col[4 * i + 1]; C[4 * r + 2] = col[4 * i + 2]; C[4 * r + 3] = col[4 * i + 3];
  }
  // quantize to u16 (1 cm, or coarser if the chunk spans > 655 m)
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < unique; i++) for (let k = 0; k < 3; k++) {
    const v = P[4 * i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v;
  }
  const origin = min.map((v) => Math.floor(v));
  const span = Math.max(...max.map((v, k) => v - origin[k]));
  const scale = span < 655 ? 0.01 : Math.ceil(span / 655 * 100) / 10000;
  const Q = new Uint16Array(unique * 4);
  for (let i = 0; i < unique; i++) {
    for (let k = 0; k < 3; k++) Q[4 * i + k] = Math.min(65535, Math.max(0, Math.round((P[4 * i + k] - origin[k]) / scale)));
    Q[4 * i + 3] = Math.min(65535, Math.max(0, Math.round(P[4 * i + 3] * 100))); // wall u, 1 cm
  }
  const indexSize = unique < 65536 ? 2 : 4;
  const I = indexSize === 2 ? Uint16Array.from(idx) : idx;
  const encPos = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(Q.buffer), unique, 8);
  const encCol = MeshoptEncoder.encodeVertexBuffer(C, unique, 4);
  const encExt = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(X.buffer), unique, 8);
  const encIdx = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer, I.byteOffset, I.byteLength), I.length, indexSize);
  const entry = { cx: c.cx, cz: c.cz, origin, scale, verts: unique, tris: idx.length / 3, indexSize };
  if (bld) entry.bld = bld; // [[footprint id, triStart, triCount], ...] — one run per building
  for (const [name, enc] of [['pos', encPos], ['col', encCol], ['idx', encIdx], ['ext', encExt]]) {
    entry[name] = [blobLen, enc.byteLength];
    parts.push(enc);
    blobLen += enc.byteLength;
    const pad = (4 - (blobLen % 4)) % 4;
    if (pad) { parts.push(new Uint8Array(pad)); blobLen += pad; }
  }
  chunks.push(entry);
  totalTris += entry.tris; totalVerts += unique;
}

const header = Buffer.from(JSON.stringify({ version: 2, extStride: 8, chunks }), 'utf8');
const hpad = (4 - (header.length % 4)) % 4;
const head = Buffer.alloc(8);
head.write('CMB1', 0, 'ascii');
head.writeUInt32LE(header.length + hpad, 4);
const file = Buffer.concat([head, header, Buffer.alloc(hpad, 0x20), ...parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))]);
const gz = zlib.gzipSync(file, { level: 9 });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'buildings.bin.gz'), gz);

const meta = JSON.parse(fs.readFileSync(path.join(RAW, 'meta.partial.json'), 'utf8'));
const fpBytes = fs.statSync(path.join(OUT, 'footprints.bin.gz')).size;
meta.mesh = {
  file: 'buildings/buildings.bin.gz', bytes: gz.length, rawBytes: file.length,
  chunks: chunks.length, triangles: totalTris, vertices: totalVerts,
};
meta.footprints = { file: 'buildings/footprints.bin.gz', bytes: fpBytes };
meta.totalBytes = gz.length + fpBytes;
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
console.log("walls turned to the outside:", JSON.stringify(facing));
console.log("doubled walls:", JSON.stringify(doubled));
console.log(JSON.stringify({ chunks: chunks.length, tris: totalTris, verts: totalVerts, meshopt: file.length, gz: gz.length, footprints: fpBytes }));
