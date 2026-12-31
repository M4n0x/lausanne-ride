// Avenue Louis-Ruchonnet 3, 5, 7 and 9 (w36): four houses of the row over the station square, and the low annex with its terrace before number 3. Owner: hero-palud. Numbers, sources and what is assumed: ruchonnet3-plan.js.
// To the square each house has two wings, a strip of pale stone round one triple window on every floor, a cornice on two long consoles under the last; between the wings of 9, 7 and 5 loggias behind iron railings, in number 3 a recess with the stairs half a floor lower.
// To the avenue 3 and 7 have rounded bay windows with a balcony between them and a round gable over each, 5 and 9 are flat, with a balcony on the second floor. Every house stands a step higher than its neighbour down the street: what is equal is drawn once and copied.
import earcut from 'earcut';
import { archOutline, box, hash, mix, planeFan, revolve, rgb } from './geom.js';
import { LOUVRE, PAINTED, TILES, face } from './facade.js';
import { wall } from './kit.js';
import { rod } from './mercerie.js';
import { paint } from './centrale31.js';
import { ceSide } from './centrale31-plan.js';
import { bars, beside, level, prism, ridge, sheet, sweep } from './ruchonnet.js';
import { outline, plate } from './ruchonnet1.js';
import { OLD, leaves } from './roches.js';
import { bunch } from './bunches.js';
import { GUARD } from '../walls/ironwork.js';
import { R3, r3Frame, r3Line, r3Street } from './ruchonnet3-plan.js';

const K = {
  nine: rgb('#c3bda5'), five: rgb('#c2c0ae'), three: rgb('#cbccc1'), crown: rgb('#c9c4af'), low: rgb('#c5c1b4'), recess: rgb('#cdd1bf'), stone: rgb('#c4c2b6'), trim: rgb('#c4bda9'), frame: rgb('#c3b89d'), line: rgb('#968f7c'), band: rgb('#ae9b7e'), ochre: rgb('#b8a67e'), gable: rgb('#c9c6b6'), old: rgb('#b9b19c'),
  round: rgb('#c9c5b6'), flat: rgb('#bdb6a3'), slab: rgb('#a09a88'), under: rgb('#5d594f'), soffit: rgb('#565248'), white: rgb('#d8dbd6'), iron: rgb('#2c2e2e'), rail: rgb('#6f7170'), awning: rgb('#b89a4c'), blind: rgb('#b5b3a6'), slats: rgb('#9d9c8e'), shut: rgb('#7b7d77'), grey: rgb('#63666a'), cloth: rgb('#a4a7a6'), green: rgb('#6d7a63'), door: rgb('#5d4030'), shop: rgb('#4b4f50'),
  zinc: rgb('#8b908c'), solar: rgb('#33363e'), glass: rgb('#565d6b'), joint: rgb('#7f858b'), bars: rgb('#6a6a65'), olive: rgb('#8f8a6c'), red: rgb('#9c3f2a'), cream: rgb('#cbbf9d'), dark: rgb('#5f6864'),
  apron: rgb('#7d8584'), sheet: rgb('#6d767b'), tile: rgb('#544a42'), hip: rgb('#6e7170'), top: rgb('#abadaf'), last: rgb('#adaba8'), coping: rgb('#c6c9c5'), dormer: rgb('#b4b5ac'), render: rgb('#a5a294'), brick: rgb('#7d5e4e'), cap: rgb('#7d7e79'), pot: rgb('#7f5a47'), glazed: rgb('#93a1a9'), metal: rgb('#a3a7a6'), annex: rgb('#ccd0bf'), wood: rgb('#6b4a30'), pier: rgb('#8c8577'), stone2: rgb('#a19a89'), picket: rgb('#868e92'), trunk: rgb('#302b27'), vine: rgb('#43592c'), young: rgb('#5d7434'), shade: rgb('#2b3a1f'), foot: rgb('#a7a496'),
};
const { strip: ST, rows: ROWS, wings: WINGS, houses: HOUSES, loggia: LG, recess: RC, annex: AN, vine: VI, round: RO, flat: FL, shop: SH, soffit: SOFFIT, back: BACK, foot: FOOT } = R3, TOP = SOFFIT + 0.08, STRING = 456.7, CORNICE = 466.78, RAD = Math.PI / 180;
const F = r3Frame(), on = (w) => ceSide(F, w), S = (u, c) => on([[u, c], [u + 1, c]])[0], N = (u) => on([[u, BACK], [u - 1, BACK]])[0]; // frames of a front: to the square, s to the east; to the avenue, s to the west
const FIELD = [K.nine, K.nine, K.five, K.three], CROWN = [K.nine, K.nine, K.crown, K.three], LOW = [K.nine, K.nine, K.five, K.low], AVENUE = [K.flat, K.round, K.flat, K.round];
const MID = [R3.pairs.flat[1] + R3.pairs.flat[3][0], R3.pairs.round[1] + R3.pairs.round[3][0], R3.pairs.flat[1], R3.pairs.round[1]], W0 = WINGS[6]; // middle axes along the avenue; the wing that is drawn for all

// ---- small parts
const W = (col, c = 0) => ({ pat: PAINTED, col, bar: K.white, reveal: col, c }), FINE = (u, y) => [0.75, y * 5]; // slats every 4.4 cm
/** A white window with one or two leaves. */
const pane = (u, w, [y0, y1], n = 2, o = {}) => ({ u, w, y0, y1, cols: n, rows: 1, mid: 0.075, edge: 0.065, head: true, depth: ST.deep, trim: false, sill: false, ...o });
/** The thin bar across a window, in a wall c m out. */
const transom = (ctx, Q, o, c = 0, drop = ST.transom) => { const y = o.y1 - drop, d = c - o.depth; paint(ctx, Q, o.u - o.w / 2 + 0.06, o.u + o.w / 2 - 0.06, y - 0.014, y + 0.014, d, d + 0.042, K.white); };
/** Low guard of wrought iron in an opening (drawn by the material, ironwork.js). */
function guard({ B }, Q, o, c, h = ST.guard) {
  const was = B.uvp, k = (2 * GUARD.half) / o.w, v = GUARD.height / h, y = o.y0 + 0.02, a = o.u - o.w / 2, b = o.u + o.w / 2; B.F = Q; B.use('bars'); B.pat = GUARD.kind; B.uvp = (p) => { const q = Q.inv(p); return [(q[0] - o.u) * k, (q[1] - y) * v]; };
  B.quad(Q(a, y, c), Q(b, y, c), Q(b, y + h, c), Q(a, y + h, c), K.iron); B.uvp = was; B.pat = 0;
}
const dress = (ctx, Q, O, c = 0, across = true) => { for (const o of O) { if (across) transom(ctx, Q, o, c); guard(ctx, Q, o, c - 0.05); } };
/** Railing along a line, its top h over y. */
function rail(ctx, Q, line, y, h, col = K.iron) {
  sweep(ctx, Q, line, ctx.near ? [[0.025, y + h - 0.045], [0.025, y + h], [-0.025, y + h], [-0.025, y + h - 0.045]] : [[0, y + 0.1], [0, y + h]], ctx.near ? col : mix(col, K.slab, 0.45), { mat: 'paint' }); if (!ctx.near) return;
  bars(ctx, Q, line, y + 0.08, y + h - 0.03, col); sweep(ctx, Q, line, [[0.015, y + 0.06], [0.015, y + 0.095]], col, { mat: 'paint' });
}
/** A blind let down in an opening, from its head to the height y. */
const blind = (ctx, Q, o, c, y, col = K.blind) => face(ctx, Q, o.u - o.w / 2, o.u + o.w / 2, y, o.y1, c - 0.1, col, LOUVRE, FINE);
/** Face across the row at u: outline [[c, y], …]; e = 1 seen from the east, -1 from the west. */
function cap({ B }, u, e, P, col) { B.F = F; B.use('stone'); B.pat = PAINTED; const I = earcut(P.flat()), at = (i) => F(u, P[i][1], P[i][0]); for (let i = 0; i < I.length; i += 3) B.otri(at(I[i]), at(I[i + 1]), at(I[i + 2]), col, F.dir(e, 0, 0)); B.pat = 0; }
/** Slopes from u0 to u1 over a line [[c, y], …] that goes from the square to the avenue. */
function slopes({ B }, u0, u1, P, col) { B.F = F; B.use('stone'); B.pat = PAINTED; for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]]; B.oquad(F(u0, p[1], p[0]), F(u1, p[1], p[0]), F(u1, q[1], q[0]), F(u0, q[1], q[0]), typeof col === 'function' ? col(p, q) : col, F.dir(0, p[0] - q[0], q[1] - p[1])); } B.pat = 0; }
const shift = (P, d) => P.map(([a, y]) => [a, y + d]);

// ---- the square: wings
const triple = (row) => R3.triple.map(([s, w, n]) => pane(s, w, row, n));
/** What the strip of every wing has from the second floor on. */
function upper(ctx) {
  const Q = S(W0[0], W0[1]), c = ST.out, rows = ROWS.slice(2), O = rows.flatMap(triple), [a, b, t, out] = ST.sill, [p0, p1, h1, h0] = ST.panel;
  wall(ctx, Q, -ST.half, ST.half, ST.cut, TOP, W(K.stone, c), O); if (!ctx.near) return;
  plate(ctx, Q, -ST.half, ST.half, ST.cut, TOP, 0, c, K.stone, 'lr'); dress(ctx, Q, O, c);
  rows.forEach(([y], k) => { plate(ctx, Q, a, b, y - t, y, c, c + out, K.trim); if (k < 2) outline(ctx, Q, p0, p1, y - h1, y - h0, 0.022, c, K.line); });
  const [m, h, P] = R3.console, [half, y0, y1, d] = R3.double; for (const e of [-1, 1]) prism(ctx, Q, e * m - h, e * m + h, P, K.trim); for (const [p, q, v0, v1, w] of R3.blocks) plate(ctx, Q, p, q, v0, v1, c, w, K.trim, 'flrd');
  plate(ctx, Q, -half, half, y0, y1, c, c + d, K.trim, 'ftd'); for (const s of [-0.65, 0.65]) for (const y of [465.48, 465.6]) plate(ctx, Q, s - 0.12, s + 0.12, y, y + 0.05, c, c + 0.025, K.trim, 'ftd');
}
/** Garden floor in a band of ochre and first floor. */
function lower(ctx) {
  const { near } = ctx, Q = S(W0[0], W0[1]), c = ST.out, [h, y0, y1] = ST.band, G = triple(ROWS[0]), O = triple(ROWS[1]), [a, b, t, out] = ST.sill, y = ROWS[1][0];
  wall(ctx, Q, -h, h, y0, y1, W(K.band), G); wall(ctx, Q, -ST.half, ST.half, STRING, ST.cut, W(K.stone, c), O); if (!near) return;
  plate(ctx, Q, -ST.half, ST.half, STRING, ST.cut, 0, c, K.stone, 'lr'); dress(ctx, Q, O, c); plate(ctx, Q, a, b, y - t, y, c, c + out, K.trim); for (const [p, q] of [[ST.panel[0], -0.03], [0.03, ST.panel[1]]]) outline(ctx, Q, p, q, 456.92, y - t - 0.05, 0.022, c, K.line);
  for (const o of G) { const p = o.u - o.w / 2, q = o.u + o.w / 2; bars(ctx, Q, [[p, -0.06], [q, -0.06]], o.y0, o.y1); for (const v of [453.75, 454.3, 454.85]) paint(ctx, Q, p, q, v - 0.012, v + 0.012, -0.075, -0.055, K.iron); }
}
/** The plain fields beside the strips; a few blinds, different on every wing. */
function fields(ctx) {
  const { near } = ctx, [w, y0, y1] = ST.band;
  for (const [i, [m, c, a, b, h]] of WINGS.entries()) {
    const Q = S(m, c), d = HOUSES[h].d, last = i === 7, put = (p, q, v0, v1, col) => face(ctx, Q, p, q, v0, v1, 0, col, PAINTED);
    for (const [v0, v1, col] of [[last ? AN.y[1] - 0.25 : STRING + d, CORNICE + d, FIELD[h]], [CORNICE + d, TOP + d, CROWN[h]]]) if (near) { put(a - m, -ST.half, v0, v1, col); put(ST.half, b - m, v0, v1, col); } else put(a - m, b - m, v0, v1, col);
    if (last) { put(84.55 - m, b - m, 446.5, AN.y[1] - 0.25, FIELD[h]); continue; }
    put(a - m, -w, FOOT, STRING + d, LOW[h]); put(w, b - m, FOOT, STRING + d, LOW[h]); put(-w, w, FOOT, y0 + d, LOW[h]); put(-w, w, y1 + d, STRING + d, LOW[h]); if (!near) continue;
    for (const k of [1, 2, 3, 4]) for (const [j, o] of triple(ROWS[k]).entries()) { const r = hash(i * 7 + 3, k * 5 + (k === 1 ? 0 : j), 11); if (r < (k === 1 ? 0.45 : 0.16)) blind(ctx, Q, { ...o, y1: o.y1 + d }, ST.out, o.y0 + d + 0.85 + 0.75 * hash(i + 2, k * 3 + (k === 1 ? 0 : j), 5)); }
  }
}
/** First floor of number 3's east wing, over the terrace: a door to it on the left. */
function terraceDoor(ctx) {
  const [m, c] = WINGS[7], Q = S(m, c), out = ST.out, [a, b, y0, y1] = R3.terraceDoor, [D, ...O] = triple([457.4, 459.4]), door = { ...D, y0: y0 + 0.012 }, foot = AN.y[1] - 0.25; wall(ctx, Q, -ST.half, ST.half, foot, ST.cut, W(K.stone, out), [door, ...O]); if (!ctx.near) return;
  plate(ctx, Q, -ST.half, ST.half, foot, ST.cut, 0, out, K.stone, 'lr'); dress(ctx, Q, O, out); transom(ctx, Q, door, out); paint(ctx, Q, a - m + 0.06, b - m - 0.06, y0 + 0.05, y1, out - ST.deep, out - ST.deep + 0.045, K.white, 'ft');
  plate(ctx, Q, -0.775, 1.625, 457.24, 457.36, out, out + 0.1, K.trim); for (const [p, q] of [[-0.7, 0.4], [0.5, 1.5]]) outline(ctx, Q, p, q, 456.3, 457.1, 0.022, out, K.line);
}

// ---- the square: loggias between the wings, drawn for number 9
const L0 = WINGS[0][3] - LG.u[0], D0 = HOUSES[0].d; // west wall of number 9
function loggia(ctx) {
  const { near } = ctx, at = (d) => S(L0, LG.front[0] - d), [a, b] = LG.u, Q = at(0), tops = LG.tops.map((y) => y + D0), last = tops.at(-1), sash = (y) => LG.halves.flatMap(([h]) => { const [m, w] = LG.door, [n, v, y0, y1] = LG.window, one = [m - w / 2, n + v / 2]; return near ? [pane(h + m, w, [y + 0.04, y + LG.door[2]], 1, { depth: 0.12 }), pane(h + n, v, [y + y0, y + y1], 2, { depth: 0.12 })] : [pane(h + (one[0] + one[1]) / 2, one[1] - one[0], [y + 0.5, y + y1])]; }); // (far away door and window are one)
  wall(ctx, at(LG.deep), a, b, tops[0], last - LG.thick, W(K.ochre), tops.slice(0, -1).flatMap(sash)); wall(ctx, at(LG.attic), a, b, last, LG.eaves + D0, W(K.ochre), sash(last));
  for (const [k, y] of tops.entries()) {
    plate(ctx, Q, a - 0.02, b + 0.02, y - LG.thick, y, -LG.deep, 0, K.slab, near ? 'flrt' : 'ft'); level(ctx, Q, [[a, -LG.deep], [a, 0], [b, 0], [b, -LG.deep]], y - LG.thick, K.under, { up: -1 }); rail(ctx, Q, [[a, -0.05], [b, -0.05]], y, LG.rail);
    if (near && k) for (const [p, q] of LG.halves) plate(ctx, Q, p + 0.06, q - 0.06, y - LG.thick - LG.roll, y - LG.thick - 0.01, -0.24, -0.09, K.awning, 'flrd');
  }
}
/** The wall between its halves in numbers 9 and 5. */
const between = (ctx) => plate(ctx, S(L0, LG.front[0]), LG.halves[0][1], LG.halves[1][0], LG.tops[0] + D0, LG.tops.at(-1) - LG.thick + D0, -LG.deep, -0.2, K.ochre, 'flr');
/** What differs from house to house: walls under the loggias, sides of the wings, cloth on the railings, awnings let down. */
function around(ctx) {
  const { near } = ctx, half = (i, h) => LG.halves[h].map((s) => s + WINGS[2 * i][3] - LG.u[0]), tone = { grey: K.cloth, green: K.green, dark: K.dark };
  for (let i = 0; i < 3; i++) {
    const [w, e] = [WINGS[2 * i], WINGS[2 * i + 1]], [a, b] = [w[3], e[2]], c = LG.front[i], back = c - LG.deep, d = HOUSES[i].d, Q = S(0, 0), low = LG.tops[0] - LG.thick + d, side = mix(FIELD[i], K.ochre, 0.35);
    plate(ctx, Q, a - 0.02, b + 0.02, FOOT, low, back, c - 0.05, LOW[i], 'flr'); for (const [p, q] of [[[a, w[1]], [a, back]], [[b, back], [b, e[1]]]]) { const [R, l] = on([p, q]); face(ctx, R, 0, l, FOOT, SOFFIT + d, 0, side, PAINTED); }
  }
  if (!near) return;
  for (const [i, k, h, col] of LG.cloth) { const [p, q] = half(i, h), y = LG.tops[k] + HOUSES[i].d; paint(ctx, S(0, LG.front[i]), p + 0.04, q - 0.04, y + 0.12, y + 0.88, -0.045, -0.032, tone[col], 'fb'); }
  const drop = (p, q, [c0, y0], [c1, y1], col = K.awning) => { for (const up of [1, -1]) sheet(ctx, F, [[p, y0 - (up < 0 ? 0.012 : 0), c0], [q, y0 - (up < 0 ? 0.012 : 0), c0], [q, y1 - (up < 0 ? 0.012 : 0), c1], [p, y1 - (up < 0 ? 0.012 : 0), c1]], col, { mat: 'paint', up }); paint(ctx, S(0, c1), p, q, y1 - 0.16, y1, 0, 0.01, col, 'fb'); };
  for (const [i, k, h, out, fall] of LG.down) { const [p, q] = half(i, h), y = LG.tops[k] - LG.thick + HOUSES[i].d; drop(p + 0.05, q - 0.05, [LG.front[i] - 0.12, y - 0.04], [LG.front[i] + out, y - fall], k > 3 ? K.cream : K.awning); } const [i, p, q, [e, g]] = LG.over, u = WINGS[2 * i][3] - LG.u[0]; drop(u + p, u + q, e, g, K.cream);
}

// ---- the square: string courses and cornices, number 3's recess, walls that close the row
function courses(ctx) {
  const { near } = ctx, A = R3.apart, few = (P) => { const o = Math.max(...P.map((p) => p[0])), out = P.filter((p) => p[0] === o); return [[0, P[0][1]], out[0], out.at(-1), ...(P === R3.string ? [] : [[0, P.at(-1)[1]]])]; }, run = (P, prof, d) => sweep(ctx, F, P, shift(near ? prof : few(prof), d), K.trim, { caps: near ? 'lr' : '' });
  for (const [i, [, c, a, b, h]] of WINGS.slice(0, 6).entries()) for (const prof of [R3.string, R3.cornice]) run(i % 2 ? [[a, c], [b - A, c]] : [[a + A, c], [b, c]], prof, HOUSES[h].d);
  const [, p, q, r, s] = R3.plan, start = [R3.plan[0][0] + A, 0]; run([start, p, q, [73.35, q[1]]], R3.string, 0); run([start, p, q, [RC.hood[0], q[1]]], R3.cornice, 0); run([[RC.hood[1], r[1]], r, s, [84.48, s[1]]], R3.cornice, 0);
}
function recess(ctx) {
  const { near } = ctx, [p, q] = [R3.plan[2], R3.plan[3]], [Q, L] = on([p, q]), at = (u) => u - p[0], column = ([a, b, rows]) => rows.map((r) => pane(at((a + b) / 2), b - a, r)), shut = (o, leaf) => ({ ...o, kind: near ? 'dark' : 'door', leaf, depth: 0.14 }), A = column(RC.left), C = column(RC.right), T = column(RC.stairs); A[0] = shut(A[0], K.slats); C[0] = shut(C[0], K.grey);
  wall(ctx, Q, 0, L, FOOT, TOP, W(K.recess), [...A, ...C, ...T]); for (const [a, b, y0, col, v0] of [[R3.plan[1], p, FOOT, LOW[3], STRING], [q, R3.plan[4], FOOT, FIELD[3], STRING]]) { const [R, l] = on([a, b]); face(ctx, R, 0, l, y0, v0, 0, col, PAINTED); face(ctx, R, 0, l, v0, TOP, 0, FIELD[3], PAINTED); } if (!near) return;
  const flat = (a, b, y0, y1, c, col) => face(ctx, Q, a, b, y0, y1, c, col, PAINTED), round = (o, side, more, col) => { const [a, b] = [o.u - o.w / 2, o.u + o.w / 2], c = 0.012; flat(a - side, b + side, o.y1, o.y1 + more, c, col); flat(a - side, b + side, o.y0 - more, o.y0, c, col); flat(a - side, a, o.y0, o.y1, c, col); flat(b, b + side, o.y0, o.y1, c, col); };
  for (const o of [...A.slice(1), ...C]) round(o, RC.band[0], RC.band[1], K.frame); round(A[0], 0.13, 0.13, K.band); for (const o of [A[1], A[2], A[4], ...C.slice(1), ...T]) transom(ctx, Q, o); for (const o of [...A.slice(1), ...C.slice(1), ...T]) guard(ctx, Q, o, -0.05);
  face(ctx, Q, A[0].u - A[0].w / 2, A[0].u + A[0].w / 2, A[0].y0, A[0].y1, -0.08, K.slats, LOUVRE, FINE); face(ctx, Q, C[0].u - C[0].w / 2, C[0].u + C[0].w / 2, C[0].y0, C[0].y1, -0.08, K.grey, PAINTED); blind(ctx, Q, A[2], 0, 461.55);
  // the stairs: a field of stone with raised edges, slabs, panels, hoods
  const [f0, f1] = RC.field.map(at), [s0, s1, t] = [at(RC.slab[0]), at(RC.slab[1]), RC.slab[2]], [n0, n1, h1, h0] = [at(RC.panel[0]), at(RC.panel[1]), RC.panel[2], RC.panel[3]]; for (const u of [f0, f1 - 0.06]) plate(ctx, Q, u, u + 0.06, RC.low[3], 466.5, 0, 0.025, K.frame, 'flr');
  for (const [k, o] of T.entries()) { plate(ctx, Q, s0, s1, o.y0 - t, o.y0, 0, 0.09, K.trim); if (k > 1) outline(ctx, Q, n0, n1, o.y0 - h1, o.y0 - h0, 0.022, 0, K.line); }
  for (const [a, b, y0, y1] of [RC.hood, RC.low]) prism(ctx, Q, at(a), at(b), [[0, y0 - 0.1], [0.07, y0 - 0.08], [0.09, y0], [0.2, y0 + 0.06], [0.2, y1], [0, y1 + 0.02]], K.trim); for (const [a, b] of RC.jambs) plate(ctx, Q, at(a), at(b), 466.5, RC.hood[2], 0, 0.1, K.trim, 'flrd');
}
function ends(ctx) {
  const put = (a, b, y0, y1, col) => { const [Q, l] = on([a, b]); face(ctx, Q, 0, l, y0, y1, 0, col, PAINTED); }, [first] = HOUSES, w = first.u[0]; put(R3.plan[5], R3.plan[6], 446.5, TOP, K.gable);
  // the west end: the wall to number 11, whose old fronts stand a little before (square) and behind (avenue) those of number 9; steps between the wings of two houses
  put([w, -15.6], [w, WINGS[0][1]], FOOT, SOFFIT + first.d, K.render); put([w - 0.012, -0.15], [w - 0.012, WINGS[0][1]], FOOT, 474.4, K.old); put([w, BACK], [w, -15.6], FOOT, SOFFIT + first.d, AVENUE[0]);
  put([29.8, WINGS[1][1]], [29.8, WINGS[2][1]], FOOT, SOFFIT + HOUSES[1].d, FIELD[1]); put([47.4, WINGS[3][1]], [47.4, WINGS[4][1]], FOOT, SOFFIT + HOUSES[1].d, FIELD[1]);
  // under the roof of the higher house the walls of the lower one go on up to it
  for (let i = 1; i < 4; i++) { const h = HOUSES[i], a = h.u[0], b = HOUSES[i - 1].to, y0 = TOP + h.d, y1 = TOP + HOUSES[i - 1].d; put([a, WINGS[2 * i][1]], [b, WINGS[2 * i][1]], y0, y1, CROWN[i]); put([b, BACK], [a, BACK], y0, y1, AVENUE[i]); }
  if (ctx.near) for (const [u, c] of R3.pipes) rod(ctx, F, [u, FOOT, c], [u, SOFFIT + (u < 30 ? HOUSES[1].d : u < 48 ? HOUSES[2].d : 0), c], 0.045, K.metal);
}

// ---- the avenue from the first floor on: once with bays (numbers 3 and 7), once flat (5 and 9)
const AX = R3.axes, INNER = AX.slice(1, 4), OUTER = [AX[0], AX[4]], [BH, BF, BO] = RO.bay;
/** The rounded side of a bay, from the wall to its flat front: [m from its middle, m out]. */
const turn = (near) => (near ? [0, 30, 60, 90] : [0, 45, 90]).map((w) => [BF + (BH - BF) * Math.cos(w * RAD), BO * Math.sin(w * RAD)]);
/** From one end of the front to the other round both bays; straight: along the balcony between them. */
const along = (near, straight) => { const T = turn(near), bay = (m) => [...T.map(([s, d]) => [m - s, d]), ...T.toReversed().map(([s, d]) => [m + s, d])], n = T.length; return [[-R3.half, 0], ...(straight ? [...bay(AX[0]).slice(0, n), ...bay(AX[4]).slice(n)] : [...bay(AX[0]), ...bay(AX[4])]), [R3.half, 0]]; };
/** Stone slab under a window. */
const sill = (ctx, Q, o, c = 0) => plate(ctx, Q, o.u - o.w / 2 - 0.1, o.u + o.w / 2 + 0.1, o.y0 - 0.12, o.y0, c, c + 0.1, K.trim);
function rounded(ctx) {
  const { near, B } = ctx, Q = N(MID[3]), H = R3.half, w = RO.w, col = K.round, T = turn(near), P0 = 459.88, first = AX.map((s) => pane(s, w, ROWS[1])), mid = INNER.flatMap((s) => [pane(s, w, ROWS[2]), pane(s, w, ROWS[3])]), doors = INNER.map((s) => pane(s, w, [RO.door, ROWS[4][1]])), inner = AX[4] - BH;
  wall(ctx, Q, -H, H, SH.band, P0, W(col), first); wall(ctx, Q, -inner, inner, P0, TOP, W(col), [...mid, ...doors]); for (const e of [-1, 1]) face(ctx, Q, ...(e < 0 ? [-H, AX[0] - BH] : [AX[4] + BH, H]), P0, TOP, 0, col, PAINTED);
  const [gh, gs, gt, gd] = RO.gable, arc = (h, y, s) => { const [a, ...O] = archOutline(s - h, s + h, SOFFIT, gs, near ? 8 : 4, y - gs); return [...O, a]; }; // from its right foot over the crown to the left one
  for (const m of OUTER) {
    const O = ROWS.slice(2).map((r) => pane(m, w, r)); wall(ctx, Q, m - BF, m + BF, P0, TOP, W(col, BO), O); for (const L of [T.map(([s, d]) => [m - s, d]), T.toReversed().map(([s, d]) => [m + s, d])]) sweep(ctx, Q, L, [[0, P0], [0, TOP]], col);
    // round gable: its face, a barrel of sheet that runs back into the mansard, the rim in front
    const outer = arc(gh, gt, m), inside = arc(gh - 0.08, gt - 0.08, m), up = (p, q) => Q.dir(q[1] - p[1], p[0] - q[0], 0); level(ctx, Q, [[m - gh, 0], [m - gh, BO], [m + gh, BO], [m + gh, 0]], SOFFIT, K.soffit, { up: -1 });
    B.F = Q; B.use('stone'); B.pat = PAINTED; planeFan(B, Q, inside, BO, col); for (let i = 0; i + 1 < outer.length; i++) { const [p, q, a, b] = [outer[i], outer[i + 1], inside[i], inside[i + 1]], n = up(p, q); B.oquad(Q(p[0], p[1], gd), Q(q[0], q[1], gd), Q(q[0], q[1], -0.75), Q(p[0], p[1], -0.75), K.sheet, n); B.oquad(Q(a[0], a[1], gd), Q(b[0], b[1], gd), Q(q[0], q[1], gd), Q(p[0], p[1], gd), K.coping, Q.dir(0, 0, 1)); if (near) B.oquad(Q(a[0], a[1], gd), Q(b[0], b[1], gd), Q(b[0], b[1], BO), Q(a[0], a[1], BO), K.coping, n.map((v) => -v)); } B.pat = 0;
    sweep(ctx, Q, [...T.map(([s, d]) => [m - s, d]), ...T.toReversed().map(([s, d]) => [m + s, d])], near ? RO.base : [RO.base[0], RO.base[3], RO.base[4]], K.trim); if (near) { dress(ctx, Q, O, BO); for (const o of O.slice(0, 2)) sill(ctx, Q, o, BO); }
  }
  // cornice round the bays and along the balcony between them; its floor, its railing
  const slab = [[-inner, 0], [AX[0] + BF, BO], [AX[4] - BF, BO], [inner, 0]], K0 = RO.cornice; sweep(ctx, Q, along(near, true), near ? K0 : [K0[0], K0[3], K0[4]], K.trim); level(ctx, Q, slab, ROWS[4][0] - 0.5, K.slab); level(ctx, Q, slab, RO.slab, K.under, { up: -1 });
  B.F = Q; B.use('stone'); B.pat = PAINTED; B.oquad(Q(AX[0] + BF, K0[0][1], BO), Q(AX[4] - BF, K0[0][1], BO), Q(AX[4] - BF, RO.slab, BO), Q(AX[0] + BF, RO.slab, BO), K.trim, Q.dir(0, 0, -1)); B.pat = 0; rail(ctx, Q, [[-6, BO - 0.05], [6, BO - 0.05]], ROWS[4][0] - 0.5, RO.rail, K.bars);
  plate(ctx, Q, -H, H, RO.ledge[0], RO.ledge[1], 0, RO.ledge[2], K.trim, near ? 'flrtd' : 'fd'); plate(ctx, Q, -inner, inner, RO.ledge2[0], RO.ledge2[1], 0, RO.ledge2[2], K.trim, near ? 'ftd' : 'f');
  for (const s of INNER) { const [y0, y1, out] = RO.hood; if (near) prism(ctx, Q, s - 0.82, s + 0.82, [[0, y0 - 0.05], [out * 0.45, y0 - 0.02], [out * 0.6, y0 + 0.05], [out, y0 + 0.07], [out, y1], [0, y1 + 0.03]], K.trim); else plate(ctx, Q, s - 0.82, s + 0.82, y0, y1, 0, out, K.trim, 'fd'); }
  if (!near) return; sweep(ctx, Q, along(true, false), RO.line, K.trim); dress(ctx, Q, mid); for (const o of [...first, ...doors]) transom(ctx, Q, o); for (const o of mid.filter((o) => o.y0 > 463)) sill(ctx, Q, o);
}
function straight(ctx) {
  const { near } = ctx, Q = N(MID[2]), H = R3.half, d = HOUSES[2].d, w = FL.w, col = K.flat, [h, out, t, up] = FL.balcony, top = FL.top + d, row = (k) => ROWS[k].map((y) => y + d), wide = (s, r) => pane(s, w, r), first = AX.map((s) => wide(s, row(1))), over = [3, 4].flatMap((k) => AX.map((s) => wide(s, row(k)))), beside2 = OUTER.map((s) => wide(s, row(2))), doors = INNER.map((s) => wide(s, [top + 0.05, row(2)[1]]));
  wall(ctx, Q, -H, H, SH.band + d, TOP + d, W(col), [...first, ...beside2, ...doors, ...over]);
  const strip = ([y0, y1, o]) => plate(ctx, Q, -H, H, y0 + d, y1 + d, 0, o, K.trim, near ? 'flrtd' : 'fd'); strip(FL.string); strip(FL.ledge); if (near) { const [y0, y1, o] = FL.cornice; prism(ctx, Q, -H, H, shift([[0, y0 - 0.04], [0.1, y0], [0.16, y0 + 0.1], [o - 0.06, y0 + 0.2], [o, y0 + 0.24], [o, y1], [0, y1 + 0.03]], d), K.trim); strip(FL.line); } else strip(FL.cornice);
  plate(ctx, Q, -h, h, top - t, top, 0, out, K.slab, 'flrt'); level(ctx, Q, [[-h, 0], [-h, out], [h, out], [h, 0]], top - t, K.under, { up: -1 }); rail(ctx, Q, [[-h + 0.04, 0], [-h + 0.04, out - 0.05], [h - 0.04, out - 0.05], [h - 0.04, 0]], top, up, K.bars); if (!near) return;
  for (const s of [-4.75, -1.75, 1.75, 4.75]) prism(ctx, Q, s - 0.11, s + 0.11, [[0, top - t - 0.5], [0.1, top - t - 0.46], [0.18, top - t - 0.25], [0.5, top - t - 0.08], [0.5, top - t], [0, top - t]], K.trim); dress(ctx, Q, [...beside2, ...over]); for (const o of [...first, ...doors]) transom(ctx, Q, o); for (const o of [...first, ...beside2]) sill(ctx, Q, o);
}
/** Ground floor along the avenue: shops between piers, the house door in one axis; what is left of the front beside the equal parts. */
function shops(ctx) {
  const { near } = ctx;
  for (const [i, h] of HOUSES.entries()) {
    const Q = N(MID[i]), u1 = i < 3 ? h.u[1] : R3.plan[6][0], [a, b] = [MID[i] - u1, MID[i] - h.u[0]], y1 = SH.band + h.d, head = SH.head + h.d, street = (s) => r3Street(MID[i] - s), col = AVENUE[i], O = AX.map((u, k) => (k === R3.doors[i] ? { u: -u, w: 1.5, y0: street(-u) + 0.02, y1: head, kind: 'door', leaf: K.door, bar: K.door, panes: 1, depth: 0.35, trim: false, sill: false } : { u: -u, w: SH.w, y0: street(-u) + SH.sill, y1: head, cols: 2, rows: 1, mid: 0.04, edge: 0.07, head: true, depth: SH.deep, bar: K.shop, drape: 0, trim: false, sill: false }));
    wall(ctx, Q, a, b, FOOT, y1, W(col), O); for (const [p, q] of [[a, -R3.half], [R3.half, b]]) face(ctx, Q, p, q, y1, TOP + h.d, 0, col, PAINTED); if (!near) continue;
    for (const o of O) if (o.kind === 'door') paint(ctx, Q, o.u - o.w / 2, o.u + o.w / 2, o.y0 + 2.35, o.y0 + 2.45, -0.35, -0.27, K.door, 'fd'); else { plate(ctx, Q, o.u - o.w / 2 - 0.05, o.u + o.w / 2 + 0.05, o.y0 - 0.06, o.y0, 0, 0.05, K.foot); paint(ctx, Q, o.u - o.w / 2, o.u + o.w / 2, head - 0.62, head - 0.56, -SH.deep, -SH.deep + 0.055, K.shop, 'f'); }
  }
  if (near) for (const [, u0, u1, out, y0, y1, tint] of R3.awnings) { const Q = N(0), c = 0.02; for (const up of [1, -1]) sheet(ctx, Q, [[-u1, y0 - (up < 0 ? 0.012 : 0), c], [-u0, y0 - (up < 0 ? 0.012 : 0), c], [-u0, y1 - (up < 0 ? 0.012 : 0), out], [-u1, y1 - (up < 0 ? 0.012 : 0), out]], K[tint], { mat: 'paint', up }); paint(ctx, Q, -u1, -u0, y1 - 0.18, y1, out, out + 0.01, K[tint], 'fb'); }
}

// ---- roofs
const EAVE = R3.eave, RIM = EAVE[0][0], bays = (i) => (i % 2 ? AX.filter((s) => Math.abs(s) > 6).map((s) => [MID[i] + s - RO.gable[0], MID[i] + s + RO.gable[0]]) : []);
/** What the gables over the bays leave of [u0, u1]. */
const gaps = (i, u0, u1) => { const E = [u0, ...bays(i).flat(), u1]; return Array.from({ length: E.length / 2 }, (_, k) => [E[2 * k], E[2 * k + 1]]); };
/** The underside of the eaves, from the wall c out to the edge of the apron P: it bends down where the sheet lies lower than the soffit. */
const under = (P, c, y) => (P[0][1] - 0.06 >= y ? [[c, y], [P[0][0], y]] : [[c, y], [P[1][0] - 0.1, y], [P[0][0], P[0][1] - 0.06]]);
/** Eaves over the avenue from u0 to u1: apron, edge, underside. */
function eaves(ctx, i, u0, u1, d) { const E = shift(EAVE, d); for (const [a, b] of gaps(i, u0, u1)) { slopes(ctx, a, b, [...E].reverse(), K.apron); slopes(ctx, a, b, [E[0], [RIM, SOFFIT + d]], K.apron); level(ctx, F, [[a, BACK], [b, BACK], [b, RIM], [a, RIM]], SOFFIT + d, K.soffit, { up: -1 }); } }
/** A strip of pale sheet over the end of a roof. */
function coping({ B }, u0, u1, P, t = 0.08) { const T = beside(P, -t); B.F = F; B.use('stone'); B.pat = PAINTED; for (let i = 0; i + 1 < P.length; i++) { const [p, q, a, b] = [P[i], P[i + 1], T[i], T[i + 1]]; B.oquad(F(u0, a[1], a[0]), F(u1, a[1], a[0]), F(u1, b[1], b[0]), F(u0, b[1], b[0]), K.coping, F.dir(0, p[0] - q[0], q[1] - p[1])); for (const [u, e] of [[u0, -1], [u1, 1]]) B.oquad(F(u, a[1], a[0]), F(u, b[1], b[0]), F(u, q[1], q[0]), F(u, p[1], p[0]), K.coping, F.dir(e, 0, 0)); } B.pat = 0; }
function roofs(ctx) {
  const { B } = ctx;
  const tone = (p, q) => (Math.abs(q[1] - p[1]) > 1.5 * Math.abs(q[0] - p[0]) ? K.sheet : p[0] > -0.75 ? K.apron : K.top);
  for (const [i, h] of HOUSES.slice(0, 3).entries()) {
    const [w, e] = [WINGS[2 * i], WINGS[2 * i + 1]], [a, b] = [w[3], e[2]], [u0, u1] = [h.u[0], h.to], y = SOFFIT + h.d, foot = [EAVE[2][0], EAVE[2][1] + h.d], back = [...h.flat, foot], eave = LG.eaves + h.d, m = h.middle[0];
    // the roof between the wings runs on behind their fronts and bends up to that of the wing beside the wall between two houses
    const n = h.wing.length, edge = h.wing[n - 3], few = (L) => (ctx.near ? L : [L[0], L.at(-1)]), over = few(h.wing.slice(n - 3)), [m0, m1] = h.middle, inner = few([[edge[0], m0[1] + ((m1[1] - m0[1]) * (edge[0] - m0[0])) / (m1[0] - m0[0])], ...h.middle.slice(1)]), [far_, close] = R3.valley;
    for (const [p, q, e] of [[u0, a, 1], [b, u1, -1]]) { const w = e > 0 ? q : p, v0 = w - e * far_, v1 = w - e * close; slopes(ctx, p, q, h.wing.slice(0, n - 2), tone); slopes(ctx, ...(e > 0 ? [p, v0] : [v0, q]), over, K.top); slopes(ctx, Math.min(v1, w), Math.max(v1, w), inner, K.top); B.F = F; B.use('stone'); B.pat = PAINTED; for (let k = 0; k + 1 < over.length; k++) B.oquad(F(v0, over[k][1], over[k][0]), F(v1, inner[k][1], inner[k][0]), F(v1, inner[k + 1][1], inner[k + 1][0]), F(v0, over[k + 1][1], over[k + 1][0]), K.top, [0, 1, 0]); B.pat = 0; }
    slopes(ctx, a, b, few(h.middle), K.top); slopes(ctx, u0, u1, back, tone); eaves(ctx, i, u0, u1, h.d);
    for (const [p, q, c] of [[u0, a, w[1]], [b, u1, e[1]]]) { const U = under(h.wing, c, y); for (let k = 0; k + 1 < U.length; k++) sheet(ctx, F, [[p, U[k][1], U[k][0]], [q, U[k][1], U[k][0]], [q, U[k + 1][1], U[k + 1][0]], [p, U[k + 1][1], U[k + 1][0]]], K.soffit, { up: -1 }); slopes(ctx, p, q, [U.at(-1), h.wing[0]], K.apron); }
    level(ctx, F, [[a, LG.front[i] - LG.attic], [a, m[0]], [b, m[0]], [b, LG.front[i] - LG.attic]], eave, K.soffit, { up: -1 }); slopes(ctx, a, b, [[m[0], eave], m], K.coping);
    // the ends: over the neighbours, and where the roof of a wing stands over that of the loggias
    const front = (c) => [...under(h.wing, c, y).slice(1), ...h.wing], whole = (c) => [...front(c), ...back.slice(1), ...[...EAVE.slice(0, 2)].reverse().map(([p, v]) => [p, v + h.d]), [RIM, y]]; cap(ctx, u0, -1, whole(w[1]), K.render); cap(ctx, u1, 1, whole(e[1]), K.render);
    for (const [v, s, c] of [[a, 1, w[1]], [b, -1, e[1]]]) cap(ctx, v, s, [...front(c).slice(0, -2), [edge[0], y]], K.sheet);
    if (ctx.near) { const k = h.wing.findIndex((p, n) => n && tone(h.wing[n - 1], p) === K.sheet); coping(ctx, u1 - 0.32, u1, h.wing.slice(k - 1, k + 2)); coping(ctx, u1 - 0.32, u1, back.slice(-3)); }
  }
}
/** Roof of number 3: apron and mansard round its outline, to the square of brown tiles, elsewhere of sheet; pale metal over the hips. */
function roof3(ctx) {
  const { B, near } = ctx, [A, D, M, U] = [0, 1, 2, 3].map((k) => r3Line(k)), [y0, yb, y1, y2] = R3.levels, [R0, R1] = R3.ridge.map(([u, c, y]) => [u, y, c]), P = (p, y) => [p[0], y, p[1]], up = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return F.dir((a[1] - b[1]) / l, 0.4, (b[0] - a[0]) / l); }, w = A[0][0];
  for (let i = 0; i < 7; i++) {
    const want = up(A[i], A[i + 1]), l = Math.hypot(M[i + 1][0] - M[i][0], M[i + 1][1] - M[i][1]), t = [(M[i + 1][0] - M[i][0]) / l, (M[i + 1][1] - M[i][1]) / l], along = (p) => (p[0] - M[i][0]) * t[0] + (p[1] - M[i][1]) * t[1], tiles = i < 5; B.F = F; B.use('stone'); B.pat = PAINTED;
    if (i < 6) for (const [p, q, v0, v1] of [[A, D, y0, yb], [D, M, yb, y1]]) B.oquad(F(...P(p[i], v0)), F(...P(p[i + 1], v0)), F(...P(q[i + 1], v1)), F(...P(q[i], v1)), K.apron, want); const Q = [[M[i], y1, 0], [M[i + 1], y1, 0], [U[i + 1], y2, 1], [U[i], y2, 1]], h = Math.hypot(y2 - y1, 0.8), was = B.uvp;
    if (tiles) { B.pat = TILES; B.uvp = (p) => { const q = F.inv(p); return [along([q[0], q[2]]) + 40, ((q[1] - y1) / (y2 - y1)) * h]; }; } B.oquad(...Q.map(([p, y]) => F(...P(p, y))), tiles ? K.tile : K.sheet, want); B.uvp = was; B.pat = 0;
  }
  // the avenue: the apron stops at the gables over the bays; underside and edge all round
  for (const [a, b] of gaps(3, w, A[6][0])) { const e = b === A[6][0]; B.F = F; B.use('stone'); B.pat = PAINTED; for (const [p, q, v0, v1] of [[A, D, y0, yb], [D, M, yb, y1]]) B.oquad(F(a, v0, p[7][1]), F(e ? p[6][0] : b, v0, p[7][1]), F(e ? q[6][0] : b, v1, q[7][1]), F(a, v1, q[7][1]), K.apron, F.dir(0, 1, -0.4)); level(ctx, F, [[a, BACK], [e ? R3.plan[6][0] : b, BACK], [b, A[7][1]], [a, A[7][1]]], SOFFIT, K.soffit, { up: -1 }); slopes(ctx, a, b, [[A[7][1], y0], [A[7][1], SOFFIT]], K.apron); }
  const rim = A.slice(0, 7), plan = [[w, 0], ...R3.plan.slice(1, 7)]; level(ctx, F, [...plan, ...rim.toReversed()], SOFFIT, K.soffit, { up: -1 }); sweep(ctx, F, rim, [[0, SOFFIT], [0, y0]], K.apron);
  const E = U.map((p) => P(p, y2)); for (const L of [[R0, E[0], E[1], E[2], E[3], R1], [R1, E[3], E[4], E[5]], [R1, E[5], E[6]], [R1, E[6], E[7], R0]]) sheet(ctx, F, L, K.last);
  cap(ctx, w, -1, [[A[0][1], SOFFIT], [A[0][1], y0], [D[0][1], yb], [M[0][1], y1], [U[0][1], y2], [R0[2], R0[1]], [U[7][1], y2], [M[7][1], y1], [D[7][1], yb], [A[7][1], y0], [A[7][1], SOFFIT]], K.render); if (!near) return;
  for (const i of [1, 4, 5, 6]) ridge(ctx, F, P(M[i], y1), P(U[i], y2), K.hip, 0.06, 'paint', 0.09); for (const i of [2, 3]) ridge(ctx, F, P(M[i], y1 + 0.02), P(U[i], y2 + 0.02), K.hip, 0.03, 'paint', 0.08); sweep(ctx, F, U.slice(0, 6), [[0.035, y2 - 0.13], [0.05, y2 + 0.015], [-0.05, y2 + 0.03]], K.zinc);
}
/** A dormer in a slope seen along Q: from s0 to s1, its front d m out; it runs back into the roof. slate: front of the mansard's own sheet; hood, shut (blind down): white under a hood of zinc; round: zinc; raised, tall: higher than the roof behind. */
const SASH = { tall: [null, 1.75, 0.45], round: [null, 1.2, 0.35], slate: [0.25, null, 0.7], hood: [0.3, null, 0.55], shut: [0.3, null, 0.55] };
function dormer(ctx, Q, s0, s1, d, foot, top, kind, n, peak = null) {
  const { near, B } = ctx, m = (s0 + s1) / 2, hood = kind === 'hood' || kind === 'shut', free = kind === 'raised' || kind === 'tall', col = hood || kind === 'white' || kind === 'gable' ? K.white : free ? K.dormer : kind === 'round' ? K.zinc : kind === 'slate' ? K.sheet : K.coping, back = d - (free ? 0.75 : 1.35), e = 0.05, a = s0 + e, b = s1 - e, h = top - (hood ? 0.32 : 0.1), [up, below, over] = SASH[kind] ?? [null, 1.75, 0.32], put = (R, c, tint, want) => { B.F = Q; B.use('stone'); B.pat = PAINTED; B.oquad(...R.map((q) => Q(q[0], q[1], q[2] ?? c)), tint, want); B.pat = 0; };
  const sash = n ? [pane(m, kind === 'round' ? 0.62 : s1 - s0 - 0.36, [up === null ? Math.max(foot + (free || kind === 'round' ? 0.1 : 0.5), top - below) : foot + up, top - over], n < 2 ? 2 : n, { depth: 0.1, mid: 0.05, barW: 0.045, edge: 0.05, ...(kind === 'round' ? { arch: true, rise: 0.31, seg: 6, mid: 0.025 } : {}) })] : [];
  // a cover of sheet over an arc from s1 over the crown to s0, its front c m out
  const cover = (R, c, tint) => { for (let i = 0; i + 1 < R.length; i++) { const [p, q] = [R[i], R[i + 1]]; put([[p[0], p[1], c], [q[0], q[1], c], [q[0], q[1], back], [p[0], p[1], back]], c, tint, Q.dir(q[1] - p[1], p[0] - q[0], 0)); } };
  if (kind === 'round') {
    const T = archOutline(a, b, foot, h - 0.5, near ? 7 : 4, 0.5), R = archOutline(s0, s1, foot, top - 0.5, near ? 7 : 4, 0.5).slice(2), I = T.slice(2); wall(ctx, Q, a, b, foot, h, W(col, d), sash, T); cover(R, d + 0.1, K.zinc); for (const [s, g] of [[s0, -1], [s1, 1]]) put([[s, foot, d + 0.1], [s, top - 0.5, d + 0.1], [s, top - 0.5, back], [s, foot, back]], d, K.zinc, Q.dir(g, 0, 0)); if (!near) return;
    for (let i = 0; i + 1 < R.length; i++) { const [p, q] = [R[i], R[i + 1]]; put([I[i], I[i + 1], q, p], d + 0.1, K.zinc, Q.dir(0, 0, 1)); put([[...I[i], d + 0.1], [...I[i + 1], d + 0.1], [...I[i + 1], d], [...I[i], d]], d, K.zinc, Q.dir(p[1] - q[1], q[0] - p[0], 0)); } return;
  }
  wall(ctx, Q, a, b, foot, h, W(col, d), sash); plate(ctx, Q, a, b, foot, h, back, d, hood ? K.zinc : K.sheet, free ? 'blr' : 'lr'); if (near && (kind === 'shut' || kind === 'white')) for (const o of sash) face(ctx, Q, o.u - o.w / 2, o.u + o.w / 2, o.y0, o.y1, d - 0.03, K.white, LOUVRE, FINE);
  if (hood) {
    const R = archOutline(s0, s1, h, top - 0.12, near ? 5 : 1, 0.12), c = d + 0.14; B.F = Q; B.use('stone'); B.pat = PAINTED; planeFan(B, Q, R, c, K.zinc); cover(R.slice(2), c, K.zinc); for (const [s, g] of [[s0, -1], [s1, 1]]) put([[s, h, c], [s, top - 0.12, c], [s, top - 0.12, back], [s, h, back]], c, K.zinc, Q.dir(g, 0, 0)); if (near) level(ctx, Q, [[s0, d], [s0, c], [s1, c], [s1, d]], h, K.sheet, { up: -1 }); return;
  }
  if (near && kind === 'slate') plate(ctx, Q, a, b, foot + 2.14, foot + 2.2, d, d + 0.05, K.slats, 'ftd');
  if (peak === null) { plate(ctx, Q, s0, s1, h, top, back, d + 0.12, free ? K.coping : K.sheet, near ? 'flrd' : 'f'); level(ctx, Q, [[s0, back], [s0, d + 0.12], [s1, d + 0.12], [s1, back]], top, free ? K.top : kind === 'flat' ? K.coping : K.sheet); return; }
  B.F = Q; B.use('stone'); B.pat = PAINTED; B.otri(Q(a, h, d), Q(b, h, d), Q(m, peak - 0.08, d), col, Q.dir(0, 0, 1));
  for (const g of [-1, 1]) { const s = m + g * ((s1 - s0) / 2 + 0.06), v = Q.dir(g * 0.5, 1, 0); B.oquad(Q(s, h - 0.03, d + 0.12), Q(m, peak, d + 0.12), Q(m, peak, back - 0.6), Q(s, h - 0.03, back - 0.6), K.sheet, v); B.oquad(Q(s, h - 0.1, d + 0.12), Q(m, peak - 0.08, d + 0.12), Q(m, peak, d + 0.12), Q(s, h - 0.03, d + 0.12), K.white, Q.dir(0, 0, 1)); B.oquad(Q(s, h - 0.1, d + 0.12), Q(m, peak - 0.08, d + 0.12), Q(m, peak - 0.08, d), Q(s, h - 0.1, d), K.white, v.map((x) => -x)); } B.pat = 0;
}
function dormers(ctx) {
  const D = R3.dormers, [E] = on([R3.plan[5], R3.plan[6]]), [A] = on([[0, 0], [-1, 0]]), Q = S(0, 0);
  for (const [a, b, d, foot, top, kind, n] of D.south) dormer(ctx, Q, a, b, d, foot, top, kind, n); for (const [a, b, d, foot, top, kind, n, peak] of D.east) dormer(ctx, E, a, b, d, foot, top, kind, n, peak); for (const [a, b, d, foot, top, kind, n, peak] of D.avenue) dormer(ctx, A, -b, -a, d, foot, top, kind, n, peak ?? null);
}
/** Solar panels (or lights) in the plane of three corners [u, height, c]: p to q side by side, p to r one behind the other; pale joints between them. */
function field({ B, near }, p, q, r, nu, nv, col) {
  const at = (s, t, h = 0) => F(...p.map((v, k) => v + (q[k] - v) * s + (r[k] - v) * t + (k === 1 ? h : 0))), up = [0, 1, 0], e = 0.024 / Math.hypot(q[0] - p[0], q[2] - p[2]), g = 0.024 / Math.hypot(r[0] - p[0], r[2] - p[2]); B.F = F; B.use('paint'); B.oquad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), col, up); if (!near) return;
  for (let i = 1; i < nu; i++) B.oquad(at(i / nu - e, 0, 0.012), at(i / nu + e, 0, 0.012), at(i / nu + e, 1, 0.012), at(i / nu - e, 1, 0.012), K.joint, up); for (let j = 1; j < nv; j++) B.oquad(at(0, j / nv - g, 0.012), at(1, j / nv - g, 0.012), at(1, j / nv + g, 0.012), at(0, j / nv + g, 0.012), K.joint, up);
}
function solar(ctx) {
  const { nine, turned9, on: move, five, turned5, glass } = R3.solar, put = (L, T, col = K.solar) => { for (const [u0, u1, c0, y0, c1, y1, nu, nv] of L) field(ctx, [u0, y0, c0], [u1, y0, c0], [u0, y1, c1], nu, nv, col); for (const [p, q, r, y] of T) field(ctx, [p[0], y, p[1]], [q[0], y, q[1]], [r[0], y, r[1]], 1, 2, col); };
  ctx.B.repeat([F.dir(...move)], () => put(nine, turned9)); put(five, turned5); put(glass, [], K.glass);
}
/** Chimneys, glass roofs over the stairs, boxes over the attics, vents and lights. */
function things(ctx) {
  const { near, B } = ctx, box2 = (u0, u1, y0, y1, c0, c1, col, faces) => plate(ctx, F, u0, u1, y0, y1, c0, c1, col, faces);
  // far away two stacks in one line are one
  const stacks = near ? R3.chimneys : R3.chimneys.reduce((L, q) => { const p = L.at(-1), gap = p ? q[2] - p[3] : 0; return p && p[0] === q[0] && gap > 0 && gap < 0.7 && Math.abs(p[4] - q[4]) < 0.25 ? [...L.slice(0, -1), [p[0], p[1], p[2], q[3], Math.max(p[4], q[4]), p[5], 0]] : [...L, q]; }, []);
  for (const [u0, u1, c0, c1, top, kind, pots] of stacks) {
    const col = kind === 'brick' ? K.brick : K.render, y = Math.max(470, top - 3), long = c1 - c0 > u1 - u0; if (!near) { if (Math.max(u1 - u0, c1 - c0) > 0.89) box2(u0, u1, y, top, c0, c1, col, 'fblrt'); continue; } box2(u0, u1, y, top - 0.12, c0, c1, col, 'fblr'); box2(u0 - 0.06, u1 + 0.06, top - 0.12, top, c0 - 0.06, c1 + 0.06, K.cap, 'fblrtd');
    for (let i = 0; i < pots; i++) { const t = (i + 0.5) / pots, p = F(long ? (u0 + u1) / 2 : u0 + (u1 - u0) * t, 0, long ? c0 + (c1 - c0) * t : (c0 + c1) / 2); B.F = F; B.use('stone'); B.pat = PAINTED; revolve(B, p[0], p[2], [[0.12, top], [0.1, top + 0.24]], 6, K.pot); B.pat = 0; }
  }
  const { drop, at } = R3.lanterns;
  for (const [u0, u1, c0, c1, y] of at) {
    const e = y - drop, m = (c0 + c1) / 2; box2(u0, u1, e - 1.6, e, c0, c1, K.metal, 'fblr'); B.F = F; B.use('stone'); B.pat = PAINTED; for (const [c, g] of [[c0, -1], [c1, 1]]) B.oquad(F(u0, e, c), F(u1, e, c), F(u1, y, m), F(u0, y, m), K.glazed, F.dir(0, 1, g * 0.4)); for (const [u, g] of [[u0, -1], [u1, 1]]) B.otri(F(u, e, c0), F(u, e, c1), F(u, y, m), K.metal, F.dir(g, 0, 0)); B.pat = 0;
    if (near) for (let i = 0, n = Math.round((u1 - u0) / 0.75); i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; for (const c of [c0, c1]) rod(ctx, F, [u, e + 0.035, c], [u, y + 0.035, m], 0.018, K.metal); }
  }
  B.F = F; B.use('stone'); B.pat = PAINTED; for (const [u0, u1, a, b, y0, y1] of R3.boxes) { for (const [c, y, g] of [[a, y0, -1], [b, y1, 1]]) B.oquad(F(u0, y - 1.5, c), F(u1, y - 1.5, c), F(u1, y, c), F(u0, y, c), K.zinc, F.dir(0, 0, g)); for (const [u, g] of [[u0, -1], [u1, 1]]) B.oquad(F(u, y0 - 1.5, a), F(u, y1 - 1.5, b), F(u, y1, b), F(u, y0, a), K.zinc, F.dir(g, 0, 0)); } B.pat = 0; // (their tops are the panels)
  if (near) for (const [u, c, y, h] of R3.hatches) box2(u - h, u + h, y - 0.6, y, c - h, c + h, h > 0.4 ? K.glazed : K.metal, 'fblrt');
}

// ---- the annex before number 3 and its terrace
function annex(ctx) {
  const { near } = ctx, [a, b] = AN.front, [Q, L] = on(AN.front), [y0, y1] = AN.y, [o0, o1] = AN.open, [side, out, thick] = AN.sill, P = [AN.west, a, b, AN.east], shut = [K.slats, K.blind, K.shut];
  wall(ctx, Q, 0, L, y0, y1, W(K.annex), [...AN.windows.map(([s, w], i) => (near ? pane(s, w, AN.open, 2, { depth: 0.18 }) : { ...pane(s, w, AN.open), kind: 'door', leaf: shut[i] })), ...(near ? AN.cellar.map(([s, w]) => ({ ...pane(s, w, AN.low), kind: 'dark', depth: 0.2 })) : [])]); for (const w of [[AN.west, a], [b, AN.east]]) { const [R, l] = on(w); face(ctx, R, 0, l, 446.5, y1, 0, K.annex, PAINTED); }
  const E = [...AN.edge, [85.1, AN.east[1]]]; sweep(ctx, F, E, near ? [...AN.gutter, ...AN.rim.slice(1)] : [AN.gutter[0], AN.gutter[3], AN.rim[3]], K.apron, { caps: near ? 'lr' : '' }); level(ctx, F, [...P, ...beside(E, AN.gutter[0][0] + 0.02).map(([u, c], i, all) => (i ? i < all.length - 1 ? [u, c] : [u, AN.east[1]] : [u, AN.west[1]])).toReversed()], AN.gutter[0][1], K.under, { up: -1 });
  level(ctx, F, [...beside(E, -0.1).map(([u, c], i, all) => (i === 0 || i === all.length - 1 ? [u, i ? AN.east[1] : AN.west[1]] : [u, c])), [R3.plan[4][0], R3.plan[4][1]], [R3.plan[3][0], R3.plan[3][1]]], y1, K.foot); if (!near) { rail(ctx, F, fence(), y1, AN.rail[1] - y1, K.rail); return; }
  sweep(ctx, F, P, AN.mould, K.annex); for (const [i, [s, w]] of AN.windows.entries()) { const e = w / 2; face(ctx, Q, s - e, s + e, i ? o0 : o0 + 0.13, o1, -0.07, shut[i], LOUVRE, FINE); plate(ctx, Q, s - e - side, s + e + side, o0 - thick, o0, 0, out, K.trim); }
  for (const [s, w] of AN.cellar) bars(ctx, Q, [[s - w / 2, -0.03], [s + w / 2, -0.03]], ...AN.low, K.rail);
  // railing with its posts, boxes for flowers on it
  const line = fence(), [r0, r1] = AN.rail; rail(ctx, F, line, r0 - 0.06, r1 - r0 + 0.06, K.rail); const [R, l] = on([line[1], line[2]]); for (let i = 0; i < AN.posts; i++) { const s = 0.02 + ((l - 0.04) * i) / (AN.posts - 1); paint(ctx, R, s - 0.02, s + 0.02, y1, r1 - 0.02, -0.03, 0.03, K.rail, 'fblr'); }
  for (const s of [5.05, 6.05]) { plate(ctx, R, s, s + 0.62, r1 - 0.24, r1 - 0.03, 0.04, 0.22, K.apron, 'fblrt'); plant(ctx, R, s + 0.03, s + 0.59, r1 - 0.03, 0.13); }
  // table and chairs of wood
  const T = S(82.1, 0.1); paint(ctx, T, -0.65, 0.65, y1 + 0.7, y1 + 0.74, -0.4, 0.4, K.wood, 'fblrtd'); for (const s of [-0.58, 0.58]) for (const c of [-0.33, 0.33]) paint(ctx, T, s - 0.025, s + 0.025, y1, y1 + 0.7, c - 0.025, c + 0.025, K.wood, 'fblr'); for (const s of [-1.05, 1.05]) { const g = Math.sign(s); paint(ctx, T, s - 0.21, s + 0.21, y1 + 0.42, y1 + 0.45, -0.21, 0.21, K.wood, 'fblrtd'); for (const [p, q] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) paint(ctx, T, s + p - 0.02, s + p + 0.02, y1, y1 + (p * g > 0 ? 0.88 : 0.42), q - 0.02, q + 0.02, K.wood, 'fblr'); for (const h of [0.55, 0.68, 0.81]) paint(ctx, T, s + g * 0.19 - 0.012, s + g * 0.19 + 0.012, y1 + h, y1 + h + 0.07, -0.17, 0.17, K.wood, 'lrtd'); }
}
/** On the edge of the wall over the square: the pier where it gets lower, and from there to the annex the railing of flat pickets. */
function brink(ctx) {
  const { near, B } = ctx, { pier: [u0, u1, c0, c1, y0, y1, y2, out], line, rails: [r0, r1], post, picket } = R3.brink, [R] = on(line); B.F = F; B.use('stone'); B.pat = OLD; box(B, F, u0, u1, y0, near ? y1 : y2, c0, c1, K.pier, near ? 'fblr' : 'flrt'); B.pat = 0;
  if (!near) { sweep(ctx, F, line, [[0.03, r1 - 0.06], [0.03, r1], [-0.03, r1]], K.picket, { mat: 'paint' }); return; }
  // cap: rounded corners, worn edges
  const ring = (e, r = 0.13) => [[u1 + e, c1 + e, 1, 0, 0, -1], [u1 + e, c0 - e, 0, -1, -1, 0], [u0 - e, c0 - e, -1, 0, 0, 1], [u0 - e, c1 + e, 0, 1, 1, 0]].flatMap(([u, c, a, b, p, q]) => [[-r, 0], [-0.29 * r, 0.29 * r], [0, r]].map(([i, o]) => [u + a * i + p * o, c + b * i + q * o]));
  level(ctx, F, ring(out - 0.015), y1, K.under, { up: -1 }); sweep(ctx, F, ring(0), [[out - 0.015, y1], [out, y1 + 0.03], [out, y2 - 0.05], [out - 0.05, y2]], K.stone2, { closed: true, pat: OLD }); level(ctx, F, ring(out - 0.05), y2, K.stone2, { pat: OLD });
  sweep(ctx, F, line, [[0.02, r1 - 0.035], [0.02, r1], [-0.02, r1], [-0.02, r1 - 0.035]], K.picket, { mat: 'paint' }); sweep(ctx, F, line, [[0.014, r0 - 0.015], [0.014, r0 + 0.02], [-0.014, r0 + 0.02]], K.picket, { mat: 'paint' }); bars(ctx, F, line, r0 + 0.02, r1 - 0.02, K.picket, picket);
  { const m = post - line[0][0]; paint(ctx, R, m - 0.025, m + 0.025, 451.8, r1 - 0.02, -0.02, 0.02, K.picket, 'fblr'); }
}
/** Line of the terrace's railing, a little inside its walls. */
const fence = () => { const [a, b] = AN.front, [p, q, r, s] = beside([AN.west, a, b, AN.east], -0.16); return [p, q, r, s]; };
/** A low cushion of leaves in a box. */
const plant = ({ B }, Q, s0, s1, y, c) => leaves(B, Array.from({ length: 5 }, (_, i) => Array.from({ length: 4 }, (_, j) => Q(s0 + ((s1 - s0) * i) / 4, y + (j % 3 ? 0.1 + 0.1 * hash(i, j, 3) : 0), c + (j - 1.5) * 0.085))), (i, j) => [i * 0.15, j * 0.12], (j) => (j % 3 ? [0, 1, 0] : Q.dir(0, 0, j ? 1 : -1)), K.vine);
/** Value at u of a line [[u, v], …]. */
const along1 = (L, u) => { let i = 0; while (i + 2 < L.length && u > L[i + 1][0]) i++; const [[a, y], [b, z]] = [L[i], L[i + 1]]; return y + (z - y) * Math.min(1, Math.max(0, (u - a) / (b - a))); };
/** The old vine: its stem climbs out of the garden round the corner of the annex, on thin iron it spreads over the whole terrace; before the railing it hangs down, lowest at the corner. */
const hang = (u) => along1(VI.mass.hang, u), before = (u) => { const [[a0, a1], [b0, b1]] = AN.front; return a1 + ((b1 - a1) * (u - a0)) / (b0 - a0) + along1(VI.mass.beyond, u); };
function vine(ctx) {
  const { near, B } = ctx, { trunk: T, frame: y, u: [u0, u1], c: [c0, c1], posts, lamp, mass: M } = VI, n = near ? 15 : 8, deep = near ? 0.2 : 0, way = near ? 0.5 : 1, r = (i, j) => hash(i * 7 + 5, j * 3 + 1, 4), [wing, wall0] = R3.plan[4];
  // one closed skin of leaves: rings across it, from under its fringe up over the front, back to the wall and under it to the front again; near by it lies deeper, in the shade of the bunches before it
  const ring = (i) => { const u = M.u[0] + deep + ((M.u[1] - M.u[0] - 2 * deep) * i) / n + (i % n ? 0.2 * (r(i, 9) - 0.5) : 0), f = before(u) - deep + 0.35 * way * (r(i, 0) - 0.5), e = u > wing - 0.2 ? wall0 + 0.12 : along1(M.back, u), low = hang(u) + 1.3 * deep + 0.4 * (r(i, 1) - 0.5), t = M.y[1] - deep + 0.35 * way * (r(i, 2) - 0.35), h = Math.max(M.y[0] + 0.15 * r(i, 3), low + 0.12), g = Math.min(1.3, (f - e) * 0.4);
    const L = [[f - 0.5, low + 0.22], [f - 0.12, low], [f + 0.08 * r(i, 4), low + (t - low) * 0.35], [f - 0.08 * r(i, 5), low + (t - low) * 0.75], [f - 0.35, t], [f - g, t + 0.18 * way * r(i, 6)], [(f - g + e) / 2, t + 0.22 * way * r(i, 7)], [e + 0.4, t + 0.12 * way * r(i, 8)], [e, t - 0.4], [e + 0.25, h], [f - Math.min(1, g + 0.1), h]]; L.push(L[0]); if (i % n) return L.map(([c, v]) => [u, v, c]);
    const m = [0, 1].map((k) => L.slice(1).reduce((s, p) => s + p[k], 0) / (L.length - 1)); return L.map(([c, v]) => [u, m[1] + (v - m[1]) * 0.45, m[0] + (c - m[0]) * 0.45]); };
  const pick = near ? null : [1, 3, 4, 8], some = (L) => (pick ? pick.map((k) => L[k]) : L), V = Array.from({ length: n + 1 }, (_, i) => some(ring(i))), D = some([[0, -1, -0.6], [0, -0.5, 1], [0, 0, 1], [0, 0.2, 1], [0, 1, 0.7], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 0.4, -1], [0, -1, 0], [0, -1, 0], [0, -1, -0.6]]).map((d) => F.dir(...d));
  // (the leaves are laid along the skin by its own lengths: by u and height they were drawn out into streaks where it turns under or closes at an end)
  const far = (p, q) => Math.hypot(...p.map((v, k) => v - q[k])), along = [], across = V.map((q) => q.reduce((L, p, j) => [...L, j ? L[j - 1] + far(p, q[j - 1]) : 0], [])); V.forEach((q, i) => along.push(q.map((p, j) => (i ? along[i - 1][j] + far(p, V[i - 1][j]) : 0))));
  leaves(B, V.map((q) => q.map((p) => F(...p))), (i, j) => [along[i][j], across[i][j]], (j) => D[j], near ? K.shade : K.vine); if (!near) return;
  for (const [at, out, o] of shoots()) bunch(ctx, F, at, out, mix(K.vine, K.young, 0.7 * hash(o.seed, 4, 9)).map((v) => v * (0.82 + 0.36 * hash(o.seed, 2, 7))), o);
  // the stem: gnarled strands wound round each other, no two pieces equally thick or dark
  const N = 16, knot = (k, i) => { // (strand k at step i: round the stem's own direction, which is level at its end)
    const t = (i / N) * (T.length - 1), e = Math.min(T.length - 2, Math.floor(t)), [u, c, h, w] = T[e].map((v, m) => v + (T[e + 1][m] - v) * (t - e)), d = T[e + 1].map((v, m) => v - T[e][m]), flat = Math.hypot(d[0], d[1]) / Math.hypot(d[0], d[1], d[2]);
    const a = 1.57 * k + 0.42 * i, r = w * (0.42 + 0.3 * hash(k, i, 5)); return [u + r * Math.cos(a) * (1 - flat), h + r * Math.cos(a) * flat, c + r * Math.sin(a), w]; };
  for (const k of [0, 1, 2, 3]) for (let i = 1; i <= N; i++) { const p = knot(k, i - 1), q = knot(k, i); rod(ctx, F, p.slice(0, 3), q.slice(0, 3), 0.21 * (p[3] + q[3]) * (0.75 + 0.5 * hash(k, i, 6)), K.trunk.map((v) => v * (0.7 + 0.75 * hash(k, i, 7)))); }
  for (const c of [c0 + 0.1, c1]) rod(ctx, F, [u0, y - 0.03, c], [c < 0 ? wing - 0.05 : u1, y - 0.03, c], 0.02, K.iron);
  for (const u of posts) { rod(ctx, F, [u, AN.y[1], c1], [u, y - 0.03, c1], 0.02, K.iron); rod(ctx, F, [u, y - 0.03, c1], [u, y - 0.03, u > wing ? wall0 : c0], 0.016, K.iron); }
  const [u, c, h] = lamp, p = F(u, 0, c); rod(ctx, F, [u, AN.y[1], c], [u, h - 0.14, c], 0.018, K.rail); B.F = F; B.use('stone'); B.pat = PAINTED; revolve(B, p[0], p[2], [[0.02, h - 0.15], [0.11, h - 0.1], [0.15, h], [0.11, h + 0.1], [0.02, h + 0.15]], 8, K.white); B.pat = 0;
}
/** Bunches of loose leaves before the vine's skin: [place, the way it looks, shape (bunches.js)]. */
function* shoots() {
  const [ua, ub] = VI.mass.u, top = VI.mass.y[1], h = (i, j, k = 0) => hash(i * 7 + 2, j * 5 + 3, k); let seed = 0; const put = (at, out, o) => [at, out, { seed: ++seed, ...o }];
  // before the railing, from the fringe to the upper edge
  for (let i = 0; i < 22; i++) for (let j = 0; j < 12; j++) { const u = ua + 0.3 + 0.53 * (i + 0.5 * (j % 2)) + 0.26 * (h(i, j) - 0.5), y = hang(u) + 0.22 + 0.5 * j + 0.22 * (h(i, j, 1) - 0.5); if (y > top - 0.12 || u > ub) continue; yield put([u, y, before(u) - 0.1 + 0.16 * h(i, j, 2)], [0.3 * (h(i, j, 5) - 0.5), 0.12, 1], { r: 0.37 + 0.13 * h(i, j, 3), tall: 1.05 + 0.4 * h(i, j, 4) }); }
  // over the upper edge, here and there a shoot that stands up; on top
  for (let i = 0; i < 26; i++) { const u = ua + 0.2 + 0.455 * i + 0.2 * (h(i, 20) - 0.5), up = h(i, 21) > 0.62; yield put([u, top - 0.12 + 0.2 * h(i, 22), before(u) - 0.3 - 0.2 * h(i, 23)], [0.2 * (h(i, 24) - 0.5), 0.9, 1], { r: 0.34 + 0.12 * h(i, 25) }); if (up) yield put([u + 0.2, top + 0.1 + 0.1 * h(i, 26), before(u) - 0.35], [0, 0.1, 1], { r: 0.13, tall: 2.6, thick: 0.05 }); }
  for (let i = 0; i < 13; i++) for (const j of [0, 1]) { const u = ua + 0.6 + 0.9 * i + 0.3 * (h(i, 30 + j) - 0.5), e = u > 78.5 ? -0.8 : along1(VI.mass.back, u); yield put([u, top - 0.1 + 0.1 * h(i, 32 + j), e + (before(u) - e) * (0.2 + 0.36 * j)], [0, 1, 0.15], { r: 0.6 + 0.15 * h(i, 34 + j), tall: 1.1, turn: 0.2 }); }
  // shoots that hang from the fringe
  for (let i = 0; i < 24; i++) { const u = ua + 0.35 + 0.48 * i + 0.3 * (h(i, 40) - 0.5), l = 0.25 + 0.4 * h(i, 41) ** 2; yield put([u, hang(u) + 0.1 - 0.55 * l, before(u) - 0.12], [0.2 * (h(i, 42) - 0.5), 0, 1], { r: 0.1 + 0.05 * h(i, 43), tall: l / 0.12, thick: 0.05, gone: [0.15, 0.8], turn: 0.15 }); }
  // both ends
  for (let j = 0; j < 9; j++) for (const k of [0, 1, 2]) yield put([ua + 0.05, 455 + 0.54 * j + 0.2 * (h(j, 50 + k) - 0.5), 1.55 + 0.55 * k], [-1, 0.1, 0.25 * k], { r: 0.4 + 0.1 * h(j, 53 + k) });
  for (let j = 0; j < 3; j++) for (const k of [0, 1, 2]) yield put([ub - 0.1, 458.6 + 0.5 * j, -0.5 + 0.75 * k], [1, 0.1, 0], { r: 0.42 });
}

/** The whole group. lod: 'near' or 'far'. */
export function buildRuchonnet3(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod !== 'far', plain: PAINTED }, to = ([m, c, , , h]) => F.dir(m - W0[0], HOUSES[h].d, c - W0[1]), others = [1, 2].map((i) => F.dir(WINGS[2 * i][3] - WINGS[0][3], HOUSES[i].d - D0, LG.front[i] - LG.front[0]));
  B.repeat(WINGS.filter((w) => w !== W0).map(to), () => upper(ctx)); B.repeat(WINGS.slice(0, 6).map(to), () => lower(ctx)); fields(ctx); terraceDoor(ctx);
  B.repeat(others, () => loggia(ctx)); B.repeat([others[1]], () => between(ctx)); around(ctx); courses(ctx); recess(ctx); ends(ctx);
  for (const [draw, [, , , [du, dy]]] of [[rounded, R3.pairs.round], [straight, R3.pairs.flat]]) B.repeat([F.dir(du, dy, 0)], () => draw(ctx)); shops(ctx);
  roofs(ctx); roof3(ctx); dormers(ctx); things(ctx); solar(ctx); annex(ctx); brink(ctx); vine(ctx);
  B.use('stone'); B.pat = 0; B.F = null; return B;
}
