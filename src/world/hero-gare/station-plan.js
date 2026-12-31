// The passenger building in numbers (w29). Node-safe: the model (roofs.js, fronts.js, marquee.js), the data step (pipeline/hero-gare/build.mjs) and the props read it.
// Station axes: u along the front to the east, v to the south, y in metres above sea level.
//   roofs, gutters, walls, glass roofs: laser survey of April 2025 (every profile within 3 to 5 cm)
//   windows, stone work, doors: street photos of February 2020, 2013 and 2011 (Wikimedia Commons, for comparison only), their cameras solved on the walls and roofs of the
//   survey: 5 cm near the camera, 15 cm far along the front. The front towards platform 1 is in south-plan.js
// The blocks from the west: the end of the wing, pavilion a, a piece of the wing, pavilion b, the west wing, the hall, the east wing, pavilion c, the end of the wing.

export const G0 = 447.4;                     // the pavement of the square

/** Outer faces of the walls: v in the north and south, u in the west and east; mid = the axis of its windows. */
export const WALLS = {
  wing: { n: 0.09, s: 21.99, w: -0.14, e: 214.7 },
  hall: { n: -5.25, s: 21.72, w: 91.05, e: 123.0, mid: 107 },
  a: { n: 0, s: 21.99, w: 5.95, e: 17.65, mid: 11.8 },
  b: { n: 0, s: 21.99, w: 28.95, e: 40.95, mid: 34.95 },
  c: { n: -3.1, s: 21.99, w: 176.4, e: 195.2, mid: 185.85 },
};

/** Roofs, from the outside in. A row is [y, v in the north, v in the south, u in the west, u in the east]:
 *  lip = outer edge of the gutter; foot = the tiles curve up from it; edge = the upper field hangs over the foot with a dark border [y below, y above, n, s, w, e]; top = where the
 *  tiles end and the sheet begins; ridge = [y, v0, v1, u0, u1] */
export const ROOF = {
  wing: {
    lip: [459.17, -0.97, 22.88, -1.42, 216.08],
    foot: [[459.36, -0.22, 22.3, -0.66, 215.3], [459.86, 0.2, 21.9, -0.25, 214.9], [460.25, 0.47, 21.65, 0, 214.62], [461.1, 0.68, 21.42, 0.2, 214.42]],
    edge: [461.12, 461.45, 0.56, 21.54, 0.1, 214.54], top: [464.2, 4.35, 17.95, 3.8, 211], ridge: [466.05, 11.1, 11.1, 10.5, 204.5],
  },
  hall: {
    lip: [470.2, -7.72, 23.46, 88.65, 125.41],
    foot: [[470.16, -6.62, 23.05, 89.62, 124.44], [470.9, -6.0, 22.45, 90.2, 123.86], [471.45, -5.5, 22.0, 90.7, 123.36], [472.0, -5.2, 21.78, 90.98, 123.08], [472.85, -5.08, 21.62, 91.1, 122.96]],
    edge: [472.87, 473.12, -5.24, 21.76, 90.96, 123.1], top: [478.4, 0.05, 16.7, 96.2, 117.86], ridge: [480.55, 8.4, 8.4, 103.6, 110.4],
  },
  a: {
    lip: [462.1, -0.93, 23.15, 4.75, 19.15],
    foot: [[462.0, -0.22, 22.38, 5.2, 18.7], [462.66, 0.2, 22.05, 5.65, 18.25], [463.05, 0.5, 21.85, 5.95, 17.95], [463.7, 0.66, 21.7, 6.1, 17.8], [463.95, 0.72, 21.62, 6.15, 17.75]],
    edge: [463.97, 464.2, 0.6, 21.74, 6.05, 17.85], top: null, ridge: [468.7, 6.5, 16, 11.95, 11.95],
  },
  c: {
    lip: [462.1, -4.65, 22.9, 174.72, 196.72],
    foot: [[461.98, -4.0, 22.2, 175.4, 196.1], [462.7, -3.4, 21.65, 176, 195.5], [463.25, -3.0, 21.25, 176.4, 195.1], [464.2, -2.7, 20.95, 176.7, 194.8], [464.95, -2.55, 20.8, 176.85, 194.65]],
    edge: [464.97, 465.22, -2.68, 20.93, 176.72, 194.78], top: [469, 1.2, 17.2, 180.5, 191], ridge: [470.4, 6.3, 12.5, 185.75, 185.75],
  },
};
const east = (r, d) => r && [r[0], r[1], r[2], r[3] + d, r[4] + d];
/** The second pavilion is the first one, 23 m to the east. */
ROOF.b = { lip: east(ROOF.a.lip, 23), foot: ROOF.a.foot.map((r) => east(r, 23)), edge: [...ROOF.a.edge.slice(0, 4), ROOF.a.edge[4] + 23, ROOF.a.edge[5] + 23], top: null, ridge: east(ROOF.a.ridge, 23) };

/** Underside of the eaves (the beams between the coffers), height and depth of the moulding under it. */
export const EAVES = { wing: [458.7, 0.2, 0.2], hall: [469.8, 0.5, 0.5], a: [461.62, 0.45, 0.24], b: [461.62, 0.45, 0.24], c: [461.62, 0.42, 0.24] };
/** Height of the painted boards that hide the gutters. */
export const FASCIA = { wing: 0.47, hall: 0.67, a: 0.47, b: 0.47, c: 0.47 };
/** Coffers in the soffits: how much higher the panels are; width of the beams across; distance of the beams; edge = where the boards of the gutter end; panels from … to, in metres in from the gutter's edge; first beam beyond the corner of the walls. */
export const COFFERS = { deep: 0.13, hall: { edge: 0.42, w: 0.26, step: 1.21, rows: [[0.7, 1.47], [1.73, 2.12]] }, pavilion: { edge: 0.28, w: 0.25, step: 0.92, rows: [[0.42, 1.04]] } };
/** Where the wing's roof covers the side gutters of the pavilions: they are only there north and south of it. */
export const SIDE_GUTTERS = [1.45, 20.35];

/** Glass saddles on the ridge of the wings: [u0, u1, v0, v1, ridge]; half = its southern slope is white sheet. */
export const SADDLES = [[17.25, 29.3, 5.9, 15.9, 466.52, 'half'], [46.4, 54.6, 6.55, 16, 466.95], [59.2, 69.3, 6.55, 16, 466.95], [72.6, 82.8, 6.55, 16, 466.95],
  [126.3, 132.9, 7.1, 14.9, 466.95], [139.0, 147.5, 7.1, 14.9, 466.95], [152.9, 161.2, 7.1, 14.9, 466.95], [166.4, 173.9, 7.1, 14.9, 466.95], [198.5, 204.3, 7.1, 14.9, 467.05]];

/** Pairs of windows of the main floor in the north: middles of the pairs. The hall, the pavilions and the bays stand between them. */
const every = (u0, n) => Array.from({ length: n }, (_, k) => +(u0 + 4.51 * k + 1.5).toFixed(2));
export const PAIRS = {
  north: [3.2, 20.8, 23.5, 26.6, ...every(42.87, 10), ...every(129.32, 10), 202, 206.5, 211],
};
/** The studio in the southern slope of pavilion c (laser of 2025; its parts on photos of 2006 and March 2022, whose cameras are solved): its opening; glass = [foot, head, v of the foot, how far it leans back per metre];
 *  the cover that falls from the ridge of the slope over them [v, y]; the slats under its edge; posts and what they carry at v = at: wires, a guard of light sheet; pale sashes in the dark glass, their rails. */
export const STUDIO = {
  u: [179.4, 191.9], glass: [462.2, 464.3, 22.2, 0.2], cover: [[20.9, 465.22], [21.55, 465.12], [22, 464.94], [22.42, 464.7]], slats: { y: [464.43, 464.19, 463.96, 463.73], v: [22.42, 22.02], rise: 0.19, u: [179.5, 191.8] },
  posts: [179.92, 181.53, 183.2, 184.85, 186.45, 188.05, 189.72, 191.35], at: 22.33, wires: [462.8, 462.97, 463.14, 463.31, 463.48, 463.65], guard: [462.42, 462.65], rails: [462.86, 463.8], sashes: [[179.98, 180.88], [183.12, 184.17], [187.04, 188.13], [190.24, 191.45]], bars: [185.6],
};
/** Dormers of the southern slope (laser of 2025 and the aerial photo of 2023), all but the double one at the western end. The windows under the eaves stand between them. */
export const DORMERS = [20.1, 23.5, 26.85, 43.7, 48.7, 52.5, 58.2, 62.05, 67, 70.8, 75.7, 79.5, 84.5, 88.3, 128, 132.3, 136.5, 140.8, 145.45, 150.35, 155, 159.4, 164.15, 169.15];
/** Shopfronts and the four windows in a frame over each of them: middles. The one at 51.5 is the way down to the western underpass. */
export const SHOPS = [51.5, 64.2, 77.5, 137.15, 150.8, 164.4];

/** Round towers in the corners behind the hall and pavilion c: middle, radius, from and to (angle: 0 = east, a quarter = south), middle of its window. */
const Q = Math.PI / 2, side = (r) => Math.asin(1.09 / r), deg = Math.PI / 180;
export const BAYS = [
  { u: 91.0, v: -1, r: 4.3, a0: 2 * Q - side(4.3), a1: 3 * Q, win: (360 - 129.7) * deg, two: true },
  { u: 123.0, v: -1, r: 4.2, a0: -Q, a1: side(4.2), win: -50.3 * deg, two: true },
  { u: 176.35, v: -1, r: 2.3, a0: 2 * Q - side(2.3), a1: 3 * Q, win: (360 - 138.2) * deg },
  { u: 195.15, v: -1, r: 2.3, a0: -Q, a1: side(2.3), win: -41.8 * deg },
];

/** Open porches behind the arches: [u0, u1, v at the street, v at its back wall]. In the middle of the hall and in pavilion c the way goes on into the building. */
export const PORCHES = [[96.45, 102.6, -5.25, -1], [104.25, 109.86, -5.25, 0.05], [111.4, 117.55, -5.25, -1], [181.1, 190.55, -3.1, 2], [102.5, 104.4, -3.6, -1], [109.7, 111.5, -3.6, -1]];

/** Consoles, beams, plates and rods of the hall's glass roof: from the middle of the hall. */
export const HALL_BEAMS = [-10.5, -3.65, 3.65, 10.5];

/** Glass roofs before the building. Wings: height of the glass at the wall (v = -1) and how much it rises for a metre to the street; fascia = [from, to] at its front edge. Arches: middle, half width, rise over the roof (which climbs with it) or radius and top of a level vault, and where it meets the roof at the street and at the wall. */
export const MARQUEE = {
  wings: { y: 451.8, rise: 0.09, fascia: [452, 452.47], runs: [[-0.45, 89.1, -6.05], [124.6, 215, -6.2]], arches: [[11.95, 4.3, 1.42], [34.95, 4.3, 1.42]] },
  c: { y: 451.74, rise: 0.09, edge: [-0.13, 0.32], u: [174, 197.8], front: -9.67, corner: 2.4, arch: [185.87, 5.95, 0, { R: 10.2, top: 453.84, at: [5.05, 5.72] }] },          // edge = under and over the glass; the vault of its arch is level
  hall: { y: 454.75, rise: 0.034, fascia: [454.45, 455.03], u: [93.05, 120.95], front: -10.55, corner: 1.5, domes: [[99.95, -8.4, 2.55, 0.55], [107, -8.4, 2.55, 0.75], [114.08, -8.4, 2.55, 0.55]], top: 456.17 },
};
/** Shape of a dome of the hall (laser 2025 and the photo of 2020): radius, height. A foot, a slope of twelve panes, an iron ring, twelve larger panes, an iron cap. */
export const DOME = [[2.6, 454.93], [2.42, 455.03], [2.02, 455.32], [1.97, 455.5], [1.66, 455.54], [1.1, 455.92], [0.75, 456.09], [0.35, 456.2], [0, 456.22]];
/** The street edge of the hall's roof: it bulges out under every dome. */
export function hallEdge(u) {
  const M = MARQUEE.hall; let v = M.front;
  for (const [c, , , b] of M.domes) { const t = Math.abs(u - c) / 2.35; if (t < 1) v = Math.min(v, M.front - b * Math.cos(t * Q) ** 0.8); }
  const [a, e] = M.u, d = Math.min(u - a, e - u); return d < M.corner ? v + M.corner - Math.sqrt(Math.max(0, M.corner ** 2 - (M.corner - d) ** 2)) : v;
}
