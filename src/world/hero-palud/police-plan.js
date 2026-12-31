// The police headquarters between the Rue Saint-Martin and the Route du Tunnel (police.js): corners, axes, heights, what it hides of the survey and what stops a rider. Owner: hero-palud.
// No drawing in here (used by the colliders and the pipeline too). Walls, piers, roof, terraces and court: laser survey of 2025; windows, fins, gates and the portal: street photographs of 2017 and 2024.
// Nobody published a photograph of the west front: it has the piers and openings of the laser survey and the parts of the east front.
// Frame: the map (x, z), heights over the sea. Fronts run so that their outside lies to the right; s counts from the left end, seen from outside, c before the wall.
import { makeFrame, subFrame } from './geom.js';

const row = (n, a, d) => Array.from({ length: n }, (_, i) => +(a + d * i).toFixed(3));
const E0 = [246.4, -1168.36], E1 = [255.2, -1201.15], E2 = [254.15, -1220.1], E3 = [243.25, -1230.97], E4 = [243.22, -1231.93], E5 = [237.2, -1231.68], TE = [243.88, -1219.43];
const W5 = [214.6, -1230.41], W4 = [208.8, -1230.16], W3 = [208.82, -1229.34], W2 = [199.12, -1217.05], W1 = [200.25, -1196.75], V1 = [202.106, -1189.4], V2 = [203.776, -1184.561], V3 = [205.763, -1179.842], W0 = [209.68, -1170.48], TW = [209.27, -1217.53];
const ARC = { at: [227.458, -1206.88], r: 28.33 };
/** Place on the curved front: s from its middle, east positive. */
export const bow = (s, c = 0) => { const a = s / ARC.r; return [ARC.at[0] + (ARC.r + c) * Math.sin(a), ARC.at[1] - (ARC.r + c) * Math.cos(a)]; };
// what stands between the bays of the curved front: from, to, how far out at both ends, top. The faces of the fins are turned a little to the east; the second piece from the west is a tall pillar.
const fin = (s) => [s + 0.19, s - 0.19, 0.18, 0.02], POSTS = [[9.9, 8.86, 0.16, 0.16], ...[7.35, 5.65, 4, 2.38, 0.3].map(fin), [-1.27, -2.4, 0.53, 0.53, 530.3], ...[-3.87, -5.66, -7.45, -9.23, -10.95].map(fin), [-12.45, -13.31, 0.16, 0.16]];
const FACETS = [9.89, 7.35, 5.65, 4, 2.38, 0.3, -1.835, -3.87, -5.66, -7.45, -9.23, -10.95, -13.31];
const COURT = [[239, -1209.6], [244.45, -1209.6], [244.55, -1199.6], [240.4, -1183.25], [216.05, -1183.3], [210.5, -1198.3], [210.5, -1208], [215.8, -1208]];

export const PO = {
  E0, E1, E2, E3, E4, E5, TE, W0, V3, V2, V1, W1, W2, W3, W4, W5, TW, posts: POSTS, facets: FACETS,
  // heights every front has in common: foot of the walls, slope over the bays, brown band under the roof, its gutter and edge
  y: { foot: 515.6, slope: [527.1, 528.15], band: [528.1, 528.42], gutter: 531.42, eaves: 531.62 },
  // the roof over the band: before the wall, height; the windows in it stand upright 0.78 m behind the wall, from the second point to the fifth
  mansard: [[-0.25, 528.4], [-0.275, 528.95], [-0.3, 529.4], [-0.45, 530], [-0.62, 530.6], [-0.75, 531], [-0.87, 531.42]], pane: { c: -0.78, w: 0.85 }, edge: -0.92, bow: 0.12, // (over the curved front it stands further out)
  head: 523.92, second: [525.25, 526.65], sill: 524.8,     // top of the windows of the first floor; windows of the second, foot of the sloped sill before them
  pier: { w: 0.5, foot: 524.55, line: [[0.42, 524.55], [0.45, 524.8], [0.28, 525], [0.36, 526.3], [0.42, 526.65]], beam: [0.42, 526.65, 0.47] },
  fin: { y: [517.62, 518.1, 519.65, 520.08], w: [0.2, 0.165, 0.2], pitch: 0.83, pair: 0.17, c: -0.1, back: -0.42 },
  hole: [517.57, 520.16],       // openings of the ground floor with their fins
  // along the streets: windows of the first floor {at, w, y0}, bays of the second {at, piers}, fins [from, to, pairs], windows in the roof
  eastSouth: {
    a: E0, b: E1, first: [{ at: row(8, 0.69, 1.555), w: 1, y0: 522.35 }, { at: row(10, 17.02, 1.7), w: 1.1, y0: 521.72 }], bays: [{ at: row(8, 0.69, 1.555), piers: row(9, -0.08, 1.555), ends: [-0.3, 12.61] }, { at: row(10, 17.02, 1.7), piers: row(11, 16.17, 1.7), ends: [15.92, null] }],
    fins: [[16.6, 20.27, 4], [20.83, 24.5, 4], [25.06, 28.73, 4], [29.29, 32.96, 4]], ledges: [[520.75, 520.85, 16.1, null], [521.48, 521.7, 16.1, null]], attic: [...row(8, 0.69, 1.555), ...row(10, 17.3, 1.7)],
  },
  east: {
    a: E1, b: E2, first: [{ at: row(10, 2.22, 1.7), w: 1.1, y0: 521.72 }], bays: [{ at: row(10, 2.22, 1.7), piers: row(11, 1.37, 1.7), ends: [null, 18.62] }],
    fins: [[0.49, 4.16, 4], [4.72, 8.39, 4], [9.15, 11.19, 2]], portal: [12.18, 17.65], ledges: [[520.75, 520.85, null, 17.93], [521.48, 521.7, null, 18.32]], attic: row(10, 0.72, 1.7),
  },
  // the west front has the plain piece without openings at the ground at its south end, as the east side, from the second bend on
  west: {
    a: W2, b: W1, first: [{ at: row(9, 2.05, 1.985), w: 1.27, y0: 522.35 }], bays: [{ at: row(9, 2.05, 1.985), piers: row(10, 1.06, 1.985), ends: [0.81, null] }],
    fins: [[1.35, 6.7, 6], [7.55, 13.6, 7], [14.35, 20.1, 7]], ledges: [[520.9, 521, 0.95, null], [522.13, 522.35, 0.95, 12.4]], attic: row(9, 2.25, 1.985), hole: [517.02, 520.16],
  },
  west1: { a: W1, b: V1, first: [{ at: row(4, 1.55, 1.705), w: 1.1, y0: 522.35 }], bays: [{ at: row(4, 1.55, 1.705), piers: row(4, 0.7, 1.705), ends: [null, null] }], fins: [[0.5, 5.9, 6], [6.86, 7.5, 1]], ledges: [[520.9, 521, null, null]], attic: row(4, 1.7, 1.705), hole: [517.02, 520.16] },
  west2: { a: V1, b: V2, first: [{ at: [1.55, 3.65], w: 1.1, y0: 522.35 }], bays: [{ at: [1.55, 3.65], piers: [0.5, 2.6, 4.7], ends: [null, null] }], fins: [[0.02, 4.5, 5]], ledges: [[520.9, 521, null, 4.5]], attic: row(3, 0.95, 1.705), hole: [517.02, 520.16] },
  west3: { a: V2, b: V3, first: [{ at: row(3, 0.85, 1.705), w: 1.1, y0: 522.35 }], bays: [{ at: row(3, 0.85, 1.705), piers: row(3, 0, 1.705), ends: [null, null] }], fins: [], ledges: [], attic: row(3, 0.95, 1.705), hole: [517.02, 520.16] },
  west4: { a: V3, b: W0, first: [{ at: row(6, 0.85, 1.705), w: 1.1, y0: 522.35 }], bays: [{ at: row(6, 0.85, 1.705), piers: row(7, 0, 1.705), ends: [null, 10.15] }], fins: [], canopy: [1.15, 5.55, 520.6, 1.65], ledges: [], attic: row(6, 1, 1.705), hole: [517.02, 520.16] },
  // the cut corners: windows over the ledge, openings with fins or a garage; parapet, terrace behind it
  cut: { top: 525.08, crest: 525.2, floor: 524.6, inner: -0.42, over: 0.38 },
  cutNE: { a: E2, b: E3, at: row(7, 2.269, 1.915), w: 1.27, y0: 521.72, fins: [[1.61, 7.8, 7], [8.21, 14.4, 7]], ledges: [[520.75, 520.85, 1.5, 14.5], [521.48, 521.7, 1.5, 14.5]] },
  cutNW: { a: W3, b: W2, at: row(5, 5.3, 1.915), w: 1.27, y0: 522.35, fins: [], garage: [8.8, 13.3, 520.1], ledges: [] },
  terraceNE: { a: E2, b: TE, at: row(4, 1.72, 2.5) }, terraceE: { a: TE, b: E4, at: row(6, 0.92, 1.69) }, terraceW: { a: W4, b: TW, at: row(6, 3.2, 1.75) }, terraceNW: { a: TW, b: W2, at: row(4, 0.6, 2.55) },
  // the recesses beside the curved front (s from the outer side): arch with its gate, brown bay
  recess: { arch: [0.87, 4.63, 518.97], gate: -0.9, posts: [0.97, 1.83, 2.75, 3.6, 4.5], base: 517.45, bay: { u: [0.95, 4.87], holes: [[1.16, 2.03], [2.48, 3.34], [3.77, 4.65]], c: 0.36, tip: 0.23, foot: 521.15, sill: 522.15, head: 523.55, front: 524, top: 524.66, slots: [2.23, 3.54] } },
  recessNE: { a: E4, b: E5, left: true }, recessNW: { a: W5, b: W4, left: false },
  // storeys of the curved front: green panel or window from … to …; how far out they stand, the metal sills under the windows too
  curve: { base: [518.05, 0.05], rows: [[518.05, 519.04, 'panel'], [519.04, 520.5, 'glass'], [520.5, 522.17, 'panel'], [522.17, 523.6, 'glass'], [523.6, 525.44, 'panel'], [525.44, 526.88, 'glass'], [526.88, 528.1, 'panel']], panel: -0.18, glass: -0.38, sill: 0.04 },
  portal: { c: -0.24, back: -1, t: [3.2, 5.4], top: 520.12, sign: 519.83, door: [3.8, 4.75, 519.64], floor: 517.38, ceiling: 520.2 }, // t from the right end of the east front
  yard: [[217.25, -1173.72], [220.4, -1172.15], [225.2, -1171.95], [225.2, -1170.4], [235, -1170.3]], // to the narrow yard between the neighbours
  // walls towards the houses next door, west and east [x, z, top], from the front to the yard and back: seen in the gap beside their corners only
  party: [[[209.64, -1170.57, 528.1], [210.49, -1170.93, 528.1], [210.49, -1170.93, 531.6], [215, -1172.86, 532.46], [217.32, -1173.86, 531.95], [217.68, -1174.6, 531.9]],
    [[234.95, -1170.35, 531.64], [234.3, -1172.37, 531.77], [237.8, -1171.5, 531.67], [241.4, -1170.57, 532.38], [245.56, -1169.5, 531.61], [245.56, -1168.7, 531.6], [245.56, -1168.7, 528.1], [246.43, -1168.46, 528.1]]],
  court: { walls: COURT, ground: 516.9, attic: [[1.1, 3.1], [], [2.1, 3.9, 5.7, 7.5, 9.3, 11.1, 12.9, 14.7], row(12, 2.71, 1.69), row(9, 1.6, 1.6), row(4, 2.4, 1.7), []] },
  apse: { at: [227.62, -1200.45], r: 11.78, ends: [-1209.4, -1211], line: [[-0.25, 528.4], [-0.45, 530.2], [-0.83, 531.2], [-1.25, 532.05], [-1.55, 532.75]] },
};
export const poFrame = () => makeFrame([0, 0], [1, 0], [0, 1]);
/** Frame and length of the front from a to b. */
export const poFront = (a, b) => ({ F: subFrame(poFrame(), a[0], a[1], b[0] - a[0], b[1] - a[1]), L: Math.hypot(b[0] - a[0], b[1] - a[1]) });
/** Fronts along a line of corners, each with k0 and k1: how much its ends move outwards per metre before the wall, so that two neighbours meet. ends: that of the two open ends. */
export function poChain(P, ends = [0, 0]) {
  const S = P.slice(1).map((b, i) => ({ a: P[i], b, ...poFront(P[i], b) })), turn = (p, q) => { const x = p.F.t[0] * q.F.t[1] - p.F.t[1] * q.F.t[0], y = p.F.t[0] * q.F.t[0] + p.F.t[1] * q.F.t[1]; return -Math.tan(Math.atan2(x, y) / 2); };
  S.forEach((s, i) => { s.k0 = i ? S[i - 1].k1 : ends[0]; s.k1 = i + 1 < S.length ? turn(s, S[i + 1]) : ends[1]; }); return S;
}
/** The line of corners moved out by d. */
export const poOffset = (P, d) => { const S = poChain(P), at = (s, u) => { const p = s.F(u, 0, d); return [p[0], p[2]]; }; return [at(S[0], 0), ...S.map((s) => at(s, s.L + s.k1 * d))]; };
/** Corners of the walls under the roof, from the neighbour in the Rue Saint-Martin round to the one behind it. */
export const poUpper = () => [E0, E1, E2, TE, E4, E5, ...FACETS.map((s) => bow(s)), W5, W4, TW, W2, W1, V1, V2, V3, W0];
export const poAt = () => [[205, -1200], [250, -1200], [227, -1178]];
/** What goes of the survey's block, in three parts without a corner turned inwards (deck_cuts.mjs divides the walls that run on into the houses next door). */
export const poHide = () => [
  [[208.9, -1170.24], [217.3, -1173.85], [217.3, -1236], [208, -1231.5], [198.5, -1217.4], [199.5, -1196.6], [201.4, -1189.2], [203, -1184.3], [205, -1179.5]],
  [[217.3, -1173.95], [225.1, -1171.22], [232.2, -1170.75], [233.6, -1170.7], [234.25, -1172.5], [234.7, -1236], [217.3, -1236]], // (the corner at the yard belongs to the house next door)
  [[234.2, -1172.45], [247, -1169.19], [255.9, -1201.2], [254.9, -1220.6], [244.2, -1232.5], [234.2, -1236]],
].map((r) => r.flat());
/** The whole outline is closed for a rider: no way leads through the gates. The survey's walls stand up to a metre further in. */
export function poColliders() {
  const pillar = [[-1.27, 0], [-1.27, 0.53], [-2.4, 0.53], [-2.4, 0]].map(([s, c]) => bow(s, c));
  return { decks: [], rails: [], solids: [
    { ring: [E0, E1, E2, E3, E4, E5, ...FACETS.map((s) => bow(s, 0.16)), W5, W4, W3, W2, W1, V1, V2, V3, W0, [217.2, -1173.8], [225.2, -1171.6], [234.2, -1172.3]], y0: 505, y1: 525, kind: 'building' }, { ring: pillar, y0: 505, y1: 530.3, kind: 'building' }] };
}
