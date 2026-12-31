// The four sides of the building west of the passenger building (annex-plan.js) under its eaves: towards the avenue (stone courses below, grey roughcast with arched windows above), towards platform 1
// (doors and windows of brown wood under the platform roof, pale wall above), over the roof of the low wing, along the passage to the square. Node-safe.
import { makeFace, polyDir, fbox, rect } from './facade.js';
import { mould, zones } from './fronts.js';
import { SIDES, NORTH, SOUTH, WEST, BAY, PLATFORM, DORMERS, N, ends, faceOf } from './annex-plan.js';
import { AC, PLAIN, BANDS, ROUGH, front, courses, hood, keystone, member } from './annex-kit.js';

const TOP = 456.6, FOOT = 446.6;                                       // where the eaves begin; how far the walls go into the ground
const flat = (B, F, s0, s1, y0, y1, d, col, jt = 0, uv = null) => { B.use('stone'); B.jt = jt; B.uvFn = uv; rect(B, F, s0, s1, y0, y1, d, col); B.uvFn = null; B.jt = 0; };
const down = ({ B }, pts, w = 0.11) => { B.use('metal'); B.jt = PLAIN; for (let k = 0; k + 1 < pts.length; k++) B.beam(pts[k], pts[k + 1], w, w, AC.swan, [0.01, 1, 0.02], true); B.jt = 0; };
/** Arched window: opening, and round it the moulding over the arch on two small blocks, a sill, the keystone up to the cornice. */
const arched = (c, W, depth = 0.32) => ({ kind: 'arch', s0: c - W.half, s1: c + W.half, y0: W.sill, y1: W.crown, arch: W.half, bar: W.transom, box: 0.1, depth, seg: 12, grille: true });
function archTrim(ctx, F, c, W, { sill = 0.1, block = 0.1, key = 0.16 } = {}) {
  const [r0, r1] = W.hood, y = W.crown - W.half, t = r1 - r0, B = ctx.B; if (!ctx.near) return;
  hood(ctx, F, c, y, [[r0, 0], [r0, 0.045], [r0 + 0.45 * t, 0.055], [r0 + 0.55 * t, 0.095], [r1 - 0.02, 0.105], [r1, 0]], AC.light);
  B.use('stone'); for (const k of [-1, 1]) { const s = c + k * (r0 + r1) / 2; fbox(B, F, s - t / 2 - 0.05, s + t / 2 + 0.05, y - 0.05, y, 0, 0.14, AC.light, 'flrud'); fbox(B, F, s - t / 2, s + t / 2, y - 0.05 - block, y - 0.05, 0, 0.1, AC.light, 'flrd'); }
  keystone(ctx, F, c, W.crown + 0.02, TOP, key, key * 1.3, 0.12, 0.22);
  B.use('stone'); fbox(B, F, c - W.half - 0.1, c + W.half + 0.1, W.sill - sill, W.sill, 0, 0.12, AC.light, 'flrud');
}

export function northFront(ctx) {
  const { B, near } = ctx, X = NORTH, Lo = faceOf('n', 0.11), F = faceOf('n'), [a, b] = [X.from, X.to], back = [-1.1, -2.2];
  mould(ctx, Lo, a, b, [[0.38, FOOT], [0.33, 448.1], [0.15, 448.4], [0.05, 448.5], [0, 448.52]], AC.plinth);
  front(ctx, Lo, a, b, 448.5, X.foot, X.axes.map((c) => ({ kind: 'wood', s0: c - X.low, s1: c + X.low, y0: 448.6, y1: 452, bar: 450.57, depth: 0.3 })), { col: AC.stone, jt: BANDS, uv: courses(Lo, 451.75, 0.34) });
  mould(ctx, F, a, b, near ? [[0.11, 452.7], [0.17, 452.72], [0.19, 452.8], [0.25, 452.84], [0.27, 452.9], [0.27, 453], [0.06, 453.04], [0.06, 453.42], [0, 453.45]] : [[0.11, 452.7], [0.27, 452.85], [0.27, 453], [0.06, 453.05], [0, 453.45]], AC.light);
  front(ctx, F, a, b, 453.42, TOP + 0.02, X.axes.map((c) => arched(c, X, 0.35)), { col: AC.render, jt: ROUGH });
  // the short way back to the turret
  const o = N(b, 0), Q = makeFace(o[0], o[1], 0.3189, 0.9478, 0.9478, -0.3189); front(ctx, Q, -back[0], -back[1], FOOT, X.foot, [], { col: AC.stone, jt: BANDS, uv: courses(Q, 451.75, 0.34) }); flat(B, Q, 0.94, -back[1], X.foot, 453.45, 0, AC.light); flat(B, Q, 1.21, -back[1], 453.45, 457.3, 0, AC.render, ROUGH);
  if (!near) return;
  for (const c of X.axes) {
    archTrim(ctx, F, c, X, { sill: 0.44, block: 0.16 });
    B.use('stone'); B.jt = 0; for (const k of [-1, 1]) { const s = c + k * (X.low + 0.1); fbox(B, Lo, s - 0.1, s + 0.1, 448.6, 452, 0, 0.05, AC.light, 'flr'); for (let i = 0; i < 3; i++) { const x = (j) => c + k * (0.21 + j * 0.4), t = (j) => c + k * (0.27 + j * 0.47); polyDir(B, [Lo.P(x(i) + k * 0.012, 452.18, 0.035), Lo.P(x(i + 1) - k * 0.012, 452.18, 0.035), Lo.P(t(i + 1) - k * 0.012, 452.7, 0.035), Lo.P(t(i) + k * 0.012, 452.7, 0.035)], AC.light, Lo.N); } }
    fbox(B, Lo, c - X.low - 0.3, c + X.low + 0.3, 452, 452.17, 0, 0.075, AC.light, 'flrud'); keystone(ctx, Lo, c, 452.05, 452.99, 0.19, 0.28, 0.14, 0.25);
  }
  down(ctx, [F.P(18.05, 456.95, 1.08), F.P(18.05, 456.55, 0.5), F.P(18.05, 456.1, 0.36), F.P(18.05, 448.3, 0.36), F.P(18.05, 447.3, 0.52)]); member(B, Lo, 22.62, 23.12, 450.72, 451, 0, 0.02, SIGN, 'flrud');
}
const SIGN = [0.028, 0.078, 0.29];                                      // (the blue of street names)

/** Towards the platform: from the gates beside the low wing to the corner at the passage. */
export function southFront(ctx) {
  const { B, near } = ctx, F = faceOf('s'), P = PLATFORM, [a, b] = [-38.3, BAY.to], { top } = P, low = 447.2, d = { depth: 0.3 }, y0 = P.floor;
  const ops = [
    { kind: 'gate', s0: P.gate[0], s1: P.gate[1], y0: low, y1: 451, ...d, col: AC.gutter }, { kind: 'gate', s0: P.gates[0], s1: P.gates[1], y0: low, y1: 451, ...d, col: AC.gutter, lights: 2 },
    ...P.doors.map(([p, q]) => ({ kind: 'door', s0: p, s1: q, y0: y0 - 0.02, y1: 451.34, bar: 450.55, ...d })), { kind: 'wood', s0: P.window[0], s1: P.window[1], y0: 448.58, y1: 451.34, bar: 450.5, ...d },
    { kind: 'gate', s0: P.closed[0], s1: P.closed[1], y0: low, y1: 450.9, depth: 0.16, col: AC.board, lights: 3 }, { kind: 'wood', s0: BAY.low[0], s1: BAY.low[1], y0: BAY.low[2], y1: BAY.low[3], bar: 450.48, lights: 4, ...d },
  ];
  front(ctx, F, a, b, P.smooth, top, ops, { col: AC.south, jt: BANDS, uv: courses(F, 448.92, 0.405) }); front(ctx, F, a, b, low, P.smooth, ops.map((o) => ({ ...o, kind: null, cut: true })), { col: AC.light });
  const free = (p, q) => ops.reduce((L, o) => L.flatMap(([x, y]) => (o.y0 > P.plinth - 0.1 && !near ? [[x, y]] : [[x, Math.min(y, o.s0)], [Math.max(x, o.s1), y]].filter(([s, t]) => t > s + 0.02))), [[p, q]]);
  if (near) for (const [p, q] of free(a, b)) mould(ctx, F, p, q, [[0.09, low], [0.08, P.plinth - 0.12], [0.05, P.plinth - 0.03], [0, P.plinth]], AC.plinth); else for (const [p, q] of free(a, b)) flat(B, F, p, q, low, P.plinth, 0.02, AC.plinth);
  if (near) for (const o of ops) if (o.y0 > P.plinth - 0.1) flat(B, F, o.s0, o.s1, low, o.y0, 0.05, AC.plinth);                                              // (pale slabs under the windows)
  flat(B, F, a, b, top, 453, 0, AC.light); upperSouth(ctx, F);
  if (!near) return;
  B.use('stone'); for (const [p, q] of P.piers) { fbox(B, F, p, q, P.plinth, top, 0, 0.05, AC.light, 'flr'); fbox(B, F, p + (q - p) * 0.3, q - (q - p) * 0.3, P.plinth, top, 0.05, 0.09, AC.light, 'flr'); }
  // on the platform: a yellow cabinet, a grey one with a red stripe, a small box on the wall
  const [ya, yb, yt] = P.yellow, [ga, gb, gt] = P.grey; member(B, F, ya, yb, low, yt, 0.1, 0.52, AC.yellow, 'flru'); member(B, F, ga, gb, low, gt, 0.1, 0.5, AC.grey, 'flru'); B.use('metal'); B.jt = PLAIN; for (const s of [ga + 0.27, ga + 0.86]) polyDir(B, [F.P(s, y0 + 0.1, 0.505), F.P(s + 0.09, y0 + 0.1, 0.505), F.P(s + 0.67, gt - 0.1, 0.505), F.P(s + 0.58, gt - 0.1, 0.505)], AC.stripe, F.N);
  member(B, F, -26, -25.46, 447.97, 448.5, 0.05, 0.13, AC.wood, 'flrud'); member(B, F, -13.6, -11.5, 450.15, 450.86, -0.12, 0.06, AC.iron, 'flrud'); down(ctx, [F.P(P.pipes[0], top, 0.14), F.P(P.pipes[0], y0, 0.14)]);
}
function upperSouth(ctx, F) {
  const { B, near } = ctx, X = SOUTH, y0 = 453, [w0, w1, wa, wb] = BAY.wide, [c0, c1] = [BAY.from, BAY.to];
  front(ctx, F, -28, c0, y0, TOP + 0.02, X.axes.map((c) => arched(c, X)), { col: AC.pale }); for (const c of X.axes) archTrim(ctx, F, c, X, { key: 0.14 });
  const win = { kind: 'white', s0: w0, s1: w1, y0: wa, y1: wb, bar: BAY.blind, shade: true, grille: true, depth: 0.3 }, m0 = -8.2, m1 = -4.8;
  if (!near) { front(ctx, F, c0, c1, y0, TOP + 0.02, [win]); return; }
  zones(ctx, F, [[c0, c0 + 0.01, 0], [c0 + 0.01, -9.3, 0.07], [-9.3, -9.24, 0.02], [-9.24, -8.66, 0.07], [-8.66, m0, 0]], y0, TOP + 0.02, { jt: 0, col: AC.light }); front(ctx, F, m0, m1, y0, TOP + 0.02, [win], { col: AC.south });
  zones(ctx, F, [[m1, m1 + 0.01, 0], [m1 + 0.01, -4.72, -0.02], [-4.72, -4.64, 0.03], [-4.64, -4.24, 0.08], [-4.24, -4.18, 0.02], [-4.18, c1, 0.06]], y0, TOP + 0.02, { jt: 0, col: AC.light });
  // rough stone round the wide window inside a thin moulding, the big keystone, the panel of grooves on the pier at the corner
  const [r0, r1, rt] = BAY.rough; for (const [p, q, e, f] of [[r0, w0, wa, wb], [w1, r1, wa, wb], [r0, r1, wb, rt]]) flat(B, F, p, q, e, f, 0.02, AC.trim, ROUGH);
  B.use('stone'); for (const [p, q, e, f] of [[r0 - 0.06, r0, wa, rt + 0.06], [r1, r1 + 0.06, wa, rt + 0.06], [r0, r1, rt, rt + 0.06]]) fbox(B, F, p, q, e, f, 0, 0.05, AC.light, 'flrud'); fbox(B, F, w0 - 0.06, w1 + 0.06, wb, wb + 0.07, 0, 0.07, AC.light, 'flrud');
  const [k0, k1] = BAY.key; keystone(ctx, F, (k0 + k1) / 2, wb + 0.07, TOP + 0.02, 0.19, 0.26, 0.09, 0.24); B.use('stone'); for (const s of [-0.1, 0.06]) { const c = (k0 + k1) / 2 + s; polyDir(B, [F.P(c, wb + 0.12, 0.112), F.P(c + 0.04, wb + 0.12, 0.112), F.P(c + 0.04, TOP - 0.05, 0.25), F.P(c, TOP - 0.05, 0.25)], AC.deep, F.N); }
  const [g0, g1, ga, gb] = BAY.groove; flat(B, F, g0, g1, ga, gb, 0.066, AC.trim, BANDS, (p) => [(p[0] - F.ox) * F.t[0] + (p[2] - F.oz) * F.t[1], 0.5]); B.use('stone'); for (const [p, q, e, f] of [[g0 - 0.06, g0, ga - 0.06, 456.3], [g1, g1 + 0.06, ga - 0.06, 456.3], [g0, g1, ga - 0.06, ga], [g0, g1, 456.24, 456.3]]) fbox(B, F, p, q, e, f, 0.06, 0.085, AC.light, 'flrud');
  for (const s of [-23.85, -13]) { down(ctx, [F.P(s, 456.98, 1.18), F.P(s, 456.72, 1.12), F.P(s, 456.3, 0.72), F.P(s, 455.8, 0.4), F.P(s, 455.35, 0.16), F.P(s, 453.05, 0.12)], 0.12); for (const k of [-1, 1]) { B.use('metal'); B.jt = PLAIN; B.beam(F.P(s + k * 0.62, 455.85, 0.03), F.P(s, 456.15, 0.62), 0.03, 0.03, AC.iron); B.beam(F.P(s + k * 0.62, 456.3, 0.03), F.P(s, 456.15, 0.62), 0.03, 0.03, AC.iron); B.jt = 0; } }
}

/** Over the roof of the low wing. */
export function westFront(ctx) {
  const F = faceOf('w'), X = WEST; front(ctx, F, ends('w', (k) => SIDES[k].wall)[0], 14.9, 452.9, TOP + 0.02, X.axes.map((c) => arched(c, X)), { col: AC.pale }); for (const c of X.axes) archTrim(ctx, F, c, X, { key: 0.13 });
}

/** Along the passage: its windows are not on any photo and stand under the dormers, as on the other sides. */
export function eastFront(ctx) {
  const { B, near } = ctx, F = faceOf('e'), Q = faceOf('b'), wall = (k) => SIDES[k].wall, a = -1.75, m = ends('e', wall)[1], [p, q] = ends('b', wall), W = { ...SOUTH }, axes = DORMERS.e;
  const low = axes.map((c) => ({ kind: 'wood', s0: c - 0.88, s1: c + 0.88, y0: 448.6, y1: 451.4, bar: 450.5, depth: 0.3 }));
  for (const [G, s0, s1, ops, up] of [[F, a, m, low, axes.map((c) => arched(c, W))], [Q, p, q, [], []]]) {
    mould(ctx, G, s0, s1, [[0.16, 446.9], [0.14, 448.2], [0.06, 448.45], [0, 448.5]], AC.plinth); front(ctx, G, s0, s1, 448.45, 452.72, ops, { col: AC.stone, jt: BANDS, uv: courses(G, 448.92, 0.405) });
    mould(ctx, G, s0, s1, near ? [[0, 452.7], [0.06, 452.74], [0.08, 452.86], [0.14, 452.92], [0.14, 453], [0.02, 453.04], [0, 453.05]] : [[0, 452.7], [0.14, 452.9], [0.14, 453], [0, 453.05]], AC.light); front(ctx, G, s0, G === Q ? s1 + 0.06 : s1, 453, TOP + 0.02, up, { col: AC.south });
  }
  if (near) { for (const c of axes) archTrim(ctx, F, c, W, { key: 0.14 }); B.use('stone'); for (const s of [p + 0.3, q - 0.75]) fbox(B, Q, s, s + 0.6, 453.05, TOP, 0, 0.07, AC.light, 'flr'); }
}
