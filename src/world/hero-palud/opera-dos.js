// The back of the Opéra de Lausanne on the Rue Beau-Séjour and the Rue Charles-Monnard (2012; w20, report 151): stage, side stage and workshops as one block in a skin of steel panels, brushed,
// blasted or polished like a mirror, 1 m wide in seven rows; the stage tower in strips a third as wide; a red gate for the sets; beside it, white, the old stage house and the wall of the yard
// with the cooling units. Owner: hero-palud. The surveyed roofs stay (block 1234), all but the lid over the yard and the ceiling of a niche that is not there.
// Edges and tops: laser survey of 2025, to 4 cm. Rows, gate, doors and glass: photos of the building, looked at for comparison; which panel is of which steel is chance here (facade-shader.js).
// ASSUMED: the glass on the Rue Charles-Monnard and in the garden front stands about where the photos show it; the court behind (u 33 to 42) nobody sees.
// Frame: as in opera.js, u along the avenue to the south-west, c outward to the north; all points below are [u, c].
import { box, rgb } from './geom.js';
import { edge, runLength, strips, rectRing } from './fronts.js';
import { face, SMOOTH, STEEL } from './facade.js';

const SE = [0.5, -51.41], NE = [0.25, -33.57], SW = [57.57, -51.87], NW = [57.32, -26.76], LS = [66.58, -51.93], LN = [66.25, -26.73], T = [[7.64, -48.27], [33.17, -48.01], [33.01, -33.28], [7.37, -33.64]];
export const DOS = {
  rows: [476.4, 479.58, 482.31, 484.8, 487.24, 489.32, 491.18, 492.75], low: [476.4, 479.58, 482.31, 483.88], tower: [492.5, 495.49, 497.97, 500.23, 502.2, 503.99, 505.49, 506.48],
  gate: { from: 35, to: 43, leaf: 480.93, top: 487.24 }, band: [489.36, 491.95], door: 479.14, yard: { u: 0.26, c: -19.41, y: 485.38, floor: 483.25, way: [-33.57, -31.6, 482.1] },
};
// Counted in panels from the corner of the Rue Charles-Monnard. HOLED: single panes with round holes; CLEAR: the glass of the ground floor, [from, to, panes].
const HOLED = [5, 7, 9, 13, 15, 17, 19, 21, 23, 25, 29, 32, 45, 48, 51, 54], CLEAR = [[11, 14, 2], [16, 18, 1], [19, 22, 2], [23, 31, 4], [47, 55, 4], [56, 57, 1]];

const K = { white: rgb('#e6e5df'), stone: rgb('#8b8c79'), copper: rgb('#7d9a8b'), red: rgb('#d5131b'), seam: rgb('#8f0c12'), steel: rgb('#8f9093'), cap: rgb('#c9ccce'), sedum: rgb('#7d6a52'), floor: rgb('#8e8e89'), dark: rgb('#1d1f21'), unit: rgb('#c4c7c8'), frame: rgb('#a59d86'), glass: rgb('#26302f'),
  street: rgb('#b08a76'), monnard: rgb('#b6a684'), garden: rgb('#4c6330'), old: rgb('#c9c4b6') }; // the last four: what stands before the mirrors

/** Panels along `run` (left end first, seen from outside), `wide` m each, counted from its right end from number `id` on. `rows`: levels of the joints; `foot`: where it begins;
 *  `open`: [from, to, row] in panels; `sort` of facade-shader.js pattern 21 (0 block, 1 tower, 2 pane with holes, 3 clear glass, 4 door). */
function skin(ctx, F, run, rows, { id, col, wide = 1, sort = 0, foot = -Infinity, open = [], y1 = Infinity }) {
  const Q = edge(F, run), L = runLength(run), n = Math.max(1, Math.round(L / wide)), at = (i) => L * (1 - i / n);
  for (let r = 0; r + 1 < rows.length; r++) {
    const [a, b] = [rows[r], rows[r + 1]], lo = Math.max(a, foot), hi = Math.min(b, y1), uv = (u, y) => [id + n * (1 - u / L), 10 * sort + r + 0.001 + (0.998 * (y - a)) / (b - a)]; if (hi - lo < 0.02) continue;
    let from = 0; for (const [p, q] of [...open.filter((o) => o[2] === r).sort((x, y) => x[0] - y[0]), [n, n]]) { face(ctx, Q, at(p), at(from), lo, hi, 0, col, STEEL, uv); from = q; }
  }
  return { Q, L, at };
}
/** Coping of a wall and the strip of roof behind it, `in_` m wide, down to the surveyed roof `y0`. */
function rim({ B, near }, F, run, y, y0, in_ = 1.0) {
  const Q = edge(F, run), L = runLength(run); B.F = Q; B.use('stone'); B.pat = SMOOTH; B.oquad(Q(0, y, 0), Q(L, y, 0), Q(L, y, -0.32), Q(0, y, -0.32), K.cap, [0, 1, 0]); B.pat = 0;
  if (near) B.oquad(Q(0, y0, -0.32), Q(L, y0, -0.32), Q(L, y, -0.32), Q(0, y, -0.32), K.cap, Q.dir(0, 0, -1)); B.oquad(Q(0, y0 + 0.03, -0.3), Q(L, y0 + 0.03, -0.3), Q(L, y0 + 0.03, -in_), Q(0, y0 + 0.03, -in_), K.sedum, [0, 1, 0]);
}

/** Rings that take the old walls away (block 1234). */
export const dosHide = (F) => [
  ...strips(F, [[[66.4, -51.4], [0.9, -51.4]], [[0.95, -51.4], [0.95, -16.8]], [[0.9, -33.7], [6.95, -33.7]], [[57.3, -27.2], [57.3, -51.4]], [[66.4, -27.2], [66.4, -51.4]], [[33.1, -27.2], [66.4, -27.2]],
    [[6.95, -36.7], [6.95, -26.5]], [[33.0, -33.4], [36.85, -33.4]], [[36.85, -33.4], [36.85, -27.2]], [[6.95, -26.5], [7.8, -26.5]], [[7.8, -26.5], [7.8, -16.8]], [[-0.3, -16.8], [7.8, -16.8]]], 0.35, 0.35),
  rectRing(F, [25.7, 34.5, -51.6, -48.6]), rectRing(F, [0.6, 7.9, -33.8, -19.5]),
  ...strips(F, [[[33.05, -33.4], [33.05, -48.15]], [[33.05, -48.15], [7.85, -48.15]], [[7.85, -48.15], [7.85, -33.4]], [[7.85, -33.4], [33.05, -33.4]]], 0.35, 0.35),
];

/** The block stands up to 0.65 m before the surveyed outline, and has no niche. */
export const dosSolids = (F) => {
  const ring = (P) => P.map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }), Y = DOS.yard;
  return [{ ring: ring([SE, SW, NW, [33.1, -26.9], [33.1, -33.5], NE]), y0: 470, y1: 492.7, kind: 'building' }, { ring: ring([SW, LS, LN, NW]), y0: 470, y1: DOS.low.at(-1), kind: 'building' },
    { ring: ring([[Y.u, Y.c], NE, [7.8, NE[1]], [7.8, Y.c]]), y0: 470, y1: Y.y, kind: 'building' }];
};

export function buildDos(ctx, F) {
  const { B, near } = ctx, R = DOS.rows, W = DOS.low, G = DOS.gate, len = runLength([SW, SE]), n = Math.round(len);
  // Rue Beau-Séjour: right of the gate, over the gate, left of it; the low part beside the garden
  const point = (i) => { const f = 1 - i / n; return [SW[0] + (SE[0] - SW[0]) * f, SW[1] + (SE[1] - SW[1]) * f]; };
  const right = [point(G.from), SE], mid = [point(G.to), point(G.from)], left = [SW, point(G.to)];
  const holes = (a, b) => (near ? HOLED : []).filter((i) => i >= a && i < b).map((i) => [i - a, i - a + 1, 1]), clear = (a, b) => CLEAR.filter((o) => o[0] >= a && o[1] <= b).map(([p, q, m]) => [p - a, q - a, 0, m]);
  const glass = (run, id, list, high = []) => { // panes in the openings left free
    const Q = edge(F, run), L = runLength(run), N = Math.round(L), at = (i) => L * (1 - i / N);
    for (const [p, q, r, m] of list) face(ctx, Q, at(q), at(p), R[r], R[r + 1], 0, K.street, STEEL, (u, y) => [id + p + ((m ?? 1) * (at(p) - u)) / (at(p) - at(q)), (m ? 30 : 20) + r + 0.001 + (0.998 * (y - R[r])) / (R[r + 1] - R[r])]);
    for (const [p, q, y0, y1, sort] of high) face(ctx, Q, at(q), at(p), y0, y1, 0, K.street, STEEL, (u, y) => [id + p + (at(p) - u) / (at(p) - at(p + 1)), 10 * sort + 0.001 + (0.998 * (y - y0)) / (y1 - y0)]);
  };
  { const o = [...holes(0, G.from), ...(near ? [[4, 5, 5]] : []), ...clear(0, G.from)], door = [6, 8, 0]; skin(ctx, F, right, R, { id: 100, col: K.street, open: [...o, door] }); glass(right, 100, o, [[6, 8, R[0], DOS.door, 4], [6, 8, DOS.door, R[1], 0]]); }
  { const o = [...holes(G.to, n), ...clear(G.to, n)]; skin(ctx, F, left, R, { id: 143, col: K.street, open: o }); glass(left, 143, o); }
  { const [a, b] = DOS.band; skin(ctx, F, mid, [G.top, a, b, R[7]], { id: 135, col: K.street, open: [[0, 8, 1]] }); glass(mid, 135, [], [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, i + 1, a, b, [1, 3, 5].includes(i) ? 2 : 3])); }
  { const run = [LS, SW], o = near ? [[0, 1, 1], [1, 2, 0], [3, 4, 0, 1], [6, 8, 0, 2]] : [[6, 8, 0, 2]]; skin(ctx, F, run, W, { id: 157, col: K.street, open: o }); glass(run, 157, o); }
  // the gate: a leaf 4 m high, over it a fixed panel, a hand's breadth behind the skin
  { const Q = edge(F, mid), L = runLength(mid), d = 0.1; B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, 0, L, R[0], G.leaf, -d - 0.05, -d, K.red, 'f'); box(B, Q, 0, L, G.leaf, G.top, -d - 0.05, -d + 0.02, K.red, 'fd');
    for (const [u, s] of [[0, 'r'], [L, 'l']]) box(B, Q, u, u, R[0], G.top, -d - 0.05, 0, K.steel, s); box(B, Q, 0, L, G.top, G.top, -d, 0, K.steel, 'd');
    if (near) { for (let y = 477.6; y < G.leaf - 0.2; y += 0.54) box(B, Q, 0.06, L - 0.06, y, y + 0.025, -d, -d + 0.004, K.seam, 'f'); for (const u of [0.05, L - 0.08]) box(B, Q, u, u + 0.03, R[0], G.leaf, -d, -d + 0.004, K.seam, 'f'); box(B, Q, 0, L, G.leaf - 0.03, G.leaf, -d, -d + 0.006, K.seam, 'f'); } }
  // Rue Charles-Monnard, the wall over the yard, the garden side, the back
  { const run = [SE, NE], o = near ? [[14, 1], [11, 1], [8, 1], [5, 1], [8, 4], [3, 5]].map(([p, r]) => [p, p + 1, r]) : []; skin(ctx, F, run, R, { id: 200, col: K.monnard, open: o }); glass(run, 200, o); }
  skin(ctx, F, [NE, [6.95, -33.66]], R, { id: 240, col: K.old, foot: DOS.yard.floor - 0.1 });
  skin(ctx, F, [NW, SW], R, { id: 260, col: K.garden, foot: 483.5 }); skin(ctx, F, [[36.9, -26.87], NW], R, { id: 300, col: K.garden, foot: 477 });
  { const run = [LN, LS]; skin(ctx, F, run, W, { id: 330, col: K.garden, open: [[2, 9, 1]] }); const Q = edge(F, run), L = runLength(run), N = Math.round(L), at = (i) => L * (1 - i / N), y0 = 479.9; face(ctx, Q, at(9), at(2), W[1], y0, 0, K.garden, STEEL, (u, y) => [332 + (at(2) - u) / (L / N), 1.001 + (0.4 * (y - W[1])) / (y0 - W[1])]);
    [[2, 4, 3], [4, 6, 2], [6, 9, 3]].forEach(([p, q, s]) => face(ctx, Q, at(q), at(p), y0, W[2], 0, K.garden, STEEL, (u, y) => [330 + p + (at(p) - u) / (L / N), 10 * s + 1.001 + (0.998 * (y - y0)) / (W[2] - y0)])); }
  skin(ctx, F, [[57.32, -26.76], LN], W, { id: 360, col: K.garden, foot: 477 });
  for (const [k, run] of [[T[1], T[0]], [T[2], T[1]], [T[3], T[2]], [T[0], T[3]]].entries()) { skin(ctx, F, run, DOS.tower, { id: 400 + 100 * k, col: [K.street, K.garden, K.old, K.monnard][k], wide: 0.319, sort: 1 }); rim(ctx, F, run, DOS.tower.at(-1), 506.3, 0.75); }
  for (const run of [[SW, SE], [SE, NE], [NE, [6.95, -33.66]], [NW, SW], [[36.9, -26.87], NW]]) rim(ctx, F, run, R.at(-1), 492.5); for (const run of [[LS, SW], [LN, LS], [NW, LN]]) rim(ctx, F, run, W.at(-1), 483.8);
  // a stair head of the old house on the roof; its north wall goes down into the shaft beside the auditorium
  for (const [run, y0] of [[[[36.85, -27.2], [36.85, -33.4]], 492.4], [[[36.85, -33.4], [33.0, -33.4]], 492.4], [[[33.05, -27.2], [36.85, -27.2]], 477]]) face(ctx, edge(F, run), 0, runLength(run), y0, 496.2, 0, K.old, SMOOTH);
  { const Q = edge(F, [[33.05, -27.2], [36.85, -27.2]]); B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, 0, 3.8, 495.75, 496.22, 0, 0.72, K.stone, near ? 'flrd' : 'f'); B.use('paint'); box(B, Q, 0, 3.8, 496.22, 496.36, 0, 0.8, K.copper, 'ft'); }
  // white: the old stage house with its stone cornice, the end of the old front wing with two windows, the wall of the yard
  const plain = (run, y0, y1, col = K.white) => { const Q = edge(F, run); face(ctx, Q, 0, runLength(run), y0, y1, 0, col, SMOOTH); return Q; };
  // (its south end stands on the roof of the block, beside the tower: laser)
  for (const [run, y0] of [[[[7.85, -36.7], [6.95, -36.7]], 492.6], [[[6.95, -36.7], [6.95, -33.66]], 492.6], [[[6.95, -33.66], [6.95, -26.5]], DOS.yard.floor - 0.2], [[[6.95, -26.5], [7.8, -26.5]], DOS.yard.floor - 0.2], [[[7.8, -26.5], [7.8, -16.85]], 482.3]]) {
    const Q = plain(run, y0, 496.2), L = runLength(run); B.F = Q; B.use('stone'); B.pat = 0;
    box(B, Q, 0, L, 495.35, 495.75, 0, 0.28, K.stone, near ? 'flrd' : 'f'); box(B, Q, 0, L, 495.75, 496.22, 0, 0.72, K.stone, 'flrd'); B.use('paint'); box(B, Q, 0, L, 496.22, 496.36, 0, 0.8, K.copper, near ? 'flrtd' : 'ft');
  }
  B.F = F; B.use('paint'); B.pat = 0; box(B, F, 6.95, 7.85, 496.3, 496.3, -36.7, -26.5, K.copper, 't');    // (its roof was one with the lid over the yard)
  { const Q = plain([[-0.3, -16.85], [7.8, -16.85]], 477, 496.2), w = [[491.0, 492.4], [493.2, 494.4]]; B.F = Q;
    for (const [y0, y1] of w) { B.use('stone'); B.pat = 0; if (near) for (const [a, b, c, d] of [[2.37, 2.52, y0, y1], [3.48, 3.63, y0, y1], [2.37, 3.63, y1, y1 + 0.15], [2.3, 3.7, y0 - 0.16, y0]]) box(B, Q, a, b, c, d, 0, 0.06, K.frame, 'flrtd'); B.use('glass'); box(B, Q, 2.52, 3.48, y0, y1, 0, 0.02, K.glass, 'f'); }
    B.use('stone'); B.pat = 0; box(B, Q, -0.1, 8.1, 495.35, 495.75, 0, 0.28, K.stone, near ? 'flrd' : 'f'); box(B, Q, -0.4, 8.1, 495.75, 496.22, 0, 0.72, K.stone, 'flrd'); }
  if (near) { const Q = edge(F, [[7.8, -26.5], [7.8, -16.85]]), L = runLength([[7.8, -26.5], [7.8, -16.85]]); B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, L - 1.15, L - 0.4, 485.4, 489.5, 0, 0.14, K.frame, 'flrt'); B.use('paint'); box(B, Q, L - 0.93, L - 0.62, 485.6, 489.2, 0.13, 0.145, K.dark, 'f'); }
  // the wall of the yard: 0.35 m thick, at its south end a way in 2 m wide to a door in the block
  { const Y = DOS.yard, run = [NE, [Y.u - 0.06, Y.c]], Q = edge(F, run), L = runLength(run), w = Y.way[1] - Y.way[0], d = 0.35, top = Y.y; B.F = Q;
    face(ctx, Q, w, L, 477, top, 0, K.white, SMOOTH); face(ctx, Q, 0, w, Y.way[2], top, 0, K.white, SMOOTH); B.use('stone'); B.pat = SMOOTH; box(B, Q, 0, L, Y.floor, top, -d, -d, K.white, 'b'); box(B, Q, 0, L, top, top, -d, 0, K.white, 't');
    box(B, Q, w, w, 477, Y.way[2], -1.6, 0, K.white, 'l'); box(B, Q, 0, w, Y.way[2], Y.way[2], -1.6, 0, K.white, 'd'); B.use('paint'); B.pat = 0; box(B, Q, 0, w, 477, Y.way[2], -1.62, -1.6, K.dark, 'f'); box(B, Q, 0.01, 0.01, 477, Y.way[2], -1.6, 0, K.steel, 'r');
    const N = edge(F, [[Y.u - 0.06, Y.c], [7.8, Y.c]]), M = 7.8 - Y.u + 0.06; B.F = N; face(ctx, N, 0, M, 477, top, 0, K.white, SMOOTH); B.use('stone'); B.pat = SMOOTH; box(B, N, 0, M, Y.floor, top, -d, -d, K.white, 'b'); box(B, N, 0, M, top, top, -d, 0, K.white, 't');
    plain([[0.9, Y.c], [0.9, -16.85]], 477, 482.52); B.F = F; B.use('stone'); B.pat = 0; box(B, F, 0.4, 7.8, Y.floor, Y.floor, -33.6, Y.c - 0.3, K.floor, 't');
    // two rows of cooling units with eight fans each
    B.use('paint'); for (const [k, [a, b]] of [[0.95, 2.6], [3.15, 4.8]].entries()) { box(B, F, a, b, 483.55, 484.95, -30.3, -20.0, k ? K.dark : K.unit, near ? 'fblrtd' : 'fblrt', K.unit);
      if (near) for (let i = 0; i < 8; i++) { const c = -29.65 + (9.0 * i) / 7, u = (a + b) / 2, p = (j) => F(u + 0.46 * Math.cos((j * Math.PI) / 4), 484.97, c + 0.46 * Math.sin((j * Math.PI) / 4)); for (let j = 1; j < 7; j++) B.otri(p(0), p(j), p(j + 1), K.dark, [0, 1, 0]); } } }
  B.F = null;
}
