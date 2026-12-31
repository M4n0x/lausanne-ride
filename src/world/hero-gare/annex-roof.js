// Roof of the building west of the passenger building (annex-plan.js): eaves with a boarded soffit, tiles that curve up from the gutter and run on under an upper field with a thick dark edge, copper on top,
// a low pyramid over the south-eastern corner, seventeen dormers whose windows stand in a notch of the curved part. Node-safe.
import { makeFace, polyDir, fbox } from './facade.js';
import { SIDES, LOW, LOW_FAR, EDGE, TOP, UP, IN, CHAMFER, PYRAMID, COPPER, DORMERS, BROWS, BROW, meet, ends, on } from './annex-plan.js';
import { AC, PLAIN, BOARDS, skin, sheet, front, member, spindle, hip } from './annex-kit.js';

const W = (w, y) => ({ w, y }), G = (g, y) => ({ g, y }), HALF = 0.88, KEYS = 'wnebs';                                                  // (half the width of a dormer's front and of the notch before it)
const S1 = ['stone', AC.light], L1 = ['metal', AC.fascia, PLAIN], R1 = ['metal', AC.gutter, PLAIN], SOFFIT = ['metal', AC.board, BOARDS], TILE = ['roof', AC.tile];
const EAVES = [[W(0, 456.58), S1], [W(0.03, 456.6), S1], [W(0.05, 456.74), S1], [W(0.1, 456.8), S1], [W(0.13, 456.95), S1], [W(0.15, 457), S1], [W(0.15, 457.28), SOFFIT], [G(0.16, 457), L1], [G(0.16, 456.82), L1], [G(0.11, 456.82), L1], [G(0.11, 456.97), R1], [G(0.02, 456.98), R1], [G(0, 457.03), R1], [G(0, 457.13), R1], [G(0.025, 457.14), R1], [G(0.05, 457.1)]];
const EAVES_FAR = [[W(0, 456.6), S1], [W(0.15, 457.28), SOFFIT], [G(0.12, 456.95), L1], [G(0, 456.9), R1], [G(0, 457.13), R1], [G(0.05, 457.1)]];
const dormersOf = (k) => DORMERS[k] ?? [], cuts = Object.fromEntries(Object.keys(SIDES).map((k) => [k, dormersOf(k).flatMap((q) => [q - HALF, q + HALF])]));
/** Height of the curved part d metres inside the gutter, and the other way round. */
const low = (d, L = LOW) => { let i = 0; while (i < L.length - 2 && d > L[i + 1][0]) i++; const [a, b] = [L[i], L[i + 1]]; return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0]); };
const inside = (y) => { let i = 0; while (i < LOW.length - 2 && y > LOW[i + 1][1]) i++; const [a, b] = [LOW[i], LOW[i + 1]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); };

/** Eaves and the curved part above them. */
export function lowRoof(ctx) {
  const { B, near } = ctx, E = near ? EAVES : EAVES_FAR, R = near ? LOW : LOW_FAR;
  skin(ctx, E.map((r) => r[0]), E.map((r) => r[1]));
  skin(ctx, R.map(([g, y]) => G(g, y)), R.map(() => TILE), near ? { cuts, skip: (k, x, i) => R[i + 1][0] < 1.8 && dormersOf(k).some((q) => Math.abs(x - q) < HALF) } : {});
  // where the eaves stop beside the tower and the turret: a cheek of sheet over their section, up to `to` metres inside
  for (const [k, i, dir, to] of [['w', 1, 1, 1.16], ['s', 0, -1, 1.3], ['n', 1, 1, 1.62], ['e', 0, -1, 1.7]]) {
    const S = SIDES[k], x = S.ends[i], w = S.wall - 0.15, D = [0, 0.05, 0.16, 0.38, 0.67, 0.97, w, 1.16, 1.42, 1.72].filter((d) => d < to - 0.02).sort((a, b) => a - b).concat(to), lo = (d, m) => (m < 0.16 ? 456.82 : m < w ? 457 + (0.28 * (d - 0.16)) / (w - 0.16) : 457.28), hi = (d) => (d < 0.05 ? 457.12 : low(d, R));
    B.use('metal'); B.jt = PLAIN; for (let j = 0; j + 1 < D.length; j++) { const [a, b] = [D[j], D[j + 1]], m = (a + b) / 2; polyDir(B, [on(k, x, a, lo(a, m)), on(k, x, b, lo(b, m)), on(k, x, b, hi(b)), on(k, x, a, hi(a))], AC.lead, [S.t[0] * dir, 0, S.t[1] * dir]); }
  }
  B.use('metal'); B.jt = BOARDS; for (const [k, a, b, to] of [['n', 23.18, 24.04, 2.3], ['e', -1, 0.2, 2.2]]) polyDir(B, [on(k, a, SIDES[k].wall - 0.16, 457.275), on(k, b, SIDES[k].wall - 0.16, 457.275), on(k, b, to, 457.275), on(k, a, to, 457.275)], AC.board, [0, -1, 0]); B.jt = 0;
  if (!near) return;
  for (const c of [['w', 'n'], ['b', 's']]) hip(B, LOW.slice(0, 9).map(([d, y]) => { const p = meet(c[0], d, c[1], d); return [p[0], y, p[1]]; }));
  for (const k of KEYS) { const [a, b] = ends(k, () => 0.8), P = [a + 0.35, ...cuts[k].map((x, i) => x + (i % 2 ? 0.08 : -0.08)), b - 0.35]; for (let i = 0; i < P.length; i += 2) if (P[i + 1] - P[i] > 0.5) rods(B, k, P[i], P[i + 1], 0.72, low(0.72)); }
}
/** Two thin rods that hold the snow, d metres inside the gutter over a slope at the height y. */
function rods(B, k, a, b, d, y) { B.use('metal'); B.jt = PLAIN; for (const [q, h] of [[0, 0.14], [0.03, 0.08]]) B.beam(on(k, a, d - 0.09 + q, y + h - 0.03), on(k, b, d - 0.09 + q, y + h - 0.03), 0.03, 0.03, AC.steel); B.jt = 0; }

// ------------------------------------------------------------------------------------------------------------------------------------------------ the upper field

const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = ([a, b, c], [d, e, f], y) => { const k = a * e - b * d; return [(c * e - f * b) / k, y, (a * f - d * c) / k]; };
/** Line [n, c] (n · [u, v] = c) of a side d metres inside its gutter; 'c' = the cut corner behind the turret, `more` metres behind its place at the height y. */
const line = (k, d, y = 0, more = 0) => (k === 'c' ? [...CHAMFER.n, CHAMFER.at(y) - more] : [...SIDES[k].n, dot(SIDES[k].o, SIDES[k].n) - d]);
const LOOP = [['w', 'n'], ['n', 'c'], ['c', 'e'], ['e', 's'], ['s', 'w']];
/** The corners of the upper field (north-west, both ends of the cut corner, south-east, south-west) at the distance d and the height y. */
const corners = (d, y, more = 0) => LOOP.map(([p, q]) => cross(line(p, d, y, more), line(q, d, y, more), y));

export function highRoof(ctx) {
  const { B, near } = ctx, y0 = UP(EDGE.d), lo = corners(EDGE.d, y0), hi = corners(IN(TOP), TOP), [K, C, M, S2] = PYRAMID.foot.map(([u, v]) => [u, y0, v]), tip = [PYRAMID.tip[0], PYRAMID.tip[1], PYRAMID.tip[2]], H = PYRAMID.hip;
  B.use('roof'); B.jt = 0; const face = (pts, n) => polyDir(B, pts, AC.tile, [n[0], 1, n[1]]);
  face([lo[0], lo[1], hi[1], hi[0]], SIDES.n.n); face([lo[1], lo[2], hi[2], hi[1]], CHAMFER.n); face([lo[2], K, H, hi[3], hi[2]], SIDES.e.n); face([S2, lo[4], hi[4], hi[3], H], SIDES.s.n); face([lo[4], lo[0], hi[0], hi[4]], SIDES.w.n);
  face([K, C, tip], [1, 0]); face([C, M, tip], [0, 1]); face([M, S2, tip], [0, 1]); face([K, tip, H], [0.5, -1]); face([S2, tip, H], [-1, 0.3]);
  // its thick edge, and the shaded strip under it back to the curved part
  const rim = [lo[0], lo[1], lo[2], K, C, M, S2, lo[4]], d = 2.64, u = EDGE.under, back = corners(d, y0, d - EDGE.d), sb = meet('b', d, 's', d), eb = meet('e', d, 'b', d), onS = (p) => { const q = on('s', (p[0] - SIDES.s.o[0]) * SIDES.s.t[0] + (p[2] - SIDES.s.o[1]) * SIDES.s.t[1], d, u); return q; };
  const under = [back[0], back[1], back[2], [eb[0], u, eb[1]], [sb[0], u, sb[1]], onS(M), onS(S2), back[4]];
  rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length], a = under[i], b = under[(i + 1) % rim.length], n = [q[2] - p[2], 0, p[0] - q[0]], k = n[0] * (p[0] + 20) + n[2] * (p[2] - 8) > 0 ? 1 : -1;
    polyDir(B, [[p[0], u, p[2]], [q[0], u, q[2]], q, p], AC.dark, [n[0] * k, 0, n[2] * k]); polyDir(B, [[p[0], u, p[2]], [q[0], u, q[2]], [b[0], u, b[2]], [a[0], u, a[2]]], AC.under, [0, -1, 0]); });
  // copper on top behind a dark border
  const top = corners(COPPER.d, TOP, COPPER.d - IN(TOP)).map((p) => [p[0], COPPER.y, p[2]]), [A, Z] = COPPER.ridge, N = [SIDES.n.n, CHAMFER.n, SIDES.e.n, SIDES.s.n, SIDES.w.n];
  B.use('metal'); hi.forEach((p, i) => { const j = (i + 1) % 5, q = hi[j], n = N[i], y = 465.95; B.jt = PLAIN; polyDir(B, [p, q, [q[0], y, q[2]], [p[0], y, p[2]]], AC.fascia, [n[0], 0, n[1]]); polyDir(B, [[p[0], y, p[2]], [q[0], y, q[2]], top[j], top[i]], AC.patina, [n[0], 1, n[1]]); });
  B.jt = 0; for (const f of [[top[0], top[1], Z], [top[0], Z, A], [top[1], top[2], Z], [top[2], top[3], Z], [top[3], top[4], A], [top[3], A, Z], [top[4], top[0], A]]) polyDir(B, f, AC.patina, [0, 1, 0]);
  for (const [k, x] of BROWS) brow(ctx, k, x);
  if (!near) return;
  const T = { w: 0.13, h: 0.09, up: 0.02, col: AC.roll, mat: 'metal', jt: PLAIN }; hip(B, [A, Z], T); for (const [p, q] of [[0, A], [1, Z], [2, Z], [3, Z], [4, A]]) hip(B, [top[p], q], T);
  const s6 = corners(6.4, UP(6.4)); for (const l of [[lo[0], hi[0]], [lo[1], hi[1]], [lo[2], hi[2]], [H, hi[3]], [s6[4], hi[4]], [C, tip], [S2, tip], [K, tip]]) hip(B, l);
  spindle(B, [tip[0], tip[2]], [[0.24, 462.5], [0.17, 462.62], [0.17, 462.9], [0.21, 462.93], [0.06, 462.98], [0.16, 463.14], [0.2, 463.33], [0.13, 463.54], [0.05, 463.62], [0.035, 463.72], [0, 463.95]], 8, AC.copper);
  const along = (k, p) => (p[0] - SIDES[k].o[0]) * SIDES[k].t[0] + (p[2] - SIDES[k].o[1]) * SIDES[k].t[1]; rods(B, 'n', along('n', lo[0]) + 0.9, along('n', lo[1]) - 0.9, 2.8, UP(2.8)); rods(B, 's', along('s', lo[4]) + 5, along('s', S2) - 0.4, 2.8, UP(2.8)); rods(B, 'e', along('e', lo[2]) + 0.6, along('e', K) - 0.6, 2.8, UP(2.8));
  spindle(B, [-14.5, 13.6], [[0.17, 463.4], [0.17, 463.98], [0.25, 464], [0.05, 464.18], [0, 464.2]], 8, AC.hip);
}
/** Low window under a brow of tiles: the slope rises like an eyelid over a dark front with a white frame. */
function brow({ B, near }, k, x) {
  const S = SIDES[k], { from: d0, to: d1, h: H, half } = BROW, n = near ? 10 : 4, h = (t) => (H / 2) * (1 + Math.cos(Math.PI * t)), y = UP(d0), out = [S.n[0], 0, S.n[1]], P = (t, d, z) => on(k, x + half * t, d, z);
  for (let i = 0; i < n; i++) {
    const [a, b] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n], f = d0 - 0.07; B.use('roof'); polyDir(B, [P(a, f, y + h(a)), P(b, f, y + h(b)), P(b, d1, UP(d1) + 0.006), P(a, d1, UP(d1) + 0.006)], AC.tile, [S.n[0], 1, S.n[1]]);
    polyDir(B, [P(a, d0, y - 0.06), P(b, d0, y - 0.06), P(b, d0, y + h(b) - 0.05), P(a, d0, y + h(a) - 0.05)], AC.under, out); if (!near) continue;
    polyDir(B, [P(a, f, y + h(a) - 0.06), P(b, f, y + h(b) - 0.06), P(b, f, y + h(b)), P(a, f, y + h(a))], AC.hip, out); polyDir(B, [P(a, f, y + h(a) - 0.06), P(b, f, y + h(b) - 0.06), P(b, d0, y + h(b) - 0.06), P(a, d0, y + h(a) - 0.06)], AC.under, [0, -1, 0]);
  }
  if (!near) return; const F = makeFace(P(0, d0, 0)[0], P(0, d0, 0)[2], S.t[0], S.t[1], S.n[0], S.n[1]); for (const s of [-0.56, -0.19, 0.19, 0.56]) member(B, F, s - 0.02, s + 0.02, y, y + h(s / half) - 0.06, 0.002, 0.03, AC.white, 'flr'); member(B, F, -0.95, 0.95, y - 0.02, y + 0.05, 0.002, 0.04, AC.white, 'flru');
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ dormers

/** One dormer at the place q of a side: hipped roof with a finial over a board of sheet that is cut out like an arch, a second tier of tiles at both sides, pale frame, white window; before it a notch in the tiles. */
function dormer(ctx, side, q) {
  const { B, near } = ctx, S = SIDES[side], P = (x, d, y) => on(side, q + x, d, y), F = (d) => { const o = on(side, q, d, 0); return makeFace(o[0], o[2], S.t[0], S.t[1], S.n[0], S.n[1]); }, dir = (l, u, o) => [S.t[0] * l + S.n[0] * o, u, S.t[1] * l + S.n[1] * o], K = [-1, 1];
  const roof = (pts, d, col = AC.tile) => { B.use('roof'); B.jt = 0; polyDir(B, pts, col, d); }, lead = (pts, d, col = AC.lead) => { B.use('metal'); B.jt = PLAIN; polyDir(B, pts, col, d); B.jt = 0; };
  roof([P(-0.74, 0.48, 460.47), P(0.74, 0.48, 460.47), P(0, 1.33, 461.3)], dir(0, 1, 1)); for (const k of K) { const a = P(0.74 * k, 0.48, 460.47), b = P(0.52 * k, 2.33, 460.72); roof([a, P(0, 1.33, 461.3), P(0, 3.11, 461.3), b], dir(k, 1, 0)); roof([a, b, P(0.74 * k, 2.33, 460.47)], dir(k, 1, 0)); }
  const L = near ? [[0.64, 460.38], [0.76, 460.22], [0.9, 460], [1.05, 459.74], [1.27, 459.55]] : [[0.64, 460.38], [1.05, 459.78], [1.27, 459.55]], to = (y) => inside(y) + 0.04, f = near ? 0.7 : 0.86;
  for (const k of K) for (let i = 0; i + 1 < L.length; i++) { const [[a, y], [b, z]] = [L[i], L[i + 1]]; roof([P(k * a, f, y), P(k * b, f, z), P(k * b, to(z), z), P(k * a, to(y), y)], dir(k * (y - z), b - a, 0)); }
  if (!near) {
    lead([P(-1.09, 0.88, 459.2), P(1.09, 0.88, 459.2), P(1.09, 0.88, 459.6), P(0.64, 0.88, 460.42), P(-0.64, 0.88, 460.42), P(-1.09, 0.88, 459.6)], dir(0, 0, 1)); lead([P(-1.09, 0.88, 459.2), P(1.09, 0.88, 459.2), P(1.09, 1.8, 459.2), P(-1.09, 1.8, 459.2)], dir(0, -1, 0), AC.red);
    B.use('stone'); polyDir(B, [P(-HALF, 1.12, 458), P(HALF, 1.12, 458), P(HALF, 1.12, 459.25), P(-HALF, 1.12, 459.25)], AC.light, dir(0, 0, 1)); for (const k of K) lead([P(k * HALF, 1.12, 458), P(k * HALF, 1.12, 459.2), P(k * HALF, 1.8, 459.2)], dir(k, 0, 0)); sheet(B, F(1.12), -0.56, 0.56, 458.05, 459.2, 0.03, 'leaves'); return;
  }
  // under the hipped roof: its edge, then three steps
  for (const [a, b] of [[P(-0.74, 0.48, 0), P(0.74, 0.48, 0)], [P(-0.74, 0.48, 0), P(-0.74, 2.3, 0)], [P(0.74, 0.48, 0), P(0.74, 2.3, 0)]]) { const l = a[0] === b[0] && a[2] === b[2] ? 0 : 1, m = [(a[0] + b[0]) / 2 - P(0, 1.4, 0)[0], (a[2] + b[2]) / 2 - P(0, 1.4, 0)[2]]; if (l) roof([[a[0], 460.41, a[2]], [b[0], 460.41, b[2]], [b[0], 460.47, b[2]], [a[0], 460.47, a[2]]], [m[0], 0, m[1]], AC.dark); }
  roof([P(-0.74, 0.48, 460.41), P(0.74, 0.48, 460.41), P(0.74, 2.3, 460.41), P(-0.74, 2.3, 460.41)], [0, -1, 0], AC.under);
  B.use('metal'); B.jt = PLAIN; for (const [x, d, y, z] of [[0.66, 0.56, 460.33, 460.41], [0.62, 0.62, 460.23, 460.33], [0.58, 0.69, 460.12, 460.23]]) fbox(B, F(0.78), -x, x, y, z, 0, 0.78 - d, AC.fascia, 'flrd'); B.jt = 0;
  // the second tier: edge of its tiles, a board under them, its shaded underside
  for (const k of K) {
    for (let i = 0; i + 1 < L.length; i++) { const [[a, y], [b, z]] = [L[i], L[i + 1]]; roof([P(k * a, 0.7, y - 0.06), P(k * b, 0.7, z - 0.06), P(k * b, 0.7, z), P(k * a, 0.7, y)], dir(0, 0, 1), AC.hip); lead([P(k * (a - 0.03), 0.74, y - 0.18), P(k * (b - 0.05), 0.74, z - 0.16), P(k * (b - 0.02), 0.74, z - 0.06), P(k * a, 0.74, y - 0.06)], dir(0, 0, 1), AC.fascia); }
    const e = L[L.length - 1]; roof([P(k * e[0], 0.7, e[1] - 0.06), P(k * e[0], to(e[1]), e[1] - 0.06), P(k * e[0], to(e[1]), e[1]), P(k * e[0], 0.7, e[1])], dir(k, 0, 0), AC.hip); lead([P(k * 1.09, 0.7, e[1] - 0.06), P(k * e[0], 0.7, e[1] - 0.06), P(k * e[0], to(e[1]), e[1] - 0.06), P(k * 1.09, to(e[1]), e[1] - 0.06)], [0, -1, 0], AC.fascia);
    lead([P(k * 1.09, 0.78, 459.19), P(k * 1.09, 1.95, 459.19), P(k * 1.09, 1.95, 459.5), P(k * 1.09, 0.78, 459.5)], dir(k, 0, 0)); lead([P(k * 0.75, 0.78, 459.19), P(k * 1.09, 0.78, 459.19), P(k * 1.09, 1.8, 459.19), P(k * 0.75, 1.8, 459.19)], [0, -1, 0], AC.red);
    member(B, F(1.16), k > 0 ? 0.89 : -1, k > 0 ? 1 : -0.89, 458.97, 459.19, 0, 0.34, AC.red, 'flrd');
  }
  // the board with its arch, and the soffit from there back to the frame
  const O = [[0, 460.12], [0.58, 460.12], [1.09, 459.42], [1.09, 459.19]], len = O.slice(1).map((p, i) => Math.hypot(p[0] - O[i][0], p[1] - O[i][1])), all = len.reduce((a, b) => a + b, 0), rim = (s) => { let i = 0; s *= all; while (i < 2 && s > len[i]) s -= len[i++]; const t = Math.min(1, s / len[i]); return [O[i][0] + (O[i + 1][0] - O[i][0]) * t, O[i][1] + (O[i + 1][1] - O[i][1]) * t]; }, arc = (s) => [0.75 * Math.sin((s * Math.PI) / 2), 459.19 + 0.73 * Math.cos((s * Math.PI) / 2)], n = 7;
  for (const k of K) for (let i = 0; i < n; i++) { const [a, b, c, d] = [arc(i / n), arc((i + 1) / n), rim((i + 1) / n), rim(i / n)], g = (p, z) => P(k * p[0], z, p[1]); lead([g(a, 0.78), g(b, 0.78), g(c, 0.78), g(d, 0.78)], dir(0, 0, 1)); lead([g(a, 0.78), g(b, 0.78), g(b, 1.16), g(a, 1.16)], dir(-k * (a[0] + b[0]), -1, 0), AC.red); }
  // frame, window, cheeks; the notch before them
  front(ctx, F(1.16), -HALF, HALF, 457.5, 459.98, [{ kind: 'arch', s0: -0.58, s1: 0.58, y0: 457.62, y1: 459.75, arch: 0.58, bar: 459.1, box: 0.03, depth: 0.28, seg: 10 }], { col: AC.light });
  const slope = [[1.16, 458.2], [1.42, 458.66], [1.72, 459.16], [2, 459.68]], foot = [[1.16, 458.2], [0.97, 457.9], [0.67, 457.57], [0.38, 457.35], [0.05, 457.1]];
  for (const k of K) { for (let i = 0; i < 3; i++) lead([P(k * HALF, 1.16, 459.6), P(k * HALF, ...slope[i]), P(k * HALF, ...slope[i + 1])], dir(k, 0, 0)); for (let i = 0; i < 4; i++) roof([P(k * HALF, 1.16, 457.6), P(k * HALF, ...foot[i]), P(k * HALF, ...foot[i + 1])], dir(-k, 0, 0), AC.notch); }
  roof([P(-HALF, 0.05, 457.1), P(HALF, 0.05, 457.1), P(HALF, 1.16, 457.6), P(-HALF, 1.16, 457.6)], dir(0, 2, 1));
  for (const k of K) hip(B, [P(0.74 * k, 0.48, 460.47), P(0, 1.33, 461.3)], { w: 0.14, h: 0.09, up: 0.02 }); hip(B, [P(0, 1.33, 461.3), P(0, 3, 461.3)], { w: 0.14, h: 0.09, up: 0.01 });
  const c = P(0, 1.33, 0); spindle(B, [c[0], c[2]], [[0.15, 461.22], [0.07, 461.4], [0.03, 461.7], [0.022, 462.12], [0.06, 462.2], [0.045, 462.3], [0, 462.34]], 5, AC.copper);
}
export const dormerTasks = (ctx) => ['n', 's', 'web'].map((g) => () => { for (const k of g) for (const q of dormersOf(k)) dormer(ctx, k, q); });
