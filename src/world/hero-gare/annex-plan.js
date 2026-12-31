// The building between the avenue and platform 1, west of the passenger building (w30): its places and heights. Two floors under a tall tiled roof with seventeen dormers, a tower at the south-western
// corner, a round turret with a bell roof and a spire towards the square, a low wing with a flat roof that follows the bend of the avenue. Roofs, eaves and walls after the laser of 2025; windows,
// doors, mouldings after photos of 1998, 2006, 2016 and 2022. Station axes [u, v], heights in m above sea level. Node-safe.
import { makeFace } from './facade.js';

/** Along the front on the avenue (s, to the east) and out from its gutter (e); along the wall on platform 1 (a, to the east) and towards the tracks (b) → [u, v]. */
export const N = (s, e) => [-34.5 + 0.9478 * s - 0.3189 * e, 1.03 - 0.3189 * s - 0.9478 * e], A = (a, b) => [0.9934 * a - 0.1147 * b, 0.1147 * a + 0.9934 * b];

/** The five sides of the main block. o = where the place along the side is 0, on the edge of its gutter; t = along it, n = outwards; wall = metres from the gutter in to the wall of the first floor;
 *  ends = where the side stops: a place along it, or the side it meets at a corner. The eastern wall has a slight bend (e, b). */
export const SIDES = {
  n: { o: N(0, 0), t: [0.9478, -0.3189], n: [-0.3189, -0.9478], wall: 1.21, ends: ['w', 24.04] },
  w: { o: A(-35.4, 0), t: [-0.1147, 0.9934], n: [-0.9934, -0.1147], wall: 1.15, ends: ['n', 14.9] },
  s: { o: A(0, 21.43), t: [0.9934, 0.1147], n: [-0.1147, 0.9934], wall: 1.28, ends: [-27.95, 'b'] },
  b: { o: A(-2.03, 0), t: [-0.1147, 0.9934], n: [0.9934, 0.1147], wall: 0.97, ends: ['e', 's'] },
  e: { o: [-3.75, 0], t: [0, 1], n: [1, 0], wall: 1.3, ends: [-1, 'b'] },
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** Corner of two sides, each moved in by its own distance from the gutter. */
export function meet(p, dp, q, dq) {
  const P = SIDES[p], Q = SIDES[q], c = dot(P.o, P.n) - dp, e = dot(Q.o, Q.n) - dq, k = P.n[0] * Q.n[1] - P.n[1] * Q.n[0];
  return [(c * Q.n[1] - e * P.n[1]) / k, (P.n[0] * e - Q.n[0] * c) / k];
}
/** Both ends of a side when every side k is moved in by off(k). */
export const ends = (k, off) => { const S = SIDES[k]; return S.ends.map((x) => { if (typeof x === 'number') return x; const p = meet(k, off(k), x, off(x)); return (p[0] - S.o[0]) * S.t[0] + (p[1] - S.o[1]) * S.t[1]; }); };
/** Point of a side: x along it, d metres inside its gutter. */
export const on = (k, x, d, y) => { const S = SIDES[k]; return [S.o[0] + S.t[0] * x - S.n[0] * d, y, S.o[1] + S.t[1] * x - S.n[1] * d]; };
/** Wall of a side as a face, `out` metres before the wall of its first floor. */
export const faceOf = (k, out = 0) => { const S = SIDES[k], d = S.wall - out; return makeFace(S.o[0] - S.n[0] * d, S.o[1] - S.n[1] * d, S.t[0], S.t[1], S.n[0], S.n[1]); };

/** The roof, the same all round: [metres inside the gutter, height]. LOW curves up from the gutter and runs on under the upper field, which starts at EDGE with a thickness and rises evenly to TOP. */
export const LOW = [[0.05, 457.1], [0.38, 457.35], [0.67, 457.57], [0.97, 457.9], [1.16, 458.2], [1.42, 458.66], [1.72, 459.16], [2.02, 459.72], [2.25, 460.15], [2.6, 460.55]], LOW_FAR = [[0.05, 457.1], [0.97, 457.9], [2.25, 460.15], [2.6, 460.55]];
export const EDGE = { d: 2.2, under: 460.5 }, TOP = 465.53, UP = (d) => 460.72 + 0.747 * (d - 2.33), IN = (y) => 2.33 + (y - 460.72) / 0.747;
/** Behind the turret the corner of the upper field is cut off by a plane of its own: n · [u, v] = at(y). */
export const CHAMFER = { n: [0.58037, -0.81435], at: (y) => -(y - 457.82) / 0.6868 };
/** Low pyramid on the south-eastern corner of the upper field: its foot [u, v] from the eastern slope round to the southern one, its tip, and where its two ridges meet the hip behind it. */
export const PYRAMID = { foot: [[-5.95, 14.65], [-6.1, 19.15], [-8.9, 18.65], [-10.83, 18.1]], tip: [-8.3, 462.7, 17], hip: [-8.75, 462.72, 15.53] };
/** Copper on top: its edge lies 8.9 m inside the gutter; the two ends of its ridge [u, y, v]. */
export const COPPER = { d: 8.9, y: 466.02, ridge: [[-26.8, 466.1, 8.6], [-15.6, 466.36, 7.4]] };
/** Dormers: places along each side; low ones under a brow of tiles higher up: [side, along], all of the same shape: 0.76 m high in front, half 1.4 m wide, the brow sinks into the slope from `from` to `to`
 *  metres inside the gutter. */
export const DORMERS = { n: [2.35, 6.76, 11.14, 15.63, 20.09], s: [-25.92, -22.34, -18.71, -15.1, -11.49, -6.36], w: [8.94, 12.85], e: [3.83, 8.14, 13.09], b: [17.35] };
export const BROWS = [['n', 8.75], ['n', 13.45], ['s', -22.05], ['s', -15.3], ['e', 8.05]], BROW = { h: 0.76, half: 1.42, from: 4.2, to: 7.8 };

/** Windows of the two floors. arched = [axis, half width, sill, spring, crown]; hood = [inner, outer] radius of the moulding over the arch; key = top of its keystone. */
export const NORTH = { axes: [2.38, 6.83, 11.28, 15.73, 20.18], from: -0.62, to: 23.2, low: 1.05, half: 0.875, sill: 453.5, crown: 456.05, transom: 454.9, hood: [0.98, 1.3], foot: 452.72 };
export const SOUTH = { axes: [-25.92, -22.34, -18.71, -15.1, -11.49], half: 0.8, sill: 453.45, crown: 456.0, transom: 454.99, hood: [0.95, 1.24] };
export const WEST = { axes: [9.05, 12.9], half: 0.8, sill: 453.4, crown: 455.94, transom: 454.97, hood: [0.93, 1.13] };
/** Corner towards the passage: from a to the corner; the wide window over the platform, rough stone round it, a pier with a panel of grooves. */
export const BAY = { from: -9.6, to: -3, wide: [-7.48, -5.3, 453.45, 455.86], blind: 455.07, rough: [-7.78, -5.03, 456.32], key: [-6.68, -6.17, 456.66], groove: [-4, -3.38, 453.5, 455.9], low: [-7.58, -5.14, 448.47, 451.35] };
/** Ground floor on the platform, from west to east: kind, from, to (a). */
export const PLATFORM = { floor: 447.55, plinth: 448.5, smooth: 449, top: 451.42,
  gate: [-38.09, -36.98], gates: [-36.5, -34.8], doors: [[-32.05, -30], [-23.1, -21.51], [-19.5, -17.96]], window: [-26.82, -25.06], closed: [-14.02, -11.04], pipes: [-23.82, -13],
  piers: [[-34.72, -34.2], [-29.88, -29.44], [-24.69, -24.45], [-17.52, -17.3], [-15.95, -15.75], [-9.75, -9.2]], yellow: [-33.2, -31.86, 449.63], grey: [-28.48, -26.86, 449.7] };

/** The tower: walls [a0, a1, b0, b1], the point under its tip, the rows of its roof [half width along a, along b, height] in two steps. */
export const TOWER = { a: [-34.25, -27.95], b: [14.9, 20.4], tip: [-31.12, 17.62], foot: 453, wall: 459.55, gutter: [4.42, 3.95, 460.36],
  low: [[4.3, 3.84, 460.36], [4.13, 3.72, 460.5], [3.98, 3.52, 460.62], [3.83, 3.28, 460.75], [3.5, 3.02, 461.05], [3.17, 2.77, 461.6], [2.8, 2.4, 462.3], [2.44, 2.18, 462.9], [2.3, 2.06, 463.2], [2.14, 1.92, 463.62]],
  high: [[2.35, 2.08, 463.7], [1.87, 1.72, 464.05], [1.42, 1.32, 464.53], [0.97, 0.97, 464.97], [0.52, 0.5, 465.53], [0.12, 0.12, 465.93]], urn: 465.88,
  s: { upper: [-32.43, -30.15, 457.55, 458.93], lower: [-32.43, -30.15, 453.5, 455.87], cap: [-31.54, -31.02], brow: [1.9, 2.98, 461.1, 0.92], parts: [[-34.3, -33.6, 0.05], [-33.6, -32.79, 0], [-32.79, -32.73, -0.03], null, [-29.87, -29.66, 0.04], [-29.66, -29.6, -0.02], [-29.6, -29.37, 0.04], [-29.37, -29.31, -0.02], [-29.31, -29.07, 0.04], [-29.07, -29.01, -0.02], [-29.01, -28.77, 0.04], [-28.77, -28.71, -0.02], [-28.71, -27.9, 0.05]] },
  w: { upper: [16.7, 18.8, 457.6, 458.95], lower: [16.72, 18.8, 453.4, 455.87], cap: [17.44, 17.91], brow: [2.2, 3.48, 461.07, 0.95, 17.5], parts: [[14.85, 15.32, 0.05], [15.32, 15.38, -0.02], [15.38, 15.59, 0.04], [15.59, 15.65, -0.02], [15.65, 15.96, 0.04], [15.96, 16.02, -0.02], [16.02, 16.2, 0.04], [16.2, 16.26, -0.02], [16.26, 16.44, 0.04], null, [19.02, 19.08, -0.03], [19.08, 19.75, 0], [19.75, 20.45, 0.05]] } };

/** The turret: centre, radius of its two floors, directions of its three bays (degrees clockwise from the north of the station); its wall goes from `from` to `to`, a little into the main block. */
export const TURRET = { c: [-8.61, -2.63], low: 3.7, high: 3.6, bays: [-23.9, 36.1, 96.1], from: -78, to: 128, corner: 6.1, plinth: 448.5, floor: 453, wall: 459.95,
  /** Outline of its roof at a height: round at its foot, six-sided above. */
  round: 4.33, flat: (y) => { const h = y - 460.6; return h < 1.2 ? 4.03 - 1.51 * h + 0.46 * h * h : y < 462.6 ? 2.88 - (0.44 * (h - 1.2)) / 0.8 : y < 465.8 ? 2.44 - 0.33 * (y - 462.6) + 0.05 * (y - 462.6) ** 2 : 1.896 - 0.5 * (y - 465.8) - 0.28 * (y - 465.8) ** 2; },
  rows: [460.42, 460.6, 460.75, 460.95, 461.2, 461.5, 461.8, 462.2, 462.6, 463.4, 464.2, 465, 465.8, 466.18, 466.42, 466.62], far: [460.42, 460.95, 461.8, 463.4, 465.8, 466.62],
  lantern: { floor: 466.9, posts: 0.84, beam: 468.72, roof: [[1.08, 469.03], [1.08, 469.17], [0.74, 469.42], [0.58, 469.9], [0.5, 470.22], [0.56, 470.3], [0.55, 470.4], [0.3, 471.38], [0.1, 472.35], [0.035, 474.6], [0.02, 477]] } };

/** The low wing: edge of its flat roof on the avenue from the corner beside the main front to its western end, its wall 1.15 m inside; six windows between piers. */
export const WING = { edge: [[-34.98, -2.78], [-36.6, -2.43], [-38.4, -1.67], [-40.4, -0.9], [-42.1, -0.42], [-44.1, 0.4], [-46.1, 1.05], [-48.2, 1.85], [-50.3, 2.75], [-52.4, 3.95], [-54.2, 5.15], [-56.1, 6.6], [-58.1, 8.4], [-59.8, 10.2], [-61, 11.6], [-61.6, 13.5]],
  roof: 453.08, lip: [452.77, 452.88], out: 1.15, first: 3.75, step: 4.77, n: 6, half: 1.7, window: [0.725, 448.5, 451.85, 450.52], jamb: 0.3, parapet: 447.95, foot: 447.55, sunk: 447.3, south: [-55.55, -50.72, -45.88, -41.05], b: 20.15 };
/** Between the wall and the platform roof a sheet that falls towards it: [height at the wall, height at its edge, b of its edge]; over it three pipes: [b, top]; edge of the wing's flat roof there: b, foot. */
export const PIPES = { r: 0.18, at: [[20.75, 453.29], [21.12, 453.3], [21.55, 453.2]], from: -57.2, to: -6.9, sheet: [452.82, 452.41, 21.88], lip: [20.48, 452.86], up: [-58.51, -57.8] };

const LEN = WING.edge.slice(1).map((p, i) => Math.hypot(p[0] - WING.edge[i][0], p[1] - WING.edge[i][1])), TOTAL = LEN.reduce((a, b) => a + b, 0);
const at = (t) => { let i = 0; while (i < LEN.length - 1 && t > LEN[i]) t -= LEN[i++]; const [a, b] = [WING.edge[i], WING.edge[i + 1]], k = t / LEN[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
/** The wing's edge t metres from its eastern corner, moved in by d: the bends of the survey are smoothed over a metre on both sides. */
export function bend(t, d = 0) {
  const p = at(t), a = at(Math.max(0, t - 1)), b = at(Math.min(TOTAL, t + 1)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], k = n[1] < 0 ? 1 : -1;       // (outwards: to the avenue)
  return { p: [p[0] - n[0] * k * d, p[1] - n[1] * k * d], n: [n[0] * k, n[1] * k] };
}
/** Place along the wing's front where its wall meets the wall on the platform; the places where its flat pieces meet: pier, window, pier … */
export const WING_END = (() => { let a = TOTAL - 3, b = TOTAL; const past = (t) => { const [u, v] = bend(t, WING.out).p; return -0.1147 * u + 0.9934 * v - WING.b; }; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (past(m) > 0) b = m; else a = m; } return a; })();
export const WING_CUTS = [0, ...Array.from({ length: WING.n }, (_, k) => [WING.first + k * WING.step - WING.half, WING.first + k * WING.step + WING.half]).flat(), WING_END];

/** Where the wires over the avenue are fastened (street photos of 2016): the piers of the wing, the wall of the main front between its upper windows: [u, v] on the wall, direction out of it. */
export const HOOKS = [
  ...[1.3, ...Array.from({ length: WING.n - 1 }, (_, k) => WING.first + (k + 0.5) * WING.step), WING_END - 0.5].map((t) => { const { p, n } = bend(t, WING.out - 0.2); return [...p, ...n]; }),
  ...[...NORTH.axes.slice(1).map((s) => s - 2.22), NORTH.axes.at(-1) + 2].map((s) => [...N(s, -1.2), -0.3189, -0.9478]),
];

/** What stands before its wall on the platform, for the same: the two cabinets, the pipes that come up at the western end. */
export const BEFORE = [
  ...[PLATFORM.yellow, PLATFORM.grey].map(([p, q, top]) => ({ id: 'annex-cabinet', ring: [[p, 0], [q, 0], [q, 0.52], [p, 0.52]].map(([a, d]) => A(a, WING.b + d)), y1: top })),
  ...PIPES.up.map((a) => ({ id: 'annex-pipe', ring: Array.from({ length: 8 }, (_, k) => A(a + 0.2 * Math.cos((k * Math.PI) / 4), WING.b + 0.6 + 0.2 * Math.sin((k * Math.PI) / 4))), y1: 453 })),
].map((s) => ({ ...s, row: 'annex', y0: 447.2 }));

/** The building on the ground, for who rides or walks along it: its walls with their foot, from the western corner on the platform to the passage, round the turret, along both fronts on the avenue. */
export const OUTLINE = (() => {
  const T = TURRET, r = T.low + 0.22, foot = -0.85, side = 23.25, end = bend(0, WING.out).p, s0 = 0.9478 * (end[0] + 34.5) - 0.3189 * (end[1] - 1.03) + 0.08, W = bend(WING_END, WING.out - 0.2).p, east = -5.05 + 0.15;
  const at = (q) => [T.c[0] + r * Math.sin((q * Math.PI) / 180), T.c[1] - r * Math.cos((q * Math.PI) / 180)], q1 = 180 - (Math.asin((east - T.c[0]) / r) * 180) / Math.PI, q0 = -57.5, n = 9;
  return [[...W], A(BAY.to + 0.1, WING.b + 0.1), meet('e', SIDES.e.wall - 0.15, 'b', SIDES.b.wall - 0.1), ...Array.from({ length: n + 1 }, (_, k) => at(q1 + ((q0 - q1) * k) / n)), N(side, foot), N(s0, foot), ...WING_CUTS.slice(0, -1).map((t) => bend(t, WING.out - 0.2).p)].map((p) => p.map((x) => Math.round(x * 100) / 100));
})();
