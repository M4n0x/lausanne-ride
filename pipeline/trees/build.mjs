#!/usr/bin/env node
// Placement: LiDAR crowns (lidar.py) + OSM species hints (extract.py), minus roads, buildings, lake and docks
// -> public/data/trees/trees.bin.gz
import fs from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld, pointInRing } from '../../src/physics/collision.js';
import { decodeAreas } from '../../src/world/roads/build.js';
import { colliderShapes } from '../../src/world/hero-lakeside/models.js';
import { buildRoads } from '../../src/world/roads/build.js';
import { registerColliders as buildings } from '../../src/world/buildings/colliders.js';
import { dockLayout } from '../../src/world/docks/layout.js';
import { loadExclusions } from './exclusions.mjs';
import { loadOverhead } from './overhead.mjs';
import { parseProps } from '../../src/world/props/format.js';
import { toWorld } from '../../src/world/heroes/cath-kit.js';
import { createModels, leafBottom, VARIANTS } from '../../src/world/trees/geometry.js';
import { encodeTrees, LIFT, SPECIES_COUNT, TYPE } from '../../src/world/trees/format.js';

const root = new URL('../../', import.meta.url);
const T0 = performance.now(), lap = (what) => console.log(`${((performance.now() - T0) / 1000).toFixed(1)} s ${what}`);
const input = JSON.parse(fs.readFileSync(new URL('data-raw/trees/local.json', root)));
const lidar = JSON.parse(fs.readFileSync(new URL('data-raw/trees/lidar.json', root)));
const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', root)));
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await buildings(world, { assets, heightfield: hf });

let s = 1234567;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();

const boxes = new WeakMap(); // way -> its extent: a cheap first test
const inBox = (w, x, z, m) => {
  m += 0.001; // rounding must not decide
  let b = boxes.get(w);
  if (!b) {
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < w.pts.length; i += 2) b = [Math.min(b[0], w.pts[i]), Math.min(b[1], w.pts[i + 1]), Math.max(b[2], w.pts[i]), Math.max(b[3], w.pts[i + 1])];
    boxes.set(w, b);
  }
  return x > b[0] - m && z > b[1] - m && x < b[2] + m && z < b[3] + m;
};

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
// places where the robot rider, a little wide of a footway, ran into a trunk (reports/robot/w11-final)
const KEEP_CLEAR = [[-407.3, -162.2], [788.5, -464.2], [1229.2, -121.6], [-857.1, 51], [-653.9, -597.1], [130.4, -1474], [688.6, -669.8], [1199.9, -163.1]];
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
const REPLANTED = [[-600, -880, -430, -780]]; // x0, z0, x1, z1: Esplanade du Flon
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
  // replanted squares: LiDAR heights are right, but the crowns are young and open (flon-1/2 photos)
  const young = src === 'osmOnly' || (c.h <= 12 && REPLANTED.some(([x0, z0, x1, z1]) => c.x > x0 && c.x < x1 && c.z > z0 && c.z < z1));
  const type = young ? TYPE.YOUNG : species(c, tags);
  trees.push({ x: Math.round(p[0] * 10) / 10, z: Math.round(p[1] * 10) / 10, height: c.h,
    radius: young ? Math.max(1.1, Math.min(c.r * 0.85, c.h * 0.22)) : Math.max(1, c.h * 0.29, Math.min(c.r * 1.15, c.h * 0.6, 11)), type, seed: Math.floor(rnd() * 256), rgb: c.rgb });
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

// last pass (placement and seeds above stay as they were): nothing on track, platforms or street furniture
const occupied = await loadExclusions(), removed = {};
for (let i = trees.length - 1; i >= 0; i--) {
  const why = occupied(trees[i].x, trees[i].z);
  if (why) { removed[why] = (removed[why] || 0) + 1; trees.splice(i, 1); }
}
console.log({ removed });

// Steep banks and walls: move to the nearest gentle spot (top or foot of the bank), else drop.
const slope = (x, z) => Math.hypot(hf.getHeight(x + 1, z) - hf.getHeight(x - 1, z), hf.getHeight(x, z + 1) - hf.getHeight(x, z - 1)) / 2;
const STEEP = Math.tan(35 * Math.PI / 180);
const steep = { moved: 0, dropped: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (slope(t.x, t.z) <= STEEP) continue;
  let spot = null;
  for (let d = 1; d <= 6 && !spot; d++) {
    for (let a = 0; a < 16 && !spot; a++) {
      const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
      if (slope(x, z) < STEEP * 0.8 && !roadHit(x, z, CLEAR) && !inBuilding(x, z) && !hf.isLake(x, z) && !nearDock(x, z) && !occupied(x, z) && inCore(x, z)) spot = [x, z];
    }
  }
  if (spot) { [t.x, t.z] = spot; steep.moved++; } else { trees.splice(i, 1); steep.dropped++; }
}
// Saplings have no roots to hold a bank: drop any with a face steeper than 35 degrees within 3 m.
const onBank = (t) => Array.from({ length: 16 }, (_, a) => [Math.cos(a * Math.PI / 8), Math.sin(a * Math.PI / 8)])
  .some(([c, n]) => [1.5, 3].some((d) => Math.abs(hf.getHeight(t.x + c * d, t.z + n * d) - hf.getHeight(t.x, t.z)) / d > STEEP));
for (let i = trees.length - 1; i >= 0; i--) if (trees[i].type === TYPE.YOUNG && onBank(trees[i])) { trees.splice(i, 1); steep.dropped++; }
console.log({ steep }); lap('steep');

// Ground cover: the grass mask and the rendered paved areas.
const gz = (p) => gunzipSync(fs.readFileSync(new URL(p, root)));
const json = (p) => JSON.parse(fs.readFileSync(new URL(p, root)));
const grass = gz('public/data/grass/mask.bin.gz'); // u8 density, 2500 x 3000 at 1 m, row 0 = north
const near3 = [-3, -2, -1, 0, 1, 2, 3];
const lawn = (x, z) => near3.some((i) => near3.some((j) => grass[(Math.floor(z + 1500) + j) * 2500 + Math.floor(x + 1250) + i] > 0));
const areaBytes = gz('public/data/roads/areas.bin.gz');
const areas = decodeAreas(areaBytes.buffer.slice(areaBytes.byteOffset, areaBytes.byteOffset + areaBytes.length));
const squaresOf = (mats) => {
 const squares = new Map();
 for (const mat of mats) {
  const { xz, idx } = areas[mat] || { idx: [] };
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [0, 1, 2].map((k) => [xz[idx[i + k] * 2] / 20, xz[idx[i + k] * 2 + 1] / 20]);
    const xs = tri.map((p) => p[0]), zs = tri.map((p) => p[1]);
    for (let a = Math.floor(Math.min(...xs) / 4); a <= Math.floor(Math.max(...xs) / 4); a++)
      for (let b = Math.floor(Math.min(...zs) / 4); b <= Math.floor(Math.max(...zs) / 4); b++) {
        const k = `${a},${b}`; if (!squares.has(k)) squares.set(k, []); squares.get(k).push(tri);
      }
  }
}
 return (x, z) => (squares.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) || []).some((t) => pointInRing(x, z, t.flat()));
};
const inAsphalt = squaresOf(['asphalt']);

// Carriageway: trunks keep 1.4 m from every drivable lane edge and out of asphalt areas; move away or drop.
const DRIVABLE = /^(primary|secondary|tertiary|residential|unclassified|living_street|service|busway|bus_guideway)(_link)?$/;
const lanes = new Map();
const addLane = (p, half) => {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const g = [p[i], p[i + 1], p[i + 2], p[i + 3], half];
    for (let a = Math.floor((Math.min(g[0], g[2]) - 16) / CELL); a <= Math.floor((Math.max(g[0], g[2]) + 16) / CELL); a++)
      for (let b = Math.floor((Math.min(g[1], g[3]) - 16) / CELL); b <= Math.floor((Math.max(g[1], g[3]) + 16) / CELL); b++) {
        const k = `${a},${b}`; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(g);
      }
  }
};
for (const w of roads.ways) if (!w.tunnel && !w.indoor && DRIVABLE.test(w.kind)) addLane(w.pts, w.width / 2);
for (const l of JSON.parse(fs.readFileSync(new URL('public/data/traffic/network.json', root))).links) addLane(l[8], l[3] / 2);
const onRoad = (x, z) => inAsphalt(x, z) || (lanes.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []).some(([x0, z0, x1, z1, half]) => {
  const dx = x1 - x0, dz = z1 - z0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - x0 - dx * u, z - z0 - dz * u) < half + 1.4;
});
const free = (x, z) => !onRoad(x, z) && slope(x, z) < STEEP && !roadHit(x, z, CLEAR) && !inBuilding(x, z) && !hf.isLake(x, z) && !nearDock(x, z) && !occupied(x, z) && inCore(x, z);
const road = { moved: 0, dropped: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (!onRoad(t.x, t.z)) continue;
  let spot = null;
  for (let d = 0.5; d <= 3 && !spot; d += 0.5) {
    for (let a = 0; a < 16 && !spot; a++) {
      const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
      if (free(x, z)) spot = [x, z];
    }
  }
  if (spot) { [t.x, t.z] = spot; road.moved++; } else { trees.splice(i, 1); road.dropped++; }
}
// A bare strip squeezed between two roads reads as tarmac: no tree there unless it is lawn.
const carriageways = roads.ways.filter((w) => !w.tunnel && !w.indoor && DRIVABLE.test(w.kind));
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (lawn(t.x, t.z)) continue;
  const names = new Set();
  for (const w of carriageways) {
    if (!inBox(w, t.x, t.z, w.width / 2 + 2.5)) continue;
    for (let k = 0; k + 3 < w.pts.length; k += 2) {
      const [x0, z0, x1, z1] = w.pts.slice(k, k + 4), dx = x1 - x0, dz = z1 - z0;
      const u = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.z - z0) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(t.x - x0 - dx * u, t.z - z0 - dz * u) < w.width / 2 + 2.5) { names.add(w.name || w.kind); break; }
    }
  }
  if (names.size > 1) { trees.splice(i, 1); road.dropped++; }
}
for (let i = trees.length - 1; i >= 0; i--) if (KEEP_CLEAR.some(([x, z]) => Math.hypot(trees[i].x - x, trees[i].z - z) < 2)) { trees.splice(i, 1); road.dropped++; }
console.log({ road }); lap('road');

// Musée Olympique colonnade: crown and trunk stay 1.5 m clear of every column.
const lakeside = JSON.parse(fs.readFileSync(new URL('public/data/hero-lakeside/lakeside.json', root)));
const columns = colliderShapes(lakeside, (x, z) => hf.getHeight(x, z)).filter((c) => c.id.includes(':col'));
const colonnade = { narrowed: 0, dropped: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  const gap = Math.min(...columns.map((c) => Math.hypot(t.x - c.circle[0], t.z - c.circle[1]) - c.circle[2]));
  if (gap >= t.radius * 1.35 + 3) continue;
  const fit = (gap - 3) / 1.35;
  if (fit >= 1.5) { t.radius = fit; colonnade.narrowed++; } else { trees.splice(i, 1); colonnade.dropped++; }
}
console.log({ columns: columns.length, colonnade });

// Facades and retaining walls: trunks keep 1.5 m off, crowns only brush them.
const walls = new Map();
for (const w of JSON.parse(gz('public/data/walls/walls.json.gz')).walls) {
  for (let i = 0; i + 7 < w.p.length; i += 4) {
    const g = [w.p[i], w.p[i + 1], w.p[i + 4], w.p[i + 5]];
    for (let a = Math.floor((Math.min(g[0], g[2]) - 12) / CELL); a <= Math.floor((Math.max(g[0], g[2]) + 12) / CELL); a++)
      for (let b = Math.floor((Math.min(g[1], g[3]) - 12) / CELL); b <= Math.floor((Math.max(g[1], g[3]) + 12) / CELL); b++) {
        const k = `${a},${b}`; if (!walls.has(k)) walls.set(k, []); walls.get(k).push(g);
      }
  }
}
const toWall = (x, z) => Math.min(Infinity, ...(walls.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []).map(([x0, z0, x1, z1]) => {
  const dx = x1 - x0, dz = z1 - z0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - x0 - dx * u, z - z0 - dz * u);
}));
/** Distance to the nearest wall or facade, looked for up to `max` m. */
const toSolid = (x, z, max) => {
  const w = toWall(x, z);
  for (let d = 0.5; d <= Math.min(max, w); d += 0.5)
    for (let a = 0; a < 16; a++) if (inBuilding(x + Math.cos(a * Math.PI / 8) * d, z + Math.sin(a * Math.PI / 8) * d)) return d;
  return w;
};
const solids = { moved: 0, dropped: 0, narrowed: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (toSolid(t.x, t.z, 1.5) <= 1.5) {
    let spot = null;
    for (let d = 0.5; d <= 3 && !spot; d += 0.5) {
      for (let a = 0; a < 16 && !spot; a++) {
        const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
        if (free(x, z) && toSolid(x, z, 1.5) > 1.5) spot = [x, z];
      }
    }
    if (!spot) { trees.splice(i, 1); solids.dropped++; continue; }
    [t.x, t.z] = spot; solids.moved++;
  }
  const room = toSolid(t.x, t.z, t.radius * 1.35) + 1;
  if (room < t.radius * 1.35) { t.radius = Math.max(1, room / 1.35); solids.narrowed++; }
}
console.log({ solids }); lap('solids');

// Nor on the lip of a drop or a sliver of terrain: the rendered ground there can fall away under the trunk.
const onLip = (t) => Array.from({ length: 12 }, (_, a) => hf.getHeight(t.x + Math.cos(a * Math.PI / 6) * 4, t.z + Math.sin(a * Math.PI / 6) * 4))
  .some((h) => hf.getHeight(t.x, t.z) - h > 4.5);
const lip = trees.length;
for (let i = trees.length - 1; i >= 0; i--) if (onLip(trees[i])) trees.splice(i, 1);
console.log({ lip: lip - trees.length });

// Trunks move clear of roof edges, canopies, shop awnings (1.4 m deep), street lamps, fountain basins and, for big trees,
// the edges of footpaths; dropped where there is no room.
const overhead = await loadOverhead();
const { lamps, fountains } = parseProps(json('public/data/props/props.json'));
const AROUND = Array.from({ length: 12 }, (_, a) => [Math.cos(a * Math.PI / 6), Math.sin(a * Math.PI / 6)]);
const TRUNK = 0.35, GAP = 0.6; // m: half a big trunk, and the air between it and a roof edge, awning or lamp
const roofOver = (x, z, y) => (overhead.roofs.get(`${Math.floor(x / overhead.CELL)},${Math.floor(z / overhead.CELL)}`) || [])
  .some((r) => r.y > y + 1.5 && pointInRing(x, z, r.ring));
const underRoof = (t) => {
  const cells = new Set([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => `${Math.floor((t.x + i) / overhead.CELL)},${Math.floor((t.z + j) / overhead.CELL)}`));
  if (![...cells].some((k) => overhead.roofs.has(k))) return false;
  const y = hf.getHeight(t.x, t.z);
  return roofOver(t.x, t.z, y) || AROUND.some(([c, n]) => roofOver(t.x + c * (TRUNK + GAP), t.z + n * (TRUNK + GAP), y) || roofOver(t.x + c * 0.5, t.z + n * 0.5, y));
};
const footpaths = roads.ways.filter((w) => !w.tunnel && !w.indoor && /^(footway|path|pedestrian|cycleway|steps)$/.test(w.kind) && w.width <= 3);
const nearLine = (p, x, z, r) => {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], u = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - p[i] - dx * u, z - p[i + 1] - dz * u) < r) return true;
  }
  return false;
};
const onFootpath = (x, z) => footpaths.some((w) => inBox(w, x, z, w.width / 2 + 1.5) && nearLine(w.pts, x, z, w.width / 2 + 1.5));
// the forecourt of the cathedral's belfry (cathedral axes u, v: heroes/cath-kit.js): its door stays in view
const forecourt = [[-70, 14], [-50, 14], [-50, 38], [-70, 38]].flatMap(([u, v]) => toWorld(u, v));
const portal = (x, z) => pointInRing(x, z, forecourt);
const crowded = (x, z, h) => overhead.awnings.some((a) => {
  if (Math.abs(x - a.x) > a.w + 4 || Math.abs(z - a.z) > a.w + 4) return false;
  const ox = Math.sin(a.h), oz = -Math.cos(a.h), dx = x - a.x, dz = z - a.z, out = dx * ox + dz * oz;
  return out > -0.5 && out < 1.4 + TRUNK + GAP && Math.abs(dz * ox - dx * oz) < a.w / 2 + TRUNK + GAP;
}) || lamps.some((l) => Math.hypot(l.x - x, l.z - z) < TRUNK + GAP + 0.1) || fountains.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + TRUNK + GAP) || portal(x, z) || (h > 15 && onFootpath(x, z));
const tight = { roof: 0, moved: 0, dropped: 0, kept: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  const roofed = underRoof(t);
  if (!roofed && !crowded(t.x, t.z, t.height)) continue;
  let spot = null;
  for (let d = 0.5; d <= 4 && !spot; d += 0.5) {
    for (let a = 0; a < 16 && !spot; a++) {
      const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
      if (free(x, z) && toSolid(x, z, 1.5) > 1.5 && !crowded(x, z, t.height) && !underRoof({ x, z })) spot = [x, z];
    }
  }
  if (spot) { [t.x, t.z] = spot; tight.moved++; }
  // a big park tree with nowhere else to go stays beside its path; awnings and lamps do not yield
  else if (roofed) { trees.splice(i, 1); tight.roof++; } else if (crowded(t.x, t.z, 0)) { trees.splice(i, 1); tight.dropped++; } else tight.kept++;
}
console.log({ tight }); lap('tight');

// No thickets of poles: tall trunks keep 4 m apart, others 2 m (the taller tree stays).
const kept = new Map(), before = trees.length;
const thinned = [...trees].sort((a, b) => b.height - a.height).filter((t) => {
  const i = Math.floor(t.x / 8), j = Math.floor(t.z / 8);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (const o of kept.get(`${a},${b}`) || []) if (Math.hypot(o.x - t.x, o.z - t.z) < (Math.min(o.height, t.height) > 15 ? 4 : 2)) return false;
  const k = `${i},${j}`; if (!kept.has(k)) kept.set(k, []); kept.get(k).push(t);
  return true;
});
const stay = new Set(thinned);
for (let i = trees.length - 1; i >= 0; i--) if (!stay.has(trees[i])) trees.splice(i, 1);
console.log({ thinned: before - trees.length });

// Headroom: nothing hangs below 4.6 m over drivable lanes (buses) or 3.4 m over paths (rider and camera).
const over = new Map();
const addOver = (p, half, head) => {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const g = [p[i], p[i + 1], p[i + 2], p[i + 3], half, head];
    for (let a = Math.floor((Math.min(g[0], g[2]) - 18) / CELL); a <= Math.floor((Math.max(g[0], g[2]) + 18) / CELL); a++)
      for (let b = Math.floor((Math.min(g[1], g[3]) - 18) / CELL); b <= Math.floor((Math.max(g[1], g[3]) + 18) / CELL); b++) {
        const k = `${a},${b}`; if (!over.has(k)) over.set(k, []); over.get(k).push(g);
      }
  }
};
for (const w of roads.ways) if (!w.tunnel && !w.indoor) addOver(w.pts, w.width / 2, DRIVABLE.test(w.kind) ? 4.6 : 3.4);
for (const l of JSON.parse(fs.readFileSync(new URL('public/data/traffic/network.json', root))).links) addOver(l[8], l[3] / 2, 4.6);
const models = [createModels(0), createModels(1)];
const lowest = Array.from({ length: SPECIES_COUNT }, (_, type) =>
  Math.min(...models.flatMap((m) => Array.from({ length: VARIANTS }, (_, v) => leafBottom(m[type * VARIANTS + v])))));
const clearance = { lift1: 0, lift2: 0, lift3: 0, narrowed: 0, pines: 0, bushes: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  // highest road surface under this crown, and the distance to the nearest lane edge
  let gap = Infinity, floor = -Infinity; // lowest height the foliage may reach
  for (const [x0, z0, x1, z1, half, head] of over.get(`${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`) || []) {
    const dx = x1 - x0, dz = z1 - z0, u = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.z - z0) * dz) / (dx * dx + dz * dz || 1)));
    const px = x0 + dx * u, pz = z0 + dz * u, d = Math.hypot(t.x - px, t.z - pz) - half;
    gap = Math.min(gap, d);
    if (d < t.radius * 1.35) floor = Math.max(floor, hf.getHeight(px, pz) + head);
  }
  if (floor === -Infinity) continue;
  let need = (floor - (hf.getHeight(t.x, t.z) - 0.2)) / t.height; // in tree heights
  // spruces and cedars carry boughs to the ground: beside a way they become high-crowned pines
  if ((t.type === TYPE.SPRUCE || t.type === TYPE.CEDAR) && lowest[t.type] < need) { t.type = TYPE.PINE; clearance.pines++; }
  if (lowest[t.type] >= need) continue;
  const lift = LIFT.findIndex((b) => b >= need);
  if (lift > 0) { t.lift = lift; clearance[`lift${lift}`]++; continue; }
  // too short to raise: right at the edge of the way it would be a bush in the way
  if (gap < 1.5 && t.height < 5 && t.type !== TYPE.YOUNG) { trees.splice(i, 1); clearance.bushes++; continue; }
  // else keep the crown beside the lane
  t.radius = Math.max(1, Math.min(t.radius, gap / 1.35));
  clearance.narrowed++;
}
console.log({ clearance }); lap('clearance');

// Street trees: a cast-iron grate, or a gravel pit where one does not fit, for every trunk on hard ground.
// The ground is what the game draws: the roads layer's triangles first, then (on bare terrain, which shows the
// orthophoto) OSM car parks and the grass mask, then the pavement behind a kerb.
const unzip = (p) => { const b = gz(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const drawn = await buildRoads({
  roads: json('public/data/roads/roads.json'), render: json('public/data/roads/render.json'), bridges: json('public/data/roads/bridges.json'),
  areaData: decodeAreas(unzip('public/data/roads/areas.bin.gz')), hf, busStops: json('public/data/roads/busstops.json'),
  markings: JSON.parse(gz('public/data/roads/markings.json.gz')),
});
const tris = new Map();
for (const name of ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel']) {
  const { pos, idx, ni } = drawn.geos[name] || { ni: 0 };
  for (let i = 0; i < ni; i += 3) {
    const v = [0, 1, 2].flatMap((k) => [pos[idx[i + k] * 3], pos[idx[i + k] * 3 + 2]]);
    for (let a = Math.floor(Math.min(v[0], v[2], v[4]) / 4); a <= Math.floor(Math.max(v[0], v[2], v[4]) / 4); a++)
      for (let b = Math.floor(Math.min(v[1], v[3], v[5]) / 4); b <= Math.floor(Math.max(v[1], v[3], v[5]) / 4); b++) {
        const k = `${a},${b}`; if (!tris.has(k)) tris.set(k, []); tris.get(k).push({ name, v });
      }
  }
}
const surfaceAt = (x, z) => (tris.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) || []).find((t) => pointInRing(x, z, t.v))?.name;
// Bare terrain is painted by the terrain shader: lawn where the grass mask says so or the photo reads green
// (green.py), grass and earth on banks, and pavement everywhere else.
const lawnAt = (x, z) => [-1, 0, 1].reduce((n, i) => n + [-1, 0, 1].reduce((m, j) => m + (grass[(Math.floor(z + 1500) + j) * 2500 + Math.floor(x + 1250) + i] > 0), 0), 0) >= 5;
const green = fs.readFileSync(new URL('data-raw/trees/green.bin', root));
const ring = [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]];
const ground = {};
for (const t of trees) {
  const kind = surfaceAt(t.x, t.z)
    || (lawnAt(t.x, t.z) ? 'lawn (grass mask)' : green[Math.floor(t.z + 1500) * 2500 + Math.floor(t.x + 1250)] ? 'green terrain'
      : slope(t.x, t.z) > 0.18 ? 'bank' : 'paved terrain');
  ground[kind] = (ground[kind] || 0) + 1;
  t.paved = t.pit = false;
  if (kind === 'lawn (grass mask)' || kind === 'green terrain' || kind === 'bank') continue;
  // Shaded park turf fails the photo's green test, so bare terrain only counts as pavement beside a carriageway.
  if (kind === 'paved terrain' && !carriageways.some((w) => inBox(w, t.x, t.z, w.width / 2 + 4) && nearLine(w.pts, t.x, t.z, w.width / 2 + 4))) continue;
  // a grate is flat iron: gravel paths and steep or cramped spots get a gravel pit
  if (kind === 'gravel' || slope(t.x, t.z) > 0.15 || ring.some(([dx, dz]) => inBuilding(t.x + dx, t.z + dz))) t.pit = true;
  else t.paved = true;
}
console.log({ ground, grates: trees.filter((t) => t.paved).length, pits: trees.filter((t) => t.pit).length });

lap('ground');
const bin = gzipSync(encodeTrees(trees), { level: 9 });
fs.mkdirSync(new URL('public/data/trees/', root), { recursive: true });
fs.writeFileSync(new URL('public/data/trees/trees.bin.gz', root), bin);
const byType = Object.keys(TYPE).map((k) => `${k} ${trees.filter((t) => t.type === TYPE[k]).length}`).join(', ');
console.log({ total: trees.length, byType, ...stats, bytes: bin.length, meanRgb });
