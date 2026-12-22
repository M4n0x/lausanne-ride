#!/usr/bin/env node
// Heroes pipeline: hand-placed hero details for Lausanne's star landmarks → public/data/heroes/heroes.json
//
//   node pipeline/heroes/build.mjs
//
// Inputs (read-only): public/data/roads/roads.json (stair ways), data-raw/osm/osm.json (cathedral outline,
// Fontaine de la Justice), public/data/buildings/buildings.bin.gz (LOD2 cathedral walls, canopies),
// public/data/terrain (ground heights for the cathedral details only — the stairs follow the runtime
// heightfield, see src/world/heroes/profile.js).
import fs from 'node:fs';
import { lod2Triangles, topAt } from './lod2.mjs';
import { wallFacets } from './facets.mjs';
import { Heightfield } from '../../src/core/heightfield.js';
import { wgs84ToLocal } from '../../src/core/geo.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, ROOT), 'utf8'));
const r2 = (v) => Math.round(v * 100) / 100;
const hf = await Heightfield.load();
const roads = read('public/data/roads/roads.json');
const osm = read('data-raw/osm/osm.json');
const wayById = new Map(roads.ways.map((w) => [w.id, w]));
const osmById = new Map(osm.elements.filter((e) => e.type === 'way').map((e) => [e.id, e]));
const localRing = (id) => osmById.get(id).geometry.map((g) => { const p = wgs84ToLocal(g.lat, g.lon); return [p.x, p.z]; });

// ------------------------------------------------------------------ Escaliers du Marché
// Pieces = continuous stair runs (a deck each). Each part: OSM way (or explicit points), 'S' steps / 'F' flat
// landing, roof true where the real timber roof is (OSM building=roof ways 44389807, 44389808, 342140385,
// 44176015). The crossing under Rue Pierre-Viret (way 5119059, tunnel) is left to the ground.
function wayPts(id, { from = 0, to = Infinity } = {}) {
  const w = wayById.get(id);
  if (!w) throw new Error(`roads.json: way ${id} missing`);
  const out = [];
  for (let i = 0; i < w.pts.length; i += 2) { const k = i / 2; if (k >= from && k <= to) out.push([w.pts[i], w.pts[i + 1]]); }
  return out;
}
const PIECES = [
  { id: 'lower', name: 'Escaliers du Marché (lower flights)', parts: [
    { pts: wayPts(23395578), type: 'S', roof: true },
    { pts: wayPts(1494277832), type: 'F', roof: true },
    { pts: wayPts(1494277834), type: 'S', roof: true },
    { pts: wayPts(1494277833), type: 'F', roof: true },
  ] },
  { id: 'upper', name: 'Escaliers du Marché (upper flights)', parts: [
    { pts: wayPts(302056840), type: 'S', roof: false },
    { pts: wayPts(5119057), type: 'F', roof: false },
    { pts: wayPts(302056842), type: 'S', roof: true },
    { pts: [[35.4, -925.1], [34.6, -928.5]], type: 'F', roof: true },
    { pts: wayPts(1493604434, { to: 3 }), type: 'S', roof: true },
    { pts: wayPts(1493604434, { from: 3 }), type: 'S', roof: false },
  ] },
  { id: 'viret', name: 'Escaliers du Marché (Rue Viret branch)', parts: [
    { pts: wayPts(302056845), type: 'S', roof: true },
  ] },
];

const escTris = await lod2Triangles(-40, -950, 70, -860);
const pieces = PIECES.map((p) => {
  const pts = [], seg = [];
  for (const part of p.parts) {
    for (let i = 0; i < part.pts.length; i++) {
      const q = part.pts[i];
      const last = pts[pts.length - 1];
      if (last && Math.hypot(last[0] - q[0], last[1] - q[1]) < 0.05) continue;
      if (pts.length) seg.push(part.type + (part.roof ? 'R' : '')); // type of the segment ending at q
      pts.push(q);
    }
  }
  // LOD2 canopies above the centreline (absolute top y every metre) so the timber roof can sit over them
  let L = 0;
  const canopy = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    for (let s = canopy.length ? Math.ceil(L) - L : 0; s <= len; s += 1) {
      const x = ax + ((bx - ax) * s) / len, z = az + ((bz - az) * s) / len;
      const y = topAt(escTris, x, z, (t) => t.kind === 0);
      const g = hf.getHeight(x, z);
      canopy.push(y !== null && y - g < 6 ? r2(y) : null);
    }
    L += len;
  }
  return { id: p.id, name: p.name, width: 2.4, pts: pts.flat().map(r2), seg, canopy };
});

// Ways that join the stairs from the side (footways, the crossing of Rue Viret, the terrace): roof posts keep
// clear of them (the robot / riders cut corners along these OSM lines).
const used = new Set([23395578, 1494277832, 1494277834, 1494277833, 302056840, 5119057, 302056842, 1493604434, 302056845]);
const clear = [];
{
  const near = (x, z) => pieces.some((p) => { for (let i = 0; i < p.pts.length; i += 2) if (Math.hypot(p.pts[i] - x, p.pts[i + 1] - z) < 4) return true; return false; });
  for (const w of roads.ways) {
    if (used.has(w.id) || w.tunnel && w.id !== 5119059) continue;
    let hit = false;
    for (let i = 0; i < w.pts.length && !hit; i += 2) hit = near(w.pts[i], w.pts[i + 1]);
    if (hit) clear.push({ id: w.id, pts: w.pts.map(r2) });
  }
}

// ------------------------------------------------------------------ Cathédrale: wall details
const CATH_ID = 25718547;
const outline = localRing(CATH_ID);
function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function distToRing(x, z, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const near = (x, z) => pointInRing(x, z, outline) || distToRing(x, z, outline) < 2.0;
const allTris = await lod2Triangles(40, -985, 185, -885);
const cathTris = allTris.filter((t) => {
  const cx = (t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, cz = (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3;
  return t.kind === 3 && near(cx, cz);
});
const facets = wallFacets(cathTris).filter((g) => g.area >= 20);

const features = [];
const pt = (p) => p.map(r2);
const nrm = (g) => [r2(g.nx), r2(g.nz)];
const ground = (x, z) => hf.getHeight(x, z);
/** Open air in front of the wall at (u, y): the highest LOD2 surface 1.6 m out is below y. */
function openAir(g, u, y, out = 1.6) {
  const [x, , z] = g.point(u, 0, out);
  const top = topAt(allTris, x, z);
  return top === null || top < y;
}
/** Contiguous covered vertical run at wall column u that contains height y (or the topmost run). */
function column(g, u) {
  const { cell } = g.mask;
  let top = null, bot = null;
  for (let y = g.y1 - cell / 2; y > g.y0; y -= cell / 2) {
    const c = g.covered(u, y);
    if (c && top === null) top = y;
    if (top !== null && c) bot = y;
    if (top !== null && !c) break;
  }
  return top === null ? null : { top, bot };
}
/** Covered u-intervals of a facet at height y. */
function intervals(g, y) {
  const out = [];
  let start = null;
  for (let u = g.u0; u <= g.u1 + 0.25; u += 0.25) {
    const c = u <= g.u1 && g.covered(u, y);
    if (c && start === null) start = u;
    if (!c && start !== null) { out.push([start, u - 0.25]); start = null; }
  }
  return out;
}
function findFacet(x, z, heading, tol = 0.8) {
  let best = null;
  for (const g of facets) {
    const dh = Math.abs(((g.heading - heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    if (dh > 0.3) continue;
    const off = Math.abs(x * g.nx + z * g.nz - g.d);
    const u = x * g.tx + z * g.tz;
    if (off < tol && u > g.u0 && u < g.u1 && (!best || g.area > best.area)) best = g;
  }
  return best;
}

const reserved = []; // [facet, u0, u1] reserved for the special features
const S = Math.PI; // heading of a wall facing south (+z)
const head = -171 * Math.PI / 180;

// Rose window, south transept façade (LOD2: two planes, x 126.4–136.9 at z ≈ −912 and a 1 m deeper
// part to the east; the rose goes on the western, wider one)
{
  const g = findFacet(131.6, -912.2, head);
  if (!g) throw new Error('rose facet not found');
  const u = 131.6 * g.tx + -912.2 * g.tz;
  const iv = intervals(g, 530).find(([a, b]) => a <= u && b >= u);
  const uc = (iv[0] + iv[1]) / 2, width = iv[1] - iv[0];
  const col = column(g, uc);
  const [gx, , gz] = g.point(uc, 0);
  const gy = ground(gx, gz);
  const r = Math.min(3.6, width * 0.34);
  const cy = gy + 0.54 * (col.top - gy);
  // rose in its square frame, the blind arcade gallery above it (up to the gable foot `top`), and below it the
  // three round-arched windows with colonnettes ('triplet', bottom at o)
  features.push({ t: 'rose', o: pt(g.point(uc, cy)), n: nrm(g), r: r2(r), top: r2(col.top), face: r2(width) });
  features.push({ t: 'triplet', o: pt(g.point(uc, cy - r - 6.2)), n: nrm(g), w: r2(Math.min(7.6, width * 0.78)), h: 5.0 });
  // gable moulding bands at eave height
  reserved.push([g, iv[0], iv[1]]);
}
// Portail peint: the porch on the south side of the nave (x ≈ 108–116, z ≈ −914)
{
  const g = findFacet(112, -913.9, head);
  if (!g) throw new Error('portal facet not found');
  const u = 112 * g.tx + -913.9 * g.tz;
  const iv = intervals(g, 526).find(([a, b]) => a <= u + 0.5 && b >= u - 0.5);
  const uc = (iv[0] + iv[1]) / 2, width = iv[1] - iv[0];
  const [gx, , gz] = g.point(uc, 0);
  const gy = ground(gx, gz);
  const col = column(g, uc);
  const w = Math.min(5.0, width * 0.6);
  const h = Math.min(col.top - gy - 0.9, w * 0.5 + 4.6 + w * 0.87 - w * 0.5);
  features.push({ t: 'portal', o: pt(g.point(uc, gy - 0.05)), n: nrm(g), w: r2(w), h: r2(h), face: r2(width), top: r2(col.top) });
  reserved.push([g, iv[0] - 0.5, iv[1] + 0.5]);
}

const BAY = 5.2;
let nLancets = 0, nButtress = 0, nBands = 0;
for (const g of facets) {
  const len = g.u1 - g.u0;
  if (len < 2.2) continue;
  const midY = g.y0 + Math.min(6, (g.y1 - g.y0) * 0.5);
  const ivs = intervals(g, Math.max(midY, g.y0 + 4));
  for (const [ia, ib] of ivs) {
    const L = ib - ia;
    if (L < 2.4) continue;
    const n = Math.max(1, Math.floor(L / BAY));
    const P = L / n;
    const bays = [];
    for (let i = 0; i < n; i++) bays.push(ia + P * (i + 0.5));
    let sillY = null;
    const placed = [];
    for (const uc of bays) {
      if (reserved.some(([ug, a, b]) => ug === g && uc >= a - 1 && uc <= b + 1)) continue;
      const col = column(g, uc);
      if (!col) continue;
      const [gx, , gz] = g.point(uc, 0);
      const gy = ground(gx, gz);
      const bot0 = Math.max(col.bot, gy);
      const Hc = col.top - bot0;
      if (Hc < 4.5) continue;
      const top = col.top - Math.min(3.0, Math.max(1.1, 0.14 * Hc));
      let h = Math.min(8.5, Math.max(3.0, 0.5 * Hc));
      let bot = top - h;
      if (bot < gy + 2.6) { bot = gy + 2.6; h = top - bot; }
      if (h < 2.6) continue;
      let w = Math.min(2.3, Math.max(0.9, h * 0.27), P - 1.4);
      if (w < 0.8) continue;
      let ok = false;
      for (let k = 0; k < 4 && !ok; k++) {
        ok = g.rectCovered(uc - w / 2 - 0.3, uc + w / 2 + 0.3, bot - 0.3, top + 0.3) && openAir(g, uc, bot - 0.2);
        if (!ok) { w *= 0.8; h *= 0.85; bot = top - h; }
      }
      if (!ok || w < 0.75) continue;
      features.push({ t: 'lancet', o: pt(g.point(uc, bot)), n: nrm(g), w: r2(w), h: r2(h), twin: w >= 1.6 });
      placed.push(uc);
      nLancets++;
      sillY = sillY === null ? bot : Math.min(sillY, bot);
    }
    // buttress fins between bays on walls that stand on the ground
    const colMid = column(g, (ia + ib) / 2);
    if (!colMid) continue;
    const [mx, , mz] = g.point((ia + ib) / 2, 0);
    const gy = ground(mx, mz);
    const standing = colMid.bot <= gy + 0.5 && colMid.top - gy > 7;
    if (standing && n >= 2) {
      for (let i = 1; i < n; i++) {
        const ub = ia + P * i;
        const col = column(g, ub);
        if (!col) continue;
        const top = col.top - 0.8;
        if (!g.rectCovered(ub - 0.4, ub + 0.4, gy + 0.3, top) || !openAir(g, ub, gy + 0.5, 1.2)) continue;
        const [bx, , bz] = g.point(ub, 0);
        features.push({ t: 'buttress', o: pt([bx, ground(bx, bz) - 0.4, bz]), n: nrm(g), w: 0.9, d: r2(Math.min(1.6, 0.6 + 0.06 * (top - gy))), h: r2(top - ground(bx, bz) + 0.4) });
        nButtress++;
      }
    }
    // string course under the windows
    if (standing && placed.length >= 2 && sillY !== null) {
      const y = sillY - 0.35;
      // largest covered run at that height within the interval
      const runs = intervals(g, y).map(([a, b]) => [Math.max(a, ia), Math.min(b, ib)]).filter(([a, b]) => b - a > 3);
      for (const [a, b] of runs) {
        if (!openAir(g, (a + b) / 2, y - 0.2, 0.6)) continue;
        features.push({ t: 'band', a: pt(g.point(a + 0.1, y)), b: pt(g.point(b - 0.1, y)), n: nrm(g) });
        nBands++;
      }
    }
  }
}

// Tower pinnacles: apexes of the LOD2 corner turrets (belfry, lantern tower) — a local top with a twin at the same
// height 8–16 m away (the main spires have none). `cone` = apex height above the turret's base ring.
{
  const verts = [];
  for (const t of allTris) for (const v of t.v) if (v[1] > 560 && near(v[0], v[2])) verts.push(v);
  const apex = verts.filter((v) => !verts.some((w) => w[1] > v[1] + 0.05 && Math.hypot(w[0] - v[0], w[2] - v[2]) < 3));
  const uniq = [];
  for (const v of apex) if (!uniq.some((u) => Math.hypot(u[0] - v[0], u[2] - v[2]) < 0.5)) uniq.push(v);
  for (const v of uniq) {
    const twins = uniq.filter((u) => u !== v && Math.abs(u[1] - v[1]) < 1 && Math.hypot(u[0] - v[0], u[2] - v[2]) > 8 && Math.hypot(u[0] - v[0], u[2] - v[2]) < 16);
    if (twins.length < 2) continue;
    let ring = -Infinity, rr = 0;
    for (const w of verts) {
      const d = Math.hypot(w[0] - v[0], w[2] - v[2]);
      if (d > 0.5 && d < 1.6 && w[1] < v[1] - 0.3 && w[1] > ring) { ring = w[1]; rr = d; }
    }
    if (!Number.isFinite(ring) || v[1] - ring < 1.5) continue; // real turret caps only
    features.push({ t: 'pinnacle', o: pt(v), cone: r2(v[1] - ring), r: r2(rr) });
  }
}

// ------------------------------------------------------------------ Fontaine de la Justice (Place de la Palud)
const fRing = localRing(140773248);
let fx = 0, fz = 0;
for (const [x, z] of fRing.slice(0, -1)) { fx += x; fz += z; }
fx /= fRing.length - 1; fz /= fRing.length - 1;
let fr = 0;
for (const [x, z] of fRing) fr = Math.max(fr, Math.hypot(x - fx, z - fz));

const out = {
  version: 1,
  source: 'OpenStreetMap contributors (ways, outlines); swisstopo swissBUILDINGS3D 3.0 (cathedral walls, canopies)',
  escaliers: { pieces, clear, roadWays: [23395578, 1494277834, 302056840, 302056842, 1493604434, 302056845] },
  cathedral: { id: CATH_ID, features },
  fountains: [{ id: 'justice', name: 'Fontaine de la Justice', x: r2(fx), z: r2(fz), r: r2(fr) }],
};
fs.mkdirSync(new URL('public/data/heroes/', ROOT), { recursive: true });
const file = new URL('public/data/heroes/heroes.json', ROOT);
fs.writeFileSync(file, JSON.stringify(out));
console.log(`heroes.json: ${fs.statSync(file).size} B; stairs ${pieces.length} pieces, ${clear.length} side ways; cathedral ${features.length} features ` +
  `(${nLancets} lancets, ${nButtress} buttresses, ${nBands} bands); fountain at ${fx.toFixed(1)},${fz.toFixed(1)} r ${fr.toFixed(2)}`);
