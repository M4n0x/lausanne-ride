// Pipeline helper: swissBUILDINGS3D LOD2 triangles and footprints per footprint id (Node only).
// Uses header chunk.bld = [[id, triStart, triCount], ...] of public/data/buildings/buildings.bin.gz.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { parseFootprints } from '../../src/world/buildings/colliders.js';

const root = new URL('../../public/data/buildings/', import.meta.url);
const gunzip = (b) => (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b);

/** Map id -> [{v:[[x,y,z]×3], kind}] for the given ids. */
export async function lod2ById(ids) {
  const want = new Set(ids);
  const buf = gunzip(fs.readFileSync(new URL('buildings.bin.gz', root)));
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
  const blob = 8 + len;
  await MeshoptDecoder.ready;
  const out = new Map();
  for (const c of header.chunks) {
    const runs = (c.bld || []).filter((r) => want.has(r[0]));
    if (!runs.length) continue;
    const src = (r) => bytes.subarray(blob + r[0], blob + r[0] + r[1]);
    const pos = new Uint16Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
    const col = new Uint8Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
    const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
    const P = (i) => [c.origin[0] + pos[4 * i] * c.scale, c.origin[1] + pos[4 * i + 1] * c.scale, c.origin[2] + pos[4 * i + 2] * c.scale];
    for (const [id, t0, n] of runs) {
      if (!out.has(id)) out.set(id, []);
      const list = out.get(id);
      for (let t = t0; t < t0 + n; t++) list.push({ v: [P(idx[3 * t]), P(idx[3 * t + 1]), P(idx[3 * t + 2])], kind: col[4 * idx[3 * t] + 3] >> 6 });
    }
  }
  return out;
}

/** Map id -> {id, yMin, yMax, ring:[x,z,...]} */
export function footprints(ids) {
  const want = new Set(ids);
  const b = gunzip(fs.readFileSync(new URL('footprints.bin.gz', root)));
  const rings = parseFootprints(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const m = new Map();
  for (const r of rings) if (want.has(r.id)) m.set(r.id, { id: r.id, yMin: r.yMin, yMax: r.yMax, ring: Array.from(r.ring) });
  return m;
}
