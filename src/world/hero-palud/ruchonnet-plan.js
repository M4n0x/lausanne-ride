// Avenue Louis-Ruchonnet 23 to 31, the long house of flats over the arches of the museums' square (w31): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: ruchonnet.js.
// Heights and depths of everything, the balconies, the whole roof: laser survey of 2025. The front with its stripes, shutters, arches, consoles and roof windows: one free photograph of April 2026, laid flat with a camera
// fitted to the corners the laser has (it puts the corners of the dormers' tops within 0.2 m of where the laser met them; at the far left it is up to 0.35 m off, there the laser counts).
// No free picture shows the other sides, nor the front below the parapet of the avenue (y 456.5). Their windows stand where the laser met sills behind the line of the wall, their balconies where it met floors and parapets;
// that they look like the front is assumed. Assumed too: the lower half of the garage doors, doors and lowest windows to the court, the bare foot of the west and east side.
// Frame: u along the front from its west corner, c out to the avenue (south), y height. Nearly everything stands on both sides of the axis u 30.53: `o` = metres from it. Walls are walked with the outside on the right hand.
import { makeFrame } from './geom.js';
import { ceSide } from './centrale31-plan.js';

const A = 30.53, U1 = 61.06;
export const RU = {
  o: [-733.562, -522.84], t: [0.84805, 0.52992], n: [-0.52992, 0.84805], axis: A,
  // the two pavilions of the front stand 0.46 m before its middle; behind them the wings, between those the court
  pavilion: [13.1, 47.96], out: 0.46, inner: [12.44, 48.6], north: -27.15, court: -12.7, end: U1,
  y: { foot: 453.3, under: 460, band: [463, 463.55], cornice: [472.2, 472.45], rail: 473.5, soffit: 475.57, gutter: 475.95, eaves: 475.93 },
  floors: [460.19, 463.36, 466.48, 469.56, 472.52], sills: [461, 464.4, 467.46, 470.55, 473.77], heads: [462.8, 465.86, 468.94, 472.06, 475.1],
  // fields of the front, [from, to] metres from the axis: 'w' windows (as wide as their open shutters, peach), 'b' balconies (peach), 'g' grey between them; middle
  fields: [[0, 0.38, 'g'], [0.38, 2.87, 'w', 1.63], [2.87, 4.27, 'g'], [4.27, 6.67, 'b', 5.42], [6.67, 8, 'g'], [8, 10.5, 'w', 9.25], [10.5, 11.25, 'g'], [11.25, 13.75, 'w', 12.5], [13.75, 14.4, 'g'], [14.4, 16.85, 'b', 15.6], [16.85, 17.43, 'g'],
    [17.43, 18.95, 'g'], [18.95, 21.45, 'w', 20.2], [21.45, 22.95, 'g'], [22.95, 25.45, 'b', 24.2], [25.45, 26.7, 'g'], [26.7, 29.2, 'w', 27.95], [29.2, 30.53, 'g']],
  // the same on the west and the east side, from the front (c 0.46) to the north end; the middle balcony is a double one
  side: [[0.46, -0.9, 'g'], [-0.9, -3.4, 'b', -2.15], [-3.4, -4.25, 'g'], [-4.25, -6.75, 'w', -5.5], [-6.75, -7.35, 'g'], [-7.35, -9.85, 'w', -8.6], [-9.85, -10.8, 'g'], [-10.8, -16, 'b', -13.4], [-16, -16.85, 'g'], [-16.85, -19.35, 'w', -18.1], [-19.35, -20.15, 'g'], [-20.15, -22.65, 'w', -21.4],
    [-22.65, -23.3, 'g'], [-23.3, -25.8, 'b', -24.55], [-25.8, -27.15, 'g']],
  double: { half: 2.45, doors: [-1.45, 1.45] }, balcony: { half: 1.39, sideHalf: 1.1, out: [1.12, 1.22, 1.2], round: 0.95, thick: 0.28, consoles: 0.95, rails: [0, 464.5, 467.5, 470.6] }, // out: middle of the front, pavilions, sides
  shutter: { w: 0.52, in: 0.7 }, window: 1.05, door: 1.1, high: { w: 1.36, y1: 475.19, rise: 0.23, glass: 474.9 }, // high: doors behind the top balconies, a white board in their arch
  shut: [[1, 27.95], [1, 12.5], [2, 12.5], [2, -27.95], [4, -12.5], [0, -20.2]], awnings: [[1, 5.42], [3, 5.42], [0, 15.6], [1, 15.6], [4, 5.42]], mats: [[1, 5.42], [3, 5.42], [3, 15.6]], // [floor, o]: closed, let down, a mat of reeds behind the rail
  // long balcony of the first floor: outside of its parapet; from the garden in the north-west round the front to the north-east corner
  long: { line: [[-1.7, -19.6], [-1.57, 2.17], [14.6, 2.17], [14.6, 1.67], [46.5, 1.67], [46.5, 2.17], [62.57, 2.17], [62.57, -28.4]], thick: 0.35, slab: 0.13, foot: 460.5, coping: [461.08, 461.17], walls: [12.2, 19.4, 30, 40.5, 48], westWalls: [-10.3, -19.55], wallTop: 462.25 },
  consoles: [0, 3.58, 7.18, 10.73, 13.92, 21.9, 25.86], twins: [17.92, 29.82], twin: 0.35, sideConsoles: [-3.25, -6.95, -10.65, -14.35, -18.05], eastConsoles: [-21.75, -25.45],
  // ground floor: middles of the arches, those filled in, small windows, low slots, downpipes
  arches: [1.75, 5.4, 9, 13.95, 20.03, 23.9, 27.78], blind: [1.75, 5.4, 9], arch: { r: 1.3, spring: 456.27 }, small: [1.19, 2.49, 4.8, 6.05, 8.4, 9.67, 19.92, 23.14, 24.5, 27.66], smallWindow: [458.9, 459.78, 0.72], slots: [12.38, 15.56], slot: [459.48, 459.78, 0.7],
  pipes: [0.71, 4.95, 12.61, 22.9, 34, 38.43, 48.45, 56.1, 60.35],
  // court: windows, stair houses [middle, half width, depth], the windows of their landings
  courtWindows: [3.15, 5.6, 7.6, 11.05, 14.2], innerWindows: [-14, -16.4, -22, -24.3], northWindows: [2.4, 6.6, 8.8, 10.8], northEast: [58.7, 55.1, 52.2, 50.1], stairs: { court: [30.5, 1, 0.5], wings: [-19.23, 1.18, 0.45], sills: [465.95, 469, 472.1] },
  // roof: eaves, slopes, ridges
  eaves: { u: [-1.25, 13.79, 47.27, 62.31], south: [1.66, 1.16], north: [-28.2, -13.77] }, slope: { wing: 0.725, south: 0.53, north: 0.545 }, ridge: -6.35,
  loggia: { at: [6.35, 54.7], half: 2.3, open: 2.05, front: 0.75, wall: 0.05, apex: -1.65, y: 478.4, top: 479.92, doors: 0.93 },
  // dormers of the middle: outline of their level tops and how far those reach to the front (laser); the fronts stand back under them, with the windows on the tiles (photograph)
  dormers: [[20.2, 22.28], [23.2, 26.85], [27.9, 29.97], [31, 33.2], [34.1, 37.83], [38.9, 40.9]], dormer: { edge: -0.14, back: 0.33, side: 0.3, top: 478.11, wide: 478.15, window: [476.93, 477.73], pair: 0.825 }, red: [4, -1], courtDormers: [[21.7, 23.9], [29.4, 31.55], [37.1, 39.2]], courtEdge: -12.45,
  // dormers along the wings, tiled hips of their own: places along c, how far their eaves stand before the wall, where the hip meets the ridge, eaves, ridge; the middle two of the outer sides share a small terrace in the roof
  hips: { outer: [-18.1, -8.6], pair: [-15, -11.75], inner: [-19.15, -15.2], half: 1.3, front: 0.3, apex: -0.9, y: 478.38, top: 479.2, valley: 478.55, terrace: [-16.3, -10.5], floor: 475.93 },
  lights: [[13.9, -0.95], [15.7, -0.95], [16.9, -0.95], [42.2, -0.95], [43.8, -0.95], [45.6, -0.95]],
  boxes: [[8.95, 11.45, -10.3, -7.05, 479.98], [49.6, 52.15, -10.3, -7.05, 480.02]],
  chimneys: [[3.42, 5.11, -5.71, -4.67, 481.5], [55.75, 57.71, -5.7, -4.68, 481.7], [7.46, 8.15, -15.2, -13.15, 481.35], [52.73, 53.72, -15.2, -12.9, 481.5], [51.74, 54.14, -10.26, -9.6, 481.5], [9.41, 10.1, -5.5, -4.95, 480.3], [50.94, 51.68, -5.65, -4.9, 480.4],
    [13.88, 15.52, -8, -7.1, 480.4], [25.27, 26.99, -8.65, -8.05, 479.85], [33.98, 35.77, -8.65, -7.9, 479.95], [43.75, 44.67, -7.8, -6.95, 480.8], [45.55, 47.34, -7.95, -7, 480.55], [20.99, 21.95, -6.1, -5.6, 480.6], [19.07, 19.62, -5.2, -4.6, 480.05], [32, 32.5, -6.1, -5.6, 480.65], [31.78, 32.38, -9.9, -8.9, 479.9],
    [39.14, 39.79, -6.2, -5.4, 480.65], [40.08, 41.3, -6.85, -5.95, 481.2], [41.43, 42.08, -5.3, -4.5, 480.15], ...[-18.75, -13.6, -10.3, -7.75].map((c) => [5.3, 6, c - 0.35, c + 0.35, 481.9]), ...[-18.95, -15.3, -10.8, -7.9].map((c) => [55.05, 55.75, c - 0.35, c + 0.35, 481.98])],
};
export const ruFrame = () => makeFrame(RU.o, RU.t, RU.n);
/** Frame of the wall from a to b (along it, out of it) and its length. */
export const ruSide = ceSide;
/** Outline of the walls. */
export const ruWalls = () => { const [p, q] = RU.pavilion, [i, j] = RU.inner, { out: s, north: n, court: k, end: e } = RU; return [[0, s], [p, s], [p, 0], [q, 0], [q, s], [e, s], [e, n], [j, n], [j, k], [i, k], [i, n], [0, n]]; };
/** Outline of the eaves. */
export const ruEaves = () => { const [a, b, c, d] = RU.eaves.u, [s, m] = RU.eaves.south, [n, k] = RU.eaves.north; return [[a, s], [b, s], [b, m], [c, m], [c, s], [d, s], [d, n], [c, n], [c, k], [b, k], [b, n], [a, n]]; };
/** Height of the tiles at a place: the two hipped roofs of the wings, the roof of the middle between them. */
export function ruTiles(u, c) {
  const [a, b, e, d] = RU.eaves.u, [s, m] = RU.eaves.south, [n, k] = RU.eaves.north, { wing, south, north } = RU.slope, y = RU.y.eaves, hip = (p, q) => (u < p || u > q || c > s || c < n ? -Infinity : y + wing * Math.min(u - p, q - u, s - c, c - n));
  return Math.max(hip(a, b), hip(e, d), u > a + 7 && u < d - 7 && c <= m && c >= k ? Math.min(y + 0.04 + south * (m - c), y + north * (c - k)) : -Infinity);
}

const map = (u, c) => [RU.o[0] + RU.t[0] * u + RU.n[0] * c, RU.o[1] + RU.t[1] * u + RU.n[1] * c];
export const ruAt = () => [map(20, -5), map(6, -20), map(55, -20)];
/** What goes of the surveyed house: all of it. */
export const ruHide = () => [[[-2.6, 3], [63.6, 3], [63.6, -29.6], [-2.6, -29.6]].flatMap(([u, c]) => map(u, c))];
/** The walls of the model (the survey's stand up to 0.5 m beside them), and a stop where the garden in the north-west would lead onto the long balcony. */
export function ruColliders() {
  const w = RU.long.westWalls[1];
  return { decks: [], solids: [{ ring: ruWalls().map(([u, c]) => map(u, c)), y0: 450, y1: 475.6, kind: 'building' }], rails: [{ a: map(-1.9, w), b: map(0.1, w), y0: 459.8, y1: 461.6 }] };
}
