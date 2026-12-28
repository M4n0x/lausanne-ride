// Mouths of public car parks that lie under a terrace, a park or a court (w20): Bellefontaine, Hôpitaux, Chauderon, Rôtillon, Centre, Borde, Navigation, Valentin, Centre west, Saint-François, Métropole. Owner: hero-palud. Each stood shut in the game: a retaining wall
// or a garage door where one drives in. No house of the survey belongs to them, so they are no entries of known.js: PARKS below is the list, and index.js, colliders.js, subways/openings.js
// (walls and houses give way: `bodies`) and terrain/ground-shader.js (HOLES) read it. The ground of the grid is what lies on the roof and stays; the floor inside runs under it.
// Laser 2025: lines of the fronts, parapets, edges of the bands, ground before and as far under the roof as the laser saw. Photos of the city (about 2012): pillars, boards, letters, bars, colours; their scale
// from the laser heights. ASSUMED in all: everything deeper than some 3 m (columns, back wall, lamps), the undersides of the bands (photo only, ± 15 cm), signs on posts to some decimetres.
// Frame of each: u along the front, left to right as seen from the street, c outward. ring: outline of the hall in (u, c); shut: which of its sides are walls.
import { makeFrame } from './geom.js';

export const at = (P, u, c) => { const [tx, tz] = P.t; return [P.o[0] + tx * u - tz * c, P.o[1] + tz * u + tx * c]; };
const unit = (x, z) => { const l = Math.hypot(x, z); return [x / l, z / l]; };

export const PARKS = {
  // Avenue de Rumine / Georgette, under the terrace: open on both sides of its corner, the way out at the west end of the drive along the front
  parkBellefontaine: {
    o: [364.5, -291.85], t: unit(11.65, 6.25), ring: [[0, 0], [13.25, 0], [13.41, -9.4], [-5.5, -9.4], [-5.5, 4.05], [-0.45, 4.05]], shut: [2, 3, 4], dark: [3], ceil: 485.1, soffit: 484.95, top: 486.3,
    floor: (u, c) => 482.54 - 0.034 * u - 0.027 * Math.min(c, 0), corner: [13.25, 0], end: [13.5, -14.9],
    pillars: [[12.85, -0.42, 0.36], [6.1, -0.32, 0.27], [0.25, -0.32, 0.27], [13.0, -7.1, 0.27], [3.2, -5, 0.2], [8.4, -5, 0.2]], island: [11.2, 14.1, -3.45],
    rects: [[-0.5, 14, -9.4, 0.7], [-5.5, 0.4, -9.4, 4.05]], open: [[[-0.2, 0], [13.25, 0]], [[13.25, 0.3], [13.41, -9.3]], [[-0.45, 4.05], [0, -0.3]]], cut: [482, 487], way: [[17.5, -2.2], [14.6, -1.8], [10.5, -2.4], [6, -3], [5.2, -7]],
  },
  // CHUV, Avenue de Beaumont: two open storeys round a blunt corner under the parking deck
  parkHopitaux: {
    o: [866.98, -1198.3], t: unit(3.57, -5.9), ring: [[0, 0], [6.9, 0], [10.4, -3.45], [9.8, -9], [0, -9]], shut: [2, 3, 4], ceil: 581.92, soffit: 581.8, top: 585.35,
    floor: (u) => 579.45 + 0.066 * u, corner: [6.9, 0], end: [10.4, -3.45], upper: { sill: 582.7, floor: 582.15, ceil: 584.1, roof: 584.55, deep: -5.2 },
    pillars: [[3.0, -0.25, 0.19], [5.5, -0.25, 0.19], [8.1, -1.45, 0.19], [10.0, -3.4, 0.19], [3.4, -5.4, 0.2], [7.2, -5.6, 0.2]], arms: [-1.1, [0.35, 2.75], [3.25, 5.2]],
    rects: [[0, 6.9, -9, 0.7], [6.9, 10.4, -9, (u) => 7.75 - u]], open: [[[-0.1, 0], [6.9, 0]], [[6.9, 0], [10.4, -3.45]]], cut: [579, 586.5], way: [[10.5, 3], [7.2, 0.8], [6.6, -2.2], [5.8, -4.6], [5.2, -7.2]],
    holes: [[-0.1, 7.1, 0.15, -3], [5.87, -1.05, 9.73, -4.86, 2.15]], hole: [584.35, 578], aprons: [[-1.25, 1.9, 0, 2.1]],
  },
  // Rue de Genève 28, under the planted terrace of the Place Chauderon: two lanes out, one in
  parkChauderon: {
    o: [-629.3, -961.8], t: unit(3.4, -11.4), ring: [[0.95, -0.9], [12.25, -0.9], [12.25, -10.5], [0.95, -10.5]], shut: [1, 2, 3], ceil: 485.1, soffit: 484.85, top: 490.24,
    floor: () => 482.9, front: -0.9, planter: { soffit: 488.75, c: 0.3 }, pillars: [[8.0, -0.95, 0.27], [8.0, -5.6, 0.22]], arms: [-2.1, [1.6, 3.7], [5.6, 7.7]],
    rects: [[0.95, 12.25, -10.5, -0.2]], open: [[[0.6, -0.9], [12.5, -0.9]]], cut: [482.3, 492], deep: 1.4, way: [[9.6, 6], [9.4, 1.5], [9.35, -2], [9.35, -5], [9.3, -8.3]],
    holes: [[0.95, 12.25, 0.4, -3]], hole: [490.02, 482.5], aprons: [[0.95, 2.1, -0.2, 2]], ahead: 2.6, eaves: [[0, 0.3], [12.45, 0.3], [12.22, 3], [0, 3]], eavesY: [489, 491.2],
  },
  // Rue Centrale, between two of the yellow houses, under their court
  parkRotillon: {
    o: [110.2, -739.6], t: [-1, 0], ring: [[0.95, 0], [8.5, 0], [8.5, -11.9], [0.95, -11.9]], shut: [1, 2, 3], ceil: 489.98, soffit: 489.9, top: 490.2,
    floor: (u, c) => { const a = 487.45 - 0.042 * (u - 1); return a + (487.92 - a) * Math.min(1, Math.max(0, -c) / 5); }, pillars: [[2.9, -5.5, 0.18], [6.9, -5.5, 0.18]], board: [0.3, 9.1, 489.42, 490.06], mast: [8.4, 3.55],
    rects: [[0.95, 8.5, -11.9, 0.8]], reach: 1.95, house: [[0.9, 0.95], [8.55, 0.95], [8.55, -12], [0.9, -12]], houseY: [486.6, 489.96], holes: [[0.95, 8.5, 0.02, -11.9]], hole: [489.95, 486.5], open: [], way: [[4.6, 6], [4.6, 2], [4.7, -2], [4.8, -5], [4.8, -9]],
  },
  // Place Chauderon / Rue de Genève, the ramp of the Parking du Centre between two parapets, down under the square; a gantry with the board over its head. u runs from the house (east) outward
  parkCentre: {
    o: [-580.75, -869.45], t: unit(-0.933, -0.36), ring: [[0.42, 0], [4.72, 0], [4.72, -9.5], [0.42, -9.5]], shut: [1, 2, 3], bend: true, ceil: 479.36, soffit: 479.3, top: 480.3,
    floor: (u, c) => 477.44 + 0.19 * Math.max(c, -5), pillars: [], ramp: 12.3, inner: 4.45, square: 479.51, gantry: [12.2, 482.15], rects: [[0.42, 4.72, -9.5, 0.3]], open: [[[-0.6, 0], [5.7, 0]]], cut: [476.5, 482], ahead: 13, deep: 1.3,
    holes: [[0.3, 4.9, 0.05, -6]], hole: [479.32, 476], way: [[2.6, 14], [2.6, 6], [2.6, 0], [2.6, -4], [2.6, -7.5]],
  },
  // --- six more (w20, second round)
  // Under the park beside the Rue de la Borde: one high bay (laser: street 516.2, lower edge of the band 521.0, its top 525.6), boards on a beam 3 m inside, the way down behind it
  parkBorde: {
    o: [-52.7, -1406.6], t: unit(-0.5, -7), ring: [[0.15, 0], [7.0, 0], [7.0, -10], [0.15, -10]], shut: [1, 2, 3], ceil: 520.95, soffit: 520.9, top: 525.55, inner: 518.75,
    floor: () => 516.2, pillars: [[7.1, -0.3, 0.3], [3.9, -3.1, 0.2]], rects: [[0.15, 7.0, -10, 0.3]], open: [[[0, 0], [7.2, 0]]], cut: [515.5, 520.85], ahead: 0.5, deep: 3,
    house: [[0.1, 0.6], [7, 0.6], [7, -3], [0.1, -3]], houseY: [515.5, 520.85], houseless: true, aprons: [[-0.1, 7.2, -3.1, 0.3]], hole: [525.45, 515.3], isle: [3.9, -2.6, 0.7], things: [[3.9, -1.2, 0.25, 1.4], [3.9, 0.35, 0.08, 1.6]], way: [[5.2, 9], [5.4, 4], [5.5, 0], [5.5, -4], [5.4, -8.2]],
  },
  // Place de la Navigation (Parking du Port d'Ouchy): the ramp from the Avenue de Rhodanie under a parapet that carries a pergola (laser: roadway 372.5, band 375.2 to 376.6, pergola 378.9)
  parkNavigation: {
    o: [-844.1, 660.9], t: unit(-2.4, 8.4), ring: [[0.2, 0], [8.7, 0], [8.7, -9.2], [0.2, -9.2]], shut: [1, 2, 3], ceil: 375.18, soffit: 375.15, top: 376.6,
    floor: (u, c) => 373.0 - 0.045 * u + 0.07 * Math.min(c, 0), pillars: [], rects: [[0.2, 8.7, -9.2, 0.3]], open: [[[-0.2, 0], [9.0, 0]]], cut: [370.5, 375.1], deep: 2.3, pergola: 378.9, house: [[0.1, -3], [8.8, -3], [8.8, -12.3], [0.1, -12.3]], houseY: [370.5, 375.3], houseless: true,
    aprons: [[0, 8.8, -2.6, 0.3]], hole: [375.22, 370.5], way: [[-2, 11], [1.5, 5.5], [4.2, 0], [4.4, -4], [4.4, -7.8]],
  },
  // Rue du Valentin 15: flat white roof with a pale blue edge before the houses (laser: 18 m long, top 512.95, 2 m before its pillars; street 507.8 to 509.1), hall below, partly under the orange house
  parkValentin: {
    o: [-179.74, -1057.8], t: unit(0.53, -0.848), ring: [[0.15, 0], [17.4, 0], [17.4, -9], [0.15, -9]], shut: [1, 2, 3], ceil: 512.0, soffit: 511.8, top: 512.95, roof: [-0.5, 18.0, 2.1], strips: [0.15, 9, 17.4],
    floor: (u) => 507.82 + (u < 9 ? 0.098 * u : 0.882 + 0.045 * (u - 9)), pillars: [[0.35, -0.05, 0.3], [7.2, -0.05, 0.3], [17.1, -0.05, 0.34], [7.2, -4.8, 0.22], [13.6, -5.2, 0.22]], rects: [[0.15, 17.4, -9, 0.25]], open: [[[0, 0], [17.5, 0]]], cut: [507, 511.9], deep: 1,
    house: [[0.1, 1.5], [17.5, 1.5], [17.5, -8.9], [0.1, -8.9]], houseY: [506.8, 511.95], holes: [[0.1, 17.5, -0.4, -9.1]], hole: [512.12, 506], things: [[2.6, -0.4, 0.06, 0.8], [4.4, -0.4, 0.06, 0.8], [9.0, -0.5, 0.06, 0.8], [14.2, -0.5, 0.06, 0.8]], lid: [[0.1, 1.35, -9.1, -4.6], [1.35, 5.6, -9.1, -8]], shops: [569, [[0, 2.5], [17.8, 2.5], [17.8, -4], [0, -4]]], way: [[11.6, 6], [11.4, 2.5], [11.2, -1], [11.2, -4], [11.2, -7.2]],
  },
  // Voie du Chariot, the west ramp of the Parking du Centre: down between two pale parapets into a rounded end, there under the square (laser: 479.2 to 476.8, parapets 480.1)
  parkCentreOuest: {
    o: [-646.3, -856.2], t: unit(-0.326, 0.945), ring: [[0.1, -1.0], [0.5, -2.3], [1.2, -3.0], [2.1, -3.3], [3.0, -3.3], [4.5, -2.1], [4.5, -11], [0.1, -11]], shut: [5, 6, 7], curve: 5, ceil: 478.75, soffit: 478.7, top: 480.1,
    floor: (u, c) => 477.1 + (c > 0 ? 0.2 : 0.12) * c, pillars: [], walls: [[-0.25, 0.1, -1.6, 12.9], [4.5, 4.85, -2.6, 13.2]], rects: [[0.1, 4.5, -11, 7.9]], open: [[[-0.9, 0], [5.5, 0]]], cut: [474, 481], ahead: 5.7, deep: 3.9,
    holes: [[-0.1, 4.75, 7.9, -3.75]], paving: true, fill: [[0.1, 4.5, 0, 7.9], [0.1, 4.5, -4.6, 0]], hole: [479.6, 474], way: [[2.3, 13], [2.3, 7], [2.3, 2], [2.3, -2], [2.3, -5], [2.3, -9]],
  },
  // Rue du Grand-Chêne, east ramp of the Parking Saint-François under its own deck, and the filling station before it (laser: ramp 494.4, deck 497.3, roof of the station 500.1, its two masts, pumps)
  parkSaintFrancois: {
    o: [-261.1, -655.9], t: [1, 0], ring: [[0.1, 0], [3.35, 0], [3.35, -8.5], [0.1, -8.5]], shut: [1, 2, 3], ceil: 496.85, soffit: 496.8, top: 497.45,
    floor: (u, c) => 494.45 + 0.08 * c, pillars: [], rects: [[0.1, 3.35, -8.5, 0.3]], open: [[[-0.1, 0], [3.6, 0]]], cut: [492, 496.75], mast: [-1.0, 13.5], station: { roof: [[-17.0, 12.6], [-11.7, 13.8], [-11.0, 10.1], [-16.3, 8.9]], y: 499.5, top: 500.15, ground: 496.95 },
    eaves: [[-17.5, 13.0], [-11.3, 14.3], [-10.5, 10.0], [-16.7, 8.5]], eavesY: [494, 500.05],
    aprons: [[0, 3.45, -2.3, 0.3]], hole: [497.12, 490], way: [[1.6, 12], [1.7, 6], [1.7, 1], [1.7, -3], [1.7, -6.8]],
  },
  // Rue de Genève, the Métropole: open ground floor on round columns (laser: floor 479.45 at least 3 m far in, lower edge of the front 483.7), the way in behind the second and third. The ground of the grid holds the
  // trench of the tram's building site of 2025 before the front: the floor lies over it as far as the street
  parkMetropole: {
    o: [-490.4, -885.7], t: unit(0.938, 0.345), ring: [[0.5, 0], [29.3, 0], [29.3, -5], [12.5, -5], [12.5, -11.5], [3.5, -11.5], [3.5, -5], [0.5, -5]], shut: [1, 2, 3, 4, 5, 6, 7], ceil: 483.75, soffit: 483.7, top: 484.5,
    floor: () => 479.42, pillars: [[1.0, -0.65, 0.42], [5.0, -0.65, 0.42], [13.2, -0.65, 0.42], [21.2, -0.65, 0.42], [28.7, -0.65, 0.42]], round: true, rects: [[0.5, 29.3, -5, 3.3], [3.5, 12.5, -11.5, -4.9]], things: [[6.2, -4, 0.25, 1.4], [6.2, -2.1, 0.08, 1.6]], fill: [[0.2, 29.6, -0.1, 3.3]], shops: [742, [[0, 3], [29.8, 3], [29.8, -4], [0, -4]]],
    open: [], house: [[0.35, 1.6], [29.5, 1.6], [29.5, -11.6], [0.35, -11.6]], houseY: [478, 483.72], holes: [[0.3, 29.5, 1.5, -11.7]], hole: [482.9, 476], way: [[9, 9], [9, 5], [9, 1], [9, -3], [8.6, -6], [8.4, -9.6]],
  },
};
/** Shops and signs of the survey's data that stood in the mouths: parts of houses that lose these and their doors, nothing else (buildings/hide.js). */
export const goneShops = () => Object.values(PARKS).filter((P) => P.shops).map((P) => ({ id: P.shops[0], ring: P.shops[1].flatMap(([u, c]) => at(P, u, c)), details: true, noShops: true }));
export const parkFrame = (k) => { const P = PARKS[k]; return makeFrame(P.o, P.t, [-P.t[1], P.t[0]]); };
/** Ground that must not be seen: the step of the grid up to the roof, where it runs askew to the front, and the heap it makes at the foot of the wall beside it (`aprons`: level with the street in truth): [x, z, x, z, half width, top, bottom] (terrain/ground-shader.js). */
export const HOLES = Object.values(PARKS).flatMap((P) => [...(P.holes ?? []), ...(P.aprons ?? []).map(([a, b, c0, c1]) => [a, b, c1, c0])].map(([a, b, c, d, w]) => (w ? [...at(P, a, b), ...at(P, c, d), w, ...P.hole] : [...at(P, a, (c + d) / 2), ...at(P, b, (c + d) / 2), (c - d) / 2, ...P.hole])));

/** Does the triangle with the corners p[a …], p[b …], p[c …] (x, y, z) of a paved square hang into the mouth of the Parking du Centre? The square's own mesh runs down into its ramp and up again behind the front (roads/build.js). */
const SQUARE = Object.values(PARKS).filter((P) => P.square || P.paving).flatMap((P) => P.holes.map((h) => ({ P, F: makeFrame(P.o, P.t, [-P.t[1], P.t[0]]), h })));
export function inMouth(p, a, b, c) {
  for (const { P, F, h: [u0, u1, c1, c0] } of SQUARE) {
    if (Math.abs(p[a] - P.o[0]) > 20 || Math.abs(p[a + 2] - P.o[1]) > 20) continue;
    for (let i = 0; i <= 4; i++) for (let j = 0; i + j <= 4; j++) { const q = [0, 1, 2].map((k) => (p[a + k] * i + p[b + k] * j + p[c + k] * (4 - i - j)) / 4), [u, , e] = F.inv([q[0], 0, q[2]]); if (u > u0 && u < u1 && e > c0 && e < c1 && q[1] < P.hole[0]) return true; }
  }
  return false;
}

/** An upright body over a four-sided plan, as subways/cut.js makes them: { box, planes }. */
function body(R, y0, y1) {
  let area = 0; for (let i = 0; i < 4; i++) { const p = R[i], q = R[(i + 1) % 4]; area += p[0] * q[1] - q[0] * p[1]; }
  const sg = Math.sign(area), X = R.map((p) => p[0]), Z = R.map((p) => p[1]), planes = R.map((p, i) => { const q = R[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = (sg * (q[1] - p[1])) / l, c = (-sg * (q[0] - p[0])) / l; return [a, 0, c, -a * p[0] - c * p[1]]; });
  return { planes: [...planes, [0, 1, 0, -y1], [0, -1, 0, y0]], box: [Math.min(...X), y0, Math.min(...Z), Math.max(...X), y1, Math.max(...Z)] };
}
/** What gives way to the mouths: retaining walls (`walls`) along the open fronts, 1.4 m deep and more where the wall runs askew, and of the houses the block over the Rôtillon (`house`) and the slab that hung out over the planter at Chauderon (`eaves`; the laser has the planter's edge there and nothing before it). */
export const wallBodies = () => Object.values(PARKS).flatMap((P) => P.open.map(([a, b]) => { const [x, y] = unit(b[0] - a[0], b[1] - a[1]), n = [-y, x], d = P.deep ?? 0.9, e = P.ahead ?? 0.9; return body([[a, e], [b, e], [b, -d], [a, -d]].map(([p, e]) => at(P, p[0] + n[0] * e, p[1] + n[1] * e)), ...P.cut); }));
export const houseBodies = () => Object.values(PARKS).flatMap((P) => [[P.house, P.houseY], [P.eaves, P.eavesY]].filter(([r]) => r).map(([r, y]) => body(r.map(([u, c]) => at(P, u, c)), ...y)));
export const within = (R, u, c) => { let hit = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [a, b] = R[i], [p, q] = R[j]; if (b > c !== q > c && u < ((p - a) * (c - b)) / (q - b) + a) hit = !hit; } return hit; };
