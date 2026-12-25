// Villa Mon-Repos (about 1820; w19), Avenue de Mon-Repos: cream plaster with grey corner stones and green-grey shutters, a middle part of grey stone under a flat pediment, a porch
// on four columns with a balcony, on the garden side a two-storey hall with a terrace and a half-round window above it. Owner: hero-palud. The surveyed volume and roof stay (block
// 1094). Outline, storeys, cornices, porch, balcony, terrace, chimney, balls: 2025 laser survey (the front stood in scaffolding then). Windows, shutters, stone, columns: free photos.
// The two ends are seen on one photo and only near their corners: their middle windows are taken from the storeys beside them.
// Frame: u along the front to the south-east from its west corner, y up, c outward to the fountain (south-west).
import { box, bandAlong, makeFrame, rgb } from './geom.js';
import { railing } from './kit.js';
import { balcony, edge, front, rectRing, runLength, spin, DETAIL } from './fronts.js';

const L = Math.hypot(19.6, 14.1), T = [19.6 / L, 14.1 / L];
export const MR = {
  frame: { o: [662.8, -526.1], t: T, n: [-T[1], T[0]] }, u: [-0.02, 24.6], c: [-15.95, 0], mid: [8.1, 16.7], foot: 510.4, belt: 515.95, cornice: 524.1, eaves: 527.05, tip: 528.85,
  porch: { u: [7.9, 16.9], c: 4.45, y: 515.95, cc: 4.0, r: 0.24, cols: [8.5, 11.1, 13.7, 16.3], floor: 511.2 }, hall: { u: [6.5, 18.35], c: -22.05, y: 520.6 }, balcony: { u: [7.95, 16.85], c: -23.45, y: 515.95 },
  balls: [[0.4, -0.12], [24.25, -0.2], [0.4, -15.6], [24.25, -15.6]], chimney: [15.95, 16.85, -6.4, -5.1, 531.1],
};
export const mrFrame = () => makeFrame(MR.frame.o, MR.frame.t, MR.frame.n);
export const mrHide = () => { const F = mrFrame(), [a, b] = MR.u, [d, c] = MR.c, h = MR.hall; return [
  [a - 0.4, b + 0.4, c - 0.7, c + 0.75], [a - 0.4, b + 0.4, d - 0.6, d + 0.75], [a - 0.4, a + 0.7, d, c], [b - 1.0, b + 0.4, d, c],
  [h.u[0] - 0.4, h.u[1] + 0.4, h.c - 0.4, h.c + 1.0], [h.u[0] - 0.4, h.u[0] + 0.6, h.c, d], [h.u[1] - 0.7, h.u[1] + 0.4, h.c, d], [16.0, 17.1, -6.3, -4.95]].map((r) => rectRing(F, r)); };
/** … of the doors that hung on the ends and on the sides of the hall (details only, see fronts.js DETAIL). */
export const mrDetails = () => { const F = mrFrame(), [a, b] = MR.u, [d, c] = MR.c, h = MR.hall; return [[a - 0.4, a + DETAIL, d, c], [b - DETAIL, b + 0.4, d, c], [h.u[0] - 0.4, h.u[0] + DETAIL, h.c, d], [h.u[1] - DETAIL, h.u[1] + 0.4, h.c, d]].map((r) => rectRing(F, r)); };
export const mrColliders = () => { const F = mrFrame(), P = MR.porch; return { decks: [], circles: P.cols.map((u) => { const [x, , z] = F(u, 0, P.cc); return { p: [x, z], r: P.r + 0.06, y0: P.floor - 1, y1: P.y }; }) }; };

const K = { cream: rgb('#c4b592'), stone: rgb('#a0978a'), quoin: rgb('#938a7d'), trim: rgb('#a89f91'), bar: rgb('#d8d4c6'), leaf: rgb('#5a3a26'), shut: rgb('#8d9279'), slat: rgb('#777c65'), green: rgb('#3b6a58'), slatG: rgb('#2f5748'), ball: rgb('#8c4636'), iron: rgb('#26282a'), brick: rgb('#8b7d6f') };
const S = { pat: 0, col: K.cream, trim: K.trim, bar: K.bar, reveal: K.trim }, M = { ...S, pat: 1, col: K.stone };
const ROW = [{ w: 1.0, y0: 512.75, y1: 514.75 }, { w: 1.0, y0: 516.95, y1: 519.05 }, { w: 1.0, y0: 520.4, y1: 522.4 }, { w: 0.95, y0: 524.85, y1: 526.15 }];
const win = (k, at, more = {}) => ({ at, ...ROW[k], cols: 2, rows: k === 3 ? 2 : 3, barW: 0.045, trimW: 0.14, ...more });

export function buildMonrepos(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = mrFrame(), V = MR, [a, b] = V.u, [d, c] = V.c, [m0, m1] = V.mid;
  const bands = [[V.belt - 0.15, V.belt + 0.05, 0.15, K.trim], [V.cornice - 0.35, V.cornice - 0.2, 0.18, K.trim], [V.cornice - 0.2, V.cornice, 0.5, K.trim], [V.eaves - 0.35, V.eaves - 0.18, 0.18, K.trim], [V.eaves - 0.18, V.eaves, 0.5, K.trim]];
  /** Pair of shutters beside a window, or shut over it. */
  const leaves = (Q, u, { w, y0, y1 }, shut, green) => {
    B.F = Q; B.use('paint'); B.pat = 0; const h = w / 2, col = green ? K.green : K.shut, slat = green ? K.slatG : K.slat;
    for (const s of [-1, 1]) { const m = u + s * (shut ? h / 2 : h + 0.14 + h / 2), r = h / 2 - 0.01, z = shut ? 0.02 : 0.11; if (!near) { box(B, Q, m - r, m + r, y0, y1, 0, z + 0.03, col, 'f'); continue; }
      box(B, Q, m - r, m + r, y0, y1, 0, z, col, 'flrt'); for (const [p, q] of [[y0 + 0.1, (y0 + y1) / 2 - 0.05], [(y0 + y1) / 2 + 0.05, y1 - 0.1]]) box(B, Q, m - r + 0.07, m + r - 0.07, p, q, z, z + 0.004, slat, 'f'); }
  };
  /** One front of the four storeys: `at` the axes of its windows; `shut` = storeys whose shutters are closed. */
  const piece = (run, at, { s = S, y0 = V.foot, y1 = V.eaves, rows = [0, 1, 2, 3], shut = [], bare = [], more = [], line = bands, half = false } = {}) => {
    const open = rows.filter((k) => !shut.includes(k)), Q = front(ctx, F, run, { y0, y1, style: s, rows: [...open.map((k) => win(k, at)), ...more], bands: line });
    for (const k of rows) for (const u of at) { if (shut.includes(k) && near) bandAlong(B, Q, [[u - 0.5, ROW[k].y0], [u - 0.5, ROW[k].y1], [u + 0.5, ROW[k].y1], [u + 0.5, ROW[k].y0]], 0.14, 0.06, K.trim); if (!bare.includes(k)) leaves(Q, u, half ? { ...ROW[k], w: 0.8 } : ROW[k], shut.includes(k), k === 0); }
    return Q;
  };
  /** Corner stones, long and short by turns, at the end `u` of a front (`s` = 1 towards +u). */
  const quoins = (Q, u, s, y0 = V.foot + 1, y1 = V.eaves - 0.35) => {
    B.F = Q; B.use('stone'); B.pat = 0; const n = near ? Math.round((y1 - y0) / 0.46) : 1, h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) { const w = near ? (i % 2 ? 0.5 : 0.8) : 0.65; box(B, Q, Math.min(u, u + s * w), Math.max(u, u + s * w), y0 + i * h, y0 + (i + 1) * h - (near ? 0.02 : 0), 0, 0.05, K.quoin, 'flr'); }
  };
  const hood = (Q, u, y) => { B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, u - 0.8, u + 0.8, y + 0.2, y + 0.36, 0, 0.26, K.trim, 'flrtd'); };
  /** Flat pediment over the middle part of a front (run from left to right). */
  const pediment = (run) => {
    const Q = edge(F, run), l = runLength(run); front(ctx, F, run, { y0: V.eaves, y1: V.tip, style: { ...M, pat: 0 }, outline: [[0, V.eaves], [l, V.eaves], [l / 2, V.tip - 0.12]], rows: [] });
    for (const r of [[[l / 2, V.tip - 0.24], [l + 0.25, V.eaves - 0.12]], [[-0.25, V.eaves - 0.12], [l / 2, V.tip - 0.24]]]) bandAlong(B, Q, r, 0.24, 0.55, K.trim);
  };

  // front: two plastered wings, the stone middle a hand's breadth before them
  { const Q = piece([[a, c], [m0, c]], [2.0, 4.1, 6.2], { shut: [0, 1] }), W = piece([[m1, c], [b, c]], [1.75, 3.85, 5.95], { shut: [1] }); quoins(Q, 0, 1); quoins(W, runLength([[m1, c], [b, c]]), -1);
    const run = [[m0, c + 0.15], [m1, c + 0.15]], at = [1.9, 4.3, 6.7], C = piece(run, at, { s: M, rows: [1, 2, 3], shut: [1], bare: [3], more: [{ at: [4.3], w: 1.5, y0: 511.6, y1: 514.7, kind: 'door', leaf: K.leaf, trimW: 0.2 }, win(0, [1.5, 7.1], { y0: 511.9 })] });
    for (const u of at) hood(C, u, ROW[1].y1); pediment(run); if (near) for (const [q, s] of [[Q, [2.0, 4.1, 6.2]], [W, [1.75, 3.85, 5.95]], [C, at]]) for (const u of s) railing(ctx, q, [[u - 0.5, 0.05], [u + 0.5, 0.05]], ROW[2].y0, 0.4, K.iron, 0.16);
    B.F = F; B.use('stone'); B.pat = 0; for (const u of [m0, m1]) box(B, F, u - 0.02, u + 0.02, V.foot, V.eaves, c - 0.1, c + 0.15, K.stone, 'lr'); }
  // ends: plaster at the corners, stone in the middle
  for (const u of [a, b]) {
    const flip = u === a, run = (p, q) => (flip ? [[u, p], [u, q]] : [[u, q], [u, p]]), e = [d, d + 5.3, c - 5.3, c]; // seen from outside, left end first
    const A = piece(run(e[0], e[1]), [3.0], { shut: [0, 1] }), N = piece(run(e[1], e[2]), [1.4, 3.95], { s: M, shut: [0, 1] }), Z = piece(run(e[2], e[3]), [2.3], { shut: [0, 1] });
    void N; const l = 5.3; if (flip) { quoins(A, 0, 1); quoins(Z, l, -1); } else { quoins(A, l, -1); quoins(Z, 0, 1); }
  }
  // garden side: wings, the middle above the terrace with its half-round window
  { const H = V.hall, q1 = piece([[b, d], [m1, d]], [1.9, 4.6], { shut: [1] }), q2 = piece([[m0, d], [a, d]], [3.5, 6.2], { shut: [1] }); quoins(q1, 0, 1); quoins(q2, runLength([[m0, d], [a, d]]), -1);
    const run = [[m1, d - 0.15], [m0, d - 0.15]], C = front(ctx, F, run, { y0: H.y - 0.3, y1: V.eaves, style: M, bands: bands.slice(1), rows: [{ at: [4.3], w: 3.6, y0: H.y + 0.1, y1: H.y + 2.35, arch: true, cols: 6, rows: 3, barW: 0.05, trimW: 0.24, seg: 10, sill: false }, win(3, [2.0, 3.55, 5.05, 6.6], { w: 0.85 })] });
    pediment(run); for (const u of [0.35, 8.25]) { B.F = C; B.use('stone'); B.pat = 0; box(B, C, u - 0.3, u + 0.3, H.y, V.cornice - 0.35, 0, 0.1, K.trim, 'flr'); }
    // the hall: tall windows on a balcony, a door between two niches
    const back = [[H.u[1], H.c], [H.u[0], H.c]], l = runLength(back), lines = [[V.belt - 0.15, V.belt + 0.05, 0.12, K.trim], [H.y - 0.4, H.y - 0.22, 0.16, K.trim], [H.y - 0.22, H.y, 0.38, K.trim]], at = [l / 2 - 2.7, l / 2, l / 2 + 2.7], tall = { w: 1.15, y0: 516.15, y1: 518.9 };
    const Q = front(ctx, F, back, { y0: V.foot, y1: H.y, style: S, bands: lines, rows: [{ at: [l / 2], w: 1.5, y0: 511.75, y1: 514.6, cols: 2, rows: 3, barW: 0.05, trimW: 0.18 }, { at: [l / 2 - 2.7, l / 2 + 2.7], w: 0.8, y0: 512.6, y1: 514.6, arch: true, kind: 'dark', trimW: 0.14, seg: 6 }] });
    for (const u of at) { if (near) bandAlong(B, Q, [[u - 0.58, tall.y0], [u - 0.58, tall.y1], [u + 0.58, tall.y1], [u + 0.58, tall.y0]], 0.14, 0.06, K.trim); leaves(Q, u, tall, true, false); } leaves(Q, l / 2, { w: 1.5, y0: 511.75, y1: 514.6 }, false, true);
    balcony(ctx, Q, H.u[1] - V.balcony.u[1], H.u[1] - V.balcony.u[0], V.balcony.y, H.c - V.balcony.c, K.trim); quoins(Q, 0, 1, V.foot + 1, H.y - 0.4); quoins(Q, l, -1, V.foot + 1, H.y - 0.4);
    for (const r of [[[H.u[1], d], [H.u[1], H.c]], [[H.u[0], H.c], [H.u[0], d]]]) piece(r, [1.8, 4.4], { y1: H.y, rows: [0, 1], shut: [0, 1], line: lines });
    railing(ctx, F, [[H.u[1] + 0.2, d - 0.2], [H.u[1] + 0.2, H.c - 0.2], [H.u[0] - 0.2, H.c - 0.2], [H.u[0] - 0.2, d - 0.2]], H.y, 0.95, K.iron, 0.16);
    B.F = F; B.use('stone'); B.pat = 0; for (const u of [7.1, 17.65]) { box(B, F, u - 0.3, u + 0.3, H.y, 521.6, -21.95, -21.35, K.trim, 'fblrt'); spin(ctx, F, u, -21.65, [[0.12, 521.6], [0.14, 521.8], [0.36, 522.2], [0.3, 522.62], [0, 522.62]], K.iron, 8); } }
  // porch: slab with an iron rail on four columns
  { const P = V.porch, [u0, u1] = P.u; B.F = F; B.use('stone'); B.pat = 0; box(B, F, u0, u1, P.y - 0.2, P.y, c + 0.1, P.c, K.trim, 'flrtd'); box(B, F, u0 + 0.25, u1 - 0.25, P.y - 0.7, P.y - 0.2, c + 0.1, P.c - 0.2, K.stone, 'flrd');
    for (const u of P.cols) { B.F = F; B.use('stone'); B.pat = 0; const y1 = P.y - 0.7; box(B, F, u - 0.34, u + 0.34, P.floor - 0.4, P.floor + 0.75, P.cc - 0.34, P.cc + 0.34, K.trim, 'fblrt'); box(B, F, u - 0.32, u + 0.32, y1 - 0.12, y1, P.cc - 0.32, P.cc + 0.32, K.trim, 'fblrd');
      spin(ctx, F, u, P.cc, [[P.r + 0.06, P.floor + 0.75], [P.r, P.floor + 0.9], [P.r - 0.03, y1 - 0.3], [P.r + 0.06, y1 - 0.12]], K.trim, 12, 'stone'); }
    railing(ctx, F, [[u0 + 0.1, c + 0.15], [u0 + 0.1, P.c - 0.1], [u1 - 0.1, P.c - 0.1], [u1 - 0.1, c + 0.15]], P.y, 1.0, K.iron, 0.16); }
  // red balls on the corners of the roof, chimney
  B.F = F; B.use('stone'); B.pat = 0; for (const [u, z] of V.balls) { box(B, F, u - 0.28, u + 0.28, V.eaves - 0.1, 528.35, z - 0.28, z + 0.28, K.trim, 'fblrt'); spin(ctx, F, u, z, [[0.12, 528.35], [0.3, 528.6], [0.34, 528.78], [0.24, 529.0], [0, 529.1]], K.ball, 10, 'stone'); }
  { const [u0, u1, c0, c1, y] = V.chimney; box(B, F, u0, u1, 528.5, y - 0.15, c0, c1, K.brick, 'fblr'); box(B, F, u0 - 0.07, u1 + 0.07, y - 0.15, y, c0 - 0.07, c1 + 0.07, K.trim, 'fblrtd'); }
  B.F = null; return B;
}
