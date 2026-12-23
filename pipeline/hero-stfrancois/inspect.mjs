// Dev helper: list the LOD2 wall facets of a footprint id. node pipeline/hero-stfrancois/inspect.mjs <id> [minArea]
import { loadFootprints, massing } from './massing.mjs';
const id = Number(process.argv[2]), minA = Number(process.argv[3] ?? 15);
const m = await massing([id], loadFootprints());
console.log(`id ${id}: ${m.walls.length} wall tris, ${m.roofs.length} roof tris, bbox ${m.bbox.map((v) => v.toFixed(0))}`);
m.facets.forEach((g, i) => {
  if (g.area < minA) return;
  const a = g.point(g.u0, 0), b = g.point(g.u1, 0);
  const hd = ((g.heading * 180) / Math.PI + 360) % 360;
  console.log(`#${i} hd ${hd.toFixed(0).padStart(3)} area ${g.area.toFixed(0).padStart(5)} len ${(g.u1 - g.u0).toFixed(1).padStart(5)} y ${g.y0.toFixed(1)}..${g.y1.toFixed(1)}  (${a[0].toFixed(1)},${a[2].toFixed(1)})→(${b[0].toFixed(1)},${b[2].toFixed(1)})`);
});
