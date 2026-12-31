// Avenue Louis-Ruchonnet 1, the former hotel at the east end of the row over the station square, and the low rounded house at its tip (w35): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: ruchonnet1.js.
// Outline, roofs, eaves, the curve of the bay and of the tip, what stands on the roofs: laser survey of 2025. The survey's old walls stand 0.2 m (avenue) to 1.3 m (south) before the real ones. Fronts: free photographs, each wall laid flat with a camera solved
// on the laser's corners: south side December 2019 (3 cm a pixel); avenue, wall over the low house and its upper floor 1985 and 2024; ground floor of the round end December 2026; south side of the low house December 2019 (behind a scaffold's net) and June 2023.
// Drawn as in spring 2020, like the square before it: no scaffold, banners, letters on roof and walls, no boards over the upper windows, none of the new steel flues.
// Assumed, for no picture shows it: the ground floor along the avenue (shops in every axis; the address stands at the middle one, so the entrance is there), the third window in the south side of the low house (hidden by a mast in one picture, by a post in
// the other; it lies half way between the two that show), base and downpipe of that side, how the scrolls of the iron guards run in detail.
// Frame F: u east along the western half of the south front, c out of it to the square. Every wall has its own line, walked with the outside on the right hand; s = metres along it.
import { makeFrame } from './geom.js';

const RAD = Math.PI / 180, turned = (o, deg) => makeFrame(o, [Math.cos(deg * RAD), Math.sin(deg * RAD)], [-Math.sin(deg * RAD), Math.cos(deg * RAD)]);
export const r1Frame = () => turned([-518.36, -403.98], 22.1);

const PAST = 0.7, SE = [39, 0.855], NE = [40.458, -7.344], T = [-0.98487, -0.17325]; // (PAST: so far the walls run on behind the front of number 3; T: the way west along the avenue)
export const R1 = {
  past: PAST, west: [[0, 0], [16.14, 0]], east: [[18.19, 0.96], SE], gable: [SE, NE], avenue: [NE, [0, -14.46]],
  // the bay between the two halves of the south front: corners of its facets; which of them are lights
  bay: { line: [[16.14, 0], [16.366, 0.264], [16.587, 0.443], [17.039, 0.711], [17.319, 0.822], [18.32, 0.96], [18.64, 0.958], [19.15, 0.955], [19.42, 0.954]], lights: [2, 4, 6], rows: [[450.93, 453.03], [454.07, 456.12], [457.55, 459.28], [460.98, 463.02], [463.3, 464]], from: 1.23,
    // sills under its lights and hoods [lower edge, upper edge, m out], each from a place on the curve to a u; a flat arch on the first hood [u of its middle, half width, crown, thickness], on two brackets; small blocks under the second sill; panels of the parapet
    sills: [[450.65, 450.93, 0.13], [453.97, 454.05, 0.1], [457.46, 457.55, 0.1], [460.87, 460.95, 0.1]], sill: [[16.45, 0.332], 19.22], hoods: [[456.6, 456.8, 0.26, [16.3, 0.187], 19.31], [459.84, 460.04, 0.26, [16.2, 0.07], 19.37]], arch: [18, 1.45, 457.34, 0.19], bracket: [456.36, 0.13], block: [453.8, 0.05], panel: [460.2, 460.62] },
  y: { foot: 446.2, stone: 448.4, base: 451.25, plinth: 451.55, band: [455.13, 455.4], strip: 455.6, string: 463.93, soffit: 464.62, edge: 465, roof: 464.73 },
  groove: { y: 451.7, step: 0.3625, top: 454.86 }, // the first groove, from one to the next, end of the grooved part
  // openings [sill, head]: ground floor, first to third floor; half their width; half the smooth field round those of the ground floor and how far it lies behind the grooves
  ground: [452.57, 454.63], floors: [[455.83, 457.85], [458.99, 460.95], [462.12, 464.03]], half: 0.555, field: 0.64, back: 0.07, deep: 0.24,
  windows: { west: [0.75, 3.45, 6.2, 8.9, 11.6, 14.3], east: [3.325, 6.775, 10.21, 18.01], gable: [2.345, 6.045] },
  casing: { w: 0.28, out: 0.05 }, sill: { half: 0.76, h: 0.12, out: 0.11, low: [0.6, 0.13, 0.015] }, // (low: those of the ground floor)
  // over the first floor a level cornice with an arch on it, over the second a straight cornice under a block: [half length, lower edge, upper edge, m out]
  hood: { level: [1.095, 458.21, 458.36, 0.28], arch: [0.97, 458.78, 0.2, 0.3], straight: [1.05, 461.27, 461.4, 0.25], block: [0.85, 461.6, 0.1], apron: [0.5, 461.7, 461.9] },
  // stairs: two columns of small windows [middle, width, openings], hoods [middle, lower and upper edge of the cornice, crown of the arch on it or 0]
  stairs: { zone: [12.55, 15.2], sill: 450.65, columns: [[13.16, 0.9, [[450.95, 452.78], [454.75, 456.25], [457.95, 459.35], [461.2, 463], [463.35, 464]]], [14.435, 0.95, [[450.95, 452.1], [454.15, 455.6], [457.35, 458.7], [460.55, 463], [463.35, 464]]]], hoods: [[13.16, 456.68, 456.8, 457.14], [14.435, 456.06, 456.18, 456.5], [13.16, 459.8, 459.97, 0], [14.435, 459.15, 459.33, 0]] },
  // base: courses of 0.28 m, one joint at `joint`; arched windows [middle, width, sill, crown, 'w' window with its shutters folded away | 's' shut | 'd' door | 'c' opening of the cellar, closed], a pale block under every window; pane of the doors between two boards
  joint: 448.67, arch: 0.15, pane: [448.55, 449.65], base: { west: [[3.45, 1.13, 449.13, 450.93, 'w'], [6.2, 1.13, 449.13, 450.93, 's'], [8.9, 1.13, 449.13, 450.93, 'w'], [11.6, 1.13, 449.13, 450.93, 'w'], [14.3, 1.13, 449.13, 450.93, 's']], east: [[3.22, 1.1, 447.0, 450.88, 'd'], [6.78, 1.08, 449.13, 450.93, 's'], [9.98, 1.05, 449.13, 450.9, 'w'], [13.66, 0.85, 448.65, 449.15, 'c'], [17.86, 1.1, 447.6, 450.82, 'd']], block: [448.75, 449.13] },
  // cornice: outer edge of the gutter all round, as the laser has it (corners; the bay's part is an arc round its middle; in the west it really ends 0.23 m farther, at the wall of number 3); profile [m from that edge, height]
  edge: { from: [-0.7, 0.68], arc: [[18.19, -1.7], 3.37, 45.07], to: [[39.776, 1.6], [41.34, -7.86], [-0.437, -15.208]], fascia: [[-0.95, 464.62], [-0.09, 464.62], [-0.09, 464.75], [-0.05, 464.77], [-0.05, 464.85], [0, 464.94]], gutter: [[0, 464.94], [0, 465], [-0.6, 464.97]],
    // the flat roof falls from there to two low places, each a short level line across it; between them a saddle [u, c, height], from the avenue's side to the square's
    low: [[[8, -6.5, 464.73], [8, -4.6, 464.73]], [[29, -5.2, 464.74], [29, -1.8, 464.74]]], saddle: [[17, -10.5, 464.94], [17.2, -3.2, 464.965]] },
  // consoles under it: profile [m out, height]; the short one over a window; block over each and between them [half width, lower edge, m out]; places: s along the wall ('k': short)
  console: { half: 0.11, long: [[0, 463.66], [0.1, 463.7], [0.1, 463.93], [0.12, 464.08], [0.3, 464.26], [0.37, 464.4], [0.36, 464.52], [0, 464.52]], short: [[0, 464.12], [0.12, 464.16], [0.32, 464.32], [0.36, 464.52], [0, 464.52]], block: [0.09, 464.5, 0.5] },
  consoles: { west: [-0.95, 0.95], last: 16.0, east: [1.39, 1.89, 2.44, 4.39, 5.09, 5.84, 7.84, 8.54, 9.29, 11.21, 11.71, 12.21, 15.41, 16.21, 17.01, 19.01, 19.91, 20.6], eastKeys: [3.33, 6.78, 10.21, 13.16, 14.46, 18.01], gable: [0.055, 0.575, 1.225, 3.125, 3.775, 4.375, 4.925, 6.875, 7.475, 8.175] },
  // avenue: axes; balconies of stone and of iron [axis, from, to]; tops of their floors, m out; twin doors with a column between them
  axis: { first: 2.1, step: 3.13, n: 13 }, stone: [[0, 0.2, 4], [6, 18.94, 22.9], [12, 37.76, 41]], iron: [[3, 9.96, 13.06], [9, 28.8, 31.84]], tops: [455.31, 458.47, 461.57], out: 1.46,
  balcony: { slab: 0.32, solid: 0.34, rail: [0.87, 1], pier: 0.2, balusters: [0.42, 0.71, 1], scroll: { in: 0.22, half: 0.15, stone: 0.3, iron: 0.15, line: [[1.18, 0.3], [1.26, 0.42], [1.24, 0.58], [1.1, 0.7], [0.85, 0.72], [0.55, 0.82], [0.36, 1], [0.27, 1.22], [0.24, 1.4], [0.13, 1.5], [0, 1.52]] } },
  twin: { at: 0.74, w: 1, column: 0.14, out: 0.2 },
  shop: { w: 2.1, head: 454.35, deep: 0.3, door: 6, plinth: [451.7, 452.0625, 452.425], street: (s) => 450.8 + 0.0284 * s }, // (its plinth goes up with the street in three steps, each as high as a course of the grooves)
  // the low house at the tip: walls, middle and radius of its round end; underside, edge and ridge of the roof, its upturned rim [m from the edge, height], the ends of the ridge (it rises a hand's breadth over five metres); ledge between the floors
  tip: { south: [SE, [57.386, 0.98]], mid: [57.386, -1.7], r: 2.68, round: 7.956, north: [[57.847, -4.34], NE], y: { ledge: [455.2, 455.5], eave: 457.98, edge: 458.2, roof: 458.66 }, slope: [[-0.3, 458.28]], ridge: [[40, -4.75], [58.5, -1.95]], ledge: 0.35, out: 0.69, floor: [455.5, 457.42], half: 0.54, casing: 0.23,
    at: { south: [2.95, 9.35, 15.75], round: [1.55, 3.97, 6.35], north: [2.25, 4.92, 7.58, 10.25, 12.9, 15.55] }, pair: 0.315, cartouche: [0.19, 457.24, 457.64], shop: [1.75, 451.55, 454.35],
    long: [[0, 457.2], [0.1, 457.24], [0.12, 457.5], [0.26, 457.66], [0.36, 457.8], [0.35, 457.93], [0, 457.93]], short: [[0, 457.7], [0.2, 457.74], [0.33, 457.84], [0.33, 457.93], [0, 457.93]], small: { step: 0.455, half: 0.07, line: [[0, 457.7], [0.17, 457.76], [0.28, 457.86], [0.28, 458], [0, 458]] },
    // wide opening of the round end on the ground floor: from, to, sill, head, m in; two columns in it: places, radius, m behind the wall, bands
    open: { s: [2.2, 5.74], y: [451.55, 454.35], deep: 0.55, columns: [2.85, 5.17], r: 0.29, back: 0.26, bands: 7 }, base: [[2.95, 1, 449.4, 450.85, 'w'], [9.35, 1, 449.4, 450.85, 'w'], [15.75, 1, 449.4, 450.85, 'w']], pipe: 5.85 },
  // on the roofs [from u, to u, from c, to c, top, kind, degrees it is turned round its middle]
  things: [[17.15, 19.65, -3.98, -1.18, 465.88, 'box', 7], [18.42, 19.68, -4.94, -4.3, 465.43, 'box', 7], [27.75, 28.9, -0.95, 0.65, 466.08, 'box'], [29.22, 30.2, -1.38, 0.2, 466.5, 'stack', 4], [31.4, 33.75, -0.47, 0.67, 465.33, 'green'], [31.7, 32.65, -3.9, -2.5, 465.0, 'light'], [38.98, 39.85, -3.95, -2.55, 466.3, 'brick'], [51.08, 52.3, 0.42, 1.04, 459.68, 'brick'], [50.4, 51.65, -3.82, -2.76, 459.18, 'light', 4]],
};
/** The place s m along a line of corners, d m to its right. */
export const r1Along = (P, s, d = 0) => { let i = 0, l = 0; for (; ; i++) { l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (s <= l || i + 2 === P.length) break; s -= l; } const [a, b] = [P[i], P[i + 1]], t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [a[0] + t[0] * s - t[1] * d, a[1] + t[1] * s + t[0] * d]; };
/** The round end: s m along it from its south side, d m before its wall. */
export const r1Round = (s, d = 0) => { const { mid, r } = R1.tip, a = 90 * RAD - s / r; return [mid[0] + (r + d) * Math.cos(a), mid[1] + (r + d) * Math.sin(a)]; };
/** n pieces of it from s0 to s1. */
export const r1Arc = (s0, s1, n, d = 0) => Array.from({ length: n + 1 }, (_, i) => r1Round(s0 + ((s1 - s0) * i) / n, d));
/** Edge of the gutter of the tall house, from its south-west end round to the north-west one; n pieces round the bay. */
export const r1Edge = (n = 8) => { const { from, arc: [m, r, a], to } = R1.edge; return [from, ...Array.from({ length: n + 1 }, (_, i) => { const b = (90 + a * (1 - i / n)) * RAD; return [m[0] + r * Math.cos(b), m[1] + r * Math.sin(b)]; }), ...to]; };
/** The same of the low house, from the corner of the tall one round the tip back to it. */
export const r1TipEdge = (n = 14) => { const { out, south, north, round } = R1.tip, l = Math.hypot(north[1][0] - north[0][0], north[1][1] - north[0][1]); return [[south[0][0] + 0.02, south[0][1] + out], ...r1Arc(0, round, n, out), r1Along(north, l - 0.02, out)]; };
/** South wall of the tall house as one line, from behind the neighbour's front to its south-east corner. */
export const r1South = () => [[-PAST, 0], ...R1.bay.line, SE];
/** Its other end: where the wall along the avenue disappears behind the front of number 3. */
export const r1NorthWest = () => [T[0] * PAST, -14.46 + T[1] * PAST];

const F0 = r1Frame(), map = ([u, c]) => { const p = F0(u, 0, c); return [p[0], p[2]]; };
export const r1At = () => [map([20, -5]), map([50, -2])];
/** What goes of the surveyed block of the whole row: the hotel and the tip; number 3 and its annex, west of u = -0.41, stay. */
export const r1Hide = () => [[[-0.41, 3.5], [40, 3.6], [59, 3.4], [62.6, 0.5], [62.6, -4], [59, -7.4], [40, -10.6], [-0.41, -17.4]].flatMap(map)];
/** Walls of both houses. */
export function r1Colliders() {
  const tall = [...r1South(), NE, r1NorthWest()], low = [SE, ...r1Arc(0, R1.tip.round, 10), NE];
  return { decks: [], solids: [{ ring: tall.map(map), y0: 440, y1: R1.y.edge, kind: 'building' }, { ring: low.map(map), y0: 440, y1: R1.tip.y.edge, kind: 'building' }] };
}
