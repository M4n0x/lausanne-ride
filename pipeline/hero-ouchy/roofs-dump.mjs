// Dev helper: planar roof groups of LOD2 triangles in bbox. node roofs-dump.mjs x0 z0 x1 z1 [minArea]
import { lod2Triangles } from '../heroes/lod2.mjs';
import { triNormal } from '../heroes/facets.mjs';
const [x0, z0, x1, z1] = process.argv.slice(2, 6).map(Number), minA = +(process.argv[6] ?? 4);
const tris = await lod2Triangles(x0, z0, x1, z1);
const groups = [];
for (const t of tris) {
  const tn = triNormal(t.v); if (!tn || Math.abs(tn.n[1]) <= 0.08) continue;
  const d = tn.n[0] * t.v[0][0] + tn.n[1] * t.v[0][1] + tn.n[2] * t.v[0][2];
  let g = groups.find((g) => g.n[0] * tn.n[0] + g.n[1] * tn.n[1] + g.n[2] * tn.n[2] > 0.999 && Math.abs(g.d - d) < 0.3);
  if (!g) groups.push(g = { n: tn.n, d, area: 0, pts: [] });
  g.area += tn.area; g.pts.push(...t.v);
}
for (const g of groups.sort((a, b) => b.area - a.area)) {
  if (g.area < minA) continue;
  const ys = g.pts.map((p) => p[1]), xs = g.pts.map((p) => p[0]), zs = g.pts.map((p) => p[2]);
  const slope = Math.acos(Math.abs(g.n[1])) * 180 / Math.PI, az = Math.atan2(g.n[0], -g.n[2]) * 180 / Math.PI;
  console.log(`slope=${slope.toFixed(0).padStart(3)} az=${az.toFixed(0).padStart(4)} A=${g.area.toFixed(0).padStart(4)} y=${Math.min(...ys).toFixed(1)}..${Math.max(...ys).toFixed(1)} x=${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)} z=${Math.min(...zs).toFixed(0)}..${Math.max(...zs).toFixed(0)}`);
}
