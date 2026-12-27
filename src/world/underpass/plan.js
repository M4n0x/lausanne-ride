// The arch of the Avenue d'Ouchy under the railway beside the station (w19): its plan. Pure numbers, Node- and worker-safe. Owner: underpass.
//
// Measured on the laser points of 2025 (deck, walls beside it, street) and on eight street photos fitted to them together (everything under the
// deck, which no laser saw; good to about 0.2 m near the camera, 0.5 m at the far side). Not measured: the underside of the girders in the north
// (estimated), the wall of the Chemin du Treyblanc under the deck, the kerb round the corner of the Rue du Simplon.
//
// Frame: a = m along the south front, from the west; i = m in from the edge of its slab, to the north-east. The deck itself stays in the
// heightfield as the hill it is there (the tracks, wires and walls stand on it); the ground is only cut below it (HOLES), and whatever
// lies or stands on the street takes `under(hf)`.
export const O = [-109.7, -133.6], U = [0.735, 0.678], N = [0.678, -0.735];
export const at = (a, i) => [O[0] + U[0] * a + N[0] * i, O[1] + U[1] * a + N[1] * i];
export const frame = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]];

/** The ways under it, drawn by ground.js: the avenue and both pieces of the Chemin du Treyblanc */
export const AVENUE = 274137051, WAYS = new Set([AVENUE, 32270935, 1178052308]);

// ---- walls [a, i]
export const WEST = [[17.7, 0.5], [17.3, 9.5], [15.7, 15], [14.2, 20.5], [11.8, 28], [9.7, 39], [9.4, 41.05]];
export const EAST = [[41.1, 0.5], [39.7, 5], [38.1, 10], [34.1, 23.5], [34.3, 31.5]];
export const LANE = [[34.3, 31.5], [48.8, 38.75], [51.4, 38.95]];   // south wall of the Chemin du Treyblanc
const cross = (P, i) => { let k = 0; while (k < P.length - 2 && P[k + 1][1] < i) k++; const [a, b] = [P[k], P[k + 1]], f = Math.max(0, Math.min(1, (i - a[1]) / (b[1] - a[1]))); return a[0] + (b[0] - a[0]) * f; };
export const west = (i) => cross(WEST, i);
export const east = (i) => (i <= 31.5 ? cross(EAST, i) : cross(LANE, i));

// ---- the deck
export const SOUTH = { from: -0.7, to: 42.7, out: -0.25, in: 0.75, y0: 446.6, y1: 447.26 };   // slab with the railing, right over the wall
/** The slab goes on over the wall east of the arch and turns with it (laser 2025): [a, i of its outer edge, i of its inner one] */
export const SOUTH_EAST = [[42.7, -0.42, 0.75], [44, -0.67, 0.45], [47.6, -0.75, 0.4], [50.6, -1.75, -0.6]];
export const FACE = 0.5;                                     // i of the face of the front
export const north = (a) => 41.55 - 0.052 * a;               // edge of the deck in the north
export const WALK = 4.6, walkY = (a) => 448.23 - 0.0045 * a; // the walkway along it: width, height
export const DECK_TO = 48.8;
export const GIRDER = 446.3, SOFFIT = 446.62, SPAN_IN = 34;  // undersides of the girders and of the slab between them, where they begin

// ---- the vault: four barrels side by side, each set off to the west, as the street runs askew
export const CROWN = 445.93, RISE = 2.63, HALF = 11.7, R = (HALF * HALF + RISE * RISE) / (2 * RISE), VOUSSOIR = 0.7;
// [from, to, a of the crown, how far west of it its foot is]: the first is measured all across; of the others the crown and the foot on the west wall
// (0.9 m over the springing), so their west half is a flatter curve through these two
export const RINGS = [[FACE, 9.9, 29.4, 0], [9.9, 18.2, 26.5, 11.75], [18.2, 26.4, 24.5, 12.2], [26.4, SPAN_IN, 21.7, 11.1]];
const FOOT = 1.6;
export const arc = (d, r = R) => CROWN - R + Math.sqrt(Math.max(0, r * r - d * d));      // height d m beside the crown
/** Height of ring k over a */
export const vault = (k, a) => { const [, , c, foot] = RINGS[k], d = a - c; return foot && d < 0 ? CROWN - Math.min(RISE, FOOT * (d / foot) ** 2) : arc(Math.min(HALF, Math.abs(d))); };
const ringAt = (i) => (i < RINGS[1][0] ? 0 : i < RINGS[2][0] ? 1 : i < RINGS[3][0] ? 2 : 3);
/** Underside of the vault or the girders over (a, i) */
export const ceiling = (a, i) => (i > SPAN_IN ? GIRDER : vault(ringAt(i), a));

// ---- the street: height every 4 m (rows: i from -8, columns: a from 8)
const FLOOR = [
  [440.05, 439.79, 439.57, 439.48, 439.46, 439.49, 439.48, 439.52, 439.75, 439.78, 439.95],
  [440.06, 439.91, 439.81, 439.77, 439.75, 439.76, 439.72, 439.75, 439.79, 439.87, 439.93],
  [440.14, 440.07, 440.03, 439.99, 439.96, 439.94, 439.94, 439.92, 439.93, 440.00, 440.06],
  [440.25, 440.23, 440.16, 440.09, 440.10, 440.13, 440.13, 440.11, 440.21, 440.25, 440.30],
  [440.38, 440.32, 440.26, 440.27, 440.28, 440.30, 440.32, 440.34, 440.36, 440.40, 440.44],
  [440.49, 440.44, 440.44, 440.45, 440.47, 440.48, 440.50, 440.52, 440.55, 440.60, 440.65],
  [440.62, 440.61, 440.62, 440.63, 440.65, 440.67, 440.69, 440.69, 440.72, 440.80, 440.88],
  [440.77, 440.79, 440.80, 440.82, 440.83, 440.85, 440.87, 440.88, 440.90, 441.00, 441.10],
  [440.91, 440.92, 440.93, 440.93, 440.94, 440.95, 440.96, 440.97, 440.97, 441.12, 441.27],
  [440.99, 440.99, 441.00, 441.01, 441.01, 441.02, 441.03, 441.03, 441.11, 441.28, 441.45],
  [441.12, 441.01, 441.07, 441.08, 441.09, 441.10, 441.10, 441.11, 441.25, 441.43, 441.62],
  [441.21, 441.13, 441.06, 441.12, 441.16, 441.16, 441.14, 441.23, 441.36, 441.56, 441.78],
  [441.39, 441.12, 441.14, 441.13, 441.21, 441.30, 441.28, 441.37, 441.56, 441.72, 441.97],
  [441.61, 441.41, 441.36, 441.30, 441.43, 441.75, 441.48, 441.52, 441.79, 441.97, 442.17]];
export function floor(a, i) {
  const u = Math.max(0, Math.min(9.9999, (a - 8) / 4)), v = Math.max(0, Math.min(12.9999, (i + 8) / 4)), c = Math.floor(u), r = Math.floor(v), f = u - c, g = v - r;
  return (FLOOR[r][c] * (1 - f) + FLOOR[r][c + 1] * f) * (1 - g) + (FLOOR[r + 1][c] * (1 - f) + FLOOR[r + 1][c + 1] * f) * g + Math.max(0, a - 48) * 0.045;
}

// ---- kerbs [a, i], from the south; they meet those of the streets on both sides
export const KERB_WEST = [[5.5, -0.95], [10, -0.6], [14, -0.1], [16.8, 1.5], [18.9, 3.5], [20.1, 6.2], [20.5, 10.2], [19.7, 13.3], [19.4, 15.2], [18.9, 17.1], [17.5, 20.8], [16.1, 24.9], [15, 27.9], [14, 31], [12.7, 35.7], [12.25, 39]];
export const KERB_EAST = [[36.3, 4.7], [35.3, 6], [34.55, 7.5], [33.5, 10.4], [32.9, 15], [31, 20.1], [30.4, 23], [29.5, 26.3], [28.6, 29], [28.9, 30.6], [30.4, 31.6], [32.4, 32.1], [34.4, 32.2]];
export const KERB_LANE = [[51, 43.35], [44, 40.95], [38, 39], [32, 37.7], [27, 37.35], [24.4, 38], [22.6, 39.9], [20.9, 43.2]];   // north side of the lane, round the corner into the avenue

// ---- paint: [colour (0 white, 1 yellow), width, dash, gap, [a, i], …]
export const PAINT = [
  [0, 0.15, 0, 0, [26.85, 5.6], [25.75, 12.4], [25.2, 15.7], [22.9, 24.7], [21.8, 28.4]],
  [0, 0.15, 2, 4, [21, 30.4], [19.9, 34.2], [17.8, 40]],
  [0, 0.15, 3, 3, [23.6, 6.2], [23.45, 12.2]],
  [0, 0.5, 0, 0, [21.7, 5.5], [26.85, 5.5]],
  [1, 0.12, 1, 1, [29.4, 17], [26.1, 29.7], [25, 34.5]],
  [1, 0.12, 0, 0, [32.6, 13.4], [31.9, 8.4], [33.3, 9.9], [32.3, 6.1], [34.1, 6.1], [32.9, 2.9], [35.1, 3.4]]];
export const PAD = [[31.6, 13.6], [32.95, 13.6], [33.35, 10.4], [34.3, 7.6], [35.6, 4.2], [32.2, 4.2], [31.4, 9]];              // paler concrete where the bus stops

// ---- things under it
export const LAMPS = [[21.4, 8.1], [18.8, 16.6], [17.3, 26.6], [35.5, 7.2], [33.2, 15], [30, 26.2]];
export const SHELTER = { from: 11.2, to: 17.4, deep: 1.9, y: 443.15 };   // along the east wall

// ---- where what stands on the street has it as its ground, and where the terrain is cut away under the deck
export const OUTLINE = [[14, -4], [43, -4], [41.6, 0.5], [40.2, 5], [38.6, 10], [34.6, 23.5], [34.7, 31.2], [49, 38.6], [52, 40], [52, 43.9], [22, 43.9], [9, 43.9], [9, 41], [9.3, 39], [11.4, 28], [13.8, 20.5], [15.3, 15], [16.9, 9.5], [17.3, 0.5], [14, 0.4]];       // the opening (also in pipeline/walls/ouchy.py)
/** … and on behind the walls: streets and pavements end in there, and rose with the hill */
const REACH = [[6, -4], [46.5, -4], [46.5, 3], [42, 5], [40.4, 10], [36.4, 23.5], [36.4, 30.7], [49.6, 37.4], [52, 38.3], [52, 43.9], [22, 43.9], [6, 43.9], [6, 41], [7.8, 39], [9.8, 28], [12.2, 20.5], [13.7, 15], [15, 9.5], [14, 6], [6, 6]];
export function covers(a, i) {
  if (a < 6 || a > 52 || i < -4 || i > 43.9) return false;
  let inside = false;
  for (let k = 0, j = REACH.length - 1; k < REACH.length; j = k++) {
    const [ax, ai] = REACH[k], [bx, bi] = REACH[j];
    if ((ai > i) !== (bi > i) && a < ((bx - ax) * (i - ai)) / (bi - ai) + ax) inside = !inside;
  }
  return inside;
}
/** The wing wall between the pillar and the retaining wall of the street further east: [a, i] … and how deep the ground behind it is covered */
export const WING = { from: [42.7, 0.55], to: [45, 0.75], deep: 3.2, y: 446.5 };
/** [a, i, a, i of its axis, half its width, height it is cut up to; how far before it (a, i) what stands higher than the next number
 *  goes too, and how far past its end]. The second runs through to the north: from far off the coarse grid slopes
 *  down from the deck over 4 m and more, not in one step at the edge. */
export const HOLES = [[29.4, 0.9, 29.4, 12, 12.6, 446.45, 1.2, 440.1], [27.7, 9, 22.9, 39, 13, 446.45], [44, 0.6, 44, 3.1, 1.6, 446.45, 2.4, 440.02], [19, 36.7, 19, 43.8, 9.75, 448.02], [38.3, 31.6, 38.3, 35, 2.4, 446.45], [38.7, 35, 38.7, 40.4, 10.05, 447.9, 0, 442, 3.2],
  [29.1, 32.6, 29.1, 36.3, 19.7, 448.4, 0, 446.84]];      // the bank that stood up against the walkway, over BED
/** The bed of the tracks as far as the wall of the walkway (laser 2025: 446.7, level): the ground's own grid sloped down into the opening there or up to the walkway,
 *  a pit with a ragged edge beside a pale strip. From a to a, i of its edge under the ground of the railway, i from which it is level, height there. */
export const BED = { from: 5, to: 48.8, i: 30.3, level: 31, y: (a) => 446.86 - 0.05 * Math.max(0, a - 40) };

/** The yard at the corner of the house north of the lane, where the hill of the deck stood up beside the wall: from a, i to a, i, height */
export const YARD = [27.6, 40.2, 36, 43.6, 441.72];

/** The heightfield as whatever is on the street sees it: under the deck the street, elsewhere the ground. */
export function under(hf) {
  const [x0, x1] = [-108, -45], [z0, z1] = [-162, -92];
  if (hf.under || !(hf.x0 < x0 && hf.x1 > x1 && hf.z0 < z0 && hf.z1 > z1)) return hf;
  const f = Object.create(hf), base = hf.getHeight.bind(hf);
  f.under = true;
  const street = (x, z) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return null;
    const [a, i] = frame(x, z);
    if (!covers(a, i)) return null;
    const y = floor(a, i), t = Math.min(1, (i + 4) / 3, (52 - a) / 2, i > 42 ? (43.9 - i) / 1.9 : 1);     // eases out into the ground in front
    if (t >= 1) return y;
    const g = base(x, z);
    return Math.abs(g - y) > 1 ? y : g + (y - g) * Math.max(0, t);
  };
  f.getHeight = (x, z) => street(x, z) ?? base(x, z);
  f.getNormal = (x, z, out) => {
    if (street(x, z) === null) return hf.getNormal(x, z, out);
    const h = (dx, dz) => street(x + dx, z + dz) ?? street(x, z), nx = h(-0.5, 0) - h(0.5, 0), nz = h(0, -0.5) - h(0, 0.5), l = Math.hypot(nx, 1, nz);
    out = out ?? { x: 0, y: 1, z: 0 };
    out.x = nx / l; out.y = 1 / l; out.z = nz / l;
    return out;
  };
  f.around = (ax, az, bx, bz) => (bx < x0 || ax > x1 || bz < z0 || az > z1 ? (hf.around ? hf.around(ax, az, bx, bz) : hf) : f);
  return f;
}
