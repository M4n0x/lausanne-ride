// What stands at the ends of the turntable's bridge and beside its pit (turntable-plan.js, w30): signal, motor and box, hand wheel, running wheels at both ends; the driver's cabin and an electric case at the western
// one; a dark pavilion of flat panels and a pale cabinet beside the pit. Node-safe.
import { hash, rgb } from './geom.js';
import { makeFace, polyDir } from './facade.js';
import { PLAIN } from './annex-kit.js';
import { ENDS, CABIN, CASE, DECK, PAVILION, PAVILION_RING, POWER, POWER_RING, PIT, Y, EAST, WEST } from './turntable-plan.js';
import { TT, GRATE, CHEQUER, mix, dim, plain, lathe, about } from './turntable-kit.js';

const C = { black: rgb('#1d1c1b'), lens: rgb('#23282a'), frame: rgb('#a7a9a5'), sheet: rgb('#70757a'), inside: rgb('#5f5a4e'), beige: rgb('#8b8573'), pole: rgb('#6b675c'), sill: rgb('#7f7a6c'), roof: rgb('#4f4c46'), film: rgb('#757b79'), board: rgb('#2c2820'), lamp: rgb('#aba89a'), case: rgb('#8e9192'), dark: rgb('#24282c'), gap: rgb('#0b0c0d'), plants: rgb('#5b6240'), pale: rgb('#bdbbad'), slot: rgb('#77756a'), dusk: rgb('#544f45') };
const up = [0, 1, 0], neg = (v) => v.map((x) => -x);
const metal = (B, jt = PLAIN) => { B.use('metal'); B.jt = jt; };
/** A flat piece in the frame F: its corners [s, y, d]. */
const piece = (B, F, pts, col, dir, jt = PLAIN, uvs = null) => { metal(B, jt); polyDir(B, pts.map((p) => F.at(...p)), col, dir, uvs); B.jt = 0; };
/** Round body whose axis lies along the bridge: rows [r, s] as one walks over its outside from the pivot's end outwards. */
function drum(B, F, [y, d], rows, n, col, col2 = col) {
  metal(B); const P = B.p, at = ([r, s], t) => F.at(s, y + r * Math.sin(t), d + r * Math.cos(t));
  for (let j = 0; j + 1 < rows.length; j++) {
    const [a, b] = [rows[j], rows[j + 1]], ds = b[1] - a[1], dr = b[0] - a[0], h = Math.hypot(ds, dr), base = P.n; P.grow(2 * (n + 1), 6 * n);
    for (let k = 0; k <= n; k++) { const t = (2 * Math.PI * k) / n, [c, e] = [Math.cos(t), Math.sin(t)], N = [(F.n[0] * ds * c - F.t[0] * dr) / h, (ds * e) / h, (F.n[1] * ds * c - F.t[1] * dr) / h]; for (const p of [a, b]) B.v(at(p, t), N, a[2] ? col2 : col, [a[0] * t, p[1]]); }
    // (the frame of the bridge is right-handed from both ends: the corners of all rings run the same way round)
    for (let k = 0; k < n; k++) { const i = base + 2 * k; if (b[0] > 1e-4) P.idx.set([i, i + 1, i + 3], P.ni), P.ni += 3; if (a[0] > 1e-4) P.idx.set([i, i + 3, i + 2], P.ni), P.ni += 3; }
  } B.jt = 0;
}

/** Two posts of channels with a pipe between them, on them a head with cut corners and two hooded lamps to each side. */
function signal({ B, near }, F) {
  const { s, d, w, foot, head: [y0, y1, h] } = ENDS.signal; if (!near) { plain(B, F, s - 0.05, s + 0.05, foot, y0, d - w / 2, d + w / 2, TT.iron, 'fblr'); plain(B, F, s - 0.05, s + 0.05, y0, y1, d - h, d + h, C.black, 'fblrud'); return; }
  for (const o of [-w / 2, w / 2 - 0.05]) plain(B, F, s - 0.05, s + 0.05, foot, y0 + 0.02, d + o, d + o + 0.05, TT.iron, 'fblr'); metal(B); B.beam(F.at(s, foot + 0.6, d), F.at(s, y0 + 0.02, d), 0.03, 0.03, TT.foot, [1, 0, 0]); B.jt = 0;
  const c = 0.075, ring = (k) => [[-h + k, y0 + c], [-h + c, y0 + k], [h - c, y0 + k], [h - k, y0 + c], [h - k, y1 - c], [h - c, y1 - k], [-h + c, y1 - k], [-h + k, y1 - c]].map(([a, y]) => [d + a, y]), O = ring(0), I = ring(0.045), n = O.length;
  for (const q of [-1, 1]) {
    const T = [F.t[0] * q, 0, F.t[1] * q], x = s + 0.05 * q, x1 = s + 0.075 * q; for (let k = 0; k < n; k++) { const m = (k + 1) % n; piece(B, F, [[x1, O[k][1], O[k][0]], [x1, O[m][1], O[m][0]], [x1, I[m][1], I[m][0]], [x1, I[k][1], I[k][0]]], C.frame, T); }
    metal(B); polyDir(B, I.map(([a, y]) => F.at(x, y, a)), C.black, T); B.jt = 0;
    for (const y of [y1 - 0.225, y0 + 0.2]) for (let k = 0; k < 14; k++) {
      const [t, u] = [k, k + 1].map((v) => (2 * Math.PI * v) / 14), r = 0.095, at = (z, v, a) => [a, y + z * Math.sin(v), d + z * Math.cos(v)]; piece(B, F, [at(0, 0, x + 0.012 * q), at(r, t, x + 0.004 * q), at(r, u, x + 0.004 * q)], C.lens, T);
      if (k < 9 || k > 12) { const l = (v) => 0.03 + 0.13 * Math.max(0, 0.5 + 0.5 * Math.sin(v)); piece(B, F, [at(r + 0.006, t, x), at(r + 0.006, u, x), at(r + 0.006, u, x + l(u) * q), at(r + 0.006, t, x + l(t) * q)], C.black, F.at(0, Math.sin((t + u) / 2), Math.cos((t + u) / 2)).map((v, i) => v - F.at(0, 0, 0)[i])); }
    }
  }
  for (let k = 0; k < n; k++) { const m = (k + 1) % n, [a, b] = [O[k], O[m]]; piece(B, F, [[s - 0.075, a[1], a[0]], [s + 0.075, a[1], a[0]], [s + 0.075, b[1], b[0]], [s - 0.075, b[1], b[0]]], C.frame, F.at(0, (a[1] + b[1]) / 2 - (y0 + y1) / 2, (a[0] + b[0]) / 2 - d).map((v, i) => v - F.at(0, 0, 0)[i])); }
}

/** Box with a lid of chequer plate, on the frame of the end; behind the post the motor: fan cover, gear case. */
function motor({ B, near }, F) {
  const { box: { s: [s0, s1], d: [d0, d1], y: [y0, y1, y2] }, motor: { s: [m0, m1], d, y, r } } = ENDS; plain(B, F, s0, s1, y0, y1, d0, d1, TT.box, 'fblr'); plain(B, F, s0 - 0.03, s1 + 0.03, y1, y2, d0 - 0.03, d1 + 0.03, TT.chequer, 'fblrd');
  piece(B, F, [[s0 - 0.03, y2, d0 - 0.03], [s1 + 0.03, y2, d0 - 0.03], [s1 + 0.03, y2, d1 + 0.03], [s0 - 0.03, y2, d1 + 0.03]], TT.chequer, up, CHEQUER); if (!near) return plain(B, F, m0, m1, -0.1, 0.35, d - 0.2, d + 0.35, TT.grey, 'fblru');
  plain(B, F, s0 + 0.12, m1, -0.07, y0, d0 + 0.04, d1 - 0.05, TT.foot, 'fblr'); plain(B, F, DECK.motor[0] + 0.05, m1 + 0.06, -0.16, -0.07, DECK.motor[1] + 0.02, d1 + 0.32, dim(TT.foot, 0.7), 'fblru');
  drum(B, F, [y, d], [[0.12, m0 - 0.06], [r - 0.03, m0], [r - 0.03, m1 - 0.13], [r, m1 - 0.12], [r, m1 - 0.03], [r - 0.03, m1], [0, m1 + 0.004]], 18, TT.grey);
  for (const [a, b] of [[0.028, 0.045], [0.066, 0.083], [0.104, 0.121]]) for (let k = 0; k < 16; k++) if (k % 4) { const [t, u] = [k, k + 1].map((x) => (2 * Math.PI * x) / 16 + 0.4), P = (q, v) => [m1 + 0.008, y + q * Math.sin(v), d + q * Math.cos(v)]; piece(B, F, [P(a, t), P(b, t), P(b, u), P(a, u)], C.black, [F.t[0], 0, F.t[1]]); }
  lathe(B, [[0.17, -0.07], [0.17, -0.03], [0.14, -0.02], [0.14, 0.1], [0.155, 0.11], [0.155, 0.15], [0.14, 0.16], [0.135, 0.29], [0.1, 0.33], [0.05, 0.34], [0.05, 0.37], [0, 0.37]], 16, () => TT.grey, { mat: 'metal', jt: PLAIN, frame: about(F, m0 + 0.12, d + 0.33) });
}

/** Hand wheel on a cast stand: rim, six spokes, axle, round casing of its gear, foot with ribs on a plate beside the deck. */
function handWheel({ B, near }, F) {
  const { s, d, y, r } = ENDS.wheel, n = near ? 26 : 10, m = near ? 6 : 3, q = -1, S = (t, k = 0) => [s + (r + 0.021 * Math.cos(k)) * Math.cos(t), y + (r + 0.021 * Math.cos(k)) * Math.sin(t), d + 0.021 * Math.sin(k)], o = F.at(0, 0, 0), vec = (a, b, c) => F.at(a, b, c).map((v, i) => v - o[i]); metal(B);
  for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) { const [t, u] = [k, k + 1].map((x) => (2 * Math.PI * x) / n), [a, b] = [j, j + 1].map((x) => (2 * Math.PI * x) / m), h = (a + b) / 2, e = (t + u) / 2; polyDir(B, [S(t, a), S(u, a), S(u, b), S(t, b)].map((p) => F.at(...p)), TT.grey, vec(Math.cos(h) * Math.cos(e), Math.cos(h) * Math.sin(e), Math.sin(h))); }
  for (let k = 0; k < 6; k++) { const t = (Math.PI * k) / 3 + 0.35; metal(B); B.beam(F.at(s + 0.03 * Math.cos(t), y + 0.03 * Math.sin(t), d), F.at(s + r * Math.cos(t), y + r * Math.sin(t), d), 0.034, 0.026, TT.grey, vec(0, 0, 1)); } metal(B); B.beam(F.at(s, y, d - 0.27 * q * -1), F.at(s, y, d + 0.05), 0.07, 0.07, TT.rust, up, true); B.jt = 0;
  const cast = (rows, m, col) => lathe(B, rows, m, () => col, { mat: 'metal', jt: PLAIN, frame: about(F, s, d - 0.34) }); cast(near ? [[0.12, 0.6], [0.21, 0.64], [0.245, 0.69], [0.25, 0.775], [0.262, 0.78], [0.262, 0.795], [0.25, 0.8], [0.24, 0.86], [0.18, 0.905], [0.09, 0.92], [0, 0.92]] : [[0.25, 0.62], [0.25, 0.86], [0, 0.92]], near ? 22 : 6, TT.grey);
  cast(near ? [[0.115, -0.09], [0.11, 0.15], [0.095, 0.2], [0.085, 0.5], [0.12, 0.56], [0.12, 0.61]] : [[0.1, -0.09], [0.1, 0.62]], near ? 14 : 4, TT.foot); plain(B, F, s - 0.55, s + 0.2, -0.16, -0.09, -2.86, -2.128, dim(TT.foot, 0.75), 'fblru');
  if (near) for (let k = 0; k < 4; k++) { const t = (Math.PI * k) / 2 + 0.6, [c, e] = [Math.cos(t), Math.sin(t)], a = s, b = d - 0.34, P = (x, h, z) => [a + x * c - z * e, h, b + x * e + z * c]; for (const z of [-0.01, 0.01]) piece(B, F, [P(0.1, -0.089, z), P(0.27, -0.089, z), P(0.1, 0.16, z)], TT.foot, vec(-e * z, 0, c * z)); piece(B, F, [P(0.27, -0.089, -0.01), P(0.27, -0.089, 0.01), P(0.1, 0.16, 0.01), P(0.1, 0.16, -0.01)], TT.foot, vec(c, 0.7, e)); }
}

/** Running wheels on the rail of the pit, their axles, the frame that carries the end. */
function wheels({ B, near }, F) {
  if (!near) return; const y = PIT.rail.top + 0.4, s = PIT.rail.r; plain(B, F, 9.75, 9.95, -0.55, -0.2, -1.75, 1.75, dim(TT.foot, 0.75), 'fblrd'); plain(B, F, 10.95, 11.2, -0.42, -0.2, -2.1, 2.1, dim(TT.foot, 0.6), 'fblrd');
  for (const d of [-1.3, 1.3]) { drum(B, F, [y, d], [[0.085, 9.95], [0.1, 10.35], [0.13, 10.5], [0.2, 10.6], [0.33, s - 0.07, 1], [0.4, s - 0.06, 1], [0.4, s + 0.06, 1], [0.33, s + 0.07], [0, s + 0.07]], 18, TT.foot, TT.rust); plain(B, F, 9.78, 10.02, y - 0.16, y + 0.12, d - 0.13, d + 0.13, TT.foot, 'fblrud'); }
}
export function ends(ctx) { for (const F of [EAST, WEST]) for (const f of [signal, motor, handWheel, wheels]) f(ctx, F); }

/** The cabin: sheets up to the sill, dirty panes between dark bars, a roof of corrugated sheets, open to the bridge; in it a crank on its stand, a desk on a pedestal, a dark board, a lamp. The case beside it. */
export function cabin(ctx) {
  const { B, near } = ctx, { box: [s0, s1, d0, d1], sill, glass, beam, roof: [r0, r1, a, b, ya, yb] } = CABIN, F = EAST, W = [-F.t[0], 0, -F.t[1]], E = neg(W), N = neg(F.N), low = -0.2, bent = [[d0, low], [2.9, low], [3.08, 0.3], [d1, 0.63], [d1, sill], [d0, sill]];
  const roofAt = (d) => ya + ((yb - ya) * (d - a)) / (b - a), film = (pts, dir) => { B.use('glazing'); const P = B.p, base = P.n; polyDir(B, pts.map((p) => F.at(...p)), C.film, dir); for (let i = base; i < P.n; i++) P.jt[i] = P.pos[3 * i + 1] < Y + sill + 0.1 ? 4.45 : 4.22; };
  // walls: the western one whole, the southern one bent inwards at its foot, of the eastern one only the end; panes over them
  for (const o of near ? [0, 0.02] : [0]) piece(B, F, bent.map(([d, y]) => [s0 + o, y, d]), o ? C.inside : C.sheet, o ? E : W);
  for (const o of near ? [0, 0.02] : [0]) for (const [p, q] of [[bent[1], bent[2]], [bent[2], bent[3]], [bent[3], bent[4]]]) if (q[1] - p[1] > 1e-3) piece(B, F, [[s0, p[1], p[0] - o], [s1, p[1], p[0] - o], [s1, q[1], q[0] - o], [s0, q[1], q[0] - o]], o ? C.inside : C.sheet, o ? N : F.N);
  piece(B, F, [[s1, low, 2.9], [s1, 0.63, d1], [s1, sill, d1], [s1, sill, 2.72], [s1, low, 2.72]], C.sheet, E);
  film([[s0, sill, d0], [s0, sill, d1], [s0, glass, d1], [s0, glass, d0]], W); film([[s0, sill, d1], [s1, sill, d1], [s1, glass, d1], [s0, glass, d1]], F.N); film([[s1, sill, d0], [s1, sill, d1], [s1, glass, d1], [s1, glass, d0]], E);
  for (const [s, dir] of [[s0, W], [s1, E]]) piece(B, F, [[s, glass, d0], [s, glass, d1], [s, roofAt(d1) - 0.03, d1], [s, roofAt(d0) - 0.03, d0]], C.pole, dir); piece(B, F, [[s0, glass, d1], [s1, glass, d1], [s1, roofAt(d1) - 0.03, d1], [s0, roofAt(d1) - 0.03, d1]], C.pole, F.N); piece(B, F, [[s0, beam - 0.09, d0], [s1, beam - 0.09, d0], [s1, roofAt(d0) - 0.03, d0], [s0, roofAt(d0) - 0.03, d0]], C.beige, N);
  for (const [s, d] of [[s0, d0], [s1, d0], [s0, d1], [s1, d1]]) plain(B, F, s - 0.026, s + 0.026, low, roofAt(d) - 0.03, d - 0.026, d + 0.026, d === d0 ? C.beige : C.pole, 'fblr');
  // the roof
  const waves = 14, k0 = near ? waves * 6 : 1, S = (k) => r0 + ((r1 - r0) * k) / k0, H = (k) => (near ? 0.026 * Math.sin((2 * Math.PI * k) / 6 + 0.5) : 0), t = 0.012;
  for (let k = 0; k < k0; k++) { const P = (i, d, e = 0) => [S(i), roofAt(d) + H(i) - e, d]; piece(B, F, [P(k, a), P(k + 1, a), P(k + 1, b), P(k, b)], C.roof, up); if (near) for (const [d, dir] of [[a, N], [b, F.N]]) piece(B, F, [P(k, d), P(k + 1, d), P(k + 1, d, t), P(k, d, t)], dim(C.roof, 1.5), dir); }
  const L = Math.hypot(CASE.front[1][0] - CASE.front[0][0], CASE.front[1][1] - CASE.front[0][1]), [c0, c1] = CASE.front, u = [(c1[0] - c0[0]) / L, (c1[1] - c0[1]) / L], p = F.P(c0[0], 0, c0[1]), g = (v) => [F.t[0] * v[0] + F.n[0] * v[1], F.t[1] * v[0] + F.n[1] * v[1]], tt = g(u), nn = g([-u[1], u[0]]), sign = nn[0] * F.t[0] + nn[1] * F.t[1] < 0 ? 1 : -1, K = { ...makeFace(p[0], p[2], tt[0], tt[1], nn[0] * sign, nn[1] * sign) }, [y0, y1] = CASE.y;
  plain(B, K, 0, L, y0, y1, -CASE.deep, 0, C.case, 'fblr'); plain(B, K, -0.02, L + 0.02, y1, y1 + 0.02, -CASE.deep - 0.02, 0.03, C.case, 'fblrud'); if (!near) return;
  plain(B, K, L / 2 - 0.004, L / 2 + 0.004, y0 + 0.2, y1 - 0.03, 0, 0.003, C.black, 'f'); plain(B, K, 0.02, L - 0.02, y0 + 0.19, y0 + 0.2, 0, 0.004, C.black, 'f'); plain(B, K, L / 2 + 0.03, L / 2 + 0.055, y0 + 0.62, y0 + 0.645, 0, 0.006, C.black, 'f');
  // frame of the panes
  plain(B, F, s0, s1, sill - 0.03, sill + 0.02, d1 - 0.09, d1 - 0.004, C.sill, 'bu'); for (const [s, q] of [[s0, 1], [s1, -1]]) plain(B, F, Math.min(s, s + 0.05 * q), Math.max(s, s + 0.05 * q), sill - 0.02, sill + 0.02, d0 + 0.026, d1 - 0.09, C.sill, q > 0 ? 'rud' : 'lud');
  for (const d of [2.53, 2.86]) for (const s of [s0, s1]) plain(B, F, s - 0.018, s + 0.018, sill + 0.02, glass, d - 0.016, d + 0.016, C.pole, 'fblr'); for (let k = 1; k < 6; k++) { const s = s0 + ((s1 - s0) * k) / 6; plain(B, F, s - 0.017, s + 0.017, sill + 0.02, glass, d1 - 0.018, d1 + 0.018, C.pole, 'fblr'); }
  // floor, board, lamp, crank on its stand, desk and pedestal
  piece(B, F, [[s0, low, 2.128], [s1, low, 2.128], [s1, low, 2.9], [s0, low, 2.9]], TT.grate, up, GRATE, [[s0, 2.128], [s1, 2.128], [s1, 2.9], [s0, 2.9]]); plain(B, F, -9.08, -8.45, 1.24, glass, d1 - 0.05, d1 - 0.03, C.board, 'blrd'); for (let k = 1; k < 8; k++) plain(B, F, -9.08 + 0.079 * k - 0.004, -9.08 + 0.079 * k + 0.004, 1.26, glass - 0.02, d1 - 0.054, d1 - 0.05, rgb('#8d7a2c'), 'b');
  plain(B, F, -10.05, -8.75, 1.67, 1.75, 2.32, 2.44, C.lamp, 'fblrud'); const legs = [-9.32, -8.98, 2.62, 2.9]; plain(B, F, -9.31, -8.99, 0.42, 0.74, 2.63, 2.89, C.sheet, 'fblrud'); for (const [i, j] of [[0, 2], [0, 3], [1, 2], [1, 3]]) { metal(B); const [s, d] = [legs[i], legs[j]], o = i ? 0.09 : -0.09; B.beam(F.at(s + o, low, d + (j === 2 ? -0.05 : 0.03)), F.at(s + (i ? -0.02 : 0.02), 0.44, d), 0.045, 0.03, C.sheet, [0.1, 0, 1]); } B.jt = 0;
  metal(B); B.beam(F.at(-9.13, 0.62, 2.6), F.at(-9.13, 0.62, 2.52), 0.05, 0.05, TT.rust, up, true); B.beam(F.at(-9.15, 0.63, 2.53), F.at(-9.4, 0.3, 2.53), 0.035, 0.014, TT.rust, F.N, true); B.beam(F.at(-9.4, 0.3, 2.53), F.at(-9.4, 0.29, 2.36), 0.032, 0.032, C.black, up, true); B.jt = 0;
  plain(B, F, -10.2, -9.88, low, 0.08, 2.72, 2.88, C.beige, 'fblru'); plain(B, F, -10.17, -9.91, 0.08, 0.6, 2.75, 2.88, C.beige, 'fblru'); piece(B, F, [[-10.29, 0.68, 2.6], [-9.78, 0.68, 2.6], [-9.78, 0.84, 2.98], [-10.29, 0.84, 2.98]], C.sill, [F.N[0] * -0.4, 1, F.N[2] * -0.4]); piece(B, F, [[-10.29, 0.62, 2.6], [-9.78, 0.62, 2.6], [-9.78, 0.68, 2.6], [-10.29, 0.68, 2.6]], C.sill, N);
}

/** The pavilion: flat dark panels with open joints, floating a hand over the tarmac, plants on its roof, a skylight; the cabinet: louvres on its long sides, two doors on the short one. */
export function beside(ctx) {
  const { B, near, env } = ctx, { top, roof, joint, panel } = PAVILION, sides = (R, f) => { const c = [0, 1].map((k) => R.reduce((s, p) => s + p[k] / R.length, 0)); R.forEach((p, k) => { const q = R[(k + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [t[1], -t[0]], o = (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] > 0 ? 1 : -1; f(makeFace(p[0], p[1], t[0], t[1], n[0] * o, n[1] * o), l, k); }); };
  const lie = (R) => Math.max(...R.map((p) => env.ground(...p))) - Y, foot = lie(PAVILION_RING) + 0.1, [yt, yr, yj] = [top - Y, roof - Y, joint - Y], g = 0.01;
  sides(PAVILION_RING, (F, l, k) => {
    plain(B, F, 0.03, l - 0.03, foot - 0.5, yt, -0.03, -0.025, C.gap, 'f'); const n = near ? Math.round(l / panel) : 1; for (let i = 0; i < n; i++) for (const [a, b] of near ? [[foot, yj - g], [yj + g, yt]] : [[foot, yt]]) plain(B, F, (i * l) / n + (near ? g : 0), ((i + 1) * l) / n - (near ? g : 0), a, b, near ? -0.025 : -0.03, 0, dim(C.dark, 0.94 + 0.12 * hash(i, k, 7)), near ? 'flrud' : 'fd');
    plain(B, F, 0.24, l - 0.24, yr - 0.05, yt, -0.24, -0.235, C.dark, 'b');
  });
  const lid = (R, y, col, e) => { const m = [0, 1].map((k) => R.reduce((s, p) => s + p[k] / R.length, 0)); return R.map((p) => { const d = [p[0] - m[0], p[1] - m[1]], l = Math.hypot(...d); return [m[0] + d[0] * (1 - e / l), y, m[1] + d[1] * (1 - e / l)]; }); };
  // (rim of the roof, plants with their own tones, a flat box of glass in one corner)
  { const O = lid(PAVILION_RING, top, 0, 0), I = lid(PAVILION_RING, top, 0, 0.36), R = lid(PAVILION_RING, roof, 0, 0.3), m = near ? 6 : 1; metal(B); O.forEach((p, k) => polyDir(B, [p, O[(k + 1) % 4], I[(k + 1) % 4], I[k]], C.dark, up)); B.use('stone'); B.jt = 0; const at = (i, j) => { const [x, z] = [i / m, j / m]; return [0, 1, 2].map((q) => (R[0][q] * (1 - x) + R[1][q] * x) * (1 - z) + (R[3][q] * (1 - x) + R[2][q] * x) * z); };
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) polyDir(B, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], mix(dim(C.plants, 0.8 + 0.4 * hash(i, j, 3)), TT.wood, near ? 0.35 * hash(i, j, 9) : 0.15), up); if (near) { const q = at(1.2, 1.2), F = makeFace(q[0], q[2], 0.9763, 0.2162, -0.2162, 0.9763); plain(B, F, -0.6, 0.6, yr, yr + 0.3, -0.6, 0.6, C.pale, 'fblr'); plain(B, F, -0.6, 0.6, yr + 0.3, yr + 0.31, -0.6, 0.6, C.lens, 'u'); } }
  const base = lie(POWER_RING), head = POWER.top - Y; sides(POWER_RING, (F, l, k) => {
    const long = l > 2; plain(B, F, 0, l, base - 0.5, head, -0.02, 0, long && !near ? mix(C.pale, C.dusk, 0.4) : C.pale, 'f'); if (!near) return; if (long) plain(B, F, 0.1, l - 0.1, base + 0.12, head - 0.2, 0, 0.003, C.dusk, 'f'); if (long) for (let i = 0; i < 26; i++) plain(B, F, 0.12 + (i * (l - 0.24)) / 26, 0.12 + ((i + 0.55) * (l - 0.24)) / 26, base + 0.12, head - 0.2, 0, 0.03, C.pale, 'flrud'); else { plain(B, F, l / 2 - 0.006, l / 2 + 0.006, base + 0.1, head - 0.12, 0, 0.004, C.slot, 'f'); plain(B, F, 0.08, l - 0.08, head - 0.13, head - 0.12, 0, 0.004, C.slot, 'f'); }
  });
  metal(B); polyDir(B, POWER_RING.map(([x, z]) => [x, POWER.top, z]), C.pale, up); B.jt = 0;
}
