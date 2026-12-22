#!/usr/bin/env node
// Placement: LiDAR crowns (lidar.py) + OSM species hints (extract.py), minus roads, buildings, lake and docks
// -> public/data/trees/trees.bin.gz
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld, pointInRing } from '../../src/physics/collision.js';
import { registerColliders as buildings } from '../../src/world/buildings/colliders.js';
import { dockLayout } from '../../src/world/docks/layout.js';
import { encodeTrees, TYPE } from '../../src/world/trees/format.js';

const root = new URL('../../', import.meta.url);
const input = JSON.parse(fs.readFileSync(new URL('data-raw/trees/local.json', root)));
const lidar = JSON.parse(fs.readFileSync(new URL('data-raw/trees/lidar.json', root)));
const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', root)));
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await buildings(world, { assets, heightfield: hf });

let s = 1234567;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();

// ---------------------------------------------------------------- road / rail clearance
const CELL = 24, segs = new Map();
const CLEAR = 0.85; // trunk centre to way edge: every way is rideable
function addSeg(x0, z0, x1, z1, half) {
  const seg = { x0, z0, x1, z1, half }, m = half + 3;
  for (let i = Math.floor((Math.min(x0, x1) - m) / CELL); i <= Math.floor((Math.max(x0, x1) + m) / CELL); i++)
    for (let j = Math.floor((Math.min(z0, z1) - m) / CELL); j <= Math.floor((Math.max(z0, z1) + m) / CELL); j++) {
      const k = `${i},${j}`; if (!segs.has(k)) segs.set(k, []); segs.get(k).push(seg);
    }
}
for (const w of roads.ways) {
  if (w.tunnel || w.indoor) continue;
  const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) addSeg(p[i], p[i + 1], p[i + 2], p[i + 3], w.width / 2);
}
for (const r of input.rails) for (let i = 0; i + 1 < r.length; i++) addSeg(...r[i], ...r[i + 1], 2.5);

/** Worst road violation at (x,z): push vector to reach half+margin, or null. */
function roadHit(x, z, margin) {
  let best = null, depth = 0;
  for (const g of segs.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
    const dx = g.x1 - g.x0, dz = g.z1 - g.z0, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - g.x0) * dx + (z - g.z0) * dz) / l2)) : 0;
    const ex = x - g.x0 - dx * t, ez = z - g.z0 - dz * t, d = Math.hypot(ex, ez);
    const need = g.half + margin;
    if (need - d > depth) {
      depth = need - d;
      const l = Math.sqrt(l2) || 1;
      best = d > 0.01 ? [ex / d * depth, ez / d * depth] : [-dz / l * depth, dx / l * depth];
    }
  }
  return best;
}
// Docks: trunks >= 3 m from the row, and nothing in the chase camera's view (10 m behind the spawn).
const docks = JSON.parse(fs.readFileSync(new URL('public/data/docks/docks.json', root))).docks
  .map((d) => ({ layout: dockLayout(d), spawn: d.spawn }));
function nearDock(x, z) {
  return docks.some(({ layout, spawn }) => {
    if (layout.distance(x, z) < 3.1) return true;
    const ux = Math.sin(spawn.heading), uz = -Math.cos(spawn.heading), dx = x - spawn.x, dz = z - spawn.z;
    const along = dx * ux + dz * uz;
    const side = Math.abs(dz * ux - dx * uz);
    return (along > -11 && along < 1 && side < 5) // half-width covers the canopy
      || (along >= 1 && along < 27 && side < 1.5); // open road ahead of the start
  });
}
const inBuilding = (x, z) => world.insideSolid(x, z) !== null;
const inCore = (x, z) => x >= -1245 && x <= 1245 && z >= -1495 && z <= 1495;

// ---------------------------------------------------------------- hints
const hash = (list) => {
  const m = new Map();
  for (const t of list) { const k = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  return (x, z, d) => {
    let best = null, bd = d * d;
    for (let i = Math.floor((x - d) / 8); i <= Math.floor((x + d) / 8); i++)
      for (let j = Math.floor((z - d) / 8); j <= Math.floor((z + d) / 8); j++)
        for (const t of m.get(`${i},${j}`) || []) { const q = (t.x - x) ** 2 + (t.z - z) ** 2; if (q < bd) { bd = q; best = t; } }
    return best;
  };
};
const crowns = lidar.map(([x, z, h, r, peaked, lum, cr, cg, cb]) => ({ x, z, h, r, peaked, lum, rgb: [cr, cg, cb] }));
const crownAt = hash(crowns), osmAt = hash(input.trees);
const lums = crowns.map((c) => c.lum).sort((a, b) => a - b);
const DARK = lums[Math.floor(lums.length * 0.14)];
const meanRgb = [0, 1, 2].map((k) => Math.round(crowns.reduce((s2, c) => s2 + c.rgb[k], 0) / crowns.length));

const avenue = roads.ways.filter((w) => !w.tunnel && /^(Quai |Avenue d'Ouchy|Place de la Navigation)/.test(w.name || ''));
const lined = (x, z) => avenue.some((w) => {
  const lim = w.width / 2 + (/^Quai /.test(w.name) ? 60 : 16);
  for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [x0, z0, x1, z1] = w.pts.slice(i, i + 4), dx = x1 - x0, dz = z1 - z0;
    const u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - x0 - dx * u, z - z0 - dz * u) < lim) return true;
  }
  return false;
});

function species(c, tags) {
  const name = `${tags.genus || ''} ${tags.species || ''}`;
  if (/Platanus/.test(name)) return TYPE.PLANE;
  if (/Tilia/.test(name)) return TYPE.LIME;
  if (/Aesculus/.test(name)) return TYPE.CHESTNUT;
  if (/Acer/.test(name)) return TYPE.MAPLE;
  if (/Betula/.test(name)) return TYPE.BIRCH;
  if (/Populus/.test(name)) return TYPE.POPLAR;
  if (/Cedrus|Sequoia/.test(name)) return TYPE.CEDAR;
  if (/Pinus/.test(name)) return TYPE.PINE;
  if (/Picea|Abies/.test(name)) return TYPE.SPRUCE;
  const [r, g, b] = c.rgb;
  const bluish = b > g * 0.9 && c.lum > DARK; // cedars read blue-grey in the orthophoto
  if (tags.leaf_type === 'needleleaved' || (c.lum < DARK && c.peaked > 0.3))
    return c.r > 4.5 ? TYPE.CEDAR : c.h > 9 ? TYPE.SPRUCE : TYPE.PINE;
  if (bluish && c.r > 3.8 && r < 110) return TYPE.CEDAR;
  if (c.h > 17 && c.h / c.r > 9) return TYPE.POPLAR;
  if (lined(c.x, c.z)) return TYPE.PLANE;
  // neighbours tend to be the same species: choose per 25 m patch, with some mixing
  const patch = Math.abs(Math.sin(Math.floor(c.x / 25) * 127.1 + Math.floor(c.z / 25) * 311.7) * 43758.5453) % 1;
  const u = rnd() < 0.7 ? patch : rnd();
  if (c.h < 10 && u > 0.82) return TYPE.BIRCH;
  return u < 0.38 ? TYPE.LIME : u < 0.66 ? TYPE.MAPLE : u < 0.86 ? TYPE.CHESTNUT : u < 0.95 ? TYPE.PLANE : TYPE.BIRCH;
}

// ---------------------------------------------------------------- placement
const trees = [];
const stats = { lidar: 0, osmOnly: 0, moved: 0, dropped: 0 };
// Trunks stay out of every rideable corridor: nudge (the crown still covers the same spot), else drop.
function nudge(x, z, reach) {
  const x0 = x, z0 = z;
  for (let i = 0; i < 10; i++) {
    const h = roadHit(x, z, CLEAR);
    if (!h) {
      const moved = Math.hypot(x - x0, z - z0);
      if (moved > reach || inBuilding(x, z) || hf.isLake(x, z) || nearDock(x, z)) return null;
      if (moved > 0.05) stats.moved++;
      return [x, z];
    }
    x += h[0] * 1.05; z += h[1] * 1.05;
  }
  return null;
}
function put(c, tags, src) {
  const p = nudge(c.x, c.z, Math.max(2, Math.min(c.r, 5)));
  if (!p || !inCore(...p)) { stats.dropped++; return; }
  const type = species(c, tags);
  trees.push({ x: Math.round(p[0] * 10) / 10, z: Math.round(p[1] * 10) / 10, height: c.h,
    radius: Math.max(1, c.h * 0.29, Math.min(c.r * 1.15, c.h * 0.6, 11)), type, seed: Math.floor(rnd() * 256), rgb: c.rgb });
  const last = trees[trees.length - 1];
  if (type === TYPE.PLANE) last.radius = Math.max(last.radius, Math.min(last.height * 0.4, 7));
  stats[src]++;
}
for (const c of crowns) put(c, osmAt(c.x, c.z, 4)?.tags || {}, 'lidar');
// young trees mapped in OSM but too small for the canopy model
for (const n of input.trees) {
  if (!inCore(n.x, n.z) || crownAt(n.x, n.z, 4.5)) continue;
  put({ x: n.x, z: n.z, h: range(4, 6), r: range(1.2, 2), peaked: 0.2, lum: 255, rgb: meanRgb }, n.tags, 'osmOnly');
}

const bin = gzipSync(encodeTrees(trees), { level: 9 });
fs.mkdirSync(new URL('public/data/trees/', root), { recursive: true });
fs.writeFileSync(new URL('public/data/trees/trees.bin.gz', root), bin);
const byType = Object.keys(TYPE).map((k) => `${k} ${trees.filter((t) => t.type === TYPE[k]).length}`).join(', ');
console.log({ total: trees.length, byType, ...stats, bytes: bin.length, meanRgb });
