// The street under the arch: asphalt from kerb to kerb, both pavements, the mouth of the Chemin du Treyblanc, kerbs and paint (w19). It goes into the
// geometry of the roads layer (roads/build.js), so it is the same surface as the street in front of it. Node- and worker-safe. Owner: underpass.
import earcut from 'earcut';
import { OFF, LV, COLORS, curbRun } from '../roads/build.js';
import { paintLine } from '../roads/markings.js';
import { at, WEST, EAST, KERB_WEST, KERB_EAST, KERB_LANE, PAINT, PAD, AVENUE } from './plan.js';
import { ASPHALT as WALK_ASPHALT } from '../roads/pavement.js';

const back = (P) => [...P].reverse();
export const ASPHALT = [...KERB_WEST, [12.1, 39.5], [20.8, 43.6], ...back(KERB_LANE), [51.4, 43.3], [51.4, 38.7], [48.9, 38.5], [34.5, 31.25], ...back(KERB_EAST), [36.5, 3.6], [24.8, 1.6], [5.5, -1.5]];
export const PAVEMENTS = [
  [...KERB_WEST, [9.5, 41], ...back(WEST.slice(0, -1)), [9, 0.92], [5.5, 0.9]],
  [...KERB_EAST, ...back(EAST), [41.1, 0.2], [37.7, 1.2]],
  [...KERB_LANE, [23.9, 45.2], [27, 44], [28.7, 40.2], [39.8, 41.8], [51, 44.5]]];

/** Rounds a kerb: points every ~0.8 m on a smooth line through P. */
export function smooth(P, step = 0.8) {
  const out = [];
  for (let k = 0; k + 1 < P.length; k++) {
    const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)], n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n, f = (c) => p1[c] + (t * (p2[c] - p0[c]) + t * t * (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) + t * t * t * (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c])) / 2;
      out.push([f(0), f(1)]);
    }
  }
  out.push(P[P.length - 1]);
  return out;
}

/** The part of a convex polygon on one side of a line of the grid */
const half = (P, c, v, up) => {
  const out = [];
  for (let k = 0; k < P.length; k++) {
    const p = P[k], q = P[(k + 1) % P.length], dp = up ? p[c] - v : v - p[c], dq = up ? q[c] - v : v - q[c];
    if (dp >= 0) out.push(p);
    if (dp * dq < 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
};

/** Lays a polygon [a, i] on the ground, cut along the 4 m squares its height is given on. */
function lay(geo, hf, P, level, colour = null, up = 0) {
  const nrm = { x: 0, y: 1, z: 0 }, made = new Map(), T = earcut(P.flat());
  const vertex = ([a, i]) => {
    const key = `${a.toFixed(3)},${i.toFixed(3)}`;
    if (!made.has(key)) { const [x, z] = at(a, i); hf.getNormal(x, z, nrm); made.set(key, geo.v(x, hf.getHeight(x, z) + OFF + level * LV + up, z, nrm.x, nrm.y, nrm.z, 0, 0, level, colour)); }
    return made.get(key);
  };
  for (let t = 0; t < T.length; t += 3) {
    const tri = [P[T[t]], P[T[t + 1]], P[T[t + 2]]], lo = (c) => Math.floor(Math.min(...tri.map((p) => p[c])) / 4), hi = (c) => Math.floor(Math.max(...tri.map((p) => p[c])) / 4);
    for (let u = lo(0); u <= hi(0); u++) for (let v = lo(1); v <= hi(1); v++) {
      const Q = half(half(half(half(tri, 0, u * 4, true), 0, u * 4 + 4, false), 1, v * 4, true), 1, v * 4 + 4, false);
      for (let k = 1; k + 1 < Q.length; k++) {
        const area = (Q[k][0] - Q[0][0]) * (Q[k + 1][1] - Q[0][1]) - (Q[k][1] - Q[0][1]) * (Q[k + 1][0] - Q[0][0]);
        if (Math.abs(area) > 1e-4) geo.up(vertex(Q[0]), vertex(Q[k]), vertex(Q[k + 1]));
      }
    }
  }
}

/** Kerb stones along a line [a, i]; the street lies on its right (side 1) or left (-1). → [x, z, …] */
function kerb(geo, hf, line, side) {
  const P = smooth(line).map((p) => at(...p)), samples = [];
  let t = 0;
  for (let k = 0; k < P.length; k++) {
    const p = P[Math.max(0, k - 1)], q = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l;
    if (k) t += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    samples.push({ x: P[k][0], z: P[k][1], tx, tz, ox: tz * side, oz: -tx * side, y: 0, t });
  }
  return curbRun(geo, hf, { side, samples }, 5, false);
}

/** Everything on the ground under the arch. `later(f)`: f(field) is called once the surfaces lie (paint). → kerb lines */
export function archGround(geos, hf, later) {
  for (const g of ['asphalt', 'sidewalk']) { geos[g].seed = 0.37; geos[g].hw = geos[g].lat = geos[g].off = geos[g].tag = 0; }
  const round = (P, K) => { const n = K.length; return [...smooth(K), ...P.slice(n)]; };
  const S = smooth, west = S(KERB_WEST), east = S(KERB_EAST), lane = S(KERB_LANE);
  lay(geos.asphalt, hf, [...west, [12.1, 39.5], [20.8, 43.6], ...back(lane), ...ASPHALT.slice(KERB_WEST.length + 2 + KERB_LANE.length, -3 - KERB_EAST.length), ...back(east), ...ASPHALT.slice(-3)], 4.3);
  geos.sidewalk.tag = WALK_ASPHALT;
  [KERB_WEST, KERB_EAST, KERB_LANE].forEach((K, k) => lay(geos.sidewalk, hf, round(PAVEMENTS[k], K), 3.4));
  geos.sidewalk.tag = 0;
  later((field) => {
    lay(geos.markings, field, PAD, 5, [0.33, 0.32, 0.29]);
    for (const [colour, width, dash, gap, ...P] of PAINT) paintLine(geos.markings, field, P.flatMap((p) => at(...p)), width, dash, gap, colour ? COLORS.yellow : COLORS.white);
  });
  return [[KERB_WEST, 1], [KERB_EAST, -1], [KERB_LANE, -1]].map(([K, side]) => ({ way: AVENUE, side, pts: kerb(geos.curb, hf, K, -side) }));
}
