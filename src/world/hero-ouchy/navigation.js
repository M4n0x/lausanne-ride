// Former offices of the Lausanne-Ouchy railway (Aulac), the front to the Place de la Navigation (mon1), Node-safe. The surveyed shell has a plain block where the stone base with the loggia stands, and the plan
// put the round arches on the first floor: they are under the eaves. The avenue side is avenue.js; roof and clock tower stay as they are.
// Laser 2025: slabs of the balconies at 384.1 and 387.6 with their ends, base to 384.2, posts of the loggia, its roof, eaves at 394.7, roof of the restaurant's veranda at 380.6.
// Photos of 2008 to 2017 (Commons): three axes west of the tower and five east of it, round heads on the top floor, striped blinds, balconies on consoles, cove under the eaves, columns, arches, red veranda.
// ASSUMED: windows behind the loggia, the slabs of the top floor (391.0). The scaffold that the laser of 2025 has on the avenue side is left out.
// Frame: u along the front to the east from the middle of the tower, y up, c outward to the square.
import { rgb, subtractRects, hash } from './geom.js';
import { railOn } from './beaurivage.js';

const A = -0.215, O = [-578.6, 783.6], T = [Math.cos(A), -Math.sin(A)], NV = [Math.sin(A), Math.cos(A)];
export const squareAt = (u, c) => [O[0] + T[0] * u + NV[0] * c, O[1] + T[1] * u + NV[1] * c];
export const squareUC = (x, z) => [(x - O[0]) * T[0] + (z - O[1]) * T[1], (x - O[0]) * NV[0] + (z - O[1]) * NV[1]];
export const SQ = {
  u: [-18.8, 26.3], c: 3.1, foot: 372.2, eave: 394.6, metro: [-11.9, -8.7, 377.7], // (the way to the metro runs through the house here)
  west: [-14.9, -11.15, -7.4], east: [8.3, 11.65, 15.0, 18.4, 22.1], behind: [-4.7, 0, 4.7],
  rows: { first: [381.1, 383.1], b: [384.25, 386.5], c: [387.75, 390.0], top: [391.1, 393.3] },
  balconies: [[-13.3, -9.0, 384.1], [-13.3, -9.0, 387.6], [-12.3, -10.0, 391.0], [9.7, 20.3, 384.1], [9.7, 20.3, 387.6], [10.5, 12.8, 391.0], [13.85, 16.15, 391.0], [17.25, 19.55, 391.0]],
  base: { half: 6.0, c: 7.0, y: 384.2, arches: [-3.85, 0, 3.85] }, loggia: { half: 2.05, c: 6.6, floors: [387.6, 391.0], spring: 391.95, roof: [4.0, 8.7] },
  veranda: { u: [6.0, 20.8, 24.8], c: 7.1, y: 380.6 },
};

/** Takes the square's front, the block before it and the veranda out of the surveyed shell, with the windows and courses on them. */
export function dressSquare(b) {
  if (b.key !== 'navigation' || b.square) return;
  b.square = true;
  const o = b.origin, n = b.tri.length / 3, keep = [], left = new Set(), lost = new Set();
  for (let t = 0; t < n; t++) {
    const P = [0, 1, 2].map((i) => [0, 1, 2].map((k) => o[k] + b.pos[9 * t + 3 * i + k] / 100)), roof = b.tri[3 * t] === 9, q = P.map((p) => squareUC(p[0], p[2])), y = P.map((p) => p[1]);
    const mine = q.every(([u, c]) => u > -19 && u < 26.6 && c > 2.9) && (roof ? Math.min(...y) > 382 && Math.max(...y) < 395 : true);
    if (mine) { if (!roof) lost.add(b.tri[3 * t + 1]); } else { keep.push(t); if (!roof) left.add(b.tri[3 * t + 1]); }
  }
  const pos = new Int16Array(keep.length * 9), tri = [];
  keep.forEach((t, i) => { for (let k = 0; k < 9; k++) pos[9 * i + k] = b.pos[9 * t + k]; tri.push(b.tri[3 * t], b.tri[3 * t + 1], b.tri[3 * t + 2]); });
  const gone = (f) => lost.has(f) && !left.has(f);
  b.pos = pos; b.tri = tri; b.squareGone = [...lost].filter(gone); b.windows = b.windows.filter((w) => !gone(w[0])); b.courses = b.courses.filter((w) => !gone(w[0]));
}

const K = {
  wall: rgb('#c0a277'), light: rgb('#cfc2a3'), stone: rgb('#cdc8ba'), frame: rgb('#e6dfcf'), iron: rgb('#3b2f2c'), gutter: rgb('#4a322a'), stripe: rgb('#8f6440'), cloth: rgb('#d8d0bd'), red: rgb('#8e1f20'), redCloth: rgb('#b3312e'), dark: rgb('#2b2624'),
  green: rgb('#46562c'), pink: rgb('#b8447c'), glass: rgb('#20262b', 0.55), zinc: rgb('#858c94'),
};

/** Generator: the front. lib: { STONE, ROOF } of build.js. */
export function* squareFront(B, b, near, { STONE, ROOF }) {
  const F = (u, y, c) => { const p = squareAt(u, c); return [p[0], y, p[1]]; }, N = [NV[0], 0, NV[1]], S = [T[0], 0, T[1]], neg = (v) => v.map((q) => -q), Q = SQ, c = Q.c;
  const stone = (k, s = STONE.trim) => B.set('stone', k, s), paint = (k) => B.set('paint', k, 0), glass = () => B.set('glass', K.glass, 0), rail = railOn({ B, F, N, S, near, iron: K.iron });
  const box = (u0, u1, y0, y1, c0, c1, skip = ['c0']) => B.box(F, u0, u1, y0, y1, c0, c1, skip), pane = (u0, u1, y0, y1, e, n = N) => B.quad(F(u0, y0, e), F(u1, y0, e), F(u1, y1, e), F(u0, y1, e), n);
  const arc = (u, y, r, n = near ? 10 : 5) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (1 - i / n); return [u + r * Math.cos(t), y + r * Math.sin(t)]; });
  /** Wall in the plane e with rectangular openings; a round head fills its corners again. */
  const wall = (u0, u1, y0, y1, e, ops, col, kind) => {
    stone(col, kind); B.uvf = (p) => [p[0] * T[0] + p[2] * T[1], p[1]];
    for (const pc of subtractRects([[u0, y0], [u1, y0], [u1, y1], [u0, y1]], ops.map((q) => [q.u - q.w / 2, q.u + q.w / 2, q.y0, q.y1]))) B.poly(pc.map(([u, y]) => F(u, y, e)), N);
    for (const q of ops) if (q.arch) { const l = arc(q.u, q.y1 - q.w / 2, q.w / 2), m = l.length - 1; for (let i = 0; i < m; i++) B.tri(F(i < m / 2 ? q.u - q.w / 2 : q.u + q.w / 2, q.y1, e), F(...l[i], e), F(...l[i + 1], e), N); }
    B.uvf = null;
  };
  /** Window or door in its opening: reveal, glass, frame, light surround, striped blind. */
  const opening = (q, e, trim) => {
    const h = q.w / 2, d = near ? e - (q.deep ?? 0.24) : e + 0.02, sp = q.arch ? q.y1 - h : q.y1, l = arc(q.u, sp, h);
    glass(); B.poly(q.arch ? [F(q.u - h, q.y0, d), F(q.u + h, q.y0, d), ...l.slice().reverse().map(([u, y]) => F(u, y, d))] : [F(q.u - h, q.y0, d), F(q.u + h, q.y0, d), F(q.u + h, q.y1, d), F(q.u - h, q.y1, d)], N);
    if (!near) return;
    stone(trim); for (const s of [-1, 1]) B.quad(F(q.u + s * h, q.y0, e), F(q.u + s * h, q.y0, d), F(q.u + s * h, sp, d), F(q.u + s * h, sp, e), s < 0 ? S : neg(S)); B.quad(F(q.u - h, q.y0, e), F(q.u + h, q.y0, e), F(q.u + h, q.y0, d), F(q.u - h, q.y0, d), [0, 1, 0]);
    if (q.arch) for (let i = 0; i + 1 < l.length; i++) B.quad(F(...l[i], e), F(...l[i + 1], e), F(...l[i + 1], d), F(...l[i], d), [0, -1, 0]); else B.quad(F(q.u - h, sp, e), F(q.u + h, sp, e), F(q.u + h, sp, d), F(q.u - h, sp, d), [0, -1, 0]);
    paint(q.dark ? K.dark : K.frame); for (const a of [-h + 0.04, 0, h - 0.04]) box(q.u + a - 0.04, q.u + a + 0.04, q.y0, a ? sp : q.y1 - 0.02, d, d + 0.06); box(q.u - h, q.u + h, sp - 0.05, sp + 0.03, d, d + 0.06); box(q.u - h, q.u + h, q.y0, q.y0 + 0.08, d, d + 0.06);
    stone(trim); for (const s of [-1, 1]) box(q.u + s * (h + 0.09) - 0.09, q.u + s * (h + 0.09) + 0.09, q.y0, sp, e, e + 0.05);
    if (q.arch) ring(q.u, sp, h, h + 0.18, e + 0.05, e); else box(q.u - h - 0.18, q.u + h + 0.18, sp, sp + 0.2, e, e + 0.07);
    if (q.blind) for (let i = 0; i < 6; i++) { paint(i % 2 ? K.cloth : K.stripe); const a = q.u - h + (i * q.w) / 6; B.quad(F(a, q.y1 - (q.arch ? 0.3 : 0.05), e - 0.1), F(a + q.w / 6, q.y1 - (q.arch ? 0.3 : 0.05), e - 0.1), F(a + q.w / 6, q.y1 - 0.75, e + 0.12), F(a, q.y1 - 0.75, e + 0.12), N); }
  };
  const ring = (u, y, r0, r1, e, back) => { const p = arc(u, y, r0), q = arc(u, y, r1); for (let i = 0; i + 1 < p.length; i++) { B.quad(F(...p[i], e), F(...p[i + 1], e), F(...q[i + 1], e), F(...q[i], e), N); B.quad(F(...q[i], back), F(...q[i + 1], back), F(...q[i + 1], e), F(...q[i], e), [0, 1, 0]); } };
  const bracket = (u, y, l) => { stone(K.light); box(u - 0.12, u + 0.12, y - 0.32, y, c, c + l); box(u - 0.12, u + 0.12, y - 0.66, y - 0.32, c, c + l * 0.6); box(u - 0.12, u + 0.12, y - 0.95, y - 0.66, c, c + l * 0.28); };

  // ---------------------------------------------------------------- wall with its windows
  const R = Q.rows, ops = [], on = (u, y) => Q.balconies.some(([a, e, h]) => u > a && u < e && Math.abs(h - y) < 0.4);
  for (const u of [...Q.west, ...Q.east]) {
    if (u < 0) ops.push({ u, y0: R.first[0], y1: R.first[1], w: 1.15, blind: 1 });
    for (const k of ['b', 'c', 'top']) { const y0 = R[k][0] + (on(u, R[k][0] - 0.15) ? 0 : 0.45); ops.push({ u, y0, y1: R[k][1], w: 1.2, arch: k === 'top', blind: 1, sill: !on(u, R[k][0] - 0.15) }); }
    if (u > 6 && u < 21) ops.push({ u, y0: R.first[0] + 0.3, y1: R.first[1], w: 1.15, blind: 1 });
  }
  for (const u of Q.behind) for (const k of ['b', 'c', 'top']) ops.push({ u, y0: R[k][0] - (u ? -0.45 : 0.1), y1: R[k][1], w: u ? 1.1 : 1.7, arch: k === 'top', blind: u ? 1 : 0, sill: u ? 1 : 0 });
  const shop = [{ u: -16.6, y0: 374.9, y1: 378.6, w: 2.2, dark: 1 }, { u: -13.4, y0: 374.9, y1: 378.6, w: 1.6, dark: 1 }], way = { u: (Q.metro[0] + Q.metro[1]) / 2, w: Q.metro[1] - Q.metro[0], y0: Q.foot - 1, y1: Q.metro[2] };
  wall(...Q.u, Q.foot, Q.eave, c, [...(near ? [...ops, ...shop] : []), way], K.wall, STONE.plaster); yield;
  for (const q of ops) { opening(q, c, K.light); if (q.sill) { stone(K.light); box(q.u - q.w / 2 - 0.25, q.u + q.w / 2 + 0.25, q.y0 - 0.16, q.y0, c, c + 0.2); } }
  for (const q of shop) opening(q, c, K.stone);
  yield;
  // pale ground floor, courses, strips at the ends and beside the base, arched recesses over the top windows, cove, gutter
  stone(K.stone); for (const [a, e] of [[Q.u[0], -17.75], [-15.45, -14.25], [-12.55, Q.metro[0]], [Q.metro[1], -6]]) box(a, e, Q.foot, 379.4, c, c + 0.06); for (const [a, e] of [[Q.u[0], -6], [Q.veranda.u[2], Q.u[1]]]) { box(a, e, 379.4, 379.7, c, c + 0.12); box(a, e, 380.3, 380.6, c, c + 0.22); } box(Q.metro[0], Q.metro[1], Q.metro[2], 379.4, c, c + 0.06);
  stone(K.light); for (const [a, e] of [[Q.u[0], Q.u[0] + 1.1], [-6.7, -5.9], [5.9, 6.7], [Q.u[1] - 1.1, Q.u[1]]]) box(a, e, 380.6, 393.5, c, c + 0.1);
  for (const u of [...Q.west, ...Q.east]) { ring(u, 392.7, 0.98, 1.2, c + 0.1, c); for (const s of [-1, 1]) box(u + s * 1.09 - 0.11, u + s * 1.09 + 0.11, 381.0, 392.7, c, c + 0.08); }
  const cove = (pts, y0, y1, out) => { const n = near ? 5 : 2; for (let i = 0; i < n; i++) { const p = (j) => { const t = (j / n) * (Math.PI / 2); return [y0 + (y1 - y0) * Math.sin(t), out * (1 - Math.cos(t))]; }, [ya, oa] = p(i), [yb, ob] = p(i + 1); for (const [P, d] of pts) B.quad(P(0, ya, oa), P(1, ya, oa), P(1, yb, ob), P(0, yb, ob), [d[0], -0.4, d[2]]); } };
  stone(K.light, STONE.plaster);
  const seg = (a, e) => [(k, y, o) => F(k ? e : a, y, c + 0.02 + o), N]; cove([seg(Q.u[0], -Q.loggia.roof[0]), seg(Q.loggia.roof[0], Q.u[1])], 393.5, 394.5, 1.0);
  const eave = (a, e) => { paint(K.gutter); box(a, e, 394.5, 394.8, c - 0.1, c + 1.12, []); }; eave(Q.u[0] - 0.4, -Q.loggia.roof[0]); eave(Q.loggia.roof[0], Q.u[1]);
  yield;
  for (const [a, e, y] of Q.balconies) { const out = 1.15; stone(K.light); box(a, e, y - 0.16, y, c, c + out); const m = Math.max(1, Math.round((e - a) / 2.2)); for (let i = 0; i <= m; i++) bracket(a + 0.3 + ((e - a - 0.6) * i) / m, y - 0.16, 0.85); rail(a + 0.05, e - 0.05, y, c + out - 0.05, c); }
  yield;

  // ---------------------------------------------------------------- base of pale stone with three arches, terrace on it
  const M = Q.base, h = M.half, arches = M.arches.map((u) => ({ u, y0: 374.6, y1: 379.2, w: 2.3, arch: 1, deep: 0.5, dark: 1 })), mids = M.arches.map((u) => ({ u, y0: 381.1, y1: 383.1, w: 1.25, blind: 1 }));
  wall(-h, h, Q.foot, M.y - 0.3, M.c, near ? [...arches, ...mids] : [], K.stone, STONE.plaster);
  for (const s of [-1, 1]) B.quad(F(s * h, Q.foot, c), F(s * h, Q.foot, M.c), F(s * h, M.y - 0.3, M.c), F(s * h, M.y - 0.3, c), s < 0 ? neg(S) : S);
  for (const q of [...arches, ...mids]) opening(q, M.c, K.stone);
  stone(K.stone); if (near) for (let y = 375.3; y < 379.8; y += 0.62) for (const [a, e] of [[-h, -5.2], [-2.5, -1.35], [1.35, 2.5], [5.2, h]]) box(a, e, y, y + 0.55, M.c, M.c + 0.09);
  box(-h - 0.06, h + 0.06, 380.2, 380.5, c, M.c + 0.14); box(-h - 0.1, h + 0.1, M.y - 0.42, M.y - 0.2, c, M.c + 0.14); box(-h - 0.22, h + 0.22, M.y - 0.2, M.y, c, M.c + 0.3, []);
  for (const u of [-h + 0.2, -2.05, 2.05, h - 0.2]) box(u - 0.22, u + 0.22, M.y, M.y + 1.05, M.c - 0.35, M.c + 0.1, []);
  for (const [a, e] of [[-h + 0.4, -2.3], [-1.8, 1.8], [2.3, h - 0.4]]) rail(a, e, M.y, M.c - 0.1, null);
  yield;

  // ---------------------------------------------------------------- loggia: two columns, two floors, arches, its roof on a cove
  const L = Q.loggia, w = L.half, sp = L.spring;
  stone(K.stone);
  for (const u of [-w, w]) { const p = F(u, 0, L.c), sg = near ? 14 : 6; box(u - 0.42, u + 0.42, M.y, M.y + 0.9, L.c - 0.42, L.c + 0.42, []); B.cyl(p[0], p[2], M.y + 0.9, sp - 0.5, 0.33, 0.28, sg); B.cyl(p[0], p[2], sp - 0.5, sp - 0.2, 0.29, 0.44, sg); box(u - 0.46, u + 0.46, sp - 0.2, sp, L.c - 0.46, L.c + 0.46, []); box(u - 0.22, u + 0.22, M.y, sp, c, c + 0.25); }
  for (const y of L.floors) { box(-w - 0.1, w + 0.1, y - 0.25, y, c, L.c + 0.35, []); rail(-w + 0.3, w - 0.3, y, L.c + 0.25, null); for (const u of [-w, w]) { paint(K.iron); box(u - 0.02, u + 0.02, y + 0.9, y + 0.95, c, L.c, []); const k = near ? 18 : 4; for (let i = 1; i < k; i++) { const e = c + ((L.c - c) * i) / k; B.quad(F(u, y, e - 0.012), F(u, y, e + 0.012), F(u, y + 0.9, e + 0.012), F(u, y + 0.9, e - 0.012), u < 0 ? neg(S) : S); } } stone(K.stone); }
  const top = 393.95, r = w - 0.3, front = arc(0, sp, r), fc = L.c + 0.4, out = w + 0.4, m = front.length - 1;
  for (const [e, d] of [[fc, N], [fc - 0.7, neg(N)]]) { for (let i = 0; i < m; i++) B.quad(F(...front[i], e), F(...front[i + 1], e), F(front[i + 1][0], top, e), F(front[i][0], top, e), d); for (const s of [-1, 1]) B.quad(F(s * r, sp, e), F(s * out, sp, e), F(s * out, top, e), F(s * r, top, e), d); }
  for (let i = 0; i < m; i++) B.quad(F(...front[i], fc), F(...front[i + 1], fc), F(...front[i + 1], fc - 0.7), F(...front[i], fc - 0.7), [0, -1, 0]);
  const cm = (c + L.c - 0.3) / 2, sr = (L.c - 0.4 - c) / 2, side = arc(cm, sp, sr); // the arches to both sides
  for (const s of [-1, 1]) for (const [u, d] of [[s * out, s], [s * (out - 0.7), -s]]) { const D = d < 0 ? neg(S) : S; for (let i = 0; i < m; i++) B.quad(F(u, side[i][1], side[i][0]), F(u, side[i + 1][1], side[i + 1][0]), F(u, top, side[i + 1][0]), F(u, top, side[i][0]), D); B.quad(F(u, sp, cm + sr), F(u, sp, fc), F(u, top, fc), F(u, top, cm + sr), D); }
  const [ru, rc] = L.roof; stone(K.light, STONE.plaster);
  cove([[(k, y, o) => F((k ? 1 : -1) * (out + o * (ru - out)), y, fc + o * (rc - fc)), N], ...[-1, 1].map((s) => [(k, y, o) => F(s * (out + o * (ru - out)), y, k ? fc + o * (rc - fc) : c), s < 0 ? neg(S) : S])], 393.7, 394.5, 1);
  paint(K.gutter); box(-ru - 0.08, ru + 0.08, 394.5, 394.72, c - 0.1, rc + 0.08, []); B.set('roof', K.zinc, ROOF.zinc, 0); B.quad(F(-ru, 394.74, c - 0.2), F(ru, 394.74, c - 0.2), F(ru, 394.74, rc), F(-ru, 394.74, rc), [0, 1, 0]);
  stone(K.stone); for (const u of [-1.95, 1.95]) { box(u - 0.3, u + 0.3, 394.7, 396.5, 6.7, 7.3, []); box(u - 0.4, u + 0.4, 396.5, 396.65, 6.6, 7.4, []); const p = F(u, 0, 7.0); B.cyl(p[0], p[2], 396.65, 397.2, 0.3, 0.1, near ? 8 : 5); } box(-1.7, 1.7, 394.7, 395.5, 6.85, 7.15, []);
  yield;

  // ---------------------------------------------------------------- veranda of the restaurant: dark panes, red fascia, striped awning, flowers on the edge of its roof
  const V = Q.veranda, [v0, v1, v2] = V.u, skew = [[v0, V.c], [v1, V.c], [v2, c + 0.1]], y = V.y;
  B.set('roof', K.zinc, ROOF.zinc, 0); B.poly([F(v0, y, c), F(v2, y, c), F(v1, y, V.c), F(v0, y, V.c)], [0, 1, 0]);
  for (let i = 0; i < 2; i++) {
    const [a, e] = [skew[i], skew[i + 1]], l = Math.hypot(e[0] - a[0], e[1] - a[1]), t = [(e[0] - a[0]) / l, (e[1] - a[1]) / l], G = (u, yy, d) => F(a[0] + t[0] * u - t[1] * d, yy, a[1] + t[1] * u + t[0] * d), D = G(0, 0, 1).map((q, k) => q - G(0, 0, 0)[k]), n = Math.max(2, Math.round(l / 1.5));
    glass(); B.quad(G(0, 375.2, 0), G(l, 375.2, 0), G(l, y - 1.0, 0), G(0, y - 1.0, 0), D); stone(K.stone); B.box(G, 0, l, Q.foot, 375.2, -0.1, 0.06, ['c0', 'b0']); paint(K.dark); for (let k = 0; k <= n; k++) B.box(G, Math.max(0, (l * k) / n - 0.05), Math.min(l, (l * k) / n + 0.05), 375.2, y - 1.0, 0, 0.08, ['c0', 'b0', 'b1']);
    paint(K.red); B.box(G, 0, l, y - 1.0, y + 0.05, -0.1, 0.12, ['c0']);
    const st = near ? 0.32 : 1.6, k = Math.round(l / st); for (let j = 0; j < k; j++) { paint(j % 2 ? K.cloth : K.redCloth); const p = (l * j) / k, q = (l * (j + 1)) / k; for (const up of [1, -1]) B.quad(G(p, y - 1.0, 0.12), G(q, y - 1.0, 0.12), G(q, y - 1.75, 1.6), G(p, y - 1.75, 1.6), [0, up, 0]); B.quad(G(p, y - 2.0, 1.6), G(q, y - 2.0, 1.6), G(q, y - 1.75, 1.6), G(p, y - 1.75, 1.6), D); }
    const f = near ? 0.3 : 1.5, z = Math.round(l / f); for (let j = 0; j < z; j++) { const p = (l * j) / z, q = (l * (j + 1)) / z, g = hash(i, j); B.set('stone', g > 0.4 ? K.pink : K.green, STONE.ivy); B.box(G, p, q, y + 0.05, y + 0.4 + 0.3 * hash(j, i + 3), -0.4 - 0.1 * g, 0.12 + 0.12 * hash(j, 7), ['b0']); }
  }
  yield;
}
