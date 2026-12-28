// The Place de l'Europe round the terminus (w19): what is paved with small pale stones, the planted beds behind their fences of split chestnut, benches,
// covers. Frame of terminus-plan.js (a west along the tracks, b north across them). The lines of the fences come from photographs of December 2026, good
// to about half a metre; the backs of the beds and the reach of the paving to the east are a guess (building site then). Node-safe. Owner: europe.
import { on, off, SHELTER, BUFFER, TRACK } from './terminus-plan.js';

/** Paved: convex pieces side by side, none under the platforms */
export const PAVED = [
  [[-22, -5.6], [-20.3, -6.8], [-11, -13.2], [-11, 8], [-22, 8]],
  [[-11, -10.5], [-11, -13.2], [-2.8, -18.8], [6.5, -25.15], [15.6, -15.7], [15.8, -14.5], [15.8, -10.5]],
  [[-2.8, -18.8], [-7.5, -25.4], [0.9, -31.3], [6.5, -25.15]],
  [[15.8, -10.5], [15.8, -14.5], [20, -11.7], [22.28, -10.5]],
  [[27, -11.1], [21.7, -18], [25.3, -22], [28.9, -16.9]],
  [[25.7, -10.5], [27, -11.1], [28.9, -16.9], [33.2, -12.3], [33.2, -10.5]],
  [[33.2, -10.5], [33.2, -12.3], [37.6, -11.5], [37.6, -10.5]],
  [[37.6, -10.5], [37.6, -11.5], [44.7, -15.7], [45.6, -15.7], [45.6, -10.5]],
];
/** Beds: soil (convex), fence (open line), shrubs [a, b, height, brown?], young trees [a, b, height] */
export const BEDS = [
  { soil: [[15.8, -14.5], [20, -11.7], [23.8, -9.7], [27, -11.1], [21.7, -18]], fence: [[15.8, -14.5], [20, -11.7], [23.8, -9.7], [27, -11.1], [24.4, -14.5], [21.9, -17.7]],
    shrubs: [[19, -13.4, 0.9, 0], [20.6, -12.8, 1.2, 0], [21.6, -14.6, 0.8, 1], [22.6, -11.6, 1.1, 0], [23.4, -13.2, 1.4, 1], [24.6, -11.2, 0.9, 0], [25.6, -12, 1.2, 0], [21, -16.2, 1, 0], [22.6, -15.6, 1.2, 0]], trees: [[22, -13.4, 3.6], [24.8, -12.4, 3.1]] },
  { soil: [[28.9, -16.9], [33.2, -12.3], [37.6, -11.5], [44.7, -15.7], [44, -17.2], [29.2, -17.2]], fence: [[25.3, -22], [28.9, -16.9], [33.2, -12.3], [37.6, -11.5], [44.7, -15.7], [44, -17.2]],
    shrubs: [[31, -16, 1.1, 0], [32.4, -14.4, 0.9, 0], [33.6, -15.8, 1.3, 1], [34.8, -13.2, 1.2, 0], [36, -15.2, 0.9, 0], [37.2, -13, 1.4, 1], [38.4, -14.6, 1.1, 0], [39.8, -13.8, 0.9, 0], [41, -15.4, 1.2, 0], [42.4, -15.6, 1, 0], [43.4, -16.4, 1.2, 1]], trees: [[32.8, -16.2, 3.4], [37.6, -14.9, 3.8], [41.4, -14.6, 3.2]] },
];
export const FENCE = 0.95;
/** Benches: [a0, a1, b of the back, +1: one sits looking north] */
export const BENCHES = [[38.6, 40.2, -11.2, 1]];
export const BIN = [25.6, -9.3], LAMP = [28.4, -12.4];
/** Round covers in the paving */
export const COVERS = [[1.5, -12.4], [4.8, -13.6], [8.6, -11.6], [-13.5, -4], [-14.6, 2.6]];

const within = (P, a, b) => { let pos = false, neg = false; P.forEach((p, i) => { const q = P[(i + 1) % P.length], d = (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]); if (d > 1e-9) pos = true; else if (d < -1e-9) neg = true; }); return !(pos && neg); };
export const inBed = (x, z) => { const [a, b] = off(x, z); return BEDS.some((q) => within(q.soil, a, b)); };
export const isPaved = (x, z) => { const [a, b] = off(x, z); return PAVED.some((q) => within(q, a, b)); };

const cross = (p, q, r, s) => { const d = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]); return d(p, q, r) * d(p, q, s) < 0 && d(r, s, p) * d(r, s, q) < 0; };
const ringOf = ({ a0, a1, b0, b1 }) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1], [a0, b0]];
const BARS = [...BEDS.map((q) => q.fence), ringOf(SHELTER.wall), ringOf(SHELTER.bench), ...[-1, 1].map((m) => ringOf({ a0: BUFFER.a0, a1: BUFFER.a1, b0: m * TRACK - BUFFER.half, b1: m * TRACK + BUFFER.half }))];
/** Does the straight line from (ax, az) to (bx, bz) on the ground run into a bed or what stands before the trams? For whoever walks along older lines. */
export function shut(ax, az, bx, bz) {
  if (Math.min(Math.hypot(ax + 262, az + 742), Math.hypot(bx + 262, bz + 742)) > 60) return false;
  const p = off(ax, az), q = off(bx, bz); return inBed(ax, az) || inBed(bx, bz) || BARS.some((L) => L.some((v, i) => i > 0 && cross(p, q, L[i - 1], v)));
}
/** The mapped path 864114853 ends in a bed since the square was laid anew: it ends before it */
export const beforeBeds = (w) => (w.id !== 864114853 ? w : { ...w, pts: w.pts.slice(0, 6), nodes: w.nodes.slice(0, 3) });

/** Pieces of a convex polygon ([[x, z], …]) on the two triangles of every cell of the terrain: → [[x, z, y], …] each. Where the ground steps (a wall) none. */
export function drape(hf, ring) {
  const { x0, z0, res } = hf, out = [], xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  const area = ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), way = Math.sign(area);
  const clip = (P) => { for (let i = 0; i < ring.length && P.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], d = (p) => way * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), Q = []; P.forEach((p, k) => { const q = P[(k + 1) % P.length], u = d(p), v = d(q); if (u >= 0) Q.push(p); if (u * v < 0) Q.push([p[0] + ((q[0] - p[0]) * u) / (u - v), p[1] + ((q[1] - p[1]) * u) / (u - v)]); }); P = Q; } return P; };
  for (let i = Math.floor((Math.min(...xs) - x0) / res); i <= (Math.max(...xs) - x0) / res; i++) for (let j = Math.floor((Math.min(...zs) - z0) / res); j <= (Math.max(...zs) - z0) / res; j++) {
    const X = x0 + i * res, Z = z0 + j * res, B = [X + res, Z], C = [X, Z + res];   // (the terrain is cut from B to C)
    for (const T of [[[X, Z], B, C], [[X + res, Z + res], C, B]]) {
      const P = clip(T); if (P.length < 3) continue;
      const mx = P.reduce((s, p) => s + p[0], 0) / P.length, mz = P.reduce((s, p) => s + p[1], 0) / P.length, Q = P.map((p) => [p[0], p[1], hf.getHeight(p[0] + (mx - p[0]) * 0.01, p[1] + (mz - p[1]) * 0.01)]), ys = Q.map((p) => p[2]);
      if (Math.max(...ys) - Math.min(...ys) < 0.7) out.push(Q);
    }
  }
  return out;
}
export const world = (P) => P.map(([a, b]) => on(a, b));
