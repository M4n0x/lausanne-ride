// The roofs over the platforms (w30): where they lie, what carries them, where their lamps hang. No geometry here, Node-safe; canopy.js draws it, colliders.js makes the posts solid,
// index.js keeps the camera under them. Frame of the station: u along the building to the east, v across to the south, heights above sea level.
//   Edges, ridges, gutters and heights: laser of April 2025, medians over 2–5 m, ± 3 cm. What is under them (posts, girders, joists, lamps): photos of 2011 to 2021 whose cameras are solved
//   on those edges, on the stairs of the map and on the masts the laser has. Posts stand on an even grid of 12 m in the east; the hall's frames 15.45 m apart, with one short bay beside the
//   stairs in the west (photos of 2005, 2015 and 2017 from three sides agree on them to 0.1 m). Along platform 1 nothing is even: posts before the old station and girders before the building
//   from five photos (2006 to 2022), ± 0.3 m.
import { hallAt, hallRoofY, platformAt } from './layout.js';

const at = (rows, u, k) => { let i = 0; while (i + 2 < rows.length && rows[i + 1][0] < u) i++; const a = rows[i], b = rows[i + 1], t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))); return a[k] + (b[k] - a[k]) * t; };
const seq = (n, f) => Array.from({ length: n }, (_, k) => f(k));

/** Posts before the old station, from the building to the west; the last two after the distances of the others. A girder at each of them and one between two. */
const POSTS = [0.54, -6.86, -16.1, -22.9, -31.1, -40.8, -49.6, -58];
/** Platform 1 before the old station: two slopes to a gutter, the posts under it. [u, v at the wall, v of the gutter, v of the free edge]; heights of the three. */
export const WEST = { rows: [[-61.4, 14.8, 18, 20.87], [-60, 14.9, 18.13, 20.92], [-58, 15.3, 18.35, 21.1], [-55, 15.6, 18.75, 21.55], [-50, 16.15, 19.3, 21.9], [-45, 16.75, 19.87, 22.45], [-40, 17.35, 20.5, 23.12], [-35, 17.95, 20.97, 23.82], [-30, 18.45, 21.54, 24.3], [-25, 19.05, 22.12, 24.82],
  [-20, 19.5, 22.6, 25.45], [-15, 20.15, 23.25, 26.02], [-10, 20.7, 23.78, 26.57], [-5, 21.2, 24.4, 27.2], [-2, 21.72, 24.73, 27.57], [0.55, 22, 24.98, 27.86]], y: [452.35, 451.53, 452.1], posts: POSTS, girders: POSTS.flatMap((u, k) => (k + 1 < POSTS.length ? [u, (u + POSTS[k + 1]) / 2] : [u])) };
/** Platform 1 along the building: one slope that falls to the wall. [u, v of the free edge, its height]; 0.078 m per metre. No posts: the girders lie on the wall and hang from its struts (fronts.js). */
export const LEAN = { u0: 0.55, u1: 214.9, wall: 21.99, fall: 0.078, rows: [[0.55, 27.86, 452.24], [4, 28.21, 452.24], [10, 28.65, 452.24], [16, 29.04, 452.24], [22, 29.43, 452.24], [30, 29.66, 452.24], [40, 29.84, 452.24], [52, 29.88, 452.24], [62, 29.9, 452.28], [84, 29.9, 452.28], [92, 29.86, 452.24], [120, 29.82, 452.23], [130, 29.82, 452.24], [146, 29.7, 452.27], [162, 29.64, 452.27], [174, 29.64, 452.23], [190, 29.68, 452.23], [200, 29.55, 452.25], [214.9, 29.52, 452.25]],
  gutter: { u0: 0.55, u1: 86, v: [22.6, 23.1, 23.38, 23.68], y: [452.4, 452.3, 452, 451.8] },     // a cover along the wall and a gutter before it
  hump: { u0: 116.5, u1: 138.5, v: [22.4, 25.1, 25.4], y: [451.87, 452.24, 451.9] },              // a piece that is raised over the way out of the great hall
  // from the west: on a grid of 4.62 m as far as the great hall, then as the struts over the roof stand in the photos
  girders: [...seq(20, (k) => +(0.88 + 4.62 * k).toFixed(2)), 93, 98, 104, 110.1, 116.3, 122.8, 129.3, 133.7, 138, 141.9, 145.9, 151, 157.9, 164.7, 172.35, 178.95, 183.6, 188.5, 192.95, 198.3, 203.9, 208.45, 212.9] };
/** Gables on one row of posts: platform 1 east of the building and the three islands east of the hall. [u, north edge, ridge, south edge, height of the ridge]; the edges lie `drop` lower.
 *  end: the slanting end as [u, v] at the north edge, the ridge, the south edge. hung: where the last column of the hall carries the roof in the place of a post. pair: [u, v, v] of two slim posts
 *  beside the walls of the stair that comes up where the post would stand (photo of 2011). */
const G = 12, GRID = 195.5;
export const GABLES = [
  { name: 'platform-1', row: '1', drop: 0.265, posts: seq(9, (k) => GRID + G * (k + 2)), end: [[320.3, 39.8], [319.2, 43.4], [318, 46.95]], rows: [[214.9, 21.3, 25.2, 29.38, 452], [220, 21.22, 25.23, 29.3, 451.99], [225, 21.2, 25.26, 29.38, 451.95], [230, 21.18, 25.35, 29.42, 451.92], [235, 21.28, 25.5, 29.62, 451.88], [240, 21.4, 25.75, 29.83, 451.87], [245, 21.65, 25.98, 30.12, 451.9], [250, 22, 26.25, 30.6, 451.92], [255, 22.6, 26.73, 31.18, 451.96], [260, 23.03, 27.45, 31.73, 451.98], [265, 23.83, 28.35, 32.55, 451.98], [270, 24.58, 29.1, 33.37, 451.98], [275, 25.7, 29.95, 34.32, 451.98], [280, 26.64, 31.05, 35.38, 451.98], [285, 27.76, 32.33, 36.5, 451.98], [290, 29.26, 33.5, 37.74, 451.98], [295, 30.57, 34.92, 39.2, 451.98], [300, 32.06, 36.4, 40.8, 451.98], [305, 33.88, 38.05, 42.42, 451.98], [310, 35.75, 40, 44, 451.98], [315, 37.5, 41.84, 45.93, 451.98], [317.6, 38.6, 42.8, 46.8, 451.98]] },
  { name: 'east-3-4', row: '3-4', drop: 0.24, posts: seq(5, (k) => GRID + G * (k + 1)), hung: [195], end: [[260.75, 44.18], [260.3, 47.9], [259.85, 51.95]], rows: [[190.1, 40.33, 44.6, 48.95, 452.02], [199, 40.33, 44.6, 48.95, 452.02], [216, 40.42, 44.7, 48.98, 452.02], [222, 40.4, 44.62, 48.9, 452.02], [228, 40.58, 44.75, 49.05, 452.03], [232, 40.8, 44.95, 49.12, 452.03], [236, 41.02, 45.2, 49.35, 452.03], [240, 41.42, 45.55, 49.53, 452.03], [244, 41.82, 46, 49.98, 452.02], [248, 42.27, 46.4, 50.35, 452.02], [252, 42.7, 46.95, 50.85, 452], [256, 43.3, 47.37, 51.37, 452], [259, 43.87, 47.75, 51.7, 451.99]] },
  { name: 'east-5-6', row: '5-6', drop: 0.23, posts: seq(5, (k) => GRID + G * (k + 1)), pair: [GRID, 58.5, 62.1], end: [[260.5, 59], [260.1, 62.05], [259.75, 65.4]], rows: [[190.1, 55.95, 60, 64.3, 452.01], [193, 55.95, 60, 64.3, 452.01], [199, 55.85, 60.1, 64.35, 452.01], [216, 55.82, 60.1, 64.37, 452.01], [228, 55.93, 60.15, 64.3, 452.03], [236, 56.2, 60.25, 64.28, 452.03], [240, 56.42, 60.45, 64.36, 452.02], [244, 56.77, 60.7, 64.5, 452.01], [248, 57.2, 61, 64.6, 452], [252, 57.63, 61.25, 64.88, 451.99], [256, 58.3, 61.7, 65.12, 451.98], [259, 58.73, 61.95, 65.27, 451.98]] },
  { name: 'east-7-8', row: '7-8', drop: 0.21, posts: seq(5, (k) => GRID + G * (k + 1)), hung: [195], end: [[260.6, 72.32], [260.4, 75.2], [260.2, 78.25]], rows: [[190.1, 71.4, 74.65, 77.95, 451.96], [197, 71.4, 74.65, 77.95, 451.96], [204, 71.3, 74.65, 78.1, 451.95], [216, 71.23, 74.65, 78, 451.95], [240, 71.12, 74.65, 78.07, 451.96], [244, 71.25, 74.65, 78.02, 451.95], [248, 71.37, 74.7, 78.07, 451.94], [252, 71.67, 74.85, 77.98, 451.94], [256, 71.9, 75, 78.04, 451.94], [259, 72.13, 75.15, 78.15, 451.94]] },
];
/** Under a gable, from its middle: beams along at ± beam, cross-beams at the posts to ± arm, joists every `joist`, tubes under the beams a quarter and three quarters between two posts. */
export const UNDER = { board: 0.06, joist: 0.8, deep: 0.15, beam: 2.3, arm: 2.42, lamp: 6, tube: 1.4 };

/** A gable at u: { n, r, s (v of its lines), y (height of the ridge), e (of the edges) }. */
export const gableAt = (R, u) => { const [n, r, s, y] = [1, 2, 3, 4].map((k) => at(R.rows, u, k)); return { n, r, s, y, e: y - R.drop }; };
export const westAt = (u) => { const [w, m, s] = [1, 2, 3].map((k) => at(WEST.rows, u, k)); return { w, m, s }; };
export const leanAt = (u) => ({ s: at(LEAN.rows, u, 1), y: at(LEAN.rows, u, 2) });
/** The slope before the building, without gutter and hump. */
export const leanY = (u, v) => { const { s, y } = leanAt(u); return y - LEAN.fall * (s - v); };

/** The big hall: fourteen frames, each a lattice arch from a column on platform 3-4 to one on platform 7-8 with an arm out to either eave; platform 5-6 is free. Two rafters between two frames, in the short bay too. */
export const HALL = {
  frames: [0.1, 15.5, 31, 46.4, 56.15, 71.6, 87, 102.4, 117.85, 133.3, 148.6, 164.1, 179.5, 195],
  row: { north: 14.85, south: 14.8 }, head: 454.72, crown: 459.05, sag: 0.0188, panels: 9,       // columns so far from the ridge; low edge of the arch: crown - sag · distance²
  arm: [[0.35, 454.86], [1.9, 455.16], [3.5, 455.28], [5.3, 455.15], [6.95, 454.88]],                // low edge of an arm: [metres out from the column, height]
  long: [[0, 454.78], [0.4, 455.2], [1.6, 455.62], [3.6, 455.92], [7.7, 456.15]],                 // low edge of the girder from column to column: [metres from the column, height]
  edges: [-7.1, 7.35], deep: 1.15,                                                               // two more girders along, under the outer edges of the glass
};
/** The frame at u meets the ramps down to the western underpass: in the place of either column a portal of two slim posts in the line of the ramp's walls, a beam on them that carries the arch, a flat bar for the signs.
 *  y: beam, bar: flat bar (heights of their lower and upper edge); at: v of the posts by row. */
export const PORTAL = { u: 71.6, w: 0.25, y: [453.5, 453.9], bar: [450.86, 451.1], at: { '3-4': [43.65, 46.65], '7-8': [74.15, 77.15] } };
/** v of a column of the hall. In the first frames the rows bend with the tracks a little less than the roof does. */
export const hallColumn = (H, u, side) => { const r = hallAt(H, u)[1]; return side < 0 ? r - HALL.row.north + 0.55 * Math.max(0, 1 - u / 20) : r + HALL.row.south; };
/** Low edge of the steel of a frame at v. */
export function hallLow(H, u, v) {
  const r = hallAt(H, u)[1], a = hallColumn(H, u, -1), b = hallColumn(H, u, 1);
  if (v >= a && v <= b) return HALL.crown - HALL.sag * (v - r) ** 2;
  const d = v < a ? a - v : v - b, A = HALL.arm; if (d <= A[0][0]) return A[0][1];
  return d >= A[A.length - 1][0] ? A[A.length - 1][1] : at(A, d, 1);
}

/** Every post under the roofs: { u, v, y0 (top of the platform), y1 (its head), r (of what one hits), kind ('hall', 'portal' or the name of the roof), row }. */
export function canopyColumns(D) {
  const C = [], floor = (row, u) => platformAt(D, row)(u)[2], add = (kind, row, u, v, y1, r, more) => C.push({ u, v, y0: floor(row, u), y1, r, kind, row, ...more });
  for (const u of HALL.frames) for (const [row, side] of [['3-4', -1], ['7-8', 1]]) { if (u === PORTAL.u) for (const v of PORTAL.at[row]) add('portal', row, u, v, PORTAL.y[1], 0.17); else add('hall', row, u, hallColumn(D.hallRoof, u, side), HALL.head, 0.3); }
  for (const u of WEST.posts) add('platform-1', '1', u, westAt(u).m, WEST.y[1] - 0.75, 0.2, { round: true });
  for (const R of GABLES) { for (const u of R.posts) add(R.name, R.row, u, gableAt(R, u).r, gableAt(R, u).y - 0.6, 0.3, { roof: R }); if (R.pair) for (const k of [1, 2]) add(R.name, R.row, R.pair[0], R.pair[k], gableAt(R, R.pair[0]).y - 0.77, 0.15, { roof: R, side: k === 1 ? -1 : 1 }); }
  return C;
}

/** Height under which the camera stays at (u, v): the lowest steel over it; null where there is no roof. */
export function roofOver(D, u, v) {
  const H = D.hallRoof, C = [];
  if (u > H.u0 && u < H.u1) { const [n, r, s] = hallAt(H, u); if (v > n && v < s) { const a = v - r, b = Math.min(...[-1, 1].map((k) => Math.abs(v - hallColumn(H, u, k)))); C.push(Math.min(hallLow(H, u, v), hallRoofY(H, u, v) - (Math.min(Math.abs(a - HALL.edges[0]), Math.abs(a - HALL.edges[1])) < 0.5 ? HALL.deep + 0.6 : 0.6), b < 0.5 ? HALL.head : 1e9)); } }
  for (const R of GABLES) if (u > R.rows[0][0] && u < R.end[1][0]) { const g = gableAt(R, u); if (v > g.n && v < g.s) C.push(g.y - 0.86); }
  if (u > LEAN.u0 && u < LEAN.u1 && v > LEAN.wall && v < leanAt(u).s) C.push(leanY(u, v) - 0.62);
  if (u > WEST.rows[0][0] && u <= LEAN.u0) { const { w, s } = westAt(u); if (v > w && v < s) C.push(WEST.y[1] - 0.78); }
  return C.length ? Math.min(...C) - 0.06 : null;
}
