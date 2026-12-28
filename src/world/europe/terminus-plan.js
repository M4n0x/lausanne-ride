// The terminus Lausanne-Flon of tram 5 in numbers (w19). Frame: a = metres west along the two tracks from their mapped end, b = metres across them,
// positive to the north (Grand-Pont). Places from photographs of December 2026 (Wikimedia Commons), solved against the footbridge as the laser has
// it and the rails: good to about 0.4 m. Heights: the ground of the laser of 2025, the kerbs from photographs. Node-safe. Owner: europe.
const O = [-248.86, -734.645], D = [-0.64525, -0.76397], M = [0.76397, -0.64525];
export const on = (a, b) => [O[0] + D[0] * a + M[0] * b, O[1] + D[1] * a + M[1] * b];
export const off = (x, z) => [(x - O[0]) * D[0] + (z - O[1]) * D[1], (x - O[0]) * M[0] + (z - O[1]) * M[1]];

export const TRACK = 1.77;                                   // middle of a track, either side of b = 0
export const RAIL = 0.07;                                    // top of the rails over the ground (metro/structures.js)
export const KERB = 0.28;                                    // platform over the rails
export const NOSE = 2.6;                                     // m a tram keeps from the mapped end of its track
export const PIT = { a: -2.9, south: -3.13, north: 3.15 };    // the edges of the platforms round the tracks
/** The southern kerb: the track beside it leads away from the other by 4 mm a metre */
export const southKerb = (a) => PIT.south - 0.0038 * Math.max(0, a);
export const FULL = { east: -7, west: 47.5, south: -6.5, north: 8 };           // where the platforms are level with their kerbs
export const FOOT = { east: -11, west: 50, south: -10.5 };                      // and where they have come down to the square
export const BUFFER = { a0: -1.9, a1: 1.7, half: 0.78, h: 0.95 };
export const BALLAST = { a0: -2.9, a1: 2.2, half: 3.1 };
/** The shelter round the end of the tracks: [end part, arm along the southern platform], corners in turn; its wall, posts, bench */
export const SHELTER = {
  roof: [[[-6.1, -6], [-5.1, 2.9], [-2.9, 2.9], [-3.6, -3.6]], [[-6.1, -6], [-3.6, -3.6], [7, -3.9], [7, -6.1]]], top: 3.35, thick: 0.38,
  wall: { a0: -3.4, a1: -3.1, b0: -3.4, b1: 2.6 }, posts: [[-5.6, -5.7], [-1.2, -5.85], [2.8, -5.85], [6.7, -5.85]], bench: { a0: 1.6, a1: 6.4, b0: -5.7, b1: -5.15 },
};
export const NORTH = { roof: [[[6, 7.6], [8.5, 5.5], [28, 5.5], [30, 7.6]], [[6, 8.6], [6, 7.6], [30, 7.6], [30, 8.6]]], top: 3.4, thick: 0.38, wall: { a0: 6.6, a1: 29.4, b0: 7.7, b1: 8.3 } };
export const COLUMN = { a: 9.7, b: -7.2, w: 0.8, d: 0.22, h: 4 };
/** Masts of the contact wire: [a, b, the tracks their arm holds] */
export const MASTS = [[-2.4, 2.4, [1]], [-2.4, -3.2, [-1]], [5.7, 6.8, [1, -1]], [38, 4.7, [1, -1]]];
export const CROSSING = { a0: 50.5, a1: 53.7, b: 3.4, w: 0.8 };

/** Is this place part of the terminus (nothing of an older map stands there)? */
export const inTerminus = (x, z) => { const [a, b] = off(x, z); return a > FOOT.east && a < FOOT.west && b > FOOT.south && b < FULL.north; };

/** ground(x, z) → { rail(a, b): height of the rails beside which a platform lies (each by its own track), top(a, b): surface of the platforms, between the tracks null } */
export function levels(ground) {
  const G = (a, b) => ground(...on(a, b)), memo = new Map();
  const by = (a, m) => {
    const k = m * (Math.round(a * 100) + 1e5); if (memo.has(k)) return memo.get(k);
    let s = 0; for (const d of [-1, 0, 1]) s += G(a + d, m * TRACK) / 3;
    memo.set(k, s + RAIL); return s + RAIL;
  };
  const rail = (a, b = 0) => { const t = Math.max(0, Math.min(1, (b / TRACK + 1) / 2)); return by(a, -1) * (1 - t) + by(a, 1) * t; };
  const top = (a, b) => {
    if (a > PIT.a + 1e-6 && b > PIT.south + 1e-6 && b < PIT.north - 1e-6) return null;
    const f = Math.max(0, Math.min(1, (a - FOOT.east) / (FULL.east - FOOT.east), (FOOT.west - a) / (FOOT.west - FULL.west), (b - FOOT.south) / (FULL.south - FOOT.south)));
    // on the slopes the ground between two corners may be higher than at them
    const h = G(a, b); let m = h; for (const [p, q] of [[0.5, 0], [-0.5, 0], [0, 1], [0, -1], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1], [1, 0], [-1, 0]]) { const v = G(a + p, b + q); if (v > m && v - h < 0.5) m = v; }
    const g = m + 0.065; return Math.max(g, g + (rail(a, b) + KERB - g) * f);
  };
  return { G, rail, top };
}

const cuts = (a, b, must, d) => { const L = [a, b, ...must.filter((v) => v > a && v < b)].sort((p, q) => p - q), out = [L[0]]; for (let i = 1; i < L.length; i++) { const n = Math.ceil((L[i] - L[i - 1]) / d - 1e-6); for (let k = 1; k <= n; k++) out.push(L[i - 1] + ((L[i] - L[i - 1]) * k) / n); } return out; };
/** The platforms as strips across the tracks, 1 m wide at most: { a0, a1, b: [places along it] }. Drawn and ridden the same. */
export function strips() {
  const A = cuts(FOOT.east, FOOT.west, [FULL.east, PIT.a, FULL.west], 1), out = [], south = cuts(FOOT.south, PIT.south, [FULL.south], 2), north = cuts(PIT.north, FULL.north, [], 2), all = cuts(FOOT.south, FULL.north, [FULL.south, PIT.south, PIT.north], 2);
  for (let i = 0; i + 1 < A.length; i++) for (const b of A[i + 1] <= PIT.a + 1e-6 ? [all] : [[...south.slice(0, -1), southKerb(A[i])], north]) out.push({ a0: A[i], a1: A[i + 1], b });
  return out;
}
