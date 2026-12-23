// Decode swissBUILDINGS3D LOD2 triangles with their footprint ids (chunk.bld runs) from buildings.bin.gz.
// lod2ById(filter) → Map(id → [{v:[[x,y,z]×3], kind, rgb}]) for the chunks whose bbox test passes.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function lod2ById(x0, z0, x1, z1) {
  let buf = fs.readFileSync(new URL('../../public/data/buildings/buildings.bin.gz', import.meta.url));
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
  const blob = 8 + len;
  await MeshoptDecoder.ready;
  const out = new Map();
  for (const c of header.chunks) {
    if (!c.bld) continue;
    const src = (r) => bytes.subarray(blob + r[0], blob + r[0] + r[1]);
    const pos = new Uint16Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
    const col = new Uint8Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
    const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
    const P = (i) => [c.origin[0] + pos[4 * i] * c.scale, c.origin[1] + pos[4 * i + 1] * c.scale, c.origin[2] + pos[4 * i + 2] * c.scale];
    for (const [id, s0, n] of c.bld) {
      const list = [];
      let inside = false;
      for (let t = s0; t < s0 + n; t++) {
        const v = [P(idx[3 * t]), P(idx[3 * t + 1]), P(idx[3 * t + 2])];
        const cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
        if (cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1) inside = true;
        const a = idx[3 * t];
        list.push({ v, kind: col[4 * a + 3] >> 6, rgb: [col[4 * a], col[4 * a + 1], col[4 * a + 2]] });
      }
      if (inside) out.set(id, (out.get(id) || []).concat(list));
    }
  }
  return out;
}
