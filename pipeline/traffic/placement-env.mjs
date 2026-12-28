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
import { parseNetwork, TYPES, segRectDistance } from '../../src/world/traffic/format.js';
import { parseProps } from '../../src/world/props/format.js';
import { parseMask, parseHedges, densityAt } from '../../src/world/grass/format.js';
import { parseWires } from '../../src/world/traffic/wires.js';
import { buildRules, obstaclesFromWorld, createChecker } from '../../src/world/traffic/placement.js';
import { planCurbs, decodeAreas, wayStyle } from '../../src/world/roads/build.js';
import { pieces, edgeGap } from '../../src/world/roads/edges.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Paint nobody parks on (pipeline/roads/street_survey.json): the middle of the cycle lanes, the zigzags at the bus stops, the pedestrian strips. */
export function paintedKeepOut(survey, roads = null) {
  const out = [], byId = new Map((roads?.ways ?? []).map((w) => [w.id, w.pts]));
  // does a line run the way its street does? (drawn from either end: half of the strips lay on the wrong side of their line, in the road, w20u)
  const along1 = (way, x, z, dx, dz) => {
    const p = byId.get(way); let best = [Infinity, 1]; if (!p) return 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ux = p[i + 2] - p[i], uz = p[i + 3] - p[i + 1], f = Math.max(0, Math.min(1, ((x - p[i]) * ux + (z - p[i + 1]) * uz) / (ux * ux + uz * uz || 1))), d = Math.hypot(x - p[i] - ux * f, z - p[i + 1] - uz * f);
      if (d < best[0]) best = [d, ux * dx + uz * dz < 0 ? -1 : 1];
    }
    return best[1];
  };
  /** how far behind a line the edges of the parking bays along it lie, m */
  const behind = (xz, sg) => {
    const out = [];
    for (const [, , , wide, ...q] of survey.stalls ?? []) for (let k = 0; k < q.length; k += 3) for (let i = 0; i + 3 < xz.length; i += 2) {
      const dx = xz[i + 2] - xz[i], dz = xz[i + 3] - xz[i + 1], l = Math.hypot(dx, dz) || 1, x = q[k] - xz[i], z = q[k + 1] - xz[i + 1], s = (x * dx + z * dz) / l, t = ((z * dx - x * dz) / l) * sg, a = (q[k + 2] * Math.PI) / 180;
      if (s >= 0 && s <= l && t > 0 && t < 3 && Math.abs(Math.sin(a) * dx - Math.cos(a) * dz) / l > 0.95) out.push(t - wide / 2);
    }
    return out;
  };
  for (const [kind, , side, along, way, xz] of survey.lines) {
    if (kind !== 'cycle') continue;
    const pts = [], n = xz.length / 2, m = 2 * Math.max(0, (n >> 1) - 1);
    const sg = side * (along1(way, (xz[m] + xz[m + 2]) / 2, (xz[m + 1] + xz[m + 3]) / 2, xz[m + 2] - xz[m], xz[m + 3] - xz[m + 1]) || along);      // (the lane lies 1.5 m wide on this side of its line)
    const gaps = behind(xz, sg).sort((p, q) => p - q), half = gaps.length > 2 ? Math.min(1.5, Math.max(0.9, gaps[gaps.length >> 1])) / 2 : 0.75;      // (narrower where the measured parking bays begin sooner)
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = xz[2 * b] - xz[2 * a], dz = xz[2 * b + 1] - xz[2 * a + 1], l = Math.hypot(dx, dz) || 1;
      pts.push(xz[2 * i] - (dz / l) * half * sg, xz[2 * i + 1] + (dx / l) * half * sg);
    }
    out.push({ pts, clear: 0.45 });
  }
  for (const [, ...pts] of survey.zigzags) out.push({ pts, clear: 0.1 });
  for (const [, , pts] of survey.foot) out.push({ pts, clear: 0.1 });
  return out;
}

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
  const survey = readJSON('pipeline/roads/street_survey.json');
  const rules = buildRules({ net, roads, docks, poles, graph: buildGraph(roads, {}), props, hedges, painted: paintedKeepOut(survey, roads) });
  const heightAt = (x, z) => heightfield.getHeight(x, z);
  const lake = heightfield.lakeLevel ?? 372.13;
  const b = CONFIG.bounds;
  const across = baysAstride(survey, roads), astride = (c) => c.bay && across.some((p) => Math.hypot(p[0] - c.x, p[1] - c.z) < 1.2);
  // bays that lie on a steeper slope in reality (`steep` of the street survey, off the laser): as steep as measured there, and 2 % for the 2 m grid of the ground
  const slopeOf = (c) => { const q = (survey.steep ?? []).find((p) => Math.hypot(p[0] - c.x, p[1] - c.z) < 1.2); return q ? { cross: Math.max(BAY_SURFACE.cross, q[2] / 100 + 0.02), along: Math.max(BAY_SURFACE.along, q[3] / 100 + 0.02) } : {}; };
  const lim = slack ? { cross: 0.06, along: 0.15, clear: 0.25, grass: 0.3 } : {};
  // kerbs (the roads layer's curb lines, from the same plan) and OSM lawns / parking areas
  const areasBuf = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/roads/areas.bin.gz')));
  const areas = decodeAreas(areasBuf.buffer.slice(areasBuf.byteOffset, areasBuf.byteOffset + areasBuf.byteLength));
  const render = readJSON('public/data/roads/render.json');
  const hints = { inSquare: new Set(render.inSquare || []), inSlabs: new Set(render.inSlabs || []), inArea: new Set(render.inArea || []), lift: new Set(render.lift || []) };
  const curbs = await planCurbs(roads, hints, areas);
  const kerb = kerbIndex(curbs);
  const pavedLot = triIndex([areas.asphalt, areas.gravel]);
  const onRoad = roadRibbons(roads, hints);
  const lcPath = path.join(ROOT, 'pipeline/traffic/data/landcover.json'); // committed: the validator test needs it in CI
  const land = fs.existsSync(lcPath) ? polyIndex(JSON.parse(fs.readFileSync(lcPath, 'utf8'))) : null;
  const check = createChecker(rules, obstacles, heightAt, (c) => {
    if (c.x < b.xMin + 10 || c.x > b.xMax - 10 || c.z < b.zMin + 10 || c.z > b.zMax - 10) return 'bounds';
    const inPark = c.bay || (land ? land.inParking(c.x, c.z) : false);          // (bay: a painted one of the street survey)
    // across a kerb only where the bay is painted across it (`astride` of the street survey); wholly behind one only in an OSM parking area (the layer draws its bay: needsBay)
    const k = c.bay ? null : kerbHit(c, kerb);
    if (c.bay ? !astride(c) && wheelsHit(c, kerb) : (k === 'straddle' || (k === 'behind' && !inPark))) return 'kerb';
    if (!inPark && offAsphalt(c, onRoad, pavedLot) > (slack ? 0.25 : 0.15)) return 'pavement';
    if (land && !inPark && lawnFraction(c, land) > (slack ? 0.3 : 0.2)) return 'lawn';
    return surfaceCheck(c, heightAt, mask, lake, c.bay ? { ...lim, ...BAY_SURFACE, ...slopeOf(c) } : lim);
  });
  /** a parked car off the drawn asphalt (in an OSM parking area): the traffic layer paves a bay under it */
  const needsBay = (c) => !c.bay && offAsphalt(c, onRoad, pavedLot) > 0.05;
  return { net, roads, docks, poles, props, heightfield, rules, obstacles, check, layers, needsBay };
}

const KERB = 0.13, TYRE = 0.09;      // height of a kerb stone (roads/build.js CURB_H); half a tyre
export const MAX_CROSS_SLOPE = 0.04, MAX_ALONG_SLOPE = 0.12, MAX_GRASS = 0.2, BODY_CLEAR = 0.1;
/** A car in a painted, measured bay stands as steep as the bay is (many are, in this city); no wheel may hang or sink by more than `warp` m. */
export const BAY_SURFACE = { cross: 0.1, along: 0.18, warp: 0.05 };

/**
 * Surface under a parked car: paved (≤ 20 % of the footprint on the grass layer's lawn mask), level enough across
 * the car (≤ 4 %) and along it (≤ 12 %; QA oldtown-w11-16), and no ground bump reaching the body between the wheels (the layer seats
 * the car on its four wheel contacts). Returns a reason or null.
 */
export function surfaceCheck(c, heightAt, mask, lake, { cross = MAX_CROSS_SLOPE, along = MAX_ALONG_SLOPE, clear = BODY_CLEAR, grass: maxGrass = MAX_GRASS, warp = Infinity } = {}) {
  const T = TYPES[c.type] ?? TYPES[0];
  const dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx;
  const at = (f, r) => heightAt(c.x + dx * f + rx * r, c.z + dz * f + rz * r);
  const fl = at(T.WB / 2, -T.T / 2), fr = at(T.WB / 2, T.T / 2), rl = at(-T.WB / 2, -T.T / 2), rr = at(-T.WB / 2, T.T / 2);
  if (Math.min(fl, fr, rl, rr) < lake + 0.15) return 'water';
  if (Math.abs((fl + rl) - (fr + rr)) / 2 / T.T > cross) return 'slope';
  if (Math.abs((fl + fr) - (rl + rr)) / 2 / T.WB > along) return 'slope';
  if (Math.abs((fl + rr) - (fr + rl)) / 4 > warp) return 'slope';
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

/** The bays painted across the kerb, [x, z, m their middle lies behind the kerb, along the street?]: the cars there stand with two wheels on the pavement (w20: `astride` of the street survey,
 * [way, side 1 right / -1 left, from, to in dm]) or with all four (w20u: a middle 1 m behind the kerb or more) */
export function baysAstride(survey, roads) {
  const out = [];
  for (const [way, side, from, to] of survey.astride || []) {
    const W = roads.ways.find((w) => w.id === way) ?? {}, P = W.pts || [];
    for (const [w, , , , ...q] of survey.stalls) if (w === way) for (let k = 0; k < q.length; k += 3) {
      let best = [Infinity, 0, 0, 0], s = 0; const a = (q[k + 2] * Math.PI) / 180;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const dx = P[i + 2] - P[i], dz = P[i + 3] - P[i + 1], L = Math.hypot(dx, dz), f = Math.min(L, Math.max(0, ((q[k] - P[i]) * dx + (q[k + 1] - P[i + 1]) * dz) / L)), d = Math.hypot(q[k] - P[i] - (dx * f) / L, q[k + 1] - P[i + 1] - (dz * f) / L);
        if (d < best[0]) best = [d, s + f, (q[k + 1] - P[i + 1]) * dx - (q[k] - P[i]) * dz, Math.abs(Math.sin(a) * dx - Math.cos(a) * dz) / L]; s += L;
      }
      if (best[1] >= from / 10 && best[1] <= to / 10 && best[2] * side > 0) {
        const e = W.e, at = best[1] * 10, j = side > 0 ? 2 : 1; let i = 0; while (e && i + 9 < e.length && e[i + 5] < at) i += 5;
        const f = e && i + 5 < e.length ? Math.min(1, Math.max(0, (at - e[i]) / (e[i + 5] - e[i] || 1))) : 0, kerb = e ? (e[i + j] + (i + 5 < e.length ? f * (e[i + 5 + j] - e[i + j]) : 0)) / 100 : W.width / 2;
        out.push([q[k], q[k + 1], best[0] - kerb, best[3] > 0.95]);
      }
    }
  }
  return out;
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
  // corners and mid-sides: the kerb segments (~2 m) are shorter than the car, each point is tested on its own
  const pts = [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [0, hw], [0, -hw], [0, 0]].map(([f, r]) => [c.x + dx * f + rx * r, c.z + dz * f + rz * r]);
  const seen = new Set();
  let lo = Infinity, hi = -Infinity;
  for (let i = Math.floor((c.x - 8) / 8); i <= Math.floor((c.x + 8) / 8); i++) for (let j = Math.floor((c.z - 8) / 8); j <= Math.floor((c.z + 8) / 8); j++) {
    for (const s of grid.get(key(i, j)) || []) {
      if (seen.has(s)) continue; seen.add(s);
      const [ax, az, bx, bz, ox, oz] = s, L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L;
      let near = false, a = Infinity, b = -Infinity;
      for (const [x, z] of pts) {
        const along = (x - ax) * tx + (z - az) * tz;
        if (along < -0.05 || along > L + 0.05) continue;
        const out = (x - ax) * ox + (z - az) * oz;
        if (out > -0.15 && out < 6) near = true;
        a = Math.min(a, out); b = Math.max(b, out);
      }
      if (near) { lo = Math.min(lo, a); hi = Math.max(hi, b); }
    }
  }
  if (hi === -Infinity) return null;
  return lo > 0.15 ? 'behind' : 'straddle';
}

/**
 * Does a kerb run through or between the wheels of a car in a painted bay? Its nose may hang over the pavement, its side stands at the kerb: bays are painted up to it, 4.2 m long
 * where one drives in forwards, 1.8 m wide along a street (w20). Wheels wholly behind a kerb (a yard, a car park the kerb runs round) are no matter.
 */
export function wheelsHit(c, { grid, key }) {
  const T = TYPES[c.type] ?? TYPES[0], mid = T.L / 2 - T.FO - T.WB / 2, x = c.x + Math.sin(c.heading) * mid, z = c.z - Math.cos(c.heading) * mid;
  const hl = T.WB / 2 + Math.sqrt(T.R * T.R - (T.R - KERB) ** 2), hw = T.T / 2 + TYRE;       // (as far as a wheel reaches where it touches a stone as high as a kerb)
  for (let i = Math.floor((c.x - 8) / 8); i <= Math.floor((c.x + 8) / 8); i++) for (let j = Math.floor((c.z - 8) / 8); j <= Math.floor((c.z + 8) / 8); j++)
    for (const [ax, az, bx, bz] of grid.get(key(i, j)) || []) if (segRectDistance(ax, az, bx, bz, x, z, c.heading, hl - 0.02, hw - 0.02) < 1e-6) return true;
  return false;
}

/** point-in-triangle index over decoded roads areas groups ({ xz: int16 ×20, idx }) */
export function triIndex(groups) {
  const grid = new Map(), C = 16;
  const tris = [];
  for (const g of groups) {
    if (!g) continue;
    for (let t = 0; t + 2 < g.idx.length; t += 3) {
      const v = [g.idx[t], g.idx[t + 1], g.idx[t + 2]].map((k) => [g.xz[2 * k] / 20, g.xz[2 * k + 1] / 20]);
      const id = tris.push(v) - 1;
      const x0 = Math.min(v[0][0], v[1][0], v[2][0]), x1 = Math.max(v[0][0], v[1][0], v[2][0]);
      const z0 = Math.min(v[0][1], v[1][1], v[2][1]), z1 = Math.max(v[0][1], v[1][1], v[2][1]);
      for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
        const k = i * 100003 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(id);
      }
    }
  }
  return (x, z) => {
    for (const id of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) || []) {
      const [a, b, c] = tris[id];
      const d1 = (x - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (z - b[1]);
      const d2 = (x - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (z - c[1]);
      const d3 = (x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1]);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
    }
    return false;
  };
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

/** carriageway ribbons the roads layer draws as asphalt (motor ways: from kerb to kerb), 8 m grid */
export function roadRibbons(roads, hints) {
  const grid = new Map(), C = 8;
  const MOTOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service',
    'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'busway', 'road']);
  for (const w of roads.ways) {
    if (!MOTOR.has(w.kind) || w.tunnel) continue;
    const st = wayStyle(w, hints);
    if (!st || st.type !== 'ribbon') continue;
    for (const p of pieces(w)) {
      const { x0, z0, x1, z1, half } = p;
      for (let a = Math.floor((Math.min(x0, x1) - half) / C); a <= Math.floor((Math.max(x0, x1) + half) / C); a++)
        for (let b = Math.floor((Math.min(z0, z1) - half) / C); b <= Math.floor((Math.max(z0, z1) + half) / C); b++) {
          const k = a * 100003 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p);
        }
    }
  }
  return (x, z) => {
    for (const p of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) || []) if (edgeGap(p, x, z) <= 0.1) return true;
    return false;
  };
}

/**
 * share of the car's footprint (5 × 3 samples) off the asphalt the roads layer draws (carriageway ribbons, paved
 * lots): a car up on a pavement / verge with no kerb plan behind it (QA gare-w11-12, Rue Beau-Séjour)
 */
export function offAsphalt(c, onRoad, pavedLot) {
  const T = TYPES[c.type] ?? TYPES[0];
  const dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx;
  let n = 0, off = 0;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const f = (i / 4 - 0.5) * (T.L - 0.2), r = (j / 2 - 0.5) * (T.W - 0.2);
    const x = c.x + dx * f + rx * r, z = c.z + dz * f + rz * r;
    n++;
    if (!onRoad(x, z) && !pavedLot(x, z)) off++;
  }
  return off / n;
}
