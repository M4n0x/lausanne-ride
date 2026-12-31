// Escaliers des Grandes-Roches (report 155, w28): numbers of the stairs from the Rue Saint-Martin up beside the north pier of the Pont Bessières to the terrace over the Rue
// Charles-Vuillermet, and what stops or carries the rider there. Drawn by roches.js. No house of the survey belongs to them: PLACES in index.js. Node-safe. Owner: hero-palud.
// Heights and faces: laser survey of April 2025 (planes through its points, 2 to 5 cm). Number of steps, parapets, lights, railings, arches: free photographs of May 2020 whose cameras
// were fitted to corners of that survey, and the aerial photo of 2023. Guessed: the gate's bars, the back of the terrace's parapet, the short wall from the yard to the house.
import { makeFrame } from './geom.js';

/** The lower flights: a up along them, b to their right. The upper ones and the wall of the terrace: c along the wall to the west, from the pier, d out of it. → [x, y, z] */
export const LOWER = makeFrame([169.35, -778.63], [0.9346, -0.3556], [0.3556, 0.9346]), UPPER = makeFrame([161.6, -797.745], [0.9802, -0.198], [0.198, 0.9802]);
export const S = (a, b, y) => LOWER(b, y, -a), T = (c, d, y) => UPPER(-c, y, d);
/** Value of the rows [[s, v], …] at s. */
export const along = (R, s, k = 1) => { let i = 0; while (i + 2 < R.length && s > R[i + 1][0]) i++; const p = R[i], q = R[i + 1]; return p[k] + ((q[k] - p[k]) * Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0] || 1)))); };

/** Face of the terrace's wall: it bends out towards its west end. */
const WALL = [[-0.4, 0], [9.5, 0.01], [10.5, 0.01], [11.5, 0.05], [12.5, 0.15], [13.5, 0.22], [15.25, 0.27]], END = 15.25;
export const FACE = 2.51, BLOCK = 2.58;       // d of the masonry under the upper flights, and of the ends of their steps
/** Riser i of a flight stands at s0 + (i + 0.5) run: the line of `y0` and rise / run goes through the middle of the treads. edge: from where to where across, [s, from, to]. */
export const FLIGHTS = [
  { id: 44390472, on: S, s0: 0, run: 8.6 / 26, n: 26, y0: 492.13, rise: 4.04 / 26, edge: [[0, -1.72, 1.8], [9, -1.72, 1.8]], dashes: 0 },
  { id: 1054564183, on: S, s0: 10.56, run: 3.8 / 12, n: 12, y0: 496.17, rise: 1.78 / 12, edge: [[10.56, -1.72, 0.745], [11.8, -1.72, 0.66], [14.5, -1.72, 0.47]], dashes: 6 },
  { id: 1054564181, on: S, s0: 15.4, run: 2.86 / 9, n: 9, y0: 497.95, rise: 1.32 / 9, edge: [[15.4, -1.72, 0.39], [16.5, -1.72, 0.33], [18.5, -1.72, 0.31]], dashes: 5 },
  { id: 1054564180, on: T, s0: 0.8, run: 6.62 / 20, n: 20, y0: 499.27, rise: 3.33 / 20, edge: WALL.map(([c, d]) => [c, d, BLOCK]), dashes: 6, blocks: true },
  { id: 1054564178, on: T, s0: 8.67, run: 6.63 / 20, n: 20, y0: 502.6, rise: 3.22 / 20, edge: WALL.map(([c, d]) => [c, d, BLOCK]), dashes: 6, blocks: true },
];
export const riser = (f, i) => f.s0 + (i + 0.5) * f.run, line = (f, s) => f.y0 + ((s - f.s0) / f.run) * f.rise;
export const BAND = 0.3;                      // white over the head of each flight
/** Height of the steps' line anywhere along the lower and along the upper flights. */
const lowLine = (a) => along([[0, 492.13], [8.6, 496.17], [10.56, 496.17], [14.36, 497.95], [15.4, 497.95], [18.26, 499.27]], a), upLine = (c) => along([[0.8, 499.27], [7.42, 502.6], [8.67, 502.6], [15.3, 505.82]], c);

const head = (k) => riser(FLIGHTS[k], FLIGHTS[k].n - 1), foot = (k) => riser(FLIGHTS[k], 0), PIER = (a) => 0.07 - 0.42 * (a - 19);   // the side of the pier over the third landing
/** Landings: outline in the axes `on`, height. The white band at the head of the flight before them is left out. */
export const LANDINGS = [
  { on: S, y: 496.17, p: [[head(0) + BAND, -1.72], [head(0) + BAND, 1.85], [11.45, 1.85], [foot(1), 0.735], [foot(1), -1.72]] },
  { on: S, y: 497.95, p: [[head(1) + BAND, -1.72], [head(1) + BAND, 0.5], [foot(2), 0.4], [foot(2), -1.72], [15.44, -1.72], [15.44, -2.15], [14.5, -2.15], [14.5, -1.72]] },
  { on: S, y: 499.27, p: [[head(2) + BAND, -1.8], [head(2) + BAND, 0.42], [20.62, PIER(20.62)], [20.79, -1.4], [18.31, -1.81]] },
  { on: T, y: 502.6, p: [[head(3) + BAND, 0], [head(3) + BAND, BLOCK], [foot(4), BLOCK], [foot(4), 0.01]] },
  // the place at their head, with its slab over the yard
  { on: T, y: 505.86, p: [[head(4) + BAND, 0.27], [head(4) + BAND, 3], [18.5, 3], [18.5, -2.35], [END, -2.35], [END, 0.27]] },
];
export const PLACE = { from: head(4) + BAND, to: 18.5, d: 3, y: 505.86, deep: 0.3, rail: 2.85, top: 506.9 };

/** Parapets: [along, one face, the other, top]; `foot`: how far down the outer face goes. */
export const LEFT = [[-0.05, -1.92, -1.72, 493.18], [8.55, -1.92, -1.72, 497.17], [10.6, -1.92, -1.72, 497.17], [14.5, -1.92, -1.72, 498.9]], LEFT2 = [[15.44, -1.92, -1.72, 499.06], [18.25, -1.92, -1.72, 500.33]];
export const RIGHT = [[-0.05, 1.8, 2, 493.18], [8.6, 1.8, 2, 497.17]];
export const RIGHT2 = [[10.75, 0.735, 0.935, 497.28], [11.8, 0.66, 0.86, 497.73], [14.4, 0.475, 0.72, 498.93], [15.2, 0.39, 0.6, 499.03], [15.5, 0.38, 0.58, 499.06], [16.5, 0.33, 0.53, 499.52], [18.3, 0.31, 0.51, 500.33]];
/** The wall across the end of the first landing's corner, as a ring (a, b), and its top. */
export const NOOK = { ring: [[10.72, 0.735], [11.45, 1.85], [11.69, 1.85], [11.08, 0.92], [10.75, 0.93]], top: 497.28 };
export const GROUND = { passage: 491.8, carPark: 491.7, yard: 497.6 };
export const PLINTH = { a: [11.35, 14], b: [0.6, 1.92], top: 493.75 };
export const SLATS = { b: 1.65, a: [[8.68, 10.3], [10.42, 11.36]], y: [496.24, 497.15], step: 0.105, wide: 0.05 };
export const GATE = { a: [14.5, 15.44], b: -1.82, y: [498, 498.98] };
/** Lamps let into the left parapet (their middle), a square of 34 × 38 cm. */
export const LIGHTS = [[1.0, 493.06], [2.8, 493.9], [4.58, 494.76], [6.38, 495.6], [8.15, 496.43], [11.7, 497.32], [13.52, 498.17], [15.96, 498.93], [17.53, 499.68]];

/** The yard over the passage: its wall in (a, b), from the parapet to the west; then a short piece to the corner of the house. */
export const YARD = { face: (b) => 14 - 0.132 * (b + 2), from: -1.92, to: -6.6, house: [13.4, -6.6], y0: 491.8, y1: 498.13, coping: 498.26, over: 0.09, thick: 0.35, rails: [498.66, 498.99, 499.31], posts: [-5.08, -3.47, -6.52],
  buttress: { b: [-2.42, -1.92], deep: 0.32, top: 496.13 }, pipe: { b: -5.22, y: [492.3, 497.2] } };
/** Blind arches in the masonry under the upper flights: from, to, springing (half circles), back wall at `d`. */
export const ARCHES = [{ c: [10, 12.2], spring: 500.7 }, { c: [13.4, 15.7], spring: 501.35 }], NICHE = 2.17;
export const UNDER = { from: 0.93, to: 18.35, y0: 497.5 };
export const TERRACE = { wall: WALL, end: END, ledge: [506.2, 506.4, 0.09], body: 507.2, top: 507.32, over: 0.06, back: -0.42, rail: { d: -0.2, top: 508.6, step: 0.135 } };
/** Handrail of the upper flights and of the place at their head: [c, d, height of the floor under it]. */
export const HANDRAIL = { d: 2.5, h: 1, step: 0.19, path: [[0.93, 2.5, 499.34], [7.42, 2.5, 502.6], [8.67, 2.5, 502.6], [15.3, 2.5, 505.82], [PLACE.from + 0.05, PLACE.rail, 505.86], [18.45, PLACE.rail, 505.86]] };
/** Ivy over the right parapet beside the pier. */
export const IVY = { a: [14.5, 17.4], y: 494.3 };
export const CLIMBER = { c: [2, 2.95], tip: 2.55, y: [497.86, 500.1], out: 0.34 };       // a plant on the masonry over the yard (photograph of May 2020)

const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** What stops the rider: parapets, walls, railings. The flights are openings of the ground, the landings blocks of the stairs layer (pipeline/stairs/by_hand.json, `own`). */
export function rochesColliders() {
  const solids = [], rails = [], flat = (on, L) => L.map(([s, w]) => { const p = on(s, w, 0); return [p[0], p[2]]; });
  const run = (R, y0) => { for (let i = 0; i + 1 < R.length; i++) { const N = steps(R[i][0], R[i + 1][0], Math.max(1, Math.round((R[i + 1][0] - R[i][0]) / 0.8))); for (let k = 0; k + 1 < N.length; k++) { const [p, q] = [N[k], N[k + 1]]; solids.push({ ring: flat(S, [[p, along(R, p, 1)], [q, along(R, q, 1)], [q, along(R, q, 2)], [p, along(R, p, 2)]]), y0, y1: along(R, (p + q) / 2, 3), kind: 'wall' }); } } };
  const rail = (on, [s, w], [s1, w1], y0, y1) => { const [a, b] = flat(on, [[s, w], [s1, w1]]); rails.push({ a, b, y0, y1 }); };
  run(LEFT, GROUND.passage - 0.5); run(LEFT2, GROUND.yard - 0.5); run(RIGHT, GROUND.carPark - 0.5); run(RIGHT2, GROUND.carPark - 0.5);
  solids.push({ ring: flat(S, NOOK.ring), y0: GROUND.carPark - 0.5, y1: NOOK.top, kind: 'wall' });
  rail(S, [SLATS.a[0][0] - 0.1, SLATS.b], [11.4, SLATS.b], 496, SLATS.y[1]); rail(S, [GATE.a[0], GATE.b], [GATE.a[1], GATE.b], 497.8, GATE.y[1]);
  const Y = YARD, m = 6, bs = steps(Y.from, Y.to, m); solids.push({ ring: flat(S, [[Y.face(Y.from), Y.from], [Y.face(Y.to), Y.to], [Y.face(Y.to) + 0.3, Y.to], [Y.face(Y.from) + 0.3, Y.from]]), y0: Y.y0 - 0.5, y1: Y.coping, kind: 'wall' });
  for (let i = 0; i < m; i++) rail(S, [Y.face(bs[i]) + 0.12, bs[i]], [Y.face(bs[i + 1]) + 0.12, bs[i + 1]], 497.7, Y.rails[2]);
  rail(S, [Y.face(Y.to) + 0.12, Y.to], Y.house, 491.3, Y.rails[2]);
  const cs = steps(UNDER.from, 15.3, 18); for (let i = 0; i + 1 < cs.length; i++) { rail(T, [cs[i], FACE], [cs[i + 1], FACE], UNDER.y0 - 0.5, upLine((cs[i] + cs[i + 1]) / 2) + HANDRAIL.h); }
  rail(T, [15.3, FACE], [UNDER.to, FACE], UNDER.y0 - 0.5, 505.4); rail(T, [15.3, 2.5], [PLACE.from + 0.05, PLACE.rail], 505.3, PLACE.top); rail(T, [PLACE.from + 0.05, PLACE.rail], [18.6, PLACE.rail], 505.3, PLACE.top);
  const W = steps(-0.4, END, 16); for (let i = 0; i + 1 < W.length; i++) { const [p, q] = [W[i], W[i + 1]]; solids.push({ ring: flat(T, [[p, along(WALL, p)], [q, along(WALL, q)], [q, TERRACE.back], [p, TERRACE.back]]), y0: 497, y1: TERRACE.rail.top, kind: 'wall' }); }
  // the place at the head of the stairs hangs out over the yard
  const p = [PLACE.from - 0.1, PLACE.to + 0.05].map((c) => { const [x, y, z] = T(c, 1.65, PLACE.y); return { x, z, y }; });
  return { decks: [{ pts: p, width: 2.6 }], solids, rails };
}
export { lowLine, upLine };
