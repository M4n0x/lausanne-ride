// The front of the passenger building towards platform 1 (w30; every place and height in south-plan.js). Over the roof of the platform: white render, stone round the windows, the two pavilions of the
// west, the great hall, the big window of pavilion c, the struts that hold the roof. Under it: piers of pale stone, between them deep openings: ways in, doors of brown wood, windows of steel, posters,
// and the funnels of the rain pipes. far: flat, the windows as panes on the wall. Node-safe.
import { rgb } from './geom.js';
import { faceSouth, faceWest, faceEast, rect, fbox, polyDir, paneUV, picture } from './facade.js';
import { FC, plane, pane, win, zones, mould, pipe, field, tenWindows, pairsOver, HALF } from './fronts.js';
import { WALLS } from './station-plan.js';
import { LEAN, leanAt } from './yard-plan.js';
import { apron, slopes, slopeAt, wallAt } from './platform-plan.js';
import { DOOR, HALL_C, HALL_W, EXITS } from './hall-plan.js';
import * as S from './south-plan.js';

const C = { pier: rgb('#989b9b'), reveal: rgb('#8d8a84'), back: rgb('#a09c92'), brown: rgb('#3a2219'), panel: rgb('#241914'), ochre: rgb('#a9814f'), dark: rgb('#2b2320'), steel: rgb('#30353a'), light: rgb('#7f8a86'), strut: rgb('#8fa698'), groove: rgb('#8d7a5c'), funnel: rgb('#33261f'), plate: rgb('#8b8d8c'), frame: rgb('#8b9093'), white: [1, 1, 1] };
const WHITE = { col: FC.render, jt: 0 };

// ---- over the roof -------------------------------------------------------------------------------------------------------------

/** Three grooves in the panel between two windows that stand one over the other, their sill, the lintel of the lower one. */
function panels(ctx, F, a, b, d = 0) {
  if (!ctx.near) return; const { B } = ctx, [p0, p1] = S.BAY.panel, [q0, q1] = S.BAY.sill; B.use('stone'); B.jt = 0;
  for (const f of [0.3, 0.5, 0.7]) rect(B, F, a + (b - a) * f - 0.025, a + (b - a) * f + 0.025, p0, p1, d + 0.004, C.groove);
  fbox(B, F, a - 0.05, b + 0.05, q0, q1, d, d + 0.07, FC.light, 'flrdu');
}
/** The two windows of a pair in a stone bay, low and high. */
function bay(ctx, F, p, q) {
  const L = S.PAIRS.filter((c) => c > p && c < q).flatMap((c) => [-1, 1].map((k) => [c + k * S.PAIR.off - S.PAIR.half, c + k * S.PAIR.off + S.PAIR.half])), { low, high, deep } = S.BAY;
  plane(ctx, F, p, q, S.ROOF, 458.52, L.flatMap(([a, b]) => [win(a, b, ...low, { depth: deep, noBottom: true }), win(a, b, ...high, { depth: deep })])); for (const [a, b] of L) panels(ctx, F, a, b);
}
/** The long wings: white below with low windows over the roof, a course of stone, then the pairs in their frames of stone, white panels between them. */
function wing(ctx, F, p, q) {
  const { B, near } = ctx, P = S.PAIRS.filter((c) => c > p && c < q), { off, half, y, frame } = S.PAIR, wide = S.WIDE.filter(([a]) => a >= p && a < q), two = S.OPENINGS.filter(([a, b, k]) => k !== 'open' && a > Math.max(p, WALLS.hall.e) && b < q).map(([a, b]) => (a + b) / 2);
  const low = [...wide.flatMap(([a, b, n]) => Array.from({ length: n }, (_, k) => win(a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n, ...S.TWO.y, { depth: 0.2, noBottom: true, pane: 'grid', cut: near }))), ...two.flatMap((c) => [[c - S.TWO.off[1], c - S.TWO.off[0]], [c + S.TWO.off[0], c + S.TWO.off[1]]].map(([a, b]) => win(a, b, ...S.TWO.y, { depth: 0.25, pane: 'sash' })))].filter((o) => o.s0 > p - 0.05 && o.s1 < q + 0.05);
  plane(ctx, F, p, q, S.ROOF, 455.4, low, WHITE);
  if (near) for (const [a, b, n] of wide) band(ctx, F, a, b, n);
  mould(ctx, F, p, q, near ? [[0, 455.4], [0.05, 455.44], [0.05, 455.58], [0.09, 455.62], [0.09, 455.78], [0.13, 455.82], [0.13, 456.05], [0.05, 456.13], [0, 456.15]] : [[0, 455.4], [0.12, 455.8], [0, 456.15]], FC.light, { ends: false });
  let s = p; const Z = []; for (const c of P) { const a = Math.max(s, c - frame), b = Math.min(q, c + frame); if (a > s + 0.02) Z.push([s, a, 1]); Z.push([Math.max(s, a), b, 0]); s = b; } if (s < q - 0.02) Z.push([s, q, 1]);
  const o = P.flatMap((c) => [-1, 1].map((k) => win(c + k * off - half, c + k * off + half, ...y))); for (const [a, b, white] of Z) plane(ctx, F, a, b, 456.15, 457.9, white ? [] : o, white && b - a > 0.3 ? WHITE : {});
  const [e0, e1] = S.BIG.eaves, W = WALLS.c, a = q > W.w && q < W.e ? [p, e0, q] : p > W.w && p < W.e ? [e1, q, p] : [p, q]; plane(ctx, F, a[0], a[1], 457.9, 458.52); if (a.length > 2) plane(ctx, F, Math.min(a[2], a[2] > W.mid ? e1 : e0), Math.max(a[2], a[2] > W.mid ? e1 : e0), 457.9, 458.52, [], WHITE); void B;       // (the eaves of the wing end before pavilion c)
}
/** One wide window of n lights, grey-green bars, set back in the white wall. */
function band(ctx, F, a, b, n) {
  const { B } = ctx, [y0, y1] = S.TWO.y, d = -0.2; B.use('stone'); polyDir(B, [F.P(a, y1, 0), F.P(b, y1, 0), F.P(b, y1, d), F.P(a, y1, d)], FC.render, [0, -1, 0]); for (const [s, q] of [[a, 1], [b, -1]]) polyDir(B, [F.P(s, y0, 0), F.P(s, y1, 0), F.P(s, y1, d), F.P(s, y0, d)], FC.render, [q, 0, 0]);
  for (let k = 0; k < n; k++) pane(B, F, { s0: a + ((b - a) * k) / n, s1: a + ((b - a) * (k + 1)) / n, y0, y1, pane: 'casement', infillCol: [0.8, 0.95, 0.95] }, d);
  B.use('metal'); B.jt = 2; for (let k = 0; k <= n; k++) { const s = Math.min(b - 0.04, Math.max(a + 0.04, a + ((b - a) * k) / n)); fbox(B, F, s - 0.04, s + 0.04, y0, y1, d, d + 0.08, C.light, 'flr'); } fbox(B, F, a, b, y1 - 0.09, y1, d, d + 0.08, C.light, 'fd'); B.jt = 0;
}
/** Pavilions a and b: five windows in three rows between slim shafts, white strips to their corners. */
function pavilion(ctx, key) {
  const { B } = ctx, W = WALLS[key], m = W.mid, F = faceSouth(W.s), Fw = faceSouth(W.s - 0.22), top = 461.18, half = S.FIVE.half, five = [-2, -1, 0, 1, 2].map((k) => [k * S.FIVE.step - half, k * S.FIVE.step + half]), e = 3.95, { low, high, top: up } = S.BAY;
  field(ctx, Fw, m, five, S.ROOF, top, five.flatMap(([a, b]) => [win(m + a, m + b, ...low, { depth: 0.25, noBottom: true }), win(m + a, m + b, ...high, { depth: 0.25 }), win(m + a, m + b, ...up, { depth: 0.25 })]), { edges: [-e, e], d: 0.12, shaft: 0.04 });
  for (const [a, b] of five) panels(ctx, Fw, m + a, m + b);
  for (const [a, b, k] of [[W.w, m - e, 1], [m + e, W.e, -1]]) {
    zones(ctx, F, [[a, b, 0]], up[1], top); plane(ctx, F, k > 0 ? a : a + 0.55, k > 0 ? b - 0.55 : b, S.ROOF, up[1], [], WHITE); zones(ctx, F, [[k > 0 ? b - 0.55 : a, k > 0 ? b : a + 0.55, 0]], S.ROOF, up[1]);
    const s = k > 0 ? b : a; B.use('stone'); polyDir(B, [F.P(s, S.ROOF, 0), F.P(s, top, 0), F.P(s, top, -0.12), F.P(s, S.ROOF, -0.12)], FC.stone, [k, 0, 0]);
  }
}
/** The great hall: white corners; between them the wall steps back over a slanting course, ten windows deep between piers of stone (laser of 2025; photo of 2006). */
function greatHall(ctx) {
  const { B, near } = ctx, H = WALLS.hall, F = faceSouth(H.s), Fw = faceSouth(20.82), Fp = faceSouth(21.33), m = H.mid, [ops, high] = tenWindows(ctx, m);
  for (const [a, b] of [[H.w, m - 10], [m + 10, H.e]]) { plane(ctx, F, a, b, S.ROOF, 468.2, [], WHITE); plane(ctx, F, a, b, 468.2, 469.3); const s = a < m ? b : a; B.use('stone'); polyDir(B, [F.P(s, S.ROOF, 0), F.P(s, 469.3, 0), F.P(s, 469.3, -0.65), F.P(s, S.ROOF, -0.65)], FC.stone, [a < m ? 1 : -1, 0, 0]); }
  plane(ctx, F, m - 10, m + 10, S.ROOF, 457.2); mould(ctx, F, m - 10, m + 10, [[0, 457.2], [-0.39, 457.58], [-0.42, 457.62], [-0.42, 458.2], [-0.52, 458.4], [-0.62, 458.62], [-0.82, 458.83], [-1.04, 458.9], [-1.22, 459]], FC.stone, { ends: false });
  field(ctx, Fw, m, HALF, 458.2, 468.1, ops, { edges: [-10, 10], d: 0.51, shaft: 0.07 }); plane(ctx, Fp, m - 10, m + 10, 468.1, 469.3);
  if (near) { pairsOver(ctx, Fw, high); B.use('stone'); B.jt = 0; for (const [a, b] of HALF) polyDir(B, [Fw.P(m + a, 468.1, 0), Fw.P(m + b, 468.1, 0), Fw.P(m + b, 468.1, 0.51), Fw.P(m + a, 468.1, 0.51)], FC.reveal, [0, -1, 0]); }
  for (const s of S.HALL_PIPES) pipe(ctx, [F.P(s, 469.4, 0.9), F.P(s, 468.3, 0.14), F.P(s, S.ROOF, 0.12)], 0.14);
}
/** Pavilion c: the big window of dark steel between two slim pilasters; over the eaves of the wing a white bay on either side of it. */
function pavilionC(ctx) {
  const { B, near } = ctx, W = WALLS.c, F = faceSouth(W.s), [a, b] = S.BIG.glass, [y0, y1] = S.BIG.y, top = 461.3, d = near ? -S.BIG.deep : 0.02;
  plane(ctx, F, W.w, W.e, 460.95, top); const [[p0, p1], [q0, q1]] = S.BIG.pilasters, Fp = faceSouth(W.s + 0.06); for (const [p, q] of [[p0, p1], [q0, q1]]) plane(ctx, Fp, p, q, y0, 460.95); if (near) { B.use('stone'); for (const [s, k] of [[p0, -1], [q1, 1]]) polyDir(B, [F.P(s, y0, 0), F.P(s, 460.95, 0), F.P(s, 460.95, 0.06), F.P(s, y0, 0.06)], FC.stone, [k, 0, 0]); }
  const [w0, w1, h0, h1] = S.BIG.small, m = (w0 + w1) / 2; plane(ctx, F, W.w, p0, 458.52, 460.95, [win(w0, m - 0.02, h0, h1, { depth: 0.22, pane: 'sash' }), win(m + 0.02, w1, h0, h1, { depth: 0.22, pane: 'sash' })], WHITE); plane(ctx, F, q1, W.e, 458.52, 460.95, [], WHITE);
  B.use('stone'); B.jt = 0; if (near) for (const [s, k] of [[a, 1], [b, -1]]) polyDir(B, [F.P(s, y0, 0.06), F.P(s, 460.95, 0.06), F.P(s, 460.95, d), F.P(s, y0, d)], FC.reveal, [k, 0, 0]);
  const n = 7, w = (b - a) / n; for (let k = 0; k < n; k++) for (const [p, q] of [[y0, 455.2], [455.2, 457.45], [457.45, y1]]) pane(B, F, { s0: a + k * w, s1: a + (k + 1) * w, y0: p, y1: q, pane: 'skylight' }, d);
  B.use('metal'); B.jt = 2; fbox(B, F, a, b, y1, 460.95, d, d + 0.1, FC.iron, 'fdu'); if (!near) { B.jt = 0; return; }
  for (const s of [a + (b - a) / 3, a + (2 * (b - a)) / 3]) fbox(B, F, s - 0.14, s + 0.14, y0, y1, d, d + 0.24, FC.iron, 'flr'); for (const h of [455.2, 457.45]) fbox(B, F, a, b, h - 0.08, h + 0.08, d, d + 0.14, FC.iron, 'fdu'); for (let k = 1; k < 28; k++) { const s = a + ((b - a) * k) / 28; fbox(B, F, s - 0.025, s + 0.025, y0, y1, d, d + 0.07, FC.iron, 'flr'); } B.jt = 0;
}
/** The raised wall of the eastern end, white, with boxes for its blinds; its dark gutter is with the roofs. */
function attic(ctx) {
  const { B, near } = ctx, A = S.ATTIC, F = faceSouth(A.v), [u0, u1] = A.u; plane(ctx, F, u0, u1, ...A.y, A.windows.map(([a, b]) => win(a, b, ...A.light, { pane: 'sash', depth: 0.2 })), WHITE);
  if (near) { B.use('stone'); for (const [a, b] of A.windows) fbox(B, F, a - 0.03, b + 0.03, A.light[1], A.box, 0, 0.09, FC.shutter, 'flrd'); }
  plane(ctx, faceEast(u1), 21.2, A.v, A.y[0], 461.1, [], WHITE); plane(ctx, faceWest(u0), 21.2, A.v, A.y[0], 461.1, [], WHITE);
}
/** Rain pipes, and the struts that hold the roof of the platform: a slim tube from a plate on the wall down to every girder. */
function pipesAndStruts(ctx) {
  if (!ctx.near) return; const { B } = ctx, F = faceSouth(WALLS.wing.s);
  for (const s of S.PIPES) { const over = s > 60 || (s > 41 && s < 57); pipe(ctx, [F.P(s, 458.9, 0.62), F.P(s, 458.35, 0.12), ...(over ? [F.P(s, 456.2, 0.1), F.P(s, 456.1, 0.2), F.P(s, 455.5, 0.2), F.P(s, 455.35, 0.1)] : []), F.P(s, S.ROOF, 0.1)]); }
  B.use('metal'); B.jt = 2; for (const u of LEAN.girders) { if (u < 1 || (u > S.NO_STRUT[0] && u < S.NO_STRUT[1])) continue; const W = faceSouth(wallAt(u)), out = 26.3 - wallAt(u), y = leanAt(u).y - LEAN.fall * (leanAt(u).s - 26.3); B.beam(W.P(u, 455.1, 0.06), W.P(u, y + 0.02, out), 0.07, 0.07, C.strut, [0.01, 1, 0], true); polyDir(B, [W.P(u, 455.3, 0.01), W.P(u, 454.88, 0.01), W.P(u, 454.86, 0.34)], C.strut, [1, 0, 0]); polyDir(B, [W.P(u, 455.3, 0.01), W.P(u, 454.88, 0.01), W.P(u, 454.86, 0.34)], C.strut, [-1, 0, 0]); } B.jt = 0;
}

// ---- under the roof ------------------------------------------------------------------------------------------------------------

/** A pane that shows only n of the 4 columns and m of the 6 rows of the small panes in dark iron. */
function small(B, F, s0, s1, y0, y1, d, n = 4, m = 6) { const was = B.use('glass'); B.jt = 0; B.uvFn = paneUV(F, s0, s0 + ((s1 - s0) * 4) / n, y1 - ((y1 - y0) * 6) / m, y1, 'grid'); rect(B, F, s0, s1, y0, y1, d, C.white); B.uvFn = null; B.use(was); }
const box = ({ B }, F, s0, s1, y0, y1, d0, d1, col, faces = 'flr') => { B.use('metal'); B.jt = 2; fbox(B, F, s0, s1, y0, y1, d0, d1, col, faces); B.jt = 0; };

const FILL = {
  /** Two leaves of dark brown wood with small panes over a panel, a fixed light over them. */
  door(ctx, F, a, b, g, d) {
    const { B } = ctx, m = (a + b) / 2, top = S.HEAD, t = 450.08, k = 448.5; box(ctx, F, a, b, g - 0.3, k, d - 0.02, d, C.panel, 'f'); small(B, F, a + 0.1, b - 0.1, t + 0.1, top - 0.08, d, 4, 2);
    for (const [p, q] of [[a + 0.1, m - 0.06], [m + 0.06, b - 0.1]]) { small(B, F, p + 0.12, q - 0.12, k + 0.02, t - 0.18, d, 3, 4); for (const [x, y] of [[p, p + 0.13], [q - 0.13, q]]) box(ctx, F, x, y, g - 0.02, t - 0.08, d, d + 0.05, C.brown, 'flr'); box(ctx, F, p, q, t - 0.2, t - 0.08, d, d + 0.05, C.brown, 'fd'); box(ctx, F, p, q, k - 0.12, k + 0.06, d, d + 0.05, C.brown, 'fu'); box(ctx, F, p, q, g - 0.02, g + 0.2, d, d + 0.05, C.brown, 'fu'); }
    for (const [p, q] of [[a, a + 0.11], [b - 0.11, b], [m - 0.04, m + 0.04]]) box(ctx, F, p, q, g - 0.3, top, d, d + 0.09, C.brown); box(ctx, F, a, b, t - 0.09, t + 0.12, d, d + 0.11, C.brown, 'fdu'); box(ctx, F, a, b, top - 0.1, top, d, d + 0.09, C.brown, 'fd');
  },
  /** Three lights of dark steel. */
  steel(ctx, F, a, b, y0, y1, d) {
    const n = 3, w = (b - a) / n; for (let k = 0; k < n; k++) pane(ctx.B, F, { s0: a + k * w, s1: a + (k + 1) * w, y0, y1, pane: 'skylight', infillCol: [0.55, 0.6, 0.62] }, d);
    for (let k = 0; k <= n; k++) { const s = Math.min(b - 0.03, Math.max(a + 0.03, a + k * w)); box(ctx, F, s - 0.03, s + 0.03, y0, y1, d, d + 0.07, C.steel); } for (const [p, q, f] of [[y0, y0 + 0.06, 'fu'], [y1 - 0.06, y1, 'fd'], [y0 + 1.52, y0 + 1.58, 'fdu']]) box(ctx, F, a, b, p, q, d, d + 0.07, C.steel, f);
  },
  /** A narrow window of brown wood, its frame of stone stands out a little. */
  sash(ctx, F, a, b, y0, y1, d) {
    pane(ctx.B, F, { s0: a, s1: b, y0, y1, pane: 'casement' }, d); const { B } = ctx; B.use('stone'); for (const [p, q, r, s, f] of [[a - 0.13, a, y0, y1 + 0.13, 'flr'], [b, b + 0.13, y0, y1 + 0.13, 'flr'], [a - 0.13, b + 0.13, y1, y1 + 0.13, 'fud'], [a - 0.18, b + 0.18, y0 - 0.12, y0, 'flrud']]) fbox(B, F, p, q, r, s, 0, 0.05, FC.light, f);
  },
  /** Shop window down to the floor in dark frames, a lit room behind it. */
  shop(ctx, F, a, b, g, d, n = Math.max(2, Math.round((b - a) / 1.6))) {
    const w = (b - a) / n, t = 450.05; for (let k = 0; k < n; k += 2) pane(ctx.B, F, { s0: a + k * w, s1: a + Math.min(n, k + 2) * w, y0: g, y1: S.HEAD, pane: 'shop' }, d);
    for (let k = 0; k <= n; k++) { const s = Math.min(b - 0.04, Math.max(a + 0.04, a + k * w)); box(ctx, F, s - 0.04, s + 0.04, g - 0.1, S.HEAD, d, d + 0.09, C.dark); } for (const [p, q, f] of [[g - 0.1, g + 0.28, 'fu'], [t - 0.05, t + 0.07, 'fdu'], [S.HEAD - 0.12, S.HEAD, 'fd']]) box(ctx, F, a, b, p, q, d, d + 0.07, C.dark, f);
  },
};
/** The wooden porch in the recess of pavilion a: glazed doors in front, glass on its sides, a cornice. */
function porch(ctx, F, a, b, g) {
  const { B } = ctx, [p, q] = S.PORCH.u, D = -S.DEEP, k = S.PORCH.base, top = S.PORCH.top, t = 450.02, wood = C.ochre;
  FILL.shop(ctx, F, a, p, g, D); FILL.shop(ctx, F, q, b, g, D);
  const side = [[faceWest(p), WALLS.wing.s - S.DEEP], [faceEast(q), WALLS.wing.s - S.DEEP]]; for (const [G, v] of side) { small(B, G, v + 0.06, WALLS.wing.s - 0.1, k, t, -0.03, 2, 4); box(ctx, G, v, WALLS.wing.s, g - 0.1, k, -0.03, 0, C.dark, 'f'); box(ctx, G, v, WALLS.wing.s, t, top, -0.03, 0, wood, 'f'); box(ctx, G, WALLS.wing.s - 0.1, WALLS.wing.s, k, t, -0.03, 0, wood, 'f'); }
  const n = 4, w = (q - p) / n; for (let i = 0; i < n; i++) small(B, F, p + i * w + 0.05, p + (i + 1) * w - 0.05, k, t, -0.05, 2, 4); box(ctx, F, p, q, g - 0.1, k, -0.04, 0, C.dark, 'f'); for (let i = 0; i <= n; i++) { const s = Math.min(q - 0.05, Math.max(p + 0.05, p + i * w)); box(ctx, F, s - 0.05, s + 0.05, k, t, -0.05, 0.02, wood); }
  box(ctx, F, p, q, t, 450.38, -0.05, 0.02, wood, 'fd'); box(ctx, F, p - 0.08, q + 0.08, 450.38, top, -0.05, 0.12, wood, 'flrdu'); polyDir(B, [F.P(p, top, -0.05), F.P(q, top, -0.05), F.P(q, top, D), F.P(p, top, D)], wood, [0, 1, 0]);
}
/** One piece [a, b] of the wall under the roof: piers of pale stone and what is between them. */
function ground(ctx, a, b) {
  const { B, near } = ctx, v = wallAt((a + b) / 2), F = faceSouth(v), g = ctx.env.south((a + b) / 2), hall = v !== WALLS.wing.s, L = S.OPENINGS.filter(([p, q]) => p > a - 0.01 && q < b + 0.01), lined = [...EXITS.south, ...HALL_C.out, ...HALL_W.out], sill = { steel: 448.57 };
  const ops = L.map(([p, q, kind, y0 = sill[kind] ?? g - 0.6, y1 = S.HEAD]) => ({ s0: p, s1: q, y0, y1, kind, depth: kind === 'open' ? (near && lined.some(([u]) => Math.abs(u - p) < 0.6) ? DOOR : S.DEEP) : kind === 'steel' ? 0.42 : kind === 'sash' ? 0.2 : kind === 'blind' ? 0.05 : kind === 'recess' ? S.RECESS : S.DEEP, through: true, noBottom: y0 < g }));
  if (!near) { plane(ctx, F, a, b, g - 1.2, S.ROOF, ops.map((o) => (o.kind === 'open' ? { ...o, y0: g, through: false, pane: 'door' } : { ...o, y0: Math.max(o.y0, g), through: false, pane: { door: 'grid', steel: 'skylight', sash: 'casement', blind: null }[o.kind] === undefined ? 'shop' : { door: 'grid', steel: 'skylight', sash: 'casement' }[o.kind], ...(o.kind === 'blind' ? { cut: true } : {}) })), { col: C.pier, jt: 3 }); return; }
  plane(ctx, F, a, b, g - 1.2, S.HEAD + 0.04, ops, { col: C.pier, jt: 3, reveal: C.reveal }); plane(ctx, F, a, b, S.HEAD + 0.04, S.ROOF);
  for (const o of ops) {
    const d = -o.depth, { s0, s1 } = o;
    if (o.kind !== 'open' && o.y0 < g) { B.use('stone'); B.jt = 0; polyDir(B, [F.P(s0, g - 0.004, 0.01), F.P(s1, g - 0.004, 0.01), F.P(s1, g - 0.004, d), F.P(s0, g - 0.004, d)], FC.asphalt, [0, 1, 0]); }
    if (o.kind === 'door') FILL.door(ctx, F, s0, s1, g, d); else if (o.kind === 'steel' || o.kind === 'sash') FILL[o.kind](ctx, F, s0, s1, o.y0, o.y1, d); else if (o.kind === 'shop') FILL.shop(ctx, F, s0, s1, g, d); else if (o.kind === 'porch') porch(ctx, F, s0, s1, g); else if (o.kind === 'recess') { B.use('stone'); B.jt = 0; rect(B, F, s0, s1, g - 0.3, S.HEAD, d, C.back); }
    else if (o.kind === 'blind') { B.use('stone'); B.jt = 0; rect(B, F, s0, s1, g - 0.3, S.HEAD, d, FC.shutter); const [w, y0, y1, key] = S.POSTERS.big; if (!S.POSTERS.boards.some(([p, q]) => p < s1 && q > s0)) poster(ctx, F, (s0 + s1) / 2, key, w, y0, y1, d); }
  }
  for (const u of S.FUNNELS) if (u > a && u < b) funnel(ctx, F, u, g);
  if (!hall) { for (const [u, key] of S.POSTERS.at) if (u > a && u < b) poster(ctx, F, u, key); for (const [p, q, y0, y1, key] of S.POSTERS.boards) if (p > a && q < b) poster(ctx, F, (p + q) / 2, key, q - p, y0, y1, 0.12); }
}
/** A poster in a slim frame. */
function poster(ctx, F, u, key, w = S.POSTERS.w, y0 = S.POSTERS.y[0], y1 = S.POSTERS.y[1], d = 0) { box(ctx, F, u - w / 2, u + w / 2, y0, y1, Math.min(0, d), d + 0.05, C.frame, 'flrdu'); picture(ctx.B, F, u - w / 2 + 0.05, u + w / 2 - 0.05, y0 + 0.05, y1 - 0.05, d + 0.054, key); }
/** Funnel of iron under the roof, a narrow neck, the plate over the pipe. */
function funnel(ctx, F, u, g) {
  const { B } = ctx, R = [[0.3, 451.38], [0.3, 451.2], [0.1, 450.62], [0.1, 450.5]], d = [0.3, 0.3, 0.13, 0.13]; B.use('metal'); B.jt = 2;
  for (let i = 0; i < 3; i++) { const [p, y] = R[i], [q, z] = R[i + 1]; polyDir(B, [F.P(u - p, y, d[i]), F.P(u + p, y, d[i]), F.P(u + q, z, d[i + 1]), F.P(u - q, z, d[i + 1])], C.funnel, [0, -0.3, 1]); for (const k of [-1, 1]) polyDir(B, [F.P(u + k * p, y, 0), F.P(u + k * p, y, d[i]), F.P(u + k * q, z, d[i + 1]), F.P(u + k * q, z, 0)], C.funnel, [k, -0.2, 0]); }
  rect(B, F, u - 0.15, u + 0.15, g - 0.1, 450.52, 0.012, C.plate); B.jt = 0;
}
/** The asphalt from the walls to the slab of platform 1; before the ways out it rises with their floor. */
function apronOf(ctx) {
  const { B, D, env } = ctx, up = [0, 1, 0]; B.use('stone'); B.jt = 0;
  for (const [u0, u1, v, e0, e1, y0, y1] of apron(D)) polyDir(B, [[u0, y0, v], [u1, y1, v], [u1, y1, e1], [u0, y0, e0]], FC.asphalt, up);
  for (const s of slopes(D)) { const y = (u) => slopeAt(s, s.wall, env.ground(u, s.from) + 0.025), [a, b] = [y(s.u0), y(s.u1)]; polyDir(B, [[s.u0, a, s.wall], [s.u1, b, s.wall], [s.u1, s.top, s.to], [s.u0, s.top, s.to]], FC.asphalt, up); for (const [u, h, n] of [[s.u0, a, 1], [s.u1, b, -1]]) polyDir(B, [[u, h, s.wall], [u, s.top, s.wall], [u, s.top, s.to]], FC.asphalt, [n, 0, 0]); }
}

/** Build steps of the front towards the platform, in order. */
export function southTasks(ctx) {
  const W = WALLS, F = faceSouth(W.wing.s), of = (from, to) => S.FIELDS.filter(([a, b]) => a > from - 0.2 && b < to + 0.2).forEach(([a, b, kind]) => (kind === 'bay' ? bay(ctx, F, a, b) : kind === 'wing' ? wing(ctx, F, a, b) : plane(ctx, F, a, b, S.ROOF, 458.52, [], kind === 'render' ? WHITE : {})));
  return [() => { of(W.wing.w, 48); pavilion(ctx, 'a'); pavilion(ctx, 'b'); }, () => of(48, W.hall.w), () => { of(W.hall.e, W.wing.e); attic(ctx); }, () => greatHall(ctx), () => pavilionC(ctx), () => pipesAndStruts(ctx),
    () => { ground(ctx, W.wing.w, 47); ground(ctx, 47, W.hall.w); apronOf(ctx); }, () => { ground(ctx, W.hall.w, W.hall.e); ground(ctx, W.hall.e, 164.6); ground(ctx, 164.6, W.wing.e); }];
}
