// Rue Caroline 9 to 11bis (w19, report 81): the insurance house on round columns with the kiosk, the shops and the tax office under it, and the low canopy to the Place Bessières.
// One block of the survey (its number changes) with other houses; owner: hero-palud. Its roofs and the walls to the yard and the valley stay as surveyed; nobody sees the yard from a street.
// Laser 2025: floors 3.0 m apart (sills 522.55, 525.55 …), underside 521.3, roof edge 540.05, top storey higher, the same bands on the north wing, both canopies. Street photos of 2024: 26 windows between posts
// 1.69 m apart, columns every fourth post 1.4 m behind the face, shop wall 3.4 m behind it, kiosk, shops, boards, colours. ASSUMED: the depth of the wall under the low canopy, the lettering of the tax office
// (a small plate; its address, 11bis, is on the photo), goods and rooms, the windows of the north wing (its bands are measured). Lines run left to right as seen from outside.
import { box, subFrame, makeFrame, rgb, hash, scale, mix, revolve, wallWithHoles, rectOutline } from './geom.js';
import { edge, runLength, strips, DETAIL } from './fronts.js';
import { letters, centred } from './etraz.js';
import { windows, WIN } from './facade.js';

const O = [292.9, -773.7], T = [0.98533, -0.17066];
export const crFrame = () => makeFrame(O, T, [-T[1], T[0]]);
export const CR = {
  street: [[278, -768], [280.7, -769.4], [283.5, -770.6], [288.4, -772.4], [292.9, -773.7], [321.8, -778.7]],
  west: [[273.2, -815.3], [271.5, -807.8], [270.8, -803.1], [270.3, -798.1], [270.3, -794.7], [270.5, -791.7], [270.9, -788.5], [272.1, -783.8], [278, -768]],
  north: [[316.9, -817.5], [277.4, -824.2]],
  podium: [[271.4, -763.8], [278, -768]], low: [[246.7, -738.6], [264.7, -758.2], [271.4, -763.8]],
  gable: [[244.39, -741.11], [246.7, -738.6]], // the end wall by the lifts of the metro: number 11 bis has its door under the canopy, not here
  module: 1.69, end: 0.92, soffit: 521.3, floor: 3, sill: 1.25, head: 3, storeys: 5, top: 536.3, roof: 540.05, wall: 3.4,
  columns: { first: 2.3, step: 6.77, n: 7, r: 0.31, c: 1.4 }, // measured from the east end
  canopy: { y0: 519.85, y1: 520.45, c: 0.6, end: 28.6 }, lowCanopy: { y0: 518.95, y1: 519.6 },
  // the floor under the house, on from the pavement: [m from the east end, height]
ground: [[0, 518.74], [4.5, 518.52], [9, 518.28], [13.6, 518.0], [18, 517.82], [22.7, 517.55], [29, 517.28], [36.3, 516.96], [45.3, 516.62], [53, 516.36], [60, 516.18], [71, 515.82], [78, 515.59], [85, 515.41], [92, 515.33]], rise: 0.24,
};
const K = {
  cream: rgb('#e2d9ca'), tan: rgb('#c39c82'), tanD: rgb('#a58069'), white: rgb('#e9e8e4'), blind: rgb('#7d7267'), curtain: rgb('#a3a69f'), soffit: rgb('#a9a9a7'), column: rgb('#85878c'), wall: rgb('#c3c2be'), wallD: rgb('#77797e'),
  asphalt: rgb('#6e6d6a'), conc: rgb('#dcdbd6'), dark: rgb('#1d1f22'), steel: rgb('#54575b'), blue: rgb('#1f55a5'), orange: rgb('#e0702a'), red: rgb('#c5242c'), green: rgb('#2f7a55'), pink: rgb('#d0577f'), yellow: rgb('#e6bd3e'), lit: rgb('#f4ead2'), mint: rgb('#9fb5a8'), leaf: rgb('#4c6b38'), glazed: rgb('#4a5654'),
};
const PANE = [rgb('#23292c'), rgb('#2d3334'), rgb('#1b2023'), rgb('#3a403e')];

/** A line [[x, z], …] walked by its length: at(s) -> [x, z]; negative c of `off` lies behind the wall. */
export function walk(P) {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = S.at(-1), seg = (s) => { let i = 0; while (i < P.length - 2 && s > S[i + 1]) i++; return i; };
  const at = (s) => { const i = seg(s), t = (s - S[i]) / (S[i + 1] - S[i]); return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; };
  const off = (s, c) => { const e = 1.2, a = at(Math.max(0, s - e)), b = at(Math.min(L, s + e)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = at(s); return [p[0] - ((b[1] - a[1]) / l) * c, p[1] + ((b[0] - a[0]) / l) * c]; };
  return { L, at, off };
}
const W0 = () => makeFrame([0, 0], [1, 0], [0, 1]);
export const chord = (a, b) => ({ F: subFrame(W0(), a[0], a[1], b[0] - a[0], b[1] - a[1]), L: Math.hypot(b[0] - a[0], b[1] - a[1]) });
export const groundAt = (e) => { const G = CR.ground; let i = 0; while (i < G.length - 2 && e > G[i + 1][0]) i++; const t = (e - G[i][0]) / (G[i + 1][0] - G[i][0]); return G[i][1] + (G[i + 1][1] - G[i][1]) * t; };
const flat = (B, a, b, c, d, ya, yb, col, up) => B.oquad([a[0], ya, a[1]], [b[0], yb, b[1]], [c[0], yb, c[1]], [d[0], ya, d[1]], col, [0, up, 0]);

/** Floor under the house: it rises a little to the wall. */
const slab = (B, a, b, c, d, ya, yb) => B.oquad([a[0], ya, a[1]], [b[0], yb, b[1]], [c[0], yb + CR.rise, c[1]], [d[0], ya + CR.rise, d[1]], K.asphalt, [0, 1, 0]);
/** Rows of windows along a line: bands, posts, frames, blinds. e0/e1: plain ends. y: underside of the lowest band; n storeys; top: higher last storey up to the roof edge. */
function ribbons(ctx, P, { y, n, e0, e1, c = 0, m = CR.module, last = null, cap = null }) {
  const { B, near } = ctx, w = walk(P), k = Math.max(1, Math.round((w.L - e0 - e1) / m)), d = (w.L - e0 - e1) / k, s = [0, ...Array.from({ length: k + 1 }, (_, i) => e0 + i * d), w.L], bay = s.slice(1).map((b, i) => chord(w.off(s[i], c), w.off(b, c)));
  const rows = Array.from({ length: n }, (_, i) => [y + i * CR.floor, y + i * CR.floor + CR.sill, y + (i + 1) * CR.floor]); if (last) rows.push([y + n * CR.floor, y + n * CR.floor + 0.55, last]);
  B.pat = -1; B.use('paint');
  if (!near) {
    const far = []; for (let i = 0; i + 1 < P.length; i++) far.push(chord(P[i], P[i + 1]));
    for (const { F, L } of far) { B.F = F; for (const [a, b, z] of rows) { B.pat = -1; box(B, F, 0, L, a, b, c - 0.1, c, K.cream, 'f'); box(B, F, 0, L, b - 0.08, b, c, c + 0.02, K.tan, 'f'); windows(ctx, F, 0, L, b, z, c - 0.05, Math.max(1, Math.round(L / d)), mix(K.white, K.tan, 0.55), WIN); } if (cap) { B.use('paint'); B.pat = -1; box(B, F, 0, L, cap[0], cap[1], c - 0.4, c + 0.25, K.conc, 'ftd'); } }
    return;
  }
  for (const [r, [a, b, z]] of rows.entries()) for (const [i, { F, L }] of bay.entries()) {
    B.F = F; B.use('paint'); B.pat = -1; const blank = i === 0 || i === bay.length - 1, up = r === rows.length - 1;
    box(B, F, 0, L, a + 0.07, b - 0.09, -0.3, 0, K.cream, 'f'); box(B, F, 0, L, a, a + 0.07, -0.3, 0.07, K.tan, 'ftd'); box(B, F, 0, L, b - 0.09, b, -0.34, 0.05, K.tan, 'ftd'); if (up && !cap) box(B, F, 0, L, z, z + 0.05, -0.3, 0, K.cream, 'f');
    if (blank) { box(B, F, 0, L, b, z, -0.34, 0, K.cream, i ? 'fl' : 'fr'); continue; }
    // half a post at each side, the frame, one pane; the blind hangs before the pane, some windows stand ajar
    const p = 0.27, g = -0.3, h = hash(i * 13 + 5, r * 29 + Math.round(P[0][0])), v = hash(i * 7 + 1, r * 11 + 3); box(B, F, 0, p, b, z, g, -0.03, K.tan, 'fr'); box(B, F, L - p, L, b, z, g, -0.03, K.tan, 'fl');
    box(B, F, p, L - p, z - 0.16, z, g, g + 0.06, K.tanD, 'fd'); const y0 = b, y1 = z - 0.16, u0 = p, u1 = L - p, t = 0.075;
    for (const [q0, q1, l0, l1, f] of [[u0, u0 + t, y0, y1, 'fr'], [u1 - t, u1, y0, y1, 'fl'], [u0 + t, u1 - t, y0, y0 + t, 'ft'], [u0 + t, u1 - t, y1 - t, y1, 'f']]) box(B, F, q0, q1, l0, l1, g - 0.05, g + 0.03, K.white, f);
    B.use('glass'); box(B, F, u0 + t, u1 - t, y0 + t, y1 - t, g - 0.05, g - 0.02, PANE[Math.floor(v * 4)], 'f'); B.use('paint');
    const down = h < 0.2 ? 1 : h < 0.4 ? 0.3 + 1.6 * (h - 0.2) : 0; if (down) box(B, F, u0 + 0.02, u1 - 0.02, y1 - (y1 - y0 - 0.05) * down, y1, g + 0.03, g + 0.08, K.blind, 'fd'); else if (h > 0.86) box(B, F, u0 + t, u1 - t, y0 + t, y1 - t, g - 0.05, g - 0.012, K.curtain, 'f');
  }
  if (cap) for (const { F, L } of bay) { B.F = F; B.use('paint'); B.pat = -1; box(B, F, 0, L, cap[0], cap[1], -0.45, 0.28, K.conc, 'ftd'); }
}

/** Hanging board across the arcade, written on both sides. */
function board(B, F, u, c0, c1, y0, y1, text, size, col = K.white, ink = K.steel) {
  B.F = F; B.use('paint'); B.pat = -1; box(B, F, u - 0.04, u + 0.04, y0, y1, c0, c1, col, 'fblrtd'); for (const c of [c0 + 0.15, c1 - 0.15]) box(B, F, u - 0.015, u + 0.015, y1, CR.soffit, c - 0.015, c + 0.015, K.steel, 'fblr');
  for (const [x, dir] of [[u + 0.04, -1], [u - 0.04, 1]]) { const Q = subFrame(F, x, dir < 0 ? c1 : c0, 0, dir); B.F = Q; centred(B, Q, text, (c1 - c0) / 2, (y0 + y1) / 2 - size / 2, size, 0.006, ink, 0.12); }
  B.F = F;
}
/** Shop window with a white frame; the room behind is one lit plane with a few things before it. */
function shop(B, F, u0, u1, y0, y1, seed, { back = K.lit, goods = [], frame = K.white, deep = 0.7 } = {}) {
  const c = 0; B.use('paint'); B.pat = -1; for (const [a, b, l, h, f] of [[u0, u0 + 0.08, y0, y1, 'fr'], [u1 - 0.08, u1, y0, y1, 'fl'], [u0, u1, y0, y0 + 0.08, 'ft'], [u0, u1, y1 - 0.08, y1, 'fd']]) box(B, F, a, b, l, h, c - deep, c + 0.05, frame, f);
  box(B, F, u0, u1, y0, y1, c - deep, c - deep + 0.01, back, 'f');
  const n = Math.max(2, Math.round((u1 - u0) / 0.55)); if (goods.length) for (let i = 0; i < n; i++) { const h = hash(seed, i, 7), u = u0 + 0.25 + ((u1 - u0 - 0.5) * i) / Math.max(1, n - 1), t = 0.25 + h * 0.6 * (y1 - y0); box(B, F, u - 0.13, u + 0.13, y0 + 0.08, y0 + 0.08 + t, c - deep + 0.1, c - deep + 0.35, goods[Math.floor(h * 97) % goods.length], 'flrt'); }
}
const door = (B, F, u0, u1, y0, y1, leaf, frame = K.white) => { B.use('paint'); B.pat = -1; box(B, F, u0, u1, y0, y1, 0, 0.04, frame, 'flrt'); B.use('glass'); box(B, F, u0 + 0.1, u1 - 0.1, y0 + 0.12, y1 - 0.1, 0, 0.05, leaf, 'f'); B.use('paint'); box(B, F, u1 - 0.2, u1 - 0.16, y0 + 0.9, y0 + 1.2, 0.05, 0.1, K.steel, 'flr'); };

const STRAIGHT = 29.3; // m of the shop wall without a bend, from the east end
function arcade(ctx) {
  const { B, near } = ctx, w = walk(CR.street), L = w.L, D = CR.wall, at = (e, c) => w.off(L - e, c), so = CR.soffit; B.pat = -1; B.use('paint');
  // underside, floor and shop wall in pieces 2 m long along the bend, longer on the straight part
  const E = near ? [0, 7, 14.5, 21.5, STRAIGHT, 32, 35, 37.5, 40, 42.5, L] : [0, 29, 37, L];
  for (let i = 0; i + 1 < E.length; i++) { const [a, b] = [E[i], E[i + 1]], ya = groundAt(a), yb = groundAt(b), p = at(a, -D), q = at(b, -D); B.F = null; flat(B, at(a, 0), at(b, 0), at(b, -D), at(a, -D), so + 0.002, so + 0.002, K.soffit, -1); slab(B, at(a, 0.05), at(b, 0.05), q, p, ya + 0.03, yb + 0.03);
    const v = [at(a, 0)[0] - p[0], 0, at(a, 0)[1] - p[1]]; if (!near || a >= STRAIGHT) B.oquad([p[0], ya - 0.4, p[1]], [q[0], yb - 0.4, q[1]], [q[0], so, q[1]], [p[0], so, p[1]], K.wall, v); }
  { const { F, L: l } = chord(at(0, -D), at(0, 0)); B.F = F; box(B, F, 0, l, groundAt(0) - 0.4, so, -0.2, 0.02, K.wallD, 'b'); box(B, F, 0, l, groundAt(0) - 0.4, so, -0.04, -0.02, K.wallD, 'f'); } // the end wall to number 15
  const C = CR.columns; for (let i = 0; i < C.n; i++) { const e = Math.min(C.first + i * C.step, L - 1.7), [x, z] = at(e, -C.c); B.F = W0(); revolve(B, x, z, [[C.r, groundAt(e) - 0.3], [C.r, so]], near ? 18 : 6, K.column, { cap: false }); }
  // the canopy under the house and its rim round the end, the row of windows between it and the underside
  const Y = CR.canopy, H = near ? [L, 42.5, 40, 37.5, 35, 32, Y.end] : [L, 37, Y.end]; B.F = null;
  for (let i = 0; i + 1 < H.length; i++) { const [a, b] = [H[i], H[i + 1]], p = at(a, -Y.c), q = at(b, -Y.c), pw = at(a, -D), qw = at(b, -D), out = [p[0] - pw[0], 0, p[1] - pw[1]]; flat(B, p, q, qw, pw, Y.y1, Y.y1, K.conc, 1); flat(B, p, q, qw, pw, Y.y0, Y.y0, K.soffit, -1); B.oquad([p[0], Y.y0, p[1]], [q[0], Y.y0, q[1]], [q[0], Y.y1, q[1]], [p[0], Y.y1, p[1]], K.conc, out); }
  { const p = at(Y.end, -Y.c), q = at(Y.end, -D), r = at(Y.end - 1, -D); B.oquad([p[0], Y.y0, p[1]], [q[0], Y.y0, q[1]], [q[0], Y.y1, q[1]], [p[0], Y.y1, p[1]], K.conc, [r[0] - q[0], 0, r[1] - q[1]]); }
  if (!near) return;
  for (let e = L - 0.6; e > 24; e -= 1.1) { const { F, L: l } = chord(at(e, -D), at(e - 1.1, -D)); B.F = F; B.use('glass'); box(B, F, 0.05, l - 0.05, Y.y1 + 0.05, so - 0.05, 0, 0.03, PANE[2], 'f'); B.use('paint'); box(B, F, -0.05, 0.05, Y.y1, so, 0, 0.1, K.steel, 'flr'); }
  // shops on the straight part: frame of the shop wall, u = -m from the east end
  const Q = edge(W0(), [at(STRAIGHT, -D), at(0, -D)]), g = (e) => groundAt(e) + 0.03 + CR.rise, u = (e) => STRAIGHT - e; B.F = Q;
  const hole = (a, b, y0, y1) => rectOutline(u(a), u(b), y0, y1); wallWithHoles(B, Q, 0, runLength([at(STRAIGHT, -D), at(0, -D)]), 516.9, so, 0, [hole(6.6, 4.2, g(5.4) + 0.7, 520.65), hole(11.6, 8.5, g(10) + 0.55, 520.07), hole(17, 14, g(15.5) + 0.6, 519.72), hole(21.9, 18.5, g(20) + 0.6, 519.6), hole(28.4, 25.2, g(26.8), 519.62)], K.wall, { depth: 0 });
  shop(B, Q, u(6.6), u(4.2), g(5.4) + 0.7, 520.65, 3, { back: K.dark, goods: [K.white, K.wallD, K.steel] }); for (const e of [5.9, 5.2]) { box(B, Q, u(e) - 0.24, u(e) + 0.24, 519.35, 520.05, -0.35, -0.3, K.white, 'f'); box(B, Q, u(e) - 0.36, u(e) + 0.36, 519.85, 520.05, -0.35, -0.29, K.white, 'f'); }
  door(B, Q, u(8.05), u(7.1), g(7.5), g(7.5) + 2.2, PANE[1]); shop(B, Q, u(11.6), u(8.5), g(10) + 0.55, 520.07, 5, { back: K.curtain, goods: [K.leaf, K.white, K.tan, K.lit] });
  door(B, Q, u(13.6), u(12.7), g(13), g(13) + 2.1, PANE[1]); shop(B, Q, u(17), u(14), g(15.5) + 0.6, 519.72, 7, { goods: [K.green, K.leaf, K.orange, K.white, K.leaf] }); box(B, Q, u(17), u(14), 519.72, 519.98, 0, 0.05, K.white, 'flrt'); centred(B, Q, 'COIFFEUR  DAMES  MESSIEURS', u(15.5), 519.78, 0.13, 0.055, K.steel);
  door(B, Q, u(18.1), u(17.3), g(17.7), g(17.7) + 2.1, K.lit); shop(B, Q, u(21.9), u(18.5), g(20) + 0.6, 519.6, 9, { back: PANE[3], goods: [K.dark, K.steel, K.white] }); box(B, Q, u(21.9), u(18.5), 519.6, 519.86, 0, 0.05, K.white, 'flrt'); centred(B, Q, 'INSTITUT DE BEAUTE', u(20.2), 519.66, 0.15, 0.055, K.steel);
  door(B, Q, u(23), u(22.15), g(22.5), g(22.5) + 2.1, K.dark); door(B, Q, u(24.6), u(23.4), g(24), g(24) + 2.35, K.mint);
  // the tax office: last door before the end wall, blue house number, green exit sign (photo); the plate with the name of the office is ours
  { const y = g(0.8); box(B, Q, u(1.4), u(0.2), y, y + 2.1, -0.02, 0.03, K.steel, 'flrt'); B.use('glass'); for (const [a, b] of [[1.32, 0.83], [0.77, 0.28]]) box(B, Q, u(a), u(b), y + 0.08, y + 2.02, 0, 0.045, PANE[2], 'f'); B.use('paint'); box(B, Q, u(0.86), u(0.82), y + 0.95, y + 1.25, 0.04, 0.1, K.white, 'flr');
    box(B, Q, u(1.92), u(1.5), y + 1.98, y + 2.2, 0, 0.03, K.blue, 'flrtd'); centred(B, Q, '11 BIS', u(1.71), y + 2.03, 0.12, 0.036, K.white); box(B, Q, u(1.72), u(1.52), y + 1.7, y + 1.87, 0, 0.02, K.green, 'f');
    box(B, Q, u(3.35), u(1.75), y + 1.2, y + 1.75, 0, 0.03, K.white, 'flrtd'); box(B, Q, u(3.35), u(3.27), y + 1.2, y + 1.75, 0.03, 0.034, K.green, 'f'); centred(B, Q, "OFFICE D IMPOT", u(2.5), y + 1.52, 0.11, 0.036, K.dark); centred(B, Q, 'LAUSANNE ET OUEST', u(2.5), y + 1.3, 0.075, 0.036, K.steel); box(B, Q, u(2.5) + 0.07, u(2.5) + 0.09, y + 1.59, y + 1.63, 0.03, 0.036, K.dark, 'f'); }
  board(B, Q, u(15.2), 0.5, 1.75, 520.35, 520.8, 'COIFFEUR', 0.18); board(B, Q, u(27.9) - 0.9, 0.35, 1.8, 519.1, 519.58, 'KIOSQUE', 0.2);
  kiosk(B, Q, u(28.4), u(25.2), g(26.8)); lobby(B, at);
}

/** The kiosk: blue fascia, open front with goods up to the ceiling, white counter, ice-cream chest, newspaper rack, orange sandwich board. */
function kiosk(B, F, u0, u1, y) {
  const top = 519.62, d = 1.1, goods = [K.red, K.yellow, K.blue, K.orange, K.white, K.green, K.pink, K.lit]; B.F = F; B.use('paint'); B.pat = -1;
  box(B, F, u0, u1, y, top, -d, -d + 0.01, K.dark, 'f'); for (const [u, f] of [[u0, 'r'], [u1, 'l']]) box(B, F, u - 0.01, u + 0.01, y, top, -d, 0, K.wall, f); box(B, F, u0, u1, top - 0.01, top, -d, 0, K.lit, 'd');
  for (let r = 0; r < 5; r++) { const s = y + 0.55 + r * 0.36; box(B, F, u0, u1, s - 0.03, s, -d, -d + 0.3, K.white, 'ft'); for (let i = 0, n = 15; i < n; i++) { const h = hash(i, r, 21), a = u0 + 0.05 + ((u1 - u0 - 0.1) * i) / n; box(B, F, a, a + 0.16, s, s + 0.14 + h * 0.13, -d + 0.05, -d + 0.24, goods[Math.floor(h * 131) % 8], 'flt'); } }
  box(B, F, u0 + 1.05, u1, y, y + 0.92, -0.35, 0.28, K.white, 'flrt'); for (let i = 0; i < 9; i++) { const h = hash(i, 3, 77), a = u0 + 1.12 + i * 0.22; box(B, F, a, a + 0.18, y + 0.92, y + 1.0 + h * 0.12, -0.25, 0.2, goods[Math.floor(h * 71) % 8], 'flrt'); }
  box(B, F, u0 - 0.05, u1 + 0.05, top, top + 0.42, -0.1, 0.32, K.blue, 'flrtd'); box(B, F, u0 - 0.05, u0 + 0.75, top + 0.02, top + 0.4, 0.3, 0.33, K.white, 'f'); centred(B, F, 'LYCA', u0 + 0.35, top + 0.14, 0.16, 0.336, K.blue); box(B, F, u0 + 0.82, u0 + 1.05, top + 0.08, top + 0.34, 0.3, 0.33, K.orange, 'f'); letters(B, F, 'CAROLINE SHOP', u0 + 1.16, top + 0.13, 0.17, 0.326, K.white, 0.15); box(B, F, u0, u1, top - 0.03, top, 0.05, 0.3, K.lit, 'd');
  for (const u of [u0, u1]) box(B, F, u - 0.05, u + 0.05, y, top, -0.05, 0.06, K.white, 'flr');
  box(B, F, u0 - 0.95, u0 - 0.2, y, y + 0.85, 0.15, 0.75, K.red, 'flr', K.white); box(B, F, u0 - 0.95, u0 - 0.2, y + 0.85, y + 0.9, 0.15, 0.75, K.white, 'flrt'); box(B, F, u0 - 0.8, u0 - 0.35, y + 0.3, y + 0.62, 0.75, 0.756, K.yellow, 'f');
  for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) box(B, F, u0 - 0.95 + i * 0.26, u0 - 0.73 + i * 0.26, y + 1.0 + r * 0.38, y + 1.3 + r * 0.38, 0, 0.05, goods[Math.floor(hash(r, i, 5) * 91) % 8], 'flrt');
  const a = u0 - 2.3, Q = subFrame(F, a, 2.0, 0, 1), Q2 = subFrame(F, a + 0.5, 2.8, 0, -1); for (const [q, s] of [[Q, 0], [Q2, 0]]) { B.F = q; const g = (u, v, c) => q(u, y + v, c - 0.22 * (v / 1.15) + s); B.oquad(g(0, 0.03, 0), g(0.8, 0.03, 0), g(0.8, 1.15, 0), g(0, 1.15, 0), K.orange, q.dir(0, 0, 1)); B.oquad(g(0.06, 0.15, 0.01), g(0.74, 0.15, 0.01), g(0.74, 0.65, 0.01), g(0.06, 0.65, 0.01), K.curtain, q.dir(0, 0, 1)); B.oquad(g(0.06, 0.7, 0.01), g(0.74, 0.7, 0.01), g(0.74, 1.08, 0.01), g(0.06, 1.08, 0.01), K.white, q.dir(0, 0, 1)); } B.F = F;
}
/** West of the kiosk: passage, pier, the glass wall of the reception over a white parapet. */
function lobby(B, at) {
  const D = CR.wall; { const { F, L } = chord(at(31.5, -D), at(30, -D)); B.F = F; B.use('paint'); box(B, F, 0.1, L - 0.1, groundAt(31), groundAt(31) + 2.45, 0, 0.03, K.dark, 'f'); }
  for (let e = 44; e > 33; e -= 1.8) { const { F, L } = chord(at(e, -D), at(e - 1.8, -D)), y = groundAt(e) + 0.1; B.F = F; B.use('glass'); box(B, F, 0.03, L - 0.03, y + 0.85, CR.canopy.y0, 0, 0.03, K.mint, 'f'); B.use('paint'); box(B, F, 0, L, y, y + 0.85, 0, 0.08, K.white, 'ft'); box(B, F, -0.03, 0.03, y + 0.85, CR.canopy.y0, 0, 0.07, K.steel, 'flr'); }
  { const { F } = chord(at(36, -D), at(34, -D)); board(B, F, 1, 0.4, 1.8, 519.0, 519.45, 'RECEPTION', 0.17); }
}

/** The low house to the Place Bessières: a white canopy round its street side, wall and glass behind it. */
function low(ctx) {
  const { B, near } = ctx, w = walk(CR.low), L = w.L, D = CR.wall, Y = CR.lowCanopy, base = walk(CR.street).L + runLength(CR.podium), g = (s) => groundAt(base + L - s), N = near ? 12 : 3, cut = Array.from({ length: N + 1 }, (_, i) => (L * i) / N); B.use('paint'); B.pat = -1;
  // canopies: the higher one over the last metres before the big house
  const rim = (P, y0, y1) => { const c = 0.12; for (let i = 0; i + 1 < P.length; i++) { const { F, L: l } = chord(P[i], P[i + 1]); B.F = F; box(B, F, i ? -0.05 : -0.1, l + 0.05, y0, y1, -0.5, c, K.conc, i ? 'frtd' : 'flrtd'); } };
  rim(CR.low, Y.y0, Y.y1); rim(CR.podium, CR.canopy.y0, CR.canopy.y1);
  const piece = (a, b, a1, b1, ya, yb, top) => { B.F = null; flat(B, a, b, b1, a1, top, top, K.soffit, -1); slab(B, a, b, b1, a1, ya + 0.03, yb + 0.03); B.oquad([a1[0], ya - 0.4, a1[1]], [b1[0], yb - 0.4, b1[1]], [b1[0], top, b1[1]], [a1[0], top, a1[1]], K.wall, [a[0] - a1[0], 0, a[1] - a1[1]]); };
  for (let i = 0; i < N; i++) piece(w.off(cut[i], 0.02), w.off(cut[i + 1], 0.02), w.off(cut[i], -D), w.off(cut[i + 1], -D), g(cut[i]), g(cut[i + 1]), Y.y0);
  { const a = CR.podium[0], b = CR.podium[1], v = walk(CR.street); piece(a, b, w.off(L, -D), v.off(0, -D), g(L), groundAt(v.L), CR.canopy.y0); }
  { const { F, L: l } = chord(w.off(0, 0), w.off(0, -D)); B.F = F; box(B, F, 0, l, g(0) - 0.4, Y.y0, -0.02, 0, K.wall, 'f'); } // its end to the bridge
  if (!near) return;
  const spot = (s0, s1) => { const q = chord(w.off(s0, -D), w.off(s1, -D)); B.F = q.F; return q; }, glaze = (s0, s1, y0) => { const { F, L: l } = spot(s0, s1), n = Math.max(1, Math.round(l / 1.6)); B.use('glass'); box(B, F, 0, l, y0, Y.y0 - 0.1, 0, 0.03, K.glazed, 'f'); B.use('paint'); for (let i = 0; i <= n; i++) box(B, F, (l * i) / n - 0.04, (l * i) / n + 0.04, y0, Y.y0 - 0.1, 0, 0.09, K.steel, 'flr'); };
  // lobby of the insurance, white wall with the cash machine, glass again behind the bus shelter
  glaze(0.4, 6.6, g(3) + 0.05); { const { F, L: l } = spot(0.6, 5); box(B, F, 0.4, l - 0.4, 518.35, 518.8, 0.1, 0.16, K.white, 'flrtd'); word(B, F, 'Retraites Populaires', l / 2, 518.47, 0.26, 0.166, K.dark); }
  { const { F } = spot(9, 14), y = g(11) + 0.03; box(B, F, 0.3, 1.3, y, y + 2.1, 0, 0.03, K.dark, 'f'); box(B, F, 1.9, 3.3, 518.2, 518.72, 0.02, 0.08, K.white, 'flrtd'); word(B, F, 'cch', 2.6, 518.34, 0.26, 0.086, K.steel); box(B, F, 3.6, 4.2, y + 0.7, y + 1.6, 0, 0.05, K.steel, 'flrt'); box(B, F, 3.7, 4.1, y + 1.15, y + 1.45, 0.05, 0.056, K.mint, 'f'); }
  glaze(17.5, L - 1.2, g(22) + 0.45);
}

// Lower-case letters in strokes, unit: height of the capitals; [width, polylines].
const arc = (x, y, rx, ry, a, b, n = 7) => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [x + rx * Math.cos(t), y + ry * Math.sin(t)]; });
const o = () => arc(0.27, 0.34, 0.25, 0.32, 0, 360, 10), LOW = {
  R: [0.62, [[0.05, 0], [0.05, 1], [0.32, 1], ...arc(0.32, 0.75, 0.24, 0.25, 90, -90, 6), [0.05, 0.5]], [[0.32, 0.5], [0.6, 0]]], P: [0.6, [[0.05, 0], [0.05, 1], [0.32, 1], ...arc(0.32, 0.74, 0.24, 0.26, 90, -90, 6), [0.05, 0.48]]],
  e: [0.54, [[0.02, 0.36], [0.52, 0.36], ...arc(0.27, 0.34, 0.25, 0.32, 5, 315, 9)]], t: [0.32, [[0.14, 0.9], [0.14, 0.12], [0.2, 0.02], [0.32, 0.02]], [[0, 0.64], [0.32, 0.64]]], r: [0.34, [[0.04, 0], [0.04, 0.66]], [[0.04, 0.45], [0.14, 0.62], [0.33, 0.65]]],
  a: [0.52, [[0.06, 0.58], [0.2, 0.67], [0.38, 0.64], [0.46, 0.5], [0.46, 0]], arc(0.24, 0.19, 0.22, 0.18, 0, 360, 8)], i: [0.12, [[0.06, 0], [0.06, 0.66]], [[0.06, 0.84], [0.06, 0.94]]], l: [0.12, [[0.06, 0], [0.06, 1]]], s: [0.44, [[0.42, 0.57], [0.24, 0.67], [0.06, 0.58], [0.07, 0.42], [0.38, 0.28], [0.42, 0.12], [0.24, 0.01], [0.02, 0.1]]],
  o: [0.54, o()], p: [0.54, [[0.04, 0.66], [0.04, -0.28]], o()], u: [0.52, [[0.04, 0.66], [0.04, 0.2], [0.14, 0.04], [0.32, 0.04], [0.46, 0.2]], [[0.46, 0.66], [0.46, 0]]], c: [0.48, arc(0.27, 0.34, 0.25, 0.32, 45, 315, 8)], h: [0.52, [[0.04, 0], [0.04, 1]], [[0.04, 0.45], [0.2, 0.65], [0.38, 0.62], [0.46, 0.46], [0.46, 0]]], ' ': [0.3],
};
export function word(B, F, text, um, y, h, c, col, sw = 0.12) {
  let u = um - ([...text].reduce((s, k) => s + LOW[k][0] + 0.14, 0) * h) / 2; const r = (h * sw) / 2, out = F.dir(0, 0, 1);
  for (const k of text) { const [w, ...lines] = LOW[k]; for (const l of lines) for (let i = 0; i + 1 < l.length; i++) { const a = [u + l[i][0] * h, y + l[i][1] * h], b = [u + l[i + 1][0] * h, y + l[i + 1][1] * h], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [((b[0] - a[0]) / d) * r, ((b[1] - a[1]) / d) * r], e = 0.5; B.oquad(F(a[0] - t[1] - t[0] * e, a[1] + t[0] - t[1] * e, c), F(b[0] - t[1] + t[0] * e, b[1] + t[0] + t[1] * e, c), F(b[0] + t[1] + t[0] * e, b[1] - t[0] + t[1] * e, c), F(a[0] + t[1] - t[0] * e, a[1] - t[0] - t[1] * e, c), col, out); } u += (w + 0.14) * h; }
}

export function buildCaroline(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod !== 'far' }, last = 539.5, cap = [539.6, CR.roof]; B.pat = -1;
  ribbons(ctx, CR.street, { y: CR.soffit, n: CR.storeys, e0: 0.42, e1: CR.end, last, cap }); ribbons(ctx, CR.west, { y: CR.soffit, n: CR.storeys, e0: 0.5, e1: 0.42, c: -0.05, last, cap });
  ribbons(ctx, CR.north, { y: CR.soffit, n: 4, e0: 0.5, e1: 0.5, c: 0.05 });
  { const { F, L } = chord(...CR.north); B.F = F; B.use('paint'); B.pat = -1; box(B, F, 0, L, 533.3, 534.48, -0.35, 0.05, K.cream, 'ft'); box(B, F, 0, L, 520.35, CR.soffit, -0.3, -0.05, K.wallD, 'f'); }
  // under the west side: the roof of the low house runs in below the big one to a row of dark windows
  { const P = CR.west; for (let i = 0; i + 1 < P.length; i++) { const w = walk(P), at = (k, c) => { let s = 0; for (let j = 0; j < k; j++) s += runLength([P[j], P[j + 1]]); return w.off(s, c); }, a = at(i, -0.05), b = at(i + 1, -0.05), a1 = at(i, -1.6), b1 = at(i + 1, -1.6); B.F = null; B.use('paint'); B.pat = -1; flat(B, a, b, b1, a1, CR.soffit, CR.soffit, K.soffit, -1); flat(B, a, b, b1, a1, 520.42, 520.42, K.conc, 1); B.use('glass'); B.oquad([a1[0], 520.42, a1[1]], [b1[0], 520.42, b1[1]], [b1[0], CR.soffit, b1[1]], [a1[0], CR.soffit, a1[1]], PANE[2], [a[0] - a1[0], 0, a[1] - a1[1]]); } }
  arcade(ctx); low(ctx);
  if (ctx.near) { const w = walk(CR.west), { F, L } = chord(w.off(19.5, 0), w.off(27.5, 0)); B.F = F; B.use('paint'); B.pat = -1; word(B, F, 'Retraites Populaires', L / 2 + 0.5, 536.65, 0.72, 0.4, K.steel); for (const [a, b, h] of [[-0.55, -0.1, 1.15], [-0.75, -0.35, 0.75]]) B.oquad(F(a, 536.45, 0.4), F(a + 0.25, 536.45, 0.4), F(b, 536.45 + h, 0.4), F(b - 0.3, 536.45 + h * 0.85, 0.4), K.green, F.dir(0, 0, 1)); }
  B.pat = 0;
}
const world = () => W0(), runs = (P) => P.slice(1).map((b, i) => [P[i], b]);
/** Rings: the walls that get a new front. The roofs stay. */
const fronts = () => [CR.street, CR.west, CR.north, CR.low, CR.podium].flatMap(runs);
export const crHide = () => strips(world(), fronts(), 0.75, 0.45), crDetails = () => strips(world(), [...fronts(), CR.gable], DETAIL, 0.6);
/** The open ground under the house and under the low canopies: outlines, cut from the collider of the block (pipeline/buildings/collider_patches.json; the storeys over the first stay solid). */
export function crOpen() {
  const s = walk(CR.street), l = walk(CR.low), line = (w, c, n) => Array.from({ length: n + 1 }, (_, i) => w.off((w.L * i) / n, c)), r2 = (P) => P.map((p) => p.map((v) => Math.round(v * 100) / 100));
  return { house: r2([...line(s, 0.6, 10), ...line(s, -CR.wall, 10).reverse()]), canopy: r2([...line(l, 0.6, 8), s.off(0, 0.6), s.off(0, -CR.wall), ...line(l, -CR.wall, 8).reverse()]) };
}
export function crColliders() {
  const s = walk(CR.street), l = walk(CR.low), base = s.L + runLength(CR.podium), C = CR.columns, mid = CR.wall / 2, decks = [], P = (p, y) => ({ x: p[0], z: p[1], y: y + 0.03 + CR.rise / 2 });
  decks.push({ pts: Array.from({ length: 13 }, (_, i) => { const e = (s.L * (12 - i)) / 12; return P(s.off(s.L - e, -mid), groundAt(e)); }).reverse(), width: CR.wall });
  decks.push({ pts: Array.from({ length: 9 }, (_, i) => { const a = (l.L * i) / 8; return P(l.off(a, -mid), groundAt(base + l.L - a)); }).concat(P(s.off(0, -mid), groundAt(s.L))), width: CR.wall });
  return { decks, circles: Array.from({ length: C.n }, (_, i) => { const e = Math.min(C.first + i * C.step, s.L - 1.7); return { p: s.off(s.L - e, -C.c), r: C.r, y0: groundAt(e) - 0.5, y1: CR.soffit }; }) };
}
