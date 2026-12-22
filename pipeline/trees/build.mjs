#!/usr/bin/env node
// Placement: data-raw/trees/local.json + heightfield + buildings + roads -> public/data/trees/trees.bin.gz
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
const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', root)));
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await buildings(world, { assets, heightfield: hf });

let s = 1234567;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();

// ---------------------------------------------------------------- road / rail clearance
const CELL = 24, segs = new Map(), squares = [];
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
  if (w.area) squares.push(p); // no generated trees inside; the outline is ridden like any way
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
    return along > -11 && along < 1 && Math.abs(dz * ux - dx * uz) < 5; // half-width covers the canopy
  });
}
const inBuilding = (x, z) => world.insideSolid(x, z) !== null;
const nearBuilding = (x, z, m) => inBuilding(x, z) || inBuilding(x + m, z) || inBuilding(x - m, z) || inBuilding(x, z + m) || inBuilding(x, z - m);
const inCore = (x, z) => x >= -1245 && x <= 1245 && z >= -1495 && z <= 1495;

// ---------------------------------------------------------------- placed set
const trees = [], hash = new Map();
function crowded(x, z, d) {
  const n = Math.ceil(d / 8), ci = Math.floor(x / 8), cj = Math.floor(z / 8);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++)
    for (const t of hash.get(`${i},${j}`) || []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < d * d) return true;
  return false;
}
const stats = { osm: 0, row: 0, wood: 0, scrub: 0, park: 0, garden: 0, cemetery: 0, grass: 0, moved: 0, dropped: 0 };
function put(src, x, z, type, height) {
  x = Math.round(x * 10) / 10; z = Math.round(z * 10) / 10;
  const t = { x, z, y: hf.getHeight(x, z), type, height, seed: Math.floor(rnd() * 256) };
  trees.push(t);
  const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(t);
  stats[src]++;
}
// Mapped trees (and rows) are real: nudge them off carriageways instead of dropping them.
function nudge(x, z) {
  const x0 = x, z0 = z;
  for (let i = 0; i < 10; i++) {
    const h = roadHit(x, z, CLEAR);
    if (!h) {
      if (inBuilding(x, z) || hf.isLake(x, z) || nearDock(x, z)) return null;
      if (Math.hypot(x - x0, z - z0) > 0.05) stats.moved++;
      return Math.hypot(x - x0, z - z0) < 9 ? [x, z] : null;
    }
    x += h[0] * 1.05; z += h[1] * 1.05;
  }
  return null;
}

const HEIGHT = { [TYPE.ROUND]: [8, 13], [TYPE.CONIFER]: [10, 17], [TYPE.POPLAR]: [14, 20], [TYPE.ORNAMENTAL]: [4, 6.5] };
const hFor = (type) => range(...HEIGHT[type]);

for (const n of input.trees) {
  if (!inCore(n.x, n.z)) continue;
  const p = nudge(n.x, n.z);
  if (!p) { stats.dropped++; continue; }
  const g = n.tags, name = `${g.genus || ''} ${g.species || ''}`;
  let type = TYPE.ROUND;
  if (g.leaf_type === 'needleleaved' || /Cedrus|Sequoia|Pinus|Abies|Picea/.test(name)) type = TYPE.CONIFER;
  else if (/Populus/.test(name)) type = TYPE.POPLAR;
  else if (/Cerasus|Prunus|Malus/.test(name) || (!/Platanus|Aesculus/.test(name) && n.z < 600 && rnd() < 0.25)) type = TYPE.ORNAMENTAL;
  let h = parseFloat(g.height);
  if (!(h > 2 && h < 45)) h = hFor(type);
  else h *= range(0.55, 0.8); // the blanket "height=20" tags (Ginkgo survey) read too uniform
  put('osm', p[0], p[1], type, h);
}
for (const row of input.rows) {
  let carry = 0;
  const type = row.leaf_type === 'needleleaved' ? TYPE.CONIFER : TYPE.ROUND;
  for (let i = 0; i + 1 < row.pts.length; i++) {
    const [ax, az] = row.pts[i], [bx, bz] = row.pts[i + 1], len = Math.hypot(bx - ax, bz - az);
    for (; carry <= len; carry += 8) {
      const x = ax + (bx - ax) * carry / len, z = az + (bz - az) * carry / len;
      if (!inCore(x, z)) continue;
      const p = nudge(x, z);
      if (p && !crowded(p[0], p[1], 4)) put('row', p[0], p[1], type, range(8, 11));
    }
    carry -= len;
  }
}

// ---------------------------------------------------------------- generated scatter
const flat = input.areas.map((a) => {
  const rings = a.rings.map((r) => Float64Array.from(r.flat()));
  const xs = a.rings[0].map((p) => p[0]), zs = a.rings[0].map((p) => p[1]);
  return { kind: a.kind, rings, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
});
const inside = (a, x, z) => x >= a.box[0] && z >= a.box[1] && x <= a.box[2] && z <= a.box[3]
  && pointInRing(x, z, a.rings[0]) && !a.rings.slice(1).some((r) => pointInRing(x, z, r));
const excluded = flat.filter((a) => a.kind === 'exclude');
// spacing = Poisson-disk minimum distance; keep = share of accepted-density (sparse areas)
const PLAN = { wood: { d: 5.6 }, scrub: { d: 4.5 }, cemetery: { d: 11 }, park: { d: 14 }, garden: { d: 13 }, grass: { d: 24 } };
for (const [kind, { d }] of Object.entries(PLAN)) {
  for (const a of flat.filter((q) => q.kind === kind)) {
    const x0 = Math.max(a.box[0], -1245), z0 = Math.max(a.box[1], -1495), x1 = Math.min(a.box[2], 1245), z1 = Math.min(a.box[3], 1495);
    if (x1 <= x0 || z1 <= z0) continue;
    const tries = Math.ceil((x1 - x0) * (z1 - z0) / (d * d) * 5);
    for (let i = 0; i < tries; i++) {
      const x = range(x0, x1), z = range(z0, z1);
      if (!inside(a, x, z) || crowded(x, z, d) || hf.isLake(x, z) || hf.slopeAt(x, z) > 0.95) continue;
      if (roadHit(x, z, 1.6) || nearDock(x, z) || nearBuilding(x, z, 2) || excluded.some((e) => inside(e, x, z))) continue;
      if (squares.some((r) => pointInRing(x, z, r))) continue;
      const u = rnd();
      // conifers come in clumps
      const clump = Math.sin(x * 0.045 + 1.7) * Math.sin(z * 0.038 - 0.4);
      let type, h;
      if (kind === 'wood') { type = clump > 0.4 ? TYPE.CONIFER : u < 0.04 ? TYPE.POPLAR : TYPE.ROUND; h = hFor(type); }
      else if (kind === 'scrub') { type = u < 0.7 ? TYPE.ORNAMENTAL : TYPE.ROUND; h = range(2.5, 4.5); }
      else { type = u < 0.55 ? TYPE.ROUND : u < 0.8 ? TYPE.ORNAMENTAL : u < 0.94 ? TYPE.CONIFER : TYPE.POPLAR; h = hFor(type); }
      put(kind, x, z, type, h);
    }
  }
}

// Species pass (no randomness, positions untouched): plane trees line the quays and avenues, limes mix in.
const avenue = (name) => roads.ways.filter((w) => !w.tunnel && name.test(w.name || ''));
const lined = avenue(/^(Quai |Avenue d'Ouchy|Place de la Navigation)/);
const distTo = (w, x, z) => {
  let d = Infinity;
  for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [x0, z0, x1, z1] = w.pts.slice(i, i + 4), dx = x1 - x0, dz = z1 - z0;
    const u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - x0 - dx * u, z - z0 - dz * u) - w.width / 2);
  }
  return d;
};
for (const t of trees) {
  if (t.type !== TYPE.ROUND && t.type !== TYPE.ORNAMENTAL) continue;
  if (lined.some((w) => distTo(w, t.x, t.z) < (/^Quai /.test(w.name) ? 70 : 25))) t.type = TYPE.PLANE;
  else if (t.type === TYPE.ROUND && t.seed % 3 === 0) t.type = TYPE.LIME;
}

const bin = gzipSync(encodeTrees(trees), { level: 9 });
fs.mkdirSync(new URL('public/data/trees/', root), { recursive: true });
fs.writeFileSync(new URL('public/data/trees/trees.bin.gz', root), bin);
const byType = [0, 1, 2, 3, 4, 5].map((k) => trees.filter((t) => t.type === k).length);
console.log({ total: trees.length, byType, ...stats, bytes: bin.length });
