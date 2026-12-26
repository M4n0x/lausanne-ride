#!/usr/bin/env node
// Heroes pipeline: hand-placed hero details for Lausanne's star landmarks → public/data/heroes/heroes.json
//
//   node pipeline/heroes/build.mjs               stairs, fountain; the terrace parapets are kept as they are
//   node pipeline/heroes/build.mjs --parapets    also find the terrace parapets again (after a terrain change)
//   … --out file.json                            write somewhere else (to compare)
//
// Inputs (read-only): escaliers.json (the covered stairs, by hand), public/data/roads/roads.json (the ways that join them),
// data-raw/osm/osm.json (Fontaine de la Justice, terrace walls), public/data/walls, and for --parapets the LOD2 buildings and
// public/data/terrain.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { lod2Triangles } from './lod2.mjs';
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
// Flights, walls and roofs as measured: escaliers.json, by hand (pipeline/heroes/README.md). pipeline/stairs/build.py opens the ground along the
// flights; `clear`: the ways that join the stairs from the side, where roof posts keep off (the robot and riders cut corners along them).
const { about, ...escaliers } = read('pipeline/heroes/escaliers.json');
const used = new Set(escaliers.flights.flatMap((f) => [f.id, ...(f.with ?? [])]));
const clear = roads.ways.filter((w) => !used.has(w.id) && !w.area && (!w.tunnel || w.id === 5119059) && escaliers.flights.some((f) => {
  for (let i = 0; i < w.pts.length; i += 2) for (let k = 0; k < f.p.length; k += 2) if (Math.hypot(f.p[k] - w.pts[i], f.p[k + 1] - w.pts[i + 1]) < 4) return true;
  return false;
})).map((w) => ({ id: w.id, pts: w.pts.map(r2) }));

// The cathedral is modelled in src/world/heroes/cathedral.js (Wave 15); only its OSM id stays in the data.
const CATH_ID = 25718547;

// ------------------------------------------------------------------ Fontaine de la Justice (Place de la Palud)
const fRing = localRing(140773248);
let fx = 0, fz = 0;
for (const [x, z] of fRing.slice(0, -1)) { fx += x; fz += z; }
fx /= fRing.length - 1; fz /= fRing.length - 1;
let fr = 0;
for (const [x, z] of fRing) fr = Math.max(fr, Math.hypot(x - fx, z - fz));

const ON_WALL = 2.5; // m
// ------------------------------------------------------------------ terrace parapets (cathedral terrace, Esplanade du Château)
// All of them, found once. (heroes.json holds what the walls leave over: read from there, the list only got shorter, run by run.)
const file = new URL('public/data/heroes/heroes.json', ROOT), found = new URL('pipeline/heroes/parapets.json', ROOT);
const redo = process.argv.includes('--parapets') || !fs.existsSync(found);
const parapets = redo ? [] : JSON.parse(fs.readFileSync(found, 'utf8'));
if (redo) {
  const roadPts = roads.ways.map((w) => w.pts);
  const props = read('public/data/props/props.json');
  const propsWalls = [...props.walls, ...props.fences.slice(0, props.fences.length - (props.guards ?? 0))].map((w) => w.slice(1).map((v) => v * props.unit));
  const geomOf = (e) => e.geometry.flatMap((g) => { const p = wgs84ToLocal(g.lat, g.lon); return [p.x, p.z]; });
  const osmWalls = osm.elements.filter((e) => e.type === 'way' && /^(wall|retaining_wall)$/.test(e.tags?.barrier ?? '') && e.geometry).map(geomOf);
  const parTris = await lod2Triangles(25, -1210, 180, -850);
  const stairs = escaliers.flights.map((f) => f.p);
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
  fs.writeFileSync(found, JSON.stringify(parapets));
}

// The walls layer (public/data/walls) draws each retaining wall with its own parapet (w19). Here only what stands along none of them:
// with both, the terrace of the cathedral had a parapet over the wall and another one a metre in front of it.
const faces = JSON.parse(gunzipSync(fs.readFileSync(new URL('public/data/walls/walls.json.gz', ROOT)))).walls.filter((w) => !['portal', 'barrel'].includes(w.k) && !w.g)
  .flatMap((w) => Array.from({ length: w.p.length / 4 - 1 }, (_, k) => [w.p[4 * k], w.p[4 * k + 1], w.p[4 * k + 4], w.p[4 * k + 5]]));
const onWall = (x, z) => faces.some(([ax, az, bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < ON_WALL;
});
const free = parapets.flatMap((p) => {
  const runs = [[]];
  for (let i = 0; i < p.pts.length; i += 4) onWall(p.pts[i], p.pts[i + 2]) ? runs.push([]) : runs.at(-1).push(...p.pts.slice(i, i + 4));
  return runs.filter((r) => r.length >= 4 * 5).map((pts) => ({ ...p, pts }));
});

const out = {
  version: 1,
  source: 'OpenStreetMap contributors (ways, outlines); swisstopo swissSURFACE3D 2025 (covered stairs)',
  escaliers: { ...escaliers, clear },
  cathedral: { id: CATH_ID },
  parapets: free,
  fountains: [{ id: 'justice', name: 'Fontaine de la Justice', x: r2(fx), z: r2(fz), r: r2(fr) }],
};
const o = process.argv.indexOf('--out');
const dest = o > 0 ? process.argv[o + 1] : file;
fs.writeFileSync(dest, JSON.stringify(out));
console.log(`heroes.json: ${fs.statSync(dest).size} B; stairs ${escaliers.flights.length} flights under ${escaliers.roofs.length} roofs, ${clear.length} side ways; ${free.length} parapets of ${parapets.length}${redo ? '' : ' (kept)'}; fountain at ${fx.toFixed(1)},${fz.toFixed(1)} r ${fr.toFixed(2)}`);
