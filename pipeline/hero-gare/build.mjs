// Gare de Lausanne hero data → public/data/hero-gare/gare.json (≈ 60 KB).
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
import { platformTops } from '../../src/world/rail/platforms.js';
import { makeFrame } from '../../src/world/hero-gare/layout.js';
import { WALLS, ROOF, BAYS, PORCHES } from '../../src/world/hero-gare/station-plan.js';
import { OUTLINE, HOOKS } from '../../src/world/hero-gare/annex-plan.js';
import { FREE, BLOCKS, SOLID, PEOPLE, rooms as lightRooms } from '../../src/world/hero-gare/hall-plan.js';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('public/data/hero-gare/gare.json', ROOT);
// swissBUILDINGS3D ids replaced by this layer (footprint ids of buildings/footprints.bin.gz, chunk.bld)
export const IDS = {
  station: 1359, // passenger building, the building west of it (annex-plan.js) and the roof of platform 1
  marquee: 1347, // Place de la Gare marquee (roof-only)
  hall: 2779, // big platform hall (tracks 3–8) + its narrow east tail
  east1: 2796, // platform 5-6 east canopy
  east2: 2800, // platform 7-8 east canopy
  hut: 3139, // a container of the building years in front of the west wing, in the lane of 2020: nothing takes its place
  shed: 2838, // a hall of the building years over the old turntable, which lay open in 2020 (turntable-plan.js)
  lodge: 2839, // a wooden hut where the dark pavilion beside it stands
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
const flat = (t) => { const n = triNormal(t.v); return n && Math.abs(n.n[1]) > 0.2; };

// The building itself in numbers: src/world/hero-gare/station-plan.js (walls and roofs after the laser of 2025, w29). The survey's blocks have the edges of the roofs as their walls: they
// are only asked whether the long walls still stand where the plan has them.
{
  const long = (dir, at) => { const c = FS.filter((f) => f.nz * dir > 0.95 && span(f)[1] - span(f)[0] > 150).sort((x, y) => y.area - x.area)[0]; if (!c || Math.abs(c.d * Math.sign(c.nz) - at) > 0.4) throw new Error(`long wall of the station at v ${c?.d}, the plan has ${at}`); };
  long(-1, WALLS.wing.n); long(1, WALLS.wing.s);
}
const part = (w, r) => ({ u0: w.w, u1: w.e, vN: w.n, vS: w.s, eave: r.lip[0], top: r.ridge[0] });
const station = { wing: part(WALLS.wing, ROOF.wing), hall: part(WALLS.hall, ROOF.hall), eastPav: part(WALLS.c, ROOF.c), westPav: part(WALLS.b, ROOF.b), endPav: part(WALLS.a, ROOF.a) };

// ---- platforms and the big roof --------------------------------------------------------------------------------------------------------
const rail = decodeRail(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('public/data/rail/rail.json.gz', ROOT)))));
const hf = await Heightfield.load();
const platforms = rail.platforms.map((p) => {
  // centre line in the station frame, sampled every 2 m of u
  const tops = platformTops(p, rail, (x, z) => hf.getHeight(x, z)), side = (P) => tops.map((y, i) => [...toLocal(P[3 * i], P[3 * i + 1]), y]), L = side(p.L), R = side(p.R);
  const at = (poly, u) => {
    for (let i = 0; i + 1 < poly.length; i++) {
      const a = poly[i], b = poly[i + 1];
      if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) { const t = (u - a[0]) / (b[0] - a[0]); return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; }
    }
    return null;
  };
  const pts = [], ends = [Math.max(L[0][0], R[0][0]), Math.min(L[L.length - 1][0], R[R.length - 1][0])].map((u, k) => +(u + (k ? -0.005 : 0.005)).toFixed(2));
  for (const u of [...Array.from({ length: 242 }, (_, k) => 2 * k - 104).filter((u) => u > ends[0] + 0.3 && u < ends[1] - 0.3), ...ends].sort((a, b) => a - b)) {      // (platform 5-6 begins at u -97, platform 1 ends at 376: w30)
    const l = at(L, u), r = at(R, u);
    if (!l || !r) continue;
    pts.push([u, r2((l[0] + r[0]) / 2), r2(Math.abs(r[0] - l[0])), r2((l[1] + r[1]) / 2)]);
  }
  // over the stairs from the underpasses the slab is open: [u, v, u, v, half width]
  const open = p.open.map(([ax, az, bx, bz, half]) => [...toLocal(ax, az), ...toLocal(bx, bz), half].map((v) => +v.toFixed(3)));
  return { name: p.name, edges: p.edges, pts, ...(open.length ? { open } : {}) };
});

// big hall: its length from the LOD2 triangles, the rest from the laser of 2025 (150,000 points, 98 % within 0.25 m) and the aerial photo of 2023 (w28). The LOD2 roof is
// a plain gable, straight, up to 1.4 m off; the real one bends with the tracks in the west and has two strips of glass and a raised ridge.
const HALL = {
  eaveN: 455.13, eaveS: 455.07, ridge: 462.94,                                      // of the plain roof, without the raised part
  bend: [[-1.12, 35, 56.4, 77.75], [4, 35.35, 56.9, 78.32], [8, 35.64, 57.32, 78.94], [12, 35.95, 57.8, 79.37], [16, 36.31, 58.19, 79.83], [20, 36.51, 58.45, 80.1], [25, 36.84, 58.75, 80.54], [30, 36.96, 59.09, 80.85],
    [40, 37.25, 59.42, 81.5], [50, 37.38, 59.7, 81.86], [60, 37.37, 59.84, 82.1], [75, 37.37, 59.9, 82.35], [120, 37.32, 59.86, 82.36], [195.98, 37.1, 59.75, 82.2]],      // [u, north edge, ridge, south edge]
  top: { u0: 14.8, u1: 180.25, north: [-7.1, -2.6, 0.51], cap: [-2.6, 2.95, 1.25], south: [2.95, 7.35, 0.52] },             // raised: [from, to (from the ridge), how high]
  masts: [[0.1, 42.2, 462.2], [56.15, 45, 462.3], [102.4, 45, 462.1], [148.55, 45, 462], [195, 44.6, 462.2], [56.15, 74.6, 462.1], [102.5, 74.65, 461.9], [148.85, 74.7, 462.1], [195.15, 74.45, 461.7]],
};
const HT = localTris(IDS.hall);
const hallRoof = (() => {
  const us = HT.filter((t) => t.v.every((p) => p[0] < 200) && flat(t)).flatMap((t) => t.v.map((p) => p[0]));
  return { u0: r2(Math.min(...us)), u1: r2(Math.max(...us)), ...HALL };
})();

// ---- colliders: the building's ground footprint minus corridors of the ways that run through it ---------------------
const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', ROOT), 'utf8'));
const st = station;
const rects = Object.values(st).map((p) => [p.u0, p.u1, p.vN, p.vS]);       // solid parts at ground level (u0, u1, v0, v1)
// the notice boards before the wall of pavilion c, whatever way is mapped beside them (fronts.js, eastEntrance)
const fixed = [[176.5, 180, -4, -3.5]];
const within = (list, u, v) => list.some(([a, b, c, d]) => u > a && u < b && v > c && v < d);
const solidAt = (u, v) => (within(rects, u, v) && !within(PORCHES, u, v)) || BAYS.some((b) => (u - b.u) ** 2 + (v - b.v) ** 2 < b.r * b.r);
// corridors: ground-level ways with points over the footprint (no tunnels, layer ≥ 0)
const corridors = [];
// (ways that are the flights of open stairs: they run under the floor, metro/wells.py)
const WELLS = JSON.parse(fs.readFileSync(new URL('public/data/metro/metro.json', ROOT), 'utf8')).platformStairs, FLIGHTS = new Set(WELLS.flatMap((w) => w.ways ?? []));
const GRAZE = 0.6;
const INDOORS = 1.6; // m from the facade
for (const w of roads.ways) {
  if (w.tunnel || (w.layer ?? 0) < 0 || FLIGHTS.has(w.id)) continue;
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
const G = 0.5, gu0 = -2, gu1 = 220, gv0 = -12, gv1 = 30;
const NU = Math.round((gu1 - gu0) / G), NV = Math.round((gv1 - gv0) / G);
const solid = new Uint8Array(NU * NV);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const u = gu0 + (i + 0.5) * G, v = gv0 + (j + 0.5) * G;
  // the halls are open where their plan says so (w29), whatever way is mapped in their thick walls; elsewhere a way makes its own passage
  solid[j * NU + i] = within(fixed, u, v) || (solidAt(u, v) && !within(FREE, u, v) && (within(BLOCKS, u, v) || !inCorridor(u, v))) ? 1 : 0;
}
const S_ = (i, j) => (i >= 0 && j >= 0 && i < NU && j < NV ? solid[j * NU + i] : 0);
const walls = [];
const groundAt = (u, v) => { const [x, z] = toWorld(u, v); return hf.getHeight(x, z); };
/** Does the line from (ua, va) to (ub, vb) run over a flight that goes on under the floor of the building? A wall there stands on its ceiling. */
const UNDER = WELLS.filter((w) => w.hall).map((w) => { const [a, b] = [w.a, w.b].map((p) => toLocal(...p)), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], l, from: w.cover, r: w.w / 2 }; });
const overFlight = (ua, va, ub, vb) => { const n = Math.ceil(Math.hypot(ub - ua, vb - va) / 0.25); return UNDER.some((q) => Array.from({ length: n + 1 }, (_, k) => [ua + ((ub - ua) * k) / n - q.a[0], va + ((vb - va) * k) / n - q.a[1]]).some(([x, y]) => { const s = x * q.t[0] + y * q.t[1]; return s > q.from && s < q.l && Math.abs(x * q.t[1] - y * q.t[0]) < q.r - 0.05; })); };
const pushWall = (ua, va, ub, vb, high = 6, top = null) => {
  const [x0, z0] = toWorld(ua, va), [x1, z1] = toWorld(ub, vb);
  const g = Math.min(groundAt(ua, va), groundAt(ub, vb), groundAt((ua + ub) / 2, (va + vb) / 2));
  walls.push([r2(x0), r2(z0), r2(x1), r2(z1), r2(g - (overFlight(ua, va, ub, vb) ? 0.2 : 2)), r2(top ?? g + high)]);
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

// the building west of it stands askew: its outline as it is, in pieces of up to 4 m (w30); the flat roof of its low wing lies at 453 m, the eaves of the rest at 457 m
OUTLINE.forEach((a, i) => {
  const b = OUTLINE[(i + 1) % OUTLINE.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4), at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
  for (let k = 0; k < n; k++) pushWall(...at(k), ...at(k + 1), 6, Math.max(at(k)[0], at(k + 1)[0]) < -34 ? 453 : 457);
});
// what stands on the floor of the halls, as it stands there: screen of the arch, kiosk, bench, bin, boards, lifts
for (const [a, b, c, d, high] of SOLID) for (const [p, q] of [[[a, c], [b, c]], [[b, c], [b, d]], [[b, d], [a, d]], [[a, d], [a, c]]]) pushWall(...p, ...q, high);

// ---- interior passages (visual QA gare-w11-02): the corridors cut through the solid ground floor are closed
// halls in game — walls along the corridor edges inside the building and a ceiling (local frame u, v; the
// floor is the ground/roads layer). Cells: inside the building footprint and in the corridor of a way that really
// goes indoors. Not the ways that only brush the facade (their "tunnel walls" stood in the shopfronts), nor what the
// model draws itself: the great hall with its porch, the hall of the eastern pavilion (w29), the passage in the west (w30; hall-plan.js).
const halls = corridors.filter((c) => c.hall);
const CEIL = 4.6; // ceiling above the passage floor (the station doors are ~4 m)
const gLoc = (u, v) => r2(groundAt(u, v));
/** Walls, ceiling and mouths round the cells of the passages. */
function rooms() {
  const inside = new Uint8Array(NU * NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const u = gu0 + (i + 0.5) * G, v = gv0 + (j + 0.5) * G;
    inside[j * NU + i] = solidAt(u, v) && !within(FREE, u, v) && !within(BLOCKS, u, v) && inCorridor(u, v, halls) ? 1 : 0;
  }
  const I_ = (i, j) => (i >= 0 && j >= 0 && i < NU && j < NV ? inside[j * NU + i] : 0);
  const out = { walls: [], ceil: [], doors: [], height: CEIL };
  for (let j = 0; j <= NV; j++) { // edges of constant v between an inside cell and a solid cell
    let run = -1, side = 0;
    for (let i = 0; i <= NU; i++) {
      const a = I_(i, j - 1) && S_(i, j) ? 1 : I_(i, j) && S_(i, j - 1) ? -1 : 0;
      if (a && run < 0) { run = i; side = a; }
      if ((!a || a !== side) && run >= 0) { const ua = gu0 + run * G, ub = gu0 + i * G, v = gv0 + j * G; out.walls.push([r2(ua), r2(v), r2(ub), r2(v), gLoc((ua + ub) / 2, v), side]); run = a ? i : -1; side = a; }
    }
  }
  for (let i = 0; i <= NU; i++) { // edges of constant u
    let run = -1, side = 0;
    for (let j = 0; j <= NV; j++) {
      const a = I_(i - 1, j) && S_(i, j) ? 2 : I_(i, j) && S_(i - 1, j) ? -2 : 0;
      if (a && run < 0) { run = j; side = a; }
      if ((!a || a !== side) && run >= 0) { const va = gv0 + run * G, vb = gv0 + j * G, u = gu0 + i * G; out.walls.push([r2(u), r2(va), r2(u), r2(vb), gLoc(u, (va + vb) / 2), side]); run = a ? j : -1; side = a; }
    }
  }
  // the mouths: edges between an inside cell and one that is neither inside nor solid → doors, seen from the passage
  // (side: where the passage is, as for the walls)
  const out_ = (i, j) => !I_(i, j) && !S_(i, j);
  for (let j = 0; j <= NV; j++) {
    let run = -1, side = 0;
    for (let i = 0; i <= NU; i++) {
      const a = I_(i, j - 1) && out_(i, j) ? 1 : I_(i, j) && out_(i, j - 1) ? -1 : 0;
      if (run >= 0 && a !== side) { out.doors.push([r2(gu0 + run * G), r2(gv0 + j * G), r2(gu0 + i * G), r2(gv0 + j * G), gLoc(gu0 + ((run + i) / 2) * G, gv0 + j * G), side]); run = -1; }
      if (a && run < 0) { run = i; side = a; }
    }
  }
  for (let i = 0; i <= NU; i++) {
    let run = -1, side = 0;
    for (let j = 0; j <= NV; j++) {
      const a = I_(i - 1, j) && out_(i, j) ? 2 : I_(i, j) && out_(i - 1, j) ? -2 : 0;
      if (run >= 0 && a !== side) { out.doors.push([r2(gu0 + i * G), r2(gv0 + run * G), r2(gu0 + i * G), r2(gv0 + j * G), gLoc(gu0 + i * G, gv0 + ((run + j) / 2) * G), side]); run = -1; }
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
        out.ceil.push([r2(ua), r2(va), r2(ub), r2(vb), gLoc((ua + ub) / 2, va + G / 2)]);
        run = -1;
      }
    }
  }
  return out;
}
const interior = rooms();

const data = {
  version: 1,
  ids: Object.values(IDS),
  frame: { theta: Math.round(TH * 1e6) / 1e6, ox: frame.ox, oz: frame.oz },
  station,
  hallRoof,
  platforms,
  colliders: { walls, corridors: corridors.map((c) => c.id) },
  interior,
  people: halls_(),
  hooks: hooks_(),
};
/** For the trolley wires (pipeline/traffic/build_wires.py), in metres of the world: where they are fastened to its walls: [x, z, direction out of the wall]. */
function hooks_() {
  const fr = makeFrame(frame_()), [ox, oz] = fr.toWorld(0, 0); return HOOKS.map(([u, v, a, b]) => { const [x, z] = fr.toWorld(a, b); return [...fr.toWorld(u, v), x - ox, z - oz].map((q) => Math.round(q * 1000) / 1000); });
}
/** For the people pipeline, in metres of the world: the floors of the halls, ways and lines on them, places where somebody stands (3) or sits (0): [x, z, heading, type, how often]. */
function halls_() {
  const fr = makeFrame(frame_()), w = (u, v) => fr.toWorld(u, v).map(r2), th = Math.round(TH * 1e6) / 1e6;
  return { rooms: lightRooms(fr).map((r) => r.ring.map((p) => p.map(r2))), ways: PEOPLE.ways, not: PEOPLE.not, lines: PEOPLE.lines.map((L) => L.map(([u, v]) => w(u, v))), spots: PEOPLE.spots.map(([u, v, a, b, often, kind = 3]) => [...w(u, v), Math.round((Math.atan2(a - u, v - b) + th) * 1000) / 1000, kind, often]) };
}
function frame_() { return { theta: Math.round(TH * 1e6) / 1e6, ox: frame.ox, oz: frame.oz }; }
fs.mkdirSync(new URL('public/data/hero-gare/', ROOT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(data));
console.log(JSON.stringify({ theta: (TH * 180 / Math.PI).toFixed(3), frame: data.frame, station, hallRoof }, null, 0));
console.log('platforms', platforms.map((p) => `${p.name}:${p.pts.length}`).join(' '), '| corridors', corridors.map((c) => c.id).join(','), '| walls', walls.length, '| doors', JSON.stringify(interior.doors),
  '| bytes', fs.statSync(OUT).size);
