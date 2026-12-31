// Eye hospital Jules-Gonin, the new wing along the Avenue de France (w28): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: eye-hospital.js.
// Outline, heights, roofs, sills of both ends, the gap in the plants before the garage: laser survey of 2025. Glass skin, windows, ribbon, eye, letters, louvres, glazed link:
// one free photograph from the corner of the Avenue de Beaulieu, measured with the corners of the laser survey. Nobody published a picture of the south-east end and of the garage door.
// Frame: s along the avenue from the north-west corner, y up, c outward to the avenue.
import { makeFrame, subFrame } from './geom.js';

const A = (34.62 * Math.PI) / 180, T = [Math.cos(A), Math.sin(A)];
export const EH = {
  frame: { o: [-917.256, -1170.347], t: T, n: [-T[1], T[0]] }, long: 56.4, deep: 14.73, foot: 495.4,
  top: 511.03, coping: 510.95, box: 501.36, // the white box from its underside to its parapet
  skin: { s: [1.47, 55.16], y: [503.12, 510.6], louvre: [502.75, 510.95], joint: 1.96, step: 1.52, n: 35, wall: -0.67, floor: [506.84, 506.92], fin: 0.18 },
  window: { w: 1.13, rows: [[503.83, 505.36], [507.49, 509.03]] },
  ribbon: { y: [500.32, 501.36], c: -0.29, s: [0.44, 55.96] },
  garage: [36.1, 42.3, 495.4, 498.9], vents: { s: [3.87, 6.55, 9.23, 11.92], w: 0.5, y: [497.5, 498.03] },
  text: { s: 1.81, h: 0.3, lines: [['Fondation Asile des Aveugles', 499.15, 4.73], ['Hôpital Ophtalmique Jules-Gonin', 498.75, 5.43]] },
  // the eye: distance from the corner of the house and height, the same on both walls
  eye: {
    brow: [[0, 499.57], [0.24, 499.57], [0.47, 499.53], [0.7, 499.47], [1.01, 499.34], [1.31, 499.17], [1.32, 499.67], [1.05, 499.79], [0.77, 499.89], [0.39, 499.97], [0, 499.99]],
    iris: [[0, 498.46], [0.13, 498.46], [0.28, 498.5], [0.47, 498.61], [0.62, 498.77], [0.69, 499.03], [0.62, 499.29], [0.47, 499.46], [0.24, 499.57], [0, 499.57]],
    lid: [[0, 498.3], [0.31, 498.33], [0.62, 498.39], [1.01, 498.55], [1.33, 498.74], [1.33, 498.88], [1.01, 498.69], [0.62, 498.53], [0.31, 498.44], [0, 498.41]],
  },
  // windows of the ends: middle c, sill, head; `shut`: a panel instead of the glass
  west: [{ c: -7.93, w: 1.2, y: [506.4, 508.95] }, { c: -7.93, w: 1.2, y: [502.75, 505.32], shut: true }],
  east: [[-3.48, 502.75], [-5.58, 502.75], [-7.83, 502.75], [-5.58, 506.4], [-7.83, 506.4], [-10.03, 506.4]].map(([c, y]) => ({ c, w: 1.2, y: [y, y + 2.55] })),
  // glazed link to the old hospital, between c0 and the wing; [s of its glass, ground, back wall c]
  // bars: height, how far they stand out before the glass (south-east: a deeper one over the door to the terrace)
  link: { west: { s: 0.52, y: 498.6, c: -19.85, bars: [[502.72, 0.12], [506.3, 0.12], [509.93, 0.12]] }, east: { s: 55.88, y: 501.8, c: -19.42, bars: [[506.3, 0.12], [508.9, 0.24], [509.95, 0.12]] }, step: 1.27, parapet: [0.65, 0.55] },
  // the low roof lies between parapets, a curb and the wall under the link's roof; before the high one the parapet is narrower
  roof: { low: 509.97, high: 510.84, front: -1.28, highFront: -1.08, west: 1.5, step: [35.3, 35.57], back: -14.05, link: -14.45, east: 54.92 },
  lights: { strip: [10, 42.9, -19.6, -18.3], tilt: [511.02, 511.14], box: [46.15, 47.9, -19.17, -17.52], duct: [48.68, 49.02, -18.92, -15.13], y: 511.2 },
  vents2: [[48.28, 48.75, -3.17, -2.7, 512.45], [41.64, 42.36, -7.9, -7.06, 511.74]],
};
export const ehFrame = () => makeFrame(EH.frame.o, EH.frame.t, EH.frame.n);
/** Frames of the two ends, u from left to right as seen from outside: from the back to the front in the north-west, from the front to the back in the south-east. */
export const ehWest = (s = 0, c = -EH.deep) => subFrame(ehFrame(), s, c, 0, 1);
export const ehEast = (s = EH.long, c = 0) => subFrame(ehFrame(), s, c, 0, -1);
const ring = (P) => { const F = ehFrame(); return P.map(([s, c]) => { const p = F(s, 0, c); return [p[0], p[2]]; }); };
export const ehAt = () => ring([[20, -7], [45, -7]]);
/** What goes of the surveyed block: the wing and the link. The old hospital behind keeps its walls and its eaves, whose triangles have their middle up to 0.6 m before the wall;
 *  the notch at s 18 takes the last strip of the link's flat roof. */
export const ehHide = () => [[[-0.7, 0.7], [57, 0.7], [57, -14.6], [-0.7, -14.6]], [[-0.1, -14.5], [56.15, -14.5], [56.15, -19], [18.6, -19], [18.4, -19.8], [17.4, -19.8], [17.2, -19], [-0.1, -19]]].map((r) => ring(r).flat());
/** The survey's volume ends 0.4 m before the south-east wall. */
export const ehColliders = () => ({ decks: [], rails: [], solids: [
  { ring: ring([[0, 0], [EH.long, 0], [EH.long, -EH.deep], [0, -EH.deep]]), y0: 494, y1: EH.top, kind: 'building' },
  { ring: ring([[EH.link.west.s, -14], [EH.link.east.s, -14], [EH.link.east.s, EH.link.east.c], [EH.link.west.s, EH.link.west.c]]), y0: 494, y1: EH.top, kind: 'building' },
] });
