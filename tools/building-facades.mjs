// Building façades from the render mesh (public/data/buildings/buildings.bin.gz), for pipeline/walls/build.py:
// open structures (car parks, esplanade lids such as Montbenon 1038) have no footprint ring or collider, but
// their walls are in the mesh. Prints JSON [[x0, z0, x1, z1, yLo, yHi], ...]: the plan edge of every
// near-vertical triangle at least 2 m tall, merged per building only by being many short segments.
//   node tools/building-facades.mjs > out.json
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

await MeshoptDecoder.ready;
let buf = fs.readFileSync(new URL('../public/data/buildings/buildings.bin.gz', import.meta.url));
if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
const dv = new DataView(bytes.buffer, bytes.byteOffset);
const len = dv.getUint32(4, true);
const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
const base = 8 + len;
const out = [];
for (const c of header.chunks) {
  const src = (r) => bytes.subarray(base + r[0], base + r[0] + r[1]);
  const pos = new Uint16Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
  const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
  const s = c.scale;
  const P = (v, a) => c.origin[a] + pos[4 * v + a] * s;
  for (let t = 0; t < c.tris; t++) {
    const a = idx[3 * t], b = idx[3 * t + 1], d = idx[3 * t + 2];
    const xs = [P(a, 0), P(b, 0), P(d, 0)], ys = [P(a, 1), P(b, 1), P(d, 1)], zs = [P(a, 2), P(b, 2), P(d, 2)];
    const ux = xs[1] - xs[0], uy = ys[1] - ys[0], uz = zs[1] - zs[0];
    const vx = xs[2] - xs[0], vy = ys[2] - ys[0], vz = zs[2] - zs[0];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-6 || Math.abs(ny) / nl > 0.2) continue; // walls only
    const yLo = Math.min(...ys), yHi = Math.max(...ys);
    if (yHi - yLo < 2) continue;
    // plan extent of the triangle: its two most distant plan points
    let best = -1, e = [0, 1];
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const dd = Math.hypot(xs[i] - xs[j], zs[i] - zs[j]);
      if (dd > best) { best = dd; e = [i, j]; }
    }
    if (best < 0.3) continue;
    out.push([xs[e[0]], zs[e[0]], xs[e[1]], zs[e[1]], yLo, yHi].map((v) => Math.round(v * 10) / 10));
  }
}
process.stdout.write(JSON.stringify(out));
