// Dev helper: wall facets + roof planes of the LOD2 triangles inside a polygon.
// node pipeline/hero-palud/analyze.mjs hdv|rumine
import fs from 'node:fs';
import { wallFacets, triNormal } from '../heroes/facets.mjs';
const which = process.argv[2];
const T = JSON.parse(fs.readFileSync(new URL(`../../data-raw/hero-palud/lod2-${which}.json`, import.meta.url)));
const POLY = {
  hdv: [[-89.9,-867.5],[-101.8,-855.2],[-110,-848.8],[-111.6,-847.9],[-110.6,-847.2],[-99.8,-832.7],[-99.3,-832.2],[-96.4,-828.3],[-100.6,-825.8],[-96.9,-819.1],[-95.6,-817.5],[-86.4,-821.9],[-83.8,-823.1],[-75.1,-827],[-75.4,-829],[-69.5,-831.9],[-62.4,-836.7],[-72.1,-849.5],[-73.3,-850.4],[-89.9,-867.5]],
  rumine: [[-9.7,-968.2],[-3.8,-981.2],[-4.8,-981.7],[39.2,-1078.7],[40,-1078.4],[45.9,-1091.4],[8.4,-1108.4],[2.7,-1095.5],[4.7,-1094.6],[-8.8,-1064.9],[-9.1,-1064.3],[-11.2,-1065.2],[-13,-1061.1],[-24.7,-1066.4],[-31.9,-1050.5],[-37.5,-1038.1],[-25.7,-1032.7],[-27.6,-1028.5],[-25.5,-1027.6],[-39.3,-997.2],[-41.4,-998.2],[-47.3,-985.2],[-29.1,-976.9],[-23.2,-974.3],[-9.7,-968.2]],
}[which];
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const near = (x, z) => { if (inPoly(x, z, POLY)) return true; for (const [dx, dz] of [[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]) if (inPoly(x + dx, z + dz, POLY)) return true; return false; };
const tris = T.filter((t) => near((t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3));
console.log('tris', tris.length);
const F = wallFacets(tris.map((t) => ({ v: t.v })));
for (const g of F.slice(0, 40)) {
  if (g.area < 15) continue;
  const a = g.point(g.u0, 0), b = g.point(g.u1, 0);
  console.log(`wall h=${(g.heading * 180 / Math.PI).toFixed(1)}° len=${(g.u1 - g.u0).toFixed(1)} y=${g.y0.toFixed(1)}..${g.y1.toFixed(1)} area=${g.area.toFixed(0)} from ${a[0].toFixed(1)},${a[2].toFixed(1)} to ${b[0].toFixed(1)},${b[2].toFixed(1)}`);
}
// roof planes
const roofs = [];
for (const t of tris) {
  const tn = triNormal(t.v); if (!tn || tn.n[1] < 0.08) continue;
  const n = tn.n; const d = n[0] * t.v[0][0] + n[1] * t.v[0][1] + n[2] * t.v[0][2];
  let g = roofs.find((r) => r.n[0] * n[0] + r.n[1] * n[1] + r.n[2] * n[2] > 0.999 && Math.abs(r.d - d) < 0.3);
  if (!g) { g = { n, d, area: 0, pts: [] }; roofs.push(g); }
  g.area += tn.area; g.pts.push(...t.v);
}
roofs.sort((a, b) => b.area - a.area);
for (const r of roofs.slice(0, 24)) {
  const ys = r.pts.map((p) => p[1]); const xs = r.pts.map((p) => p[0]); const zs = r.pts.map((p) => p[2]);
  const slope = Math.acos(r.n[1]) * 180 / Math.PI; const az = Math.atan2(r.n[0], -r.n[2]) * 180 / Math.PI;
  console.log(`roof area=${r.area.toFixed(0)} slope=${slope.toFixed(0)}° faces=${az.toFixed(0)}° y=${Math.min(...ys).toFixed(1)}..${Math.max(...ys).toFixed(1)} x=${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)} z=${Math.min(...zs).toFixed(0)}..${Math.max(...zs).toFixed(0)}`);
}
