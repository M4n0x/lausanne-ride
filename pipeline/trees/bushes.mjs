#!/usr/bin/env node
// The bushes, hedges and planted banks the laser saw (bushes.json.gz, measure_bushes.py) -> public/data/grass/bushes.bin.gz. After trees and grass:
// node pipeline/trees/bushes.mjs (10 s). A bush in the way of ways, pavements, walls, houses, tracks and what is drawn by hand moves aside by up to 1.5 m or gets
// narrower, whatever changes it least; where neither helps it goes.
import fs from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld } from '../../src/physics/collision.js';
import { registerColliders as buildings } from '../../src/world/buildings/colliders.js';
import { inRing, parseCover, classAt, KIND } from '../../src/world/terrain/cover.js';
import { parseTrees } from '../../src/world/trees/format.js';
import { BUSHES, bushOutline, encodeBushes, parseHedges, parsePlants, shrubKey, shrubsOf } from '../../src/world/grass/format.js';
import { domeRecords } from '../../src/world/hero-lakeside/olympic-green.js';
import { gardenBushes, gardenFlowers, gardenHedges } from '../../src/world/props/casino-garden.js';
import { loadExclusions } from './exclusions.mjs';
import { streets } from './streets.mjs';
import { bareGround, BARE } from './bare.mjs';

const root = new URL('../../', import.meta.url), data = new URL('public/data/', root);
const gz = (p, base = data) => gunzipSync(fs.readFileSync(new URL(p, base))), json = (p, base = data) => JSON.parse(fs.readFileSync(new URL(p, base)));
const list = JSON.parse(gz('bushes.json.gz', import.meta.url));
const hf = await Heightfield.load(), world = new CollisionWorld(hf);
await buildings(world, { assets, heightfield: hf });
const occupied = await loadExclusions(), cover = parseCover(gz('terrain/cover.bin.gz'));

const CELL = 16;
/** things in squares of 16 m: add(x0, z0, x1, z1, reach, value), at(x, z) */
function squares() {
  const m = new Map();
  return {
    add(x0, z0, x1, z1, r, v) {
      for (let i = Math.floor((Math.min(x0, x1) - r) / CELL); i <= Math.floor((Math.max(x0, x1) + r) / CELL); i++)
        for (let j = Math.floor((Math.min(z0, z1) - r) / CELL); j <= Math.floor((Math.max(z0, z1) + r) / CELL); j++) { const k = i * 4096 + j; if (!m.has(k)) m.set(k, []); m.get(k).push(v); }
    },
    at: (x, z) => m.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || [],
  };
}
const toSeg = (x, z, a, b, c, d) => { const ex = c - a, ez = d - b, u = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a - u * ex, z - b - u * ez); };

const street = streets(json('roads/roads.json').ways, json('roads/render.json').corners), walls = squares(), green = squares(), small = squares();
for (const w of JSON.parse(gz('walls/walls.json.gz')).walls) for (let i = 0; i + 7 < w.p.length; i += 4) { const g = [w.p[i], w.p[i + 1], w.p[i + 4], w.p[i + 5]]; walls.add(...g, 3, g); }
for (const h of [...parseHedges(gz('grass/hedges.bin.gz')), ...parsePlants(gz('grass/gardens.bin.gz')), ...domeRecords(), ...gardenHedges(), ...gardenBushes(), ...gardenFlowers()]) green.add(h.x0, h.z0, h.x1, h.z1, 2, h);
const tb = gz('trees/trees.bin.gz');
for (const t of parseTrees(tb.buffer.slice(tb.byteOffset, tb.byteOffset + tb.length))) if (t.height < 5) small.add(t.x, t.z, t.x, t.z, 3, t);
const docks = json('docks/docks.json').docks;
const byHand = [...json('pipeline/cover/gardens.json', root).gardens.map((g) => g.area.flat()), ...['theatre', 'cite', 'roches', 'museum-square'].flatMap((f) => json(`pipeline/cover/${f}.json`, root).pieces.map((p) => p.p.flat()))];

// what the roads layer draws there: streets, pavements, paths and squares (pipeline/grass/paved.mjs)
const paved = fs.readFileSync(new URL('data-raw/grass/paved.bin', root)), on = (x, z) => paved[Math.floor((z + 1500) * 2) * 5000 + Math.floor((x + 1250) * 2)];
const why = { way: 0, drawn: 0, corner: 0, pavement: 0, wall: 0, house: 0, front: 0, layer: 0, hard: 0, tree: 0, hedge: 0, hand: 0, water: 0, narrower: 0, moved: 0 };
/** the bush as the game reads it (parseBushes) */
const drawn = (b, w) => {
  const h = Math.max(0.2, b.length + (b.clipped ? 0 : w * 0.35)) / 2, ex = Math.cos(b.angle) * h, ez = Math.sin(b.angle) * h;
  return { x0: b.x - ex, z0: b.z - ez, x1: b.x + ex, z1: b.z + ez, width: w, kind: b.clipped ? 1 : 3 };
};
const points = (b, w) => bushOutline(drawn(b, w));
const OVER = 0.15;             // m a bush may reach over the line of a wall
// (w19) Its foot stands on soft ground: the outermost leaves reach LEAVES past the outline (hedge.js), so an outline on soft ground hangs a hand and a half over a
// pavement at most. A tenth of the outline may lie on hard ground (the ground's map and the cells of 0.5 m are no finer), its middle line never.
const HARD = 0.1, LEAVES = 0.3;
const overDrawn = (b, w) => { const P = points(b, w), d = drawn(b, w), n = Math.max(1, Math.ceil(b.length / 0.3)); let line = 0; for (let i = 0; i <= n; i++) line += on(d.x0 + (d.x1 - d.x0) * i / n, d.z0 + (d.z1 - d.z0) * i / n) ? 1 : 0; return line > 0 || P.filter(([x, z]) => on(x, z)).length / P.length > HARD; };
const isHard = (k) => k === KIND.asphalt || k === KIND.paving;
const onHard = (b, w) => { const P = points(b, w); return P.filter(([x, z]) => isHard(classAt(cover, x, z))).length / P.length; };
function bad(b, w) {
  // not over a drawn surface: its middle line never, its outline by a tenth at most (w19: 109 of 21,789 stood on one with a third of their width or more)
  if (overDrawn(b, w)) return 'drawn';
  for (const [x, z] of points(b, w)) {
    if (Math.abs(x) > 1246 || Math.abs(z) > 1496 || hf.isLake(x, z)) return 'water';
    const on = street(x, z, 0.2);
    if (on) return on;
    if (world.insideSolid(x, z) !== null) return 'house';
    if (occupied(x, z)) return 'layer';
  }
  // its leaves not in a house front either
  for (const [x, z] of points(b, w + 2 * LEAVES)) if (world.insideSolid(x, z) !== null) return 'front';
  // not through a retaining wall: it may hang over its edge by a hand
  const d = drawn(b, w), n = Math.max(1, Math.ceil(b.length / 0.2));
  for (let i = 0; i <= n; i++) { const x = d.x0 + (d.x1 - d.x0) * i / n, z = d.z0 + (d.z1 - d.z0) * i / n; if (walls.at(x, z).some((g) => toSeg(x, z, ...g) < w / 2 - OVER)) return 'wall'; }
  // nor out over asphalt and paving
  if (isHard(classAt(cover, b.x, b.z)) || onHard(b, w) > HARD) return 'hard';
  return null;
}
// The places round it, nearest first; at each the widest one that stands clear. 0.2 m of its width counts as much as 0.25 m of its place (what the file can hold).
const PLACES = [];
for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) <= 3) PLACES.push([2 * Math.hypot(i, j), i / 2, j / 2]);
PLACES.sort((p, q) => p[0] - q[0]);
function clear(b) {
  let best = null, cost = Infinity;
  const all = Math.round((b.width - 0.6) / 0.2);                // steps down to the narrowest
  for (const [far, dx, dz] of PLACES) {
    if (far >= cost) break;
    const at = (n) => ({ ...b, x: b.x + dx, z: b.z + dz, width: b.width - 0.2 * n }), fits = (n) => { const c = at(n); return !bad(c, c.width); };
    let hi = Math.min(all, Math.ceil(cost - far) - 1), lo = 0;
    if (hi < 0 || classAt(cover, b.x + dx, b.z + dz) === KIND.asphalt || !fits(hi)) continue;
    while (lo < hi) { const n = (lo + hi) >> 1; if (fits(n)) hi = n; else lo = n + 1; }
    best = at(hi); cost = far + hi;
  }
  return best;
}
const out = [], gone = [], drop = (reason, b) => { why[reason]++; gone.push([reason, b.x, b.z, +b.angle.toFixed(2), +b.length.toFixed(1), +b.width.toFixed(1), b.height, b.clipped]); };
for (const [x, z, angle, length, width, height, clipped] of list) {
  // as the file keeps it: what is checked here is what the game draws
  const b = { x: (Math.floor(x * 4) + 0.5) / 4, z: (Math.floor(z * 4) + 0.5) / 4, angle: Math.round(angle / Math.PI * 256) * Math.PI / 256,
    length: Math.min(15, Math.round(length / 0.3)) * 0.3, width: 0.6 + 0.2 * Math.max(0, Math.min(15, Math.round((width - 0.6) / 0.2))), height, clipped };
  if (byHand.some((r) => inRing(r, x, z))) { drop('hand', b); continue; }
  if (docks.some((d) => Math.hypot(d.x - x, d.z - z) < 8)) { drop('layer', b); continue; }
  const kind = classAt(cover, x, z);
  if (kind === KIND.asphalt) { drop('hard', b); continue; }                      // cars, and boughs over a car park
  if (small.at(x, z).some((t) => Math.hypot(t.x - x, t.z - z) < width / 2 + length / 4)) { drop('tree', b); continue; }
  const P = points(b, b.width);
  if (P.filter(([u, v]) => green.at(u, v).some((h) => toSeg(u, v, h.x0, h.z0, h.x1, h.z1) < h.width / 2 + 0.2)).length > P.length * 0.4) { drop('hedge', b); continue; }
  const no = bad(b, b.width);
  if (!no) { out.push(b); continue; }
  const c = clear(b);
  if (!c) { drop(no, b); continue; }
  if (c.width < b.width) why.narrower++;
  if (c.x !== b.x || c.z !== b.z) why.moved++;
  out.push(c);
}
// The shrubs the game plants in the beds (shrubsOf): none where a street, a pavement or a square is drawn over the bed (w19: 4,690 of 21,779 places were on a way or a pavement).
// (w19) And none where the laser saw bare ground: beds of the map run on over walls, ballast, slabs and lawn.
const bareShare = bareGround(); let onBare = 0;
const bare = [];
let shrubs = 0;
for (const p of cover.tiles.values()) for (const s of shrubsOf(p, inRing)) {
  const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
  shrubs++;
  const none = bareShare(s) > BARE;
  if (none) onBare++;
  if (none || street(x, z, 0.4) || [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([u, v]) => on(x + u, z + v))) bare.push(shrubKey(x, z));
}
if (process.env.WHY) fs.writeFileSync(process.env.WHY, JSON.stringify(gone));       // (what was left out, and for which reason)
const bin = gzipSync(encodeBushes(out, bare), { level: 9 });
fs.writeFileSync(new URL(BUSHES, data), bin);
console.log({ shrubs, bare: bare.length, onBare, onPaved: out.filter((b) => on(b.x, b.z)).length, measured: list.length, drawn: out.length, clipped: out.filter((b) => b.clipped).length, why, bytes: bin.length });
