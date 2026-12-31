// Rue Centrale 31, the salmon coloured house at the foot of the Escaliers des Grandes-Roches (w29): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: centrale31.js.
// Walls, sills, parapets, floors, terrace, roofs, awnings: laser survey of 2025. Frames, colours, the corner, the east side, the boards of the tattoo shop: two free photographs of May 2020, one camera fitted to the laser.
// No free picture shows the front west of its last window: the laser met parapets, floors behind them, sills and let-down canvas there; the doors in the loggias, the other shops and the colour of their awnings are assumed.
// Frame: the map (u = x, c = z). Lines of walls are walked with the outside on the right hand; s: metres along the east side from its corner to the street, d: metres before it.
import { makeFrame, subFrame } from './geom.js';

const EAST = [[169.8, -762.25], [159.32, -788.86]], P8 = [169.93, -762.25];
export const CE = {
  // upper walls to the street: turret, bay A, window, bay B, window, bay C, window, cut corner, narrow pilaster
  front: [[146, -756.17], [148.6, -756.15], [153, -756.72], [155.6, -757.05], [160.4, -758.05], [162.7, -758.6], [167.2, -760], [169.44, -760.92], [169.66, -762.22], P8],
  corner: [[145.45, -757.25], [145.62, -756.78], [145.92, -756.38], [146.3, -756.17]], // the turret is round towards number 29, whose front stands 0.9 m behind it
  east: EAST, sills: [498.35, 501.2, 504.15, 507.1],
  windows: [[0, 1.35, 1.3], [2, 1.41, 1.3], [4, 1.14, 1.43], [6, 1.21, 1.43]], // piece of the front, middle, width
  bays: [[1, 0.35, 4.3], [3, 0.44, 4.34], [5, 0.12, 4.27]], // piece, from, to
  loggia: { out: 0.5, deep: 1.1, round: 0.45 }, parapet: { floor: 0.55, foot: 0.86, thick: 0.14, rail: 0.3 },
  balcony: { s: [0, 4.92], out: 1.3, round: [1.15, 0.4] }, bay: { s: [4.92, 8.3], out: 0.79, foot: 497.05, sills: [499.1, 502, 504.95, 507.9], frame: [0.12, 2.95, 0.95], w: 0.5, at: [0.51, 1.535, 2.56] },
  end: 12.95, french: [10.03, 1.52, 1.65], // north end of the main house; windows beside the bay: middle, width, height
  y: { slab: [497.6, 497.9, 498.35], wall: 509, edge: [509.28, 509.45], terrace: 509.4, rail: 510.45, attic: 511.75, tiles: 512.3, foot: 489.6 },
  // terrace: the walls of the attic (0.2 m behind the edge of the tiles), from the turret round to the north side
  attic: [[148.95, -758.62], [157.15, -759.65], [168.4, -762.57], [163.97, -773.87]], turret: [[148.6, -756.15], [148.95, -756.5], [148.95, -758.62]],
  north: [[165.05, -774.3], [160.2, -772.65], [155.3, -771.3], [151, -770.7], [144.75, -770.1]], west: [[144.75, -770.1], [145.45, -757.25]],
  // roof: slopes of 0.52 to 0.53 fitted to the laser (2 to 5 cm); corners where they meet: eaves, ends of the ridge, the turret's own hip
  roof: { NW: [144.99, 512.3, -770.1], NJ: [155, 512.3, -771.05], NE: [163.95, 512.3, -773.78], SE: [168.4, 512.3, -762.41], SJ: [157.2, 512.3, -759.44], V: [149.05, 512.3, -758.4], T1: [149.05, 512.3, -756.2], Ta: [145.06, 512.3, -757.3], Tb: [145.4, 512.3, -756.45], Tc: [145.95, 512.3, -756.08], A: [151.29, 515.5, -764.6], AN: [155, 515.5, -764.9], AS: [157.2, 515.5, -765.4], B: [160.4, 515.5, -766.35], P: [147.1, 513.33, -757.9], R: [147.1, 513.33, -760.1] },
  flat: [[152.2, 514.9, -760.9], [161.9, 514.9, -762.75], [161.9, 515.1, -765.8], [160.4, 515.15, -766.4], [152.2, 515.15, -764.6]], block: [[155, -769.35], [155.25, -766.55], [159.3, -767.2], [158.9, -770.15]], blockTop: 514.79,
  chimneys: [[154.72, 155.55, -767.84, -766.94, 516.05], [161.94, 162.42, -766.56, -765.91, 515.48], [163.96, 164.35, -765.98, -765.39, 514.54], [151.5, 152.03, -764.65, -763.54, 515.9], [145.2, 145.8, -765.5, -764.75, 513.7]], fan: [158.4, -763.2, 515.8], flue: [145.2, -764.3, 515.15],
  lights: [[148.6, -766], [148.6, -763.1], [150.6, -761.7], [152.3, -767.7], [152.1, -766.1], [160.8, -769.5], [163.4, -763.9]],
  // wing round the court: walls, rows of windows [from, to] between pale piers, sills, heads, edge of the roof
  wing: { north: [[159.34, -788.86], [141.85, -784.92]], west: [[141.85, -784.92], [143.15, -777.5]], courtN: [[143.15, -777.5], [153.8, -779.88]], courtE: [[153.8, -779.88], [156.4, -775]], south: [[156.4, -775], [158.2, -775.5]], step: [[158.2, -775.5], [160.2, -772.65]],
    units: { east: [[13.9, 16], [16.3, 18.95], [19.25, 21.85], [22.15, 24.8], [25.1, 27.8]], north: [[0.65, 3.7], [4, 7.15], [7.45, 10.6], [10.9, 14.05], [14.35, 17.35]], courtN: [[0.35, 3.5], [3.8, 6.95], [7.25, 10.4]], courtE: [[0.3, 2.55], [2.85, 5.1]] }, rows: [[499, 501.15], [502.5, 504.7]], top: 505.4, edge: 505.55, grey: 497.3 },
  low: { ring: [[155.3, -771.3], [160.2, -772.65], [158.2, -775.5], [156.4, -775]], y: 501.6, bow: [[156.35, -775.05], [155.55, -774.6], [155.1, -773.9], [154.87, -773.1], [155, -772.4], [155.3, -771.35]] }, // terrace between house and wing; its round balcony over the court
  // ground floor: it stands back 1.3 m under the first (glass, canvas and pavement in the laser all end there); its pieces from pier to pier, plinth, head of the shop windows, let-down awnings [y at the shop, how far out, y at the edge],
  // doors set back [from, to, depth, floor]: that of the house and that of the shop at the corner
  shops: { at: [[145.5, -757.47], [148.98, -757.51], [152.48, -757.96], [156.11, -758.48], [159.44, -759.18], [162.81, -760], [166.16, -761.04], [169.2, -762.24]], plinth: [490.35, 490.55, 490.85, 490.95, 491.25, 491.5, 491.97], head: [493.9, 494.45, 494.45, 494.45, 494.45, 494.45, 494.5],
    awnings: { 0: [493.99, 1.48, 492.46], 1: [494.56, 1.49, 492.95], 2: [494.57, 1.54, 492.91], 4: [494.36, 2.25, 493.53], 5: [494.35, 2.2, 493.52] }, doors: { 3: [0.4, 2.75, 1.15, 490.9], 6: [0.2, 1.34, 0.95, 491.45] } },
  mezzanine: [495.6, 497], sill: 495.3, board: [494.6, 495.15], pillar: [[169.2, -762.24], P8], pillarEnd: 0.75, set: -0.1, // set: how far the ground floor of the east side stands behind the wall over it
  eastShops: { windows: [[1, 6.1], [7.05, 10.75]], door: [7.12, 8.15], entrance: [13, 14.7, 494.95], hatch: [16.05, 18.5, 494.45, 496.9], lamps: [[13.25, 14.45, 494.72], [16.5, 18.1, 494.36]], low: [[20.55, 2.1], [23.5, 2.1], [26.45, 2.1]] },
  boards: { south: ['PIERCING', 0.04, 3.22], east: [['ETHNO TATTOO', 1.3, 5.9], ['PIERCING', 7.35, 10.5]], others: [[1, 'FLASH DANCE'], [4, 'IGOKAT']] },
};
export const ceFrame = () => makeFrame([0, 0], [1, 0], [0, 1]);
/** The frame of the wall from a to b (u along it, c out of it) and its length. */
export const ceSide = (F, [a, b]) => [subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]), Math.hypot(b[0] - a[0], b[1] - a[1])];
/** Place on the map s m along the east side, d m before it. */
export const ceEast = (s, d) => { const [a, b] = EAST, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [a[0] + t[0] * s - t[1] * d, a[1] + t[1] * s + t[0] * d]; };
/** Outline of a balcony on its wall from u0 to u1, `out` m before the line; it begins at c0 and ends at c1, both ends round (their length along the wall r0, r1). */
export function ceBow(u0, u1, out, [r0, r1], c0 = 0, c1 = 0, n = 6) {
  const arc = (u, r, c, s) => Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI / 2) * (i / n); return [u + s * r * (1 - Math.cos(a)), c + (out - c) * Math.sin(a)]; }); return [...arc(u0, r0, c0, 1), ...arc(u1, r1, c1, -1).reverse()];
}

export const ceAt = () => [[158, -764], [150, -782]];
/** What goes of the surveyed block: main house, wing, the low terrace between them. To the west the ring follows the wall the house shares with number 29; the wall of its terrace towards the court stays. */
export const ceHide = () => [[146.05, -755.2, 145.35, -756.2, 145.5, -759.4, 145.35, -764.3, 144.75, -769.4, 144.3, -770.6, 143.4, -772.9, 143.3, -777.3, 142.6, -777.3, 141.2, -785.2, 141.4, -785.6, 159.9, -789.8, 165.7, -775.2, 171.6, -763.2, 170.6, -760.6, 162, -757.2, 152, -755.2]];
/** The survey's volume follows the ground floor on the map; here the corner pillar and the east side, which stand 0.3 to 0.9 m further out. */
export function ceColliders() {
  const ring = [CE.pillar[0], P8, ceEast(CE.pillarEnd, 0), ceEast(CE.pillarEnd, CE.set), ceEast(CE.end, CE.set), ceEast(CE.end, 0), ceEast(28.6, 0), ceEast(28.6, -3), ceEast(3, -3)];
  return { decks: [], rails: [], solids: [{ ring, y0: 488, y1: 505.4, kind: 'building' }] };
}
