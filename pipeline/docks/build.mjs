// Bike-dock placement pipeline. Owner: docks agent.
//   node pipeline/docks/build.mjs          → public/data/docks/docks.json + reports/docks/pipeline.json
//   node pipeline/docks/build.mjs --only milan   one square of SQUARES, the other docks untouched
//
// Seeds: former bike-share station sites from OpenStreetMap history (Overpass attic queries cached in
// data-raw/docks/osm_<date>.json), the current OSM / Overture leftovers, and main squares that the old
// network did not cover. Station names/brands are NOT kept: every dock gets a short local name.
//
// Each seed is then moved (≤ 45 m) to the best spot on open, rideable ground, checked against the
// real CollisionWorld (heightfield + buildings + roads/bridges + trees + props colliders):
//   - footprint (posts row + parked bikes + terminal, +0.4 m margin): no building, no water, no deck,
//     no collider, not on a carriageway or steps, modest height range;
//   - row parallel to the nearest street;
//   - spawn pose 3.4 m beside the row, facing along it, ≥ 12 m of clear, rideable ground ahead.
import { pieces, edgeGap } from '../../src/world/roads/edges.js';
import { writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld } from '../../src/physics/collision.js';
import { wgs84ToLocal } from '../../src/core/geo.js';
import { dockLayout, dockCircles, RANGE } from '../../src/world/docks/layout.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAW = `${ROOT}/data-raw/docks`;

// ------------------------------------------------------------------ seeds
// Short local names for the historical stations (PubliBike names dropped on purpose).
const HISTORY_NAMES = {
  431046975: ['ouchy', 'Ouchy'],
  5263764350: ['gare', 'Gare'],
  11359754346: ['gare', 'Gare'],
  11359754347: ['gare-sud', 'Gare Sud'],
  5263764349: ['gare-sud', 'Gare Sud'],
  11359754345: ['ours', 'Ours'],
  11688746195: ['riponne', 'Riponne'],
  5263764351: ['flon', 'Flon'],
  6640225938: ['mirabeau', 'Mirabeau'],
  1275177849: ['mirabeau', 'Mirabeau'],
  6640225939: ['chauderon', 'Chauderon'],
};
// Squares / landmarks to fill the gaps (local x/z: CONFIG.places or OSM place=square centroids).
const SQUARES = [
  { id: 'cathedrale', name: 'Cathédrale', x: 120, z: -896, src: 'square:Place de la Cathédrale' },
  { id: 'riponne', name: 'Riponne', x: -50, z: -1085, src: 'square:Place de la Riponne' },
  { id: 'palud', name: 'Palud', x: -50, z: -842, src: 'square:Place de la Palud' },
  { id: 'st-francois', name: 'St-François', x: -50, z: -608, src: 'square:Place Saint-François' },
  { id: 'bel-air', name: 'Bel-Air', x: -349, z: -894, src: 'square:Place Bel-Air' },
  { id: 'chateau', name: 'Château', x: 157, z: -1141, src: 'square:Place du Château' },
  { id: 'montbenon', name: 'Montbenon', x: -614, z: -669, src: 'square:Esplanade de Montbenon' },
  { id: 'musee-olympique', name: 'Musée Olympique', x: -26, z: 767, src: 'square:Espace Jacques Rogge' },
  { id: 'navigation', name: 'Navigation', x: -392, z: 806, src: 'square:Place de la Navigation' },
  { id: 'tunnel', name: 'Tunnel', x: 63, z: -1283, within: 8, src: 'square:Place du Tunnel' },   // (beside the pavilion: planters and wood chips since 2024 where it stood)
  { id: 'pepinet', name: 'Pépinet', x: -111, z: -761, src: 'square:Place Pépinet' },
  { id: 'esplanade-flon', name: 'Les Halles', x: -506, z: -809, src: 'square:Esplanade du Flon' },
  { id: 'mon-repos', name: 'Mon-Repos', x: 600, z: -600, src: 'park:Parc de Mon-Repos' },
  { id: 'saugettes', name: 'Sous-Gare', x: -308, z: -208, src: 'square:Place des Saugettes' },
  { id: 'schnegg', name: 'Georgette', x: 206, z: -510, src: 'square:Promenade Lucienne-Schnegg' },
  { id: 'nord', name: 'Place du Nord', x: 252, z: -1297, src: 'square:Place du Nord' },
  { id: 'milan', name: 'Milan', x: -846, z: -184, src: 'park:Parc de Milan' },   // its entrance at the Avenue de Milan: the lawn on one side, the way up the Montriond on the other
];
/**
 * Stations whose exact place is known (map, aerial photo of 2023, laser of 2025). They stand there, also where place() would never put one.
 * Mirabeau: ten slanted white bays on the Avenue de la Gare, between two trees; the search had moved it 31 m into the yard behind the house (report 150).
 * kerb: the ends of the row at the kerb, the street to the right of the way from the first to the second; out: along a white line, from the kerb outwards.
 */
const SITES = { mirabeau: { kerb: [177.38, -305.84, 187.06, -304.93], out: [0.97, 1.93], capacity: 10 } };
function siteDock({ kerb: [x0, z0, x1, z1], out: [ox, oz], capacity }) {
  const l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, o = Math.hypot(ox, oz), IN = 0.2;     // posts 0.2 m from the kerb
  const step = l / capacity, half = ((capacity - 1) * step) / 2;
  return { x: (x0 + x1) / 2 + (ox / o) * IN, z: (z0 + z1) / 2 + (oz / o) * IN, heading: Math.atan2(ux, -uz), capacity, step,
    slant: Math.atan2(ox * ux + oz * uz, -ox * uz + oz * ux), totem: [-half - 0.2, -1.1], painted: true };                 // the terminal on the pavement behind
}
/** Open ground under the row, no house. (What is parked or grows there comes after the stations and keeps clear of them: not looked at here.) */
function checkSite(dock) {
  const ys = dockLayout(dock).footprint(0, 0.25).map(([x, z]) => {
    const g = world.groundAt(x, z, Infinity, tmp);
    if (g.kind !== 'terrain' || world.insideSolid(x, z)?.kind === 'building') throw new Error(`[docks] ${x.toFixed(1)}, ${z.toFixed(1)}: ${g.kind} or a house where a station is known to stand`);
    return g.y;
  });
  return { range: Math.max(...ys) - Math.min(...ys) };
}
// Start dock: by the lake at Ouchy — first frame = quay, lake and Alps; then the ride goes up ("Ça monte").
const SPAWN_ID = 'navigation';
const SPAWNS_ONLY = process.argv.includes('--spawns-only');
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null; // (re)place this one, leave all others as they are
const START = {
  // run along the quay promenade (east or west), lake on one side — never straight at the water
  headingRanges: [[60, 120], [240, 300]].map(([a, b]) => [(a * Math.PI) / 180, (b * Math.PI) / 180]),
  clearAhead: 25,   // m of rideable ground ahead (all docks)
  startAhead: 60,   // m for the start dock
  waterSide: 8,     // no water within this many m of the start line (incl. beyond its end)
  camBack: 7.5,     // chase camera distance (camera-rig: 4.4 m at rest, ≤ ~7 m at speed) + margin
  camUp: 3,
  rackClear: 2.6,   // (2.5 m + rounding) spawn ≥ this far from the rack (posts + parked bikes) and the kiosk
  camRackClear: 1.2,
};
const MIN_SPACING = 110; // m between docks
const CORE = { xMin: -1250, xMax: 1250, zMin: -1500, zMax: 1500 };

function historySeeds() {
  const byId = new Map();
  const files = existsSync(RAW) ? readdirSync(RAW).filter((f) => /^osm_\d{4}-\d\d-\d\d\.json$/.test(f)).sort() : [];
  for (const f of files) {
    const date = f.slice(4, 14);
    const data = JSON.parse(readFileSync(`${RAW}/${f}`, 'utf8'));
    for (const e of data.elements || []) {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      const t = e.tags || {};
      const bikeShare = /publibike/i.test(`${t.network} ${t.operator} ${t.brand} ${t.website}`) || /Lausanne-Morges/.test(t.network || '');
      if (!bikeShare || lat == null) continue;
      const k = `${e.type}/${e.id}`;
      const prev = byId.get(k);
      byId.set(k, { k, type: e.type, id: e.id, lat, lon, osmName: t.name ?? prev?.osmName ?? null,
        capacity: Number(t.capacity) || prev?.capacity || null, dates: [...(prev?.dates || []), date] });
    }
  }
  const out = [];
  for (const s of byId.values()) {
    const { x, z } = wgs84ToLocal(s.lat, s.lon);
    const [id, name] = HISTORY_NAMES[s.id] || [null, null];
    out.push({ id, name, x, z, src: `osm-history:${s.type}/${s.id}`, history: s });
  }
  return { seeds: out, files };
}

function overtureSeeds() {
  const p = `${ROOT}/data-raw/overture/place.geojson`;
  if (!existsSync(p)) return [];
  const out = [];
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    if (!/publibike/i.test(line)) continue;
    const f = JSON.parse(line.replace(/,\s*$/, ''));
    const [lon, lat] = f.geometry.coordinates;
    const { x, z } = wgs84ToLocal(lat, lon);
    out.push({ id: null, name: null, x, z, src: `overture:${f.id}` });
  }
  return out;
}

// ------------------------------------------------------------------ world
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
const loaded = [];
const { COLLIDERS } = await import('../../src/world/layers.js');
for (const { name, load } of COLLIDERS) {
  if (name === 'docks') continue; // our own hardware is checked analytically (dockCircles)
  try {
    const mod = await load();
    await mod.registerColliders(world, { assets, heightfield: hf, config: {} });
    loaded.push(name);
  } catch (err) {
    console.warn(`[docks] ${name} colliders unavailable: ${err.message}`);
  }
}
const roads = await assets.loadJSON('roads/roads.json');

// Tree crowns (for the start dock: open sky over the chase camera and the rider)
let crowns = [];
try {
  const { parseTrees, TREES_FILE } = await import('../../src/world/trees/format.js');
  crowns = parseTrees(await assets.loadBinary(TREES_FILE)).filter((t) => t.height > 4);
} catch (err) { console.warn(`[docks] tree crowns unavailable: ${err.message}`); }
const underCrown = (x, z, pad) => crowns.some((t) => Math.abs(t.x - x) < 15 && Math.abs(t.z - z) < 15 && Math.hypot(t.x - x, t.z - z) < t.radius * 1.1 + pad); // crownR as in trees/colliders.js

// Previous spawns: prefer staying put (stable poses for the flyover / screenshots)
const PREV_SPAWN = {}, PREV_DOCK = {};
try {
  for (const d of JSON.parse(readFileSync(`${ROOT}/public/data/docks/docks.json`, 'utf8')).docks) { PREV_SPAWN[d.id] = d.spawn; PREV_DOCK[d.id] = d; }
} catch { /* first build */ }

// Street furniture points (benches have no collider) — keep ≥ 1.5 m from every dock footprint
const propPts = new Map();
try {
  const { parseProps, PROPS_FILE } = await import('../../src/world/props/format.js');
  const pd = parseProps(await assets.loadJSON(PROPS_FILE));
  const { shelterAt } = await import('../../src/world/props/shelter-plan.js');
  const pts = [...pd.lamps, ...pd.benches, ...pd.fountains].map((p) => [p.x, p.z]);
  for (const s of pd.shelters) for (let u = -s.l / 2; u < s.l / 2 + 2; u += 1) for (const v of [-0.5, 0.5]) pts.push(shelterAt(s, Math.min(u, s.l / 2 + (s.desk ? 1 : 0)), v * s.w));
  for (const w of [...pd.walls, ...pd.fences]) pts.push(...w.pts);
  for (const [x, z] of pts) {
    const k = `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
    if (!propPts.has(k)) propPts.set(k, []);
    propPts.get(k).push([x, z]);
  }
} catch (err) { console.warn(`[docks] props points unavailable: ${err.message}`); }
function nearProp(x, z, r = 1.55) {
  const i0 = Math.floor(x / 4), j0 = Math.floor(z / 4);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++)
    for (const [px, pz] of propPts.get(`${i},${j}`) || []) if (Math.hypot(px - x, pz - z) < r) return true;
  return false;
}

// Road segment grid
const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'living_street',
  'primary_link', 'secondary_link', 'tertiary_link', 'trunk', 'trunk_link', 'busway', 'bus_stop']);
const ALIGN = new Set([...CAR, 'pedestrian', 'footway', 'cycleway', 'path']);
const segs = [];
const G = 16, grid = new Map();
const gk = (i, j) => `${i},${j}`;
for (const w of roads.ways) {
  if (w.tunnel || w.indoor || w.kind === 'elevator' || w.kind === 'corridor' || w.kind === 'platform') continue;
  const car = CAR.has(w.kind), steps = w.steps || w.kind === 'steps';
  if (!car && !steps && !ALIGN.has(w.kind)) continue;
  for (const p of pieces(w)) {                       // from kerb to kerb
    const { half } = p, s = { ...p, car, steps, kind: w.kind, name: w.name, bridge: w.bridge, area: !!w.area };
    segs.push(s);
    const r = half + 2;
    for (let a = Math.floor((Math.min(s.x0, s.x1) - r) / G); a <= Math.floor((Math.max(s.x0, s.x1) + r) / G); a++)
      for (let b = Math.floor((Math.min(s.z0, s.z1) - r) / G); b <= Math.floor((Math.max(s.z0, s.z1) + r) / G); b++) {
        const k = gk(a, b); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
      }
  }
}
/** Clearance (m) from (x,z) to the edge of the nearest carriageway / flight of steps (negative = on it). */
function clearance(x, z) {
  let car = 99, steps = 99, way = 99;
  const segsHere = grid.get(gk(Math.floor(x / G), Math.floor(z / G))) || [];
  for (const s of segsHere) {
    if (s.area) continue;
    const d = edgeGap(s, x, z);
    if (s.car && d < car) car = d;
    if (s.steps && d < steps) steps = d;
    if (!s.steps && d < way) way = d; // any rideable way corridor (footways, paths, linear pedestrian ways…)
  }
  return { car, steps, way };
}
/** Nearest street direction (radians, heading convention) within `range` m. */
function streetHeading(x, z, range = 30) {
  let best = null, bd = Infinity;
  const r = Math.ceil(range / G);
  const i0 = Math.floor(x / G), j0 = Math.floor(z / G);
  for (let a = i0 - r; a <= i0 + r; a++) for (let b = j0 - r; b <= j0 + r; b++) {
    for (const s of grid.get(gk(a, b)) || []) {
      if (s.steps || s.area) continue;
      // prefer real streets: footpaths count 6 m "further"
      const d = edgeGap(s, x, z) + (s.car ? 0 : 6);
      if (d < bd) { bd = d; best = s; }
    }
  }
  if (!best || bd > range) return { heading: 0, street: null, dist: Infinity };
  const h = Math.atan2(best.x1 - best.x0, -(best.z1 - best.z0));
  return { heading: h, street: best.name || best.kind, dist: bd, car: best.car };
}

// ------------------------------------------------------------------ checks
const tmp = {};
function groundOk(x, z) {
  if (x < CORE.xMin + 20 || x > CORE.xMax - 20 || z < CORE.zMin + 20 || z > CORE.zMax - 20) return null;
  const g = world.groundAt(x, z, Infinity, tmp);
  if (g.kind !== 'terrain') return null;
  if (world.insideSolid(x, z)) return null;
  return g.y;
}

function checkFootprint(dock) {
  const L = dockLayout(dock);
  for (const [x, z] of L.footprint(0, 0.5)) if (nearProp(x, z)) return null;
  const pts = L.footprint(0.4, 0.5);
  let yMin = Infinity, yMax = -Infinity;
  for (const [x, z] of pts) {
    const y = groundOk(x, z);
    if (y === null) return null;
    if (world.collide(x, z, 0.25, y, tmp).hit) return null;
    const c = clearance(x, z);
    if (c.car < 0.5 || c.steps < 1.0 || c.way < 0.3) return null;
    yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
  }
  const range = yMax - yMin;
  if (range > 1.3) return null;
  // no retaining wall in the footprint: neighbouring samples ≤ 0.45 m apart in height
  return { range };
}

/** Clear rideable distance from (x,z) along heading h (≤ max). */
function clearAhead(x, z, h, y0, max = 40) {
  const dx = Math.sin(h), dz = -Math.cos(h);
  const ray = world.raycast(x, z, dx, dz, max, y0);
  let lim = ray ? ray.dist - 0.8 : max;
  let py = y0;
  for (let s = 1; s <= lim; s += 1) {
    const px = x + dx * s, pz = z + dz * s;
    const y = groundOk(px, pz);
    if (y === null || Math.abs(y - py) > 0.45 || clearance(px, pz).steps < 0.3) return s - 1;
    py = y;
  }
  return Math.max(0, lim);
}

function checkSpawn(dock) { return findSpawn(dock, false); }

function wrap(a) { a %= 2 * Math.PI; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; }

function place(seed, capacity) {
  const cands = [];
  for (let dx = -45; dx <= 45; dx += 1) for (let dz = -45; dz <= 45; dz += 1) {
    const r = Math.hypot(dx, dz);
    if (r <= 45) cands.push([r, seed.x + dx, seed.z + dz]);
  }
  cands.sort((a, b) => a[0] - b[0]);
  let best = null;
  for (const [r, x, z] of cands) {
    if (best && r > best.score + 1) break;
    const st = streetHeading(x, z);
    for (const flip of [0, Math.PI]) {
      const dock = { x, z, heading: wrap(st.heading + flip), capacity };
      const fp = checkFootprint(dock);
      if (!fp) continue;
      const spawn = checkSpawn(dock);
      if (!spawn) continue;
      // score: distance from seed, prefer docks near a street, flat, long clear ride ahead
      const score = r + 0.6 * Math.max(0, st.dist - 5) + 3 * fp.range + spawn.score * 0.2;
      if (!best || score < best.score) best = { score, r, dock, spawn, street: st.street, range: fp.range };
    }
  }
  return best;
}

// ------------------------------------------------------------------ start dock
const segCircleHit = (x0, z0, x1, z1, c, pad) => {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((c.x - x0) * dx + (c.z - z0) * dz) / l2));
  return Math.hypot(x0 + dx * t - c.x, z0 + dz * t - c.z) < c.r + pad;
};
/** Distance to the first water (or Infinity within `max`) along heading h. */
function waterAhead(x, z, h, max = 60) {
  const dx = Math.sin(h), dz = -Math.cos(h);
  for (let s = 0; s <= max; s += 0.5) if (world.groundAt(x + dx * s, z + dz * s, Infinity, tmp).kind === 'water') return s;
  return Infinity;
}
/**
 * Spawn pose beside a dock: ≥ 25 m clear rideable run ahead that is flat or downhill, water ≥ 30 m
 * away (start dock: heading 150–200°, water ≥ 33 m), and a clean chase-camera line: nothing (trees,
 * props, buildings, the dock's own hardware) between the rider and a camera 7.5 m behind / 3 m up.
 */
function findSpawn(dock, isStart) {
  const L = dockLayout(dock);
  const circles = dockCircles(dock, isStart);
  const rack = L.footprint(0, 0.25); // posts row, parked bikes, kiosk
  const rackDist = (x, z) => { let m = Infinity; for (const [px, pz] of rack) m = Math.min(m, Math.hypot(px - x, pz - z)); return m; };
  const headings = [];
  if (isStart) {
    for (const [a, b] of START.headingRanges) for (let hd = a; hd <= b + 1e-6; hd += Math.PI / 72) headings.push([hd, 0]);
  } else {
    for (const base of [dock.heading, dock.heading + Math.PI]) for (const o of [0, 10, -10, 20, -20, 30, -30]) headings.push([base + (o * Math.PI) / 180, (Math.abs(o) * Math.PI) / 180]);
  }
  const need = isStart ? START.startAhead : START.clearAhead;
  let best = null;
  for (let u = -L.half - 5; u <= L.half + 3; u += 0.5) for (const n of [4.4, 5, 5.6, -2.9, -3.5, -4.1, 0]) {
    const [x, z] = L.at(u, n);
    if (L.distance(x, z) > RANGE - 0.8) continue;
    if (rackDist(x, z) < START.rackClear) continue;
    const y = groundOk(x, z);
    if (y === null || world.collide(x, z, 0.6, y, tmp).hit) continue;
    if (clearance(x, z).steps < 1) continue;
    for (const [hd, off] of headings) {
      const dx = Math.sin(hd), dz = -Math.cos(hd);
      const ahead = clearAhead(x, z, hd, y, need + 15);
      if (ahead < need) continue;
      const rise = hf.getHeight(x + dx * 20, z + dz * 20) - y; // flat or downhill start
      if (rise > 0.3) continue;
      let side = Infinity; // nearest water beside the line (start dock)
      if (isStart) {
        let wet = false;
        for (let t = 0; t <= need + START.waterSide && !wet; t += 1) for (let o = -START.waterSide; o <= START.waterSide; o += 2) {
          if (world.groundAt(x + dx * t - dz * o, z + dz * t + dx * o, Infinity, tmp).kind === 'water') { wet = true; break; }
        }
        if (wet) continue;
        for (const t of [10, 25, 40]) for (const sgn of [-1, 1]) for (let o = START.waterSide; o <= 40; o += 2) {
          if (world.groundAt(x + dx * t - dz * o * sgn, z + dz * t + dx * o * sgn, Infinity, tmp).kind === 'water') { side = Math.min(side, o); break; }
        }
        if (side > 40) continue; // the lake must be in the frame
      } else if (waterAhead(x, z, hd) < 30) continue;
      if (circles.some((c) => segCircleHit(x, z, x + dx * 30, z + dz * 30, c, 0.7))) continue;
      const bx = x - dx * START.camBack, bz = z - dz * START.camBack;
      if (world.raycast(x, z, -dx, -dz, START.camBack + 0.5, y)) continue;
      if (circles.some((c) => segCircleHit(x, z, bx, bz, c, START.camRackClear))) continue;
      if (rackDist(bx, bz) < START.camRackClear + 0.5) continue;
      if (world.insideSolid(bx, bz) || hf.getHeight(bx, bz) > y + START.camUp - 1) continue;
      if (isStart && (underCrown(bx, bz, 1.5) || underCrown(x, z, 0.5))) continue;
      const score = isStart
        ? side * 0.6 + Math.abs(n) * 0.3 + Math.max(0, need + 15 - ahead) * 0.2
        : off * 4 + Math.abs(Math.abs(n) - 4.4) * 0.4 + Math.abs(u) * 0.1 + Math.max(0, 40 - ahead) * 0.2 + Math.max(0, rise) * 4 + rise * 0.5;
      const prev = PREV_SPAWN[dock.id];
      const stay = prev ? Math.hypot(prev.x - x, prev.z - z) * 0.15 + Math.abs(wrap(prev.heading - hd)) * 2 : 0;
      const total = score + stay;
      if (!best || total < best.score) best = { x, z, heading: hd, clear: ahead, rise, side, score: total };
    }
  }
  return best;
}
function placeStart(seed, capacity) {
  let best = null;
  for (let dx = -30; dx <= 30; dx += 1) for (let dz = -30; dz <= 30; dz += 1) {
    const r = Math.hypot(dx, dz);
    if (r > 30) continue;
    const x = seed.x + dx, z = seed.z + dz;
    const st = streetHeading(x, z);
    for (const flip of [0, Math.PI]) {
      const dock = { x, z, heading: wrap(st.heading + flip), capacity };
      if (best && r * 0.5 > best.score) continue;
      const fp = checkFootprint(dock);
      if (!fp) continue;
      const spawn = findSpawn(dock, true);
      if (!spawn) continue;
      const score = r * 0.5 + spawn.score + 3 * fp.range;
      if (!best || score < best.score) best = { score, r, dock, spawn, street: st.street, range: fp.range };
    }
  }
  return best;
}

// ------------------------------------------------------------------ build
const { seeds: hist, files } = historySeeds();
const overture = overtureSeeds();
const seeds = [];
const near = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) < d;
const inCore = (s) => s.x > CORE.xMin + 30 && s.x < CORE.xMax - 30 && s.z > CORE.zMin + 30 && s.z < CORE.zMax - 30;
// 1) history (latest position wins for the same site), 2) overture leftovers, 3) squares
for (const s of [...hist].reverse()) {
  if (!inCore(s)) continue;
  const dup = seeds.find((o) => (s.id && o.id === s.id) || near(o, s, 40));
  if (dup) { dup.alsoSources = [...(dup.alsoSources || []), s.src]; continue; }
  seeds.push({ ...s });
}
for (const s of overture) {
  const dup = seeds.find((o) => near(o, s, 60));
  if (dup) { dup.alsoSources = [...(dup.alsoSources || []), s.src]; continue; }
  seeds.push({ ...s });
}
for (const s of SQUARES) {
  const dup = seeds.find((o) => near(o, s, MIN_SPACING));
  if (dup && s.id !== SPAWN_ID) {
    if (!dup.id) { dup.id = s.id; dup.name = s.name; }
    dup.alsoSources = [...(dup.alsoSources || []), s.src];
    continue;
  }
  seeds.push({ ...s });
}
// unnamed historical sites: name them after the nearest street
for (const s of seeds) {
  if (s.id) continue;
  const st = streetHeading(s.x, s.z, 60);
  const street = (st.street || 'Station').replace(/^(Rue|Avenue|Place|Chemin|Boulevard|Route|Quai) (du |de la |de l'|des |de |d')?/, '');
  s.name = street;
  s.id = street.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Keep-out corridors [x0, z0, x1, z1, width] for other layers (parked cars, props…):
 * the dock itself (posts + bikes + kiosk), the spawn run ahead, and the chase-camera line behind.
 */
function corridors(dock, sp, isStart) {
  const L = dockLayout(dock);
  const r1 = (v) => Math.round(v * 10) / 10;
  const dx = Math.sin(sp.heading), dz = -Math.cos(sp.heading);
  const ahead = isStart ? START.startAhead : START.clearAhead;
  const [ax, az] = L.at(L.terminalU - 0.6, 0.8), [bx, bz] = L.at(L.half + 0.6, 0.8);
  return [
    [ax, az, bx, bz, 4.2],                                                    // dock
    [sp.x, sp.z, sp.x + dx * ahead, sp.z + dz * ahead, 3.5],                  // ride-away run
    [sp.x, sp.z, sp.x - dx * (START.camBack + 1), sp.z - dz * (START.camBack + 1), 2.5], // chase camera
  ].map((c) => c.map(r1));
}

const docks = ONLY ? Object.values(PREV_DOCK).filter((d) => d.id !== ONLY) : [], rejected = [];
if (ONLY && !SQUARES.some((s) => s.id === ONLY)) throw new Error(`--only ${ONLY}: not in SQUARES`);
const PREV_CAPACITY = {};
try {
  for (const d of JSON.parse(readFileSync(`${ROOT}/public/data/docks/docks.json`, 'utf8')).docks) PREV_CAPACITY[d.id] = d.capacity;
} catch { /* first build */ }
let hash = 7;
for (const s of ONLY ? SQUARES.filter((q) => q.id === ONLY) : seeds) {
  hash = (hash * 31 + s.id.length * 17 + Math.round(s.x)) % 997;
  // keep capacities stable across rebuilds (layout, empty slots and colliders depend on them)
  const capacity = PREV_CAPACITY[s.id] ?? (s.history?.history?.capacity ? Math.min(12, Math.max(8, Math.round(s.history.history.capacity / 2)))
    : 8 + (Math.abs(hash) % 5)); // 8..12
  const site = SITES[s.id] && siteDock(SITES[s.id]);
  // --spawns-only: keep each dock where it is (if its footprint is still valid), re-pick only the spawn
  let p = null;
  const prev = PREV_DOCK[s.id];
  if (site) {
    const spawn = findSpawn(site, false);
    if (!spawn) throw new Error(`[docks] ${s.id}: nowhere to start beside its known place`);
    p = { dock: site, spawn, r: Math.hypot(site.x - s.x, site.z - s.z), range: checkSite(site).range, street: streetHeading(site.x, site.z).street };
  } else if (SPAWNS_ONLY && prev && !(Math.hypot(prev.x - s.x, prev.z - s.z) > s.within)) {      // within: a square that was laid out anew, the dock has to leave its old place
    const dock = { x: prev.x, z: prev.z, heading: prev.heading, capacity };
    const fp = checkFootprint(dock);
    const spawn = fp && findSpawn(dock, s.id === SPAWN_ID);
    if (spawn) p = { dock, spawn, r: Math.hypot(prev.x - s.x, prev.z - s.z), range: fp.range, street: prev.street };
    else console.warn(`[docks] ${s.id}: kept position no longer valid — full search`);
  }
  if (!p) p = s.id === SPAWN_ID ? placeStart(s, capacity) : place(s, capacity);
  if (!p) { rejected.push({ id: s.id, reason: 'no valid spot within 45 m', seed: [s.x, s.z] }); continue; }
  if (docks.some((d) => near(d, p.dock, MIN_SPACING * 0.6))) { rejected.push({ id: s.id, reason: 'too close to another dock' }); continue; }
  const y = hf.getHeight(p.dock.x, p.dock.z);
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, at = site ? r2 : r1;
  docks.push({
    id: s.id, name: s.name,
    x: at(p.dock.x), z: at(p.dock.z), y: r2(y), heading: r3(p.dock.heading),
    capacity: site?.capacity ?? capacity,
    ...(site ? { step: r3(site.step), slant: r3(site.slant), totem: site.totem.map(r2), painted: true } : {}),
    source: s.src,
    ...(s.alsoSources ? { alsoSources: s.alsoSources } : {}),
    street: p.street || null,
    spawn: { x: r1(p.spawn.x), z: r1(p.spawn.z), heading: r3(wrap(p.spawn.heading)) },
    clear: corridors(p.dock, p.spawn, s.id === SPAWN_ID),
    _diag: { moved: Math.round(p.r * 10) / 10, heightRange: Math.round(p.range * 100) / 100, clearAhead: Math.round(p.spawn.clear) },
  });
}

// Spawn dock first, then north → south (stable order for the HUD list)
docks.sort((a, b) => (a.id === SPAWN_ID ? -1 : b.id === SPAWN_ID ? 1 : a.z - b.z));
if (!docks.find((d) => d.id === SPAWN_ID)) throw new Error(`spawn dock ${SPAWN_ID} could not be placed`);

const out = {
  version: 1,
  spawnId: SPAWN_ID,
  attribution: '© OpenStreetMap contributors (ODbL) · Overture Maps Foundation',
  docks: docks.map(({ _diag, ...d }) => d),
};
mkdirSync(`${ROOT}/public/data/docks`, { recursive: true });
writeFileSync(`${ROOT}/public/data/docks/docks.json`, JSON.stringify(out, null, 1) + '\n');
if (!ONLY) mkdirSync(`${ROOT}/reports/docks`, { recursive: true });
if (!ONLY) writeFileSync(`${ROOT}/reports/docks/pipeline.json`, JSON.stringify({
  historyFiles: files, colliders: loaded, seeds: seeds.length, placed: docks.length,
  docks: docks.map((d) => ({ id: d.id, name: d.name, source: d.source, ...d._diag, street: d.street })), rejected,
}, null, 1));
console.log(`docks: ${docks.length} placed, ${rejected.length} rejected; history files: ${files.join(', ')}`);
for (const d of docks) if (d._diag) console.log(`  ${d.id.padEnd(16)} ${d.name.padEnd(16)} (${d.x}, ${d.z}) cap ${d.capacity} moved ${d._diag.moved} m  Δh ${d._diag.heightRange}  ahead ${d._diag.clearAhead} m  ${d.source}`);
for (const r of rejected) console.log(`  REJECTED ${r.id}: ${r.reason}`);

