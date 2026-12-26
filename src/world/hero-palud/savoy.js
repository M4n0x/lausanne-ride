// Hôtel Royal Savoy (1909, restored 2015; reports 113), Avenue d'Ouchy 40: the whole historic house with its own roofs, and the stone gate on the avenue. Owner: hero-palud.
// The surveyed block 2192 keeps the passage to the new wing and that wing; the house in front goes whole (svHide) and is built here (savoy-roof.js: roofs, dormers, chimneys).
// Outline, floors, roofs, porch, terraces, gate: 2025 laser survey. Street front, porch, gate, garden front, colours: photos of the city, the architects and the hotel (2013 to 2025), aerial photo for the planters.
// Not on any photo: the middle of the two short ends behind the trees (drawn like the end on the avenue).
// Frame: u along the street front to the south-west, y up, c outward to the street (north-west).
import { box, inscription, makeFrame, planeFan, rgb, bandAlong } from './geom.js';
import { railing } from './kit.js';
import { front as frontOf, rectRing, spin, edge, runLength, blind } from './fronts.js';
import { roofs } from './savoy-roof.js';

const L = Math.hypot(57.9, 27.3), T = [-57.9 / L, -27.3 / L];
export const SV = {
  frame: { o: [-391.7, 319.3], t: T, n: [-T[1], T[0]] }, base: 409.2, floors: [416.25, 419.7, 423.1, 426.5], eave: 429.95, deck: 437.4,
  // wall planes: wings, middle parts, the recesses between them
  wing: [[0.95, 11.6, -24.6, -2.6], [55.0, 66.3, -24.3, -2.3]], mid: [[15.7, 25.0, -23.8, -4.85], [42.0, 50.4, -23.7, -4.75]], recess: -7.1,
  tower: { u: [25.0, 42.0], mid: [30.4, 36.6], cN: -3.4, cM: -4.0, cS: -23.9, shaft: [29.95, 37.25, -11.55, -4.0], eave: 441.75, turrets: [[25.1, -3.6, 1, 441.5], [41.9, -3.6, 1, 441.9], [30.3, -3.75, 0], [36.7, -3.75, 0], [25.6, -22.9, 1, 442.2], [41.4, -22.9, 1, 442.1]] },
  porch: { u: [25.2, 42.3], c: 1.85, back: -3.4, y: 415.75, floor: 411.9 },
  terrace: { y: 416.5, front: -28.2, bays: [[[66.0, -24.4], [66.0, -28.6], [64.2, -30.3], [58.3, -30.3], [56.0, -28.2]], [[9.6, -28.2], [7.7, -30.4], [3.3, -30.4], [1.5, -28.6], [1.5, -24.6]]], block: [29.0, 38.5], blockY: 419.85, hall: [29.2, 38.8, -33.2, -28.1, 418.6] },
  yard: { y: 411.97, foot: 408.8, edge: [[9.6, -28.2], [9.7, -30.2], [11.4, -31.6], [11.6, -35.9]], to: 24.4 },
  // the gate: along its axis from a: pillars [s, half width], heights as in the laser
  gate: { a: [-4.28, 23.28], b: [6.72, 34.28], ground: 412.15, tall: [2.1, 14.25], low: [5.55, 10.65], top: 420.9, shoulder: 416.75, lintel: 416.3, inner: 417.8, sign: [418.75, 419.65], crown: 420.95 },
  planters: [[21.7, 2.5, 411.37], [24.1, 5.1, 411.34], [29.2, 5.1, 411.36], [37.5, 5.1, 411.28], [42.5, 5.1, 411.25], [49.5, 4.4, 411.13], [53.1, 4.4, 410.98], [57.6, 4.7, 410.8], [34.9, 16.7, 411.47], [35.3, 14.5, 411.42], [35.3, 12.9, 411.39], [35.3, 11.4, 411.36], [35.3, 10, 411.34], [47.5, 16.8, 411.2], [53.5, 16.5, 411.18]],
};
export const svFrame = () => makeFrame(SV.frame.o, SV.frame.t, SV.frame.n);
const HIDE = [[-1.7, 68, -28.32, 4.4], [1, 38.95, -37.3, -28.3], [44.4, 67, -37, -28.3]];
export const svHide = () => { const F = svFrame(); return HIDE.map((r) => rectRing(F, r)); };
const gateFrame = () => edge(svFrame(), [SV.gate.a, SV.gate.b]);

export const K = {
  wall: rgb('#d3c8a6'), trim: rgb('#ddd5c2'), stone: rgb('#a29d92'), brick: rgb('#a8543a'), cream: rgb('#e2d3ab'), teal: rgb('#6fa397'), bar: rgb('#4c4f50'), tile: rgb('#6c5648'), tileDark: rgb('#58473c'), iron: rgb('#26282a'), leaf: rgb('#3a2c22'), soffit: rgb('#cfc4a8'),
  gold: rgb('#93803c'), zinc: rgb('#5d6468'), glassy: rgb('#39454b'), cloth: rgb('#dcc08c'), white: rgb('#ecebe6'), red: rgb('#c4161c'), box: rgb('#33404a'), green: rgb('#3c5a22'), awning: rgb('#8a7763'), light: rgb('#f4e9cf'),
};
/** From afar without the thin string courses. */
const front = (ctx, F, run, s) => frontOf(ctx, F, run, ctx.near || !s.bands ? s : { ...s, bands: s.bands.filter((b) => b[2] >= 0.28) });
const RUBBLE = 4.25; // small rough blocks (index.js)
const S = { pat: -1, col: K.wall, trim: K.trim, bar: K.bar, reveal: K.trim }, C = { ...S, col: K.trim }, G = { ...S, pat: RUBBLE, col: K.stone };
const win = (at, k, o = {}) => ({ at, w: 1.2, y0: SV.floors[k] + 0.06, y1: SV.floors[k] + 2.35, cols: 2, rows: 2, barW: 0.035, trimW: 0.16, sill: false, seg: 5, trimSeg: 5, ...o });
const top = (at, o = {}) => win(at, 3, { arch: true, rise: 0.35, ...o });
const bal = (us, k, w = 2.1, d = 0.85) => us.map((u) => [u - w / 2, u + w / 2, SV.floors[k], d]);

/** Slabs on consoles with their iron rails: [u0, u1, y, d]. */
function balconies(ctx, Q, list) {
  const { B, near } = ctx;
  for (const [a, b, y, d] of list) {
    B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, a, b, y - 0.16, y, 0, d, K.trim, near ? 'flrtd' : 'fd');
    if (!near) { B.use('paint'); box(B, Q, a, b, y + 0.35, y + 0.9, d - 0.05, d - 0.04, K.zinc, 'f'); continue; }
    for (let i = 0, n = Math.max(1, Math.round((b - a) / 2)); i <= n; i++) { const u = a + 0.2 + ((b - a - 0.4) * i) / n; B.oquad(Q(u - 0.1, y - 0.75, 0), Q(u + 0.1, y - 0.75, 0), Q(u + 0.1, y - 0.16, d * 0.8), Q(u - 0.1, y - 0.16, d * 0.8), K.trim, Q.dir(0, -1, 1)); for (const s of [-0.1, 0.1]) B.otri(Q(u + s, y - 0.75, 0), Q(u + s, y - 0.16, 0), Q(u + s, y - 0.16, d * 0.8), K.trim, Q.dir(s, 0, 0)); }
    railing(ctx, Q, [[a + 0.03, 0], [a + 0.03, d - 0.04], [b - 0.03, d - 0.04], [b - 0.03, 0]], y, 0.92, K.iron, 0.24);
  }
}
/** Rows of brick and cream under the eaves, a green line below: between the windows `us` of the top floor. */
function frieze({ B, near }, Q, l, us, half = 0.85) {
  const e = [0, ...us.flatMap((u) => [u - half, u + half]), l], y = 427.7; B.F = Q; B.use('paint'); B.pat = 0;
  for (let i = 0; i + 1 < e.length; i += 2) {
    const a = e[i], b = e[i + 1]; if (b - a < 0.3) continue;
    box(B, Q, a, b, y - 0.2, y - 0.08, 0, 0.03, K.teal, 'f'); box(B, Q, a, b, y, y + 1.1, 0, 0.02, K.cream, 'f');
    if (!near) { box(B, Q, a, b, y + 0.35, y + 0.75, 0.02, 0.03, K.brick, 'f'); continue; }
    for (let r = 0; r < 4; r++) for (let n = Math.max(1, Math.round((b - a) / 0.5)), j = 0, w = (b - a) / n; j < n; j++) { const u = a + (j + (r % 2 ? 0.5 : 0)) * w; planeFan(B, Q, [[u, y + 0.08 + r * 0.25], [u + w * 0.5, y + 0.08 + r * 0.25], [u + w * 0.5, y + 0.25 + r * 0.25], [u, y + 0.25 + r * 0.25]], 0.03, K.brick); }
  }
}
/** One wall of the house: rubble up to `stone`, render above, string courses, frieze, cornice. */
function side(ctx, run, { stone = 419.5, low = [], rows = [], tops = [], bals = [], y0 = SV.base, y1 = SV.eave, style = S, half }) {
  const F = svFrame(), l = runLength(run); if (stone > y0) front(ctx, F, run, { y0, y1: stone, style: G, rows: low });
  const Q = front(ctx, F, run, { y0: Math.max(y0, stone), y1, style, rows: [...rows, ...(tops.length ? [top(tops)] : [])], bands: [...(stone > y0 ? [[stone - 0.1, stone + 0.14, 0.12, K.trim]] : []), ...(y1 > 429 ? [[y1 - 0.75, y1 - 0.4, 0.14, K.trim], [y1 - 0.4, y1, 0.3, K.trim]] : [])] });
  if (tops.length) frieze(ctx, Q, l, tops, half);
  balconies(ctx, Q, bals); return Q;
}
/** Stone balustrade along a run. */
function balustrade(ctx, F, run, y, h = 0.85) {
  const { B, near } = ctx, Q = edge(F, run), l = runLength(run); B.F = Q; B.use('stone'); B.pat = -1;
  if (!near) { box(B, Q, 0, l, y, y + h, -0.1, 0, K.trim, 'fbt'); return; }
  box(B, Q, 0, l, y, y + 0.16, -0.22, 0, K.trim, 'fbt'); box(B, Q, 0, l, y + h - 0.14, y + h, -0.26, 0.04, K.trim, 'fbtd'); for (const u of [0.12, l - 0.12]) box(B, Q, u - 0.16, u + 0.16, y, y + h + 0.12, -0.3, 0.06, K.trim, 'fblrt');
  for (let i = 1, n = Math.max(2, Math.round(l / 0.36)); i < n; i++) { const u = (l * i) / n; box(B, Q, u - 0.07, u + 0.07, y + 0.16, y + h - 0.14, -0.18, -0.04, K.trim, 'fblr'); }
}

/** Street front: two wings, the middle parts behind them, the recesses with their little terraces. */
function street(ctx) {
  const F = svFrame(), { B } = ctx, [A, Z] = SV.wing, [M, N] = SV.mid, r = SV.recess, two = [2.9, 7.8];
  // north-east wing: windows with a balcony each, also in the stone storey
  side(ctx, [[A[0], A[3]], [A[1], A[3]]], { low: [{ ...win(two, 0), y0: 412.6, y1: 415.1, arch: true, rise: 0.4 }, win(two, 0)], rows: [win(two, 1), win(two, 2)], tops: two, bals: [0, 1, 2, 3].flatMap((k) => bal(two, k)) });
  // south-west wing: a panel of dressed stone with the high window, four small ones over it, a long balcony
  { const run = [[Z[0], Z[3]], [Z[1], Z[3]]], q = [3.3, 8.0], hole = (w, y0, y1) => ({ at: [5.65], w, y0, y1, kind: 'dark', trim: false, sill: false, depth: 0.35 }); side(ctx, run, { low: ctx.near ? [hole(4.9, 411.3, 415.6), hole(5.2, 416.3, 418.6)] : [], rows: [win(q, 1), win(q, 2)], tops: q, bals: [[1.6, 9.7, SV.floors[1], 0.95], ...bal(q, 2), ...bal(q, 3)] }); const P = edge(F, [[Z[0] + 2.5, Z[3] + 0.06], [Z[0] + 8.8, Z[3] + 0.06]]);
    front(ctx, F, [[Z[0] + 2.5, Z[3] + 0.06], [Z[0] + 8.8, Z[3] + 0.06]], { y0: SV.base, y1: 419.4, style: C, rows: [{ at: [3.15], w: 4.5, y0: 411.55, y1: 415.3, cols: 4, rows: 2, barW: 0.05, trimW: 0.2, sill: false }, { at: [1.2, 2.5, 3.8, 5.1], w: 0.85, y0: 416.5, y1: 418.3, cols: 1, rows: 1, trimW: 0.1 }] });
    B.F = P; B.use('stone'); B.pat = -1; for (const s of [0, 6.3]) box(B, P, s, s, SV.base, 419.4, -0.06, 0, K.trim, s ? 'r' : 'l'); for (let i = 0; i < 4; i++) box(B, P, 0.4 + i * 0.1, 5.9 - i * 0.1, 410.6, 411.5 - (3 - i) * 0.17, 0, 1.4 - i * 0.32, K.trim, 'flrt'); }
  // the middle parts, three windows wide
  const at = [1.7, 4.7, 7.5], mid = (run) => side(ctx, run, { low: [{ ...win(at, 0), w: 1.35, y0: 412.3, y1: 415.1, arch: true, rise: 0.5 }, { ...win(at, 0), y1: 418.5 }], rows: [win(at, 1, { sill: true }), win(at, 2, { sill: true })], tops: at });
  mid([[M[0], M[3]], [M[1], M[3]]]); mid([[N[0], N[3]], [N[1], N[3]]]);
  // recesses: the wall behind, both short sides, the terrace with its triple window
  for (const [a, b, sa, sb] of [[A[1], M[0], A[3], M[3]], [N[1], Z[0], N[3], Z[3]]]) {
    const w = b - a, u = [w / 2]; side(ctx, [[a, r], [b, r]], { rows: [win(u, 1), win(u, 2)], low: [{ ...win(u, 0), y1: 418.6 }], tops: u }); side(ctx, [[a, sa], [a, r]], { tops: [], rows: sa > sb ? [win([2.2], 1, { w: 1 }), win([2.2], 2, { w: 1 })] : [] }); side(ctx, [[b, r], [b, sb]], { rows: sb > sa ? [win([2.4], 1, { w: 1 }), win([2.4], 2, { w: 1 })] : [] });
    front(ctx, F, [[a, -3.1], [b, -3.1]], { y0: SV.base, y1: 416.1, style: C, rows: [{ at: u, w: 2.6, y0: 412.5, y1: 415.1, arch: true, rise: 0.8, mull: 2, post: 0.1, cols: 3, rows: 2, trimW: 0.22, seg: 6, trimSeg: 6 }], bands: [[415.85, 416.1, 0.12, K.trim]] }); B.F = F; B.use('stone'); B.pat = -1; box(B, F, a, b, 416, 416.1, r, -3.1, K.trim, 't'); balustrade(ctx, F, [[a, -3.1], [b, -3.1]], 416.1);
    B.F = F; B.use('stone'); B.pat = RUBBLE; for (const [q, c, d] of [[a, sa, 'l'], [b, sb, 'r']]) if (c < -3.1) box(B, F, q, q, SV.base, 416.1, c, -3.1, K.stone, d);
  }
}

/** The two short ends: pairs of windows on long balconies under awnings, small windows in the middle. */
function ends(ctx) {
  const [A, Z] = SV.wing, at = [2.6, 6.3, 15.4, 19.1], one = [10.2, 11.7];
  for (const [run, stone, ks] of [[[[A[0], A[2]], [A[0], A[3]]], 415.9, [0, 1, 2, 3]], [[[Z[1], Z[3]], [Z[1], Z[2]]], 419.5, [1, 2, 3]]]) {
    const low = { ...win([...at, 10.9], 0), w: 1.4, y0: 412.2, y1: 415.2, arch: true, rise: 0.45 }, rows = [0, 1, 2].filter((k) => SV.floors[k] > stone).flatMap((k) => [win(at, k, { w: 1.5 }), win(one, k, { w: 0.75, cols: 1 })]);
    const Q = side(ctx, run, { stone, low: stone > 416 ? [low, win(at, 0, { w: 1.5 })] : [low], rows, tops: [...at, 10.9], half: 0.95, bals: ks.flatMap((k) => [[1.1, 7.8, SV.floors[k], 1.15], [13.9, 20.6, SV.floors[k], 1.15]]) });
    for (const k of ks) for (const u of at) if (ctx.near) blind(ctx, Q, u, 1.9, SV.floors[k] + 2.75, K.cloth);
  }
}

/** Garden front: stone bays with loggias before the wings and the tower, five windows between, the terraces of the ground floor. */
function garden(ctx) {
  const F = svFrame(), { B, near } = ctx, [A, Z] = SV.wing, [M, N] = SV.mid, D = SV.terrace, f = SV.floors, y0 = 416.3;
  /** A bay of dressed stone, `d` before the wall: windows, loggias, an open balcony on top (floor `k`). */
  const bay = (run, d, at, k = 3, y = y0) => {
    const Q = edge(F, run), l = runLength(run), out = [[run[0][0], run[0][1] - d], [run[1][0], run[1][1] - d]], w = 2.3, up = k - 1;
    const loggia = { at, w, y0: f[up] + 0.05, y1: f[up] + 2.75, arch: true, rise: 0.95, depth: 0.7, cols: 2, rows: 1, barW: 0.04, seg: 7, trimSeg: 7, sill: false, trimW: 0.14 };
    front(ctx, F, out, { y0: y, y1: f[k], style: C, rows: [{ ...win(at, 0), w: 1.9, arch: true, rise: 0.7, y1: 418.7 }, win(at, 1, { w, sill: true, y0: f[1] + 0.45, cols: 3 }), loggia], bands: [[419.35, 419.6, 0.14, K.trim], [f[k] - 0.3, f[k], 0.16, K.trim]] });
    const P = edge(F, out); balconies(ctx, P, at.map((u) => [u - 1.35, u + 1.35, f[up], 0.5])); B.F = Q; B.use('stone'); B.pat = -1;
    for (const [u, s] of [[0, 'l'], [l, 'r']]) box(B, Q, u, u, y, f[k], 0, d, K.trim, s); box(B, Q, 0, l, f[k] - 0.05, f[k], 0, d, K.trim, 't'); railing(ctx, Q, [[0.05, 0], [0.05, d - 0.05], [l - 0.05, d - 0.05], [l - 0.05, 0]], f[k], 0.95, K.iron, 0.24);
  };
  for (const [W, s] of [[Z, 1], [A, -1]]) {
    const run = [[W[1], W[2]], [W[0], W[2]]], l = runLength(run), at = s > 0 ? [2.3, 6.3] : [l - 6.3, l - 2.3];
    side(ctx, run, { stone: 0, y0, tops: at }); const o = s > 0 ? W[1] - 0.3 : W[0] + 8.5; bay([[o, W[2]], [o - 8.2, W[2]]], 1.0, [2.0, 6.0]);
  }
  for (const W of [[N[0], Z[0], N[2]], [A[1], M[1], M[2]]]) {
    const run = [[W[1], W[2]], [W[0], W[2]]], l = runLength(run), at = [1.6, 4.1, 8.6, 11.3].map((u) => (u * l) / 13), small = [(6.3 * l) / 13], w = 1.2;
    side(ctx, run, { stone: 419.5, y0, low: [win(at, 0, { w }), win(small, 0, { w: 0.8, cols: 1, y0: f[0] + 0.9 })], rows: [win(at, 1, { w }), win(at, 2, { w }), ...[1, 2].map((k) => win(small, k, { w: 0.8, cols: 1, y0: f[k] + 0.9, sill: true }))], tops: [...at, ...small].sort((a, b) => a - b), half: 0.8, bals: [1, 2, 3].flatMap((k) => bal(at, k, 2.15, 0.8)) });
  }
  // tower: stone bays outside, two windows with balconies between, the arched and the triple windows above
  { const c = SV.tower.cS, [u0, u1] = SV.tower.u, run = [[u1, c], [u0, c]], at = [2.0, 6.35, 10.65, 15.0], DK = SV.deck;
    side(ctx, run, { stone: 0, y0, y1: 432.76, style: S, rows: [win([6.35, 10.65], 0), win([6.35, 10.65], 1), win([6.35, 10.65], 2), win([6.35, 10.65], 3), { ...win(at, 0), y0: 430.05, y1: 432.3, arch: true, rise: 0.4 }], bals: [[4.9, 7.8, f[1], 0.8], [9.2, 12.1, f[1], 0.8], ...[2, 3].flatMap((k) => bal([6.35, 10.65], k, 2.4, 0.8)), ...bal([6.35, 10.65], 0, 2.4, 0.8).map(([a, b, , d]) => [a, b, 430, d])] });
    front(ctx, F, [[u1, c - 0.08], [u0, c - 0.08]], { y0: 432.75, y1: DK, style: C, rows: [{ at, w: 2.7, y0: 433.6, y1: 435.6, mull: 2, post: 0.1, transom: 0.62, cols: 1, rows: 1, trimW: 0.14 }], bands: [[432.75, 433.05, 0.2, K.trim], [436.2, 436.5, 0.2, K.trim], [DK - 0.45, DK, 0.42, K.trim]] });
    const Q = edge(F, run); B.F = Q; B.use('stone'); B.pat = -1; if (near) for (let i = 0; i < 26; i++) box(B, Q, 0.4 + i * 0.63, 0.7 + i * 0.63, DK - 0.75, DK - 0.45, 0.08, 0.38, K.trim, 'flrd'); for (const u of [4.3, 8.5, 12.7]) box(B, Q, u - 0.25, u + 0.25, 433.1, 436.2, 0.08, 0.3, K.trim, 'flr');
    bay([[u1 - 0.05, c], [u1 - 3.9, c]], 0.95, [1.93]); bay([[u0 + 3.9, c], [u0 + 0.05, c]], 0.95, [1.93]);
    for (const u of [2.0, 15.0]) { B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, u - 1.75, u + 1.75, f[3], 430, 0, 0.6, K.trim, 'flrt'); front(ctx, Q, [[u - 1.75, 0.62], [u + 1.75, 0.62]], { y0: f[3], y1: 430, style: C, rows: [{ at: [1.75], w: 2.3, y0: f[3] + 0.06, y1: f[3] + 2.75, arch: true, rise: 0.95, cols: 2, rows: 1, barW: 0.04, trimW: 0.14, sill: false, seg: 7, trimSeg: 7 }] }); balconies(ctx, Q, [[u - 1.8, u + 1.8, 430, 1.05]]); }
    railing(ctx, Q, [[0.3, 0.3], [16.7, 0.3]], DK, 0.95, K.iron, 0.3); }
  // ground floor: glazed rooms under the long terrace, bays with cut corners at both ends
  const Y = D.y, W = { y0: 411.95, y1: 415.35 }, wide = (n, l, m) => ({ at: Array.from({ length: n }, (_, i) => m + ((l - 2 * m) * i) / (n - 1)), w: (l - 2 * m) / (n - 1) - 0.35, ...W, cols: 2, rows: 1, barW: 0.045, trimW: 0.1, sill: false });
  for (const run of [[[56.0, D.front], [38.5, D.front]], [[29.0, D.front], [9.6, D.front]]]) { const l = runLength(run), Q = front(ctx, F, run, { y0: SV.base, y1: Y, style: C, rows: [wide(6, l, 1.8)], bands: [[415.95, Y, 0.25, K.trim]] }); railing(ctx, Q, [[0, -0.1], [l, -0.1]], Y, 1.0, K.iron, 0.3); }
  for (const line of D.bays) for (let i = 0; i + 1 < line.length; i++) { const run = [line[i], line[i + 1]], l = runLength(run), n = l > 5 ? [1.5, l - 1.5] : l > 2 ? [l / 2] : []; front(ctx, F, run, { y0: SV.base, y1: 415.9, style: G, rows: n.length ? [{ at: n, w: l > 5 ? 1.9 : 1.2, y0: 412.4, y1: 415.1, arch: true, rise: 0.35, cols: 2, rows: 2, trimW: 0.35, seg: 5, trimSeg: 5 }] : [] }); front(ctx, F, run, { y0: 415.9, y1: Y, style: C, bands: [[416.2, Y, 0.16, K.trim]] }); balustrade(ctx, F, run, Y); }
  const slab = (pts, col = K.trim) => { B.F = F; B.use('stone'); B.pat = -1; for (let i = 1; i + 1 < pts.length; i++) B.otri(F(pts[0][0], Y, pts[0][1]), F(pts[i][0], Y, pts[i][1]), F(pts[i + 1][0], Y, pts[i + 1][1]), col, [0, 1, 0]); };
  slab([[1.5, -23.6], [66, -23.6], [66, D.front], [1.5, D.front]]); slab([[1.5, D.front], [1.5, -28.6], [3.3, -30.4], [7.7, -30.4], [9.6, D.front]]); slab([[66, D.front], [66, -28.6], [64.2, -30.3], [58.3, -30.3], [56, D.front]]);
  // the porch to the garden: block of stone with its terrace, the glazed hall of 2015 before it
  { const [a, b] = D.block, y = D.blockY, c = D.front, [p, q, r, s, h] = D.hall;
    front(ctx, F, [[b, c], [a, c]], { y0: SV.base, y1: y, style: C, bands: [[y - 0.3, y, 0.18, K.trim]] }); B.F = F; B.use('stone'); B.pat = -1; for (const [u, k] of [[a, 'l'], [b, 'r']]) box(B, F, u, u, Y, y, c, SV.tower.cS, K.trim, k); box(B, F, a, b, y - 0.05, y, c, SV.tower.cS, K.trim, 't');
    for (const x of [[[b, c], [b - 3.1, c]], [[b - 3.3, c], [a + 3.3, c]], [[a + 3.1, c], [a, c]]]) balustrade(ctx, F, x, y, 0.95); for (const x of [[[b, SV.tower.cS - 1], [b, c]], [[a, c], [a, SV.tower.cS - 1]]]) balustrade(ctx, F, x, y, 0.95);
    B.F = F; B.use('paint'); B.pat = 0; box(B, F, p - 0.15, q + 0.15, h - 0.35, h, r - 0.15, s, K.zinc, 'fblrtd'); B.use('glass'); box(B, F, p, q, 411.5, h - 0.35, r, s, K.glassy, 'blr');
    if (near) { B.use('paint'); for (let i = 0; i <= 6; i++) { const u = p + ((q - p) * i) / 6; box(B, F, u - 0.05, u + 0.05, 411.5, h - 0.35, r - 0.08, r + 0.02, K.iron, 'blr'); } for (let i = 1; i < 4; i++) for (const u of [p, q]) box(B, F, u - 0.06, u + 0.06, 411.5, h - 0.35, r + i * 1.25, r + i * 1.25 + 0.1, K.iron, 'fblr'); for (const y1 of [412.6, 415.6]) box(B, F, p - 0.03, q + 0.03, y1, y1 + 0.08, r - 0.06, s, K.iron, 'blr'); } }
  // the paved terrace goes on under the cloth roof up to the house and ends in a white wall (laser 2025; the survey had a block there, the ground a pit)
  { const E = SV.yard, y = E.y; B.F = F; B.use('stone'); B.pat = -1; const P = [...E.edge, [E.to, E.edge.at(-1)[1]], [E.to, E.edge[0][1]]]; for (let i = 1; i + 1 < P.length; i++) B.otri(F(P[0][0], y, P[0][1]), F(P[i][0], y, P[i][1]), F(P[i + 1][0], y, P[i + 1][1]), K.trim, [0, 1, 0]);
    for (let i = 0; i + 1 < E.edge.length; i++) { const [a, b] = [E.edge[i], E.edge[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), Q = edge(F, [a, b]); B.F = Q; for (const [c, n] of [[0, 1], [-0.25, -1]]) { const o = Q(0, 0, 0), m = Q(0, 0, n); B.oquad(Q(0, E.foot, c), Q(l, E.foot, c), Q(l, y + 0.15, c), Q(0, y + 0.15, c), K.white, [m[0] - o[0], 0, m[2] - o[2]]); } B.oquad(Q(0, y + 0.15, 0), Q(l, y + 0.15, 0), Q(l, y + 0.15, -0.25), Q(0, y + 0.15, -0.25), K.white, [0, 1, 0]); } }
  // the cloth roof over the tables, on thin posts
  B.F = F; B.use('paint'); B.pat = 0; for (const [d, n] of [[0, 1], [-0.06, -1]]) B.oquad(F(10.2, 416.15 + d, -28.45), F(27.4, 416.15 + d, -28.45), F(27.4, 414.75 + d, -36.4), F(10.2, 414.75 + d, -36.4), K.awning, [0, n, 0]); box(B, F, 10.2, 27.4, 414.45, 414.78, -36.45, -36.35, K.awning, 'fb'); for (const u of [10.5, 16, 21.6, 27.1]) box(B, F, u - 0.05, u + 0.05, 411.5, 414.7, -36.3, -36.2, K.iron, 'fblr');
}

function tower(ctx) {
  const { B, near } = ctx, F = svFrame(), W = SV.tower, [u0, u1] = W.u, [m0, m1] = W.mid, f = SV.floors, D = SV.deck;
  const lights = (u, y0, y1, w, n, o = {}) => ({ at: [u], w, y0, y1, mull: n - 1, post: 0.09, cols: 1, rows: 1, barW: 0.035, trimW: 0.16, ...o });
  // the two outer bays: pairs of windows with a crossbar, sill and lintel, arched pairs, five lights
  for (const run of [[[u0, W.cN], [m0, W.cN]], [[m1, W.cN], [u1, W.cN]]]) {
    const l = runLength(run), a = l / 2, two = (y, h, o = {}) => ({ at: [a - 0.95, a + 0.95], w: 1.2, y0: y, y1: y + h, cols: 2, rows: 1, barW: 0.035, trimW: 0.14, sill: true, hood: true, ...o });
    const Q = side(ctx, run, { y1: 432.6, stone: 0, rows: [two(f[0] + 0.45, 2.0), two(f[1] + 0.3, 2.2), two(f[2] + 0.3, 2.2), two(f[3] + 0.3, 2.2), two(430.0, 2.0, { arch: true, rise: 0.5, seg: 5, trimSeg: 5, hood: false })] });
    front(ctx, F, run.map(([u, c]) => [u, c + 0.12]), { y0: 432.6, y1: D, style: C, rows: [lights(a, 433.4, 435.6, 3.5, 5, { transom: 0.5, sill: true })], bands: [[432.6, 432.85, 0.12, K.trim], [D - 0.5, D, 0.34, K.trim]] });
    B.F = Q; B.use('stone'); B.pat = -1; for (const y of [f[1], 419.6]) box(B, Q, 0, l, y - 0.12, y + 0.05, 0, 0.12, K.trim, 'flrtd'); if (near) for (let i = 0, n = 8; i < n; i++) box(B, Q, (i + 0.25) * (l / n), (i + 0.7) * (l / n), D - 0.95, D - 0.5, 0.12, 0.42, K.trim, 'flrd'); railing(ctx, Q, [[0.6, 0.2], [l - 0.6, 0.2]], D, 0.9, K.iron, 0.4);
  }
  // the middle bay: four lights on every floor, the high window, the gilt name, the lookout under the pointed roof
  { const run = [[m0, W.cM], [m1, W.cM]], l = runLength(run), a = l / 2, w = 3.6, four = (y) => lights(a, y + 0.55, y + 2.3, w, 4, { sill: true });
    const Q = side(ctx, run, { y1: 430.9, stone: 0, rows: [four(419.7), four(423.1), four(426.5), four(416.2)] }); front(ctx, F, run, { y0: 430.9, y1: W.eave, style: C, rows: [lights(a, 431.2, 434.9, w, 4, { transom: 0.36, rows: 2 }), lights(a, 438.5, 440.6, 3.9, 5, { transom: 0.5 })], bands: [[435.15, 435.35, 0.12, K.trim], [437.75, 438.0, 0.16, K.trim]] });
    B.F = Q; B.use('paint'); B.pat = 0; inscription(B, Q, 'ROYAL', a, 436.55, 0.95, 0.06, K.gold); inscription(B, Q, 'HOTEL', a, 435.5, 0.8, 0.06, K.gold); if (near) bandAlong(B, Q, [[0.5, 435.38], [0.5, 437.62], [l - 0.5, 437.62], [l - 0.5, 435.38]], 0.08, 0.05, K.gold);
    B.F = F; B.use('stone'); B.pat = -1; for (const [u, s] of [[m0, 'r'], [m1, 'l']]) box(B, F, u, u, 411, D, W.cM, W.cN, K.wall, s); }
  // sides above the roofs of the middle parts (steps of dressed stone along the top), terrace, shaft
  for (const run of [[[u0, W.cS], [u0, W.cN]], [[u1, W.cN], [u1, W.cS]]]) { front(ctx, F, run, { y0: 429.6, y1: D, style: S, bands: [[436.3, 436.6, 0.1, K.trim], [D - 0.35, D, 0.28, K.trim]] }); const Q = edge(F, run); railing(ctx, Q, [[0.5, 0.1], [runLength(run) - 0.5, 0.1]], D + 0.72, 0.4, K.iron, 0.8); B.F = Q; B.use('stone'); B.pat = -1; box(B, Q, 0, runLength(run), D, D + 0.72, -0.75, 0, K.trim, 'fbt'); }
  B.F = F; B.use('stone'); B.pat = -1; for (const [a, b, c, d] of [[u0, W.shaft[0], W.cS, W.cN], [W.shaft[1], u1, W.cS, W.cN], [W.shaft[0], W.shaft[1], W.cS, W.shaft[2]]]) box(B, F, a, b, D - 0.02, D + 0.03, c, d, K.stone, 't');
  { const [a, b, c, d] = W.shaft, up = [lights(1.9, 438.5, 440.6, 2.2, 3, { transom: 0.5 }), lights(d - c - 1.9, 438.5, 440.6, 2.2, 3, { transom: 0.5 })];
    front(ctx, F, [[b, d], [b, c]], { y0: D, y1: W.eave, style: C, rows: up }); front(ctx, F, [[a, c], [a, d]], { y0: D, y1: W.eave, style: C, rows: up }); front(ctx, F, [[b, c], [a, c]], { y0: D, y1: W.eave, style: C, rows: [] });
    // bar on the terrace: glass under a flat roof, a pergola of dark slats on both sides
    B.F = F; B.use('paint'); B.pat = 0; const y = 440.75, sl = K.zinc; box(B, F, 26.0, 40.8, y - 0.25, y, -19.6, -12.9, sl, 'fblrtd'); B.use('glass'); box(B, F, 27.2, 39.6, D, y - 0.25, -18.9, -12.9, K.glassy, 'fblr'); B.use('paint');
    if (near) for (let i = 0; i <= 9; i++) { const u = 27.2 + (12.4 * i) / 9; box(B, F, u - 0.05, u + 0.05, D, y - 0.25, -18.98, -18.9, K.iron, 'blr'); }
    for (const [p, q] of [[25.7, 28.5], [38.2, 41.2]]) { for (const u of [p, q]) box(B, F, u - 0.06, u + 0.06, y - 0.25, y, -12.9, -4.6, sl, 'lrtd'); const n = near ? 17 : 5; for (let i = 0; i <= n; i++) { const c0 = -12.8 + (8.1 * i) / n; box(B, F, p, q, y - (near ? 0.14 : 0.02), y, c0 - (near ? 0.04 : 0.55), c0 + (near ? 0.26 : 0.55), sl, near ? 'fbtd' : 'td'); } for (const [u, v] of [[p, -4.7], [q, -4.7], [p, -9], [q, -9]]) box(B, F, u - 0.06, u + 0.06, D, y - 0.2, v - 0.06, v + 0.06, sl, 'fblr'); } }
  // round turrets, corbelled out under the attic: pointed roofs outside, low caps beside the middle bay
  for (const [u, c, tall, tip] of W.turrets) {
    const y = tall ? D + 1.55 : D + 0.75; spin(ctx, F, u, c, near ? [[0.1, 429.9], [0.3, 430.8], [0.34, 431.3], [0.55, 431.8], [0.6, 432.4], [0.82, 432.8], [0.82, 433.2], [0.72, 433.3], [0.72, y - 0.25], [0.86, y - 0.1], [0.86, y]] : [[0.1, 429.9], [0.78, 432.8], [0.78, y]], K.trim, 12, 'stone');
    if (tall) { spin(ctx, F, u, c, near ? [[0.98, y - 0.02], [0.62, y + 0.75], [0.09, tip - 0.25], [0.14, tip - 0.12], [0.03, tip]] : [[0.95, y], [0.03, tip]], K.tileDark, 12, 'roof'); if (near) spin(ctx, F, u, c, [[0.03, tip], [0.012, tip + 2.4]], K.iron, 4); } else spin(ctx, F, u, c, near ? [[1.0, y - 0.02], [0.75, y + 0.4], [0.05, y + 0.95]] : [[1.0, y], [0.05, y + 0.95]], K.tileDark, 12, 'roof');
  }
}

/** Porch: three glazed bays between columns, a round arch under a shaped gable at each cut corner, tiled roof down from the tower, steps. */
function porch(ctx) {
  const { B, near } = ctx, F = svFrame(), P = SV.porch, [u0, u1] = P.u, y0 = SV.base, s = { ...C, bar: K.leaf };
  const plan = [[u0, P.back + 0.1], [u0, -2.5], [28.9, P.c], [37.9, P.c], [u1, -2.6], [u1, P.back + 0.1]];
  front(ctx, F, [plan[0], plan[1]], { y0, y1: P.y, style: s }); front(ctx, F, [plan[4], plan[5]], { y0, y1: P.y, style: s });
  const glazed = (at, w) => ({ at, w, y0: P.floor + 0.05, y1: 415.0, arch: true, rise: 0.55, cols: 3, rows: 3, barW: 0.04, trimW: 0.12, sill: false, seg: 6, trimSeg: 6, depth: 0.4 });
  front(ctx, F, [plan[2], plan[3]], { y0, y1: P.y, style: s, rows: [glazed([1.6, 4.5, 7.4], 2.3)], bands: [[P.floor - 0.1, P.floor + 0.02, 0.3, K.trim], [P.y - 0.35, P.y, 0.14, K.trim]] });
  if (near) for (const u of [0.2, 3.05, 5.95, 8.8]) { const [x, , c] = [28.9 + u, 0, P.c + 0.22]; spin(ctx, F, x, c, [[0.3, P.floor - 0.1], [0.3, P.floor + 0.35], [0.21, P.floor + 0.45], [0.19, 414.9], [0.32, 415.2], [0.32, 415.4]], K.trim, 10, 'stone'); }
  for (const r of [[plan[1], plan[2]], [plan[3], plan[4]]]) {
    const l = runLength(r), m = l / 2, top_ = 418.55, side_ = [[0, y0], [l, y0], [l, 416.4], [l - 0.12, 417.1], [l - 0.55, 417.7], [m + 1.0, 418.15], [m + 0.6, top_], [m - 0.6, top_], [m - 1.0, 418.15], [0.55, 417.7], [0.12, 417.1], [0, 416.4]];
    const Q = front(ctx, F, r, { y0, y1: top_, style: s, outline: side_, rows: [{ at: [m], w: 3.4, y0: P.floor + 0.05, y1: 415.6, arch: true, rise: 1.6, cols: 4, rows: 3, barW: 0.045, trimW: 0.3, sill: false, seg: 10, trimSeg: 10, depth: 0.45 }] });
    B.F = Q; for (let i = 2; i < side_.length - 1; i++) { const p = side_[i], q = side_[i + 1], n = Q.dir(p[1] - q[1] || 0.01, Math.abs(q[0] - p[0]) + 0.01, 0); B.use('roof'); B.pat = 0; B.oquad(Q(p[0], p[1] + 0.1, 0.2), Q(q[0], q[1] + 0.1, 0.2), Q(q[0], q[1] + 0.1, -3.0), Q(p[0], p[1] + 0.1, -3.0), K.tile, n); B.use('stone'); B.pat = -1; B.oquad(Q(p[0], p[1] - 0.12, 0.2), Q(q[0], q[1] - 0.12, 0.2), Q(q[0], q[1] + 0.1, 0.2), Q(p[0], p[1] + 0.1, 0.2), K.trim, Q.dir(0, 0, 1)); }
    // little pitched roof over the arch, on brackets
    B.use('roof'); B.pat = 0; for (const t of [-1, 1]) B.oquad(Q(m, 417.35, 0.02), Q(m + t * 2.5, 415.75, 0.02), Q(m + t * 2.5, 415.65, 1.0), Q(m, 417.25, 1.0), K.tile, Q.dir(t * 0.5, 1, 0)); B.use('stone'); B.pat = -1; for (const t of [-1, 1]) { B.oquad(Q(m, 417.25, 1.0), Q(m + t * 2.5, 415.65, 1.0), Q(m + t * 2.5, 415.4, 1.0), Q(m, 417.0, 1.0), K.trim, Q.dir(0, 0, 1)); box(B, Q, m + t * 2.25 - 0.18, m + t * 2.25 + 0.18, P.floor - 0.3, 415.6, 0, 0.75, K.trim, 'flr'); }
    for (let i = 0; i < 3; i++) box(B, Q, m - 2.6 - i * 0.05, m + 2.6 + i * 0.05, 411, P.floor - i * 0.17, 0.0, 0.9 + (i + 1) * 0.34, K.trim, 'flrt');
    if (near) for (const t of [-1, 1]) { railing(ctx, Q, [[m + t * 2.55, 0.8], [m + t * 2.55, 1.9]], P.floor - 0.35, 1.0, K.iron, 0.3); }
  }
  for (const [a, b] of [[22.7, 25.3], [42.2, 44.3]]) { B.F = F; B.use('roof'); B.pat = 0; box(B, F, a, b, 415.8, 416.05, -4.8, -1.0, K.tile, 'fblrt'); B.use('stone'); B.pat = -1; box(B, F, a + 0.25, b - 0.25, y0, 415.8, -4.8, -1.3, K.trim, 'flr'); }
  // tiled roof: the laser's slope from 418.8 at the tower to 415.8 at the front edge, hips over the cut corners
  const y = (c) => 418.6 - ((c + 3.35) * 2.75) / 7.3, a = [27.6, -3.35], b = [39.8, -3.35], e = [[24.4, -2.9], [28.4, 3.9], [38.6, 3.9], [43.0, -2.9]], E = 415.75;
  B.F = F; B.use('roof'); B.pat = 0; B.oquad(F(a[0], y(a[1]), a[1]), F(b[0], y(b[1]), b[1]), F(e[2][0], E + 0.1, e[2][1]), F(e[1][0], E + 0.1, e[1][1]), K.tile, [0, 1, 0]);
  B.otri(F(a[0], y(a[1]), a[1]), F(e[1][0], E + 0.1, e[1][1]), F(e[0][0], E + 0.3, e[0][1]), K.tile, [0, 1, 0]); B.otri(F(b[0], y(b[1]), b[1]), F(e[2][0], E + 0.1, e[2][1]), F(e[3][0], E + 0.3, e[3][1]), K.tile, [0, 1, 0]);
  B.use('paint'); box(B, F, e[1][0], e[2][0], E - 0.14, E + 0.08, P.c, e[1][1], K.soffit, 'fd');
}

/** The gate on the avenue (1909, listed): four pillars of rough stone, lintels over the side doors, the iron arch with the name and a crown. */
function gate(ctx) {
  const { B, near } = ctx, A = SV.gate, Q = gateFrame(), y = A.ground - 0.4; B.F = Q;
  const taper = (s, w0, w1, d0, d1, a, b, col = K.stone, pat = RUBBLE) => { B.use('stone'); B.pat = pat; const p = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; for (let i = 0; i < 4; i++) { const [e, f] = [p[i], p[(i + 1) % 4]]; B.oquad(Q(s + e[0] * w0, a, e[1] * d0), Q(s + f[0] * w0, a, f[1] * d0), Q(s + f[0] * w1, b, f[1] * d1), Q(s + e[0] * w1, b, e[1] * d1), col, Q.dir(e[0] + f[0], 0.1, e[1] + f[1])); } B.oquad(...p.map(([m, n]) => Q(s + m * w1, b, n * d1)), col, [0, 1, 0]); };
  for (const s of A.tall) { taper(s, 0.9, 0.82, 0.85, 0.78, y, A.shoulder); taper(s, 0.62, 0.46, 0.62, 0.46, A.shoulder, A.top - 0.25); taper(s, 0.6, 0.55, 0.6, 0.55, A.top - 0.25, A.top, K.trim, -1); if (near) spin(ctx, Q, s, 0, [[0.05, A.top], [0.025, A.top + 4.2]], K.zinc, 5); }
  for (const s of A.low) { taper(s, 0.68, 0.62, 0.8, 0.7, y, 416.0); taper(s, 0.4, 0.3, 0.45, 0.35, 416.0, A.inner); }
  const [t0, t1] = A.tall, [l0, l1] = A.low;
  for (const [a, b] of [[t0 + 0.7, l0 - 0.5], [l1 + 0.5, t1 - 0.7]]) { B.use('stone'); B.pat = RUBBLE; box(B, Q, a, b, A.lintel - 0.75, A.lintel, -0.45, 0.45, K.stone, 'fbtd'); if (near) { railing(ctx, Q, [[a + 0.1, 0.1], [b - 0.1, 0.1]], y + 0.4, 2.1, K.iron, 0.16); } }
  // iron: two brackets rising from the inner pillars, the board with the name, the crown
  const m = (l0 + l1) / 2, [y0, y1] = A.sign, arc = Array.from({ length: near ? 13 : 5 }, (_, i, r = near ? 12 : 4) => { const t = Math.PI - (Math.PI * i) / r; return [m + (l1 - l0) * 0.47 * Math.cos(t), 416.4 + 2.5 * Math.sin(t)]; });
  B.use('paint'); B.pat = 0; for (const c of [-0.12, 0.12]) bandAlong(B, Q, arc, 0.13, c > 0 ? 0.05 : -0.05, K.iron, { c }); box(B, Q, m - 3.3, m + 3.3, y0, y1, -0.06, 0.06, K.zinc, 'fblrtd'); if (near) for (const [a, b] of [[y0 - 0.05, y0 + 0.03], [y1 - 0.03, y1 + 0.05]]) box(B, Q, m - 3.4, m + 3.4, a, b, -0.09, 0.09, K.iron, 'fblrtd');
  if (near) inscription(B, Q, 'ROYAL SAVOY', m, y0 + 0.13, 0.64, 0.075, K.white); if (near) { const R = edge(Q, [[2 * m, 0], [0, 0]]); inscription(B, R, 'ROYAL SAVOY', m, y0 + 0.13, 0.64, 0.075, K.white); }
  spin(ctx, Q, m, 0, [[0.42, y1 + 0.05], [0.46, y1 + 0.3], [0.62, y1 + 0.65], [0.5, y1 + 0.95], [0.12, A.crown - 0.15], [0.12, A.crown]], K.iron, 8);
}

export function buildSavoy(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near, plain: -1 }, F = svFrame();
  street(ctx); ends(ctx); garden(ctx); tower(ctx); porch(ctx); roofs(ctx, F, SV, K); gate(ctx);
  // clipped box trees in black tubs along the drive
  if (near) for (const [u, c, y] of SV.planters) { B.F = F; B.use('paint'); B.pat = 0; box(B, F, u - 0.3, u + 0.3, y - 0.1, y + 0.55, c - 0.3, c + 0.3, K.box, 'fblrt'); spin(ctx, F, u, c, [[0.05, y + 0.52], [0.36, y + 0.68], [0.46, y + 1.0], [0.36, y + 1.32], [0.03, y + 1.46]], K.green, 9); }
  B.F = null; return B;
}
/** Tubs and pillars stop the rider; the walls are those of the surveyed block, the porch included. */
export function svColliders() {
  const F = svFrame(), Q = gateFrame(), G_ = SV.gate, p = (R, u, c) => { const q = R(u, 0, c); return [q[0], q[2]]; };
  const pillar = (s, w, d, y1) => ({ ring: [p(Q, s - w, -d), p(Q, s + w, -d), p(Q, s + w, d), p(Q, s - w, d)], y0: G_.ground - 1, y1, kind: 'wall' }), [t0, t1] = G_.tall, [l0, l1] = G_.low;
  const Y = SV.yard, mid = (Y.edge[0][1] + Y.edge.at(-1)[1]) / 2, at = (u, c) => { const [x, z] = p(F, u, c); return { x, z, y: Y.y }; };
  return { decks: [{ pts: [at(Y.edge.at(-1)[0], mid), at(Y.to, mid)], width: Y.edge[0][1] - Y.edge.at(-1)[1] }], rails: Y.edge.slice(1).map((b, i) => ({ a: p(F, ...Y.edge[i]), b: p(F, ...b), y0: Y.foot - 0.5, y1: Y.y + 0.9 })), circles: SV.planters.map(([u, c, y]) => ({ p: p(F, u, c), r: 0.4, y0: y - 0.5, y1: y + 1.4 })), solids: [pillar(t0, 0.9, 0.85, G_.top), pillar(t1, 0.9, 0.85, G_.top), pillar(l0, 0.68, 0.8, G_.inner), pillar(l1, 0.68, 0.8, G_.inner), pillar((t0 + l0) / 2, (l0 - t0) / 2 - 0.6, 0.2, 414.5), pillar((t1 + l1) / 2, (t1 - l1) / 2 - 0.6, 0.2, 414.5)] };
}
