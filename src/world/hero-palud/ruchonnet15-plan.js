// Avenue Louis-Ruchonnet 15 and 17, the yellow corner house with the mansard roof over the museums' square (w33): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: ruchonnet15.js.
// Walls, eaves, the bell-cast mansard and its dormers, upper roof, chimneys, the low annex between the wings, terrace and glass roof over the yard: laser survey of 2025. West and south side: two free photographs (December 2019 and April 2026), each wall
// laid flat with a camera solved on the laser's corners (4 cm): windows, guards, sills, fields and strips, pilasters, dormers, blinds, downpipes, bands of windows of the annex. Colours of the upper roof, café umbrellas: aerial photograph of 2023.
// No free picture shows the avenue and the yard. There the laser gives eaves, dormers, the middle part without eaves with its low gable, the bay with the balcony, and - from points that went through the panes - the axes and sills of the
// windows over the yard and the shop windows along the avenue. Assumed: that these windows look like the ones on the west side, their fields and strips, how the shops are divided and framed, the two upper windows of the bay, the guards of terrace
// and balcony, posts under the glass roof, windows of the newer end (17) towards the avenue and the garden.
// Frame F: u east along the south front, c out of it to the square (south); w = -c is the way north along the sides. The wing along the avenue has its own frame N, turned by 11.6°: u east along the avenue, c into the house. The south front itself runs 1.6° askew.
import { makeFrame } from './geom.js';

const RAD = Math.PI / 180, turned = (o, deg) => makeFrame(o, [Math.cos(deg * RAD), Math.sin(deg * RAD)], [-Math.sin(deg * RAD), Math.cos(deg * RAD)]);
export const rfFrame = () => turned([-623.305, -449.885], 20.15), rfNorth = () => turned([-621.64, -485.12], 31.76);
/** A place of the avenue's frame in the frame of the house. */
export const rfN = (() => { const F = rfFrame(), N = rfNorth(); return (u, c) => { const p = F.inv(N(u, 0, c)); return [p[0], p[2]]; }; })();

const WIDE = 13.35, FRONT = (u) => -0.22 + 0.0281 * u, NW = { end: 1.7, deep: 10.87, step: 10.2, back: 8.9 };
/** where a line of the avenue's frame (c = const) meets a side u = const of the south wing: [u, c] */
const meet = (u, c) => { const [a, b] = [rfN(0, c), rfN(20, c)], k = (u - a[0]) / (b[0] - a[0]); return [u, a[1] + (b[1] - a[1]) * k]; };
const INNER = meet(0, NW.back), EAST = meet(WIDE, 0);

export const RF = {
  y: { foot: 452.2, base: 461.23, frieze: 467.1, soffit: 467.66, board: [467.72, 467.86], ridge: 472.56 },
  // the bell-cast mansard: heights from the gutter to its upper edge and how far before every wall the tiles lie there (medians of the laser between the dormers): old wings (walls 0 west, 1 south, 2 yard, 3 avenue, 7 recess), newer end with its straighter foot
  // (8 avenue, 4 west, 5 south); from which height on the tiles are cut out round the dormers; the strip of sheet on their upper edge: how far in it goes, its height
  mansard: { old: { y: [467.86, 468.02, 468.2, 468.4, 468.62, 468.9, 469.3, 470.1, 470.9, 471.52], 0: [1.42, 1.06, 0.9, 0.68, 0.52, 0.35, 0.17, 0, -0.12, -0.25], 1: [1.42, 1, 0.8, 0.61, 0.47, 0.24, 0.1, -0.01, -0.1, -0.24], 2: [1.38, 1.02, 0.81, 0.57, 0.4, 0.21, 0.08, -0.08, -0.2, -0.28], 3: [1.26, 0.89, 0.69, 0.44, 0.29, 0.11, -0.08, -0.21, -0.25, -0.4], 7: [1.42, 1, 0.8, 0.61, 0.47, 0.24, 0.1, -0.01, -0.1, -0.24] }, under: 1,
    newer: { y: [467.86, 468.02, 468.38, 468.58, 469, 470.2, 470.8, 471.1, 471.47], 8: [1.18, 0.84, 0.26, 0.1, 0.02, -0.06, -0.1, -0.12, -0.28], 4: [1.28, 0.93, 0.42, 0.2, 0.09, 0.04, -0.03, -0.06, -0.16], 5: [1.05, 0.7, 0.16, -0.05, -0.15, -0.2, -0.25, -0.28, -0.4] }, cut: 3, lid: 6, sheet: [0.24, 471.59] },
  // upper roof: ends of the ridge over the south wing [u, c]; ridge along the avenue [c]; the newer end has a flat top [from u, c, c]; coping between old and new, line and width; roof over the middle part: ridge height, slope
  upper: { south: [6.675, -6.7], north: [6.675, -25.6], avenue: 4.3, top: [6.2, 4.3, 6.35, 472.59], coping: [[9.45, 1, 471.9], [9.55, 3, 472.62], [9.65, 5, 472.93], [9.7, 6.2, 472.72], [9.75, 7.2, 472.45], [9.9, 10.2, 471.68]], cross: [472.54, 0.42], light: [2.5, 5.2, -18.1, -16.8, 0.35] },
  // windows: width of the opening, storeys [sill, head] of base, first and second floor and of the attic in the middle part over the yard; strip beside them, slab, guard, green blind boxes
  window: { w: 1.05, y: [[458.42, 460.58], [461.98, 464.04], [465.47, 467.42], [468.72, 470.7]], strip: 0.35, proud: 0.035, deep: 0.2, slab: [-0.17, -0.02, 0.15], panel: [464.63, 464.97, 0.575], transom: 0.52 }, // (panel: a thin frame on the strip between the floors)
  guard: { half: 0.575, out: 0.17, h: 0.3, rings: 5, r: 0.085 }, box: 0.17,
  // axes [place, share of the opening the green blind covers on the first and on the second floor]; places: w on the west and the yard's side, u on the south front and along the avenue
  west: [[2.63, 0, 0.42], [6.47, 0, 0], [9.88, 0, 0], [13.23, 0, 0.29], [19.95, 0, 0]], stairs: { w: 16.56, y: [[460.3, 462.6], [463.8, 466.1], [466.7, 467.42]] },
  south: [[2.98, 0, 0], [6.68, 0, 0], [10.38, 0.68, 0.71]], east: [[2.8, 0, 0.3], [6.5, 0.5, 0], [21.65, 0, 0], [25.3, 0, 0.6]], avenue: [[15, 0.4, 0], [18.5, 0, 0], [22, 0, 0.5]],
  // stone pilasters at the corners [from, to]: the shaft with its joints and a broader head
  pilaster: { west: [0.2, 1.1], south: [[0, 1], [WIDE - 1, WIDE]], out: 0.05, head: [466.15, 467.12, 0.16], joint: 0.34 },
  // base storey to the square: wide windows deep in the wall, turquoise awnings rolled up before them, shallow niches between them [middle], their half width, height
  base: { at: [2.41, 5.18, 8.03, 10.83], w: 1.73, deep: 0.7, awning: [460.25, 460.52, -0.52, -0.33], niches: [3.93, 6.78, 9.65], niche: [0.225, 459.75, 460.87] },
  cellar: { east: [2.6, 6.5, 11.3], w: 1.1, y: [453.35, 454.6] },
  // middle part over the yard: no eaves, a wall to 472.1 with a low gable; cornice at the height of the eaves and under its top, pilasters, hoods over the windows of the first floor
  middle: { w: [8.4, 19.55], out: 0.12, at: [9.95, 12.45, 15.25, 17.75], pilasters: [8.62, 11.2, 13.85, 16.5, 19.33], half: 0.18, band: [467.72, 467.95, 0.22], cornice: [471.42, 471.65, 0.36], top: 472.1, thick: 0.5, gable: [11.95, 15.75, 13.85, 472.8, 0.55], hood: [464.2, 464.36, 0.2] },
  // bay on the avenue: like the middle part, half its eaves run on before it, on them two scrolls and between these a block with a level top (laser; what it is no picture shows: drawn as plain stone); balcony on two consoles
  bay: { u: [9, 13.7], out: 0.1, at: 11.4, w: 1.9, ledge: 467.97, scrolls: [[9.15, 9.62], [12.98, 13.58]], block: { u: [10.74, 11.7], p: [[0.4, 468.65], [0.52, 468.77], [0.55, 468.93], [0.99, 468.94], [1.05, 468.87]] }, top: 471.9, raised: [10.4, 12.45, 472.2], balcony: { u: [10.05, 12.9], y: 464.65, out: 1.05, thick: 0.16, rail: 0.92 } },
  // dormers with a round head: half its width, foot, height at which the sheet apron under it meets its front, spring of the head and its crown, m before the wall; opening; the place cut out of the tiles
  dormer: { half: 0.925, foot: 468.4, apron: 468.5, spring: 470.5, crown: 471.33, head: 1.05, out: 0.12, w: 1, sill: 468.78, top: 470.75, rise: 0.25, board: 470.44, cut: 1.075, transom: 470.1 },
  dormers: { west: [[2.63, 1], [6.47, 0], [9.88, 0], [13.23, 0.55], [16.56, 0], [19.95, 0]], south: [[2.98, 1], [6.68, 1], [10.38, 0]], east: [[2.8, 0], [6.5, 1], [21.65, 0], [25.3, 0]], avenue: [[15, 0], [18.5, 1], [22, 0]], recess: [[11.4, 0]] },
  // the newer end (17): plain walls, windows [middle, width, leaves], flat dormers under sheet [middle, half width of the frame, from the foot to the head of the opening, its half width]
  end: { south: [[4, 1.0, 1], [7.15, 1.7, 3]], north: [[3.5, 1.05, 2], [7.05, 1.7, 3]], west: [[5.35, 1.3, 2]], awning: [3.4, 8.5],
    // their fronts lie in the wall; a level roof with a deep edge [lower, upper] goes on as sheet that rises to the upper edge of the mansard. For each side: m before the wall of the front and of the roof's edge, ends of the roofs along the side
    flat: { edge: [470.57, 470.8], foot: 468.8, apron: 468.52, head: 470.62, north: [0.05, 0.29, [[2.78, 8.25]]], west: [0.05, 0.26, [[4.4, 6.3]]], south: [0.02, 0.1, [[3.15, 5.05], [5.99, 8.43]]] },
    dormers: { south: [[4.1, 0.81, 468.98, 470.4, 0.53]], north: [[3.5, 0.8, 468.98, 470.4, 0.55], [7.05, 1.05, 468.98, 470.4, 0.85]], west: [[5.35, 0.85, 468.98, 470.4, 0.6]] },
    // a door in the slope to a balcony set into it: floor just over the gutter, solid sides [from, to along the wall], glass between two posts; awning [half width, height at the wall, m out, height there], the red blind behind it
    door: { at: 7.2, half: 1.07, head: 470.42, w: 0.87, floor: 467.93, balcony: [5.85, 8.5], side: 0.08, post: 0.22, out: 1.18, slab: [467.85, 468.02], top: 468.95, rails: [468.1, 468.87], cloth: [1, 470.6, 0.89, 469.71], blind: 469.45 } },
  recess: { at: 11.4 },
  hatch: { w: 21.95, half: 0.3, y: [469.68, 470.25] }, // (roof window in the west slope)
  // shops along the avenue: openings [from, to, sill, head, kind]; box over the café
  shops: [[2.6, 4.9, 458.55, 460.7, 'w'], [5.2, 6.15, 458.1, 460.7, 'd'], [6.45, 8.4, 458.15, 460.7, 'w'], [9.35, 10.45, 457.85, 460.5, 'd'], [10.9, 13.05, 458.1, 460.7, 'w'], [14.85, 17.15, 458.05, 460.7, 'w'], [17.7, 18.8, 457.3, 460.4, 'd'], [19.3, 20.7, 457.6, 460.7, 'w'], [21.05, 23.75, 457.6, 460.7, 'w']], fascia: [460.78, 461.15, 0.08], cassette: [16.95, 21, 461.36, 461.62, 0.45],
  // terrace over the yard: floor [w, height], m out, slab; umbrellas [w, m out]; glass roof [w, w, height at the wall, m out, height there]; parapet at the pavement
  terrace: { floor: [[10.5, 457.28], [20, 457.25], [22, 457.2], [24, 457.07], [26, 456.97], [28.6, 456.93]], out: 2.5, thick: 0.16, rail: 1, umbrellas: [[14.4, 1.45], [17.9, 1.45], [21.85, 1.35], [24.6, 1.35]], half: 1.15, umbrella: [459.12, 459.62] }, canopy: { w: [10.7, 20.8], y: [461.06, 461.54], out: 2.45, bays: 6 }, parapet: { w: 27.7, u: [2.5, 4.75], top: 457.9 },
  // annex between the wings: outline walked with the outside on the right hand, edge of its roof [west, south, north], flat roof with a lower strip of sheet beside the house; its bands of windows [from the west corner …]
  annex: { line: [[0, -15.07], [-12.4, -17.15], [-15.79, -0.36], [0, -0.17]], roof: 461.37, edge: [461.05, 461.29, 461.42], over: [0.45, 0.3, 0.44], strip: { u: [-3.15, -4], y: 461.43, panes: [[-15.6, -8.8, 0], [-8.8, -6.9, 1], [-6.9, -4.4, 0], [-4.4, -1.3, 2], [-1.3, -0.16, 0]] }, sill: 458.4, head: 460.54, box: [460.53, 460.8], boxWest: 460.9, slat: 0.085, transom: 459.86, ledge: [457.15, 457.35, 0.12],
    south: { band: [0.85, 9.75], posts: [[2.3, 0.15], [3.82, 0.15], [5.4, 0.22], [6.78, 0.2], [8.27, 0.2]], boxes: [[0.7, 5.4], [5.48, 9.9]], small: { u: [12.25, 15], y: [458.4, 460.28], posts: [12.45, 13.15, 13.98, 14.8], transom: 459.43, box: [12.25, 15.2, 460.25, 460.6] }, low: [[1.6, 2.2], [4.3, 4.9], [7.0, 7.6], [9.4, 10.0]], lowHead: 456.6 }, west: { from: 1.7, bay: 1.45, n: 9, low: [2.7, 4.3, 455.9, 456.75] } },
  // [place at the gutter, on the wall, height there]; the gutter over the end of the annex's wall runs into the first one
  pipes: { south: [0.3, 0.8, 467.05], annex: [-0.04, 461.36, 461.12, 460.97], west: [21.7, 21.05, 467.3], end: [9.9, 9.45, 467.3] },
  // chimneys, each a pale stack with a brick head under a steep little roof of tiles: extent of that roof [u, u, c, c], height of its ridge, which way that runs, top of a metal flue in it; those in the avenue's frame; height of the little roof and of the head
  // under it; true: rendered all over, grey. A small one of the newer end, with openings between pale posts under a thin cover [u, u, c, c, height of its edge and middle, foot of the openings, flue u, c, top]; an aerial's rod [u, c, foot, top]; a dish [frame, u, c, middle, radius]
  chimneys: [[5.88, 6.65, -8.86, -7.66, 474.4, 'c', 475.15], [3.7, 4.75, -8.84, -7.86, 474.02, 'u'], [0.69, 1.55, -8.0, -7.13, 473.47, 'u'], [0.81, 1.62, -5.79, -4.65, 473.56, 'c'], [5.9, 6.75, -12.45, -11.11, 474.42, 'c', 475.2], [0.74, 2.69, -15.32, -14.27, 473.75, 'u'], [0.59, 2.64, -18.91, -17.8, 473.76, 'u'], [0.55, 1.5, -21.47, -20.45, 473.64, 'u'], [5.75, 6.75, -20.23, -18.75, 474.62, 'c', 475.26], [5.81, 6.69, -24.38, -22.62, 474.62, 'c', 475.1], [7.8, 10.45, -17.48, -16.35, 474.3, 'u'], [11.7, 12.55, -5.72, -4.15, 473.67, 'c', null, true]],
  northChimneys: [[17.2, 18.1, 0.85, 1.72, 473.69, 'u'], [8.7, 9.7, 1.1, 2.5, 474.16, 'c']], chimney: { roof: 0.8, head: 0.52, eave: 0.09 }, rod: [1.55, -5.95, 471.7, 475.4], small: [8.32, 9.1, 5.28, 6.38, 473.38, 473.5, 472.98, 9.0, 5.95, 474.03], dishes: [['F', 12.14, -16.4, 473.0, 0.55]],
};
/** Curve of the mansard before a wall (0 … 7, 8 the newer end along the avenue): [m out, height] from the gutter upwards. */
export const rfCurve = (i) => { const { old, newer } = RF.mansard, C = old[i] ? old : newer; return C[i].map((d, k) => [d, C.y[k]]); };
export { WIDE as RF_WIDE, FRONT as rfFront, NW as RF_NORTH };
/** Outline of the walls, walked with the outside on the right hand: inner corner of the wings, south-west, south-east, north-east corner, the ends of the wing along the avenue, the step in its south side. Edges: 0 west, 1 south, 2 yard, 3 avenue, 4 west end, 5 south side of the end, 6 step, 7 recess. */
export const rfWalls = () => [INNER, [0, FRONT(0)], [WIDE, FRONT(WIDE)], EAST, rfN(NW.end, 0), rfN(NW.end, NW.deep), rfN(NW.step, NW.deep), rfN(NW.step, NW.back)];
/** Metres along an edge of rfWalls() for the place given in the measure of that side (w, u, or u and c of the avenue's frame). */
export const rfAlong = [(w) => -INNER[1] - w, (u) => u, (w) => w + FRONT(WIDE), (u) => rfAvenue - u, (c) => c, (u) => u - NW.end, (c) => NW.deep - c, (u) => u - NW.step];
const rfAvenue = (() => { const a = rfN(0, 0); return Math.hypot(EAST[0] - a[0], EAST[1] - a[1]); })();

const F0 = rfFrame(), map = ([u, c]) => { const p = F0(u, 0, c); return [p[0], p[2]]; };
export const rfAt = () => [map([6.5, -12]), map(rfN(6, 5)), map([-8, -8])];
/** What goes of the surveyed block: all but the two low houses on the old wall, which arcades.js draws (lowsHide in arcades-plan.js ends where this begins). */
export const rfHide = () => [[[-17.6, 0.35], [-0.95, 0.3], [-0.95, 1.05], [WIDE + 1.6, 1.05], [WIDE + 1.6, -30.6], rfN(-0.6, -1.9), rfN(-0.6, 12.6), [-14.4, -19.5]].flatMap(map)];
/** Walls of the house and of the annex; the terrace over the yard with its guard. */
export function rfColliders() {
  const T = RF.terrace, at = (w, o) => map([WIDE + o, -w]), top = (w) => { const k = T.floor.findIndex(([a]) => a >= w), [a, b] = [T.floor[k - 1], T.floor[k]]; return a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0]); }, end = T.floor.at(-1)[0];
  const rail = (p, q, y) => ({ a: p, b: q, y0: y - 0.2, y1: y + T.rail });
  return {
    solids: [{ ring: rfWalls().map(map), y0: 450, y1: RF.y.soffit, kind: 'building' }, { ring: RF.annex.line.map(map), y0: 450, y1: RF.annex.roof, kind: 'building' }],
    decks: [{ pts: T.floor.map(([w, y]) => { const [x, z] = at(w, T.out / 2); return { x, z, y }; }), width: T.out }],
    rails: [rail(at(T.floor[0][0], 0), at(T.floor[0][0], T.out), T.floor[0][1]), ...[[T.floor[0][0], 19], [19, RF.parapet.w]].map(([a, b]) => rail(at(a, T.out), at(b, T.out), Math.min(top(a + 0.01), top(b)))), { a: at(RF.parapet.w, RF.parapet.u[0]), b: at(RF.parapet.w, RF.parapet.u[1]), y0: 453, y1: RF.parapet.top }],
  };
}
