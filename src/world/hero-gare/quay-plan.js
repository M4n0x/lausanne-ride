// What stands and hangs on the platforms of the station (Node-safe): places and sizes in station coordinates (u along the building to the east, v to the south, heights above sea level).
// Drawn in quays.js, quay-signs.js and quay-things.js; what of it stands in the way goes to the colliders through quaySolids().
//   Measured in photos of 2011 to 2022 whose cameras are solved on the roofs and the stairs; near things to ± 0.1 m, far ones ± 0.3 m. What a photo shows on one island only stands on all three in the
//   same place unless another photo contradicts. The letters of the sectors were turned round at the end of 2019 (G in the west to D in the east): the game shows the spring of 2020.
import { platformAt } from './layout.js';
import * as one from './one-plan.js';
import { BEFORE } from './annex-plan.js';
import { TERRACE_SOLIDS } from './terrace-plan.js';
import { TURNTABLE_SOLIDS } from './turntable-plan.js';
import { GABLES, HALL, PORTAL, canopyColumns, gableAt, hallColumn } from './yard-plan.js';

export const ISLANDS = ['3-4', '5-6', '7-8'];
const SECTORS = [[50, 'G'], [125, 'F'], [213, 'E'], [1e9, 'D']];
/** Letter of the sector at u. */
export const sectorAt = (u) => SECTORS.find(([end]) => u < end)[1];

/** The glass lifts from the central underpass (their shafts below: pipeline/subways/subways.json): middle, m along the platform, m across, top. The map has them 0.9 to 1.5 m farther south; in photos of 2011,
 *  2015 and 2019 they stand in line with the stairs. Its footways come to them from the west, but in those photos the door with its lamp is on the east side and bars run along the west. */
export const LIFTS = [['3-4', 185.3, 45.1], ['5-6', 185.3, 60.25], ['7-8', 187.5, 74.6]].map(([row, u, v]) => ({ row, u, v, w: 2, d: 2.2, top: 452.2 }));

/** The line of an island on which its posts stand and to both sides of which its signs hang: (u) -> v. Under the hall 5-6 has a row of its own, a little north of the middle. */
export function spine(D, row) {
  const R = GABLES.find((r) => r.row === row), mid = platformAt(D, row), H = D.hallRoof;
  return (u) => (u > 200 ? gableAt(R, u).r : row === '5-6' ? mid(u)[0] - 0.25 - 0.25 * Math.max(0, 1 - u / 80) : hallColumn(H, u, row === '3-4' ? -1 : 1));
}

/** Platform 5-6 has no column of the hall: thin posts of I section carry its signs and lamps, one in every frame but over the stairs and the ramp. [{ row, u, v, y0, y1 }] */
export function freePosts(D) { const v = spine(D, '5-6'), y = platformAt(D, '5-6'); return [0.1, 15.5, 31, 87, 102.4, 117.85, 133.3, 148.6, 164.1].map((u) => ({ row: '5-6', u, v: v(u), y0: y(u)[2], y1: 453.4 })); }

/** Two floodlights on every post and column, one to either side. */
export const lamps = (D) => [...freePosts(D), ...canopyColumns(D).filter((c) => c.kind === 'hall')].flatMap(({ row, u, v }) => [-1, 1].map((k) => ({ row, u, v: v + k * (row === '5-6' ? 0.36 : 0.5), y: 452.95, side: k })));

const S = 0.48;                                                                          // (a square of the tracks and sectors)
const halfOf = (row) => (row === '5-6' ? 0.06 : 0.2);                                    // (half a thin post, half a column of the hall)
/** Four squares in a row across the platform: track and sector to the north, sector and track to the south, the same on both faces. [row, u, height of their lower edge, what carries them, metres from the middle
 *  to the first, where the middle is] */
const GROUPS = [
  ...ISLANDS.map((row) => [row, 0.1, 450.17]), ...ISLANDS.map((row) => [row, 31, 450]), ['5-6', 102.4, 450.5], ['5-6', 133.3, 450.26], ...[117.85, 179.5].flatMap((u) => ['3-4', '7-8'].map((row) => [row, u, 450.15])),
  ...['3-4', '7-8'].map((row) => [row, PORTAL.u, 449.79, 'portal', 0.1, PORTAL.at[row][0] / 2 + PORTAL.at[row][1] / 2]), ...ISLANDS.map((row) => [row, 207.5, 450.11, 'gable', 1.34]),
];
/** Two departure boards across the platform, on either side of a post. */
const BOARDS = [87, 164.1].flatMap((u) => ISLANDS.map((row) => [row, u]));
/** Clocks: [row, u, metres from the middle line (north is negative), height of the middle, 'bar' on a sign's bar, 'arm' on an arm of the column, 'roof' on a stem under the roof]. */
const CLOCKS = [...ISLANDS.map((row) => [row, 0.1, -0.61, 451.44, 'bar']), ['5-6', 102.4, -0.72, 451.75, 'bar'], ['3-4', 117.85, -0.95, 451.55, 'arm'], ['7-8', 117.85, -0.95, 451.55, 'arm'],
  ['3-4', 193, -1.9, 451.2, 'roof'], ['5-6', 190.8, -0.35, 451.2, 'roof'], ['7-8', 191, -1.6, 451.2, 'roof']];   // (until 2015 those of the east hung at u 209 to 218)

/** Everything that shows a picture and hangs over the platforms: [{ kind, row, u, v (middle), y0, y1, w (m across), t (m along: between the two plates where a post stands between them), west, east (picture on
 *  the face to that side), track, low (one walks beside it, not under it), ... }]. */
export function signs(D) {
  const L = [], add = (kind, row, u, v, y0, y1, w, t, more) => L.push({ kind, row, u, v, y0, y1, w, t, ...more }), both = (key) => ({ west: key, east: key }), line = Object.fromEntries(ISLANDS.map((row) => [row, spine(D, row)]));
  for (const [row, u, y, carry = 'post', gap = row === '5-6' ? 0.11 : 0.27, mid = line[row](u)] of GROUPS) { const [n, m] = row.split('-'), l = `l${sectorAt(u)}`; for (const [k, key] of [[-1.5, `n${n}`], [-0.5, l], [0.5, l], [1.5, `n${m}`]]) add('square', row, u, mid + k * S + Math.sign(k) * gap, y, y + S, S - 0.004, 0.04, { ...both(key), carry, half: halfOf(row), out: k === -1.5 || k === 0.5 ? -1 : 1 }); }
  for (const row of ISLANDS) { const v = line[row](0.1); add('board', row, 0.1, v, 452, 452.48, 1.9, row === '5-6' ? 0.3 : 0.46, both('name')); add('danger', row, 0.1, v, 449.92, 450.17, 0.35, row === '5-6' ? 0.27 : 0.43, both('danger')); }
  for (const [row, u] of BOARDS) for (const k of [-1, 1]) { const w = 2.15, c = line[row](u), v = c + { '3-4': 0, '5-6': 0, '7-8': 0.17 }[row] + k * (row === '5-6' ? 1.375 : 1.4); add('display', row, u, v, 451, 451.88, w, 0.62, { track: +row.split('-')[k < 0 ? 0 : 1], side: k, gap: k * (v - c) - w / 2 - halfOf(row) }); }
  for (const [row, u, dv, y, on] of CLOCKS) add('clock', row, u, line[row](u) + dv, y - 0.42, y + 0.42, 0.84, 0.13, { ...both('clock'), on, post: line[row](u), half: halfOf(row), foot: (GROUPS.find((g) => g[0] === row && g[1] === u)?.[2] ?? 0) + S + 0.19 });
  // arrows to platform 9, a yellow warning and a blue sheet on posts; the name once more, small
  for (const [row, u, y, key, dv = 0, on = 'post'] of [['5-6', 164.1, 450, 'up9', -0.2], ['5-6', 117.85, 449.96, 'down9'], ['3-4', 195, 450.08, 'up9'], ['7-8', 195, 450.08, 'up9'], ['5-6', 193.5, 450.33, 'up9', -0.72, 'roof']]) add('way', row, u, line[row](u) + dv, y, y + 0.48, 1.02, on === 'roof' ? 0.04 : row === '5-6' ? 0.27 : 0.43, { ...both(key), on });
  { const v = line['5-6'](164.1) - 0.2; add('danger', '5-6', 164.1, v, 450.62, 450.87, 0.35, 0.27, both('danger')); add('sheet', '5-6', 164.1, v, 449.4, 449.95, 0.65, 0.27, { ...both('sheet'), low: true }); }
  for (const [row, u, v, y, t] of [...['3-4', '7-8'].map((row) => [row, 195, line[row](195) + 0.22, 449.72, 0.43]), ...ISLANDS.map((row) => [row, 231.5, line[row](231.5), 449.5, 0.36])]) add('small', row, u, v, y, y + 0.25, 0.75, t, { ...both('small'), low: true });
  return L;
}

/** Two loudspeakers on an arm across the platform: { row, u, v, y (of the arm), out (metres from the middle), half }. */
export const SPEAKERS = (D) => [['3-4', 15.5, 452.26, 1.64], ['5-6', 15.5, 452.26, 1.27], ['7-8', 15.5, 452.26, 1.64], ['3-4', 56.15, 451.25, 1.5], ['7-8', 56.15, 451.25, 1.5]].map(([row, u, y, out]) => ({ row, u, v: spine(D, row)(u), y, out, half: halfOf(row) }));
/** A band of orange paint round a post: { u, v, y, a, b (half its sides) }. (The slim pair of 5-6 at 195 has its own, canopy.js.) */
export const BANDS = (D) => [...ISLANDS.map((row) => [row, 15.5, 450.42]), ['3-4', 195, 450.2], ['7-8', 195, 450.2]].map(([row, u, y]) => ({ u, v: spine(D, row)(u), y, a: row === '5-6' ? 0.126 : 0.212, b: row === '5-6' ? 0.066 : 0.212 }));
/** Slim screens on the posts of the gables, a pair in a V on the northern side of the post and one on the southern: { u, v, y, half }. */
export const SCREENS = (D) => ISLANDS.map((row) => ({ u: 219.5, v: spine(D, row)(219.5), y: 450.52, half: 0.17 }));

// ---- what stands on them -----------------------------------------------------------------------------------------------
/** The glass waiting rooms (outlines on the map; roof, plinth and doors in photos of 2015): a long one and a short one on every island. [row, u0, u1, v0, v1] */
const ROOMS = [['3-4', 95.2, 106.1, 43.7, 46.3], ['5-6', 95, 105.3, 59.5, 62.2], ['7-8', 95.5, 106.2, 73.9, 76.2], ['3-4', 150.3, 157.5, 43.6, 46.2], ['5-6', 150, 157.1, 59, 61.5], ['7-8', 150.4, 157.6, 73.8, 75.7]];
/** The steel cabins near the west end: their corners on the map, from the north-east one round. */
const CABINS = [['3-4', [[-14.7, 39.8], [-15, 42.2], [-21, 41.5], [-20.7, 39.1]]], ['5-6', [[-16.4, 53.7], [-16.7, 56.2], [-22.5, 55.5], [-22.2, 53.1]]], ['7-8', [[-17.9, 67.5], [-18.1, 70], [-24, 69.3], [-23.7, 66.8]]]];
const each = (u, dv, more) => ISLANDS.map((row) => [row, u, dv, more]);
/** Smaller things: their size (m along the platform, m across, m high) and where they stand: [row, u, metres from the line of the posts (north is negative), more]. Photos of 2015 to 2019. */
const PLACES = {
  bench: [[3.7, 1.25, 2.25], [['3-4', 19.8, 0.4, { board: 'netmap' }], ['5-6', 19.8, 0], ['7-8', 19.8, 0], ['3-4', 111.5, 0], ['5-6', 111.5, 0], ['5-6', 121.5, 0, { board: 'netmap' }], ['7-8', 113, 0], ['3-4', 226.5, -0.6], ['5-6', 226.5, -0.62], ['7-8', 226.5, -0.4]]],
  frame: [[2.2, 0.1, 2.55], [['3-4', 12.6, 0.59], ['5-6', 13.9, -1.05], ['7-8', 13, -0.5], ...each(126, 0), ...each(206.5, -0.8)]],
  bin: [[0.42, 0.42, 1.1], [...each(160.1, 0.25), ['3-4', 21.95, 0.28], ['5-6', 21.95, 0.2], ['7-8', 21.95, 0.2], ['5-6', 209.2, -0.5], ['5-6', 209.75, -0.5], ['7-8', 211.2, 0.6]]],
  sorting: [[1.15, 1.05, 1], [['3-4', 17.3, 0.45], ['5-6', 16.8, 0], ['7-8', 17.1, 0], ['3-4', 107.6, 0], ['5-6', 107.3, 0], ['7-8', 146.7, 0], ['3-4', 166.2, 0.05], ['3-4', 209.2, 0.65], ['7-8', 209.2, 0.65]]],
  validator: [[0.3, 0.42, 1.28], [...each(164.4, -0.9), ['3-4', 15.5, 0.75], ['5-6', 15.5, -0.6], ['7-8', 15.5, -0.75]]],
  smoking: [[0.7, 0.6, 2.1], [['3-4', 109.2, 0], ['5-6', 109.2, 0], ['7-8', 115.3, 0]]],
};

/** What stands on platforms 3 to 8: [{ kind, row, u, v (its middle), y (the platform), l, w, h, ring? (corners, when it stands askew), ... }]. Not here, because no photo shows them: the rooms the map has under the
 *  eastern gables, at u 240 to 251. */
export function things(D) {
  const L = [], y = (row, u) => platformAt(D, row)(u)[2];
  for (const [row, u0, u1, v0, v1] of ROOMS) { const u = (u0 + u1) / 2; L.push({ kind: 'room', row, u, v: (v0 + v1) / 2, y: y(row, u), l: u1 - u0, w: v1 - v0, h: 2.6 }); }
  for (const [row, ring] of CABINS) { const [u, v] = [0, 1].map((k) => ring.reduce((a, p) => a + p[k] / 4, 0)); L.push({ kind: 'cabin', row, u, v, y: y(row, u), l: 6.3, w: 2.7, h: 2.9, ring }); }
  for (const [kind, [[l, w, h], P]] of Object.entries(PLACES)) for (const [row, u, dv, more] of P) L.push({ kind, row, u, v: spine(D, row)(u) + dv, y: y(row, u), l, w, h, ...more });
  return L;
}

/** A white line with six ribs, 0.37 m wide, across the platform at the head of every way down, from the line along one edge to that along the other: [{ row, u, v0, v1, y }]. */
export const guides = (D) => ISLANDS.flatMap((row) => D.platforms.find((p) => p.name === row).open.map(([a, , b]) => { const u = a - 0.42 * Math.sign(b - a), [mid, w, top] = platformAt(D, row)(u); return { row, u, v0: mid - w / 2 + 1.03, v1: mid + w / 2 - 1.03, y: top + 0.012 }; }));

/** Between the tracks: boards that forbid to cross them (the first one measured in a photo of 2019, the others in line with it), low signals, one of them lit. */
export const trackside = () => [...[33, 52.75, 68.3].map((v) => ({ kind: 'forbidden', u: 213.3, v, y: 446.95, l: 2.65, w: 0.06, y0: 447.2, y1: 447.86 })),
  ...[[148, 52.6], [148.4, 68.35], [146.9, 68.1, true]].map(([u, v, lit = false]) => ({ kind: 'signal', u, v, y: 446.95, l: 0.24, w: 0.4, lit }))];
/** The pale lid of a cable duct between tracks 6 and 7. */
export const DUCT = [[149.4, 68.1], [157, 68.15], [165.2, 68.3]];
/** The sign on the end wall of a stair, seen by whoever walks down: { u, v, y0, y1, w }. */
export const STAIR_SIGN = { u: 192.62, v: 60.3, y0: 447.22, y1: 447.52, w: 1.6 };

/** Everything one cannot ride through: [{ id, row, ring: [[u, v], ...], y0, y1 }]. */
export function quaySolids(D) {
  const at = (row, u) => platformAt(D, row)(u)[2], box = (id, row, u, v, l, w, high) => { const y = at(row, u); return { id, row, ring: [[u - l / 2, v - w / 2], [u + l / 2, v - w / 2], [u + l / 2, v + w / 2], [u - l / 2, v + w / 2]], y0: y - 0.3, y1: high > 400 ? high : y + high }; };
  return [...LIFTS.map((L) => box('lift', L.row, L.u, L.v, L.w, L.d, L.top)), ...freePosts(D).map((p) => box('post', p.row, p.u, p.v, 0.24, 0.12, p.y1)), ...[...things(D), ...one.things(D)].map((t) => (t.ring ? { id: t.kind, row: t.row, ring: t.ring, y0: t.y - 0.3, y1: t.y + t.h } : box(t.kind, t.row, t.u, t.v, t.l, t.w, t.h))), ...BEFORE, ...TERRACE_SOLIDS, ...TURNTABLE_SOLIDS];
}
