// Which building wall does a QA view look at? node probe.mjs x z heading [side -1|0|1] -> first wall hits along the ray
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
await MeshoptDecoder.ready;
let buf = fs.readFileSync(new URL('../../../public/data/buildings/buildings.bin.gz', import.meta.url));
if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
const dv = new DataView(bytes.buffer, bytes.byteOffset);
const len = dv.getUint32(4, true);
const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
const base = 8 + len;
const [x0, z0, h, side = 0] = process.argv.slice(2).map(Number);
const a = h + side * Math.PI / 2;
const dx = Math.sin(a), dz = -Math.cos(a);
const hits = [];
for (const c of header.chunks) {
  if (Math.abs(-1250 + c.cx * 250 + 125 - x0) > 400 || Math.abs(-1500 + c.cz * 250 + 125 - z0) > 400) continue;
  const src = (r) => bytes.subarray(base + r[0], base + r[0] + r[1]);
  const pos = new Uint16Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
  const col = new Uint8Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
  const ext = new Uint16Array(c.verts * 4);
  if (c.ext) MeshoptDecoder.decodeVertexBuffer(new Uint8Array(ext.buffer), c.verts, 8, src(c.ext));
  const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
  const s = c.scale, P = (v, k) => c.origin[k] + pos[4 * v + k] * s;
  const bid = (t) => { for (const [id, s0, n] of c.bld || []) if (t >= s0 && t < s0 + n) return id; return -1; };
  for (let t = 0; t < c.tris; t++) {
    const v = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
    const ys = v.map((q) => P(q, 1));
    if (Math.max(...ys) - Math.min(...ys) < 2) continue;
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const ax = P(v[i], 0), az = P(v[i], 2), bx = P(v[j], 0), bz = P(v[j], 2);
      const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const tt = ((ax - x0) * ez - (az - z0) * ex) / den, u = ((ax - x0) * dz - (az - z0) * dx) / den;
      if (tt > 0 && tt < 120 && u >= 0 && u <= 1) {
        const q = v[0], info = col[4 * q + 3], fl = ext[4 * q + 1];
        hits.push({ d: +tt.toFixed(1), id: bid(t), kind: info >> 6, seed: info & 63, rgb: [col[4*q], col[4*q+1], col[4*q+2]],
          bay: (fl % 1024) / 100, shop: (fl >> 10) & 1, shed: (fl >> 11) & 1, facade: (fl >> 12) & 1, tall: (fl >> 13) & 1, balc: (fl >> 14) & 1, stoneM: fl >> 15,
          H: (ext[4 * q + 2] % 8192) * 0.05, era: Math.floor(ext[4 * q + 2] / 8192), y: [Math.min(...ys), Math.max(...ys)].map((y) => +y.toFixed(1)) });
        break;
      }
    }
  }
}
hits.sort((p, q) => p.d - q.d);
const seen = new Set();
for (const hh of hits) { const k = `${hh.id}|${hh.kind}|${hh.bay}|${hh.facade}`; if (seen.has(k)) continue; seen.add(k); console.log(JSON.stringify(hh)); if (seen.size > 6) break; }
