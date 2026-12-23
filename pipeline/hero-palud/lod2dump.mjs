// Dev helper: cache LOD2 triangles of a bbox to data-raw/hero-palud/lod2-<name>.json and summarise.
// node pipeline/hero-palud/lod2dump.mjs name x0 z0 x1 z1
import fs from 'node:fs';
import { lod2Triangles } from '../heroes/lod2.mjs';
import { wallFacets } from '../heroes/facets.mjs';
const [name, ...b] = process.argv.slice(2); const [x0, z0, x1, z1] = b.map(Number);
const T = (await lod2Triangles(x0, z0, x1, z1)).map((t) => ({ v: t.v.map((p) => p.map((v) => +v.toFixed(2))), info: t.kind, rgb: t.rgb }));
fs.writeFileSync(new URL(`../../data-raw/hero-palud/lod2-${name}.json`, import.meta.url), JSON.stringify(T));
let ymin = 1e9, ymax = -1e9; for (const t of T) for (const p of t.v) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
console.log(name, 'tris', T.length, 'y', ymin.toFixed(1), ymax.toFixed(1));
for (const g of wallFacets(T).filter((g) => g.area > 20).slice(0, 14)) {
  const a = g.point(g.u0, 0), c = g.point(g.u1, 0);
  console.log(` wall h=${(g.heading * 180 / Math.PI).toFixed(0)} len=${(g.u1 - g.u0).toFixed(1)} y=${g.y0.toFixed(1)}..${g.y1.toFixed(1)} ${a[0].toFixed(1)},${a[2].toFixed(1)} -> ${c[0].toFixed(1)},${c[2].toFixed(1)}`);
}
const roofs = T.filter((t) => { const [a, b, c] = t.v; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; return Math.abs(ny) / Math.hypot(nx, ny, nz) > 0.25; });
const pts = new Map(); for (const t of roofs) for (const p of t.v) pts.set(p.join(','), p);
console.log(' roof verts', [...pts.values()].sort((a, b) => b[1] - a[1]).slice(0, 40).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' | '));
