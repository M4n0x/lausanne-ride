#!/usr/bin/env node
// Heroes pipeline: hand-placed hero details for Lausanne's star landmarks → public/data/heroes/heroes.json
//
//   node pipeline/heroes/build.mjs               stairs, fountain; the terrace parapets are kept as they are
//   node pipeline/heroes/build.mjs --parapets    also find the terrace parapets again (after a terrain change)
//   … --out file.json                            write somewhere else (to compare)
//
// Inputs (read-only): public/data/roads/roads.json (stair ways), data-raw/osm/osm.json (Fontaine de la Justice,
// terrace walls), public/data/buildings/buildings.bin.gz (LOD2 canopies),
// public/data/terrain (ground heights for the parapets only — the stairs follow the runtime
// heightfield, see src/world/heroes/profile.js).
import fs from 'node:fs';
import { lod2Triangles, topAt } from './lod2.mjs';
import { findParapets, osmParapets } from './parapets.mjs';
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
// 44176015). Between the lower and the upper flights lies the passage under Rue Pierre-Viret (way 5119059, a tunnel of
// pipeline/walls/build.py).
function wayPts(id, { from = 0, to = Infinity } = {}) {
  const w = wayById.get(id);
  if (!w) throw new Error(`roads.json: way ${id} missing`);
  const out = [];
  for (let i = 0; i < w.pts.length; i += 2) { const k = i / 2; if (k >= from && k <= to) out.push([w.pts[i], w.pts[i + 1]]); }
  return out;
}
/** A line without its last d metres. */
function short(pts, d) {
  const [a, b] = pts.slice(-2), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [...pts.slice(0, -1), [b[0] + ((a[0] - b[0]) * d) / L, b[1] + ((a[1] - b[1]) * d) / L]];
}
const WIDTH = 2.4;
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
    // OSM covered=yes over the whole way: the covered gallery runs on up to the cathedral terrace
    { pts: wayPts(1493604434), type: 'S', roof: true },
  ] },
  { id: 'viret', name: 'Escaliers du Marché (Rue Viret branch)', parts: [
    { pts: short(wayPts(302056845), WIDTH / 2 - 0.05), type: 'S', roof: true },   // (up to the edge of the landing, whose middle OSM joins)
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
  return { id: p.id, name: p.name, width: WIDTH, pts: pts.flat().map(r2), seg, canopy };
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

// The cathedral is modelled in src/world/heroes/cathedral.js (Wave 15); only its OSM id stays in the data.
const CATH_ID = 25718547;

// ------------------------------------------------------------------ Fontaine de la Justice (Place de la Palud)
const fRing = localRing(140773248);
let fx = 0, fz = 0;
for (const [x, z] of fRing.slice(0, -1)) { fx += x; fz += z; }
fx /= fRing.length - 1; fz /= fRing.length - 1;
let fr = 0;
for (const [x, z] of fRing) fr = Math.max(fr, Math.hypot(x - fx, z - fz));

// ------------------------------------------------------------------ terrace parapets (cathedral terrace, Esplanade du Château)
const file = new URL('public/data/heroes/heroes.json', ROOT);
const redo = process.argv.includes('--parapets') || !fs.existsSync(file);
const parapets = redo ? [] : JSON.parse(fs.readFileSync(file, 'utf8')).parapets;
if (redo) {
  const roadPts = roads.ways.map((w) => w.pts);
  const props = read('public/data/props/props.json');
  const propsWalls = [...props.walls, ...props.fences].map((w) => w.slice(1).map((v) => v * props.unit));
  const geomOf = (e) => e.geometry.flatMap((g) => { const p = wgs84ToLocal(g.lat, g.lon); return [p.x, p.z]; });
  const osmWalls = osm.elements.filter((e) => e.type === 'way' && /^(wall|retaining_wall)$/.test(e.tags?.barrier ?? '') && e.geometry).map(geomOf);
  const parTris = await lod2Triangles(25, -1210, 180, -850);
  const stairs = pieces.map((p) => p.pts);
  const nearStairs = (x, z) => stairs.some((P) => { for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.5) return true; } return false; });
  const lines = [...osmParapets(hf, { osmWalls, propsWalls, roads: roadPts }),
    ...findParapets(hf, { roads: roadPts, walls: osmWalls, tris: parTris }).map((l) => ({ ...l, pts: l.pts.map((p) => ({ x: p.x, z: p.z, y: p.y, low: hf.getHeight(p.x + p.dx * 1.5, p.z + p.dz * 1.5) })) }))];
  const kept = [];
  for (const l of lines) {
    let run = [];
    const flush = () => { if (run.length >= 5) { parapets.push({ zone: l.zone, pts: run.flatMap((p) => [r2(p.x), r2(p.y), r2(p.z), r2(p.low)]) }); kept.push(...run); } run = []; };
    for (const p of l.pts) {
      if (nearStairs(p.x, p.z) || kept.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.9)) { flush(); continue; }
      run.push(p);
    }
    flush();
  }
}

const out = {
  version: 1,
  source: 'OpenStreetMap contributors (ways, outlines); swisstopo swissBUILDINGS3D 3.0 (canopies)',
  escaliers: { pieces, clear, roadWays: [23395578, 1494277834, 302056840, 302056842, 1493604434, 302056845] },
  cathedral: { id: CATH_ID },
  parapets,
  fountains: [{ id: 'justice', name: 'Fontaine de la Justice', x: r2(fx), z: r2(fz), r: r2(fr) }],
};
const o = process.argv.indexOf('--out');
const dest = o > 0 ? process.argv[o + 1] : file;
fs.writeFileSync(dest, JSON.stringify(out));
console.log(`heroes.json: ${fs.statSync(dest).size} B; stairs ${pieces.length} pieces, ${clear.length} side ways; ${parapets.length} parapets${redo ? '' : ' (kept)'}; fountain at ${fx.toFixed(1)},${fz.toFixed(1)} r ${fr.toFixed(2)}`);
