// The old railway turntable on the museums' square west of the station (w30), as it lay open in the spring of 2020: round pit, bridge of two plate girders, ring of flat iron bars, at both ends signal, motor and hand
// wheel, at the western one the driver's cabin; beside it a dark pavilion and a pale electric cabinet. (The survey of the houses has a hall of the building years over the pit and a wooden hut: gare.json ids.)
// Frame: s metres along the bridge from the pivot to its eastern end, d to the right of it, the south; heights over Y, the asphalt and the heads of the rails. Seen from the other end (s, d both negative) the bridge is
// the same, but for the cabin. Place and width: aerial photo of 2020; parts: two free photos of December 2019, looked at only, whose cameras agree within 5 cm, and one of 2020. Node-safe.
import { makeFace } from './facade.js';

export const Y = 447.2, PIVOT = [-535.69, -385.35], AXIS = [0.99087, -0.13485];
/** The bridge seen from the pivot to its eastern end, to its western end: at(s, y over Y, d) → [u, y, v]. */
const end = (q) => { const F = makeFace(-71.48, -20.82, 0.9383 * q, -0.3458 * q, 0.3458 * q, 0.9383 * q); return { ...F, at: (s, y, d) => F.P(s, Y + y, d) }; };
export const EAST = end(1), WEST = end(-1);
/** The same in world x, z. */
export const world = (s, d) => [PIVOT[0] + s * AXIS[0] - d * AXIS[1], PIVOT[1] + s * AXIS[1] + d * AXIS[0]];

/** The pit: rim of the asphalt, wall under the ledge on which the bars stand, bench with the rail of the running wheels, floor [r, y] down to the pivot. */
export const PIT = { rim: 11.5, ledge: -0.36, wall: 11.15, bench: -1.14, step: 10.25, floor: [[10.25, -1.36], [8, -1.7], [6, -2], [4, -2.3], [2, -2.5], [0, -2.5]], rail: { r: 10.7, top: -0.98 }, pivot: 0.7 };
export function floorAt(r) { const L = PIT.floor; for (let i = 0; i + 1 < L.length; i++) if (r >= L[i + 1][0]) return L[i][1] + ((L[i + 1][1] - L[i][1]) * (L[i][0] - r)) / (L[i][0] - L[i + 1][0]); return -2.5; }
export const pitAt = (r) => (r > PIT.wall ? PIT.ledge : r > PIT.step ? PIT.bench : floorAt(r));
/** Cracks in its southern half [s, d]; the northern one has the same, turned round. The edge of the water that stands about the pivot. */
export const CRACKS = [[[-7.76, 2.27], [-7.61, 1.82], [-7.55, 1.27], [-7.54, 0.56], [-7.48, -0.23]], [[-6.14, 4.86], [-5.98, 4.64], [-6.31, 4.03], [-6.78, 3.11], [-7.08, 2.94], [-7.41, 2.82]], [[-5.98, 4.64], [-5.52, 5.12], [-5.06, 5.51], [-4.66, 5.85]],
  [[-6.85, 2.98], [-6.18, 2.67], [-5.47, 2.25], [-5.02, 2.09], [-4.7, 2.62], [-4.21, 2.84], [-3.62, 3.03], [-2.97, 3.63], [-2.41, 3.96], [-1.91, 4.09]], [[-2.15, 5.4], [-1.91, 4.78], [-1.48, 3.8], [-1.23, 3.01]], [[-2.53, 5.43], [-2.1, 4.62], [-1.71, 4.28]],
  [[-1.76, 4.56], [-0.95, 4.86], [-0.15, 4.82], [0.29, 4.63], [0.24, 3.69], [0.39, 3.05]], [[0.29, 4.63], [0.61, 5.03]], [[2.51, 2.32], [2.77, 3.2], [2.76, 4.14], [2.88, 4.66], [2.92, 5.04], [3.1, 5.51]], [[3.03, 1.13], [4.12, 1.58], [5.1, 1.94], [6.43, 2.39], [7.02, 2.65]], [[7.67, 0.03], [7.42, 1.04], [7.21, 2.01], [7.09, 2.56]]];
export const WATER = [[-4.13, -0.13], [-3.79, 1.03], [-3.46, 1.86], [-3.06, 2.4], [-2.28, 2.87], [-1.57, 3.19], [-0.6, 3.12], [0.32, 3.05], [1.14, 2.88], [1.93, 2.44], [2.66, 1.68], [3.15, 0.56]];

/** The girders: outer face of their webs and of the flange, lower edge by the distance from the pivot, their end; rows of rivets [s from, to, how many] on the web. */
export const GIRDER = { web: 1, flange: 1.15, end: 9.75, edge: [[0, -2.13], [1, -2.115], [1.8, -2.06], [2.5, -1.985], [3, -1.9], [4.2, -1.71], [5.25, -1.565], [6.5, -1.385], [7.4, -1.27], [8.3, -1.115], [9.75, -0.91]],
  rivets: [[-7.04, -6.88, 2], [-5.4, -5.24, 2], [-4.37, -3.82, 6], [-3.76, -3.6, 2], [-2.11, -1.95, 2], [-0.72, -0.41, 4], [0.4, 0.73, 4], [1.94, 2.1, 2], [3.57, 3.73, 2], [3.77, 4.37, 6], [5.22, 5.38, 2], [6.86, 7.02, 2]] };
export const edgeAt = (s) => { const L = GIRDER.edge, a = Math.abs(s); for (let i = 0; i + 1 < L.length; i++) if (a <= L[i + 1][0]) return L[i][1] + ((L[i + 1][1] - L[i][1]) * (a - L[i][0])) / (L[i + 1][0] - L[i][0]); return L[L.length - 1][1]; };
/** On them: heads of the rails (from, to), plate between them, gratings beside them (beside the motor they are narrower), its handrails. */
export const DECK = { rail: 0.7525, rails: [-11.33, 11.07], plate: [0.6, -0.1], bed: -0.15, walk: [0.91, 2.12, -0.2], to: 11.3, motor: [9.9, 1.62], joint: 0.985, cap: [0.6, 0.3, 0.02] };
export const HAND = { d: 2.12, top: 0.81, mid: 0.34, foot: -0.35, posts: [-7.33, -5.84, -4.36, -2.88, -1.39, -0.04, 1.44, 2.93, 4.41, 5.89, 7.38, 8.86], strut: [1, -0.73] };

/** The ring: middle of the bars, a bar across and along the radius, feet and head, top rail [half its width, y0, y1]; between the angles (degrees from the bridge's eastern end to the south) it is open for the bridge; what hangs there. */
export const RING = { r: 11.42, bar: [0.02, 0.04], y: [-0.36, 1.04], rail: [0.025, 1.038, 1.05], arcs: [[11.6, 165.5], [191.6, 345.5]], bars: 232, chains: [[1.02, 0.79], [0.64, 0.45]], disc: [0.17, 0.125, 0.64] };

/** In the view to the end at which they stand: signal, box of the motor, hand wheel. The cabin at the western one: [s0, s1, d0, d1] in the view from the pivot to the east. */
export const ENDS = { signal: { s: 10.6, d: 2.21, w: 0.15, foot: -0.9, head: [2.03, 2.74, 0.22] }, box: { s: [9.4, 10.75], d: [1.7, 2.2], y: [0.05, 0.42, 0.49] }, motor: { s: [10.85, 11.22], d: 1.95, y: 0.16, r: 0.19 }, wheel: { s: 11.1, d: -2.24, y: 0.8, r: 0.435 } };
export const CABIN = { box: [-10.33, -8.4, 2.19, 3.21], sill: 0.86, glass: 1.68, beam: 1.83, roof: [-10.62, -8.1, 1.64, 3.57, 1.9, 1.73] };
/** The electric cabinet on the bridge, east of the cabin: [s, d] of its front from the east to the west, depth, foot and head. */
export const CASE = { front: [[-7.6, 2.2], [-8.05, 2.68]], deep: 0.35, y: [-0.27, 0.8] };

/** Beside the pit: the dark pavilion and the pale cabinet, corners in world x, z. */
export const PAVILION = { ring: [[-549.07, -372.95], [-551.7, -367.44], [-545.86, -364.87], [-543.54, -370.38]], top: 451.4, roof: 451.2, joint: 449.95, panel: 1.12 };
export const POWER = { ring: [[-529.15, -374.97], [-526.3, -376.47], [-525.55, -375.17], [-528.4, -373.57]], top: 449.4 };

const circle = (r, n, at) => Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n; return at(r * Math.cos(a), r * Math.sin(a)); });
const local = ([x, z]) => { const a = x - PIVOT[0], b = z - PIVOT[1], p = EAST.P(a * AXIS[0] + b * AXIS[1], 0, -a * AXIS[1] + b * AXIS[0]); return [p[0], p[2]]; };
export const PAVILION_RING = PAVILION.ring.map(local), POWER_RING = POWER.ring.map(local);
/** What stands in the way: the ring of bars all round (chains close the bridge), the pavilion, the pale cabinet. */
export const TURNTABLE_SOLIDS = [{ id: 'turntable', row: 'square', ring: circle(RING.r + 0.03, 72, (s, d) => { const p = EAST.P(s, 0, d); return [p[0], p[2]]; }), y0: 440, y1: Y + RING.rail[2] },
  { id: 'pavilion', row: 'square', ring: PAVILION_RING, y0: 446, y1: PAVILION.top }, { id: 'power', row: 'square', ring: POWER_RING, y0: 446, y1: POWER.top }];

/** The pit as an opening in the ground (src/world/stairs/pits.js); its rim lies level with the asphalt. */
export const RIM = 96;
export const turntablePool = () => { const far = (x, z) => Math.hypot(x - PIVOT[0], z - PIVOT[1]); return { id: 'turntable', water: Y - 2.4, ring: circle(PIT.rim, RIM, world), flush: true, level: (x, z) => Y + pitAt(far(x, z)), apron: (x, z, wet) => (wet || far(x, z) < 14.2 ? Y : NaN) }; };
