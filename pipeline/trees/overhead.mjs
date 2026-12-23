// Things a trunk must not run through: drawn roofs (buildings, canopies, sheds, open slabs) and shop awnings.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { parseDetails } from '../../src/world/buildings/details.js';

const read = (p) => { const b = gunzipSync(fs.readFileSync(new URL(`../../public/data/${p}`, import.meta.url))); return new Uint8Array(b); };
const CELL = 4;

export async function loadOverhead() {
  await MeshoptDecoder.ready;
  const bytes = read('buildings/buildings.bin.gz');
  const len = new DataView(bytes.buffer).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
  const src = (r) => bytes.subarray(8 + len + r[0], 8 + len + r[0] + r[1]);
  const roofs = new Map();
  for (const c of header.chunks) {
    const pos = new Uint16Array(c.verts * 4), idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
    for (let t = 0; t < idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => [0, 1, 2].map((a) => c.origin[a] + pos[idx[t + k] * 4 + a] * c.scale));
      const xs = v.map((p) => p[0]), zs = v.map((p) => p[2]);
      // walls have no plan area
      if (Math.abs((xs[1] - xs[0]) * (zs[2] - zs[0]) - (xs[2] - xs[0]) * (zs[1] - zs[0])) < 0.2) continue;
      const tri = { ring: v.flatMap((p) => [p[0], p[2]]), y: Math.max(...v.map((p) => p[1])) };
      for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++)
        for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) {
          const k = `${i},${j}`; if (!roofs.has(k)) roofs.set(k, []); roofs.get(k).push(tri);
        }
    }
  }
  const d = read('buildings/details.bin.gz');
  const data = parseDetails(d.buffer);
  const awnings = [];
  for (let i = 0; i < data.n; i++) if (data.kind[i] === 1) awnings.push({ x: data.x[i], z: data.z[i], h: data.h[i], w: data.w[i] });
  return { roofs, awnings, CELL };
}
