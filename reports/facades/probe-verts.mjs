// Debug: list building vertices inside a box: node reports/facades/probe-verts.mjs x0 x1 z0 z1 y0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assets from '../../src/core/assets.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/buildings/meta.json'), 'utf8'));
const [x0, x1, z0, z1, y0] = process.argv.slice(2).map(Number);
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const buf = await assets.loadBinary(meta.mesh.file);
const dv = new DataView(buf);
const len = dv.getUint32(4, true);
const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
const blob = new Uint8Array(buf, 8 + len);
const src = (r) => blob.subarray(r[0], r[0] + r[1]);
const hist = {};
for (const c of header.chunks) {
  const pos = new Uint16Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
  const col = new Uint8Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
  const ext = new Uint16Array(c.verts * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(ext.buffer), c.verts, 8, src(c.ext));
  for (let i = 0; i < c.verts; i++) {
    const x = c.origin[0] + pos[4 * i] * c.scale, y = c.origin[1] + pos[4 * i + 1] * c.scale, z = c.origin[2] + pos[4 * i + 2] * c.scale;
    if (x < x0 || x > x1 || z < z0 || z > z1 || y < y0) continue;
    const k = `kind${col[4 * i + 3] >> 6} rgb${col[4 * i]},${col[4 * i + 1]},${col[4 * i + 2]} mat${ext[4 * i + 3] >> 12} era${ext[4 * i + 2] >> 13} y${Math.round(y / 5) * 5}`;
    hist[k] = (hist[k] || 0) + 1;
  }
}
for (const [k, v] of Object.entries(hist).sort()) console.log(k, v);
