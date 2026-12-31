// The measures of a car of the m2 (Be 8/8 of 2006), one place for all that draw it: body.js, livery.js (outside), ride/carriage.js (inside), ride/stations-plan.js (its
// doors). Pure numbers (Node-safe). Car frame of vehicles.js: x to the right, y over the running surface, z backwards, nose at -LEN / 2.
//
// Length, width, height: vehicles.js. The rest is measured in photos (Commons: front and side at Ouchy, Grancy and in the depot, the saloon) and in a drawn plan of the
// seats ("M2 Fiche Plan interieur"), to some 5 cm.
export const LEN = 15.34, HW = 1.225, TOP = 3.42, BOTTOM = 0.8, FLOOR = 0.95;
/** half the width at height y: upright below the windows, leaning in above, cut off at an angle at the edge of the roof */
const OUTLINE = [[0.8, 1.17], [0.84, 1.21], [0.9, 1.225], [1.45, 1.225], [3.03, 1.145], [3.05, 1.13], [3.33, 0.86], [3.365, 0.82]];
/** how far the front lies behind the foremost point: grille, bumper, lamps, windscreen, the blue edge of the roof */
const FRONT = [[0.8, 0.13], [0.9, 0.085], [0.99, 0.05], [1.2, 0.03], [1.33, 0.03], [1.57, 0.045], [1.74, 0.08], [3.15, 0.44], [3.165, 0.455], [3.33, 0.7], [3.365, 0.8], [3.4, 1.02], [3.42, 1.3]];
const read = (T, y) => { let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const [a, u] = T[i], [b, v] = T[i + 1]; return u + (v - u) * Math.max(0, Math.min(1, (y - a) / (b - a))); };
export const sideX = (y) => read(OUTLINE, y);
export const roofY = (x) => TOP - 0.055 * Math.min(1, Math.abs(x) / 0.82) ** 2;
const BOW = 0.09, CORNER = 0.11;
/** m from the plane of the nose back to the front at (x, y) */
export function frontAt(x, y) {
  const w = sideX(y), a = Math.min(Math.abs(x), w), u = Math.max(0, a - (w - CORNER));
  return read(FRONT, y) + BOW * (a / w) ** 2 + CORNER - Math.sqrt(Math.max(0, CORNER * CORNER - u * u));
}

export const DOORS = [-4.55, 0.05, 4.65], LEAF = 0.65;      // z of the middle of each double door, the width of a leaf
export const DOOR_Y = [0.92, 2.96], DOOR_GLASS = [1.58, 2.86], OUT = 0.03, SLIDE = LEAF - 0.02; // they hang outside on the wall and slide along it
export const GLASS = [1.68, 2.87], HOPPER = 2.52;           // the windows, and the bar across them
/** the panes of a side, [z0, z1]; the first one's front edge leans back with the windscreen: at the sill it begins at CAB[0], at the top at CAB[1] */
export const CAB = [-7.17, -6.88, -5.5];
export const PANES = [[-3.6, -0.9], [1, 3.7], [5.6, 7.25]];
export const SCREEN = [1.76, 3.07], SCREEN_IN = 0.1, DESK = 2;  // the windscreen, m of white beside it, black up to here
/** The seats of the front car as drawn in the plan: [x, z, way one looks (0 forwards, 1 to the right, 2 backwards, 3 to the left), folds up] */
export const SEATS = [
  ...[-1, 1].flatMap((e) => [-3.12, -2.6, -2.08, -1.56].map((z) => [e * 0.93, z, e > 0 ? 3 : 1, true])),
  ...[[1.62, 2], [2.98, 0]].flatMap(([z, to]) => [-0.86, 0.36, 0.86].map((x) => [x, z, to, false])),
  ...[-1, 1].flatMap((e) => [5.85, 6.37, 6.89].map((z) => [e * 0.86, z, e > 0 ? 3 : 1, false])),
];
export const AXLES = [2.05, 3.75, 11.89, 13.59];            // m behind the nose
export const TYRE = 0.48;
