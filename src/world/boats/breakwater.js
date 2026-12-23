// Rubble-mound breakwater west of the Jetée d'Osches: limestone riprap boulders over the DTM island and a
// green/white harbour light on the end at the harbour entrance (boats.json `breakwater`, pipeline/boats/build.mjs).
// Node-safe geometry in world x/z, y relative to the lake; merged into the pontoon mesh (no extra draw call).
// Boulders: jittered icosahedra, flat-shaded (angular quarry stone), set 25 % of their height into the ground.
// Owner: boats agent.
import { createBuilder, PART } from './builder.js';
import { BITS } from './format.js';

const T = (1 + Math.sqrt(5)) / 2;
const ICO_V = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]]
  .map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/**
 * @param {{rocks: number[][], light: number[]}} bw  rocks: [x, z, y (above lake), r, yaw, seed]; light: [x, z, crest]
 * @param {(x: number, z: number) => number} [groundAt] live ground height above the lake (falls back to the stored y)
 */
export function buildBreakwater(bw, groundAt = null) {
  const b = createBuilder();
  const H = BITS.HULL;
  if (!bw) return b.finish();
  for (const [x, z, y0, r, yaw, seed] of bw.rocks) {
    const g = groundAt ? groundAt(x, z) : y0;
    const y = (Number.isFinite(g) ? g : y0);
    const sx = r * (0.95 + 0.4 * hash(seed, 1)), sy = r * (0.55 + 0.25 * hash(seed, 2)), sz = r * (0.8 + 0.35 * hash(seed, 3));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const cy = y + sy * 0.5; // a quarter of the height (sy·2) sunk into the mound
    const P = ICO_V.map(([vx, vy, vz], k) => {
      const j = 0.78 + 0.34 * hash(seed, k + 7);
      const lx = vx * sx * j, ly = vy * sy * j, lz = vz * sz * j;
      return [x + lx * c - lz * s, cy + ly, z + lx * s + lz * c];
    });
    for (const [a, bb, d] of ICO_F) {
      const A = P[a], B = P[bb], D = P[d];
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
      if (n[0] * (A[0] - x) + n[1] * (A[1] - cy) + n[2] * (A[2] - z) < 0) { b.fan([A, D, B], n.map((q) => -q), PART.ROCK, H); continue; }
      b.fan([A, B, D], n, PART.ROCK, H);
    }
  }
  if (bw.light) {
    // harbour light: concrete plinth, white tower with green bands, lantern + cap (starboard-hand green)
    const [lx, lz, crest] = bw.light;
    const base = (groundAt ? groundAt(lx, lz) : crest);
    const y0 = Number.isFinite(base) ? Math.max(base, crest - 0.6) : crest;
    b.box([lx, y0 + 0.3, lz], [1.0, 0.6, 1.0], PART.CONCRETE, H);
    const ring = (y) => [lx, y, lz];
    b.tube([ring(y0 + 0.9), ring(y0 + 4.6)], 0.32, 10, PART.SWHITE, H, { cap: true });
    for (const yb of [1.6, 2.9]) b.tube([ring(y0 + yb), ring(y0 + yb + 0.55)], 0.335, 10, PART.GREEN, H);
    b.tube([ring(y0 + 4.6), ring(y0 + 5.2)], 0.26, 10, PART.GLASS, H);
    b.tube([ring(y0 + 5.2), ring(y0 + 5.45)], 0.34, 10, PART.GREEN, H, { cap: true });
    b.box([lx, y0 + 4.62, lz], [0.55, 0.03, 0.55], PART.GREEN, H);
  }
  return b.finish();
}
