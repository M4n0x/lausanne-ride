// Dev helper: decode buildings.bin.gz and dump triangles inside bboxes (for hero placement analysis).
// node pipeline/heroes/dump-buildings.mjs x0 z0 x1 z1 out.json
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const [x0, z0, x1, z1] = process.argv.slice(2, 6).map(Number);
const out = process.argv[7 - 1 + 1] || process.argv[6];
let buf = fs.readFileSync(new URL('../../public/data/buildings/buildings.bin.gz', import.meta.url));
if (buf[0] === 0x1f) buf = zlib.gunzipSync(buf);
const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
const dv = new DataView(bytes.buffer, bytes.byteOffset);
const len = dv.getUint32(4, true);
const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
const blobOffset = 8 + len;
await MeshoptDecoder.ready;
const tris = [];
for (const c of header.chunks) {
  const src = (r) => bytes.subarray(blobOffset + r[0], blobOffset + r[0] + r[1]);
  const pos = new Uint16Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
  const col = new Uint8Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
  const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
  const P = (i) => [c.origin[0] + pos[4 * i] * c.scale, c.origin[1] + pos[4 * i + 1] * c.scale, c.origin[2] + pos[4 * i + 2] * c.scale];
  for (let t = 0; t < c.tris; t++) {
    const v = [P(idx[3 * t]), P(idx[3 * t + 1]), P(idx[3 * t + 2])];
    const cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
    if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
    const a = idx[3 * t];
    tris.push({ v: v.map((p) => p.map((q) => +q.toFixed(2))), info: col[4 * a + 3], rgb: [col[4 * a], col[4 * a + 1], col[4 * a + 2]] });
  }
}
fs.writeFileSync(out, JSON.stringify(tris));
console.log(tris.length, 'tris');
