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
  const check = createChecker(rules, obstacles, heightAt, (c) => {
    if (c.x < b.xMin + 10 || c.x > b.xMax - 10 || c.z < b.zMin + 10 || c.z > b.zMax - 10) return 'bounds';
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
