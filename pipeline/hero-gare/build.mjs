// Gare de Lausanne hero data → public/data/hero-gare/gare.json (≈ 20 KB).
//   node pipeline/hero-gare/build.mjs
//
// Sources (read only): swissBUILDINGS3D LOD2 in public/data/buildings/buildings.bin.gz (footprint ids via chunk.bld),
// the rail layer's platforms (public/data/rail/rail.json.gz), roads.json (ways that cross the building), the
// heightfield. Everything is expressed in the station's own frame: u = metres along the building (west → east),
// v = metres across (north → south, v = 0 on the north wing face), y = absolute height. See README.md.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { lod2ById } from './lod2ids.mjs';
import { wallFacets, triNormal } from '../heroes/facets.mjs';
import { decodeRail } from '../../src/world/rail/format.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { canopyColumns, makeFrame, platformAt } from '../../src/world/hero-gare/layout.js';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('public/data/hero-gare/gare.json', ROOT);
// swissBUILDINGS3D ids replaced by this layer (footprint ids of buildings/footprints.bin.gz, chunk.bld)
export const IDS = {
  station: 1359, // passenger building + west annex + platform 1 canopy
  marquee: 1347, // Place de la Gare marquee (roof-only)
  hall: 2779, // big platform hall (tracks 3–8) + its narrow east tail
  east1: 2796, // platform 5-6 east canopy
  east2: 2800, // platform 7-8 east canopy
  hut: 3139, // a container of the building years in front of the west wing, in the lane of 2020: nothing takes its place
};

const r2 = (v) => Math.round(v * 100) / 100;
const lod = await lod2ById(-700, -600, 0, 0);
for (const [k, id] of Object.entries(IDS)) if (!lod.has(id)) throw new Error(`LOD2 building ${k} (${id}) missing`);

// ---- frame: along the long walls of the passenger building, origin at the west end of the wing (u = 0) and on its north face (v = 0). Fixed, for what is
// measured by hand stands in it; the survey's walls are only asked whether they still stand there (their pieces change with every build of the houses, w19).
const TH = 0.217784, C = Math.cos(TH), S = Math.sin(TH);
const rawUV = (x, z) => [x * C + z * S, -x * S + z * C];
const [ou, ov] = rawUV(-470.4, -349.578), o = { u: ou, v: ov };
{
  const F = wallFacets(lod.get(IDS.station).map((t) => ({ ...t, v: t.v.map((p) => { const [u, v] = rawUV(p[0], p[2]); return [u - ou, p[1], v - ov]; }) })), { offTol: 0.3 });
  const largest = (test) => F.filter(test).sort((a, b) => b.area - a.area)[0], west = largest((f) => f.nx < -0.9), north = largest((f) => f.nz < -0.9);
  if (Math.abs(west.d) > 0.3 || Math.abs(north.d) > 0.3 || Math.abs(north.nx) > 0.005) throw new Error(`the station stands ${west.d.toFixed(2)}, ${north.d.toFixed(2)} m off its frame`);
}
const toLocal = (x, z) => { const [u, v] = rawUV(x, z); return [u - o.u, v - o.v]; };
const toWorld = (u, v) => { u += o.u; v += o.v; return [u * C - v * S, u * S + v * C]; };
const frame = { theta: TH, ox: r2(toWorld(0, 0)[0] * 1000) / 1000, oz: r2(toWorld(0, 0)[1] * 1000) / 1000 };
frame.ox = Math.round(toWorld(0, 0)[0] * 1000) / 1000;
frame.oz = Math.round(toWorld(0, 0)[1] * 1000) / 1000;
const localTris = (id) => lod.get(id).map((t) => ({ ...t, v: t.v.map((p) => { const [u, v] = toLocal(p[0], p[2]); return [u, p[1], v]; }) }));

// ---- measurements ---------------------------------------------------------------------------------------------------
const ST = localTris(IDS.station);
// One plane can hold walls far apart (the front of the west pavilion and the lantern over the hall): each stretch of it is a candidate of its own as well (w19).
const stretches = (f) => {
  const parts = [];
  for (const q of f.tris.map((t) => { const u = t.v.map((p) => p[Math.abs(f.nx) > 0.9 ? 2 : 0]); return { t, a: Math.min(...u), b: Math.max(...u) }; }).sort((x, y) => x.a - y.a)) {
    const last = parts[parts.length - 1];
    if (last && q.a < last.b + 2) { last.tris.push(q.t); last.b = Math.max(last.b, q.b); } else parts.push({ tris: [q.t], b: q.b });
  }
  return parts.length < 2 ? [f] : [f, ...parts.map(({ tris }) => {
    const P = tris.flatMap((t) => t.v), y = P.map((p) => p[1]);
    return { ...f, tris, area: tris.reduce((s, t) => s + triNormal(t.v).area, 0), d: P.reduce((s, p) => s + p[0] * f.nx + p[2] * f.nz, 0) / P.length, y0: Math.min(...y), y1: Math.max(...y) };
  })];
};
const FS = wallFacets(ST, { offTol: 0.3 }).flatMap(stretches);
const span = (f) => { let a = Infinity, b = -Infinity; for (const t of f.tris) for (const p of t.v) { const q = Math.abs(f.nx) > 0.9 ? p[2] : p[0]; a = Math.min(a, q); b = Math.max(b, q); } return [a, b]; };
const pick = (dir, test) => {
  const c = FS.filter((f) => (dir === '-v' ? f.nz < -0.95 : dir === '+v' ? f.nz > 0.95 : dir === '-u' ? f.nx < -0.95 : f.nx > 0.95))
    .map((f) => ({ f, at: dir[1] === 'v' ? f.d * Math.sign(f.nz) : f.d * Math.sign(f.nx), sp: span(f) }))
    .filter(test).sort((a, b) => b.f.area - a.f.area);
  if (!c.length) throw new Error(`no facet ${dir}`);
  return c[0];
};
function topAt(tris, u, v, filter = () => true) {
  let best = null;
  for (const t of tris) {
    if (!filter(t)) continue;
    const [a, b, c] = t.v;
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((u - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (v - a[2])) / d;
    const l2 = ((b[0] - a[0]) * (v - a[2]) - (u - a[0]) * (b[2] - a[2])) / d;
    if (l1 < -1e-6 || l2 < -1e-6 || l1 + l2 > 1 + 1e-6) continue;
    const y = a[1] + l1 * (b[1] - a[1]) + l2 * (c[1] - a[1]);
    if (best === null || y > best) best = y;
  }
  return best;
}
const flat = (t) => { const n = triNormal(t.v); return n && Math.abs(n.n[1]) > 0.2; };
// first roof height met walking from v0 in direction dv (eave at a wall)
const firstTop = (tris, u, v0, dv) => { for (let k = 0; k < 40; k++) { const y = topAt(tris, u, v0 + dv * (0.05 + 0.1 * k), flat); if (y !== null) return y; } return null; };

const wingN = pick('-v', (c) => c.sp[1] - c.sp[0] > 150);
const wingS = pick('+v', (c) => c.sp[1] - c.sp[0] > 150);
const westEnd = pick('-u', (c) => Math.abs(c.at) < 3);
const eastEnd = pick('+u', (c) => c.at > 150 && c.sp[1] - c.sp[0] > 15);
const hallF = pick('-v', (c) => c.at < -5.5 && c.sp[0] > 60 && c.sp[1] < 150);
const hallW = pick('-u', (c) => Math.abs(c.at - hallF.sp[0]) < 1.5 && c.sp[1] - c.sp[0] > 20);
const hallE = pick('+u', (c) => Math.abs(c.at - hallF.sp[1]) < 1.5 && c.sp[1] - c.sp[0] > 20);
const epF = pick('-v', (c) => c.at < -3.5 && c.at > -6 && c.sp[0] > 150);
const wpF = pick('-v', (c) => c.at < -0.3 && c.at > -2 && c.sp[0] > 15 && c.sp[1] < 60);
const wpS = pick('+v', (c) => c.at > wingS.at + 0.3 && c.sp[0] > 15 && c.sp[1] < 60);

const wing = { u0: r2(westEnd.at), u1: r2(eastEnd.at), vN: r2(wingN.at), vS: r2(wingS.at) };
const uMid = (wing.u0 + hallW.at) / 2;
// wing roof: eave at the north wall, ridge = highest point of the cross-section
const wingRoof = (u) => {
  let ridge = -Infinity, vr = 0;
  for (let v = wing.vN + 0.2; v < wing.vS - 0.2; v += 0.25) { const y = topAt(ST, u, v, flat); if (y !== null && y > ridge) { ridge = y; vr = v; } }
  return { eaveN: firstTop(ST, u, wing.vN, 1), eaveS: firstTop(ST, u, wing.vS, -1), ridge, vr };
};
const wr = wingRoof(uMid), wr2 = wingRoof((hallE.at + epF.sp[0]) / 2);
const hallTop = (() => { let y = -Infinity; for (let u = hallW.at; u < hallE.at; u += 0.5) for (let v = hallF.at; v < wing.vS; v += 0.5) { const t = topAt(ST, u, v, flat); if (t !== null) y = Math.max(y, t); } return y; })();
const epTop = (() => { let y = -Infinity; for (let u = epF.sp[0]; u < epF.sp[1]; u += 0.5) for (let v = epF.at; v < wing.vS; v += 0.5) { const t = topAt(ST, u, v, flat); if (t !== null) y = Math.max(y, t); } return y; })();
const wpTop = (() => { let y = -Infinity; for (let u = wpF.sp[0]; u < wpF.sp[1]; u += 0.5) for (let v = wpF.at; v < wpS.at; v += 0.5) { const t = topAt(ST, u, v, flat); if (t !== null) y = Math.max(y, t); } return y; })();

const station = {
  wing: { ...wing, eave: r2((wr.eaveN + wr2.eaveN) / 2), ridge: r2(Math.max(wr.ridge, wr2.ridge)) },
  hall: { u0: r2(hallW.at), u1: r2(hallE.at), vN: r2(hallF.at), vS: wing.vS, eave: r2(hallF.f.y1), top: r2(hallTop) },
  eastPav: { u0: r2(epF.sp[0]), u1: r2(epF.sp[1]), vN: r2(epF.at), vS: wing.vS, eave: r2(epF.f.y1), top: r2(epTop) },
  westPav: { u0: r2(wpF.sp[0]), u1: r2(wpF.sp[1]), vN: r2(wpF.at), vS: r2(wpS.at), eave: r2(wpF.f.y1), top: r2(wpTop) },
};

// ---- west annex (u < 0): LOD2 walls (segments with top heights) and roof triangles, kept as they are ----------------
const annexTris = ST.filter((t) => Math.max(...t.v.map((p) => p[0])) < wing.u0 - 1.0);
const annexF = wallFacets(annexTris, { offTol: 0.25 }).filter((f) => f.area > 3 && f.y1 - f.y0 > 3);
const annexRoofTris = annexTris.filter((t) => { const n = triNormal(t.v); return n && n.n[1] > 0.15 && Math.min(...t.v.map((p) => p[1])) > 450; });
// outward test for the annex facets (wallFacets' normal sign is arbitrary; the walls are single-sided, so an inward
// normal left a 14 × 5.5 m hole under the hipped roof — visual QA gare-w11-02): a point in front of the wall is
// open air when no annex roof covers it above the wall's mid height
const annexRoofTop = (x, z) => {
  let best = -Infinity;
  for (const t of annexRoofTris) {
    const [a, b, c] = t.v;
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-3 || l2 < -1e-3 || l3 < -1e-3) continue;
    best = Math.max(best, l1 * a[1] + l2 * b[1] + l3 * c[1]);
  }
  return best;
};
const annexOpen = (x, y, z) => annexRoofTop(x, z) < y;
const annex = {
  walls: annexF.map((f) => {
    let a = f.point(f.u0, 0), b = f.point(f.u1, 0);
    let nx = f.nx, nz = f.nz;
    // votes along the wall at mid height, 1.5 m in front / behind
    let front = 0, back = 0;
    const ym = (f.y0 + f.y1) / 2;
    for (let k = 1; k < 8; k++) {
      const t = k / 8, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
      if (annexOpen(x + nx * 1.5, ym, z + nz * 1.5)) front++;
      if (annexOpen(x - nx * 1.5, ym, z - nz * 1.5)) back++;
    }
    if (back > front) { nx = -nx; nz = -nz; [a, b] = [b, a]; } // keep a→b / n handedness
    return { a: [r2(a[0]), r2(a[2])], b: [r2(b[0]), r2(b[2])], n: [r2(nx), r2(nz)], top: r2(f.y1), bottom: r2(f.y0) };
  }),
  roof: annexRoofTris.map((t) => t.v.flat().map(r2)),
};

// ---- canopies --------------------------------------------------------------------------------------------------------
const rail = decodeRail(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('public/data/rail/rail.json.gz', ROOT)))));
const platTop = rail.railTop + rail.platformH;
const platforms = rail.platforms.map((p) => {
  // centre line in the station frame, sampled every 2 m of u
  const L = [], R = [];
  for (let i = 0; i < p.L.length / 3; i++) L.push([...toLocal(p.L[3 * i], p.L[3 * i + 1]), p.L[3 * i + 2]]);
  for (let i = 0; i < p.R.length / 3; i++) R.push([...toLocal(p.R[3 * i], p.R[3 * i + 1]), p.R[3 * i + 2]]);
  const at = (poly, u) => {
    for (let i = 0; i + 1 < poly.length; i++) {
      const a = poly[i], b = poly[i + 1];
      if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) { const t = (u - a[0]) / (b[0] - a[0]); return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; }
    }
    return null;
  };
  const pts = [];
  for (let u = -80; u <= 300; u += 2) {
    const l = at(L, u), r = at(R, u);
    if (!l || !r) continue;
    pts.push([u, r2((l[0] + r[0]) / 2), r2(Math.abs(r[0] - l[0])), r2(Math.max(l[1], r[1]) + platTop)]);
  }
  return { name: p.name, edges: p.edges, pts };
});

// big hall: gable roof fitted to the LOD2 triangles
const HT = localTris(IDS.hall);
const hallRoof = (() => {
  const big = HT.filter((t) => t.v.every((p) => p[0] < 200) && flat(t));
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, ridge = -Infinity, vr = 0;
  for (const t of big) for (const p of t.v) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[2]); v1 = Math.max(v1, p[2]); if (p[1] > ridge) { ridge = p[1]; vr = p[2]; } }
  const um = (u0 + u1) / 2;
  // ridge line: the highest roof vertex is at the skewed west end; take the median of the per-4 m-bin ridge positions
  const bins = new Map();
  for (const t of big) for (const p of t.v) { const k = Math.floor(p[0] / 4); const b = bins.get(k); if (!b || p[1] > b[1] + 0.05) bins.set(k, p.slice()); }
  const rv = [...bins.values()].filter((p) => p[1] > ridge - 0.6).map((p) => p[2]).sort((a, b) => a - b);
  if (rv.length) vr = rv[rv.length >> 1];
  return { u0: r2(u0), u1: r2(u1), vN: r2(v0), vS: r2(v1), ridge: r2(ridge), vRidge: r2(vr),
    eaveN: r2(firstTop(big, um, v0, 1)), eaveS: r2(firstTop(big, um, v1, -1)) };
})();

// narrow canopies: cross-sections [u, vMin, vMax, y] every 2 m of u from the LOD2 roof triangles
function strips(tris, yMax, uMin = -Infinity) {
  const roofT = tris.filter((t) => flat(t) && Math.max(...t.v.map((p) => p[1])) < yMax);
  let u0 = Infinity, u1 = -Infinity, va = Infinity, vb = -Infinity;
  for (const t of roofT) for (const p of t.v) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); va = Math.min(va, p[2]); vb = Math.max(vb, p[2]); }
  const out = [];
  for (let u = Math.max(Math.ceil(u0), uMin); u <= u1; u += 2) {
    let a = null, b = null, y = 0;
    for (let v = va; v <= vb; v += 0.1) { const h = topAt(roofT, u, v); if (h !== null) { if (a === null) a = v; b = v; y = h; } }
    if (a !== null && b - a > 1) out.push([u, r2(a), r2(b), r2(y)]);
  }
  return out;
}
const canopies = [
  { name: 'platform-1', secs: strips(ST.filter((t) => Math.min(...t.v.map((p) => p[2])) > wing.vS - 0.5), 455, wing.u0 - 60) },
  { name: 'east-3-4', secs: strips(HT.filter((t) => Math.min(...t.v.map((p) => p[0])) > hallRoof.u1 - 6), 455, hallRoof.u1) },
  { name: 'east-5-6', secs: strips(localTris(IDS.east1), 455) },
  { name: 'east-7-8', secs: strips(localTris(IDS.east2), 455) },
];

// ---- colliders: the building's ground footprint minus corridors of the ways that run through it ---------------------
const hf = await Heightfield.load();
const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', ROOT), 'utf8'));
const st = station;
const rects = [ // solid parts at ground level (u0, u1, v0, v1)
  [st.wing.u0, st.wing.u1, st.wing.vN, st.wing.vS],
  [st.hall.u0, st.hall.u1, st.hall.vN, st.hall.vS],
  [st.eastPav.u0, st.eastPav.u1, st.eastPav.vN, st.eastPav.vS],
  [st.westPav.u0, st.westPav.u1, st.westPav.vN, st.westPav.vS],
];
// round bays in the re-entrant corners (see the runtime model, BAYS)
const bayR = 2.6;
const bays = [
  { u: st.hall.u0 - bayR + 0.6, v: st.wing.vN - bayR + 0.6 },
  { u: st.hall.u1 + bayR - 0.6, v: st.wing.vN - bayR + 0.6 },
  { u: st.eastPav.u1 + bayR - 0.6, v: st.wing.vN - bayR + 0.6 },
];
const annexRing = (() => {
  // convex hull of the annex wall bottoms (the annex is a convex block + turret)
  const pts = annexF.flatMap((f) => [f.point(f.u0, 0), f.point(f.u1, 0)]).map((p) => [p[0], p[2]]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...pts].reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
})();
const inPoly = (ring, u, v) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ui, vi] = ring[i], [uj, vj] = ring[j]; if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) c = !c; } return c; };
const solidAt = (u, v) => rects.some(([a, b, c, d]) => u > a && u < b && v > c && v < d) || bays.some((b) => (u - b.u) ** 2 + (v - b.v) ** 2 < bayR * bayR) || inPoly(annexRing, u, v);
// corridors: ground-level ways with points over the footprint (no tunnels, layer ≥ 0)
const corridors = [];
const GRAZE = 0.6;
const INDOORS = 1.6; // m from the facade
for (const w of roads.ways) {
  if (w.tunnel || (w.layer ?? 0) < 0) continue;
  const P = [];
  for (let i = 0; i < w.pts.length; i += 2) P.push(toLocal(w.pts[i], w.pts[i + 1]));
  let hit = false, graze = false, deep = false;
  for (let i = 0; i + 1 < P.length && !hit; i++) for (let t = 0; t <= 1; t += 0.05) {
    const u = P[i][0] + t * (P[i + 1][0] - P[i][0]), v = P[i][1] + t * (P[i + 1][1] - P[i][1]);
    if (solidAt(u, v)) { hit = true; break; }
    // ways that run along a wall face (OSM sidewalks drawn on the facade line): a narrow corridor so the bike clears it
    if (!graze) for (let a = 0; a < 8; a++) if (solidAt(u + GRAZE * Math.cos(a * Math.PI / 4), v + GRAZE * Math.sin(a * Math.PI / 4))) { graze = true; break; }
  }
  // a point of the way with building all round it: the way goes indoors, it does not just nibble the facade
  if (hit) for (let i = 0; i + 1 < P.length && !deep; i++) for (let t = 0; t <= 1 && !deep; t += 0.05) {
    const u = P[i][0] + t * (P[i + 1][0] - P[i][0]), v = P[i][1] + t * (P[i + 1][1] - P[i][1]);
    deep = [0, 1, 2, 3, 4, 5, 6, 7].every((a) => solidAt(u + INDOORS * Math.cos(a * Math.PI / 4), v + INDOORS * Math.sin(a * Math.PI / 4)));
  }
  if (hit) corridors.push({ id: w.id, kind: w.kind, half: Math.max(1.5, (w.width || 2) / 2 + 0.5), P, hall: deep });
  else if (graze) corridors.push({ id: w.id, kind: w.kind, half: GRAZE + 0.4, P });
}
const segDist2 = (u, v, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; const L = dx * dx + dz * dz || 1e-9; const t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dz) / L)); return (u - a[0] - t * dx) ** 2 + (v - a[1] - t * dz) ** 2; };
const inCorridor = (u, v, list = corridors) => list.some((c) => { for (let i = 0; i + 1 < c.P.length; i++) if (segDist2(u, v, c.P[i], c.P[i + 1]) < c.half * c.half) return true; return false; });
// raster (0.5 m) → boundary edges → merged runs → world walls
const G = 0.5, gu0 = -70, gu1 = 220, gv0 = -12, gv1 = 30;
const NU = Math.round((gu1 - gu0) / G), NV = Math.round((gv1 - gv0) / G);
const solid = new Uint8Array(NU * NV);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const u = gu0 + (i + 0.5) * G, v = gv0 + (j + 0.5) * G;
  solid[j * NU + i] = solidAt(u, v) && !inCorridor(u, v) ? 1 : 0;
}
const S_ = (i, j) => (i >= 0 && j >= 0 && i < NU && j < NV ? solid[j * NU + i] : 0);
const walls = [];
const groundAt = (u, v) => { const [x, z] = toWorld(u, v); return hf.getHeight(x, z); };
const pushWall = (ua, va, ub, vb) => {
  const [x0, z0] = toWorld(ua, va), [x1, z1] = toWorld(ub, vb);
  const g = Math.min(groundAt(ua, va), groundAt(ub, vb), groundAt((ua + ub) / 2, (va + vb) / 2));
  walls.push([r2(x0), r2(z0), r2(x1), r2(z1), r2(g - 2), r2(g + 6)]);
};
for (let j = 0; j <= NV; j++) { // horizontal edges (constant v) between rows j-1 and j
  let run = -1;
  for (let i = 0; i <= NU; i++) {
    const e = i < NU && S_(i, j - 1) !== S_(i, j);
    if (e && run < 0) run = i;
    if (!e && run >= 0) { pushWall(gu0 + run * G, gv0 + j * G, gu0 + i * G, gv0 + j * G); run = -1; }
  }
}
for (let i = 0; i <= NU; i++) {
  let run = -1;
  for (let j = 0; j <= NV; j++) {
    const e = j < NV && S_(i - 1, j) !== S_(i, j);
    if (e && run < 0) run = j;
    if (!e && run >= 0) { pushWall(gu0 + i * G, gv0 + run * G, gu0 + i * G, gv0 + j * G); run = -1; }
  }
}

// ---- interior passages (visual QA gare-w11-02): the corridors cut through the solid ground floor are closed
// halls in game — walls along the corridor edges inside the building and a ceiling (local frame u, v; the
// floor is the ground/roads layer). Cells: inside the building footprint and in the corridor of a way that really
// goes indoors. Not the ways that only brush the facade (their "tunnel walls" stood in the shopfronts), nor the
// vestibules behind the hall's three arches (street and platform side), which the model draws itself (visual QA gare-w15-02).
const halls = corridors.filter((c) => c.hall);
const inVestibule = (u, v) => u > st.hall.u0 && u < st.hall.u1 && (v < st.hall.vN + VESTIBULE || v > st.hall.vS - VESTIBULE);
const VESTIBULE = 5.5; // depth, m (station.js vestibule: 5.2)
const inside = new Uint8Array(NU * NV);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const u = gu0 + (i + 0.5) * G, v = gv0 + (j + 0.5) * G;
  inside[j * NU + i] = solidAt(u, v) && !inVestibule(u, v) && inCorridor(u, v, halls) ? 1 : 0;
}
const I_ = (i, j) => (i >= 0 && j >= 0 && i < NU && j < NV ? inside[j * NU + i] : 0);
const CEIL = 4.6; // ceiling above the passage floor (the station doors are ~4 m)
const interior = { walls: [], ceil: [], doors: [] };
const gLoc = (u, v) => r2(groundAt(u, v));
for (let j = 0; j <= NV; j++) { // edges of constant v between an inside cell and a solid cell
  let run = -1, side = 0;
  for (let i = 0; i <= NU; i++) {
    const a = I_(i, j - 1) && S_(i, j) ? 1 : I_(i, j) && S_(i, j - 1) ? -1 : 0;
    if (a && run < 0) { run = i; side = a; }
    if ((!a || a !== side) && run >= 0) { const ua = gu0 + run * G, ub = gu0 + i * G, v = gv0 + j * G; interior.walls.push([r2(ua), r2(v), r2(ub), r2(v), gLoc((ua + ub) / 2, v), side]); run = a ? i : -1; side = a; }
  }
}
for (let i = 0; i <= NU; i++) { // edges of constant u
  let run = -1, side = 0;
  for (let j = 0; j <= NV; j++) {
    const a = I_(i - 1, j) && S_(i, j) ? 2 : I_(i, j) && S_(i - 1, j) ? -2 : 0;
    if (a && run < 0) { run = j; side = a; }
    if ((!a || a !== side) && run >= 0) { const va = gv0 + run * G, vb = gv0 + j * G, u = gu0 + i * G; interior.walls.push([r2(u), r2(va), r2(u), r2(vb), gLoc(u, (va + vb) / 2), side]); run = a ? j : -1; side = a; }
  }
}
// the mouths: edges between an inside cell and one that is neither inside nor solid → doors, seen from the passage
// (side: where the passage is, as for the walls)
const out_ = (i, j) => !I_(i, j) && !S_(i, j);
for (let j = 0; j <= NV; j++) {
  let run = -1, side = 0;
  for (let i = 0; i <= NU; i++) {
    const a = I_(i, j - 1) && out_(i, j) ? 1 : I_(i, j) && out_(i, j - 1) ? -1 : 0;
    if (run >= 0 && a !== side) { interior.doors.push([r2(gu0 + run * G), r2(gv0 + j * G), r2(gu0 + i * G), r2(gv0 + j * G), gLoc(gu0 + ((run + i) / 2) * G, gv0 + j * G), side]); run = -1; }
    if (a && run < 0) { run = i; side = a; }
  }
}
for (let i = 0; i <= NU; i++) {
  let run = -1, side = 0;
  for (let j = 0; j <= NV; j++) {
    const a = I_(i - 1, j) && out_(i, j) ? 2 : I_(i, j) && out_(i - 1, j) ? -2 : 0;
    if (run >= 0 && a !== side) { interior.doors.push([r2(gu0 + i * G), r2(gv0 + run * G), r2(gu0 + i * G), r2(gv0 + j * G), gLoc(gu0 + i * G, gv0 + ((run + j) / 2) * G), side]); run = -1; }
    if (a && run < 0) { run = j; side = a; }
  }
}
for (let j = 0; j < NV; j++) { // ceiling: row runs of inside cells
  let run = -1;
  for (let i = 0; i <= NU; i++) {
    const a = i < NU && I_(i, j);
    if (a && run < 0) run = i;
    if (!a && run >= 0) {
      const ua = gu0 + run * G, ub = gu0 + i * G, va = gv0 + j * G, vb = va + G;
      interior.ceil.push([r2(ua), r2(va), r2(ub), r2(vb), gLoc((ua + ub) / 2, va + G / 2)]);
      run = -1;
    }
  }
}
interior.height = CEIL;

// hall + canopy columns on the platforms (centre lines), every ~10.3 m
const platAt = (name, u) => {
  const p = platforms.find((q) => q.name === name);
  if (!p) return null;
  let best = null;
  for (const q of p.pts) if (!best || Math.abs(q[0] - u) < Math.abs(best[0] - u)) best = q;
  return best && Math.abs(best[0] - u) <= 2 ? best : null;
};

const data = {
  version: 1,
  ids: Object.values(IDS),
  frame: { theta: Math.round(TH * 1e6) / 1e6, ox: frame.ox, oz: frame.oz },
  station,
  annex,
  hallRoof,
  platforms,
  canopies,
  colliders: { walls, corridors: corridors.map((c) => c.id) },
  interior,
};
// canopy columns that would stand on a ground-level way (cross-platform footways to the ramps and stairs) move
// along the platform by 1.5–3 m, or become a pair flanking the opening; layout.canopyColumns applies data.columnShift.
{
  const fr = makeFrame(data.frame);
  const ground = roads.ways.filter((w) => !w.tunnel && !w.bridge && (w.layer ?? 0) >= 0).map((w) => {
    const P = [];
    for (let i = 0; i < w.pts.length; i += 2) P.push(fr.toLocal(w.pts[i], w.pts[i + 1]));
    return { P, half: (w.width || 2) / 2 };
  }).filter((w) => w.P.some(([u, v]) => u > -80 && u < 320 && v > 15 && v < 95));
  const clear = (u, v, r) => ground.every((w) => { for (let i = 0; i + 1 < w.P.length; i++) if (segDist2(u, v, w.P[i], w.P[i + 1]) < (r + w.half + 0.25) ** 2) return false; return true; });
  data.columnShift = [];
  for (const c of canopyColumns(data)) {
    if (clear(c.u, c.v, c.r)) continue;
    const du = [1.5, -1.5, 3].find((d) => clear(c.u + d, c.v, c.r));
    if (du != null) { data.columnShift.push([r2(c.u), r2(c.v), du, 0]); continue; }
    // a stair / ramp opening on the platform centre line: a pair of columns flanking it
    const p = platformAt(data, c.row)(c.u);
    const dv = [1.7, 1.9, 2.2, 2.5].find((d) => p && Math.abs(c.v + d - p[0]) <= p[1] / 2 - 0.8 && Math.abs(c.v - d - p[0]) <= p[1] / 2 - 0.8 && clear(c.u, c.v + d, c.r) && clear(c.u, c.v - d, c.r));
    data.columnShift.push([r2(c.u), r2(c.v), 0, dv ?? null]);
  }
  console.log('column shifts', JSON.stringify(data.columnShift));
}
fs.mkdirSync(new URL('public/data/hero-gare/', ROOT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(data));
console.log(JSON.stringify({ theta: (TH * 180 / Math.PI).toFixed(3), frame: data.frame, station, hallRoof }, null, 0));
console.log('annex walls', annex.walls.length, 'roof tris', annex.roof.length, '| canopies', canopies.map((c) => `${c.name}:${c.secs.length}`).join(' '),
  '| platforms', platforms.map((p) => `${p.name}:${p.pts.length}`).join(' '), '| corridors', corridors.map((c) => c.id).join(','), '| walls', walls.length, '| doors', JSON.stringify(interior.doors),
  '| bytes', fs.statSync(OUT).size);
void platAt;
