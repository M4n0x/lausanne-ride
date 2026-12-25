// Decode swissBUILDINGS3D LOD2 triangles from public/data/buildings/buildings.bin.gz (pipeline helper).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** All triangles whose centroid is inside [x0,x1]×[z0,z1]: [{v:[[x,y,z]×3], kind, rgb, id: footprint id of their building}] */
export async function lod2Triangles(x0, z0, x1, z1) {
  let buf = fs.readFileSync(new URL('../../public/data/buildings/buildings.bin.gz', import.meta.url));
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
  const blob = 8 + len;
  await MeshoptDecoder.ready;
  const out = [];
  for (const c of header.chunks) {
    const src = (r) => bytes.subarray(blob + r[0], blob + r[0] + r[1]);
    const pos = new Uint16Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
    const col = new Uint8Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
    const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
    const P = (i) => [c.origin[0] + pos[4 * i] * c.scale, c.origin[1] + pos[4 * i + 1] * c.scale, c.origin[2] + pos[4 * i + 2] * c.scale];
    const own = new Int32Array(c.tris).fill(-1);
    for (const [id, a, n] of c.bld ?? []) own.fill(id, a, a + n);
    for (let t = 0; t < c.tris; t++) {
      const v = [P(idx[3 * t]), P(idx[3 * t + 1]), P(idx[3 * t + 2])];
      const cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
      if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
      const a = idx[3 * t];
      out.push({ v, kind: col[4 * a + 3] >> 6, rgb: [col[4 * a], col[4 * a + 1], col[4 * a + 2]], id: own[t] });
    }
  }
  return out;
}

/** Height of the topmost triangle above (x, z), or null. */
export function topAt(tris, x, z, filter = () => true) {
  let best = null;
  for (const t of tris) {
    if (!filter(t)) continue;
    const [a, b, c] = t.v;
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d;
    const l2 = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    if (l1 < -1e-6 || l2 < -1e-6 || l1 + l2 > 1 + 1e-6) continue;
    const y = a[1] + l1 * (b[1] - a[1]) + l2 * (c[1] - a[1]);
    if (best === null || y > best) best = y;
  }
  return best;
}
