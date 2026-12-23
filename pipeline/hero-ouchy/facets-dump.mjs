// Dev helper: wall facets of the LOD2 triangles inside footprint id(s). node facets-dump.mjs id[,id] [minArea]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { lod2Triangles } from '../heroes/lod2.mjs';
import { wallFacets, triNormal } from '../heroes/facets.mjs';
const ids = process.argv[2].split(',').map(Number), minA = +(process.argv[3] ?? 5);
let buf = fs.readFileSync(new URL('../../public/data/buildings/footprints.bin.gz', import.meta.url));
if (buf[0] === 0x1f) buf = zlib.gunzipSync(buf);
const rings = parseFootprints(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)).filter((r) => ids.includes(r.id));
let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
for (const r of rings) for (let i = 0; i < r.ring.length; i += 2) { x0 = Math.min(x0, r.ring[i]); x1 = Math.max(x1, r.ring[i]); z0 = Math.min(z0, r.ring[i + 1]); z1 = Math.max(z1, r.ring[i + 1]); }
console.log('bbox', x0.toFixed(1), z0.toFixed(1), x1.toFixed(1), z1.toFixed(1), 'rings', rings.length, rings.map((r) => r.ring.length / 2));
const tris = await lod2Triangles(x0 - 3, z0 - 3, x1 + 3, z1 + 3);
const walls = tris.filter((t) => { const n = triNormal(t.v); return n && Math.abs(n.n[1]) <= 0.08; });
const roofs = tris.filter((t) => { const n = triNormal(t.v); return n && Math.abs(n.n[1]) > 0.08; });
console.log('tris', tris.length, 'walls', walls.length, 'roofs', roofs.length);
for (const g of wallFacets(walls)) {
  if (g.area < minA) continue;
  const p0 = g.point(g.u0, 0), p1 = g.point(g.u1, 0);
  console.log(`h=${(g.heading * 180 / Math.PI).toFixed(0).padStart(4)} len=${(g.u1 - g.u0).toFixed(1).padStart(5)} y=${g.y0.toFixed(1)}..${g.y1.toFixed(1)} A=${g.area.toFixed(0)} from(${p0[0].toFixed(1)},${p0[2].toFixed(1)}) to(${p1[0].toFixed(1)},${p1[2].toFixed(1)})`);
}
