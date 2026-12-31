// Avenue Louis-Ruchonnet 19, the pale block of flats beside the long house over the museums' square (w32): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: ruchonnet19.js.
// Walls, floors, balconies, loggias, bays and the roof with everything on it: laser survey of 2025. Windows, frames, blinds, balcony sheets, awnings and the wall behind the balconies: two free photographs of April 2026, each wall laid flat
// with a fit to the window edges the laser has (the west side to 1 cm, the south side to about 15 cm); frames, guards, cornices and balcony edges from averages over all equal windows and along whole balconies. Skylight, vents and colours of the roof: aerial photograph of 2023.
// No free picture shows the north and the east side. Their windows, loggias and bays stand where the laser met sills, floors and parapets, the darker base ends where its echo grows stronger; that they look like the other two is assumed. Assumed too: the wall behind the eastern balcony (the
// mirror image of the western one), the ribs between the windows there, the entrance (only its place is on the map), what closes the French windows of the north bays, the windows under those bays. The basement is left plain.
// Frame: u along the south front from its west corner, c out of it to the square, y height. Walls are walked with the outside on the right hand.
import { makeFrame } from './geom.js';

const LONG = 25.64, NORTH = -20.57, SLOPE = 0.2555, EAVE = 474.985;
export const RN = {
  o: [-670.306, -482.57], t: [0.84841, 0.52934], n: [-0.52934, 0.84841], long: LONG, north: NORTH,
  floors: [457.66, 460.55, 463.44, 466.33, 469.21, 472.1], y: { foot: 452.2, low: 460.4, soffit: 474.56 },
  // cornice over the ground storey (to the street behind, where the ground is higher, over the first floor): a moulding and over it a sloping cover [height at the wall, underside and top of its edge]; band under the windows of the top floor
  cornice: { mould: [460.19, 460.33], cover: [460.57, 460.33, 460.365], mouldOut: 0.25, out: 0.38 }, loggiaCornice: { mould: [460.18, 460.32], cover: [460.53, 460.32, 460.355], mouldOut: 0.13, out: 0.23 }, northCornice: { mould: [463.08, 463.235], cover: [463.42, 463.235, 463.27], mouldOut: 0.3, out: 0.56 }, band: { y: [472.56, 472.71], out: 0.2 },
  ends: -0.7, // (south ends of cornice and band on the west and the east side: there the balconies begin)
  window: { w: 1.16, sill: 0.64, head: 2.17, frame: 0.16, depth: 0.09, slab: [-0.205, -0.02], slabOut: 0.2, bars: [0.1, 0.23, 0.36], bar: 0.006, plate: [0.015, 0.335, 0.13] },
  // west and east side: windows along c, two slightly narrower ones on the ground storey, share of the opening the blinds cover [floor, c, share]
  columns: [-3.405, -6.275, -14.37, -17.25], low: { at: [-11.32, -9.35], w: 1.04, y: [458.26, 459.75] }, blinds: [[5, -3.405, 1], [4, -3.405, 1], [2, -3.405, 1], [1, -3.405, 0.55], [2, -6.275, 0.92], [1, -6.275, 0.88], [2, -14.37, 0.65], [0, -3.405, 1]],
  // the loggias in the middle of those sides, for two flats: recess, doors, sheet between the flats; the parapet before it with the slab on it; rolled awnings [floor over them, 0 northern or 1 southern flat] that are red
  loggia: { at: [-12.37, -8.27], mid: -10.32, deep: 0.95, doors: [-11.14, -9.21], line: [-12.42, -8.17], out: 0.4, round: 0.25, back: 0.1, foot: -0.3, face: -0.17, slab: [0.46, 0.62], over: 0.13, rails: [0.74, 0.87, 1], red: [[5, 0], [5, 1], [4, 0], [2, 1]] },
  // south front: bays [from, to, middle of the window], share of the windows covered [floor, bay, share]
  bays: [[4.07, 7.93, 5.75], [17.69, 21.55, 19.44]], bay: { out: 1.4, y0: 460.05, cap: [472.6, 472.72], over: 0.1, back: 1.15, window: 2.07, rail: 473.15, mould: [460.22, 460.335], mouldOut: 0.07, cover: [460.43, 460.335, 460.36], coverOut: 0.12 }, bayBlinds: [[2, 0, 0.55], [4, 1, 0.88], [3, 1, 0.25], [2, 1, 0.5], [1, 1, 0.65]],
  // balconies: line of their sheets from wall to wall and the wall behind them; the one of the ground storey (terrace) runs along the whole front
  balconies: [
    { line: [[0, -0.68], [-0.45, 0], [-0.88, 2.05], [-0.55, 2.4], [4.05, 2.4], [4.05, 1.4]], wall: [[4.05, 0], [0, 0]] },
    { line: [[7.95, 1.4], [7.95, 2.4], [17.67, 2.4], [17.67, 1.4]], wall: [[17.67, 0], [7.95, 0]] },
    { line: [[21.57, 1.4], [21.57, 2.4], [26.1, 2.4], [26.42, 2.05], [26.1, 0], [LONG, -0.68]], wall: [[LONG, 0], [21.57, 0]] },
  ],
  terrace: { line: [[0, -0.68], [-0.45, 0], [-0.88, 2.05], [-0.55, 2.4], [26.1, 2.4], [26.42, 2.05], [26.1, 0], [LONG, -0.68]], wall: [[LONG, 0], [0, 0]] },
  sheet: { slab: -0.21, edge: -0.07, foot: -0.02, top: 0.91, rail: [1.04, 1.08], post: 1.2 },
  // rolled awnings under the balconies' edges [floor over them, from, to, red, m let down]: roll and pale bar under it, m under the slab; those let down [floor over them, from, to, m out, m down]; cranks hanging from them [floor, u, length]
  awnings: [...[[5, 1, 0.07], [4, 1, 0], [3, 1, 0], [2, 1, 0.07]].map(([k, red, low]) => [k, -0.3, 3.5, red, low]), ...[[5, 0], [4, 1], [3, 1], [2, 1]].flatMap(([k, red]) => [[8.25, 10.84], [10.94, 15.3], [15.4, 17.5]].filter(([a]) => k !== 4 || a < 15).map(([a, b]) => [k, a, b, red, 0])), ...[[5, 1, 0.05], [4, 1, 0], [3, 0, 0], [2, 1, 0]].map(([k, red, low]) => [k, 22, 26, red, low])],
  roll: [0.02, 0.11, 0.18], cloths: [[4, 15.4, 17.5, 0.5, 0.55], [1, 22, 26, 0.6, 1.05]], cranks: [[4, 10.9, 1.35], [3, 21.75, 1.3]],
  // the wall behind them: windows [middle, width, leaves], those under the bays, narrow doors beside the bays, ribs with a beam under the slab
  back: { windows: [[2.08, 1.05, 2], [9.44, 1.1, 2], [12.93, 2.15, 4], [16.2, 1.1, 2], [23.6, 1.05, 2]], under: [[5.75, 1.6, 3], [19.44, 1.6, 3]], doors: [3.72, 8.28, 17.34, 21.9], door: 0.6, ribs: [0.78, 3.3, 11.1, 14.8, 22.34, 24.86] },
  sheets: [7.85, 17.77], // walls of sheet between the terraces on the bays and the middle balcony
  // north side: windows of every floor, of the ground storey, entrance; bays [from, to] from the second floor up
  northWindows: [2.2, 9.42, 11.6, 14.04, 16.22, 23.44], groundWindows: [2.2, 5.96, 9.42, 16.22, 19.64, 23.44], underBays: [5.96, 19.64], door: { u: 14.04, w: 1.5, y0: 457.7, y1: 460 },
  northBays: [[3.87, 8.05], [17.57, 21.7]], northBay: { out: 1, y0: 462.95, mould: [463.11, 463.225], mouldOut: 0.07, cover: [463.32, 463.225, 463.25], coverOut: 0.22, cap: [472.62, 472.76], over: 0.23, back: 0.7, floor: 472.15, window: 2.1, ledge: [-0.18, 0.02], ledgeOut: 1.2, rail: 1 },
  pipes: [[-0.06, -0.69], [LONG + 0.06, -0.69], [17.59, 1.43, 472]], // (the third one drains the terrace on the eastern bay: its top)
  // roof: eaves rectangle, flat middle with its metal rim, skylight [from, to] along u and c with its panes, things on it [u0, u1, c0, c1, top]
  slope: SLOPE, eaves: { u: [-0.5, 26.14], c: [NORTH - 0.6, 0.6], y: EAVE, board: 0.5, gutter: 474.72 }, middle: { in: 6.85, rim: 477.05, y: 476.97, wide: 0.3 }, light: { u: [10.47, 15.17], c: [-13.83, -6.53], edge: 477, ridge: 477.17, panes: 7 },
  chimney: [16.86, 17.73, -16.75, -15.7, 477.31], hood: [8.72, -8.19, 477.85], boxes: [[8.02, 8.45, -5.72, -4.92, 476.95], [16.96, 17.17, -17.88, -17.39, 476.35]], vents: [[4.52, -10.77], [4.52, -9.77], [21.45, -10.6], [21.45, -9.9]], ventTop: 476.75, windows: [[9.4, -5.05, 0.3, 0.5], [8.1, -15.5, 0.25, 0.45]],
};
export const rnFrame = () => makeFrame(RN.o, RN.t, RN.n);
/** Outline of the walls: south, east, north, west. */
export const rnWalls = () => [[0, 0], [LONG, 0], [LONG, NORTH], [0, NORTH]];
/** Outline of the eaves moved d m outwards, in the same order as the walls. */
export const rnEaves = (d = 0) => { const { u: [a, b], c: [n, s] } = RN.eaves; return [[a - d, s + d], [b + d, s + d], [b + d, n - d], [a - d, n - d]]; };
/** Height of the tiles at a place: four slopes alike. */
export const rnTiles = (u, c) => { const { u: [a, b], c: [n, s] } = RN.eaves; return EAVE + SLOPE * Math.min(u - a, b - u, s - c, c - n); };

const map = (u, c) => [RN.o[0] + RN.t[0] * u + RN.n[0] * c, RN.o[1] + RN.t[1] * u + RN.n[1] * c];
export const rnAt = () => [map(12.8, -10)];
/** What goes of the surveyed house: all of it. */
export const rnHide = () => [[[-1.8, 3.2], [27.4, 3.2], [27.4, -22.6], [-1.8, -22.6]].flatMap(([u, c]) => map(u, c))];
/** The walls of the model: the survey's outline stands up to 0.5 m behind them on the north side. */
export const rnColliders = () => ({ decks: [], rails: [], solids: [{ ring: rnWalls().map(([u, c]) => map(u, c)), y0: 450, y1: RN.y.soffit, kind: 'building' }] });
