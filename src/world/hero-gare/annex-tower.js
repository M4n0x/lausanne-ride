// The two towers of the building west of the passenger building (annex-plan.js): the square one over the platform with wide windows, a roof in two steps and an urn; the round one at the square with three
// bays, balusters, oval windows, a bell of tiles that turns six-sided, an open lantern of copper on six posts and a spire. Node-safe.
import { makeFace, polyDir, fbox, rect } from './facade.js';
import { zones } from './fronts.js';
import { TOWER, TURRET, A } from './annex-plan.js';
import { AC, PLAIN, BANDS, front, glaze, sheet, keystone, member, spindle, hip } from './annex-kit.js';

const R1 = ['metal', AC.gutter, PLAIN], S1 = ['stone', AC.trim], TILE = ['roof', AC.tile];

export function tower(ctx) {
  const { B, near } = ctx, T = TOWER, [a0, a1] = T.a, [b0, b1] = T.b, y0 = T.foot - 0.06;
  const S = makeFace(...A(0, b1), 0.9934, 0.1147, -0.1147, 0.9934), Wf = makeFace(...A(a0, 0), -0.1147, 0.9934, -0.9934, -0.1147), E = makeFace(...A(a1 + 0.05, 0), -0.1147, 0.9934, 0.9934, 0.1147), Nf = makeFace(...A(0, b0 - 0.05), 0.9934, 0.1147, 0.1147, -0.9934);
  for (const [F, s0, s1, P] of [[S, a0, a1, T.s], [Wf, b0, b1, T.w]]) {
    const win = [{ kind: 'white', s0: P.upper[0], s1: P.upper[1], y0: P.upper[2], y1: P.upper[3], depth: 0.28 }, { kind: 'white', s0: P.lower[0], s1: P.lower[1], y0: P.lower[2], y1: P.lower[3], bar: 454.94, grille: true, depth: 0.28 }];
    if (!near) { front(ctx, F, s0, s1, y0, T.wall, win); continue; }
    const k = P.parts.indexOf(null), left = P.parts.slice(0, k), right = P.parts.slice(k + 1), m0 = left[left.length - 1][1], m1 = right[0][0], e0 = left.pop(), e1 = right.shift();
    zones(ctx, F, [...left, [e0[0], m0 - 0.01, e0[2]], [m0 - 0.01, m0, 0]], y0, T.wall, { jt: 0, col: AC.south }); zones(ctx, F, [[m1, m1 + 0.01, 0], [m1 + 0.01, e1[1], e1[2]], ...right], y0, T.wall, { jt: 0, col: AC.south }); front(ctx, F, m0, m1, y0, T.wall, win);
    // ledges under and over the upper window, a fluted capital, a thin frame round the panel between the floors
    const [w0, w1] = P.upper, [c0, c1] = P.cap, box = (a, b, y, z, d0, d1, f = 'flrud', col = AC.light) => { B.use('stone'); fbox(B, F, a, b, y, z, d0, d1, col, f); };
    box(w0 - 0.08, w1 + 0.08, P.upper[2] - 0.1, P.upper[2], 0, 0.09); box(w0 - 0.04, w1 + 0.04, P.upper[2] - 0.2, P.upper[2] - 0.15, 0, 0.05); box(w0 - 0.1, w1 + 0.1, 459, 459.1, 0, 0.1); box(c0, c1, 459.1, T.wall, 0, 0.12, 'flr'); for (let i = 0; i < 3; i++) { const s = c0 + ((c1 - c0) * (i + 0.5)) / 3; box(s - 0.045, s + 0.045, 459.12, T.wall - 0.03, 0.12, 0.16, 'flrud'); }
    for (const [a, b, y, z] of [[w0, w1, 456.08, 456.13], [w0, w1, 457.28, 457.33], [w0, w0 + 0.05, 456.13, 457.28], [w1 - 0.05, w1, 456.13, 457.28]]) box(a, b, y, z, 0, 0.03); rect(B, F, w0 + 0.05, w1 - 0.05, 456.13, 457.28, 0.006, AC.panel); box(w0 - 0.05, w1 + 0.05, P.lower[3], P.lower[3] + 0.08, 0, 0.06);
  }
  front(ctx, E, b0 - 0.05, b1 + 0.05, 456.8, T.wall, []); front(ctx, E, b1 - 0.3, b1 + 0.05, y0, 456.8, []); front(ctx, Nf, a0 - 0.05, a1 + 0.05, 456.8, T.wall, []);
  polyDir(B, [Wf.P(b0 - 0.05, y0, 0), Wf.P(b0 - 0.05, y0, 0.05), Wf.P(b0 - 0.05, 456.8, 0.05), Wf.P(b0 - 0.05, 456.8, 0)], AC.south, Nf.N);
  // eaves, gutter, the two steps of the roof
  const g = T.gutter, low = near ? T.low : T.low.filter((r, i) => i % 3 === 0), rows = [...(near ? [[3.15, 2.75, 459.5], [3.19, 2.79, 459.52], [3.21, 2.81, 459.64], [3.3, 2.9, 459.7], [3.34, 2.94, 459.8], [3.52, 3.1, 459.86], [3.56, 3.14, 459.95], [3.8, 3.36, 460], [4.24, 3.78, 460.06]] : [[3.15, 2.75, 459.5], [4.24, 3.78, 460.05]]).map((r) => [r, S1]), [[4.3, 3.84, 460.08], R1], ...(near ? [[[4.38, 3.91, 460.24], R1]] : []), [g, R1], ...low.map((r) => [r, TILE]), [[2.35, 2.08, 463.6], ['roof', AC.dark]], ...T.high.map((r) => [r, TILE])];
  const at = (r, i) => { const [x, z] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4], p = A(T.tip[0] + x * r[0], T.tip[1] + z * r[1]); return [p[0], r[2], p[1]]; }, N = [[0.1147, -0.9934], [0.9934, 0.1147], [-0.1147, 0.9934], [-0.9934, -0.1147]];
  for (let k = 0; k + 1 < rows.length; k++) { const [p, st] = rows[k], q = rows[k + 1][0], [mat, col, jt = 0] = st, dark = p === low[low.length - 1]; B.use(mat); B.jt = jt; for (let i = 0; i < 4; i++) { const n = N[i], h = q[2] - p[2], out = i % 2 ? q[0] - p[0] : q[1] - p[1]; polyDir(B, [at(p, i), at(p, i + 1), at(q, i + 1), at(q, i)], dark ? AC.under : col, [n[0] * h, -out, n[1] * h]); } } B.jt = 0;
  { const r = T.high[T.high.length - 1]; B.use('metal'); B.jt = PLAIN; polyDir(B, [0, 1, 2, 3].map((i) => at(r, i)), AC.copper, [0, 1, 0]); B.jt = 0; }
  if (!near) return;
  for (let i = 0; i < 4; i++) { hip(B, T.low.slice(1, 9).map((r) => at(r, i))); hip(B, T.high.slice(0, 5).map((r) => at(r, i))); B.use('metal'); B.jt = PLAIN; for (const [d, h] of [[0.1, 0.16], [0.13, 0.09]]) { const r = [T.low[1][0] - 0.0 + d - 0.1, T.low[1][1] + d - 0.1, 460.5 + h]; B.beam(at(r, i), at(r, i + 1), 0.03, 0.03, AC.steel); } B.jt = 0; }
  const u = A(...T.tip), y = T.urn; spindle(B, u, [[0.17, y - 0.1], [0.12, y + 0.06], [0.12, y + 0.2], [0.16, y + 0.23], [0.05, y + 0.28], [0.15, y + 0.43], [0.18, y + 0.62], [0.11, y + 0.82], [0.045, y + 0.89], [0.03, y + 0.98], [0, y + 1.24]], 8, AC.copper);
  // low windows to the south and west: the tiles rise over them like an eyelid. [face, middle, which half width of the roof, half of the brow, its front (metres from the tip), roof there, rise]
  const half = (h, i) => { const L = T.low; let k = 0; while (k < L.length - 2 && h > L[k + 1][2]) k++; return L[k][i] + ((L[k + 1][i] - L[k][i]) * (h - L[k][2])) / (L[k + 1][2] - L[k][2]); };
  for (const [F0, c, j, w, f, h0, rise] of [[S, T.tip[0], 1, ...T.s.brow], [Wf, T.w.brow[4], 0, ...T.w.brow]]) {
    const wall = j ? b1 - T.tip[1] : T.tip[0] - a0, n = 12, pane = f - 0.14, base = h0 + 0.06, lid = (t) => h0 + (rise / 2) * (1 + Math.cos(Math.PI * t)), P = (t, h, r) => F0.P(c + w * t, h, r - wall), t = (i) => -1 + (2 * i) / n;
    const back = (x) => { const l = lid(x); let h = l; while (h < l + 1.2 && f - (h - l) / 0.7 > half(h, j)) h += 0.01; return P(x, h, half(h, j) - 0.005); }, in_ = (x) => Math.max(base, lid(x) - 0.06);
    for (let i = 0; i < n; i++) {
      const [a, b] = [t(i), t(i + 1)]; B.use('roof'); B.jt = 0; polyDir(B, [P(a, lid(a), f + 0.01), P(b, lid(b), f + 0.01), ...(i + 1 < n ? [back(b)] : []), ...(i ? [back(a)] : [])], AC.tile, [F0.N[0], 1.2, F0.N[2]]);
      polyDir(B, [P(a, lid(a) - 0.06, f), P(b, lid(b) - 0.06, f), P(b, lid(b), f + 0.01), P(a, lid(a), f + 0.01)], AC.hip, F0.N); polyDir(B, [P(a, lid(a) - 0.06, f), P(b, lid(b) - 0.06, f), P(b, lid(b) - 0.06, pane), P(a, lid(a) - 0.06, pane)], AC.under, [0, -1, 0]);
      if (in_(a) > base || in_(b) > base) sheet(B, F0, c - w, c + w, base, base + rise, pane - wall, 'dark', [[c + w * a, base], [c + w * b, base], ...(in_(b) > base ? [[c + w * b, in_(b)]] : []), ...(in_(a) > base ? [[c + w * a, in_(a)]] : [])]);
    }
    for (const x of [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]) if (in_(x / w) > base + 0.1) member(B, F0, c + x - 0.013, c + x + 0.013, base, in_(x / w), pane - wall, pane - wall + 0.015, AC.white, 'f');
    { const y = h0 + 0.52, x = (w * Math.acos((2 * (y + 0.06 - h0)) / rise - 1)) / Math.PI; member(B, F0, c - x, c + x, y - 0.013, y + 0.013, pane - wall, pane - wall + 0.016, AC.white, 'f'); }
  }
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ the round one

const RAD = Math.PI / 180, C = TURRET.c, at = (q, y, r) => [C[0] + r * Math.sin(q * RAD), y, C[1] - r * Math.cos(q * RAD)], dir = (q) => [Math.sin(q * RAD), 0, -Math.cos(q * RAD)];
/** Plane square to the direction q, r metres from the axis; its s runs with q. */
const planeAt = (q, r) => makeFace(...[0, 2].map((i) => at(q, 0, r)[i]), Math.cos(q * RAD), Math.sin(q * RAD), Math.sin(q * RAD), -Math.cos(q * RAD));
/** Directions from a to b, no more than `step` degrees apart, all marks among them. */
const fan = (a, b, marks = [], step = 7.5) => { const M = [a, ...marks.filter((m) => m > a + 0.2 && m < b - 0.2).sort((p, q) => p - q), b], out = [a]; for (let i = 0; i + 1 < M.length; i++) { const n = Math.ceil((M[i + 1] - M[i]) / step - 1e-6); for (let k = 1; k <= n; k++) out.push(M[i] + ((M[i + 1] - M[i]) * k) / n); } return out; };
/** Shell round the axis through the directions Q: outline [radius, height] from its foot, out and up, softly shaded; skip(q, y): holes. */
function shell({ B }, Q, prof, col, { mat = 'stone', jt = 0, uv = null, skip = null } = {}) {
  B.use(mat); B.jt = jt; let l = 0;
  for (let j = 0; j + 1 < prof.length; j++) {
    const [r, y] = prof[j], [s, z] = prof[j + 1], L = Math.hypot(s - r, z - y), P = B.p; P.grow(2 * Q.length, 6 * Q.length); const P0 = B.p.n;
    for (const q of Q) { const d = dir(q), n = [(d[0] * (z - y)) / L, (r - s) / L, (d[2] * (z - y)) / L]; B.v(at(q, y, r), n, col, uv ? uv(q * RAD * r, y) : [q * RAD * r, l]); B.v(at(q, z, s), n, col, uv ? uv(q * RAD * r, z) : [q * RAD * r, l + L]); } l += L;
    for (let i = 0; i + 1 < Q.length; i++) { if (skip?.((Q[i] + Q[i + 1]) / 2, (y + z) / 2)) continue; const b = P0 + 2 * i, X = B.p; for (const k of [b + 2, b, b + 1, b + 2, b + 1, b + 3]) X.idx[X.ni++] = k; }
  }
  B.jt = 0;
}
/** Curved plate on the wall: from q0 to q1, y0 to y1, radius r to s. */
function plate(ctx, q0, q1, y0, y1, r, s, col = AC.light) {
  shell(ctx, fan(q0, q1), [[r, y0], [s, y0], [s, y1], [r, y1]], col); const { B } = ctx, t = (q, k) => [Math.cos(q * RAD) * k, 0, Math.sin(q * RAD) * k]; B.use('stone');
  for (const [q, k] of [[q0, -1], [q1, 1]]) polyDir(B, [at(q, y0, r), at(q, y0, s), at(q, y1, s), at(q, y1, r)], col, t(q, k));
}
/** Radius of the roof in the direction q at the height y: a circle at its foot, a hexagon above. */
const roofR = (q, y) => { if (y < 460.5) return TURRET.round; const d = ((q - TURRET.bays[0] + 30 + 720) % 60) - 30; return Math.min(TURRET.round, TURRET.flat(y) / Math.cos(d * RAD)); };

export function turretWalls(ctx) {
  const { B, near } = ctx, T = TURRET, wide = (w, r) => Math.asin(w / r) / RAD, floors = [[T.low, 0.7, 448.6, 451.92, 450.5], [T.high, 0.725, 453.62, 456.18, 455.02]], step = near ? 7.5 : 15, all = fan(T.from, T.to, [], step);
  shell(ctx, all, [[T.low + 0.25, 446.6], [T.low + 0.22, 448.1], [T.low + 0.1, 448.4], [T.low + 0.03, 448.48], [T.low, T.plinth]], AC.plinth);
  for (const [i, [r, w, y0, y1]] of floors.entries()) {
    const h = wide(w, r), Q = near ? fan(T.from, T.to, T.bays.flatMap((c) => [c - h, c + h])) : all, hole = (q, y) => near && y > y0 && y < y1 && T.bays.some((c) => Math.abs(q - c) < h), f = i ? T.wall : 452.5;
    shell(ctx, Q, [[r, i ? 452.9 : T.plinth], ...(near ? [[r, y0], [r, y1]] : []), [r, f]], i ? AC.south : AC.stone, { skip: hole, ...(i ? {} : { jt: BANDS, uv: (s, y) => [s, (y - 451.75) / 0.34] }) });
    for (const c of T.bays) {
      const F = planeAt(c, near ? r * Math.cos(h * RAD) - 0.22 : r + 0.015); glaze(ctx, F, { kind: 'wood', s0: -w, s1: w, y0, y1, bar: floors[i][4] }, 0); if (!near) continue;
      B.use('stone'); for (const k of [-1, 1]) polyDir(B, [at(c + k * h, y0, r), at(c + k * h, y1, r), F.P(k * w, y1, 0), F.P(k * w, y0, 0)], AC.reveal, [-F.t[0] * k, 0, -F.t[1] * k]); for (const [y, u] of [[y0, 1], [y1, -1]]) polyDir(B, [...fan(c - h, c + h).map((q) => at(q, y, r)), F.P(w, y, 0), F.P(-w, y, 0)], AC.reveal, [0, u, 0]);
      const e = h + 3.2; plate(ctx, c - e, c - h, y0, y1, r, r + 0.05); plate(ctx, c + h, c + e, y0, y1, r, r + 0.05); plate(ctx, c - e, c + e, y1, y1 + 0.19, r, r + 0.06);
    }
  }
  // course between the floors
  shell(ctx, all, near ? [[3.7, 452.45], [3.75, 452.5], [3.77, 452.6], [3.84, 452.68], [3.86, 452.8], [3.86, 452.92], [3.6, 452.97]] : [[3.7, 452.45], [3.86, 452.8], [3.6, 452.97]], AC.light);
  // hollow cornice and gutter under the roof
  const ring = fan(-80, 130, [], step); shell(ctx, ring, near ? [[3.6, 459.55], [3.66, 459.57], [3.68, 459.7], [3.74, 459.76], [3.78, 459.86], [3.95, 460.02], [4.12, 460.12], [4.23, 460.16]] : [[3.6, 459.6], [4.23, 460.16]], AC.trim); shell(ctx, ring, near ? [[4.23, 460.16], [4.31, 460.18], [4.35, 460.3], [4.35, 460.41], [4.3, 460.42]] : [[4.23, 460.16], [4.35, 460.41], [4.3, 460.42]], AC.gutter, { mat: 'metal', jt: PLAIN });
  for (const c of T.bays) oval(ctx, planeAt(c, T.high), 457.95);
  if (!near) return;
  for (const c of T.bays) {
    const F = planeAt(c, T.low); keystone(ctx, F, 0, 451.95, 452.9, 0.16, 0.25, 0.09, 0.17);
    for (const k of [-1, 1]) { const s = (a, b) => (k > 0 ? [c + a, c + b] : [c - b, c - a]); plate(ctx, ...s(12.9, 17.1), 453.6, 456.5, T.high, T.high + 0.07); plate(ctx, ...s(20.1, 22.1), 453, 459.56, T.high, T.high + 0.05); plate(ctx, ...s(15.4, 18.4), 457, 459.56, T.high, T.high + 0.045); const x = k * 0.92; keystone(ctx, planeAt(c, T.high * Math.cos(15 * RAD)), x, 456.02, 456.56, 0.07, 0.09, 0.08, 0.24); }
    shell(ctx, fan(c - 18.5, c + 18.5), [[3.6, 456.5], [3.7, 456.55], [3.72, 456.68], [3.84, 456.74], [3.87, 456.86], [3.6, 456.93]], AC.light);
    // balusters under the window
    plate(ctx, c - 17, c + 17, 453.48, 453.6, T.high, 3.8); for (let k = 0; k < 8; k++) { const p = at(c - 14.7 + 4.2 * k, 0, 3.73); spindle(B, [p[0], p[2]], [[0.05, 452.94], [0.03, 453.05], [0.062, 453.18], [0.03, 453.38], [0.05, 453.48]], 5, AC.light, { mat: 'stone', jt: 0 }); }
  }
}
/** Oval window with a wide moulded frame, on the plane F at the height y. */
function oval(ctx, F, y) {
  const { B, near } = ctx, n = near ? 16 : 10, P = (k, a, b) => { const t = (2 * Math.PI * k) / n; return [a * Math.sin(t), y + b * Math.cos(t)]; }, E = [[0.42, 0.6, 0.015], [0.42, 0.6, 0.09], [0.52, 0.71, 0.13], [0.64, 0.83, 0.12], [0.76, 0.95, 0.09], [0.78, 0.97, -0.12]];
  sheet(B, F, -0.42, 0.42, y - 0.6, y + 0.6, 0.015, 'cross', Array.from({ length: n }, (_, k) => P(k, 0.42, 0.6))); if (!near) return;
  B.use('stone'); B.jt = 0;
  for (let j = 0; j + 1 < E.length; j++) for (let k = 0; k < n; k++) { const [a, b, d] = E[j], [a2, b2, e] = E[j + 1], t = (2 * Math.PI * (k + 0.5)) / n, V = (i, p, q, z) => { const [s, h] = P(i, p, q); return F.P(s, h, z); }, r = d - e, w = Math.hypot(a2 - a, b2 - b); polyDir(B, [V(k, a, b, d), V(k + 1, a, b, d), V(k + 1, a2, b2, e), V(k, a2, b2, e)], AC.light, [F.t[0] * Math.sin(t) * r + F.N[0] * w, Math.cos(t) * r, F.t[1] * Math.sin(t) * r + F.N[2] * w]); }
  keystone(ctx, F, 0, y + 0.78, 459.56, 0.1, 0.16, 0.14, 0.17); for (const k of [-1, 1]) fbox(B, F, k > 0 ? 0.66 : -0.86, k > 0 ? 0.86 : -0.66, y - 0.86, y - 0.6, -0.12, 0.08, AC.light, 'flrud');
}

export function turretRoof(ctx) {
  const { B, near } = ctx, T = TURRET, rows = near ? T.rows : T.far, P = (q, y) => at(q, y, roofR(q, y)), all = Array.from({ length: near ? 37 : 25 }, (_, k) => T.corner + (near ? 10 : 15) * k), six = Array.from({ length: 7 }, (_, k) => T.corner + 60 * k);
  B.use('roof'); B.jt = 0;
  for (let j = 0; j + 1 < rows.length; j++) { const [y, z] = [rows[j], rows[j + 1]], Q = y > 460.9 ? six : all; for (let i = 0; i + 1 < Q.length; i++) { const [a, b] = [Q[i], Q[i + 1]], d = dir((a + b) / 2), h = z - y, out = roofR((a + b) / 2, y) - roofR((a + b) / 2, z); polyDir(B, [P(a, y), P(b, y), P(b, z), P(a, z)], AC.tile, [d[0] * h, out, d[2] * h]); } }
  // the lantern: a low foot, six posts, a beam, a roof in two sweeps that ends in the spire
  const L = T.lantern, turn = (T.corner - 90) * RAD, top = [...L.roof, [0, 477.07]]; spindle(B, C, [[1.4, 466.5], [1.24, 466.62], [1.13, 466.68], [1.13, 466.86], [1.02, L.floor], [0, L.floor]], 6, AC.copper, { turn });
  spindle(B, C, [[0, 466.3], [1.75, 466.3]], 6, AC.dark, { turn }); spindle(B, C, [[0, L.beam], [0.98, L.beam], [1, 468.98], ...(near ? top : [top[0], top[2], top[5], top[7], top[8], top[11]])], 6, AC.copper, { turn });
  for (let k = 0; k < 6; k++) { const p = at(T.corner + 60 * k, 0, L.posts); spindle(B, [p[0], p[2]], near ? [[0.14, L.floor], [0.14, 467.05], [0.095, 467.12], [0.08, 468.45], [0.12, 468.56], [0.13, L.beam]] : [[0.1, L.floor], [0.1, L.beam]], near ? 6 : 3, AC.copper); }
  if (!near) return;
  for (let k = 0; k < 6; k++) hip(B, [460.95, 461.2, 461.5, 461.8, 462.6, 463.4, 464.2, 465, 465.8, 466.18, 466.42].map((y) => P(T.corner + 60 * k, y)), { w: 0.2, h: 0.12 });
  spindle(B, C, [[0, 474.78], [0.075, 474.9], [0, 475.02]], 6, AC.copper); B.use('metal'); B.jt = PLAIN; { const p = at(60, 0, 0.32); polyDir(B, [[C[0], 476.35, C[1]], [p[0], 476.45, p[2]], [p[0], 476.62, p[2]], [C[0], 476.7, C[1]]], AC.copper, dir(-30)); } B.jt = 0;
  // brows of tiles over the bays, at the foot of the bell
  for (const c of T.bays) { const F = planeAt(c, 0), n = 8, w = 1.15, base = 460.62, lid = (t) => base + 0.24 * (1 + Math.cos(Math.PI * t)), V = (t, y, r) => F.P(w * t, y, r); for (let i = 0; i < n; i++) { const [a, b] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n], back = (t) => { const y = lid(t) + 0.1; return V(t, y, T.flat(y) - 0.01); }, f = (t) => T.flat(base) + 0.04 - 0.12 * t * t; B.use('roof'); polyDir(B, [V(a, lid(a), f(a)), V(b, lid(b), f(b)), back(b), back(a)], AC.tile, [F.N[0], 1.2, F.N[2]]); polyDir(B, [V(a, base - 0.06, f(a) - 0.03), V(b, base - 0.06, f(b) - 0.03), V(b, lid(b), f(b)), V(a, lid(a), f(a))], AC.under, F.N); } }
}
