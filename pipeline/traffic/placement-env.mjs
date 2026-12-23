// Everything the parked-car validator checks against, loaded from the shipped data (Node only):
// rules from the traffic network, roads, docks, poles and the robot graph; solid colliders of every other
// layer; the heightfield. Used by validate.mjs and test/traffic-placement.test.js.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../../src/robot/graph.js';
import { CONFIG } from '../../src/core/config.js';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld } from '../../src/physics/collision.js';
import { COLLIDERS } from '../../src/world/layers.js';
import { parseNetwork, TYPES } from '../../src/world/traffic/format.js';
import { parseProps } from '../../src/world/props/format.js';
import { parseMask, parseHedges, densityAt } from '../../src/world/grass/format.js';
import { parseWires } from '../../src/world/traffic/wires.js';
import { buildRules, obstaclesFromWorld, createChecker } from '../../src/world/traffic/placement.js';
import { planCurbs, decodeAreas } from '../../src/world/roads/build.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

// slack: the tests check the shipped data with a little tolerance on the terrain rules (other layers' pipelines
// re-condition the heightfield between traffic pipeline runs: a car validated at 5.9 % may read 6.1 % later)
export async function loadPlacementEnv({ obstacles: withObstacles = true, slack = false } = {}) {
  const roads = readJSON('public/data/roads/roads.json');
  const net = parseNetwork(readJSON('public/data/traffic/network.json'));
  const docks = readJSON('public/data/docks/docks.json');
  const wiresPath = path.join(ROOT, 'public/data/traffic/wires.json');
  const poles = fs.existsSync(wiresPath) ? parseWires(JSON.parse(fs.readFileSync(wiresPath, 'utf8'))).poles : [];
  const heightfield = await Heightfield.load();
  const layers = {};
  let obstacles = null;
  if (withObstacles) {
    // solid colliders of every layer except traffic itself
    const world = new CollisionWorld(heightfield);
    for (const entry of COLLIDERS) {
      if (entry.name === 'traffic') continue;
      try {
        const mod = await entry.load();
        await mod.registerColliders(world, { assets, heightfield, config: CONFIG });
        layers[entry.name] = 'ok';
      } catch (err) { layers[entry.name] = String(err?.message || err).slice(0, 120); }
    }
    obstacles = obstaclesFromWorld(world);
  }
  const props = parseProps(readJSON('public/data/props/props.json'));
  const gmeta = readJSON('public/data/grass/meta.json');
  const gz = (f) => zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/grass', f)));
  const mask = parseMask(gz(gmeta.mask), gmeta);
  const hedges = parseHedges(gz(gmeta.hedges));
  const rules = buildRules({ net, roads, docks, poles, graph: buildGraph(roads, {}), props, hedges });
  const heightAt = (x, z) => heightfield.getHeight(x, z);
  const lake = heightfield.lakeLevel ?? 372.13;
  const b = CONFIG.bounds;
  const lim = slack ? { cross: 0.09, along: 0.2, clear: 0.25, grass: 0.3 } : {};
  // kerbs (the roads layer's curb lines, from the same plan) and OSM lawns / parking areas
  const areasBuf = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/roads/areas.bin.gz')));
  const areas = decodeAreas(areasBuf.buffer.slice(areasBuf.byteOffset, areasBuf.byteOffset + areasBuf.byteLength));
  const render = readJSON('public/data/roads/render.json');
  const hints = { inSquare: new Set(render.inSquare || []), inSlabs: new Set(render.inSlabs || []), inArea: new Set(render.inArea || []), lift: new Set(render.lift || []) };
  const curbs = await planCurbs(roads, hints, areas);
  const kerb = kerbIndex(curbs);
  const lcPath = path.join(ROOT, 'pipeline/traffic/data/landcover.json'); // committed: the validator test needs it in CI
  const land = fs.existsSync(lcPath) ? polyIndex(JSON.parse(fs.readFileSync(lcPath, 'utf8'))) : null;
  const check = createChecker(rules, obstacles, heightAt, (c) => {
    if (c.x < b.xMin + 10 || c.x > b.xMax - 10 || c.z < b.zMin + 10 || c.z > b.zMax - 10) return 'bounds';
    const inPark = land ? land.inParking(c.x, c.z) : false;
    if (!inPark && kerbHit(c, kerb)) return 'kerb';
    if (land && !inPark && lawnFraction(c, land) > (slack ? 0.3 : 0.2)) return 'lawn';
    return surfaceCheck(c, heightAt, mask, lake, lim);
  });
  return { net, roads, docks, poles, props, heightfield, rules, obstacles, check, layers };
}

export const MAX_CROSS_SLOPE = 0.06, MAX_ALONG_SLOPE = 0.16, MAX_GRASS = 0.2, BODY_CLEAR = 0.1;

/**
 * Surface under a parked car: paved (≤ 20 % of the footprint on the grass layer's lawn mask), level enough across
 * the car (≤ 6 %) and along it (≤ 16 %), and no ground bump reaching the body between the wheels (the layer seats
 * the car on its four wheel contacts). Returns a reason or null.
 */
export function surfaceCheck(c, heightAt, mask, lake, { cross = MAX_CROSS_SLOPE, along = MAX_ALONG_SLOPE, clear = BODY_CLEAR, grass: maxGrass = MAX_GRASS } = {}) {
  const T = TYPES[c.type] ?? TYPES[0];
  const dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx;
  const at = (f, r) => heightAt(c.x + dx * f + rx * r, c.z + dz * f + rz * r);
  const fl = at(T.WB / 2, -T.T / 2), fr = at(T.WB / 2, T.T / 2), rl = at(-T.WB / 2, -T.T / 2), rr = at(-T.WB / 2, T.T / 2);
  if (Math.min(fl, fr, rl, rr) < lake + 0.15) return 'water';
  if (Math.abs((fl + rl) - (fr + rr)) / 2 / T.T > cross) return 'slope';
  if (Math.abs((fl + fr) - (rl + rr)) / 2 / T.WB > along) return 'slope';
  let grass = 0, n = 0;
  const hl = T.L / 2, hw = T.W / 2;
  for (let i = 0; i <= 6; i++) {
    for (let j = 0; j <= 2; j++) {
      const f = -hl + 0.1 + ((2 * hl - 0.2) * i) / 6, r = -hw + 0.1 + ((2 * hw - 0.2) * j) / 2;
      n++;
      if (mask && densityAt(mask, c.x + dx * f + rx * r, c.z + dz * f + rz * r) >= 0.3) grass++;
      // body plane through the wheel contacts (bilinear), the sills sit ~0.15 m above it
      const u = Math.max(0, Math.min(1, (f + T.WB / 2) / T.WB)), v = Math.max(0, Math.min(1, (r + T.T / 2) / T.T));
      const plane = (rl * (1 - v) + rr * v) * (1 - u) + (fl * (1 - v) + fr * v) * u;
      const slopeAlong = ((fl + fr) - (rl + rr)) / 2 / T.WB;
      const ext = f > T.WB / 2 ? (f - T.WB / 2) * slopeAlong : f < -T.WB / 2 ? (f + T.WB / 2) * slopeAlong : 0; // overhangs
      if (at(f, r) - (plane + ext) > clear) return 'ground';
    }
  }
  if (grass / n > maxGrass) return 'grass';
  return null;
}

/** curb segments (consecutive samples of planCurbs runs) in an 8 m grid: [ax, az, bx, bz, ox, oz] */
export function kerbIndex(plan) {
  const grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const { runs } of plan.values()) for (const r of runs) {
    for (let k = 0; k + 1 < r.samples.length; k++) {
      const a = r.samples[k], q = r.samples[k + 1];
      const seg = [a.x, a.z, q.x, q.z, (a.ox + q.ox) / 2, (a.oz + q.oz) / 2];
      for (let i = Math.floor(Math.min(a.x, q.x) / 8); i <= Math.floor(Math.max(a.x, q.x) / 8); i++)
        for (let j = Math.floor(Math.min(a.z, q.z) / 8); j <= Math.floor(Math.max(a.z, q.z) / 8); j++) {
          const kk = key(i, j); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(seg);
        }
    }
  }
  return { grid, key };
}

/**
 * A parked car is on the carriageway side of every kerb near it, 0.15 m clear of the kerb line (no wheels up on
 * the kerb, no car on the pavement behind it: QA ouchy-w10-06, oldtown-w10-14). Checked where the car's centre
 * lies along the kerb segment and within 6 m of it.
 */
export function kerbHit(c, { grid, key }) {
  const T = TYPES[c.type] ?? TYPES[0];
  const dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx, hl = T.L / 2, hw = T.W / 2;
  const corners = [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]].map(([f, r]) => [c.x + dx * f + rx * r, c.z + dz * f + rz * r]);
  const seen = new Set();
  for (let i = Math.floor((c.x - 8) / 8); i <= Math.floor((c.x + 8) / 8); i++) for (let j = Math.floor((c.z - 8) / 8); j <= Math.floor((c.z + 8) / 8); j++) {
    for (const s of grid.get(key(i, j)) || []) {
      if (seen.has(s)) continue; seen.add(s);
      const [ax, az, bx, bz, ox, oz] = s, L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L;
      const ca = (c.x - ax) * tx + (c.z - az) * tz, cd = (c.x - ax) * ox + (c.z - az) * oz;
      if (ca < -1 || ca > L + 1 || cd > 6 || cd < -(hw + hl + 0.5)) continue;
      for (const [x, z] of corners) {
        const along = (x - ax) * tx + (z - az) * tz;
        if (along < -0.3 || along > L + 0.3) continue;
        if ((x - ax) * ox + (z - az) * oz > -0.15) return true;
      }
    }
  }
  return false;
}

/** point-in-polygon index over landcover.json lawn / parking rings */
export function polyIndex(lc) {
  const mk = (rings) => {
    const grid = new Map();
    for (const r of rings) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
      const it = { r, x0, z0, x1, z1 };
      for (let i = Math.floor(x0 / 32); i <= Math.floor(x1 / 32); i++) for (let j = Math.floor(z0 / 32); j <= Math.floor(z1 / 32); j++) {
        const k = i * 100003 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(it);
      }
    }
    return (x, z) => {
      for (const it of grid.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)) || []) {
        if (x < it.x0 || x > it.x1 || z < it.z0 || z > it.z1) continue;
        const r = it.r; let inside = false;
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
        }
        if (inside) return true;
      }
      return false;
    };
  };
  return { inLawn: mk(lc.lawn || []), inParking: mk(lc.parking || []) };
}

/** share of the car's footprint (5 × 3 samples) on an OSM lawn / park outside parking areas */
export function lawnFraction(c, land) {
  const T = TYPES[c.type] ?? TYPES[0];
  const dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx;
  let n = 0, g = 0;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const f = (i / 4 - 0.5) * (T.L - 0.3), r = (j / 2 - 0.5) * (T.W - 0.3);
    const x = c.x + dx * f + rx * r, z = c.z + dz * f + rz * r;
    n++;
    if (land.inLawn(x, z) && !land.inParking(x, z)) g++;
  }
  return g / n;
}
