// Rue Etraz 2 (1938) and 4 (1971), w19: one block of the survey (its number changes), two houses. Owner: hero-palud. Roofs and the sides to the Rue de l'Ecole-Supérieure stay as surveyed.
// Number 4: the folded concrete grid (seven pillars 3.875 m apart, floors 3.0 m), dark metal windows, the entrance "ETRAZ 4" and, on its door, the word mark of the agency that works there.
// Number 2: dark stone, steel windows, a pair of bays from the third floor up (nothing stands on the pavement under them), set-back top floor, round lift tower.
// Pillars, beams, bays, ledge, terrace, tower: 2025 laser survey. Faces, windows, colours, entrance: free photos of 2016 along the street. They show number 2 only at its east end:
// the rest of its front follows that end and is plain; the rooms behind the shop windows are invented. The shops are those of the open data.
// Frame: u along the street from the east end of number 4 to the west (left to right as seen from the street), y up, c outward to the street (north).
import { box, makeFrame, rgb, hash, scale, wallWithHoles, rectOutline, revolve, GLYPHS } from './geom.js';
import { railing } from './kit.js';
import { rectRing } from './fronts.js';

const A = (13.884 * Math.PI) / 180, T = [-Math.cos(A), -Math.sin(A)];
export const EZ = {
  frame: { o: [351.65, -560.64], t: T, n: [-T[1], T[0]] }, base: 501.6,
  four: { u: [-0.05, 25.75], p0: 1.15, w: 3.875, n: 6, floors: [507, 510, 513, 516, 519, 522, 525], c: 1.1, back: 0.5, pier: [25.0, 25.75, 1.15], attic: { u: [5, 25.1], c: -1.9, y: 528.03 } },
  two: { u: [25.75, 48.5], c: 1.2, ledge: 512.6, terrace: 522.3, roof: 525.27, bays: [[32.4, 35.85], [36.9, 40.4]], bayC: 2.22, slab: 2.6, set: 0, attic: { c: -1.75, y: 526.8 }, lift: { u: 36.4, c: -1.3, r: 1.95, back: -7, y: 528.42 } },
};
export const ezFrame = () => makeFrame(EZ.frame.o, EZ.frame.t, EZ.frame.n);
/** Rings: the walls of the survey with the shops, signs and awnings on them (their anchors lie 0.5 m behind the wall), not its roofs (centres 0.6 m behind). */
export const ezHide = () => { const F = ezFrame(); return [[0.6, 25.35, 0.35, 3.2], [0.6, 1.2, -2.9, 1.3], [25.15, 48.02, -0.55, 4.2], [5.2, 47.95, -2, -1.6]].map((r) => rectRing(F, r)); };
/** The front of number 2 stands 1.2 m before the surveyed wall, its bays hang over the pavement (the box the survey has there is cut from the collider: collider_patches.json). */
export function ezColliders() {
  const F = ezFrame(), t = EZ.two, f = EZ.four, ring = (u0, u1, c0, c1) => [[u0, c0], [u1, c0], [u1, c1], [u0, c1]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; });
  return { decks: [], solids: [
    { ring: ring(t.u[0], t.u[1], -0.6, t.c), y0: EZ.base, y1: t.terrace }, { ring: ring(f.u[0], f.pier[1], -0.2, f.c), y0: EZ.base, y1: 525 },
    { ring: ring(t.bays[0][0], t.bays[1][1], -0.2, t.slab), y0: t.ledge, y1: t.roof },
  ] };
}

const K = {
  conc: rgb('#aca698'), concD: rgb('#8f897d'), joint: rgb('#6f695e'), metal: rgb('#393d45'), field: rgb('#31353c'), groove: rgb('#1c1e22'), blind: rgb('#8f9190'), blindL: rgb('#b9b8ae'), sky: rgb('#46586a'), black: rgb('#141416'), gold: rgb('#d9b45a'), white: rgb('#f3f3ef'),
  stone: rgb('#5d5349'), stoneD: rgb('#483f37'), steel: rgb('#1a2523'), base: rgb('#9b9280'), curtain: rgb('#857c6b'), slab: rgb('#8d877b'), leaf: rgb('#3f5a2c'), room: rgb('#bdb5a6'), floor: rgb('#54483d'), lamp: rgb('#fff6e2'), brass: rgb('#a98d52'), roof: rgb('#77736b'),
};
const GLASS = [rgb('#22241f'), rgb('#2f302b'), rgb('#191a18'), rgb('#3a3933')];

// ------------------------------------------------------------------ letters and the word mark
const MORE = { ...GLYPHS, W: [[0, 1, 0.22, 0], [0.22, 0, 0.45, 0.75], [0.45, 0.75, 0.68, 0], [0.68, 0, 0.9, 1]], Y: [[0, 1, 0.35, 0.45], [0.7, 1, 0.35, 0.45], [0.35, 0.45, 0.35, 0]], K: [[0, 0, 0, 1], [0.62, 1, 0, 0.4], [0.2, 0.58, 0.66, 0]], 1: [[0.05, 0.8, 0.25, 1], [0.25, 1, 0.25, 0]],
  0: [[0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0.6, 0.5, 0.6, 0], [0, 0, 0.6, 0], [0, 0.5, 0, 0], [0, 1, 0, 0.5]], 2: [[0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0, 0.5, 0.6, 0.5], [0, 0.5, 0, 0], [0, 0, 0.6, 0]], 3: [[0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0, 0.5, 0.6, 0.5], [0.6, 0.5, 0.6, 0], [0, 0, 0.6, 0]], 4: [[0, 1, 0, 0.5], [0, 0.5, 0.6, 0.5], [0.6, 1, 0.6, 0.5], [0.6, 0.5, 0.6, 0]], 5: [[0, 1, 0.6, 1], [0, 1, 0, 0.5], [0, 0.5, 0.6, 0.5], [0.6, 0.5, 0.6, 0], [0, 0, 0.6, 0]], 6: [[0, 1, 0.6, 1], [0, 1, 0, 0.5], [0, 0.5, 0.6, 0.5], [0, 0.5, 0, 0], [0.6, 0.5, 0.6, 0], [0, 0, 0.6, 0]], 7: [[0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0.6, 0.5, 0.6, 0]], 8: [[0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0.6, 0.5, 0.6, 0], [0, 0, 0.6, 0], [0, 0.5, 0, 0], [0, 1, 0, 0.5], [0, 0.5, 0.6, 0.5]], 9: [[0, 0.5, 0.6, 0.5], [0, 1, 0, 0.5], [0, 1, 0.6, 1], [0.6, 1, 0.6, 0.5], [0.6, 0.5, 0.6, 0], [0, 0, 0.6, 0]], '/': [[0, 0, 0.45, 1]], '.': [[0.06, 0, 0.06, 0.12]] };
const ADV = { I: 0.34, ' ': 0.45, M: 1.02, W: 1.12, 1: 0.5, '/': 0.62, '.': 0.3 };
/** Capitals in strokes `sw` (share of the height) thick, from u to the right; returns their width. */
export function letters(B, F, text, u, y, h, c, col, sw = 0.13, draw = true) {
  const s = (h * sw) / 2, at = u;
  for (const ch of text) {
    if (draw) for (const [x0, y0, x1, y1] of MORE[ch] ?? []) {
      const a = [u + x0 * h, y + s + y0 * (h - 2 * s)], b = [u + x1 * h, y + s + y1 * (h - 2 * s)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [((b[0] - a[0]) / l) * s, ((b[1] - a[1]) / l) * s], e = Math.abs(d[0]) < 1e-6 || Math.abs(d[1]) < 1e-6 ? 1 : 0.35;
      B.oquad(F(a[0] - d[1] - d[0] * e, a[1] + d[0] - d[1] * e, c), F(b[0] - d[1] + d[0] * e, b[1] + d[0] + d[1] * e, c), F(b[0] + d[1] + d[0] * e, b[1] - d[0] + d[1] * e, c), F(a[0] + d[1] - d[0] * e, a[1] - d[0] - d[1] * e, c), col, F.dir(0, 0, 1));
    }
    u += ((ADV[ch] ?? 0.82) + sw * 0.6) * h;
  }
  return u - at;
}
export const centred = (B, F, text, u, ...r) => letters(B, F, text, u - letters(B, F, text, 0, 0, r[1], 0, null, r[4], false) / 2, ...r);

// The gold capitals of the entrance, 1 high: [width, outline, hole].
const GOLD = {
  E: [0.6, [[0, 0], [0.6, 0], [0.6, 0.18], [0.21, 0.18], [0.21, 0.42], [0.55, 0.42], [0.55, 0.59], [0.21, 0.59], [0.21, 0.82], [0.59, 0.82], [0.59, 1], [0, 1]]], T: [0.66, [[0.225, 0], [0.435, 0], [0.435, 0.81], [0.66, 0.81], [0.66, 1], [0, 1], [0, 0.81], [0.225, 0.81]]],
  R: [0.7, [[0, 0], [0.21, 0], [0.21, 0.38], [0.31, 0.38], [0.47, 0], [0.7, 0], [0.51, 0.43], [0.62, 0.53], [0.66, 0.69], [0.62, 0.86], [0.52, 0.96], [0.38, 1], [0, 1]], [[0.21, 0.55], [0.35, 0.55], [0.44, 0.6], [0.455, 0.69], [0.43, 0.78], [0.35, 0.83], [0.21, 0.83]]],
  A: [0.76, [[0, 0], [0.22, 0], [0.275, 0.2], [0.485, 0.2], [0.54, 0], [0.76, 0], [0.49, 1], [0.27, 1]], [[0.32, 0.37], [0.44, 0.37], [0.38, 0.62]]], Z: [0.63, [[0, 0], [0.63, 0], [0.63, 0.18], [0.26, 0.18], [0.62, 0.83], [0.62, 1], [0.03, 1], [0.03, 0.82], [0.36, 0.82], [0, 0.17]]],
  4: [0.68, [[0.37, 0], [0.56, 0], [0.56, 0.22], [0.68, 0.22], [0.68, 0.39], [0.56, 0.39], [0.56, 1], [0.36, 1], [0, 0.4], [0, 0.22], [0.37, 0.22]], [[0.17, 0.39], [0.37, 0.39], [0.37, 0.72]]], ' ': [0.42],
};
const goldWidth = (text, h) => ([...text].reduce((w, ch) => w + GOLD[ch][0] + 0.13, 0) - 0.13) * h;
function gold(B, F, text, u, y, h, c, col) { B.pat = 0; for (const ch of text) { const [w, out, hole] = GOLD[ch], p = ([a, b]) => [u + a * h, y + b * h]; if (out) wallWithHoles(B, F, 0, 0, 0, 0, c, hole ? [hole.map(p)] : [], col, { depth: 0, outline: out.map(p) }); u += (w + 0.13) * h; } }

// Outline of the word mark, units of its drawing (199 x 72, y down): L, two strokes, P with its hole.
const bez = (p, a, b, q, n = 8) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, s = 1 - t; return [0, 1].map((k) => s ** 3 * p[k] + 3 * s * s * t * a[k] + 3 * s * t * t * b[k] + t ** 3 * q[k]); });
const MARK = {
  size: [199, 72],
  parts: [
    [[[0.41, 4], [16.65, 4], [16.65, 54.82], [44.41, 54.82], [44.41, 68.94], [0.41, 68.94]]],
    [[[87.71, 0.71], [102.06, 7.76], [69.35, 71.06], [54.76, 64]]], [[[125.35, 0.71], [139.94, 7.76], [107.24, 71.06], [92.65, 64]]],
    [[[166.53, 45.88], [166.53, 68.94], [150.29, 68.94], [150.29, 4], [176.41, 4], ...bez([176.41, 4], [191, 4], [199, 14.35], [199, 24.94]), ...bez([199, 24.94], [199, 35.77], [191.24, 45.88], [176.41, 45.88])],
      [[166.53, 18.35], [166.53, 31.53], [175.71, 31.53], ...bez([175.71, 31.53], [180.18, 31.53], [182.76, 28.24], [182.76, 24.94]), ...bez([182.76, 24.94], [182.76, 21.65], [180.18, 18.35], [175.71, 18.35])]],
  ],
};
/** The word mark with its left top corner at (u, y), k metres per unit. */
function mark(B, F, u, y, k, c, col) {
  const p = ([a, b]) => [u + a * k, y - b * k], pat = B.pat; B.pat = -1;
  for (const [out, ...holes] of MARK.parts) wallWithHoles(B, F, 0, 0, 0, 0, c, holes.map((h) => h.map(p)), col, { depth: 0, outline: out.map(p) });
  B.pat = pat;
}

// ------------------------------------------------------------------ number 4
const tone = (i, k) => scale(K.conc, 0.94 + 0.12 * hash(i * 7 + 3, k * 13 + 1));

/** One field of a beam: the front is narrowest in the middle, sloped faces above and below run back to the windows. y = top at the back. */
function beam(B, F, u0, u1, y, col) {
  const { c, back } = EZ.four, m = (u0 + u1) / 2, P = [[u0, y - 0.64, c - 0.04], [m, y - 0.5, c + 0.06], [u1, y - 0.64, c - 0.04], [u1, y - 0.2, c - 0.04], [m, y - 0.29, c + 0.06], [u0, y - 0.2, c - 0.04]].map((p) => F(...p)), out = F.dir(0, 0, 1), up = F.dir(0, 1, 0.4), dn = F.dir(0, -1, 0.4), b = (u, dy) => F(u, y - dy, back);
  B.oquad(P[0], P[1], P[4], P[5], col, out); B.oquad(P[1], P[2], P[3], P[4], col, out);
  B.oquad(P[5], P[4], b(m, 0), b(u0, 0), col, up); B.oquad(P[4], P[3], b(u1, 0), b(m, 0), col, up);
  B.oquad(P[0], P[1], b(m, 0.7), b(u0, 0.7), col, dn); B.oquad(P[1], P[2], b(u1, 0.7), b(m, 0.7), col, dn);
}
/** One storey of a pillar: the front is widest at the fold, a third of the way up, and narrow at both ends. */
function pillar(B, F, u, y0, y1, col, foot = false) {
  const { c, back } = EZ.four, ym = foot ? y0 : y0 + (y1 - y0) * 0.36, S = [[y0, 0.17, c - 0.1], [ym, 0.27, c + 0.02], [y1, 0.17, c - 0.1]], out = F.dir(0, 0, 1);
  for (let i = foot ? 1 : 0; i < 2; i++) { const [a, h, q] = S[i], [b, g, r] = S[i + 1];
    B.oquad(F(u - h, a, q), F(u + h, a, q), F(u + g, b, r), F(u - g, b, r), col, out);
    for (const s of [-1, 1]) B.oquad(F(u + s * h, a, q), F(u + s * 0.3, a, back - 0.05), F(u + s * 0.3, b, back - 0.05), F(u + s * g, b, r), col, F.dir(s, 0, 0.3)); }
}
/** Blind of a window: 0 up … 1 down to the panels; the lower floors as on the photo. */
const blindOf = (i, k) => (k === 0 ? [0.45, 0.6, 1, 1, 1, 0][i] : k === 1 ? [0, 0.5, 0, 0, 0.45, 0][i] : (() => { const h = hash(i * 31 + 5, k * 17 + 2); return h < 0.52 ? 0 : h < 0.75 ? 0.35 : h < 0.9 ? 0.6 : 1; })());

/** Window between two pillars: three lights over three panels, box of the blind above. Returns the two posts. */
function window4(B, F, u0, u1, y, i, k) {
  const c = EZ.four.back, h = 2.3, s = 0.82, g = 2.0, um = (u0 + u1) / 2, X = [um - 0.68, um + 0.68], e = [[u0 + 0.06, X[0] - 0.05], [X[0] + 0.05, X[1] - 0.05], [X[1] + 0.05, u1 - 0.06]], out = F.dir(0, 0, 1), b = blindOf(i, k);
  B.use('paint'); B.pat = -1; box(B, F, u0, u1, y - 0.02, y + s, c - 0.06, c - 0.02, K.metal, 'f'); box(B, F, u0, u1, y + s - 0.07, y + s + 0.03, c - 0.1, c + 0.05, K.metal, 'ft'); box(B, F, u0, u1, y + g, y + h + 0.05, c - 0.1, c + 0.26, K.metal, 'fd');
  for (const x of X) box(B, F, x - 0.05, x + 0.05, y, y + g, c - 0.12, c + 0.03, K.metal, 'flr');
  for (const [x, w] of [[u0, 0.06], [u1 - 0.06, 0.06]]) box(B, F, x, x + w, y, y + g, c - 0.12, c + 0.01, K.metal, 'flr');
  e.forEach(([a, z], j) => {
    B.use('paint'); box(B, F, a + 0.07, z - 0.07, y + 0.1, y + s - 0.13, c - 0.06, c - 0.012, K.groove, 'f'); box(B, F, a + 0.085, z - 0.085, y + 0.115, y + s - 0.145, c - 0.06, c - 0.004, K.field, 'f');
    const v = hash(i * 5 + j, k * 11 + 4), col = GLASS[Math.floor(v * 4)], tilt = j === 1 && b < 0.4 && !(i === 5 && k === 0) && v < 0.6, y0 = y + s + 0.03;
    if (tilt) { // the middle light stands ajar, its top leans into the room
      const q = (u, t, d = 0) => F(u, y0 + (y + g - y0) * t, c - 0.05 - 0.26 * t + d); B.use('paint'); box(B, F, a - 0.03, z + 0.03, y0, y + g + 0.02, c - 0.6, c - 0.55, K.black, 'f'); for (const [u, n] of [[a - 0.03, 1], [z + 0.03, -1]]) B.oquad(F(u, y0, c - 0.55), F(u, y0, c - 0.04), F(u, y + g + 0.02, c - 0.04), F(u, y + g + 0.02, c - 0.55), K.black, F.dir(n, 0, 0)); B.oquad(F(a, y + g + 0.02, c - 0.55), F(z, y + g + 0.02, c - 0.55), F(z, y + g + 0.02, c - 0.04), F(a, y + g + 0.02, c - 0.04), K.black, [0, -1, 0]); B.oquad(q(a, 0), q(z, 0), q(z, 0.96), q(a, 0.96), K.metal, out); B.use('glass'); B.oquad(q(a + 0.08, 0.07, 0.008), q(z - 0.08, 0.07, 0.008), q(z - 0.08, 0.89, 0.008), q(a + 0.08, 0.89, 0.008), K.sky, out);
    } else { B.use('glass'); box(B, F, a, z, y0, y + g, c - 0.12, c - 0.08, col, 'f'); }
  });
  if (b) { const n = Math.round((b * (g - s - 0.05)) / 0.078), col = hash(i, k * 3 + 9) < 0.25 || (i === 0 && k === 0) ? K.blindL : K.blind; B.use('paint');
    for (let j = 0; j < n; j++) { const t = y + g - j * 0.078; B.oquad(F(u0 + 0.03, t, c + 0.09), F(u1 - 0.03, t, c + 0.09), F(u1 - 0.03, t - 0.05, c + 0.15), F(u0 + 0.03, t - 0.05, c + 0.15), col, F.dir(0, 0.6, 1)); }
    const t = y + g - n * 0.078; box(B, F, u0 + 0.03, u1 - 0.03, t - 0.05, t, c + 0.08, c + 0.16, col, 'fd'); }
  return X;
}

/** Room behind a shop window: plain walls, a lit ceiling, a few pieces of furniture; seen through the pane. */
export function room(B, F, u0, u1, y0, y1, c, d, seed, tint) {
  B.use('paint'); B.pat = -1; const b = c - d, q = (p, r, s, t, col, n) => B.oquad(F(...p), F(...r), F(...s), F(...t), col, F.dir(...n));
  q([u0, y0, b], [u1, y0, b], [u1, y1, b], [u0, y1, b], K.room, [0, 0, 1]); q([u0, y0, b], [u1, y0, b], [u1, y0, c], [u0, y0, c], K.floor, [0, 1, 0]); q([u0, y1, b], [u1, y1, b], [u1, y1, c], [u0, y1, c], K.room, [0, -1, 0]); for (const [u, s] of [[u0, 1], [u1, -1]]) q([u, y0, b], [u, y0, c], [u, y1, c], [u, y1, b], scale(K.room, 0.8), [s, 0, 0]);
  const n = Math.max(2, Math.round((u1 - u0) / 1.3));
  for (let i = 0; i < n; i++) { const u = u0 + ((i + 0.5) * (u1 - u0)) / n, h = hash(seed * 7 + i, 31), w = 0.3 + h * 0.2;
    box(B, F, u - w, u + w, y1 - 0.03, y1 - 0.01, b + d * 0.35, b + d * 0.5, K.lamp, 'd'); box(B, F, u - w, u + w, y0 + 0.1, y0 + 0.75 + h * 0.5, b, b + 0.4, h < 0.5 ? tint : K.floor, 'flrt'); box(B, F, u - w * 0.8, u + w * 0.8, y0 + 1.35, y0 + 1.95, b, b + 0.03, h < 0.6 ? K.sky : K.curtain, 'f');
    if (h > 0.35) box(B, F, u - 0.22, u + 0.22, y0, y0 + 0.6 + h * 0.35, b + d * 0.62, b + d * 0.62 + 0.4, h > 0.7 ? tint : K.white, 'flrt'); }
}
const pane = (B, F, u0, u1, y0, y1, c) => { B.use('pane'); B.pat = -1; box(B, F, u0, u1, y0, y1, c, c, GLASS[0], 'f'); };

function numberFour(ctx) {
  const { B } = ctx, F = ezFrame(), f = EZ.four, [a, z] = f.u, at = (i) => f.p0 + i * f.w, y0 = EZ.base; B.F = F; B.use('stone'); B.pat = -1;
  f.floors.forEach((y, k) => { for (let i = 0; i < f.n; i++) beam(B, F, at(i), at(i + 1), y, tone(i, k)); for (const [p, q] of [[0.55, at(0)], [at(f.n), f.pier[0]]]) box(B, F, p, q, y - 0.64, y - 0.2, f.back, f.c - 0.04, tone(p, k), 'flrtd'); });
  for (let i = 0; i <= f.n; i++) for (let k = 0; k < f.floors.length; k++) { const y = f.floors[k]; pillar(B, F, at(i), k ? f.floors[k - 1] - 0.21 : y0, y - 0.63, tone(i + 9, k), !k); B.use('paint'); box(B, F, at(i) - 0.008, at(i) + 0.008, y - 0.63, y - 0.205, 0, f.c - 0.036, K.joint, 'f'); B.use('stone'); }
  // the flutes at both ends, the smooth pier towards number 2, the plain strip towards number 6
  box(B, F, at(f.n), f.pier[0], y0, 525, 0, 0.62, K.concD, 'f'); box(B, F, at(0) - 0.6, at(0), y0, 525, 0, 0.62, K.concD, 'f'); box(B, F, f.pier[0], f.pier[1], y0, 525.95, -0.1, f.pier[2], scale(K.conc, 0.88), 'flrbt'); box(B, F, a, 0.55, y0, 525, -2.7, 0.82, scale(K.conc, 0.95), 'flrt');
  for (let k = 0; k + 1 < f.floors.length; k++) for (let i = 0; i < f.n; i++) window4(B, F, at(i) + 0.3, at(i + 1) - 0.3, f.floors[k], i, k);
  // ground floor: five shop windows of the hairdresser over a plastered base, the entrance in the last bay
  const top = f.floors[0] - 0.68, sill = 504.1;
  for (let i = 0; i < f.n - 1; i++) { const u0 = at(i) + 0.28, u1 = at(i + 1) - 0.28, m = u0 + (u1 - u0) * 0.36, c = f.back; B.use('stone'); box(B, F, u0, u1, y0, sill, c - 0.1, c, K.base, 'f'); B.use('paint'); box(B, F, u0, u1, sill, sill + 0.08, c - 0.1, c + 0.05, K.metal, 'ft'); box(B, F, u0, u1, top - 0.45, top + 0.05, c - 0.1, c - 0.02, K.black, 'fd');
    for (const x of [u0, m, u1 - 0.07]) box(B, F, x, x + 0.07, sill, top, c - 0.14, c, K.metal, 'flr'); room(B, F, u0, u1, sill, top, c - 0.12, 2.0, i + 3, rgb('#7b3b34')); pane(B, F, u0, u1, sill, top - 0.45, c - 0.1); B.use('paint'); if (i % 2 === 0) centred(B, F, 'HAIR IN THE CITY', (u0 + u1) / 2, top - 0.3, 0.17, c - 0.012, K.white, 0.11); }
  { const u0 = at(5) + 0.28, u1 = at(6) - 0.28, fl = 503.57, c = f.back, b = -0.9, um = (u0 + u1) / 2, d = b + 0.5; B.use('paint'); box(B, F, u0, u1, top - 0.6, top + 0.05, c - 0.1, c + 0.12, K.black, 'fd'); box(B, F, u0, u1, y0, fl, b, c + 0.1, K.concD, 'ft');
    box(B, F, u0, u1, fl, top, b, b + 0.01, K.black, 'f'); box(B, F, u0 - 0.02, u0, fl, top, b, c, K.black, 'r'); box(B, F, u1, u1 + 0.02, fl, top, b, c, K.black, 'l'); box(B, F, u0, u1, top - 0.58, top - 0.57, b, c, K.groove, 'd');
    B.use('glass'); box(B, F, u0, u1, fl, top - 0.58, d - 0.02, d, GLASS[2], 'f'); B.use('paint'); for (const x of [u0, um - 0.55, um + 0.55, u1 - 0.06]) box(B, F, x, x + 0.06, fl, top - 0.58, d, d + 0.05, K.metal, 'flr'); box(B, F, um - 0.55, um + 0.6, 505.55, 505.62, d, d + 0.05, K.metal, 'f'); box(B, F, um + 0.42, um + 0.45, fl + 0.75, fl + 1.65, d + 0.04, d + 0.09, K.brass, 'flr');
    gold(B, F, 'ETRAZ 4', um - goldWidth('ETRAZ 4', 0.27) / 2, top - 0.42, 0.27, c + 0.128, K.gold); mark(B, F, um - 0.44, 505.22, 0.82 / 199, d + 0.012, K.white); } // the agency's word mark: on the glass of the door, left of the handle
  // roof edge, rail and plants of the terrace, the set-back floor behind it
  B.use('stone'); box(B, F, a, f.pier[0], 524.86, 525.05, 0.2, f.c - 0.12, K.conc, 'ftb'); railing(ctx, F, [[0.2, 0.75], [f.pier[0], 0.85]], 525.02, 0.94, K.metal, 0.45);
  for (const [u, h] of [[2.4, 2.4], [5.6, 2.2], [10.4, 2.5], [15, 1.7], [19.4, 2.6]]) { B.use('stone'); box(B, F, u - 0.4, u + 0.4, 525, 525.5, -0.65, 0.1, K.slab, 'fblrt'); B.use('paint'); const [x, , w] = F(u, 0, -0.28); revolve(B, x, w, [[0.06, 525.5], [0.5, 525.5 + h * 0.4], [0.62, 525.5 + h * 0.62], [0.4, 525.5 + h * 0.88], [0, 525.5 + h]], 7, K.leaf, { cap: false }); }
  glazed(B, F, f.attic.u[0], f.attic.u[1], 525, f.attic.y - 0.26, f.attic.c, 1.6); B.use('paint'); box(B, F, f.attic.u[0] - 0.05, f.attic.u[1] + 0.1, f.attic.y - 0.28, f.attic.y, f.attic.c - 0.1, -1.66, K.slab, 'flrtd');
}
/** Plain glass front of a set-back floor. */
function glazed(B, F, u0, u1, y0, y1, c, step) {
  B.pat = -1; B.use('glass'); box(B, F, u0, u1, y0, y1, c - 0.05, c, GLASS[1], 'f'); B.use('paint'); const n = Math.round((u1 - u0) / step);
  for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; box(B, F, u - 0.05, u + 0.05, y0, y1, c, c + 0.05, K.metal, 'f'); } box(B, F, u0, u1, y0, y0 + 0.25, c, c + 0.06, K.metal, 'ft');
}

// ------------------------------------------------------------------ number 2
const ROWS = { low: [[507.62, 509.85], [510.6, 512.4]], high: [[514, 515.9], [517, 518.9], [520, 521.75]], top: [523.05, 524.75] };
/** Steel window: lights between broad posts; the first one is a single pane, the others have two bars; some with a curtain. Returns the hole. */
function steel(B, F, u0, u1, y0, y1, c, n, seed, plain = 0) {
  const d = 0.16, w = (u1 - u0) / n, g = c - d; B.use('stone'); B.pat = -1;
  B.oquad(F(u0, y0, c), F(u1, y0, c), F(u1, y0, g), F(u0, y0, g), K.stone, F.dir(0, 1, 0)); B.oquad(F(u0, y1, c), F(u1, y1, c), F(u1, y1, g), F(u0, y1, g), K.stoneD, F.dir(0, -1, 0)); for (const [u, s] of [[u0, 1], [u1, -1]]) B.oquad(F(u, y0, c), F(u, y1, c), F(u, y1, g), F(u, y0, g), K.stone, F.dir(s, 0, 0));
  for (let i = 0; i < n; i++) { const a = u0 + i * w, b = a + w, h = hash(seed * 13 + i, 77); B.use('glass'); box(B, F, a, b, y0, y1, g, g, GLASS[Math.floor(h * 4)], 'f'); B.use('paint');
    if (h > 0.68) for (const [p, q] of h > 0.84 ? [[a + 0.08, a + w * 0.36], [b - w * 0.32, b - 0.08]] : [[a + 0.08, b - 0.08]]) box(B, F, p, q, h > 0.84 ? y0 : y0 + (y1 - y0) * 0.45, y1, g, g + 0.006, K.curtain, 'f');
    if (i !== plain) for (const t of [1 / 3, 2 / 3]) box(B, F, a, b, y0 + (y1 - y0) * t - 0.02, y0 + (y1 - y0) * t + 0.02, g, g + 0.05, K.steel, 'ft'); }
  B.use('paint'); for (let i = 0; i <= n; i++) { const u = u0 + i * w, e = i === 0 || i === n ? 0.05 : 0.085, m = Math.min(u1 - e, Math.max(u0 + e, u)); box(B, F, m - e, m + e, y0, y1, g, g + 0.08, K.steel, 'flr'); } box(B, F, u0, u1, y0, y0 + 0.07, g, g + 0.08, K.steel, 'ft'); box(B, F, u0, u1, y1 - 0.07, y1, g, g + 0.08, K.steel, 'fd');
  return rectOutline(u0, u1, y0, y1);
}
const SHOPS = [ // u0, u1, door (its middle), top, name, colour inside; the pavement falls 1.2 m from the west end to the east end
  { u: [26.15, 29.0], door: 28.3, top: 507.05, floor: 503.95, name: 'PARTICULES EN SUSPENSION', h: 0.15, tint: rgb('#7a2530') }, { u: [29.3, 32.2], door: 29.95, top: 507.05, floor: 504.13, name: 'INSTITUT LES ORCHIDEES', h: 0.16, tint: rgb('#8b6f8d') },
  { u: [32.7, 39.8], door: 36.3, top: 507.1, floor: 504.56, name: 'BEAUTYBAR', h: 0.28, tint: rgb('#6a3a2c') }, { u: [41.9, 48.05], door: 45.0, top: 507.25, floor: 505.03, name: 'SWISS SPORT STYLE', h: 0.22, tint: rgb('#7f2b2b') },
];

/** The names the model writes itself: no second sign for them (pipeline/signs). */
export const ezNames = () => ['HAIR IN THE CITY', ...SHOPS.map((s) => s.name)];

function numberTwo(ctx) {
  const { B } = ctx, F = ezFrame(), t = EZ.two, [a, z] = t.u, c = t.c, y0 = EZ.base, H = [], [b0, b1] = [t.bays[0][0], t.bays[1][1]]; B.F = F; B.pat = -1; let seed = 1;
  const add = (u0, u1, [p, q], n, plain) => H.push(steel(B, F, u0, u1, p, q, c, n, seed++, plain));
  for (const r of [...ROWS.low, ...ROWS.high]) { add(a + 0.35, b0 - 0.4, r, 3); add(b1 + 0.45, z - 0.55, r, 4, 3); } for (const r of ROWS.low) { add(b0 + 0.35, b0 + 3.75, r, 2, -1); add(b0 + 4.25, b1 - 0.3, r, 2, -1); }
  for (const [i, s] of SHOPS.entries()) { const [u0, u1] = s.u, g = c - 0.2, w = 0.6, foot = s.floor + 0.35; H.push(rectOutline(u0, u1, s.floor, s.top));
    B.use('paint'); for (const [u, k] of [[u0, 1], [u1, -1]]) B.oquad(F(u, s.floor, c), F(u, s.top, c), F(u, s.top, g), F(u, s.floor, g), K.steel, F.dir(k, 0, 0)); B.oquad(F(u0, s.top, c), F(u1, s.top, c), F(u1, s.top, g), F(u0, s.top, g), K.steel, F.dir(0, -1, 0)); box(B, F, u0, u1, y0, s.floor, g - 0.2, c, K.stoneD, 't');
    for (const [p, q] of [[u0, s.door - w], [s.door + w, u1]]) { if (q - p < 0.15) continue; box(B, F, p, q, s.floor, foot, g - 0.05, g + 0.03, K.steel, 'ft'); const n = Math.max(1, Math.round((q - p) / 1.7)); for (let j = 0; j <= n; j++) { const u = Math.min(q - 0.05, Math.max(p + 0.05, p + ((q - p) * j) / n)); box(B, F, u - 0.05, u + 0.05, foot, s.top, g - 0.05, g + 0.05, K.steel, 'flr'); } }
    box(B, F, u0, u1, s.top - 0.09, s.top, g - 0.05, g + 0.06, K.steel, 'fd'); box(B, F, s.door - w, s.door + w, s.floor + 2.1, s.floor + 2.18, g - 0.05, g + 0.05, K.steel, 'fd'); box(B, F, s.door + w - 0.2, s.door + w - 0.16, s.floor + 0.8, s.floor + 1.5, g + 0.03, g + 0.09, K.brass, 'flr');
    room(B, F, u0, u1, s.floor, s.top, g - 0.03, 2.3, i + 11, s.tint); pane(B, F, u0, u1, s.floor, s.top, g); B.use('paint'); centred(B, F, s.name, (u0 + u1) / 2, s.top + 0.29 - s.h / 2, s.h, c + 0.012, K.white, 0.12); }
  { const u0 = 40.35, u1 = 41.45, y = 507.0, fl = 504.63, g = c - 0.35; H.push(rectOutline(u0, u1, fl, y)); B.use('paint'); box(B, F, u0, u1, fl, y, g, g, K.steel, 'f'); box(B, F, u0, u1, y0, fl, g, c, K.stoneD, 't'); for (const [u, k] of [[u0, 1], [u1, -1]]) B.oquad(F(u, fl, c), F(u, y, c), F(u, y, g), F(u, fl, g), K.stoneD, F.dir(k, 0, 0)); B.use('glass'); box(B, F, u0 + 0.16, u1 - 0.16, fl + 0.3, y - 0.2, g, g + 0.02, GLASS[1], 'f'); } // door of the house
  B.use('stone'); wallWithHoles(B, F, a, z, y0, t.terrace, c, H, K.stone, { depth: 0 }); box(B, F, a, z, y0, t.terrace, -0.6, c, K.stone, 'r');
  // ledge over the second floor; with the bays it is their floor slab
  for (const [p, q, d] of [[a, b0, 1.45], [b0, b1, t.slab], [b1, z, 1.62]]) box(B, F, p, q, t.ledge, t.ledge + 0.27, c, d, K.stoneD, 'flrtd');
  for (const [k, [p, q]] of t.bays.entries()) { const C = t.bayC, Q = [...ROWS.high, ROWS.top].map((r) => steel(B, F, p + 0.22, q - 0.22, ...r, C, 2, 40 + seed++, k)); B.use('stone'); wallWithHoles(B, F, p, q, t.ledge + 0.27, t.roof - 0.25, C, Q, K.stone, { depth: 0 }); box(B, F, p, q, t.ledge + 0.27, t.roof - 0.25, 0, C, K.stone, 'lr'); }
  const [r0, r1] = [t.bays[0][1], t.bays[1][0]]; box(B, F, r0, r1, t.ledge + 0.27, t.roof - 0.25, 1.25, 1.35, K.stoneD, 'f'); box(B, F, b0 - 0.05, b1 + 0.05, t.roof - 0.25, t.roof, -0.3, t.slab, K.slab, 'flrtd');
  // terrace of the top floor, its rail; the floor itself stands back at the surveyed wall
  for (const [p, q, n] of [[a, b0, 3], [b1, z, 4]]) { box(B, F, p, q, t.terrace - 0.16, t.terrace, -0.1, c + 0.22, K.slab, 'ftd'); railing(ctx, F, [[p, c], [q, c]], t.terrace, 0.92, K.steel, 0.4); const y = [t.terrace, t.roof - 0.25], h = steel(B, F, p + 0.35, q - 0.4, t.terrace + 0.12, 524.7, t.set, n, 60 + n, -1); B.use('stone'); wallWithHoles(B, F, p, q, ...y, t.set, [h], K.stone, { depth: 0 }); box(B, F, p, q, t.roof - 0.25, t.roof - 0.05, -0.3, 0.45, K.slab, 'flrtd'); }
  glazed(B, F, a, z - 0.5, 525.1, t.attic.y - 0.15, t.attic.c, 1.9); B.use('paint'); box(B, F, a, z - 0.45, t.attic.y - 0.17, t.attic.y + 0.03, t.attic.c - 0.15, t.attic.c + 0.25, K.slab, 'flrtd');
  lift(B, F, 12);
}
/** Round lift tower on the roof: half a cylinder to the street, straight sides behind. */
function lift(B, F, n) {
  const l = EZ.two.lift, y0 = 525.1; B.use('stone'); B.pat = -1; const P = [[l.u - l.r, l.back], ...Array.from({ length: n + 1 }, (_, i) => { const w = Math.PI - (Math.PI * i) / n; return [l.u + l.r * Math.cos(w), l.c + l.r * Math.sin(w)]; }), [l.u + l.r, l.back]], up = [0, 1, 0];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], m = [(p[0] + q[0]) / 2 - l.u, (p[1] + q[1]) / 2 - (l.c + l.back) / 2]; B.oquad(F(p[0], y0, p[1]), F(q[0], y0, q[1]), F(q[0], l.y, q[1]), F(p[0], l.y, p[1]), K.roof, F.dir(m[0], 0, m[1])); if (i > 0 && i + 1 < P.length) B.otri(F(P[0][0], l.y, P[0][1]), F(p[0], l.y, p[1]), F(q[0], l.y, q[1]), K.slab, up); });
}

/** From afar: flat walls in the same colours. */
function plainBoth(B) {
  const F = ezFrame(), f = EZ.four, t = EZ.two, y0 = EZ.base, [a, z] = t.u, [b0, b1] = [t.bays[0][0], t.bays[1][1]], c = f.c - 0.06, e = 0.05; B.F = F; B.pat = -1;
  B.use('stone'); box(B, F, f.u[0], f.pier[1], y0, 525.05, -2.7, c, K.conc, 'fl'); box(B, F, f.pier[0], f.pier[1], 522, 525.95, -0.1, f.pier[2], K.conc, 'flrt'); box(B, F, f.u[0], f.pier[1], 525.04, 525.05, 0.2, c, K.conc, 't');
  for (let i = 0; i < f.n; i++) { const u0 = f.p0 + i * f.w + 0.3, u1 = u0 + f.w - 0.6; for (let k = 0; k < 6; k++) { const y = f.floors[k], b = blindOf(i, k); B.use('paint'); box(B, F, u0, u1, y - 0.08, y + 2.38, c, c + e, K.metal, 'f'); B.use(b > 0.5 ? 'paint' : 'glass'); box(B, F, u0 + 0.08, u1 - 0.08, y + 0.85, y + 1.95, c + e, c + 2 * e, b > 0.5 ? K.blind : GLASS[1], 'f'); }
    B.use('paint'); box(B, F, u0, u1, i < 5 ? 504.1 : 503.5, 506.32, c, c + e, K.black, 'f'); }
  glazedFar(B, F, f.attic.u[0], f.attic.u[1], 525, f.attic.y - 0.26, f.attic.c); box(B, F, f.attic.u[0], f.attic.u[1], f.attic.y - 0.28, f.attic.y, f.attic.c - 0.1, -1.66, K.slab, 'ftd');
  B.use('stone'); box(B, F, a, z, y0, t.terrace, -0.6, t.c, K.stone, 'fr'); box(B, F, a, z, t.terrace - 0.16, t.terrace, -0.1, t.c + 0.22, K.slab, 'ftd'); box(B, F, a, z, t.terrace, t.roof - 0.1, -0.05, t.set, K.stone, 'f'); box(B, F, a, z, t.roof - 0.25, t.roof - 0.05, -0.3, 0.45, K.slab, 'ftd'); box(B, F, b0, b1, t.ledge, t.ledge + 0.27, t.c, t.slab, K.stoneD, 'flrtd'); box(B, F, b0, b1, t.roof - 0.25, t.roof, -0.3, t.slab, K.slab, 'flrtd');
  const win = (u0, u1, [p, q], d) => { B.use('glass'); box(B, F, u0, u1, p, q, d, d + e, GLASS[0], 'f'); };
  for (const r of [...ROWS.low, ...ROWS.high]) { win(a + 0.35, b0 - 0.4, r, t.c); win(b1 + 0.45, z - 0.55, r, t.c); } for (const r of ROWS.low) { win(b0 + 0.35, b0 + 3.75, r, t.c); win(b0 + 4.25, b1 - 0.3, r, t.c); } win(a + 0.35, b0 - 0.4, [522.45, 524.7], t.set); win(b1 + 0.45, z - 0.4, [522.45, 524.7], t.set);
  for (const s of SHOPS) win(...s.u, [s.floor, s.top], t.c);
  for (const [p, q] of t.bays) { B.use('stone'); box(B, F, p, q, t.ledge + 0.2, t.roof - 0.2, 0, t.bayC, K.stone, 'flr'); for (const r of [...ROWS.high, ROWS.top]) win(p + 0.22, q - 0.22, r, t.bayC); }
  glazedFar(B, F, a, z - 0.5, 525.1, t.attic.y, t.attic.c); lift(B, F, 5);
}
const glazedFar = (B, F, u0, u1, y0, y1, c) => { B.use('glass'); box(B, F, u0, u1, y0, y1, c, c, GLASS[1], 'f'); B.use('paint'); };

export function buildEtraz(B, { lod = 'near' } = {}) {
  if (lod === 'near') { const ctx = { B, near: true }; numberFour(ctx); numberTwo(ctx); } else plainBoth(B);
  B.F = null; return B;
}
