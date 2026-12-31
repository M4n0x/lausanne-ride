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
import { pieces, edgeGap, Corner } from '../../src/world/roads/edges.js';
import { registerColliders as buildings } from '../../src/world/buildings/colliders.js';
import { dockLayout, dockCircles } from '../../src/world/docks/layout.js';
import { loadExclusions } from './exclusions.mjs';
import { loadOverhead } from './overhead.mjs';
import { stemCheck } from './stems.mjs';
import { classAt, KIND, parseCover } from '../../src/world/terrain/cover.js';
import { parseProps } from '../../src/world/props/format.js';
import { toWorld } from '../../src/world/heroes/cath-kit.js';
import { basinOutline, parapets, atParapet } from '../../src/world/shore/layout.js';
import { createModels, VARIANTS } from '../../src/world/trees/geometry.js';
import { CROWN_BASE, encodeTrees, SPECIES_COUNT, TYPE } from '../../src/world/trees/format.js';

const root = new URL('../../', import.meta.url);
const T0 = performance.now(), lap = (what) => console.log(`${((performance.now() - T0) / 1000).toFixed(1)} s ${what}`);
const input = JSON.parse(fs.readFileSync(new URL('data-raw/trees/local.json', root)));
const PLANTED = JSON.parse(fs.readFileSync(new URL('pipeline/trees/planted.json', root)));
const GONE = PLANTED.filter((t) => t.gone);     // (w19) a tree the laser saw or the map has that does not belong there: none within `gone` m
input.trees = input.trees.filter((n) => !GONE.some((t) => Math.hypot(t.x - n.x, t.z - n.z) < t.gone));
// trees neither the map nor the laser has: young, or as high as `h` says (`genus` as in OSM, `rgb` its colour on the aerial photo; `beside`: it stands although a crown was measured within 4.5 m of it)
input.trees.push(...PLANTED.filter((t) => !t.gone && !t.row).map(({ x, z, h, r, genus, rgb, beside }) => ({ x, z, h, r, rgb, beside, set: true, tags: genus ? { genus } : {} })));
// (w36) mapped trees whose kind the map does not say but photographs do
for (const { row, genus } of PLANTED.filter((t) => t.row)) for (const [x, z] of row) {
  const t = input.trees.find((n) => Math.hypot(n.x - x, n.z - z) < 1.5); if (!t) throw new Error(`planted.json: no mapped tree of the row at ${x}, ${z}`);
  t.tags = { ...t.tags, genus };
}
const measured = JSON.parse(gunzipSync(fs.readFileSync(new URL('measured.json.gz', import.meta.url)))); // measure.py
const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', root)));
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await buildings(world, { assets, heightfield: hf });

let s = 1234567;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
/** (w20) Chance hangs on the place: a tree put in or taken out by hand leaves the kind and the shape of all the others as they are. */
const cast = (x, z) => { s = Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663); s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) >>> 0; rnd(); };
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
function addSeg(x0, z0, x1, z1, half, q = null, less = 0) {   // q: between the kerbs; less: m the trunks may come closer
  const seg = { x0, z0, x1, z1, half, q, less }, m = half + 3;
  for (let i = Math.floor((Math.min(x0, x1) - m) / CELL); i <= Math.floor((Math.max(x0, x1) + m) / CELL); i++)
    for (let j = Math.floor((Math.min(z0, z1) - m) / CELL); j <= Math.floor((Math.max(z0, z1) + m) / CELL); j++) {
      const k = `${i},${j}`; if (!segs.has(k)) segs.set(k, []); segs.get(k).push(seg);
    }
}
for (const w of roads.ways) {
  if (w.tunnel || w.indoor || w.area) continue;   // (w19: the outline of a square is no path: along the edge of all 113 squares no tree could stand)
  // the real kerbs; street trees stand on the pavement between the kerb and the line people walk on
  for (const p of pieces(w)) addSeg(p.x0, p.z0, p.x1, p.z1, !w.e && w.footway === 'sidewalk' ? 0 : p.half, p.q, w.e ? 0.2 : w.footway === 'sidewalk' ? -0.1 : 0);
}
for (const r of input.rails) for (let i = 0; i + 1 < r.length; i++) addSeg(...r[i], ...r[i + 1], 2.5);

/** Worst road violation at (x,z): push vector to reach half+margin, or null. */
function roadHit(x, z, margin) {
  let best = null, depth = 0;
  for (const g of segs.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
    const need = margin - g.less - edgeGap(g, x, z);
    if (need > depth) {
      depth = need;
      const ex = edgeGap(g, x + 0.05, z) - edgeGap(g, x - 0.05, z), ez = edgeGap(g, x, z + 0.05) - edgeGap(g, x, z - 0.05), e = Math.hypot(ex, ez);
      const dx = g.x1 - g.x0, dz = g.z1 - g.z0, l = Math.hypot(dx, dz) || 1;
      best = e > 0.02 ? [ex / e * depth, ez / e * depth] : [-dz / l * depth, dx / l * depth];
    }
  }
  return best;
}
// Docks: trunks >= 3 m from the row, and nothing in the chase camera's view (10 m behind the spawn). A station at its measured place (`painted`)
// has the trees that really stand beside it: they only keep off its posts and bikes, and out of the camera's middle.
const docks = JSON.parse(fs.readFileSync(new URL('public/data/docks/docks.json', root))).docks
  .map((d) => ({ layout: dockLayout(d), spawn: d.spawn, real: d.painted ? dockCircles(d, false) : null }));
function nearDock(x, z) {
  return docks.some(({ layout, spawn, real }) => {
    if (real ? real.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.3) : layout.distance(x, z) < 3.1) return true;
    const ux = Math.sin(spawn.heading), uz = -Math.cos(spawn.heading), dx = x - spawn.x, dz = z - spawn.z;
    const along = dx * ux + dz * uz;
    const side = Math.abs(dz * ux - dx * uz);
    return (along > -11 && along < 1 && side < (real ? 2.5 : 5)) // half-width covers the canopy
      || (along >= 1 && along < 27 && side < 1.5); // open road ahead of the start
  });
}
// places where the robot rider, a little wide of a footway, ran into a trunk (reports/robot/w11-final)
const KEEP_CLEAR = [[-407.3, -162.2], [-495.5, 486.9], [788.5, -464.2], [1229.2, -121.6], [-857.1, 51], [-653.9, -597.1], [130.4, -1474], [688.6, -669.8], [1199.9, -163.1], [220, 179.6], [-245.3, 388.1],
  [-850.1, 92.1], [360.2, -176.4], [395.3, -302.7]];   // (w19: trunks pushed onto the edge of a stair or a pavement; the laser of 2025 has none there)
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
const crowns = measured.map(([x, z, h, r, peaked, dense, cr, cg, cb, bough, wide]) => ({ x, z, h, r, peaked, dense, bough, slim: Math.sqrt(wide / r),      // (between the measured area and the narrow axis: a crown that is long by nature keeps most of its cover)
  lum: 0.3 * cr + 0.6 * cg + 0.1 * cb, rgb: [cr, cg, cb] }));
// w19, report 39, Place Chauderon at the Rue du Maupas: one conifer in the middle, where the canopy model had split two planes out of it, and the
// trees south of it on their mapped trunks (OSM, laser 2025, aerial photo). They take the place of the crowns measured within `r` of them.
const SEEN = [
  { x: -506.45, z: -1061.7, h: 14.1, r: 5.4, type: TYPE.CEDAR }, { x: -509.2, z: -1070.5, h: 13.6, r: 4.2, type: TYPE.PLANE }, { x: -509.7, z: -1053.5, h: 15.8, r: 4.2, type: TYPE.PLANE },
  { x: -515.7, z: -1049.9, h: 19.8, r: 5, type: TYPE.PLANE }, { x: -521.4, z: -1041.8, h: 23.4, r: 6, type: TYPE.PLANE },
  // report 122, Olympic park: the great umbrella pine below the canal (photos from the kiosk and from the quay), split into three crowns
  { x: -27, z: 742.8, h: 16.4, r: 6, type: TYPE.PINE },
  // the pine on the bank before the east front of the Tunnel de la Barre (photo of 2020)
  { x: 186, z: -1268.6, h: 24.5, r: 4.7, type: TYPE.PINE },
];
for (const t of SEEN) {
  const near = crowns.filter((c) => Math.hypot(c.x - t.x, c.z - t.z) < t.r);
  for (const c of near) crowns.splice(crowns.indexOf(c), 1);
  crowns.push({ peaked: 0.2, dense: 0.5, lum: near[0]?.lum ?? 60, rgb: near[0]?.rgb ?? [57, 70, 46], ...t });
}
const crownAt = hash(crowns.filter((c) => !GONE.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < t.gone))), osmAt = hash(input.trees);
const meanRgb = [0, 1, 2].map((k) => Math.round(crowns.reduce((s2, c) => s2 + c.rgb[k], 0) / crowns.length));

// Planted after the photo of 2023: it shows the pavement there. Grey is no colour of a crown (a copper beech is dark).
for (const c of crowns) if (Math.max(...c.rgb) - Math.min(...c.rgb) < 12 && c.lum > 70 || c.lum > 125 || (c.rgb[0] > c.rgb[1] && c.lum > 80)) c.rgb = meanRgb;

// (w22) Not on the Quai de Belgique and the Quai d'Ouchy: photos of a ride along them (September 2023) show rows of full, egg-shaped crowns on thin dark stems (that they are
// limes is a guess), and a mix of kinds on the lawns behind them.
const avenue = roads.ways.filter((w) => !w.tunnel && /^(Quai |Avenue d'Ouchy|Place de la Navigation)/.test(w.name || ''));
const promenade = roads.ways.filter((w) => !w.tunnel && /^Quai (de Belgique|d'Ouchy)/.test(w.name || ''));
const along = (ways, reach) => (x, z) => ways.some((w) => {
  const lim = w.width / 2 + reach(w);
  for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [x0, z0, x1, z1] = w.pts.slice(i, i + 4), dx = x1 - x0, dz = z1 - z0;
    const u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - x0 - dx * u, z - z0 - dz * u) < lim) return true;
  }
  return false;
});
const SEEN_FROM = -345;                                 // m: west of it the photos do not show the quay
const inRow = ((near) => (x, z) => x > SEEN_FROM && near(x, z))(along(promenade, () => 3.5)), byQuay = ((near) => (x, z) => x > SEEN_FROM && near(x, z))(along(promenade, () => 60));
const lined = ((near) => (x, z) => near(x, z) && !byQuay(x, z))(along(avenue, (w) => (/^Quai /.test(w.name) ? 60 : 16)));

function species(c, tags) {
  if (c.type !== undefined) return c.type;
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
  // (w36) no form of their own: hedge conifers are dense and pointed, hornbeams and privets round with small leaves, a fig has large lobed ones
  if (/Thuja|Cupress|Chamaecyparis|Taxus|Juniperus/.test(name)) return TYPE.CYPRESS;
  if (/Ostrya|Carpinus|Ligustrum/.test(name)) return TYPE.LIME;
  if (/Ficus/.test(name)) return TYPE.MAPLE;
  // (w19) The laser flew in April, before the leaves: a crown it could not see through keeps its leaves in winter. Of the trees mapped as conifers
  // 3 in 4 have dense > 0.78, of the broadleaved ones 1 in 10 more than 0.73.
  const slim = c.h / c.r;
  if (tags.leaf_type === 'needleleaved' || (tags.leaf_type !== 'broadleaved' && c.dense > 0.8 && c.h > 5)) {
    if (slim > 4.6 && c.h < 16) return TYPE.CYPRESS;
    if (slim < 3.2 && c.h > 11) return TYPE.CEDAR;
    return c.peaked > 0.13 || slim > 4 ? (c.h > 8 ? TYPE.SPRUCE : TYPE.CYPRESS) : c.h > 9 ? TYPE.PINE : TYPE.CHESTNUT;     // the last: a low evergreen (holm oak, laurel)
  }
  if (c.h > 16 && slim > 5.2) return TYPE.POPLAR;
  if (inRow(c.x, c.z)) return TYPE.LIME;
  if (lined(c.x, c.z)) return TYPE.PLANE;
  // neighbours tend to be the same species: choose per 25 m patch, with some mixing
  const patch = Math.abs(Math.sin(Math.floor(c.x / 25) * 127.1 + Math.floor(c.z / 25) * 311.7) * 43758.5453) % 1;
  const u = rnd() < 0.7 ? patch : rnd();
  if (c.h < 10 && u > 0.82) return TYPE.BIRCH;
  return u < 0.38 ? TYPE.LIME : u < 0.66 ? TYPE.MAPLE : u < 0.86 ? TYPE.CHESTNUT : u < 0.95 ? TYPE.PLANE : TYPE.BIRCH;
}

// ---------------------------------------------------------------- placement
const trees = [];
// what each rule costs: crowns lost (number, ha) since the last call. TREES_AT=x,z,r names those lost round a place
const AT = process.env.TREES_AT?.split(',').map(Number);
const near = (t) => AT && Math.hypot((t.at?.[0] ?? t.x) - AT[0], (t.at?.[1] ?? t.z) - AT[1]) < AT[2];
let had = null;
function toll(what) {
  const area = (t) => Math.PI * t.radius ** 2 / 1e4, now = new Map(trees.map((t) => [t, area(t)]));
  if (had) { let n = 0, lost = 0, less = 0; for (const [t, a] of had) if (!now.has(t)) { n++; lost += a; if (near(t)) console.log(`   ${what}: lost ${t.at ?? 'mapped'}, trunk (${t.x}, ${t.z}), ${t.height} m high, radius ${t.radius.toFixed(1)}`); } else less += a - now.get(t); console.log(`   ${what}: ${n} trees gone, ${lost.toFixed(2)} ha, narrower ${less.toFixed(2)} ha`); }
  had = now;
}
const REPLANTED = [[-600, -880, -430, -780], [-792, -464, -760, -446], [-484, 468, -462, 497]]; // x0, z0, x1, z1: Esplanade du Flon; Plateforme 10, the terrace over the railway; the squares at the Avenue des Jordils
const stats = { lidar: 0, osmOnly: 0, planted: 0, moved: 0, dropped: 0 };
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
/** (w19) Where the push away from one way leads onto the next: the nearest free spot under the measured crown. */
function under(x0, z0, reach) {
  for (let d = 0.5; d <= reach; d += 0.5) for (let a = 0; a < 16; a++) {
    const x = x0 + Math.cos(a * Math.PI / 8) * d, z = z0 + Math.sin(a * Math.PI / 8) * d;
    if (!roadHit(x, z, CLEAR) && !inBuilding(x, z) && !hf.isLake(x, z) && !nearDock(x, z)) { stats.moved++; return [x, z]; }
  }
  return null;
}
function put(c, tags, src) {
  cast(c.x, c.z);
  const p = nudge(c.x, c.z, Math.max(2, Math.min(c.r, 5))) || (src === 'lidar' && under(c.x, c.z, Math.max(2.5, Math.min(c.r, 6))));
  if (!p && near(c)) console.log(`   placement: no room for ${[c.x, c.z]}, ${c.h} m high, radius ${c.r}`);
  if (!p || !inCore(...p)) { stats.dropped++; stats.lostHa = (stats.lostHa || 0) + Math.PI * c.r ** 2 / 1e4; return; }
  // replanted squares: LiDAR heights are right, but the crowns are young and open (flon-1/2 photos)
  const young = src === 'osmOnly' || (c.h <= 12 && REPLANTED.some(([x0, z0, x1, z1]) => c.x > x0 && c.x < x1 && c.z > z0 && c.z < z1));
  const type = young ? TYPE.YOUNG : species(c, tags);
  trees.push({ at: src === 'lidar' || c.set ? [c.x, c.z] : null, x: Math.round(p[0] * 10) / 10, z: Math.round(p[1] * 10) / 10, height: c.h,
    radius: young ? Math.max(1.1, Math.min(c.r * 0.85, c.h * 0.22)) : Math.max(1, c.h * 0.16, Math.min(c.r * 1.12, c.h * 0.7, 11)), type, seed: Math.floor(rnd() * 256), rgb: c.rgb, bough: src === 'lidar' ? c.bough ?? -1 : -1, slim: c.slim ?? 1, set: !!c.set });
  const last = trees[trees.length - 1];
  if (type === TYPE.PLANE && src !== 'lidar') last.radius = Math.max(last.radius, Math.min(last.height * 0.4, 7));
  stats[src]++;
}
for (const c of crowns) if (!GONE.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < t.gone)) put(c, osmAt(c.x, c.z, 4)?.tags || {}, 'lidar');
// young trees mapped in OSM but too small for the canopy model
for (const n of input.trees) {
  if (!inCore(n.x, n.z) || (!n.beside && crownAt(n.x, n.z, 4.5))) continue;
  cast(n.x, n.z);
  put({ x: n.x, z: n.z, h: n.h ?? range(4, 6), r: n.r ?? range(1.2, 2), peaked: 0.2, lum: 255, rgb: n.rgb ?? meanRgb, set: n.set }, n.tags, n.h ? 'planted' : 'osmOnly');
}

toll('placed');
/** The nearest place within `reach` m that is `ok`, on the grid of the file (0.1 m). */
function beside16(t, reach, ok) {
  for (let d = 0.2; d <= reach + 1e-6; d += 0.2) for (let a = 0; a < 16; a++) {
    const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
    if (ok(x, z)) return [x, z];
  }
  return null;
}
// last pass (placement and seeds above stay as they were): nothing on track, platforms or street furniture
const occupied = await loadExclusions({ stems: true }), removed = {};
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i], why = occupied(t.x, t.z);
  if (why === 'viaduct') {        // (w19) through the edge of the deck over it: beside it, where there is room
    const spot = beside16(t, 1.2, (x, z) => !occupied(x, z) && !roadHit(x, z, CLEAR) && !inBuilding(x, z) && !hf.isLake(x, z) && !nearDock(x, z));
    if (spot) { [t.x, t.z] = spot; removed['moved beside a viaduct'] = (removed['moved beside a viaduct'] || 0) + 1; continue; }
  }
  if (why === 'bed' && t.height < 5) continue;
  if (why) { removed[why] = (removed[why] || 0) + 1; trees.splice(i, 1); }
}
console.log({ removed });

toll('occupied');
// (w20) A clipped hedge three or four metres high is no row of small trees: it stands as the laser measured it (bushes.mjs), and none of them in it.
{
  const hedges = JSON.parse(gunzipSync(fs.readFileSync(new URL('bushes.json.gz', import.meta.url)))).filter((b) => b[6] && b[7]);
  const inHedge = (x, z) => hedges.some(([bx, bz, a, l, w]) => { if (Math.abs(bx - x) > 6 || Math.abs(bz - z) > 6) return false; const u = Math.cos(a), v = Math.sin(a), s = (x - bx) * u + (z - bz) * v; return Math.hypot(Math.max(0, Math.abs(s) - l / 2), (z - bz) * u - (x - bx) * v) < w / 2 + 0.2; });
  const n = trees.length;
  for (let i = n - 1; i >= 0; i--) if (trees[i].height < 5 && !trees[i].set && inHedge(trees[i].x, trees[i].z)) trees.splice(i, 1);
  console.log({ inHedge: n - trees.length });
}
toll('in a hedge');
// Steep banks and walls: move to the nearest gentle spot (top or foot of the bank), else drop.
const slope = (x, z) => Math.hypot(hf.getHeight(x + 1, z) - hf.getHeight(x - 1, z), hf.getHeight(x, z + 1) - hf.getHeight(x, z - 1)) / 2;
const STEEP = Math.tan(35 * Math.PI / 180);
// (w19) A tall tree measured on a steep bank stands there (beeches of 30 m in the ravine of the Vuachère): its model reaches 3 % of its height
// + 0.2 m into the ground and stands up to 0.6 m lower on a slope (`sunk`), so as far out as the stem is thick the ground may be that much lower.
const rooted = (t) => {
  const y = hf.getHeight(t.x, t.z), r = Math.max(0.7, 0.035 * t.height);
  return t.at && t.height >= 8 && Array.from({ length: 12 }, (_, a) => hf.getHeight(t.x + Math.cos(a * Math.PI / 6) * r, t.z + Math.sin(a * Math.PI / 6) * r))
    .every((q) => Math.abs(q - y) < 0.03 * t.height + 0.8);
};
const steep = { moved: 0, dropped: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (slope(t.x, t.z) <= STEEP || rooted(t)) continue;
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

toll('steep');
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

// Carriageway: trunks keep 0.65 m from a surveyed kerb, 1.4 m from the edge of any other drivable way, and out of asphalt areas; move away or drop.
const DRIVABLE = /^(primary|secondary|tertiary|residential|unclassified|living_street|service|busway|bus_guideway)(_link)?$/;
const lanes = new Map();
for (const w of roads.ways) {
  if (w.tunnel || w.indoor || w.area || !DRIVABLE.test(w.kind)) continue;
  for (const p of pieces(w)) {
    const g = { ...p, room: w.e ? 0.65 : 1.4 };
    for (let a = Math.floor((Math.min(p.x0, p.x1) - 16) / CELL); a <= Math.floor((Math.max(p.x0, p.x1) + 16) / CELL); a++)
      for (let b = Math.floor((Math.min(p.z0, p.z1) - 16) / CELL); b <= Math.floor((Math.max(p.z0, p.z1) + 16) / CELL); b++) {
        const k = `${a},${b}`; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(g);
      }
  }
}
// (w20) The kerb goes round a street corner in an arc: the asphalt in front of it is lane too (26 trunks stood there)
for (const r of JSON.parse(fs.readFileSync(new URL('public/data/roads/render.json', root))).corners) {
  const corner = new Corner(r), R = corner.T + 1; if (!corner.open) continue;
  for (let a = Math.floor((corner.x - R) / CELL); a <= Math.floor((corner.x + R) / CELL); a++)
    for (let b = Math.floor((corner.z - R) / CELL); b <= Math.floor((corner.z + R) / CELL); b++) { const k = `${a},${b}`; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push({ corner }); }
}
// (w20) And the round piece of asphalt in which a street meets the next one or ends (street.py `ends`)
for (const w of roads.ways) {
  if (!w.e || w.tunnel || w.bridge || w.area || !DRIVABLE.test(w.kind)) continue;
  for (const [x, z, a, b] of [[w.pts[0], w.pts[1], w.e[1], w.e[2]], [w.pts.at(-2), w.pts.at(-1), w.e.at(-4), w.e.at(-3)]]) {
    const r = Math.min(a, b) / 100 + 0.65; if (r < 1.25) continue;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = `${i},${j}`; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push({ disc: [x, z, r] }); }
  }
}
// (w19) A measured tree in a car park or a paved yard stands there in a pit: only the lanes themselves are closed to it.
const onRoad = (x, z, real) => (!real && inAsphalt(x, z)) || (lanes.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []).some((g) => (g.corner ? g.corner.drives(x, z, 0.65) : g.disc ? Math.hypot(x - g.disc[0], z - g.disc[1]) < g.disc[2] : edgeGap(g, x, z) < g.room));
// (w20u) A trunk in a measured parking bay: its crown is where the laser saw it, but a car stood under it. It moves to the nearest free place beside the bay (between two cars there is room for one; none within 3.4 m: it stays).
const bays = new Map();
for (const [, , long, wide, ...q] of JSON.parse(fs.readFileSync(new URL('pipeline/roads/street_survey.json', root))).stalls)
  for (let i = 0; i < q.length; i += 3) { const k = `${Math.floor(q[i] / 8)},${Math.floor(q[i + 1] / 8)}`, a = q[i + 2] * Math.PI / 180; if (!bays.has(k)) bays.set(k, []); bays.get(k).push([q[i], q[i + 1], Math.sin(a), -Math.cos(a), Math.min(long, 4.6) / 2 + 0.45, Math.min(wide, 1.84) / 2 + 0.2]); }
const inBay = (x, z, more = 0, times = 1) => {
  for (let i = Math.floor(x / 8) - 1; i <= Math.floor(x / 8) + 1; i++) for (let j = Math.floor(z / 8) - 1; j <= Math.floor(z / 8) + 1; j++)
    for (const [bx, bz, dx, dz, l, w] of bays.get(`${i},${j}`) || []) if (Math.abs((x - bx) * dx + (z - bz) * dz) < l && Math.abs((z - bz) * dx - (x - bx) * dz) < w + more && !--times) return true;
  return false;
};
const free = (x, z, real, holds) => !onRoad(x, z, real) && (holds || slope(x, z) < STEEP) && !roadHit(x, z, CLEAR) && !inBuilding(x, z) && !hf.isLake(x, z) && !nearDock(x, z) && !occupied(x, z) && inCore(x, z) && !inBay(x, z);
const road = { moved: 0, dropped: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (!onRoad(t.x, t.z, !!t.at)) continue;
  let spot = null;
  for (let d = 0.5; d <= (t.at ? Math.max(3, Math.min(t.radius, 5)) : 3) && !spot; d += 0.5) {
    for (let a = 0; a < 16 && !spot; a++) {
      const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
      if (free(x, z, !!t.at)) spot = [x, z];
    }
  }
  if (spot) { [t.x, t.z] = spot; road.moved++; } else { trees.splice(i, 1); road.dropped++; }
}
road.outOfBays = 0;
for (const t of trees) {
  if (!inBay(t.x, t.z, 0.04)) continue;
  let spot = null;
  for (const [most, more] of inBay(t.x, t.z) ? [[3.2, 0.3], [2.4, 0.22], [3.4, 0]] : [[1, 0.22]]) for (let d = 0.2; d <= most && !spot; d += 0.2) for (let a = 0; a < 24 && !spot; a++) {
    const x = Math.round((t.x + Math.cos(a * Math.PI / 12) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 12) * d) * 10) / 10;
    if (!inBay(x, z, more) && (more || inBay(x, z, 0.22, 2)) && free(x, z, !!t.at)) spot = [x, z];
  }
  if (spot) { [t.x, t.z] = spot; road.outOfBays++; }
}
/** The crown was measured right here: the trunk was hardly moved (w19: the row between the Avenue du Théâtre and its parking lane is real). */
const measuredHere = (t) => t.at && Math.hypot(t.x - t.at[0], t.z - t.at[1]) < Math.max(1.5, t.radius * 0.8);
// A bare strip squeezed between two roads reads as tarmac: no tree there unless it is lawn or one was measured there.
const carriageways = roads.ways.filter((w) => !w.tunnel && !w.indoor && !w.area && DRIVABLE.test(w.kind));
const box = new Map(carriageways.map((w) => {
  const list = pieces(w);
  return [w, { list, x0: Math.min(...list.map((g) => Math.min(g.x0, g.x1) - g.half)), x1: Math.max(...list.map((g) => Math.max(g.x0, g.x1) + g.half)),
    z0: Math.min(...list.map((g) => Math.min(g.z0, g.z1) - g.half)), z1: Math.max(...list.map((g) => Math.max(g.z0, g.z1) + g.half)) }];
}));
/** within `extra` m of the kerbs of street w (or on it) */
const beside = (w, x, z, extra) => {
  const { list, x0, x1, z0, z1 } = box.get(w);
  return x > x0 - extra && x < x1 + extra && z > z0 - extra && z < z1 + extra && list.some((g) => edgeGap(g, x, z) < extra);
};
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (lawn(t.x, t.z) || measuredHere(t)) continue;
  const names = new Set();
  for (const w of carriageways) {
    if (beside(w, t.x, t.z, 2.5)) names.add(w.name || w.kind);
  }
  if (names.size > 1) { trees.splice(i, 1); road.dropped++; }
}
for (let i = trees.length - 1; i >= 0; i--) if (KEEP_CLEAR.some(([x, z]) => Math.hypot(trees[i].x - x, trees[i].z - z) < 2)) { trees.splice(i, 1); road.dropped++; }
console.log({ road }); lap('road');

toll('road');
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

toll('colonnade');
// Facades and retaining walls: trunks keep 1.5 m off, crowns only brush them.
const walls = new Map();
for (const w of JSON.parse(gz('public/data/walls/walls.json.gz')).walls) {
  for (let i = 0; i + 7 < w.p.length; i += 4) {
    const g = [w.p[i], w.p[i + 1], w.p[i + 4], w.p[i + 5], ...(w.k === 'barrel' ? [Math.max(w.p[i + 3], w.p[i + 7])] : [])];     // (a tunnel: what stands on the ground over it need not keep off, report 157)
    for (let a = Math.floor((Math.min(g[0], g[2]) - 12) / CELL); a <= Math.floor((Math.max(g[0], g[2]) + 12) / CELL); a++)
      for (let b = Math.floor((Math.min(g[1], g[3]) - 12) / CELL); b <= Math.floor((Math.max(g[1], g[3]) + 12) / CELL); b++) {
        const k = `${a},${b}`; if (!walls.has(k)) walls.set(k, []); walls.get(k).push(g);
      }
  }
}
const toWall = (x, z) => Math.min(Infinity, ...(walls.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []).map(([x0, z0, x1, z1, tube]) => {
  if (tube < hf.getHeight(x, z)) return Infinity;
  const dx = x1 - x0, dz = z1 - z0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - x0 - dx * u, z - z0 - dz * u);
}));
/** Distance to the nearest wall or facade, looked for up to `max` m. */
const toSolid = (x, z, max) => toHouse(x, z, max, toWall(x, z));
const toHouse = (x, z, max, w = Infinity, y = undefined) => {   // y: only what is as high as that (a crown spreads over a kiosk)
  for (let d = 0.5; d <= Math.min(max, w); d += 0.5)
    for (let a = 0; a < 16; a++) if (world.insideSolid(x + Math.cos(a * Math.PI / 8) * d, z + Math.sin(a * Math.PI / 8) * d, y) !== null) return d;
  return w;
};
/** The nearest free place clear of walls and houses. (w19) A big measured tree looks further, under its own crown, and then takes one closer to the
 *  wall: 160 of them, up to 34 m tall, were gone. */
const roomFor = (t, near, ok = () => true) => {
  const big = t.at && t.height >= 8 && t.radius >= 2.5;
  for (const [reach, room] of big ? [[near, 1.5], [Math.min(6, 1 + t.radius * 0.6), 1.5], [near, 0.8]] : [[near, 1.5]]) {
    for (let d = 0.5; d <= reach; d += 0.5) {
      for (let a = 0; a < 16; a++) {
        const x = Math.round((t.x + Math.cos(a * Math.PI / 8) * d) * 10) / 10, z = Math.round((t.z + Math.sin(a * Math.PI / 8) * d) * 10) / 10;
        if (free(x, z, !!t.at, big && rooted({ ...t, x, z })) && toSolid(x, z, room) > room && ok(x, z)) return [x, z];
      }
    }
  }
  return null;
};
const solids = { moved: 0, dropped: 0, narrowed: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (toSolid(t.x, t.z, 1.5) <= 1.5) {
    const spot = roomFor(t, 3);
    if (!spot) { trees.splice(i, 1); solids.dropped++; continue; }
    const up = hf.getHeight(...spot) - hf.getHeight(t.x, t.z);        // over a wall, onto the terrace: its top stays where it was measured
    if (up > 1.5) { t.height = Math.max(3, t.height - up); t.bough -= up; }
    [t.x, t.z] = spot; solids.moved++;
  }
  // (w19) A crown hangs over a retaining wall. Beside a house a measured one is as wide as measured (its leaves were seen there, the roof is not part
  // of it): it may reach 1.5 m past the facade line, where the wall hides it. The others only brush the house.
  const up = hf.getHeight(t.x, t.z) + t.height * 0.55, room = toHouse(t.x, t.z, t.radius * 1.35, Infinity, up), most = t.at ? room + 1.5 : (room + 1) / 1.35;
  if (most < t.radius) { t.radius = Math.max(1, most); solids.narrowed++; }
}
console.log({ solids }); lap('solids');

toll('solids');
// Nor on the lip of a drop or a sliver of terrain: the rendered ground there can fall away under the trunk.
// (w19) Where a retaining wall stands between the trunk and the drop, the ground is level up to the wall (and the trunk keeps 1.5 m off it).
const held = (x, z, x1, z1) => {
  const o = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  return [...new Set([[x, z], [x1, z1]].flatMap(([u, v]) => walls.get(`${Math.floor(u / CELL)},${Math.floor(v / CELL)}`) || []))]
    .some(([a, b, c, d]) => o(a, b, c, d, x, z) * o(a, b, c, d, x1, z1) < 0 && o(x, z, x1, z1, a, b) * o(x, z, x1, z1, c, d) < 0);
};
const onLip = (t) => Array.from({ length: 12 }, (_, a) => [t.x + Math.cos(a * Math.PI / 6) * 4, t.z + Math.sin(a * Math.PI / 6) * 4])
  .some(([x, z]) => hf.getHeight(t.x, t.z) - hf.getHeight(x, z) > 4.5 && !held(t.x, t.z, x, z));
const lip = trees.length;
for (let i = trees.length - 1; i >= 0; i--) if (onLip(trees[i]) && !rooted(trees[i])) trees.splice(i, 1);
console.log({ lip: lip - trees.length });

toll('lip');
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
const footpaths = roads.ways.filter((w) => !w.tunnel && !w.indoor && !w.area && /^(footway|path|pedestrian|cycleway|steps)$/.test(w.kind) && w.width <= 3);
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
// nothing grows in a basin or on its steps
const shoreData = json('public/data/shore/shore.json'), { basin, fountains: outlined } = shoreData;
const wet = [basinOutline(basin, 0.3).flat(), ...outlined.map((f) => f.ring)];
for (let i = trees.length - 1; i >= 0; i--) if (wet.some((r) => pointInRing(trees[i].x, trees[i].z, r))) trees.splice(i, 1);
// nor in the quay's parapet or on the stones right before it (w19, report 67): the row of trees stands on the promenade, clear of the wall
const quay = parapets(shoreData), QUAY_CLEAR = 0.55;
let offQuay = 0;
for (const t of trees) {
  const q = atParapet(quay, t.x, t.z), to = q && q.run.w + QUAY_CLEAR;
  if (!q || q.past || q.v < -to || q.v > 2) continue;
  t.x = q.x - q.nx * to; t.z = q.z - q.nz * to; offQuay++;
}
console.log({ offQuay });
const tight = { roof: 0, moved: 0, dropped: 0, kept: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  const roofed = underRoof(t);
  if (!roofed && (!crowded(t.x, t.z, t.height) || (t.set && t.height < 5))) continue;      // (w20: a young tree measured beside an awning or a lamp stands there)
  const spot = roomFor(t, 4, (x, z) => !crowded(x, z, t.height) && !underRoof({ x, z }));
  if (spot) { [t.x, t.z] = spot; tight.moved++; }
  // a big park tree with nowhere else to go stays beside its path; awnings and lamps do not yield
  else if (roofed) { trees.splice(i, 1); tight.roof++; } else if (crowded(t.x, t.z, 0)) { trees.splice(i, 1); tight.dropped++; } else tight.kept++;
}
console.log({ tight }); lap('tight');

toll('tight');
// (w19) No stem through the slab of a bridge, a garden wall, a fence or a railing: it stands beside it, or goes. What stands there is what riders run into
// (load-world.js); the railings by rule come later and keep off the trunks themselves (../props/guards.mjs).
const { through } = await stemCheck();
const clash = { moved: 0, dropped: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i];
  if (!through(t)) continue;
  const spot = beside16(t, 1.6, (x, z) => free(x, z, !!t.at, rooted({ ...t, x, z })) && !through({ ...t, x, z }) && toSolid(x, z, 0.8) > 0.8 && !crowded(x, z, 0) && !underRoof({ x, z }));
  if (near(t)) console.log('   clash', t.x, t.z, through(t), '->', spot);
  if (spot) { [t.x, t.z] = spot; clash.moved++; } else { trees.splice(i, 1); clash.dropped++; }
}
console.log({ clash }); lap('clash');

toll('clash');
// No thickets of poles: tall trunks keep 4 m apart, others 2 m (the taller tree stays).
const kept = new Map(), before = trees.length;
const thinned = [...trees].sort((a, b) => b.height - a.height).filter((t) => {
  const i = Math.floor(t.x / 8), j = Math.floor(t.z / 8);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (const o of kept.get(`${a},${b}`) || []) if (Math.hypot(o.x - t.x, o.z - t.z) < (Math.min(o.height, t.height) > 15 ? 3.2 : 1.8)) {
        o.radius = Math.max(o.radius, Math.min(Math.hypot(o.radius, t.radius * 0.8), o.height * 0.6, 9)); return false; // its crown goes to the one that stays
      }
  const k = `${i},${j}`; if (!kept.has(k)) kept.set(k, []); kept.get(k).push(t);
  return true;
});
const stay = new Set(thinned);
for (let i = trees.length - 1; i >= 0; i--) if (!stay.has(trees[i])) trees.splice(i, 1);
console.log({ thinned: before - trees.length });

toll('thinned');
// Headroom (w23): every crown within 12 m of a way begins where the laser saw its lowest boughs (crowns.py) and is as wide as measured there. Only what would touch a bus in
// its lane (3.4 m) or a rider and the camera on a path (2.6 m) goes higher, and no more than it needs: what counts is how high the leaves of that kind of tree
// hang as far out as the way is from its stem. Before a crown gets flat (less deep than half its width) it gets narrower.
const LANE_HEAD = 3.6, PATH_HEAD = 2.75, NEAR = 12, TRUST = 1.5, HIGHEST = 0.8;      // m; TRUST: boughs under that may be a hedge below the crown: the model's own shape
const over = new Map();
for (const w of roads.ways) {
  if (w.tunnel || w.indoor || w.area) continue;
  const head = DRIVABLE.test(w.kind) ? LANE_HEAD : PATH_HEAD;
  for (const p of pieces(w)) {
    for (let a = Math.floor((Math.min(p.x0, p.x1) - 18) / CELL); a <= Math.floor((Math.max(p.x0, p.x1) + 18) / CELL); a++)
      for (let b = Math.floor((Math.min(p.z0, p.z1) - 18) / CELL); b <= Math.floor((Math.max(p.z0, p.z1) + 18) / CELL); b++) {
        const k = `${a},${b}`; if (!over.has(k)) over.set(k, []); over.get(k).push([p, head]);
      }
  }
}
// per kind: [lowest leaf, [the lowest leaf from RING x k crown widths outwards]] of each of its models
const RING = 0.02, skirts = Array.from({ length: SPECIES_COUNT }, () => []);
for (const list of [createModels(0), createModels(1)]) list.forEach((g, m) => {
  const p = g.attributes.position, leaf = g.attributes.leaf, out = new Array(50).fill(Infinity);
  for (let i = 0; i < p.count; i++) if (leaf.getX(i) > 0) { const k = Math.min(49, Math.floor(Math.hypot(p.getX(i), p.getZ(i)) / RING)); out[k] = Math.min(out[k], p.getY(i)); }
  for (let k = 48; k >= 0; k--) out[k] = Math.min(out[k], out[k + 1]);
  skirts[Math.floor(m / VARIANTS)].push([g.userData.low, out]);
});
/** How high the lowest leaf of a crown must be so that none hangs under `ways` = [[m from the stem, height over its foot]], in tree heights. 0: it does as it is. */
const needed = (t, ways, radius) => {
  let base = 0, bad = !!t.low;
  for (const [d, y] of ways) for (const [low, out] of skirts[t.type]) {
    const leaf = out[Math.min(49, Math.floor(Math.max(0, d) / (radius * 2 * 1.12) / RING))], n = y / t.height, k = Math.max(0, (leaf - low) / (1 - low));     // (1.12: each tree is squeezed a little, trees/index.js)
    if (leaf === Infinity || k >= 1) continue;
    if (leaf < n) bad = true;
    base = Math.max(base, (n - k) / (1 - k));
  }
  return bad ? base : 0;
};
// squares, promenades, yards: one rides under the crowns there too, though no way is mapped
const ground = parseCover(gunzipSync(fs.readFileSync(new URL('public/data/terrain/cover.bin.gz', root)))), HARD = new Set([KIND.asphalt, KIND.paving, KIND.loose]);
const hard = (x, z) => HARD.has(classAt(ground, x, z));
const flat = (t, base, r = t.radius) => (1 - (base || CROWN_BASE[t.type])) * t.height < r;
const clearance = { measured: 0, raised: 0, narrowed: 0, beside: 0, pines: 0, bushes: 0, flatSeen: 0, flatRaised: 0 };
for (let i = trees.length - 1; i >= 0; i--) {
  const t = trees[i], foot = hf.getHeight(t.x, t.z) - 0.2; let ways = [], gap = Infinity;
  for (const [p, head] of over.get(`${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`) || []) {
    const { x0, z0, x1, z1 } = p, dx = x1 - x0, dz = z1 - z0, u = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.z - z0) * dz) / (dx * dx + dz * dz || 1)));
    const d = edgeGap(p, t.x, t.z); gap = Math.min(gap, d); ways.push([d, hf.getHeight(x0 + dx * u, z0 + dz * u) + head - foot]);
  }
  if (hard(t.x, t.z)) { gap = Math.min(gap, 0); ways.push([0, hf.getHeight(t.x, t.z) + PATH_HEAD - foot]); }
  if (gap > NEAR) continue;
  t.low = 0;
  if (t.bough >= 0) {
    t.radius = Math.max(1, t.height * 0.16, t.radius * t.slim); clearance.measured++;
    // (the layers of the measurement are half a metre: a crown that is flat by less than that may as well not be)
    if (t.bough >= TRUST) t.low = Math.min(HIGHEST, Math.max(0.08, Math.min(t.bough, Math.max(t.bough - 0.6, t.height - 1.05 * t.radius)) / t.height));
  }
  // (w20) a street so high beside it (on the wall, on the bank) that no bough is above it keeps the crown off by itself; it made sticks of trees which only had to be raised over the pavement at their foot
  const far = Math.min(...ways.filter(([, y]) => y / t.height > 0.68).map(([d]) => d)) / 1.35;
  if (far < t.radius && far >= Math.max(1.5, t.radius * 0.45)) { t.radius = far; clearance.beside++; }
  ways = ways.filter(([d]) => d < t.radius * 2.2);
  const seen = t.low || CROWN_BASE[t.type]; let base = needed(t, ways, t.radius);
  // spruces and cedars carry boughs to the ground: where they had to go far up they are high-crowned pines
  if ((t.type === TYPE.SPRUCE || t.type === TYPE.CEDAR) && Math.max(base, t.low) > 0.35) { t.type = TYPE.PINE; clearance.pines++; base = needed(t, ways, t.radius); }
  if (base > t.low) {
    if ((flat(t, base) && !flat(t, seen)) || base > HIGHEST) {
      const least = Math.max(1, t.radius * 0.45); let r = t.radius;
      while (r > least && (flat(t, Math.max(base, seen), r * 1.1) || base > HIGHEST)) { r = Math.max(least, r * 0.95); base = needed(t, ways, r); }
      if (r < t.radius) { t.radius = r; clearance.narrowed++; }
    }
    // too short to raise: right at the edge of the way it would be a bush in the way
    if (base > HIGHEST && gap < 1.5 && t.height < 5 && t.type !== TYPE.YOUNG && !t.set) { trees.splice(i, 1); clearance.bushes++; continue; }
    if (base > t.low && base > 0) { t.low = Math.min(HIGHEST, base); clearance.raised++; }
  }
  if (flat(t, t.low)) clearance[flat(t, seen) ? 'flatSeen' : 'flatRaised']++;
}
console.log({ clearance }); lap('clearance');

// (w36) A cypress broader than this (crown width / height) is a yew or an old thuja and has a model of its own: two in five were, with the boughs of the slim one drawn out to two to four times their width
const BROAD = 0.45;
for (const t of trees) if (t.type === TYPE.CYPRESS && 2 * t.radius > BROAD * t.height) t.type = TYPE.YEW;

toll('clearance');
// (w19) On a slope a tree stands so low that its downhill roots don't hang in the air: the model reaches 3 % of its height + 0.2 m into the ground
// and its roots 6 % of it outwards. At most 0.6 m: more is the edge of a wall, where this puts the wide foot of the stem under the ground.
for (const t of trees) {
  const y = hf.getHeight(t.x, t.z), r = 0.06 * t.height;
  const low = Math.min(...Array.from({ length: 12 }, (_, a) => hf.getHeight(t.x + Math.cos(a * Math.PI / 6) * r, t.z + Math.sin(a * Math.PI / 6) * r)));
  t.sunk = Math.max(0, Math.min(0.6, y - 0.2 - 0.03 * t.height - low));
}
console.log({ sunk: trees.filter((t) => t.sunk > 0.005).length });

// (w19) Terrasse Jean-Monnet: seven trees clipped flat, in the beds on the roof of a house 4 to 10 m over the ground (pipeline/hero-flon/jean_monnet.py)
{
  const { trees: spots, crown, bedY } = json('pipeline/hero-flon/jean_monnet.json');
  spots.forEach(([a, b], i) => {
    const x = Math.round(a * 10) / 10, z = Math.round(b * 10) / 10, soil = bedY - 0.1, height = Math.round((crown.top + 0.2 - soil) * 4) / 4;
    trees.push({ x, z, height, radius: crown.r, type: TYPE.PLANE, low: 0.68, seed: 40 + i * 31, rgb: crown.rgb, sunk: hf.getHeight(x, z) - soil });
  });
}

lap('ground');
const bin = gzipSync(encodeTrees(trees), { level: 9 });
fs.mkdirSync(new URL('public/data/trees/', root), { recursive: true });
fs.writeFileSync(new URL('public/data/trees/trees.bin.gz', root), bin);
const byType = Object.keys(TYPE).map((k) => `${k} ${trees.filter((t) => t.type === TYPE[k]).length}`).join(', ');
console.log({ total: trees.length, byType, ...stats, bytes: bin.length, meanRgb });
