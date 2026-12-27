// Hôtel Royal Savoy, the entrance (report 113, third time): porch with its roof, steps and landing, and what stands and lies on the forecourt: way in from the street, island with the
// barriers, garage ramp, hut. Owner: hero-palud. Called by savoy.js.
// Measured: roof planes, gables, eaves, landing, steps (five risers of 13 cm everywhere) on the laser of 2025; pillars, island, stone lines, grids on the 10 cm photo of 2023; heights of the
// pillars, form of the brow, the arch and the piers, board, railings, hut on photos of the hotel (one from the air, one from the drive; for comparison only).
// Both photos and the laser show steps, no ramp, at the north-east end of the landing too.
// Frames as in savoy.js. The gables have their own: s along the wall from the middle of the arch, t outward.
import earcut from 'earcut';
import { box, makeFrame, planeFan, rgb, inscription } from './geom.js';
import { front, spin, edge } from './fronts.js';

export const PO = {
  floor: 411.97, eave: 415.78, pitch: 0.405, back: -4.9, wall: 1.85, bays: [28.9, 37.9],
  // eaves: ends in u, front in c; the corners between them follow from the lines before the gables (t = T)
  ends: [22.8, 43.8], edge: 4.1,
  gables: [ // at: middle of the arch; d: along the wall; T: eave before it; run: ends of the wall under the eave; stairs: [s0, s1, t of the first riser]
    { at: [26.95, -0.44], d: [0.648, 0.762], T: 2.7, run: [-2.7, 3.0], stairs: [-1.2, 1.95, 3.7] },
    { at: [39.9, -0.17], d: [0.703, -0.711], T: 2.35, run: [-2.85, 3.42], stairs: [-2.25, 1.45, 3.4] }],
  gable: { half: 2.9, shoulder: 2.45, top: 1.15, y: [417.5, 419.04], ridge: 418.66, slope: 0.74 },
  hood: { ridge: 417.5, brow: 416.72, flat: 1.28, foot: 2.45, hip: 1.0 }, // small roof over the arch: ridge, eave where it swings up, half widths, depth of the front hip
  arch: { half: 1.65, spring: 414.45 }, riser: 0.13, tread: 0.4,
  long: { u: [29.2, 36.6], c: 3.27, tread: 0.355 },
  landing: [[23.4, -4.6], [23.4, 1.05], [25.42, 3.45], [25.75, 3.27], [29.2, 3.27], [36.6, 3.27], [40.2, 3.27], [40.72, 3.8], [43.32, 1.18], [43.5, 1.0], [43.5, -4.6]],
  sit: [[43.5, -2.3], [45.6, -2.95], [48.2, -2.8]],
};
/** What stands on the forecourt, in local metres [x, z]. Its asphalt and the flush stone lines: pipeline/cover/savoy.json. */
export const YARD = {
  dir: [0.9457, 0.325],
  pillars: [[-453.1, 265.75], [-450.4, 266.7], [-438.4, 271.0], [-435.35, 272.05]], ground: 411, high: 2.35,
  dome: [-443.75, 268.72], island: { x: -444.05, z: [271.35, 276.15], half: 0.27, top: 411.12 },
  posts: [[271.7, 0], [272.9, 1], [274.65, 1], [275.75, 0]], // on the island: 0 barrier, 1 ticket machine
  wall: [[-435.05, 271.55], [-433.6, 267.4], [-408.0, 276.9]], board: [[-433.9, 268.75], [-434.7, 271.25]],
  pit: [[-435.55, 272.2], [-436.85, 277.4], [-434.6, 278.92], [-425.4, 281.82]], pitTail: [[-423.95, 282.45], [-423.2, 283.35], [-423.05, 284.7]], pitMid: [-431, 276],
  grids: [[-441.6, 295.25], [-400.3, 289.7]],
  hut: { ring: [[-453.62, 284.28], [-452.27, 282.18], [-449.48, 283.38], [-450.25, 286.44], [-454.18, 291.64]], foot: 409.6, top: 413.88, ridge: 414.85 },
};
const E = { plaster: rgb('#e3dac6'), stone: rgb('#d9cfb9'), step: rgb('#d8ccb2'), slab: rgb('#a5a297'), tile: rgb('#94734f'), ridge: rgb('#7f6144'), gutter: rgb('#a3adae'), soffit: rgb('#e0d6c0'), dark: rgb('#1c2023'), frame: rgb('#2b2622'), pot: rgb('#8d8377'), plant: rgb('#4b3a34'), rail: rgb('#c9c6bd'),
  ochre: rgb('#948061'), cap: rgb('#b39a75'), pale: rgb('#d5cfc1'), kerb: rgb('#cfc4ae'), box: rgb('#b9b9b4'), machine: rgb('#33373a'), white: rgb('#efeeea'), hut: rgb('#c9a75f'), band: rgb('#dcd3bf'), shingle: rgb('#8b7963'), rough: rgb('#a9a295'), red: rgb('#b5402c') };
const WORLD = makeFrame([0, 0], [1, 0], [0, 1]), UP = [0, 1, 0], DOWN = [0, -1, 0];

/** Frame of a gable: s, y, t. */
export const gableFrame = (F, g) => edge(F, [g.at, [g.at[0] + g.d[0], g.at[1] + g.d[1]]]);
const outOf = (g) => [-g.d[1], g.d[0]];
/** (s, t) of a gable -> (u, c). */
export const at = (g, s, t) => { const n = outOf(g); return [g.at[0] + s * g.d[0] + t * n[0], g.at[1] + s * g.d[1] + t * n[1]]; };
/** Height of the lower edge of the small roof at s: level over the arch, a soft curve down to the gutter. */
export function brow(s) { const H = PO.hood, x = Math.min(1, Math.max(0, (Math.abs(s) - H.flat) / (H.foot - H.flat))); return H.brow - (H.brow - PO.eave) * (0.45 * x + 0.55 * x * x * (3 - 2 * x)); }
/** Distances from the five eaves: the main roof is the lowest of its planes. */
const planes = () => [(u, c) => PO.edge - c, ...PO.gables.map((g) => { const n = outOf(g); return (u, c) => g.T - (u - g.at[0]) * n[0] - (c - g.at[1]) * n[1]; }), (u) => u - PO.ends[0], (u) => PO.ends[1] - u];
/** The eaves as [u, c], from the wall at the north-east end round to the other: straight pieces only. */
export function eaves() {
  const cross = (g, k, v) => { const n = outOf(g), b = g.at[0] * n[0] + g.at[1] * n[1] + g.T; return k ? [(b - v * n[1]) / n[0], v] : [v, (b - v * n[0]) / n[1]]; }, [a, b] = PO.gables;
  return [[PO.ends[0], PO.back], cross(a, 0, PO.ends[0]), cross(a, 1, PO.edge), cross(b, 1, PO.edge), cross(b, 0, PO.ends[1]), [PO.ends[1], PO.back]];
}
/** The gutter line [u, c, y]: the eaves with the brow over each arch. */
export function gutter(n = 10) {
  const P = eaves().map(([u, c]) => [u, c, PO.eave]), over = (g) => Array.from({ length: 2 * n + 3 }, (_, i) => { const k = i - n - 1, s = Math.abs(k) > n ? Math.sign(k) * PO.hood.foot : k === 0 ? 0 : Math.sign(k) * (PO.hood.flat + ((PO.hood.foot - PO.hood.flat) * (Math.abs(k) - 1)) / n); return [...at(g, s, g.T), brow(s)]; });
  return [P[0], P[1], ...over(PO.gables[0]), P[2], P[3], ...over(PO.gables[1]), P[4], P[5]];
}
const clip = (ring, f) => { const out = []; ring.forEach((b, i) => { const a = ring.at(i - 1), p = f(...a), q = f(...b); if (p >= 0 !== q >= 0) { const t = p / (p - q); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (q >= 0) out.push(b); }); return out; };
/** A level polygon [[u, c] …], also one with notches. */
function level(B, F, ring, y, col, want = UP) { const I = earcut(ring.flat()), P = ([u, c]) => F(u, y, c); for (let i = 0; i < I.length; i += 3) B.otri(P(ring[I[i]]), P(ring[I[i + 1]]), P(ring[I[i + 2]]), col, want); }
/** A bar between two points of the world, w wide and h high. */
function bar(B, a, b, w, h, col) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, n = [(-(b[2] - a[2]) / l) * (w / 2), 0, ((b[0] - a[0]) / l) * (w / 2)], p = (q, s, y) => [q[0] + s * n[0], q[1] + y, q[2] + s * n[2]];
  B.oquad(p(a, -1, h), p(b, -1, h), p(b, 1, h), p(a, 1, h), col, UP); B.oquad(p(a, -1, 0), p(b, -1, 0), p(b, 1, 0), p(a, 1, 0), col, DOWN);
  for (const s of [-1, 1]) B.oquad(p(a, s, 0), p(b, s, 0), p(b, s, h), p(a, s, h), col, [n[0] * s, 0, n[2] * s]);
}
/** Thin metal railing along [[u, c] …] on the height y: a post every `step` m, a rail on top and one half way. */
function rails({ B, near }, F, pts, y, h, col, step = 1.15) {
  B.F = F; B.use('paint'); B.pat = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], ya = a[2] ?? y, yb = b[2] ?? y, P = (t, d) => F(a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + d, a[1] + (b[1] - a[1]) * t);
    bar(B, P(0, h - 0.04), P(1, h - 0.04), 0.045, 0.04, col); if (!near) continue; bar(B, P(0, h * 0.5), P(1, h * 0.5), 0.02, 0.025, col);
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = i ? 1 : 0; j <= n; j++) { const q = P(j / n, 0), r = 0.018; box(B, WORLD, q[0] - r, q[0] + r, q[1], q[1] + h - 0.04, q[2] - r, q[2] + r, col, 'fblr'); }
  }
}
/** Steps down from the landing: five risers. Q: frame, [a, b] their ends, t0 the first riser. */
function flight({ B, near }, Q, a, b, t0, tread) { B.F = Q; B.use('stone'); B.pat = -1; if (!near) { B.oquad(Q(a, PO.floor, t0), Q(b, PO.floor, t0), Q(b, 411.2, t0 + 4.6 * tread), Q(a, 411.2, t0 + 4.6 * tread), E.step, Q.dir(0, 1, 1)); return; } for (let i = 0; i < 4; i++) box(B, Q, a, b, i > 2 ? 410.8 : PO.floor - PO.riser * (i + 2) - 0.02, PO.floor - PO.riser * (i + 1), t0 - 0.02 + i * tread, t0 + (i + 1) * tread, E.step, 'ft'); B.oquad(Q(a, PO.floor - PO.riser - 0.02, t0), Q(b, PO.floor - PO.riser - 0.02, t0), Q(b, PO.floor, t0), Q(a, PO.floor, t0), E.step, Q.dir(0, 0, 1)); }

function roof(ctx, F) {
  const { B, near } = ctx, H = PO.hood, A = PO.gable, D = planes(), top = (u, c) => PO.eave + PO.pitch * Math.min(...D.map((d) => d(u, c))), ring = eaves();
  B.F = F; B.use('roof'); B.pat = 0;
  for (const d of D) { let P = ring; for (const e of D) if (e !== d && P.length) P = clip(P, (u, c) => e(u, c) - d(u, c)); for (let i = 1; i + 1 < P.length; i++) B.otri(...[P[0], P[i], P[i + 1]].map(([u, c]) => F(u, top(u, c), c)), E.tile, UP); }
  const hip = (a, b, w = 0.13) => { if (near) for (const s of [-1, 1]) { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, n = [(-(b[2] - a[2]) / l) * w * s, 0, ((b[0] - a[0]) / l) * w * s], q = (p, k) => [p[0] + n[0] * k, p[1] + (k ? -0.02 : 0.09), p[2] + n[2] * k]; B.oquad(q(a, 0), q(b, 0), q(b, 1), q(a, 1), E.ridge, UP); } };
  { const P = ring.slice(1, 5); // hips of the main roof: from each corner of the eaves up the line where its two planes meet
    for (const [k, [i, j]] of [[0, [3, 1]], [1, [1, 0]], [2, [0, 2]], [3, [2, 4]]]) { let q = P[k]; const g = [D[i], D[j]].map((d) => [d(q[0] + 1, q[1]) - d(...q), d(q[0], q[1] + 1) - d(...q)]), w = [-(g[0][1] - g[1][1]), g[0][0] - g[1][0]], l = Math.hypot(...w) * Math.sign(g[0][0] * w[0] + g[0][1] * w[1]), e = [w[0] / l, w[1] / l]; let t = 0; while (t < 9) { const p = [q[0] + e[0] * (t + 0.1), q[1] + e[1] * (t + 0.1)]; if (p[1] < -3.4 || Math.min(...D.map((d) => d(...p))) < D[i](...p) - 1e-3) break; t += 0.1; } const p = [q[0] + e[0] * t, q[1] + e[1] * t]; hip(F(q[0], top(...q), q[1]), F(p[0], top(...p), p[1])); } }
  for (const g of PO.gables) {
    const Q = gableFrame(F, g), T = g.T; B.F = Q; B.use('roof');
    // behind the gable: a pitched roof back to the tower
    for (const k of [-1, 1]) B.oquad(Q(0, A.ridge, -0.05), Q(k * 3, A.ridge - 3 * A.slope, -0.05), Q(k * 3, A.ridge - 3 * A.slope, -4.6), Q(0, A.ridge, -4.6), E.tile, Q.dir(k * 0.5, 1, 0)); hip(Q(0, A.ridge, -0.3), Q(0, A.ridge, -4.4));
    // before it: the small roof over the arch, its front hip, and both flanks that run out into the eaves
    const n = near ? 10 : 1, side = Array.from({ length: n + 1 }, (_, i) => H.flat + ((H.foot - H.flat) * i) / n);
    B.otri(Q(0, H.ridge, T - H.hip), Q(-H.flat, H.brow, T), Q(H.flat, H.brow, T), E.tile, Q.dir(0, 1, 1));
    for (const k of [-1, 1]) {
      B.oquad(Q(0, H.ridge, 0), Q(k * H.flat, H.brow, 0), Q(k * H.flat, H.brow, T), Q(0, H.ridge, T - H.hip), E.tile, Q.dir(k * 0.5, 1, 0)); hip(Q(0, H.ridge, T - H.hip), Q(k * H.flat, H.brow, T), 0.11);
      for (let i = 0; i < n; i++) B.oquad(Q(k * side[i], brow(side[i]), 0), Q(k * side[i + 1], brow(side[i + 1]), 0), Q(k * side[i + 1], brow(side[i + 1]), T), Q(k * side[i], brow(side[i]), T), E.tile, Q.dir(k * 0.5, 1, 0));
    }
    hip(Q(0, H.ridge, 0), Q(0, H.ridge, T - H.hip), 0.11);
    // coping of tiles on the gable
    const C = [[-A.half - 0.12, A.y[0]], [-A.shoulder - 0.05, A.y[0]], [-A.top - 0.05, A.y[1]], [A.top + 0.05, A.y[1]], [A.shoulder + 0.05, A.y[0]], [A.half + 0.12, A.y[0]]], up = near ? 0.13 : 0.1, f = 0.24, b = -0.56;
    for (let i = 0; i + 1 < C.length; i++) { const [p, q] = [C[i], C[i + 1]], n_ = Q.dir(p[1] - q[1], q[0] - p[0], 0), m = -0.16, r = up + 0.09; B.use('roof');
      if (near) { B.oquad(Q(p[0], p[1] + up, f), Q(q[0], q[1] + up, f), Q(q[0], q[1] + r, m), Q(p[0], p[1] + r, m), E.tile, n_); B.oquad(Q(p[0], p[1] + up, b), Q(q[0], q[1] + up, b), Q(q[0], q[1] + r, m), Q(p[0], p[1] + r, m), E.tile, n_); } else B.oquad(Q(p[0], p[1] + up, f), Q(q[0], q[1] + up, f), Q(q[0], q[1] + up, b), Q(p[0], p[1] + up, b), E.tile, n_);
      if (near) for (const [t, w] of [[f, 1], [b, -1]]) B.oquad(Q(p[0], p[1] - 0.04, t), Q(q[0], q[1] - 0.04, t), Q(q[0], q[1] + up, t), Q(p[0], p[1] + up, t), E.ridge, Q.dir(0, 0, w)); if (near) B.oquad(Q(p[0], p[1] - 0.04, f), Q(q[0], q[1] - 0.04, f), Q(q[0], q[1] - 0.04, b), Q(p[0], p[1] - 0.04, b), E.plaster, DOWN); }
  }
  // gutter board all the way round, one line with the brow
  { const L = near ? gutter(10) : eaves().map(([u, c]) => [u, c, PO.eave]); B.F = F; B.use('paint'); B.pat = 0; for (let i = 0; i + 1 < L.length; i++) { const [p, q] = [L[i], L[i + 1]], n = F.dir(-(q[1] - p[1]), 0, q[0] - p[0]), l = Math.hypot(n[0], n[2]) || 1, o = (P, y, d) => { const v = F(P[0], P[2] + y, P[1]); return [v[0] + (n[0] / l) * d, v[1], v[2] + (n[2] / l) * d]; };
    B.oquad(o(p, -0.22, 0.07), o(q, -0.22, 0.07), o(q, 0.05, 0.1), o(p, 0.05, 0.1), E.gutter, n); if (near) { B.oquad(o(p, 0.05, 0.1), o(q, 0.05, 0.1), o(q, 0.03, -0.06), o(p, 0.03, -0.06), E.gutter, UP); B.oquad(o(p, -0.22, 0.07), o(q, -0.22, 0.07), o(q, -0.22, -0.05), o(p, -0.22, -0.05), E.gutter, DOWN); } } }
  // smooth soffit: level, with a vault under each brow
  { const y = PO.eave - 0.22, e = eaves(), [a, b] = PO.gables, h = H.foot, notch = (g) => [at(g, -h, g.T), at(g, -h, -0.3), at(g, h, -0.3), at(g, h, g.T)]; B.F = F; B.use('stone'); B.pat = -1; level(B, F, near ? [e[0], e[1], ...notch(a), e[2], e[3], ...notch(b), e[4], e[5]] : e, y, E.soffit, DOWN);
    if (near) for (const g of PO.gables) { const Q = gableFrame(F, g), n = 10, S = Array.from({ length: n + 1 }, (_, i) => H.flat + ((h - H.flat) * i) / n), S2 = [...S.map((s) => -s).reverse(), ...S]; B.F = Q; for (let i = 0; i + 1 < S2.length; i++) B.oquad(Q(S2[i], brow(S2[i]) - 0.22, 0), Q(S2[i + 1], brow(S2[i + 1]) - 0.22, 0), Q(S2[i + 1], brow(S2[i + 1]) - 0.22, g.T), Q(S2[i], brow(S2[i]) - 0.22, g.T), E.soffit, DOWN); } }
}

export function porch(ctx, F) {
  const { B, near } = ctx, y0 = 410.6, fl = PO.floor, top = PO.eave - 0.2, [b0, b1] = PO.bays, S = { pat: -1, col: E.stone, trim: E.plaster, bar: E.frame, reveal: E.plaster };
  roof(ctx, F);
  // long front: three bays of dark glass between square columns, heads slightly curved
  { const w = (b1 - b0) / 3; front(ctx, F, [[b0, PO.wall], [b1, PO.wall]], { y0, y1: top, style: S, rows: [{ at: [0.5, 1.5, 2.5].map((k) => k * w), w: w - 0.44, y0: fl + 0.04, y1: 415.3, arch: true, rise: 0.42, cols: 3, rows: 1, barW: 0.035, trim: false, sill: false, drape: 0, seg: 8, depth: 0.55 }] });
    B.F = F; B.use('stone'); B.pat = -1; for (let i = 0; i < 4; i++) { if (!near) break; const u = b0 + i * w, c = PO.wall, q = (h, a, b, d) => box(B, F, u - h, u + h, a, b, c - 0.1, c + d, E.plaster, 'flrt' + (a > fl + 1 ? 'd' : '')); q(0.21, fl, 414.36, 0.2); if (!near) continue; q(0.27, fl, fl + 0.32, 0.27); q(0.25, 414.3, 414.42, 0.24); q(0.31, 414.42, 414.56, 0.3); } }
  for (const [i, g] of PO.gables.entries()) {
    const Q = gableFrame(F, g), A = PO.gable, R = PO.arch, [a, b] = g.run, x = A.half, W = [[a, y0], [b, y0], [b, 415.9], [x, 415.9], [x, A.y[0]], [A.shoulder, A.y[0]], [A.top, A.y[1]], [-A.top, A.y[1]], [-A.shoulder, A.y[0]], [-x, A.y[0]], [-x, 415.9], [a, 415.9]];
    // smooth plaster, one deep round arch, the glass far back in it
    front(ctx, F, [at(g, 0, 0), at(g, 1, 0)], { y0, y1: A.y[1], style: { ...S, col: E.plaster }, outline: W, rows: [{ at: [0], w: 2 * R.half, y0: fl + 0.02, y1: R.spring + R.half, arch: true, cols: 4, rows: 1, barW: 0.04, trimW: 0.2, sill: false, drape: 0, seg: near ? 16 : 5, trimSeg: 14, depth: 1.25 }] });
    B.F = Q; B.use('stone'); B.pat = -1; if (near) planeFan(B, makeBack(Q), [[-x, 415.9], [-x, A.y[0]], [-A.shoulder, A.y[0]], [-A.top, A.y[1]], [A.top, A.y[1]], [A.shoulder, A.y[0]], [x, A.y[0]], [x, 415.9]].map(([s, y]) => [-s, y]), 0.4, E.plaster); box(B, Q, -x, x, 415.9, A.y[0], -0.4, 0, E.plaster, 'lr');
    // the shoulder towards the long front goes on behind the gable: a short pier under its own tiles
    { const k = i ? -1 : 1, p = Math.min(k * A.shoulder, k * x), q = Math.max(k * A.shoulder, k * x); B.use('stone'); if (near) box(B, Q, p, q, 415.9, A.y[0], -0.95, 0, E.plaster, 'blr'); B.use('roof'); box(B, Q, p - 0.04, q + 0.04, A.y[0], A.y[0] + 0.13, -1.05, -0.5, E.tile, near ? 'fblrtd' : 't'); B.use('stone'); }
    // broad square piers with a plain capital
    for (const k of [-1, 1]) { const q = (s0, s1, p, r, d) => box(B, Q, Math.min(k * s0, k * s1), Math.max(k * s0, k * s1), p, r, -0.02, d, E.stone, 'flrt' + (p > fl + 1 ? 'd' : '')), e = k > 0 ? b : -a; q(1.8, e, fl - 0.3, 414.3, 0.2); if (near) { q(1.75, e + 0.05, fl, fl + 0.32, 0.27); q(1.77, e + 0.03, 414.24, 414.36, 0.25); q(1.71, e + 0.1, 414.36, 414.55, 0.33); } }
    if (near) { // revolving door in the middle, pots with a plant beside the piers
      spin(ctx, Q, 0, -0.7, [[1.0, fl], [1.0, fl + 2.3]], E.dark, 20); spin(ctx, Q, 0, -0.7, [[1.04, fl + 2.28], [1.04, fl + 2.52], [0.02, fl + 2.54]], E.frame, 20); B.F = Q; B.use('paint'); B.pat = 0; for (let j = 0; j < 7; j++) { const t = (Math.PI * (j + 0.5)) / 7, p = [Math.cos(t) * 1.01, Math.sin(t) * 1.01 - 0.7]; box(B, Q, p[0] - 0.03, p[0] + 0.03, fl, fl + 2.3, p[1] - 0.03, p[1] + 0.03, E.frame, 'flr'); } box(B, Q, -R.half, R.half, 414.42, 414.52, -1.24, -1.16, E.frame, 'fd');
      for (const k of [-1, 1]) { spin(ctx, Q, k * 1.62, 0.6, [[0.2, fl], [0.29, fl + 0.42], [0.31, fl + 0.5], [0.24, fl + 0.5]], E.pot, 10, 'stone'); spin(ctx, Q, k * 1.62, 0.6, [[0.12, fl + 0.45], [0.33, fl + 0.62], [0.36, fl + 0.82], [0.22, fl + 1.02], [0.02, fl + 1.1]], i ? E.plant : rgb('#4a6428'), 9); }
    }
    // steps between low cheeks with a thin rail on each
    const [s0, s1, t0] = g.stairs, t1 = t0 + 4 * PO.tread; flight(ctx, Q, s0, s1, t0, PO.tread); B.F = Q; B.use('stone'); B.pat = -1;
    for (const [p, q] of [[s0 - 0.45, s0], [s1, s1 + 0.45]]) { box(B, Q, p, q, 410.6, fl + 0.06, t0 - 0.35, t1 - 0.1, E.step, near ? 'fblrt' : 'ft'); if (near) rails(ctx, Q, [[(p + q) / 2, t0 - 0.2, fl + 0.06], [(p + q) / 2, t0 + 0.15, fl + 0.06], [(p + q) / 2, t1 - 0.25, fl - 0.4]], fl, 0.95, i ? E.rail : E.frame, 1.3); }
  }
  for (const [p, q] of [[[25.2, -3.4], [25.2, -2.5]], [[42.3, -2.6], [42.3, -4.7]], [[25.2, -4.8], [25.2, -3.3]]]) front(ctx, F, [p, q], { y0, y1: top, style: S });
  // landing of grey slabs with a pale edge, the long steps before the glass, their end blocks
  { const P = PO.landing; B.F = F; B.use('stone'); B.pat = near ? 11 : -1; level(B, F, P, fl, E.slab); B.pat = -1; for (let i = 0; near && i + 1 < P.length; i++) { const Q = edge(F, [P[i], P[i + 1]]), l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); B.F = Q; for (const c of [0]) { const o = Q(0, 0, 0), m = Q(0, 0, 1); B.oquad(Q(0, 410.6, c), Q(l, 410.6, c), Q(l, fl, c), Q(0, fl, c), E.step, [m[0] - o[0], 0, m[2] - o[2]]); } if (near) box(B, Q, 0, l, fl, fl + 0.006, -0.32, 0, E.step, 't'); }
    const G = PO.long, t1 = G.c + 4 * G.tread; flight(ctx, F, G.u[0], G.u[1], G.c, G.tread); B.F = F; for (const [a, b] of [[G.u[0] - 0.6, G.u[0]], [G.u[1], G.u[1] + 0.6]]) box(B, F, a, b, 410.6, fl + 0.06, G.c - 0.3, t1 - 0.1, E.step, near ? 'flrt' : 'ft');
    if (near) { rails(ctx, F, [[25.95, 3.2], [G.u[0] - 0.3, 3.2], [G.u[0] - 0.3, 4.4]], fl, 0.95, E.frame); rails(ctx, F, [[G.u[1] + 0.3, 4.4], [G.u[1] + 0.3, 3.2], [39.75, 3.2]], fl, 0.95, E.frame); rails(ctx, F, [[43.42, 0.75], [43.42, -2.2]], fl, 0.95, E.frame, 1); rails(ctx, F, [[23.5, -3.2], [23.5, 0.8]], fl, 0.95, E.frame, 1.3); }
    if (!near) return; // low wall to sit on beside the light well at the south-west end
    B.F = F; B.use('stone'); for (let i = 0; i + 1 < PO.sit.length; i++) { const Q = edge(F, [PO.sit[i], PO.sit[i + 1]]), l = Math.hypot(PO.sit[i + 1][0] - PO.sit[i][0], PO.sit[i + 1][1] - PO.sit[i][1]); B.F = Q; B.pat = 4.25; box(B, Q, 0, l, 410.6, 411.8, -0.4, 0, E.rough, 'fblr'); B.pat = -1; box(B, Q, -0.03, l + 0.03, 411.8, 411.88, -0.44, 0.04, E.step, 'fblrt'); } }
}
/** The same wall seen from behind: s runs the other way. */
const makeBack = (Q) => { const o = Q(0, 0, 0), t = Q(-1, 0, 0), n = Q(0, 0, -1); return makeFrame([o[0], o[2]], [t[0] - o[0], t[2] - o[2]], [n[0] - o[0], n[2] - o[2]]); };

/** Grids, pillars, island, board, low wall, garage ramp and hut. ground(x, z): height of the ground as drawn. */
export function yard(ctx, ground = () => YARD.ground) {
  const { B, near } = ctx, g = YARD, [dx, dz] = g.dir, seg = (P, f) => { for (let i = 0; i + 1 < P.length; i++) f(P[i], P[i + 1], Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), i); }, own = ([x, z], d = g.dir) => makeFrame([x, z], d, [-d[1], d[0]]);
  if (near) {
    for (const c of g.grids) { const q = own(c, [-0.9045, -0.4265]), y = Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = q(a * 0.85, 0, b * 0.7); return ground(p[0], p[2]); })) + 0.02; B.F = q; B.use('stone'); B.pat = -1; box(B, q, -0.95, 0.95, y - 0.1, y, -0.8, 0.8, E.kerb, 'fblrt'); B.use('paint'); box(B, q, -0.8, 0.8, y - 0.1, y + 0.006, -0.65, 0.65, E.machine, 't'); for (let i = 1; i < 12; i++) box(B, q, -0.8 + i * 0.133 - 0.012, -0.8 + i * 0.133 + 0.012, y, y + 0.012, -0.65, 0.65, E.box, 't'); } }
  // four square pillars of ochre stone with flat caps, a footway between each pair
  for (const [i, c] of g.pillars.entries()) { const q = own(c), y = ground(...c); B.F = q; B.use('stone'); B.pat = -1; box(B, q, -0.41, 0.41, y - 0.5, y + g.high - 0.2, -0.41, 0.41, E.ochre, 'fblr'); box(B, q, -0.49, 0.49, y + g.high - 0.2, y + g.high - 0.05, -0.49, 0.49, E.cap, near ? 'fblrtd' : 't'); if (near) { box(B, q, -0.45, 0.45, y + g.high - 0.05, y + g.high, -0.45, 0.45, E.cap, 'fblrt'); box(B, q, -0.44, 0.44, y - 0.5, y + 0.12, -0.44, 0.44, E.ochre, 'fblrt'); if (i < 2) { B.use('paint'); box(B, q, -0.16, 0.16, y + 1.35, y + 1.58, -0.44, -0.4, E.machine, 'blrtd'); } } }
  { const c = g.dome, y = ground(...c); if (near) { spin(ctx, WORLD, c[0], c[1], [[0.36, y - 0.1], [0.34, y + 0.1], [0.24, y + 0.21], [0.1, y + 0.27], [0.02, y + 0.28]], E.box, 12, 'stone'); spin(ctx, WORLD, c[0], c[1], [[0.03, y + 0.26], [0.03, y + 0.42], [0.01, y + 0.43]], E.red, 6); } }
  // island with two ticket machines between two barriers, both arms up
  if (near) { const I = g.island, [z0, z1] = I.z; B.F = WORLD; B.use('stone'); B.pat = -1; box(B, WORLD, I.x - I.half, I.x + I.half, 410.6, I.top, z0 + I.half, z1 - I.half, E.kerb, near ? 'lrt' : 't'); if (near) for (const [z, s] of [[z0 + I.half, -1], [z1 - I.half, 1]]) { const R = Array.from({ length: 9 }, (_, i) => [I.x + I.half * Math.cos((Math.PI * i) / 8), z + s * I.half * Math.sin((Math.PI * i) / 8)]); level(B, WORLD, R, I.top, E.kerb); seg(R, (a, b) => B.oquad([a[0], 410.6, a[1]], [b[0], 410.6, b[1]], [b[0], I.top, b[1]], [a[0], I.top, a[1]], E.kerb, [a[0] - I.x, 0, a[1] - z])); }
    for (const [j, [z, kind]] of g.posts.entries()) { const y = I.top, x = I.x; B.F = WORLD; B.use('paint'); B.pat = 0;
      if (kind) { box(B, WORLD, x - 0.2, x + 0.2, y, y + 1.38, z - 0.22, z + 0.22, E.machine, 'fblrt'); if (near) for (const s of [-1, 1]) { const f = (a, b, c, d, col) => box(B, WORLD, x + s * 0.2 - 0.012, x + s * 0.2 + 0.012, y + a, y + b, z + c, z + d, col, 'lr'); f(0.95, 1.2, -0.12, 0.12, E.white); f(0.62, 0.85, -0.14, 0.14, E.box); f(1.26, 1.34, -0.2, 0.2, E.red); } }
      else { box(B, WORLD, x - 0.17, x + 0.17, y, y + 1.05, z - 0.17, z + 0.17, E.box, 'fblrt'); if (near) box(B, WORLD, x - 0.19, x + 0.19, y + 1.05, y + 1.09, z - 0.19, z + 0.19, E.machine, 'fblrt'); const s = j ? -1 : 1, a = [x + s * 0.05, y + 0.95, z - 0.21], b = [x + s * 0.62, y + 4.1, z - 0.21]; for (const [d, w] of [[0, 1], [0.05, -1]]) B.oquad([a[0] - 0.05, a[1], a[2] - d], [a[0] + 0.05, a[1], a[2] - d], [b[0] + 0.05, b[1], b[2] - d], [b[0] - 0.05, b[1], b[2] - d], E.white, [0, 0, w]); for (const k of [-0.05, 0.05]) B.oquad([a[0] + k, a[1], a[2]], [a[0] + k, a[1], a[2] - 0.05], [b[0] + k, b[1], b[2] - 0.05], [b[0] + k, b[1], b[2]], E.white, [k, 0, 0]); } } }
  // low wall of rough stone round the corner of the garden and along the avenue, with its piers; the long white board over it
  seg(g.wall, (a, b, l, i) => { const q = edge(WORLD, [a, b]), n = i && near ? 4 : 1, y = (t) => ground(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); for (let k = 0; k < n; k++) { const [t0, t1] = [k / n, (k + 1) / n], h = Math.max(y(t0), y(t1)) + 0.95; B.F = q; B.use('stone'); B.pat = 4.25; box(B, q, l * t0, l * t1, h - 1.7, h, -0.2, 0.2, E.rough, near ? 'fb' : 'f'); B.pat = -1; box(B, q, l * t0, l * t1, h, h + 0.08, -0.25, 0.25, E.pale, near ? 'fblrt' : ''); if (near && (i || k)) { B.pat = 4.25; box(B, q, l * t0 - 0.32, l * t0 + 0.32, h - 1.7, h + 0.3, -0.32, 0.32, E.rough, 'fblr'); B.pat = -1; box(B, q, l * t0 - 0.36, l * t0 + 0.36, h + 0.3, h + 0.38, -0.36, 0.36, E.pale, 'fblrt'); } } });
  { const [a, b] = g.board, q = edge(WORLD, [a, b]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), y = 412.42; B.F = q; B.use('paint'); B.pat = 0; box(B, q, 0, l, y, y + 0.56, -0.08, 0, E.white, near ? 'fblrtd' : 'fbt'); if (near) for (const u of [0.45, l - 0.45]) box(B, q, u - 0.04, u + 0.04, 410.8, y, -0.08, -0.02, E.machine, 'fblr'); if (near) inscription(B, q, 'HOTEL ROYAL SAVOY', l / 2, y + 0.19, 0.2, 0.012, rgb('#a07a3e')); }
  if (!near) return; // (hut and ramp: from afar what the town has there)
  // garage ramp: pale faces, a kerb and the railing of flat posts on it
  { const P = g.pit, M = g.pitMid, all = [...P, ...g.pitTail], col = E.machine; seg(all, (a, b, l, i) => {
      const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], m = Math.sign((M[0] - a[0]) * n[0] + (M[1] - a[1]) * n[1]), w = i < P.length - 1, N = Math.max(1, Math.round(l / 1.3)), at_ = (t, o) => [a[0] + (b[0] - a[0]) * t + n[0] * m * o, a[1] + (b[1] - a[1]) * t + n[1] * m * o], up = (t) => ground(...at_(Math.min(0.97, Math.max(0.03, t)), -0.6)) + 0.13; B.F = WORLD;
      for (let k = 0; k < N; k++) { const [t0, t1] = [k / N, (k + 1) / N], y0 = up(t0), y1 = up(t1), v = (t, o, y) => { const p = at_(t, o); return [p[0], y, p[1]]; }; B.use('stone'); B.pat = -1;
        if (w) B.oquad(v(t0, 0.06, 407.4), v(t1, 0.06, 407.4), v(t1, 0.06, y1), v(t0, 0.06, y0), E.pale, [n[0] * m, 0, n[1] * m]);
        B.oquad(v(t0, 0.06, y0), v(t1, 0.06, y1), v(t1, -0.3, y1), v(t0, -0.3, y0), E.pale, UP); B.oquad(v(t0, -0.3, y0 - 0.3), v(t1, -0.3, y1 - 0.3), v(t1, -0.3, y1), v(t0, -0.3, y0), E.pale, [-n[0] * m, 0, -n[1] * m]); if (!w) B.oquad(v(t0, 0.06, y0 - 0.3), v(t1, 0.06, y1 - 0.3), v(t1, 0.06, y1), v(t0, 0.06, y0), E.pale, [n[0] * m, 0, n[1] * m]);
        B.use('paint'); B.pat = 0; const o = -0.08, H = 1.0; bar(B, v(t0, o, y0 + H - 0.05), v(t1, o, y1 + H - 0.05), 0.07, 0.05, E.rail); if (!near) continue; for (const h of [0.12, H - 0.17]) bar(B, v(t0, o, y0 + h), v(t1, o, y1 + h), 0.03, 0.03, col);
        const q = makeFrame(at_(t0, o), [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n); B.F = q; box(B, q, -0.012, 0.012, y0 - 0.05, y0 + H - 0.05, -0.045, 0.045, col, 'fblr'); B.F = WORLD; for (let j = 1; j < 10; j++) { const t = t0 + ((t1 - t0) * j) / 10, y = y0 + ((y1 - y0) * j) / 10, e = 0.007 / l; B.oquad(v(t - e, o, y + 0.13), v(t + e, o, y + 0.13), v(t + e, o, y + H - 0.16), v(t - e, o, y + H - 0.16), col, [n[0], 0, n[1]]); } } }); }
  // hut beside the drive: ochre boards with dark joints, pale edge, a small gable towards the drive
  { const H = g.hut, R = H.ring; seg(R, (a, b, l) => { const q = edge(WORLD, [b, a]), y = H.top; B.F = q; B.use('paint'); B.pat = 0; box(B, q, -0.06, l + 0.06, H.foot, y - 0.22, 0, 0.06, E.hut, 'flr'); box(B, q, -0.1, l + 0.1, y - 0.22, y + 0.02, 0, 0.1, E.band, 'flrtd'); if (near) for (let k = 0; k < 6; k++) box(B, q, -0.07, l + 0.07, y - 0.27 - k * 0.46, y - 0.22 - k * 0.46, 0.05, 0.066, E.dark, 'flr'); });
    const q = edge(WORLD, [R[2], R[1]]), l = Math.hypot(R[2][0] - R[1][0], R[2][1] - R[1][1]), m = l / 2, h = H.ridge, y = H.top, D = -3.4; B.F = q;
    for (const k of [-1, 1]) { const e = m + k * (m + 0.3), p = m + k * (m - 0.05); B.use('roof'); B.oquad(q(m, h, 0.28), q(e, y, 0.28), q(e, y, D), q(m, h, D), E.shingle, q.dir(k * 0.4, 1, 0)); B.use('paint'); B.pat = 0; if (near) { B.oquad(q(m, h, 0.28), q(e, y, 0.28), q(e, y - 0.16, 0.28), q(m, h - 0.17, 0.28), E.band, q.dir(0, 0, 1)); B.oquad(q(m, h - 0.17, 0.28), q(e, y - 0.16, 0.28), q(e, y - 0.16, 0), q(m, h - 0.17, 0), E.band, DOWN); } B.otri(q(m, y, 0.02), q(p, y, 0.02), q(m, h - 0.1, 0.02), E.frame, q.dir(0, 0, 1)); B.otri(q(m, y, D), q(p, y, D), q(m, h - 0.05, D), E.hut, q.dir(0, 0, -1)); } }
}

/** Decks, rails, solids and circles of the entrance: one rides or walks from the street to the arch; pillars, machines, pots, railings and the sides of the landing stand in the way. */
export function porchColliders(F) {
  const p = (u, c) => { const q = F(u, 0, c); return [q[0], q[2]]; }, d = (u, c, y = PO.floor) => { const [x, z] = p(u, c); return { x, z, y }; }, fl = PO.floor, foot = 411.2, down = (tread) => ((fl - foot) / PO.riser) * tread;
  const decks = [{ pts: [d(25.6, 2.1), d(40.2, 2.1)], width: 2.34 }, { pts: [d(24.4, -4.4), d(24.4, 1.1)], width: 2.0 }, { pts: [d(42.8, -4.4), d(42.8, 1.1)], width: 1.4 }], rails = [], circles = [], solids = [], rail = (a, b, y1 = fl, y0 = 410) => rails.push({ a, b, y0, y1 });
  for (const g of PO.gables) {
    const [s0, s1, t0] = g.stairs, m = (s0 + s1) / 2, q = (s, t, y) => d(...at(g, s, t), y), w = (s, t) => p(...at(g, s, t));
    decks.push({ pts: [q(m, -0.2), q(m, t0), q(m, t0 + down(PO.tread), foot)], width: s1 - s0 }, { pts: [q(0, -0.2), q(0, 1.9)], width: 5.4 });
    for (const s of [s0 - 0.22, s1 + 0.22]) rail(w(s, t0 - 0.3), w(s, t0 + 4 * PO.tread - 0.1), fl + 0.9); // the handrail on the cheek
    for (const s of [-1.62, 1.62]) circles.push({ p: w(s, 0.6), r: 0.32, y0: fl - 0.2, y1: fl + 1.1 });
    const [a, b] = g.run; for (const [e, f] of [[a, -1.68], [1.68, b]]) solids.push({ ring: [w(e, -1.2), w(f, -1.2), w(f, 0.27), w(e, 0.27)], y0: 410, y1: 415.5, kind: 'wall' });
  }
  const G = PO.long, [b0, b1] = PO.bays; decks.push({ pts: [d((G.u[0] + G.u[1]) / 2, 1.9), d((G.u[0] + G.u[1]) / 2, G.c), d((G.u[0] + G.u[1]) / 2, G.c + down(G.tread), foot)], width: G.u[1] - G.u[0] });
  solids.push({ ring: [p(b0, 1), p(b1, 1), p(b1, PO.wall + 0.25), p(b0, PO.wall + 0.25)], y0: 410, y1: 415.5, kind: 'wall' });
  for (const u of [G.u[0] - 0.3, G.u[1] + 0.3]) rail(p(u, G.c - 0.1), p(u, G.c + 4 * G.tread - 0.1), fl + 0.9);
  for (const [a, b] of [[[25.9, 3.24], [G.u[0] - 0.3, 3.24]], [[G.u[1] + 0.3, 3.24], [39.9, 3.24]], [[43.46, 0.9], [43.46, -4.4]], [[23.44, -4.4], [23.44, 0.95]]]) rail(p(...a), p(...b), fl + 0.9);
  for (let i = 0; i + 1 < PO.sit.length; i++) rail(p(...PO.sit[i]), p(...PO.sit[i + 1]), 411.88);
  const Y = YARD, y = Y.ground, o = ([x, z], h, [a, b] = Y.dir) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * a - j * b) * h, z + (i * b + j * a) * h]);
  for (const c of Y.pillars) solids.push({ ring: o(c, 0.43), y0: y - 1, y1: y + Y.high, kind: 'wall' });
  for (const [z] of Y.posts) solids.push({ ring: o([Y.island.x, z], 0.21, [1, 0]), y0: y - 1, y1: y + 1.4, kind: 'wall' }); circles.push({ p: Y.dome, r: 0.34, y0: y - 0.5, y1: y + 0.4 });
  for (let i = 0; i + 1 < Y.wall.length; i++) rail(Y.wall[i], Y.wall[i + 1], 412.6);
  { const P = [...Y.pit, ...Y.pitTail]; for (let i = 0; i + 1 < P.length; i++) rail(P[i], P[i + 1], 412.5, 410.9); }
  return { decks, rails, circles, solids };
}
