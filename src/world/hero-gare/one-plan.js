// Platform 1 along the building (w30), Node-safe: what hangs under its roof (drawn in quay-signs.js), what stands before the wall and hangs on it (one-things.js). The platforms 3 to 8 are in quay-plan.js, roof and girders in
// yard-plan.js, the wall itself in south-plan.js. Station coordinates.
//   Measured in photos whose cameras are solved: 28 February 2020, from u 39.8 to the east (near things to ± 0.1 m, those at u 120 to ± 0.3 m); 10 March 2022, from across the tracks, u 140 to 220 (± 0.1 to 0.3 m; what had come
//   with the building site of that year is left out); 24 November 2012 at night, the west end (± 0.4 m). Every sign hangs on a girder. The letters of the sectors were turned round at the end of 2019: where the older photos have a D
//   is a G today, for a C an E.
import { platformAt } from './layout.js';
import { DEEP } from './south-plan.js';
import { WALLS } from './station-plan.js';
import { LEAN, leanAt, leanY } from './yard-plan.js';

/** Height of the lower edge of a girder of the roof at v: it is deeper at the wall than at its tip. */
export function girderFoot(u, v) { const s = leanAt(u).s - 0.06, d = v < 26.3 ? 0.62 - (0.02 * (v - LEAN.wall)) / (26.3 - LEAN.wall) : 0.6 - (0.2 * (v - 26.3)) / (s - 26.3); return leanY(u, v) - d; }

/** Across the platform: [kind, u of the girder, v from, to, y from, to, picture seen from the west, from the east (null: plain back), v of its rods]. */
const ACROSS = [
  ['way', 10.12, 22.57, 24.53, 450.44, 450.85, 'resto', 'resto', [23, 24.1]],
  ['board', 42.46, 24.95, 26.73, 450.61, 451.09, 'name', 'name', [25.25, 26.43]], ['danger', 42.46, 26.85, 27.15, 450.96, 451.2, 'danger', 'danger', [26.9, 27.1]],
  ['small', 47.08, 22.43, 23.05, 450.05, 450.33, 'small', 'small', [22.7]],
  ['monitor', 51.7, 27.84, 28.2, 450.86, 451.24, null, null, [28.02]], ['monitor', 51.7, 28.27, 28.63, 450.86, 451.24, null, null, [28.45]],
  ['flat', 70.18, 24.92, 26.9, 450.6, 451.2, 'flat', 'flat', [25.2, 26.55]],
  ['way', 74.8, 24.03, 26.05, 450.22, 450.56, 'ways', null, [24.35, 25.75]], ['danger', 88.66, 26.82, 27.14, 450.87, 451.11, 'danger', 'danger', [26.87, 27.09]],
  ['clock', 104, 25.61, 26.45, 450.4, 451.24, 'clock', 'clock', [26.03]], ['way', 116.3, 23.69, 24.57, 450.37, 450.84, 'up70', null, [23.89, 24.37]],
  ['flat', 151, 24.76, 26.79, 450.6, 451.2, 'flat', 'flat', [25.05, 26.5]], ['danger', 178.95, 28.77, 29.09, 451.02, 451.26, 'danger', 'danger', [28.82, 29.04]],
  ['way', 188.5, 24.92, 27.17, 450.61, 451.11, 'west39', 'east39', [25.5, 26.55]], ['board', 203.9, 24.05, 25.95, 450.6, 451.09, 'name', 'name', [24.35, 25.6]], ['clock', 203.9, 26.08, 26.92, 450.5, 451.34, 'clock', 'clock', [26.5]], ['way', 208.45, 22.5, 23.88, 450.5, 450.82, null, 'police', [22.8, 23.6]],
];
/** Sector and track side by side: [u, v between the two, letter]. */
const PAIRS = [[5.5, 26.42, 'lG'], [56.32, 27.53, 'lF'], [129.3, 27.56, 'lE'], [164.7, 27.65, 'lE']];
/** Along the wall, seen from the tracks: [u from, to, v, y from, to, how thick, picture, u of the girder it hangs on]. The first hangs over the open passage, the second is fixed to the stone (photo of 2015), the third hangs before the
 *  hall of the eastern pavilion. */
const FRONT = [[50.25, 53.5, 22, 450.41, 450.92, 0.12, 'way70'], [150.5, 151.2, 22.03, 450.48, 450.8, 0.03, 'small'], [187.7, 188.7, 22.74, 450.05, 450.31, 0.03, 'small', 188.5]];

/** All of them: [{ kind, row, u, v (middle), y0, y1, w (m across; along the wall for 'front'), t (thickness), west, east, south (pictures), rods (v of what they hang on), ... }]. */
export function signs() {
  const L = ACROSS.map(([kind, u, a, b, y0, y1, west, east, rods]) => ({ kind, row: '1', u, v: (a + b) / 2, y0, y1, w: b - a, t: { flat: 0.13, clock: 0.13, monitor: 0.16 }[kind] ?? 0.04, west, east, rods }));
  for (const [u, v, l] of PAIRS) for (const [k, key] of [[-1, l], [1, 'n1']]) L.push({ kind: 'square', row: '1', u, v: v + k * 0.255, y0: 450.66, y1: 451.14, w: 0.48, t: 0.04, west: key, east: key, out: k, carry: 'girder', rods: [v + k * 0.255] });
  for (const [a, b, v, y0, y1, t, south, pole = null] of FRONT) L.push({ kind: 'front', row: '1', u: (a + b) / 2, v, y0, y1, w: b - a, t, south, pole });
  return L;
}
/** Orange sheets folded round the foot of a girder: { u, v0, v1, y0, y1 }. */
export const ORANGE = [47.08, 141.9, 172.35].map((u) => ({ u, v0: 22.95, v1: 23.43, y0: 450.81, y1: 451.06 }));

// ---- what stands before the wall -------------------------------------------------------------------------------------------
/** [kind, u, v (its middle), m along the platform, m across, m high, more]. The machines stand in a recess of the wall, the bench there is where two people sit in the photo of 2020 (± 0.7 m). The boxes for four kinds of waste have
 *  taken the place of round bins since 2012; where only the older photos look, the bins are still there. */
const PLACES = [
  ['seat', 3.65, 22.42, 2.9, 0.65, 0.65, { look: 'wood' }], ['bin', 19, 25.7, 0.42, 0.42, 1.2], ['bin', 112, 25.4, 0.42, 0.42, 1.2], ['bin', 127, 24.8, 0.42, 0.42, 1.2],
  ['chest', 68.53, 22.34, 1, 0.47, 0.72], ['seat', 71.25, 22.42, 2.4, 0.62, 0.85], ['machine', 69.3, 21.1, 1.55, 0.8, 1.87], ['booth', 72.5, 21.3, 1.9, 0.84, 2.15], ['sorting', 77.93, 25.6, 1.12, 0.64, 1.02], ['column', 92.3, 22.3, 0.33, 0.33, 4.03], ['sorting', 97.15, 22.5, 1.12, 0.64, 1.02],
  ['sorting', 151.8, 24.1, 1.12, 0.64, 1.02], ['lift', 154.4, 22.35, 0.95, 0.42, 1.45], ['frame', 155.3, 24.35, 2.2, 0.1, 2.55], ['lockers', 166.62, 22.475, 4.75, 0.93, 2.05], ['seat', 195.25, 22.42, 2.4, 0.62, 0.85], ['sorting', 206.94, 25.35, 1.12, 0.64, 1.04], ['validator', 215.75, 23.2, 0.3, 0.42, 1.08],
];
export function things(D) { const p = platformAt(D, '1'); return PLACES.map(([kind, u, v, l, w, h, more]) => ({ kind, row: '1', u, v, y: p(u)[2], l, w, h, ...more })); }

/** On the wall: [kind, u from, to, y from, to, how far it stands out, more]. A timetable and a map, twice; a map behind the glass of a recess; cases of steel (a pipe comes down to one of them), orange ones with tools; what stamps tickets on
 *  the side of a pier; the sign of the first aid; a cooler in the upper part of a window and slats beside it; a mirror at a door; the housing of an old screen under the way out of the eastern pavilion, which looks into its hall. */
const S = WALLS.wing.s, ON_WALL = [
  ['case', 3.4, 4.9, 447.95, 448.75, 0.09], ['tools', 47.15, 47.55, 448.66, 449.45, 0.15], ['stamp', 55, 55.2, 448.6, 449, 0.23, { v: 21.34 }], ['times', 55.55, 56.33, 448.5, 449.74, 0.03], ['plan', 56.86, 57.66, 448.5, 449.74, 0.03], ['netmap', 60.2, 62.5, 448.95, 450.82, 0.14, { v: S - DEEP + 0.09 }],
  ['tools', 91.72, 92.08, 448.62, 449.4, 0.15, { v: WALLS.hall.s }], ['case', 173.61, 174.19, 448.07, 448.73, 0.15], ['aid', 174.48, 174.73, 449.62, 449.86, 0.02], ['cooler', 193.73, 194.64, 450.08, 450.84, 0.62, { v: S - 0.36 }], ['louvre', 195.14, 195.59, 450.08, 450.78, 0.06, { v: S - 0.36 }],
  ['mirror', 209.87, 210.33, 449.95, 450.47, 0.3], ['times', 212.08, 212.94, 448.25, 449.48, 0.05], ['plan', 212.94, 213.8, 448.25, 449.48, 0.05], ['case', 213.82, 214.25, 448.21, 448.82, 0.22, { pipe: 214 }], ['housing', 189, 189.9, 450.06, 450.8, 0.75, { v: 21.15 }],
];
export const wall = () => ON_WALL.map(([kind, u0, u1, y0, y1, out, more]) => ({ kind, u0, u1, y0, y1, out, v: S, ...more }));
