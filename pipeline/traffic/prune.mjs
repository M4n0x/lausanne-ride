#!/usr/bin/env node
// Second pipeline pass: drop parked cars that would block a route of the robot graph (src/robot/graph.js):
// footways crossing car parks, off-road links between dead ends, square crossings. Every graph edge keeps
// CLEAR m of free space on both sides (carriageways: their half width − 0.4 m). Also drops cars in a dock
// spawn's keep-out (format.js dockKeepOut: published `clear` corridors + 24 m ahead / 6.5 m around) and cars
// touching a trolleybus pole (wires.json).
//   node pipeline/traffic/prune.mjs   (after build_traffic.py and build_wires.py; rewrites parked.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../../src/robot/graph.js';
import { TYPES, parseParked, segRectDistance, dockKeepOut, carInKeepOut } from '../../src/world/traffic/format.js';
import { parseWires } from '../../src/world/traffic/wires.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLEAR = 1.1;
const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'primary_link', 'secondary_link', 'tertiary_link', 'busway', 'living_street']);
const parkedPath = path.join(ROOT, 'public/data/traffic/parked.json');
const parked = JSON.parse(fs.readFileSync(parkedPath, 'utf8'));
const roads = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/roads/roads.json'), 'utf8'));
const g = buildGraph(roads, {});

// segments of every edge with their clearance, in a 16 m grid
const CELL = 16, grid = new Map();
const put = (seg) => {
  const r = seg[4] + 6;
  for (let ix = Math.floor((Math.min(seg[0], seg[2]) - r) / CELL); ix <= Math.floor((Math.max(seg[0], seg[2]) + r) / CELL); ix++) {
    for (let iz = Math.floor((Math.min(seg[1], seg[3]) - r) / CELL); iz <= Math.floor((Math.max(seg[1], seg[3]) + r) / CELL); iz++) {
      const k = `${ix},${iz}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(seg);
    }
  }
};
let nSeg = 0;
for (const [i, n] of g.nodes.entries()) {
  for (const e of n.adj) {
    if (e.dir < 0 || e.to === i) continue;
    const b = g.nodes[e.to];
    const w = e.way >= 0 ? g.ways[e.way] : null;
    const clear = w && CAR.has(w.kind) ? Math.max(CLEAR, w.width / 2 - 0.4) : CLEAR;
    put([n.x, n.z, b.x, b.z, clear]); nSeg++;
  }
}

const docks = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/docks/docks.json'), 'utf8')).docks.map(dockKeepOut);
const wiresPath = path.join(ROOT, 'public/data/traffic/wires.json');
const poles = fs.existsSync(wiresPath) ? parseWires(JSON.parse(fs.readFileSync(wiresPath, 'utf8'))).poles : [];
for (const p of poles) put([p.x, p.z, p.x, p.z, 0.4]);

const cars = parseParked(parked);
const keep = [];
let dropped = 0, droppedDock = 0;
const a = parked.cars;
cars.forEach((c, i) => {
  const T = TYPES[c.type];
  if (docks.some((k) => carInKeepOut(c, k))) { droppedDock++; return; }
  const segs = grid.get(`${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`) || [];
  for (const s of segs) {
    if (segRectDistance(s[0], s[1], s[2], s[3], c.x, c.z, c.heading, T.L / 2, T.W / 2) < s[4]) { dropped++; return; }
  }
  keep.push(a[4 * i], a[4 * i + 1], a[4 * i + 2], a[4 * i + 3]);
});
parked.cars = keep;
fs.writeFileSync(parkedPath, JSON.stringify(parked));
const rep = path.join(ROOT, 'reports/traffic/pipeline.json');
const j = fs.existsSync(rep) ? JSON.parse(fs.readFileSync(rep, 'utf8')) : {};
j.prune = { segments: nSeg, dropped, droppedDock, poles: poles.length, kept: keep.length / 4, bytes: fs.statSync(parkedPath).size };
fs.writeFileSync(rep, JSON.stringify(j, null, 1));
console.log(JSON.stringify(j.prune));
