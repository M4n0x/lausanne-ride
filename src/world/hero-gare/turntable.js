// The old railway turntable (turntable-plan.js, w30): the pit with its rail, stains, cracks and water, the bridge of two girders with rails, gratings and handrails, the ring of flat bars round it. What stands at the
// ends of the bridge and beside the pit: turntable-ends.js. The bars are drawn by the shader (materials.js barsShader), gratings and chequer plates too (styles 7 and 8 of the metal). Node-safe.
import { hash, faceNormal } from './geom.js';
import { polyDir } from './facade.js';
import { PLAIN } from './annex-kit.js';
import { PIT, CRACKS, WATER, GIRDER, DECK, HAND, RING, RIM, Y, EAST, WEST, floorAt, edgeAt } from './turntable-plan.js';
import { TT, RIVETS, GRATE, CHEQUER, lerp, mix, dim, soft, plain, lathe } from './turntable-kit.js';
import { ends, cabin, beside } from './turntable-ends.js';

/** Concrete pit: pale edge under the asphalt, ledge, stained wall, bench, a step down to the floor; moss where it stays wet. */
function pit({ B, near }) {
  const { rim, ledge, wall, bench, step, floor, rail, pivot } = PIT, n = near ? RIM : RIM / 2;
  const damp = (r, a) => Math.max(0, Math.min(1, (soft(r * Math.cos(a) * 0.55 + 11, r * Math.sin(a) * 0.55 + 5) - 0.52) * 5)), tone = (r, y, a, row) => {
    const [x, z] = [r * Math.cos(a), r * Math.sin(a)], k = 0.76 + 0.46 * soft(x * 0.8 + 3, z * 0.8);
    if (r > rim - 0.01) return row < 2 ? TT.tar : dim(TT.edge, y > -0.1 ? 1 : 0.7 + 0.3 * soft(a * 14, 1)); if (r > wall + 0.01) return TT.ledge;
    if (r > wall - 0.01) { const run = soft(a * 17, y * 0.7), low = (ledge - y) / (ledge - bench); return mix(dim(TT.wall, (0.58 + 0.62 * run) * (0.72 + 0.28 * low)), TT.moss, 0.45 * damp(r, a) * low); }
    if (r > step - 0.01) return mix(dim(TT.bench, k), TT.moss, (r < step + 0.05 ? 0.75 : 0.35) * damp(r, a)); return mix(dim(TT.floor, k * (r < 3.7 ? 0.62 : 1)), TT.moss, r > 9 ? 0.55 * damp(r, a) : 0);
  };
  const F = near ? [floor[0], [9.2, floorAt(9.2)], floor[1], [7, floorAt(7)], floor[2], [5, floorAt(5)], floor[3], [3.1, floorAt(3.1)], floor[4], floor[5]] : [floor[0], floor[1], floor[3], floor[5]];
  lathe(B, [[rim, 0], ...(near ? [[rim, -0.04], [rim, -0.04]] : []), [rim, ledge], [wall, ledge], ...(near ? [[wall, -0.55], [wall, -0.85]] : []), [wall, bench], [step, bench], ...F], n, tone);
  // the rail of the running wheels
  const { r, top } = rail, w = 0.036, rust = (R, y) => (y > top - 0.004 ? TT.head : dim(TT.rust, 0.8)), S = near ? [[r + 0.065, top - 0.13], [r + 0.01, top - 0.115], [r + 0.01, top - 0.04], [r + w, top - 0.032], [r + w, top], [r - w, top], [r - w, top - 0.032], [r - 0.01, top - 0.04], [r - 0.01, top - 0.115], [r - 0.065, top - 0.13]] : [[r + w, bench], [r + w, top], [r - w, top], [r - w, bench]];
  lathe(B, S, near ? 72 : n, rust, { mat: 'metal', jt: PLAIN }); lathe(B, [[pivot, -2.5], [pivot, -2.1], [0.45, -2.06]], near ? 20 : 8, () => TT.clip, { mat: 'metal', jt: PLAIN });
  if (!near) return;
  for (let k = 0; k < 70; k++) { const a = (2 * Math.PI * k) / 70, [c, s] = [Math.cos(a), Math.sin(a)], at = (R, t, y) => EAST.at(R * c - t * s, y, R * s + t * c), q = (R0, R1, t, y) => polyDir(B, [at(R0, -t, y), at(R1, -t, y), at(R1, t, y), at(R0, t, y)], TT.clip, [0, 1, 0]); B.use('metal'); B.jt = PLAIN; q(r - 0.17, r - 0.066, 0.09, bench + 0.014); q(r + 0.066, r + 0.17, 0.09, bench + 0.014); B.beam(at(r - 0.12, 0, bench + 0.014), at(r - 0.12, 0, bench + 0.055), 0.05, 0.05, TT.clip, [c, 0, s]); B.jt = 0; }
  // cracks and the water about the pivot
  const lay = (P, up) => P.map(([s, d]) => EAST.at(s, floorAt(Math.hypot(s, d)) + up, d)), K = [...WATER, ...WATER.map(([s, d]) => [-s, -d])], O = K.flatMap((p, k) => { const [o, q, r] = [K[(k + K.length - 1) % K.length], K[(k + 1) % K.length], K[(k + 2) % K.length]]; return [0, 1 / 3, 2 / 3].map((t) => [0, 1].map((i) => 0.5 * (2 * p[i] + (q[i] - o[i]) * t + (2 * o[i] - 5 * p[i] + 4 * q[i] - r[i]) * t * t + (3 * p[i] - o[i] - 3 * q[i] + r[i]) * t ** 3) * (1 + (t ? 0.05 * (hash(k, Math.round(9 * t), 21) - 0.5) : 0)))); }), W = lay(O, 0.009), M = EAST.at(0, -2.488, 0); B.use('metal'); B.jt = PLAIN;
  for (let k = 0; k < W.length; k++) { const T = [M, W[k], W[(k + 1) % W.length]], n = faceNormal(T); B.poly(n[1] > 0 ? T : [T[0], T[2], T[1]], TT.water, null, [0, 1, 0]); }
  B.use('stone'); let id = 0;
  for (const q of [1, -1]) for (const line of CRACKS) for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]].map((p) => [p[0] * q, p[1] * q]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], w = (i ? 0.012 + 0.022 * hash(id, 3) : 0.008), v = 0.012 + 0.022 * hash(++id, 3); polyDir(B, lay([[a[0] + n[0] * w, a[1] + n[1] * w], [b[0] + n[0] * v, b[1] + n[1] * v], [b[0] - n[0] * v, b[1] - n[1] * v], [a[0] - n[0] * w, a[1] - n[1] * w]], 0.006), TT.crack, [0, 1, 0]); }
}

/** One girder from outside: web with its stains, flange, rivets, where the braces of the handrail meet it pale streaks. */
function girder(ctx, F) {
  const { B, near } = ctx, { web, flange, end, edge, rivets } = GIRDER, S = [...edge.slice(1).map(([s]) => -s).reverse(), ...edge.map(([s]) => s)], top = -0.2;
  const col = (s, t) => { let pale = 0; for (const p of HAND.posts) pale = Math.max(pale, Math.exp(-(((s - p) / 0.3) ** 2))); return dim(TT.web, 0.66 + 0.5 * pale * (0.4 + 0.6 * t) + 0.26 * soft(s * 0.9 + 40, t * 2) + (t > 0.9 ? 0.12 : 0)); };
  const X = near ? Array.from({ length: 55 }, (_, k) => -end + (2 * end * k) / 54) : S, T = near ? [0, 0.45, 1] : [0, 1]; B.use('metal'); B.jt = PLAIN; const P = B.p, base = P.n, w = T.length; P.grow(X.length * w, X.length * w * 6);
  for (const s of X) for (const t of T) B.v(F.at(s, lerp(top, edgeAt(s), t), web), F.N, col(s, t), [s, t]);
  for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < w; j++) { const a = base + i * w + j, b = a + w; for (const x of [a, a + 1, b + 1, a, b + 1, b]) P.idx[P.ni++] = x; }
  const quad = (pts, c, dir, uvs = null) => polyDir(B, pts, c, dir, uvs), N = F.N; quad([F.at(end, top, 0), F.at(end, top, web), F.at(end, edgeAt(end), web), F.at(end, edgeAt(end), 0)], TT.web, [F.t[0], 0, F.t[1]]); quad([F.at(-end, top, 0), F.at(-end, top, web), F.at(-end, edgeAt(end), web), F.at(-end, edgeAt(end), 0)], TT.web, [-F.t[0], 0, -F.t[1]]);
  for (let i = 0, l = 0; i + 1 < S.length; i++) { const [a, b] = [S[i], S[i + 1]], [p, q] = [edgeAt(a), edgeAt(b)], h = Math.hypot(b - a, q - p); quad([F.at(a, p, flange), F.at(b, q, flange), F.at(b, q + 0.03, flange), F.at(a, p + 0.03, flange)], TT.flange, N);
    if (near) { quad([F.at(a, p + 0.03, flange), F.at(b, q + 0.03, flange), F.at(b, q + 0.03, web), F.at(a, p + 0.03, web)], TT.flange, [0, 1, 0]); B.jt = RIVETS; quad([F.at(a, p + 0.034, web + 0.012), F.at(b, q + 0.034, web + 0.012), F.at(b, q + 0.15, web + 0.012), F.at(a, p + 0.15, web + 0.012)], TT.flange, N, [[l, 0.012], [l + 0.75 * h, 0.012], [l + 0.75 * h, 0.098], [l, 0.098]]); B.jt = PLAIN; } l += 0.75 * h; }
  if (!near) { B.jt = 0; return; }
  B.jt = RIVETS; for (const [s0, s1, n] of rivets) { const step = (s1 - s0) / (n - 1), w = Math.min(0.06, step / 2), low = Math.max(edgeAt(s0), edgeAt(s1)) + 0.16, y1 = top - 0.03; for (let k = 0; k < n; k++) { const s = s0 + k * step, a = (y) => 0.75 * (y - low); quad([F.at(s - w, low, web + 0.012), F.at(s + w, low, web + 0.012), F.at(s + w, y1, web + 0.012), F.at(s - w, y1, web + 0.012)], dim(TT.web, 0.98), N, [[a(low), 0.055 - 0.75 * w], [a(low), 0.055 + 0.75 * w], [a(y1), 0.055 + 0.75 * w], [a(y1), 0.055 - 0.75 * w]]); } }
  B.jt = PLAIN; for (const p of HAND.posts) B.beam(F.at(p, HAND.foot + 0.04, HAND.d), F.at(p, HAND.strut[1], HAND.strut[0]), 0.045, 0.045, TT.foot, [0, 1, 0]); B.jt = 0;
}

/** What lies on the girders: rails with their clips, rusty chequer plates between them, gratings beside them. */
function deck(ctx) {
  const { B, near } = ctx, { rail, rails: [r0, r1], plate: [pw, py], bed, walk: [d0, d1, wy], to, motor, joint, cap } = DECK, flat = (F, s0, s1, a, b, y, col, jt) => { B.use('metal'); B.jt = jt; polyDir(B, [F.at(s0, y, a), F.at(s1, y, a), F.at(s1, y, b), F.at(s0, y, b)], col, [0, 1, 0], [[s0, a], [s1, a], [s1, b], [s0, b]]); B.jt = 0; };
  for (const F of [EAST, WEST]) {
    const [a, b] = F === EAST ? [r0, r1] : [-r1, -r0], w = 0.036; plain(B, F, a, b, near ? -0.03 : bed, 0, rail - w, rail + w, TT.rust, near ? 'fblrd' : 'fb'); flat(F, a, b, rail - w, rail + w, 0, TT.head, PLAIN);
    if (near) { plain(B, F, a, b, bed + 0.012, -0.03, rail - 0.01, rail + 0.01, dim(TT.rust, 0.7), 'fblr'); plain(B, F, a, b, bed, bed + 0.012, rail - 0.065, rail + 0.065, dim(TT.rust, 0.7), 'fblru'); for (let k = 0; k < 40; k++) for (const o of [-0.095, 0.095]) plain(B, F, a + 0.3 + 0.555 * k, a + 0.39 + 0.555 * k, bed + 0.001, bed + 0.045, rail + o - 0.029, rail + o + 0.029, TT.clip, 'fblru'); }
    flat(F, -to, to, pw, d0, bed, TT.bed, PLAIN); plain(B, F, -to, to, bed, py, pw - 0.012, pw, TT.chequer, 'f');
    // (the grating: whole over most of the way, beside the motor only its inner part)
    const [m, inner] = motor, n = near ? Math.round((m + to) / joint) : 1, e = (m + to) / n; for (let k = 0; k < n; k++) flat(F, -to + k * e, -to + (k + 1) * e, d0, d1, wy, near ? dim(TT.grate, 0.92 + 0.16 * hash(k, F === EAST ? 1 : 2, 5)) : dim(TT.grate, 0.47), near ? GRATE : PLAIN); flat(F, m, to, d0, inner, wy, near ? TT.grate : dim(TT.grate, 0.47), near ? GRATE : PLAIN);
    plain(B, F, -to, m, wy - 0.05, wy + 0.004, d1, d1 + 0.008, TT.lip, near ? 'flru' : 'f'); if (near) { plain(B, F, m, to, wy - 0.05, wy + 0.004, inner, inner + 0.008, TT.lip, 'flu'); plain(B, F, m, m + 0.008, wy - 0.05, wy + 0.004, inner, d1, TT.lip, 'ru'); for (let k = 1; k < n; k++) flat(F, -to + k * e - 0.008, -to + k * e + 0.008, d0, d1, wy + 0.005, dim(TT.lip, 0.75), PLAIN); }
  }
  if (!near) { flat(EAST, -to, 0, -pw, pw, py, mix(TT.chequer, TT.dusty, 0.7), PLAIN); flat(EAST, 0, to, -pw, pw, py, mix(TT.chequer, TT.dusty, 0.2), PLAIN); }
  else {
    // plates of 1.2 to 2.2 m, under dust in the west, rusty in the east; pale where water has stood; the cap over the pivot; what lies about: wedges, a beam
    const cut = [-to, -10.75, -9.6, -7.75, -6.3, -5.1, -3.4, -2.3, -1.05, 1.1, 2.55, 4.4, 5.6, 7.15, 8.4, 10.1, to], dust = [1, 1, 1.05, 0.9, 1, 0.45, 0.25, 0.35, 0.5, 0.4, 0.05, 0, 0, 0, 0.15, 0.9]; dust.forEach((t, k) => flat(EAST, cut[k] + 0.004, cut[k + 1] - 0.004, -pw + 0.012, pw - 0.012, py, dim(mix(TT.chequer, TT.dusty, t), 0.94 + 0.12 * hash(k, 8, 3)), CHEQUER)); flat(EAST, -to, to, -pw + 0.012, pw - 0.012, py - 0.006, TT.bed, PLAIN);
    for (const [s, d, a, b] of [[-9, 0.02, 0.42, 0.48], [-7.4, 0.1, 0.13, 0.3], [-6.6, -0.05, 0.12, 0.32], [-5.7, 0, 0.09, 0.28], [-2.4, 0.3, 0.16, 0.12], [2, -0.1, 0.2, 0.3], [4.9, 0.15, 0.15, 0.34], [8.2, -0.1, 0.22, 0.4]]) { const w = Math.round(s * 10), O = Array.from({ length: 22 }, (_, k) => { const t = (2 * Math.PI * k) / 22, q = 0.93 + 0.1 * Math.sin(2 * t + 6 * hash(w, 1, 17)) + 0.07 * Math.sin(3 * t + 6 * hash(w, 2, 17)) + 0.04 * Math.sin(5 * t + 6 * hash(w, 3, 17)); return EAST.at(s + a * q * Math.cos(t), py + 0.005, d + b * q * Math.sin(t)); }), M = EAST.at(s, py + 0.005, d); B.use('metal'); B.jt = CHEQUER; for (let k = 0; k < 22; k++) polyDir(B, [M, O[k], O[(k + 1) % 22]], TT.wet, [0, 1, 0], [M, O[k], O[(k + 1) % 22]].map((p) => [p[0], p[2]])); }
    const [c, w, h] = cap; plain(B, EAST, -c + 0.12, c - 0.12, py, h, -w, w, TT.lip, 'fbu'); for (const q of [-1, 1]) { B.use('metal'); B.jt = PLAIN; polyDir(B, [EAST.at(q * c, py, -w), EAST.at(q * c, py, w), EAST.at(q * (c - 0.12), h, w), EAST.at(q * (c - 0.12), h, -w)], TT.lip, [EAST.t[0] * q, 0.5, EAST.t[1] * q]); for (const o of [-w, w]) polyDir(B, [EAST.at(q * c, py, o), EAST.at(q * (c - 0.12), py, o), EAST.at(q * (c - 0.12), h, o)], TT.lip, o > 0 ? EAST.N : WEST.N); }
    for (const [F, s, d] of [[EAST, -10.75, 0.02], [WEST, -10.75, -0.05]]) { B.use('metal'); B.jt = PLAIN; B.beam(F.at(s - 0.3, py + 0.05, d - 0.03), F.at(s + 0.32, py + 0.03, d + 0.05), 0.13, 0.09, TT.wood, [0, 1, 0], true); } B.beam(EAST.at(-10.35, wy + 0.05, 1.19), EAST.at(-9.55, wy + 0.05, 1.0), 0.09, 0.09, TT.wood, [0, 1, 0], true); B.jt = 0;
  }
}

/** Handrails on both sides; the southern one begins at the cabin, the northern one leads outwards to a place like it at the other end. */
function hand(ctx) {
  const { B, near } = ctx, { d, top, mid, foot, posts } = HAND, w = near ? 0.022 : 0.026;
  for (const F of [EAST, WEST]) {
    const run = [...(F === EAST ? [[-7.86, top, d]] : [[-10.6, 0.88, 2.6], [-8.44, 0.89, 2.3], [-7.36, top, d]]), [posts[posts.length - 1], top, d], [11.07, 0.88, d]];
    for (const s of posts) { plain(B, F, s - w, s + w, near ? -0.12 : foot, top - 0.014, d - w, d + w, TT.iron, 'fblr'); if (near) plain(B, F, s - 0.028, s + 0.028, foot, -0.12, d - 0.028, d + 0.028, TT.foot, 'fblru'); }
    if (F === WEST) for (const [s, y, e] of run.slice(0, 2)) plain(B, F, s - w, s + w, foot, y - 0.014, e - w, e + w, TT.iron, 'fblr');
    B.use('metal'); B.jt = PLAIN; for (let k = 0; k + 1 < run.length; k++) { const [a, b] = [run[k], run[k + 1]].map(([s, y, e]) => F.at(s, y - 0.008, e)); B.beam(a, b, 0.062, 0.016, TT.iron, [0, 1, 0], true); } if (near) B.beam(F.at(posts[0], mid, d), F.at(posts[posts.length - 1], mid, d), 0.02, 0.02, TT.iron, [0, 1, 0]); B.jt = 0;
  }
}

/** The ring: sheets of flat bars, a flat rail on them, a rusty comb at their feet; two chains across each end of the bridge, a round sign on the upper one (no entry for anybody: a red ring). */
function ring(ctx) {
  const { B, near } = ctx, { r, bar: [across, along], y: [y0, y1], rail: [w, ra, rb], arcs, bars, chains, disc } = RING, per = near ? 4 : 8, RAD = Math.PI / 180, at = (R, a, y) => EAST.at(R * Math.cos(a * RAD), y, R * Math.sin(a * RAD));
  for (const [from, to] of arcs) for (let k = 0; k < bars; k += per) {
    const [a, b] = [k, k + per].map((x) => from + ((to - from) * x) / bars), m = ((a + b) / 2) * RAD, out = [EAST.t[0] * Math.cos(m) + EAST.n[0] * Math.sin(m), 0, EAST.t[1] * Math.cos(m) + EAST.n[1] * Math.sin(m)], p = (2 * r * Math.sin(((b - a) / 2) * RAD)) / per, band = (R, S, u, v, col, dir) => polyDir(B, [at(R, a, u), at(R, b, u), at(S, b, v), at(S, a, v)], col, dir);
    B.use('sign'); B.jt = 1 + across / p; polyDir(B, [at(r, a, y0), at(r, b, y0), at(r, b, y1), at(r, a, y1)], TT.bars, out, [[k, along / p], [k + per, along / p], [k + per, along / p], [k, along / p]]); B.use('metal'); B.jt = PLAIN;
    band(r + w, r - w, rb, rb, TT.bars, [0, 1, 0]); band(r + w, r + w, ra, rb, TT.bars, out); band(r - w, r - w, ra, rb, TT.bars, out.map((x) => -x)); if (near) { band(r + w, r - w, ra, ra, TT.bars, [0, -1, 0]); band(r - 0.028, r - 0.028, y0, y0 + 0.06, TT.rust, out.map((x) => -x)); band(r + 0.028, r - 0.028, y0 + 0.06, y0 + 0.06, TT.rust, [0, 1, 0]); }
  }
  if (!near) return;
  for (const [a, b, F] of [[165.5, 191.6, WEST], [-14.5, 11.6, EAST]]) {
    const P = at(r, a, 0), Q = at(r, b, 0), hang = ([hi, lo], t) => [lerp(P[0], Q[0], t), Y + lo + (hi - lo) * (2 * t - 1) ** 2, lerp(P[2], Q[2], t)]; B.use('metal'); B.jt = PLAIN; for (const c of chains) for (let k = 0; k < 14; k++) B.beam(hang(c, k / 14), hang(c, (k + 1) / 14), 0.014, 0.014, TT.chain, [0, 1, 0]);
    const [R, S, y] = disc, s = (P[0] + Q[0]) / 2, z = (P[2] + Q[2]) / 2, o = (q, t, x) => [s + F.n[0] * q * Math.cos(t) + F.t[0] * x, Y + y + q * Math.sin(t), z + F.n[1] * q * Math.cos(t) + F.t[1] * x], n = 20, T = [F.t[0], 0, F.t[1]];
    for (let k = 0; k < n; k++) { const [t, u] = [k, k + 1].map((x) => (2 * Math.PI * x) / n); polyDir(B, [o(S, t, 0.006), o(R, t, 0.006), o(R, u, 0.006), o(S, u, 0.006)], TT.red, T); polyDir(B, [o(0, t, 0.006), o(S, t, 0.006), o(S, u, 0.006)], TT.white, T); polyDir(B, [o(0, t, -0.002), o(R, t, -0.002), o(R, u, -0.002)], TT.white, T.map((x) => -x)); } B.jt = 0;
  }
}

/** Build steps, in any order. env: { ground(u, v) → height of the terrain }. lod: 'near' | 'far'. */
export function turntableTasks(B, D, env, lod = 'near') { const ctx = { B, D, env, near: lod === 'near' }; return [pit, (c) => { for (const F of [EAST, WEST]) girder(c, F); }, deck, hand, ring, ends, cabin, beside].map((f) => () => f(ctx)); }
