#!/usr/bin/env node
// Canopy posts out of the open stairs: canopy_posts() in build.py sets them on a regular grid, and three of the bus
// stop canopy at Chauderon came down inside the stair of the underpass. They move sideways to just behind the parapet
// (the same rule as `beside_wells` in pipeline/metro/wells.py, which a full build uses). Edits the shipped
// buildings.bin.gz only: the vertex positions of the chunks concerned; every other byte of the content stays.
//   node pipeline/buildings/well_posts.mjs [--dry]      (after pipeline/metro/build.py; idempotent)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const DIR = new URL('../../public/data/', import.meta.url).pathname, FILE = DIR + 'buildings/buildings.bin.gz';
const CLEAR = 0.3, MOUTH = 1, POST = 0.32; // m: post axis beyond the parapet, free in front of the stair, largest side of a post
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const wells = JSON.parse(fs.readFileSync(DIR + 'metro/metro.json')).stairwells.filter((w) => w.underpass);
const raw = zlib.gunzipSync(fs.readFileSync(FILE)), hb = raw.readUInt32LE(4), head = JSON.parse(raw.subarray(8, 8 + hb)), blob = raw.subarray(8 + hb);
const parts = [];
let len = 0, moved = 0;
for (const c of head.chunks) {
  const P = new Uint8Array(c.verts * 8), I8 = new Uint8Array(c.tris * 3 * c.indexSize);
  MeshoptDecoder.decodeVertexBuffer(P, c.verts, 8, blob.subarray(c.pos[0], c.pos[0] + c.pos[1]));
  MeshoptDecoder.decodeIndexBuffer(I8, c.tris * 3, c.indexSize, blob.subarray(c.idx[0], c.idx[0] + c.idx[1]));
  const q = new Uint16Array(P.buffer), I = c.indexSize === 2 ? new Uint16Array(I8.buffer) : new Uint32Array(I8.buffer);
  const X = (i) => c.origin[0] + q[4 * i] * c.scale, Y = (i) => c.origin[1] + q[4 * i + 1] * c.scale, Z = (i) => c.origin[2] + q[4 * i + 2] * c.scale;
  let touched = 0;
  for (const w of wells) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), tx = (w.b[0] - w.a[0]) / L, tz = (w.b[1] - w.a[1]) / L;
    for (const [, s, n] of c.bld ?? []) {
      // posts of this building in the cut: upright triangles no wider than a post, grouped by where they stand
      const posts = [];
      for (let t = s; t < s + n; t++) {
        const v = [I[3 * t], I[3 * t + 1], I[3 * t + 2]], x = v.map(X), y = v.map(Y), z = v.map(Z), span = (a) => Math.max(...a) - Math.min(...a);
        if (Math.hypot(span(x), span(z)) > POST || span(y) < 2) continue;
        const cx = (Math.min(...x) + Math.max(...x)) / 2, cz = (Math.min(...z) + Math.max(...z)) / 2;
        const p = posts.find((o) => Math.hypot(o.x - cx, o.z - cz) < POST);
        if (p) { p.n++; for (const i of v) p.v.add(i); } else posts.push({ x: cx, z: cz, n: 1, v: new Set(v) });
      }
      for (const p of posts) {
        if (p.n !== 8) continue; // four sides of two triangles
        let x = 0, z = 0; for (const i of p.v) { x += X(i) / p.v.size; z += Z(i) / p.v.size; }
        const u = (x - w.a[0]) * tx + (z - w.a[1]) * tz, v = (z - w.a[1]) * tx - (x - w.a[0]) * tz, to = w.w / 2 + CLEAR;
        if (u < -MOUTH || u > L + CLEAR || Math.abs(v) > to - 0.02) continue;
        const d = Math.sign(v || 1) * to - v;
        console.log(`${w.name}: post at ${x.toFixed(2)}, ${z.toFixed(2)} (${u.toFixed(1)} m along, ${v.toFixed(2)} m off the axis) moved ${d.toFixed(2)} m`);
        for (const i of p.v) { q[4 * i] += Math.round((-tz * d) / c.scale); q[4 * i + 2] += Math.round((tx * d) / c.scale); }
        touched++;
      }
    }
  }
  moved += touched;
  for (const k of ['pos', 'col', 'idx', 'ext']) {
    const b = touched && k === 'pos' ? MeshoptEncoder.encodeVertexBuffer(P, c.verts, 8) : blob.subarray(c[k][0], c[k][0] + c[k][1]);
    c[k] = [len, b.length];
    parts.push(b); len += b.length;
    const pad = (4 - (len % 4)) % 4;
    if (pad) { parts.push(new Uint8Array(pad)); len += pad; }
  }
}
if (moved && !process.argv.includes('--dry')) {
  const h = Buffer.from(JSON.stringify(head), 'utf8'), hpad = (4 - (h.length % 4)) % 4, pre = Buffer.alloc(8);
  pre.write('CMB1', 0, 'ascii'); pre.writeUInt32LE(h.length + hpad, 4);
  const file = Buffer.concat([pre, h, Buffer.alloc(hpad, 0x20), ...parts]), gz = zlib.gzipSync(file, { level: 9 });
  // three sizes in meta.json, as text: the rest of the file stays as it is
  const M = DIR + 'buildings/meta.json', meta = JSON.parse(fs.readFileSync(M));
  let text = fs.readFileSync(M, 'utf8');
  for (const [key, a, b] of [['bytes', meta.mesh.bytes, gz.length], ['rawBytes', meta.mesh.rawBytes, file.length], ['totalBytes', meta.totalBytes, meta.totalBytes + gz.length - meta.mesh.bytes]]) text = text.replace(`"${key}": ${a}`, `"${key}": ${b}`);
  fs.writeFileSync(FILE, gz); fs.writeFileSync(M, text);
}
console.log(`${moved} canopy posts moved out of the stairs`);
