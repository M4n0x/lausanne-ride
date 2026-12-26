#!/usr/bin/env node
// hero-stfrancois pipeline: Place Saint-François landmark buildings → public/data/hero-stfrancois/stfrancois.json
//
//   node pipeline/hero-stfrancois/build.mjs          (< 2 s)
//
// Inputs (read-only): public/data/buildings/{buildings,footprints}.bin.gz (swissBUILDINGS3D LOD2 walls and roofs
// of the hidden footprint ids), public/data/terrain (ground heights in front of each facade).
// Output: per building its planar wall facets (triangles in wall coordinates, outward normal checked against
// the footprint and the roofs), roof triangles (material from the SWISSIMAGE roof colour and the slope), the
// facade style of each facet (src/world/hero-stfrancois/styles.js draws them) and the special pieces (tower,
// spire, portico, domes, chimneys) placed on the LOD2 geometry.
import fs from 'node:fs';
import { loadFootprints, massing, pointInRing, distToRing } from './massing.mjs';
import { topAt } from '../heroes/lod2.mjs';
import { Heightfield } from '../../src/core/heightfield.js';
import { BUILDINGS, CHAPEL, SKIRTS } from './design.mjs';
import { solids, toWorld } from '../../src/world/hero-stfrancois/church-plan.js';

const OUT = new URL('../../public/data/hero-stfrancois/stfrancois.json', import.meta.url);
const hf = await Heightfield.load();
const fps = loadFootprints();
const cm = (v) => Math.round(v * 100);
const DEG = 180 / Math.PI;

function triNormal([a, b, c]) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const L = Math.hypot(...n);
  return { n: n.map((q) => q / (L || 1)), area: L / 2 };
}

const out = { version: 1, source: 'swisstopo swissBUILDINGS3D 3.0 (LOD2 walls/roofs of the replaced buildings); design: Wikimedia Commons photos (reports/hero-stfrancois/README.md)', buildings: [] };
let total = { facets: 0, wallTris: 0, roofTris: 0 };

for (const bd of BUILDINGS) {
  if (bd.model) { // drawn from its own plan: only the solids outside the generic outline are needed here
    const rings = fps.filter((f) => bd.ids.includes(f.id)).map((f) => f.ring);
    const n = (out.colliders ??= []).length;
    for (const [id, plan, top] of solids()) {
      const ring = plan.map(([u, v]) => toWorld(u, v).map((q) => +q.toFixed(2)));
      const pts = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]; return [0, 0.25, 0.5, 0.75].map((t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); });
      if (pts.every(([x, z]) => rings.some((r) => pointInRing(x, z, r) || distToRing(x, z, r) < 0.1))) continue;
      const low = Math.min(...ring.map(([x, z]) => hf.getHeight(x, z)));
      out.colliders.push({ kind: 'poly', ring, yMin: +(low - 2).toFixed(2), yMax: +top.toFixed(2), id: `stfrancois-church:${id}` });
    }
    out.buildings.push({ key: bd.key, name: bd.name, ids: bd.ids, osm: bd.osm, ground: bd.ground, facets: [], roofs: { tris: [], kind: '' }, extras: bd.extras() });
    console.log(`${bd.key}: own model, ${out.colliders.length - n} solids outside its outline`);
    continue;
  }
  // tol 2.6 m: the Poste north-west corner has a 32 m wall sliver 2.02 m from the footprint (visual QA stfrancois-w10-01)
  const m = await massing(bd.ids, fps, { clip: bd.clip, tol: 2.6, own: bd.own });
  // a flat roof of the LOD2 body that is gone or lies at another level today: its corners and those of the walls that met it go to that level
  if (bd.moved) {
    const { from, to } = bd.moved, hit = (p) => p[1] > from[0] && p[1] < from[1];
    const move = (t) => { const k = t.v.map(hit); if (k.some(Boolean)) t.v = t.v.map((p, i) => (k[i] ? [p[0], to, p[2]] : p)); const y = t.v.map((p) => p[1]); return !k.some(Boolean) || Math.max(...y) - Math.min(...y) > 0.9; };   // (what is left of a wall lower than that goes)
    for (const t of m.roofs) move(t);
    for (const g of m.facets) g.tris = g.tris.filter(move);
  }
  const rings = m.rings;
  const inFoot = (x, z) => rings.some((r) => pointInRing(x, z, r.ring));
  const roofTop = (x, z) => topAt(m.roofs, x, z);
  // open air in front of a wall point: outside the footprint (eave overhangs don't count) or above the roof there
  const open = (x, y, z) => {
    if (!inFoot(x, z)) return true;
    const t = roofTop(x, z);
    return t !== null && t < y - 0.2;
  };
  // ---- facets: orient outward, drop internal walls, dedupe coplanar duplicates
  const facets = [];
  const seen = new Set();
  for (const g of m.facets) {
    let vf = 0, vb = 0;
    for (const t of g.tris) {
      const c = [0, 1, 2].map((k) => (t.v[0][k] + t.v[1][k] + t.v[2][k]) / 3);
      const a = triNormal(t.v).area;
      if (open(c[0] + g.nx * 1.5, c[1], c[2] + g.nz * 1.5)) vf += a;
      if (open(c[0] - g.nx * 1.5, c[1], c[2] - g.nz * 1.5)) vb += a;
    }
    let nx = g.nx, nz = g.nz, d = g.d;
    if (vf < 0.3 * g.area && vb < 0.3 * g.area) continue; // internal
    if (vb > vf) { nx = -nx; nz = -nz; d = -d; }
    // wall coordinates: s = x·nz − z·nx (right when facing the wall), y
    const tris = [];
    for (const t of g.tris) {
      const key = t.v.map((p) => `${cm(p[0])},${cm(p[1])},${cm(p[2])}`).sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const q = t.v.map((p) => [p[0] * nz - p[2] * nx, p[1]]);
      const ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (Math.abs(ar) < 0.02) continue;
      tris.push(...q.flat().map(cm));
    }
    if (!tris.length) continue;
    let s0 = Infinity, s1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < tris.length; i += 2) { s0 = Math.min(s0, tris[i]); s1 = Math.max(s1, tris[i]); y0 = Math.min(y0, tris[i + 1]); y1 = Math.max(y1, tris[i + 1]); }
    s0 /= 100; s1 /= 100; y0 /= 100; y1 /= 100;
    // ground in front of the facade, every ~2 m
    const ground = [];
    const P = (s, c) => [nx * (d + c) + nz * s, nz * (d + c) - nx * s];
    const nG = Math.max(1, Math.round((s1 - s0) / 2));
    for (let k = 0; k <= nG; k++) { const s = s0 + ((s1 - s0) * k) / nG; const [x, z] = P(s, 1.0); ground.push(cm(hf.getHeight(x, z))); }
    const hd = ((Math.atan2(nx, -nz) * DEG) + 360) % 360;
    const mid = P((s0 + s1) / 2, 0);
    facets.push({ n: [+nx.toFixed(5), +nz.toFixed(5)], d: +d.toFixed(3), hd: Math.round(hd), s: [+s0.toFixed(2), +s1.toFixed(2)], y: [+y0.toFixed(2), +y1.toFixed(2)],
      mid: mid.map((v) => +v.toFixed(1)), ground, tris });
  }
  // ---- roofs
  const roofs = { tris: [], kind: [] };
  for (const t of m.roofs) {
    const { n } = triNormal(t.v);
    if (n[1] < 0) continue; // undersides (overhangs) — none expected
    const flat = n[1] > 0.97;
    const red = t.rgb[0] > t.rgb[2] * 1.35;
    const kind = flat ? 'flat' : bd.roof === 'tiles' || red ? 'tiles' : 'slate';
    roofs.tris.push(...t.v.flat().map(cm));
    roofs.kind.push(kind[0]);
  }
  // ---- styles + special pieces (design.mjs)
  const ctx = { facets, roofs, hf, roofTop, inFoot };
  if (bd.fixFacet) for (const f of facets) bd.fixFacet(f);
  for (const f of facets) f.style = bd.style ? bd.style(f, ctx) : null;
  if (bd.colliders) out.colliders = [...(out.colliders ?? []), ...bd.colliders(ctx)];
  const extras = bd.extras ? bd.extras(ctx) : [];
  if (bd.trimRoof) { // drop LOD2 roof triangles replaced by modelled pieces (e.g. the tower top)
    const keep = [], kinds = [];
    for (let i = 0, k = 0; i < roofs.tris.length; i += 9, k++) {
      const v = roofs.tris.slice(i, i + 9).map((q) => q / 100);
      if (bd.trimRoof([(v[0] + v[3] + v[6]) / 3, (v[1] + v[4] + v[7]) / 3, (v[2] + v[5] + v[8]) / 3])) continue;
      keep.push(...roofs.tris.slice(i, i + 9)); kinds.push(roofs.kind[k]);
    }
    roofs.tris = keep; roofs.kind = kinds;
  }
  const kept = bd.trimWall ? facets.filter((f) => !bd.trimWall(f)) : facets;
  // ---- facade-gap colliders: where a street-level LOD2 wall stands outside the generic footprint (projecting
  // avant-corps, facades drawn ~1 m proud of the cadastral line), the strip between the wall and the footprint is
  // made solid, so riders (and the chase camera) can't get inside the model (visual QA stfrancois-13)
  const gaps = gapColliders(kept, rings, bd);
  if (gaps.length) out.colliders = [...(out.colliders ?? []), ...gaps];
  // ---- walkable low slabs: flat LOD2 roofs less than 1.2 m above the terrain (the stone terrace west of the
  // Poste, 0–0.85 m up) become decks, so riders and walkers stand on the drawn surface (visual QA stfrancois-w11-09)
  const decks = slabDecks(roofs, bd);
  if (decks.length) out.colliders = [...(out.colliders ?? []), ...decks];
  out.buildings.push({ key: bd.key, name: bd.name, ids: bd.ids, osm: bd.osm, ground: bd.ground, roofColor: bd.roofColor, facets: kept, roofs: { tris: roofs.tris, kind: roofs.kind.join('') }, extras });
  total.facets += kept.length; total.wallTris += kept.reduce((a, f) => a + f.tris.length / 6, 0); total.roofTris += roofs.kind.length;
  console.log(`${bd.key}: ${kept.length} facets (${kept.filter((f) => f.style).length} styled), ${roofs.kind.length} roof tris, ${extras.length} extras`);
}

function covered(tris, s, y) {
  for (let t = 0; t < tris.length; t += 6) {
    const ax = tris[t] / 100, ay = tris[t + 1] / 100, bx = tris[t + 2] / 100, by = tris[t + 3] / 100, cx = tris[t + 4] / 100, cy = tris[t + 5] / 100;
    const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((s - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d, l2 = ((bx - ax) * (y - ay) - (s - ax) * (by - ay)) / d;
    if (l1 >= -1e-3 && l2 >= -1e-3 && l1 + l2 <= 1.001) return true;
  }
  return false;
}

function slabDecks(roofs, bd) {
  const tris = [];
  for (let i = 0, k = 0; i < roofs.tris.length; i += 9, k++) {
    if (roofs.kind[k] !== 'f') continue;
    const v = [0, 1, 2].map((j) => roofs.tris.slice(i + 3 * j, i + 3 * j + 3).map((q) => q / 100));
    const cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
    if (v[0][1] - hf.getHeight(cx, cz) < 1.2) tris.push(v);
  }
  if (!tris.length) return [];
  const inTri = (x, z) => tris.find(([a, b, c]) => {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    return l1 >= -1e-3 && l2 >= -1e-3 && l1 + l2 <= 1.001;
  });
  // strips 1 m wide along the slab's longest extent (z here), scanned every 0.25 m
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of tris) for (const p of t) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const res = [], W = 1.0, step = 0.25;
  for (let x = x0 + W / 2; x < x1; x += W) {
    let run = null;
    const flush = () => {
      if (!run || run.b - run.a < 0.5) { run = null; return; }
      const y = run.y, pts = [];
      // ramps down to the terrain at the open ends where the slab edge is a low step (0.15–1 m; the bike's step is
      // 0.6 m); higher edges are the retaining wall over the slope and stay edges
      const ga = hf.getHeight(x, run.a - 0.4), gb = hf.getHeight(x, run.b + 0.4);
      if (y - ga > 0.15 && y - ga < 1.0) pts.push([x, run.a - Math.max(0.8, (y - ga) / 0.3), ga + 0.02]);
      pts.push([x, run.a, y], [x, run.b, y]);
      if (y - gb > 0.15 && y - gb < 1.0) pts.push([x, run.b + Math.max(0.8, (y - gb) / 0.3), gb + 0.02]);
      res.push({ kind: 'deck', pts: pts.map((p) => p.map((q) => +q.toFixed(2))), width: W + 0.05, id: `stfrancois-slab:${bd.key}:${res.length}` });
      run = null;
    };
    for (let z = z0; z <= z1 + 1e-6; z += step) {
      const t = inTri(x, z);
      if (t) { if (!run) run = { a: z, b: z, y: t[0][1] }; run.b = z; } else flush();
    }
    flush();
  }
  return res;
}

function gapColliders(facets, rings, bd) {
  const res = [];
  const inF = (x, z) => rings.some((r) => pointInRing(x, z, r.ring));
  const dist = (x, z) => Math.min(...rings.map((r) => distToRing(x, z, r.ring)));
  for (const f of facets) {
    const [nx, nz] = f.n;
    const g0 = Math.min(...f.ground) / 100, g1 = Math.max(...f.ground) / 100;
    if (f.y[0] > g1 + 1.5 || f.s[1] - f.s[0] < 1) continue;
    const hs = [0.5, 2, 4, 6].map((h) => g0 + h);
    const P = (s, c) => [nx * (f.d + c) + nz * s, nz * (f.d + c) - nx * s];
    const step = 0.5, runs = [];
    let cur = null;
    for (let s = f.s[0] + 0.05; s <= f.s[1] - 0.05 + 1e-6; s += step) {
      const [x, z] = P(s, 0);
      const out = hs.some((y) => covered(f.tris, s, y)) && !inF(x, z) ? dist(x, z) : 0;
      if (out > 0.3) { if (!cur) cur = { a: s, b: s, dmax: 0 }; cur.b = s; cur.dmax = Math.max(cur.dmax, out); } else if (cur) { runs.push(cur); cur = null; }
    }
    if (cur) runs.push(cur);
    for (const r of runs) {
      const a = Math.max(f.s[0], r.a - step / 2), b = Math.min(f.s[1], r.b + step / 2), dep = -(r.dmax + 0.4);
      // ring CCW in plan doesn't matter for addPolygon; walls on each edge
      const ring = [P(a, 0), P(b, 0), P(b, dep), P(a, dep)].map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]);
      const cx = ring.reduce((q, p) => q + p[0], 0) / 4, cz = ring.reduce((q, p) => q + p[1], 0) / 4;
      // ways the robot rides cross some LOD2 walls (passages, corners): those strips stay open (design noGap)
      if ((bd.noGap ?? []).some(([x0, z0, x1, z1]) => cx > x0 && cx < x1 && cz > z0 && cz < z1)) continue;
      res.push({ kind: 'poly', ring, yMin: +(g0 - 2).toFixed(2), yMax: +(g1 + 6).toFixed(2), id: `stfrancois-gap:${bd.key}:${res.length}` });
    }
  }
  return res;
}

// ---- Chapelle de Guillaume Tell (Montbenon; visual QA flon-w12-14): drawn by hand in chapel.js on the frame of
// its footprint. Axis from the longest footprint edge, front = the side nearest CHAPEL.frontHd; the body is the
// square that fits the footprint behind the porch projection.
{
  const C = CHAPEL;
  const fp = fps.find((f) => pointInRing(C.at[0], C.at[1], f.ring));
  if (!fp) throw new Error('chapel footprint not found');
  const r = fp.ring, n = r.length / 2;
  let best = 0, tx = 1, tz = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1], L = Math.hypot(dx, dz);
    if (L > best) { best = L; tx = dx / L; tz = dz / L; }
  }
  const want = [Math.sin(C.frontHd / DEG), -Math.cos(C.frontHd / DEG)];
  let nn = [tz, -tx];
  for (const cand of [[tz, -tx], [-tz, tx], [tx, tz], [-tx, -tz]]) if (cand[0] * want[0] + cand[1] * want[1] > nn[0] * want[0] + nn[1] * want[1]) nn = cand;
  const [nx, nz] = nn, ax = nz, az = -nx; // a: right when facing the front
  let x0 = 0, z0 = 0;
  for (let i = 0; i < n; i++) { x0 += r[2 * i] / n; z0 += r[2 * i + 1] / n; }
  let a0 = Infinity, a1 = -Infinity, k0 = Infinity, k1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const dx = r[2 * i] - x0, dz = r[2 * i + 1] - z0, a = dx * ax + dz * az, k = dx * nx + dz * nz;
    a0 = Math.min(a0, a); a1 = Math.max(a1, a); k0 = Math.min(k0, k); k1 = Math.max(k1, k);
  }
  const h = ((a1 - a0) + (k1 - C.porch - k0)) / 4, am = (a0 + a1) / 2, km = (k0 + k1 - C.porch) / 2;
  const ox = x0 + am * ax + km * nx, oz = z0 + am * az + km * nz;
  const at = (a, k) => hf.getHeight(ox + a * ax + k * nx, oz + a * az + k * nz);
  const ground = at(0, h + C.porch + 0.8), base = Math.min(...[[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, k]) => at(a, k)));
  const r2 = (v) => +v.toFixed(2), r3 = (v) => +v.toFixed(4);
  out.chapel = { key: C.key, name: C.name, ids: [fp.id], o: [r2(ox), r2(oz)], n: [r3(nx), r3(nz)], h: r2(h), p: C.porch, ground: r2(ground), base: r2(base), eave: C.eave, apex: r2(fp.yMax) };
  // the porch steps and the fountain trough stand outside the footprint (its generic collider stays)
  const P = (a, k) => [r2(ox + a * ax + k * nx), r2(oz + a * az + k * nz)];
  const kf = h + C.porch, wa = Math.min(1.95, h * 0.55);
  out.colliders = [...(out.colliders ?? []),
    { kind: 'poly', ring: [P(-wa, kf - 0.2), P(wa, kf - 0.2), P(wa, kf + 1.02), P(-wa, kf + 1.02)], yMin: r2(ground - 1), yMax: r2(ground + 0.5), id: 'stfrancois-chapel:steps' },
    { kind: 'poly', ring: [P(h - 0.2, -1.05), P(h + 0.9, -1.05), P(h + 0.9, 1.05), P(h - 0.2, 1.05)].map(([x, z]) => [x, z]), yMin: r2(ground - 1), yMax: r2(ground + 1.9), id: 'stfrancois-chapel:fountain' }];
  console.log('chapel:', out.chapel);
}

// ---- roof skirts on generic buildings we don't replace (design SKIRTS): the LOD2 top of the mansard
// building 992 above Grand-Pont is a set of slabs (521.8 / 522 / 523 / 524.3 m) whose edges are open, so from
// the street the 524.3 slab floats between the turrets with sky under it (visual QA flon-w10-06 / flon-w11-09 /
// flon-w12-08). Each open roof edge (rising ≤ 1.5 m) above `above` gets a vertical quad down to the roof under it (or the
// lowest roof it overhangs), 0.15 m into it. The generic building stays; these quads only close the gaps.
out.skirts = [];
for (const sk of SKIRTS) {
  const m = await massing([sk.id], fps, { tol: 2.0 });
  const all = [...m.roofs, ...m.walls];
  const key = (p) => p.map((q) => Math.round(q * 20)).join(',');
  const E = new Map();
  for (const t of all) for (let i = 0; i < 3; i++) {
    const a = t.v[i], b = t.v[(i + 1) % 3];
    if (Math.min(a[1], b[1]) < sk.above) continue;
    const k = [key(a), key(b)].sort().join('|');
    const e = E.get(k) ?? { a, b, n: 0 };
    e.n++;
    E.set(k, e);
  }
  const quads = [];
  for (const { a, b, n } of E.values()) {
    if (n !== 1 || Math.abs(a[1] - b[1]) > 1.5 || Math.hypot(a[0] - b[0], a[2] - b[2]) < sk.min) continue;
    const y = Math.min(a[1], b[1]);
    // the roof under the edge: highest roof surface ≥ 0.25 m below it, probed just inside and outside the edge
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), px = -dz / L, pz = dx / L;
    let floor = Infinity;
    for (const t of [0.15, 0.5, 0.85]) for (const side of [-0.4, 0.4]) {
      const x = a[0] + dx * t + px * side, z = a[2] + dz * t + pz * side;
      const top = surfaceBelow(m.roofs, x, z, y - 0.25);
      if (top !== null) floor = Math.min(floor, top);
    }
    if (!Number.isFinite(floor) || y - floor < 0.3) continue;
    const f = floor - 0.15;
    quads.push([[a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], f, b[2]], [a[0], f, a[2]]].map((p) => p.map((q) => +q.toFixed(2))));
  }
  out.skirts.push({ id: sk.id, name: sk.name, color: sk.color, quads });
  console.log(`skirts ${sk.id}: ${quads.length} quads`);
}

/** Highest roof surface at (x, z) that lies below yMax, or null. */
function surfaceBelow(tris, x, z, yMax) {
  let best = null;
  for (const t of tris) {
    const [a, b, c] = t.v;
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d;
    const l2 = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    if (l1 < -1e-6 || l2 < -1e-6 || l1 + l2 > 1 + 1e-6) continue;
    const y = a[1] + l1 * (b[1] - a[1]) + l2 * (c[1] - a[1]);
    if (y < yMax && (best === null || y > best)) best = y;
  }
  return best;
}

fs.mkdirSync(new URL('.', OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`stfrancois.json: ${fs.statSync(OUT).size} B`, total);
