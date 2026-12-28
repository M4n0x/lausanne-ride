// Tribunal fédéral (Federal Supreme Court, Avenue du Tribunal-Fédéral, 1922-1927; w19, report 50). Owner: hero-palud.
// Measured in the 2025 laser survey: plan, eaves, attic, ridges, portico, stairs, cheeks, flag pole (every edge lies symmetrical to the axis within 2 cm).
// Rows of windows, columns, sculpture, doors and colours from photos; the backs, which no photo shows, are kept plain.
// Frame: u along the front (right when facing it), y up, c outward to the lake; u = 0 on the axis, c = 0.2 the wall of the wings.
// - portico: four fluted columns, entablature LEX · IVSTITIA · PAX, pediment with Justice, three doors under reliefs, stone attic behind, flag
// - wings of nine bays and end wings of four, stone attic, tiled roofs with copper gutters; behind them the library with its apse, two courts
//   and the two grey wings of the extension
// - in front: stairs between two pedestals with lamps. The wide flights down to the avenue belong to the stairs layer (pipeline/stairs/by_hand.json);
//   their stepped sides with the piers, the walls of the two paved courts beside them and the parapets of the terrace stand here (report 148)
import { box, rectOutline, wallWithHoles, moulding, revolve, planeFan, subFrame, makeFrame, inscription, rgb, hash } from './geom.js';

const A = (35.245 * Math.PI) / 180;
export const TF = {
  frame: { o: [783.795, -591.875], t: [Math.cos(A), Math.sin(A)], n: [-Math.sin(A), Math.cos(A)] },
  base: 526.6, wall: 0.2, half: 55.1, back: -10.75, end: -19.7, inner: 44.3, eave: 549.75, over: 1.22,
  roof: { step: 551.35, c0: -0.55, c1: -10.35, u: 54.75, ui: 44.5, uv: 44.75, ce: -18.85, ridge: 554.62, rc: -5.45, ru: 49.65, re: -13.9 },
  bays: Array.from({ length: 9 }, (_, i) => 13.75 + 4.7 * i), sides: [3.1, 7.55, 12.0, 16.45],
  block: { half: 10.4, c: 2.0 }, attic: { half: 10.25, c0: -6.95, c1: 2.4, over: 0.5, top: 555.2, floor: 553.75 },
  portico: { floor: 530.78, cols: [-8.65, -2.885, 2.885, 8.65], c: 6.1, r: 0.83, soffit: 546.9, half: 9.25, face: 7.0, tip: 8.23, wing: 10.45, low: 549.85, apex: 553.65 },
  tent: { u: 6.75, c0: -5.0, c1: 1.2, eave: 554.85, ridge: 556.12, c: -1.9, hip: 2.9 },
  stairs: { half: 7.15, out: 9.75, c0: 6.95, c1: 14.15, n: 18, foot: 527.8, cheek: 12.1, cheekY: 530.78 },
  pole: { c: 1.35, top: 566.0 },
  // stone beside the wide flights, every piece as [u0, u1, c0, c1, foot, top]; `both` stands on either side, the courts lie a little differently
  lower: {
    both: [[20.35, 21.88, 31.05, 33.75, 522.8, 525.88], [20.35, 21.88, 28.2, 31.05, 522.8, 526.79], [20.35, 21.88, 25.3, 28.2, 523.5, 527.69], [19.95, 22.3, 23.05, 25.3, 524.5, 529.79], [22.3, 61.2, 24.5, 25.07, 525.9, 528.53], [59.8, 62.1, 22.25, 24.5, 525.9, 529.77]],
    west: [[21.88, 30.25, 33.05, 33.8, 522.8, 525.44], [29.5, 30.25, 33.8, 37.85, 522.8, 524.97], [29.5, 30.25, 37.85, 40.9, 522.8, 524.5], [61.9, 62.5, 19.4, 22.25, 526.2, 528.46]],
    east: [[21.88, 30.15, 33.05, 33.8, 522.8, 525.45], [29.4, 30.15, 33.8, 37.9, 522.8, 525.0]],
    plinth: { u0: 20.35, u1: 22.05, c0: 33.75, c1: 35.13, foot: 522.8, west: 523.8, east: 523.95 },
    cubes: { u: [10.1, 12.2, 14.3, 16.4], c: 21.12, half: 0.23, foot: 527.4, top: 528.09 },
  },
  library: { half: 21.95, eaveHalf: 22.35, c0: -29.0, c1: -47.35, e0: -28.6, e1: -48.35, eave: 546.95, ridge: 552.95, rc: -38.45, ru: 12.95 },
  spine: { half: 7.2, eaveHalf: 7.95, ridge: 551.72, c1: -36.45, low: 542.2, lowHalf: 12.2, cross: 17.5, crossTop: 550.05 },
  apse: { c: -45.9, r: 7.6 },
  annex: { u0: 22.95, u1: 56.4, c0: -30.7, c1: -42.8, leg: 43.1, legC: -20.9, top: 549.75, base: 529.5, wallU: 55.0, wallC: -41.4, link: 26.9, linkC: -28.35 },
};
export const tfFrame = () => makeFrame(TF.frame.o, TF.frame.t, TF.frame.n);

const ASHLAR = 1;
const K = {
  stone: rgb('#aaaca7'), light: rgb('#b6b8b3'), shade: rgb('#989a95'), granite: rgb('#a9adae'), step: rgb('#9b9d9b'), relief: rgb('#bdbfb9'),
  copper: rgb('#93b7a3'), copperDark: rgb('#7fa390'), tile: rgb('#5f4d45'), glass: rgb('#1b2228'), dark: rgb('#1d1c1b'), frame: rgb('#cfcabb'), blind: rgb('#d9c9a8'),
  bronze: rgb('#2c2b2a'), gold: rgb('#a58a55'), iron: rgb('#26282a'), white: rgb('#e6e6e2'), red: rgb('#c8141f'), slab: rgb('#6f7176'), slabDark: rgb('#54565b'), gravel: rgb('#a5a39c'), sheet: rgb('#d8dadb'), garden: rgb('#5d5a3c'), letters: rgb('#8d8a7c'),
};
const up = [0, 1, 0];

/** Window of w x (y0..y1) in a wall: a hole for `wallWithHoles`, and its glass, bars and (some) blinds. */
const hole = (o) => rectOutline(o.uc - o.w / 2, o.uc + o.w / 2, o.y0, o.y1);
function pane(B, Fs, o, near, bars = K.frame, rows = 4) {
  const a = o.uc - o.w / 2, b = o.uc + o.w / 2, d = near ? -(o.depth ?? 0.3) : 0.03, h = hash(Math.round(o.uc * 13 + Fs.o[0]), Math.round(o.y0 * 7));
  B.use('glass'); box(B, Fs, a, b, o.y0, o.y1, d - 0.1, d, K.glass, 'f');
  if (near) {
    B.use('paint');
    const e = d + 0.05, q = (u0, u1, y0, y1) => box(B, Fs, u0, u1, y0, y1, d, e, bars, 'f');
    q(a, a + 0.07, o.y0, o.y1); q(b - 0.07, b, o.y0, o.y1); q(a, b, o.y0, o.y0 + 0.08); q(a, b, o.y1 - 0.07, o.y1); q(o.uc - 0.05, o.uc + 0.05, o.y0, o.y1);
    for (let k = 1; k < rows; k++) { const y = o.y0 + ((o.y1 - o.y0) * k) / rows; q(a, b, y - 0.024, y + 0.024); }
    if (rows > 3) for (const s of [-1, 1]) { const u = o.uc + (s * o.w) / 4; q(u - 0.02, u + 0.02, o.y0, o.y1); }
    if (o.blind !== false && h > 0.8) box(B, Fs, a, b, o.y1 - (o.y1 - o.y0) * (0.15 + 0.35 * hash(Math.round(o.uc * 5), 3)), o.y1, d, d + 0.12, K.blind, 'fd');
  }
  B.use('stone');
}
/** Wall [u0, u1] x [y0, y1] with windows; far away: a plain face with dark panes on it. */
function wall(B, Fs, u0, u1, y0, y1, ops, col, near, pat = ASHLAR, bars, rows) {
  B.F = Fs; B.use('stone'); B.pat = near ? pat : 0;
  if (near && ops.length) wallWithHoles(B, Fs, u0, u1, y0, y1, 0, ops.map(hole), col, { depth: ops[0].depth ?? 0.3, revealCol: K.shade }); else box(B, Fs, u0, u1, y0, y1, -0.1, 0, col, 'f');
  B.pat = 0;
  for (const o of ops) pane(B, Fs, o, near, bars, rows);
}
const W = (uc, w, y0, y1, extra) => ({ uc, w, y0, y1, ...extra });

/** Entablature under the gutter: architrave line, bed mouldings, modillions, cornice of 1.22 m with its copper gutter. */
function cornice(B, Fs, a, b, near, { ea = TF.over, eb = TF.over } = {}) {
  const E = TF.eave, o = TF.over; B.F = Fs; B.use('stone'); B.pat = 0;
  if (near) {
    moulding(B, Fs, a, b, [[0, 546.72], [0.09, 546.78], [0.09, 546.95], [0, 547.0]], K.light);
    moulding(B, Fs, a - 0.15, b + 0.15, [[0, 548.3], [0.08, 548.36], [0.08, 548.6], [0.2, 548.72], [0.2, 548.98]], K.light);
    for (let u = a + 0.35; u < b - 0.1; u += 0.94) box(B, Fs, u - 0.2, u + 0.2, 548.98, 549.18, 0.05, o - 0.22, K.light, 'flrd');
  }
  B.quad(Fs(a - ea, 549.18, 0), Fs(b + eb, 549.18, 0), Fs(b + eb, 549.18, o - 0.1), Fs(a - ea, 549.18, o - 0.1), near ? K.shade : K.dark);
  box(B, Fs, a - ea, b + eb, 549.18, 549.62, 0, o - 0.1, K.light, 'flr'); 
  B.use('paint'); box(B, Fs, a - ea, b + eb, 549.6, E, 0, o, K.copperDark, near ? 'flrd' : 'flr'); box(B, Fs, a - ea, b + eb, E - 0.01, E, -0.6, o, K.copper, 't'); B.use('stone');
}

/** Front of the old building: granite foot, ground floor, string course, three storeys with their framed windows, cornice. */
function elevation(B, Fs, len, at, near, { ends = [1.75, 1.75], e } = {}) {
  const T = TF, G = 530.45;
  wall(B, Fs, 0, len, T.base, G, [], K.granite, near);
  wall(B, Fs, 0, len, G, 533.7, at.map((u) => W(u, 1.45, 531.6, 533.1)), K.stone, near, ASHLAR, K.frame, 3);
  wall(B, Fs, 0, len, 533.7, 549.2, at.flatMap((u) => [W(u, 1.45, 535.0, 537.1), W(u, 1.45, 538.7, 541.05), W(u, 1.45, 542.7, 544.95)]), K.stone, near);
  if (near) {
    moulding(B, Fs, -0.24, len + 0.24, [[0, 533.62], [0.05, 533.68], [0.05, 534.1], [0.22, 534.24], [0.24, 534.5], [0.06, 534.62]], K.light);
    for (const u of at) {
      for (const y of [531.6, 535.0]) box(B, Fs, u - 0.85, u + 0.85, y - 0.12, y, 0, 0.09, K.light, 'flrtd');
      for (const s of [-1, 1]) for (const [p, q, d] of [[0.88, 1.36, 0.1], [0.98, 1.05, 0.15], [1.1, 1.17, 0.15], [1.22, 1.29, 0.15]]) box(B, Fs, u + (s > 0 ? p : -q), u + (s > 0 ? q : -p), 538.06, 545.75, 0, d, d > 0.1 ? K.light : K.stone, 'flr');
      moulding(B, Fs, u - 1.62, u + 1.62, [[0, 537.62], [0.12, 537.72], [0.3, 537.88], [0.3, 538.06]], K.light);
      moulding(B, Fs, u - 1.5, u + 1.5, [[0.1, 545.75], [0.16, 545.82], [0.16, 546.0], [0.3, 546.14], [0.3, 546.3]], K.light);
      box(B, Fs, u - 0.85, u + 0.85, 538.58, 538.7, 0, 0.1, K.light, 'flrtd'); box(B, Fs, u - 0.85, u + 0.85, 542.56, 542.7, 0, 0.1, K.light, 'flrtd');
      box(B, Fs, u - 0.6, u + 0.6, 541.55, 542.15, 0, 0.07, K.light, 'flrtd'); box(B, Fs, u - 0.45, u + 0.45, 541.68, 542.02, 0, 0.1, K.stone, 'flrtd');
    }
    // round shields between the windows of the first floor
    const m = at.length > 1 ? at.slice(1).map((u, i) => (u + at[i]) / 2) : [], first = at[0] - ends[0], last = at.at(-1) + ends[1];
    for (const u of [first, ...m, last]) shield(B, Fs, u, 536.6);
  } else { box(B, Fs, 0, len, 534.1, 534.6, 0, 0.24, K.light, 'ftd'); for (const u of at) for (const s of [-1, 1]) box(B, Fs, u + s * 1.1 - 0.24, u + s * 1.1 + 0.24, 538.0, 546.2, 0, 0.12, K.light, 'f'); }
  cornice(B, Fs, 0, len, near, e);
}

const disc = (u, y, r, n = 12) => Array.from({ length: n }, (_, k) => [u + r * Math.cos((2 * k * Math.PI) / n), y + r * Math.sin((2 * k * Math.PI) / n)]);
/** A flat dome on the wall: rings [radius, height over the wall]. */
function boss(B, Fs, u, y, rings, col, n = 12) {
  for (let i = 0; i + 1 < rings.length; i++) {
    const p = disc(u, y, rings[i][0], n), q = disc(u, y, rings[i + 1][0], n);
    for (let k = 0; k < n; k++) { const j = (k + 1) % n, a = ((k + 0.5) * 2 * Math.PI) / n; B.oquad(Fs(...p[k], rings[i][1]), Fs(...p[j], rings[i][1]), Fs(...q[j], rings[i + 1][1]), Fs(...q[k], rings[i + 1][1]), col, Fs.dir(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 1)); }
  }
  planeFan(B, Fs, disc(u, y, rings.at(-1)[0], n), rings.at(-1)[1], col);
}
const shield = (B, Fs, u, y) => boss(B, Fs, u, y, [[0.5, 0], [0.47, 0.08], [0.38, 0.05], [0.24, 0.09], [0.2, 0.17], [0.08, 0.24]], K.light);

/** Fluted column with its bell-shaped capital of leaves. */
function column(B, F, u, near) {
  const P = TF.portico, [x, , z] = F(u, 0, P.c), r = P.r, y0 = P.floor, y1 = P.soffit; B.use('stone'); B.pat = 0;
  if (!near) { revolve(B, x, z, [[r, y0], [r * 0.9, 544.6], [r * 1.05, 546.5]], 8, K.stone, { cap: false }); box(B, F, u - 1.12, u + 1.12, 546.5, y1, P.c - 1.12, P.c + 1.12, K.light, 'fblrd'); return; }
  revolve(B, x, z, [[r * 1.16, y0], [r * 1.2, y0 + 0.14], [r * 1.12, y0 + 0.28], [r * 1.02, y0 + 0.36]], 24, K.light, { cap: false });
  // shaft: 20 flutes, slight swelling
  const n = 20, rows = [[r, y0 + 0.34], [r * 0.99, y0 + 5], [r * 0.95, y0 + 9.6], [r * 0.89, 544.45]], at = (R, y, k) => { const a = (k * Math.PI) / (2 * n), g = k % 4 === 0 ? 1 : k % 4 === 2 ? 0.925 : 0.975; return [x + R * g * Math.cos(a), y, z + R * g * Math.sin(a)]; };
  const np = B.np;
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 4 * n; k++) { const a = ((k + 0.5) * Math.PI) / (2 * n); B.np = null; B.oquad(at(...rows[i], k), at(...rows[i], k + 1), at(...rows[i + 1], k + 1), at(...rows[i + 1], k), K.stone, [Math.cos(a), 0, Math.sin(a)]); }
  B.np = np;
  revolve(B, x, z, [[r * 0.93, 544.42], [r * 0.99, 544.5], [r * 0.93, 544.6], [r * 0.9, 545.2], [r * 0.94, 545.9], [r * 1.12, 546.42], [r * 1.18, 546.55]], 24, K.stone, { cap: false });
  for (const [m, y, h, w, R0, R1, off] of [[14, 544.6, 0.62, 0.34, 0.93, 1.05, 0], [14, 545.1, 0.7, 0.32, 0.93, 1.1, 0.5], [8, 545.55, 0.95, 0.42, 0.95, 1.3, 0]]) for (let k = 0; k < m; k++) {
    const a = ((k + off) * 2 * Math.PI) / m, c = Math.cos(a), s = Math.sin(a), q = (d, R, yy) => [x + c * R * r - s * d, yy, z + s * R * r + c * d];
    const p = [q(-w / 2, R0, y), q(w / 2, R0, y), q(w / 2, (R0 + R1) / 2, y + h * 0.6), q(-w / 2, (R0 + R1) / 2, y + h * 0.6), q(0, R1 + 0.06, y + h)];
    B.oquad(p[0], p[1], p[2], p[3], K.relief, [c, 0, s]); B.otri(p[3], p[2], p[4], K.relief, [c, 0.2, s]);
  }
  box(B, F, u - 1.12, u + 1.12, 546.55, y1, P.c - 1.12, P.c + 1.12, K.light, 'fblrd');
}

/** Standing figure in relief against a wall at depth c. */
function figure(B, F, u, c, y, h, n = 7, col = K.relief, r = 0.13) {
  const [x, , z] = F(u, 0, c);
  revolve(B, x, z, [[r * h, y], [r * 0.92 * h, y + h * 0.35], [r * 0.7 * h, y + h * 0.55], [r * 0.98 * h, y + h * 0.74], [r * 0.8 * h, y + h * 0.8], [0.045 * h, y + h * 0.83], [0.07 * h, y + h * 0.9], [0.055 * h, y + h * 0.97], [0.01, y + h]], n, col, { cap: false });
}

function portal(B, F, uc, near, text) {
  const P = TF.portico, c = TF.block.c, y0 = P.floor, y1 = 535.9, h = 1.05; B.F = F;
  if (!near) { B.use('glass'); box(B, F, uc - h, uc + h, y0, y1, c, c + 0.03, K.dark, 'f'); B.use('stone'); box(B, F, uc - 2.05, uc + 2.05, 536.2, 538.5, c, c + 0.4, K.relief, 'flrtd'); return; }
  const d = c - 0.75;
  B.use('paint'); box(B, F, uc - h, uc + h, y0, y1, d - 0.1, d, K.bronze, 'f');
  for (const s of [-1, 1]) {
    const a = s < 0 ? uc - h + 0.06 : uc + 0.03, b = s < 0 ? uc - 0.03 : uc + h - 0.06, m = (a + b) / 2;
    B.use('glass'); box(B, F, a + 0.1, b - 0.1, y0 + 0.35, 534.05, d, d + 0.03, K.glass, 'f'); B.use('paint');
    for (const [p, q, r, t] of [[a + 0.12, a + 0.18, y0 + 0.5, 533.85], [b - 0.18, b - 0.12, y0 + 0.5, 533.85], [a + 0.12, b - 0.12, y0 + 0.5, y0 + 0.56], [a + 0.12, b - 0.12, 533.79, 533.85]]) box(B, F, p, q, r, t, d + 0.03, d + 0.08, K.gold, 'flrtd');
    for (const k of [-1, 0, 1]) { box(B, F, m + k * 0.17 - 0.025, m + k * 0.17 + 0.025, y0 + 0.62, 533.7, d + 0.04, d + 0.09, K.gold, 'flr'); boss(B, F, m + k * 0.17, y0 + 0.75, [[0.05, d + 0.08], [0.03, d + 0.13]], K.gold, 6); }
    for (const y of [532.05, 533.0]) box(B, F, a, b, y - 0.03, y + 0.03, d + 0.02, d + 0.05, K.bronze, 'f');
    box(B, F, a - 0.03, a + 0.06, y0, 534.15, d, d + 0.07, K.bronze, 'flr'); box(B, F, b - 0.06, b + 0.03, y0, 534.15, d, d + 0.07, K.bronze, 'flr');
  }
  box(B, F, uc - h, uc + h, 534.15, 534.6, d, d + 0.12, K.bronze, 'flrtd'); inscription(B, F, text, uc, 534.29, text.length > 16 ? 0.125 : 0.15, d + 0.13, K.gold);
  B.use('glass'); box(B, F, uc - h, uc + h, 534.6, y1, d, d + 0.03, K.glass, 'f'); B.use('paint');
  for (let k = 0; k <= 12; k++) { const u = uc - h + (k * 2 * h) / 12; box(B, F, u - 0.016, u + 0.016, 534.6, y1, d + 0.03, d + 0.06, K.bronze, 'f'); }
  for (let k = 1; k < 6; k++) box(B, F, uc - h, uc + h, 534.6 + k * 0.217 - 0.016, 534.6 + k * 0.217 + 0.016, d + 0.03, d + 0.06, K.bronze, 'f');
  B.use('stone');
  for (const [u0, u1, a, b] of [[uc - h, uc - h, y0, y1], [uc + h, uc + h, y0, y1]]) B.quad(F(u0, a, c), F(u1, a, d), F(u1, b, d), F(u0, b, c), K.shade);
  B.quad(F(uc - h, y1, c), F(uc + h, y1, c), F(uc + h, y1, d), F(uc - h, y1, d), K.shade);
  // frame with its row of beads, half columns on both sides, relief over them
  for (const s of [-1, 1]) {
    box(B, F, uc + (s > 0 ? h : -h - 0.32), uc + (s > 0 ? h + 0.32 : -h), y0, y1 + 0.12, c, c + 0.12, K.light, 'flr');
    const [x, , z] = F(uc + s * 1.72, 0, c + 0.1); revolve(B, x, z, [[0.37, y0], [0.37, y0 + 0.22], [0.32, y0 + 0.3], [0.31, 535.0], [0.29, 535.75], [0.38, 535.92], [0.38, 536.02]], 12, K.light, { cap: false });
    box(B, F, uc + s * 1.72 - 0.42, uc + s * 1.72 + 0.42, 536.0, 536.2, c, c + 0.52, K.light, 'flrd');
  }
  box(B, F, uc - h - 0.32, uc + h + 0.32, y1, 536.2, c, c + 0.2, K.light, 'fd');
  box(B, F, uc - 2.05, uc + 2.05, 536.2, 538.35, c, c + 0.42, K.stone, 'flrd');
  moulding(B, F, uc - 2.15, uc + 2.15, [[0, 538.2], [0.1, 538.26], [0.1, 538.36], [0.2, 538.5]], K.light, { c: c + 0.42 }); box(B, F, uc - 2.35, uc + 2.35, 538.49, 538.5, c, c + 0.62, K.light, 't');
  for (const k of [-1.75, -1.4, -1.05, -0.7, 0.72, 1.06, 1.42, 1.77]) figure(B, F, uc + k, c + 0.42, 536.32, 1.6 + 0.14 * hash(Math.round(k * 9), Math.round(uc)), 6, K.relief, 0.1);
  box(B, F, uc - 0.45, uc + 0.45, 536.45, 537.2, c + 0.42, c + 0.5, K.light, 'flrtd');
}

function portico(B, F, near) {
  const T = TF, P = T.portico, X = T.block, b3 = [-5.77, 0, 5.77]; B.F = F;
  // the wall behind the columns, its returns to the wings
  const Fw = makeFrame([F(-X.half, 0, X.c)[0], F(-X.half, 0, X.c)[2]], F.t, F.n), hu = (u) => u + X.half;
  B.F = Fw; B.use('stone'); B.pat = near ? ASHLAR : 0;
  const ops = b3.flatMap((u) => [W(hu(u), 1.6, 539.05, 541.5, { blind: u > 0 }), W(hu(u), 1.6, 543.2, 545.45, { blind: false })]);
  if (near) { wallWithHoles(B, Fw, 0, 2 * X.half, P.floor, 549.2, 0, [...ops.map(hole), ...b3.map((u) => rectOutline(hu(u) - 1.05, hu(u) + 1.05, P.floor + 0.001, 535.9))], K.stone, { depth: 0 }); B.pat = 0; for (const o of ops) { const s = subFrame(Fw, 0, 0, 1, 0); wallWithHoles(B, s, o.uc - 0.8, o.uc + 0.8, o.y0, o.y1, 0, [hole(o)], K.stone, { depth: 0.3, revealCol: K.shade }); } } else box(B, Fw, 0, 2 * X.half, P.floor, 549.2, -0.1, 0, K.stone, 'f');
  B.pat = 0; for (const o of ops) pane(B, Fw, o, near);
  if (near) for (const u of b3) {
    for (const s of [-1, 1]) box(B, Fw, hu(u) + s * 1.15 - 0.22, hu(u) + s * 1.15 + 0.22, 538.55, 545.9, 0, 0.12, K.light, 'flr');
    box(B, Fw, hu(u) - 1.5, hu(u) + 1.5, 545.9, 546.2, 0, 0.22, K.light, 'flrtd'); box(B, Fw, hu(u) - 0.65, hu(u) + 0.65, 542.0, 542.8, 0, 0.08, K.light, 'flrtd'); box(B, Fw, hu(u) - 0.92, hu(u) + 0.92, 542.98, 543.2, 0, 0.12, K.light, 'flrtd'); box(B, Fw, hu(u) - 0.92, hu(u) + 0.92, 538.9, 539.05, 0, 0.12, K.light, 'flrtd');
  }
  portal(B, F, b3[0], near, 'BUNDESGERICHT'); portal(B, F, b3[1], near, 'TRIBUNAL FEDERAL'); portal(B, F, b3[2], near, 'TRIBUNALE FEDERALE');
  for (const s of [-1, 1]) {
    const Fs = s > 0 ? subFrame(F, X.half, X.c, 0, -1) : subFrame(F, -X.half, T.wall, 0, 1), D = X.c - T.wall;
    B.F = Fs; B.use('stone'); B.pat = near ? ASHLAR : 0; box(B, Fs, 0, D, T.base, 549.2, -0.1, 0, K.stone, 'f'); B.pat = 0;
    B.F = F; box(B, F, s * X.half - (s > 0 ? 1.4 : 0), s * X.half + (s > 0 ? 0 : 1.4), T.base, P.floor, X.c - 0.1, X.c, K.granite, 'f');
    cornice(B, Fs, 0, D, near, s > 0 ? { ea: T.over, eb: -T.over } : { ea: -T.over, eb: T.over });
    const Fc = subFrame(F, s > 0 ? P.half + 0.1 : -X.half, X.c, 1, 0); cornice(B, Fc, 0, X.half - P.half - 0.1, near, s > 0 ? { ea: 0, eb: 0 } : { ea: 0, eb: 0 });
  }
  B.F = F; for (const u of P.cols) column(B, F, u, near);
  // entablature: architrave, frieze with the words, cornice all round
  const H = P.half, c1 = P.face, sides = [[subFrame(F, -H, c1, 1, 0), 2 * H], [subFrame(F, H, c1, 0, -1), c1 - X.c], [subFrame(F, -H, X.c, 0, 1), c1 - X.c]], o = P.tip - c1;
  B.use('stone');
  for (const [Fs, L] of sides) {
    B.F = Fs; B.pat = near ? ASHLAR : 0; box(B, Fs, 0, L, P.soffit, 549.2, -0.1, 0, K.stone, 'f'); B.pat = 0;
    if (near) { const lone = L > 10, a = lone ? 0 : 0.01; moulding(B, Fs, a - 0.08, L - a + 0.08, [[0, 547.24], [0.08, 547.3], [0.08, 547.42], [0, 547.46]], K.light); moulding(B, Fs, a - 0.1, L - a + 0.1, [[0, 548.4], [0.08, 548.46], [0.08, 548.66], [0.2, 548.78], [0.2, 548.98]], K.light); const n = Math.round(L / 0.98); for (let k = 0; k <= n; k++) { const u = (k * L) / n; box(B, Fs, u - 0.21, u + 0.21, 548.98, 549.18, 0.05, o - 0.2, K.light, 'flrd'); } }
  }
  B.F = F; const e = P.wing;
  box(B, F, -e + 0.08, e - 0.08, 549.18, 549.6, X.c, P.tip - 0.08, K.light, 'flrd'); B.use('paint'); box(B, F, -e, e, 549.58, 549.74, X.c, P.tip, K.copperDark, near ? 'flrd' : 'flr'); box(B, F, -e, e, 549.73, 549.74, P.face - 0.6, P.tip, K.copper, 't'); B.use('stone');
  // ceiling between the beams
  B.quad(F(-H, 547.75, X.c), F(-H, 547.75, c1), F(H, 547.75, c1), F(H, 547.75, X.c), K.shade);
  box(B, F, -H, H, P.soffit, 547.76, c1 - 1.7, c1, K.stone, 'bd'); for (const s of [-1, 1]) box(B, F, s > 0 ? H - 1.7 : -H, s > 0 ? H : -H + 1.7, P.soffit, 547.76, X.c, c1, K.stone, 'lrd');
  if (near) { for (const u of [-2.885, 2.885]) box(B, F, u - 0.75, u + 0.75, P.soffit, 547.76, X.c, c1 - 1.7, K.stone, 'lrd'); for (const u of b3) for (const k of [-1, 0, 1]) box(B, F, u + k * 1.4 - 0.12, u + k * 1.4 + 0.12, 547.45, 547.76, X.c, c1 - 1.7, K.light, 'lrd'); for (const c of [3.0, 4.2]) box(B, F, -H + 1.7, H - 1.7, 547.45, 547.76, c - 0.12, c + 0.12, K.light, 'fbd'); }
  if (near) inscription(B, F, 'LEX · IVSTITIA · PAX', 0, 547.68, 0.5, c1 + 0.015, K.letters);
  // pediment
  const k = (P.apex - P.low) / e, yo = (u) => P.apex - k * Math.abs(u), ct = c1 - 0.75, ui = e - 1.6;
  B.pat = near ? ASHLAR : 0; planeFan(B, F, [[-ui, 549.74], [ui, 549.74], [0, yo(0) - 0.6]], ct, K.stone); B.pat = 0;
  for (const s of [-1, 1]) {
    const g = (u, d, c) => F(s * u, yo(u) - d, c), want = F.dir(0, 0, 1);
    B.use('stone'); B.oquad(g(0, 0.1, P.tip - 0.06), g(e - 0.1, 0.1, P.tip - 0.06), g(e - 1.1, 0.48, P.tip - 0.06), g(0, 0.48, P.tip - 0.06), K.light, want); B.oquad(g(0, 0.48, P.tip - 0.06), g(e - 1.1, 0.48, P.tip - 0.06), g(e - 1.1, 0.48, ct), g(0, 0.48, ct), K.shade, [0, -1, 0]);
    if (near) { B.oquad(g(0, 0.48, ct + 0.22), g(ui, 0.48, ct + 0.22), g(ui - 0.55, 0.72, ct + 0.22), g(0, 0.72, ct + 0.22), K.light, want); B.oquad(g(0, 0.72, ct + 0.22), g(ui - 0.55, 0.72, ct + 0.22), g(ui - 0.55, 0.72, ct), g(0, 0.72, ct), K.light, [0, -1, 0]); for (let u = 0.55; u < e - 1.6; u += 0.98) { const q = (a, d, c) => F(s * a, yo(a) - d, c); for (const [f, w] of [[[q(u, 0.48, P.tip - 0.3), q(u + 0.42, 0.48, P.tip - 0.3), q(u + 0.42, 0.68, P.tip - 0.3), q(u, 0.68, P.tip - 0.3)], want], [[q(u, 0.68, P.tip - 0.3), q(u + 0.42, 0.68, P.tip - 0.3), q(u + 0.42, 0.68, ct + 0.2), q(u, 0.68, ct + 0.2)], [0, -1, 0]], [[q(u, 0.48, P.tip - 0.3), q(u, 0.68, P.tip - 0.3), q(u, 0.68, ct + 0.2), q(u, 0.48, ct + 0.2)], F.dir(-s, 0, 0)], [[q(u + 0.42, 0.48, P.tip - 0.3), q(u + 0.42, 0.68, P.tip - 0.3), q(u + 0.42, 0.68, ct + 0.2), q(u + 0.42, 0.48, ct + 0.2)], F.dir(s, 0, 0)]]) B.oquad(...f, K.light, w); } }
    B.use('paint'); B.oquad(g(0, 0, P.tip), g(e, 0, P.tip), g(e, 0, T.attic.c1 - 0.1), g(0, 0, T.attic.c1 - 0.1), K.copper, up); B.oquad(g(0, 0, P.tip), g(e, 0, P.tip), g(e, 0.12, P.tip), g(0, 0.12, P.tip), K.copperDark, want);
    if (near) for (let c = P.tip - 0.62; c > T.attic.c1; c -= 0.62) B.oquad(g(0, -0.03, c), g(e, -0.03, c), g(e, -0.03, c - 0.05), g(0, -0.03, c - 0.05), K.copperDark, up);
    B.use('stone');
  }
  // Justice with raised hands between two posts
  if (near) {
    const c = ct + 0.35, y = 549.74; box(B, F, -1.15, 1.15, y, y + 0.16, ct, ct + 0.9, K.light, 'flrt'); figure(B, F, 0, c, y + 0.16, 3.0, 12, K.relief, 0.15);
    for (const s of [-1, 1]) { box(B, F, s * 0.62 - 0.12, s * 0.62 + 0.12, y + 0.4, y + 2.35, ct, c + 0.05, K.relief, 'flrt'); box(B, F, s * 0.85 - 0.1, s * 0.85 + 0.1, y + 1.5, y + 2.6, c - 0.05, c + 0.2, K.relief, 'fblrt'); box(B, F, s * 1.55 - 0.16, s * 1.55 + 0.16, y, y + 1.05, ct, ct + 0.4, K.light, 'flrt'); }
    for (let i = -3; i <= 3; i++) box(B, F, i * 0.12 - 0.02, i * 0.12 + 0.02, y + 0.2, y + 1.6, c + 0.36, c + 0.44, K.light, 'flr');
  } else box(B, F, -0.5, 0.5, 549.74, 552.6, ct, ct + 0.4, K.relief, 'flrt');
}

function attic(B, F, near) {
  const Q = TF.attic, H = Q.half, o = Q.over; B.F = F; B.use('stone'); B.pat = 0;
  const run = [[subFrame(F, -H, Q.c1, 1, 0), 2 * H], [subFrame(F, H, Q.c1, 0, -1), Q.c1 - Q.c0], [subFrame(F, H, Q.c0, -1, 0), 2 * H], [subFrame(F, -H, Q.c0, 0, 1), Q.c1 - Q.c0]];
  for (const [Fs, L] of run) {
    B.F = Fs; B.use('stone'); B.pat = near ? ASHLAR : 0; box(B, Fs, 0, L, 549.0, Q.top - 0.3, -0.1, 0, K.stone, 'f'); B.pat = 0;
    if (near) moulding(B, Fs, -o + 0.1, L + o - 0.1, [[0, 554.3], [0.08, 554.36], [0.12, 554.6], [o - 0.1, 554.86], [o - 0.1, 555.02]], K.light); else box(B, Fs, -o, L + o, 554.7, 555.05, 0, o - 0.1, K.light, 'fd');
    B.use('paint'); box(B, Fs, -o, L + o, 555.02, Q.top, -0.6, o, K.copperDark, 'fbt', K.copper);
  }
  B.F = F; B.use('paint'); box(B, F, -H, H, Q.floor - 0.1, Q.floor, Q.c0, Q.c1, K.gravel, 't');
  // white sheet roof over the skylight, two machines beside it
  const V = TF.tent, a = [[-V.u, V.c1], [V.u, V.c1], [V.u, V.c0], [-V.u, V.c0]], r = [[-V.u + V.hip, V.c], [V.u - V.hip, V.c]], p = ([u, c], y) => F(u, y, c);
  B.oquad(p(a[0], V.eave), p(a[1], V.eave), p(r[1], V.ridge), p(r[0], V.ridge), K.sheet, up); B.oquad(p(a[3], V.eave), p(a[2], V.eave), p(r[1], V.ridge), p(r[0], V.ridge), K.sheet, up); B.otri(p(a[1], V.eave), p(a[2], V.eave), p(r[1], V.ridge), K.sheet, up); B.otri(p(a[0], V.eave), p(a[3], V.eave), p(r[0], V.ridge), K.sheet, up);
  box(B, F, -V.u, V.u, Q.floor, V.eave, V.c0, V.c1, K.gravel, 'fblr');
  if (near) { for (const s of [-1, 1]) box(B, F, s * 8.6 - 0.75, s * 8.6 + 0.75, Q.floor, 554.8, -2.6, 0.2, K.gravel, 'fblrt');
    const [x, , z] = F(0, 0, TF.pole.c); revolve(B, x, z, [[0.09, Q.floor], [0.05, TF.pole.top - 0.1], [0.1, TF.pole.top - 0.06], [0.02, TF.pole.top]], 7, K.white, { cap: false }); flag(B, F); } else box(B, F, -0.05, 0.05, Q.floor, TF.pole.top, TF.pole.c - 0.05, TF.pole.c + 0.05, K.white, 'fr');
  B.use('stone');
}
/** The flag of the Confederation: red square of 3.2 m with the white cross, hanging in light folds from the pole towards the left. */
function flag(B, F) {
  const s = 3.2, n = 16, y1 = TF.pole.top - 0.35, at = (i, j) => { const a = i / n, b = j / n; return F(-0.06 - a * s * 0.86, y1 - b * s - 0.5 * a * a * s * 0.5, TF.pole.c + 0.28 * Math.sin(a * 7 + b * 1.6) * a); };
  const cross = (i, j) => { const x = Math.abs(i + 0.5 - n / 2) / n, y = Math.abs(j + 0.5 - n / 2) / n; return (x < 0.1 && y < 0.32) || (y < 0.1 && x < 0.32); };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) B.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), cross(i, j) ? K.white : K.red);
}

function roofs(B, F, near) {
  const R = TF.roof, T = TF; B.F = F; B.use('stone'); B.pat = 0;
  // stone attic over the gutter with its copper edge
  const st = 0.35;
  for (const s of [-1, 1]) for (const [Fs, L] of [[s > 0 ? subFrame(F, 10.2, T.wall - 0.5, 1, 0) : subFrame(F, -T.half + st, T.wall - 0.5, 1, 0), T.half - st - 10.2], [s > 0 ? subFrame(F, T.half - st, T.wall - 0.5, 0, -1) : subFrame(F, -T.half + st, T.end, 0, 1), T.wall - 0.5 - T.end], [s > 0 ? subFrame(F, R.ui - 0.1, T.end, 0, 1) : subFrame(F, -R.ui + 0.1, R.c1 - 0.1, 0, -1), R.c1 - 0.1 - T.end], [s > 0 ? subFrame(F, T.half - st, T.end, -1, 0) : subFrame(F, -R.ui, T.end, -1, 0), T.half - st - R.ui]]) {
    B.F = Fs; B.use('stone'); box(B, Fs, 0, L, 549.7, R.step - 0.1, -0.1, 0, K.light, 'f'); B.use('paint'); box(B, Fs, -0.08, L + 0.08, R.step - 0.12, R.step, -0.35, 0.1, K.copperDark, 'ft', K.copper);
  }
  const Fb = subFrame(F, R.ui, R.c1 - 0.1, -1, 0); B.F = Fb; B.use('stone'); box(B, Fb, 0, 2 * R.ui, 549.7, R.step - 0.1, -0.1, 0, K.light, 'f'); B.use('paint'); box(B, Fb, 0, 2 * R.ui, R.step - 0.12, R.step, -0.3, 0.1, K.copperDark, 'ft', K.copper);
  B.F = F; const Y = R.step - 0.02, h = R.ridge;
  const slope = (pts, along) => { B.use('roof'); const f = along ? (q) => [q[0], q[2] * 1.2] : (q) => [q[2], q[0] * 1.2]; B.uvp = (p) => f(F.inv(p)); for (let i = 1; i + 1 < pts.length; i++) B.otri(F(...pts[0]), F(...pts[i]), F(...pts[i + 1]), K.tile, up); B.uvp = null; };
  slope([[-R.u, Y, R.c0], [R.u, Y, R.c0], [R.ru, h, R.rc], [-R.ru, h, R.rc]], true); slope([[-R.uv, Y, R.c1], [R.uv, Y, R.c1], [R.ru, h, R.rc], [-R.ru, h, R.rc]], true);
  for (const s of [-1, 1]) { slope([[s * R.u, Y, R.c0], [s * R.u, Y, R.ce], [s * R.ru, h, R.re], [s * R.ru, h, R.rc]], false); slope([[s * R.uv, Y, R.c1], [s * R.uv, Y, R.ce], [s * R.ru, h, R.re], [s * R.ru, h, R.rc]], false); slope([[s * R.u, Y, R.ce], [s * R.uv, Y, R.ce], [s * R.ru, h, R.re]], true); }
  B.use('paint'); for (const s of [-1, 1]) box(B, F, Math.min(s * R.ui, s * R.u), Math.max(s * R.ui, s * R.u), Y, Y, T.end + 0.1, R.ce + 0.02, K.copper, 't'); // the broad gutter at the end of the wing
  if (near) {
    const k = (h - Y) / (R.c0 - R.rc), py = (c) => Y + (R.c0 - c) * k;
    B.use('paint');
    // windows in the front slope, copper hoods along the back gutter, chimney on the right end wing
    for (const s of [-1, 1]) for (const u of [18.2, 27.6, 37.0, 46.4]) { const c0 = -1.0, c1 = -3.1, q = (du, c, d) => F(s * u + du, py(c) + d, c); B.use('glass'); B.oquad(q(-1.7, c0, 0.1), q(1.7, c0, 0.1), q(1.7, c1, 0.1), q(-1.7, c1, 0.1), rgb('#39444c'), up); B.use('paint'); for (const [a, b] of [[-1.75, -1.65], [-0.05, 0.05], [1.65, 1.75]]) B.oquad(q(a, c0, 0.13), q(b, c0, 0.13), q(b, c1, 0.13), q(a, c1, 0.13), K.sheet, up); for (const c of [c0, c1]) B.oquad(q(-1.75, c, 0.13), q(1.75, c, 0.13), q(1.75, c - 0.1, 0.13), q(-1.75, c - 0.1, 0.13), K.sheet, up); }
    for (let i = -9; i <= 9; i++) if (Math.abs(i) > 2) box(B, F, i * 4.7 - 0.5, i * 4.7 + 0.5, 551.3, 552.2, -11.0, -9.6, K.copper, 'fblrt');
    B.use('stone'); box(B, F, 51.0, 51.9, 553.4, 556.0, -11.3, -10.3, K.shade, 'fblr'); B.use('roof'); box(B, F, 50.85, 52.05, 556.0, 556.3, -11.45, -10.15, rgb('#8a5644'), 'fblrtd'); B.use('stone');
  }
}

function old(B, F, near) {
  const T = TF, X = T.block;
  for (const s of [-1, 1]) {
    const L = T.half - X.half, Fw = s > 0 ? subFrame(F, X.half, T.wall, 1, 0) : subFrame(F, -T.half, T.wall, 1, 0), at = T.bays.map((u) => (s > 0 ? u - X.half : T.half - u));
    if (s < 0) at.reverse();
    elevation(B, Fw, L, at, near, { ends: s > 0 ? [2.35, 2.35] : [2.35, 2.35], e: s > 0 ? { ea: -T.over, eb: T.over } : { ea: T.over, eb: -T.over } });
    const D = T.wall - T.end, Fs = s > 0 ? subFrame(F, T.half, T.wall, 0, -1) : subFrame(F, -T.half, T.end, 0, 1), sd = s > 0 ? T.sides : T.sides.map((d) => D - d).reverse();
    elevation(B, Fs, D, sd, near, { ends: [2.1, 2.1], e: s > 0 ? { ea: T.over, eb: 0.75 } : { ea: 0.75, eb: T.over } });
    // rear end of the wing, its side to the court
    plain(B, s > 0 ? subFrame(F, T.half, T.end, -1, 0) : subFrame(F, -T.inner, T.end, -1, 0), T.half - T.inner, 549.2, 0, near); plain(B, s > 0 ? subFrame(F, T.inner, T.end, 0, 1) : subFrame(F, -T.inner, T.back, 0, -1), T.back - T.end, 549.2, 2, near);
    B.F = F; B.use('paint'); box(B, F, s > 0 ? T.inner - 1.2 : -T.half - 1, s > 0 ? T.half + 1 : -T.inner + 1.2, 549.3, T.eave, T.end - 0.8, T.end + 0.4, K.copperDark, near ? 'fblrtd' : 'blrt', K.copper);
    box(B, F, s > 0 ? T.inner - 1.25 : -T.inner, s > 0 ? T.inner : -T.inner + 1.25, 549.3, T.eave, T.end, T.back - 1.2, K.copperDark, near ? 'fblrtd' : 'lrt', K.copper); B.use('stone');
  }
  plain(B, subFrame(F, T.inner, T.back, -1, 0), 2 * T.inner, 549.2, 18, near);
  B.F = F; B.use('paint'); box(B, F, -T.inner - 0.3, T.inner + 0.3, 549.3, T.eave, T.back - 1.22, T.back + 0.5, K.copperDark, near ? 'btd' : 'bt', K.copper); B.use('stone');
}

/** Back and court walls: plain ashlar with rows of windows (no photo shows them). */
function plain(B, Fs, len, top, n, near, base = 529.0, col = K.stone) {
  const ops = []; for (let i = 0; i < n; i++) for (const y of [531.4, 535.0, 538.7, 542.7]) if (y - 1 > base && y + 3.4 < top) ops.push(W(((i + 0.5) * len) / n, 1.45, y, y + 2.2));
  wall(B, Fs, 0, len, base, top, ops, col, near, ASHLAR, K.frame, 2);
}

function library(B, F, near) {
  const L = TF.library, S = TF.spine, E = L.eave, D = TF.apse; B.F = F;
  for (const s of [-1, 1]) plain(B, s > 0 ? subFrame(F, L.half, L.c0, 0, -1) : subFrame(F, -L.half, L.c1, 0, 1), L.c0 - L.c1, E, 4, near);
  for (const s of [-1, 1]) {
    plain(B, s > 0 ? subFrame(F, L.half, L.c1, -1, 0) : subFrame(F, -D.r + 0.7, L.c1, -1, 0), L.half - D.r + 0.7, E, 3, near, 533); plain(B, s > 0 ? subFrame(F, S.half, L.c0, 1, 0) : subFrame(F, -L.half, L.c0, 1, 0), L.half - S.half, E, 3, near);
    plain(B, s > 0 ? subFrame(F, S.half, -16, 0, -1) : subFrame(F, -S.half, L.c0, 0, 1), -16 - L.c0, E, 0, near, 541);
    B.F = F; B.use('stone'); box(B, F, s > 0 ? S.half : -S.lowHalf, s > 0 ? S.lowHalf : -S.half, 529, S.low - 0.05, L.c0, -16, K.stone, 'fblr'); B.use('paint'); box(B, F, s > 0 ? S.half : -S.lowHalf, s > 0 ? S.lowHalf : -S.half, S.low - 0.05, S.low, L.c0, -16, K.gravel, 't');
    plain(B, s > 0 ? subFrame(F, 16.7, TF.back, 0, -1) : subFrame(F, -16.7, -15.7, 0, 1), 4.95, E, 0, near); plain(B, s > 0 ? subFrame(F, 16.7, -15.7, -1, 0) : subFrame(F, -S.half, -15.7, -1, 0), 16.7 - S.half, E, 3, near);
  }
  // apse
  const n = near ? 14 : 6, pt = (r, i) => [r * Math.cos((i * Math.PI) / n), D.c - r * Math.sin((i * Math.PI) / n)], rw = D.r - 0.7;
  for (let i = 0; i < n; i++) { const p = pt(rw, i), q = pt(rw, i + 1), Fs = subFrame(F, p[0], p[1], q[0] - p[0], q[1] - p[1]), len = Math.hypot(q[0] - p[0], q[1] - p[1]); wall(B, Fs, 0, len, 533, E, near && i % 2 ? [W(len / 2, 0.95, 540, 545)] : [], K.stone, near, ASHLAR, K.frame, 5); }
  // roofs: tiles over a gutter
  B.F = F; const t = (pts, along) => { B.use('roof'); B.uvp = (p) => { const q = F.inv(p); return along ? [q[0], q[2] * 1.18] : [q[2], q[0] * 1.18]; }; for (let i = 1; i + 1 < pts.length; i++) B.otri(F(...pts[0]), F(...pts[i]), F(...pts[i + 1]), K.tile, up); B.uvp = null; };
  const e = L.eaveHalf; for (const c of [L.e0, L.e1]) t([[-e, E, c], [e, E, c], [L.ru, L.ridge, L.rc], [-L.ru, L.ridge, L.rc]], true);
  const w = S.eaveHalf, X = S.cross, m = 12.7;
  for (const s of [-1, 1]) {
    t([[s * e, E, L.e0], [s * e, E, L.e1], [s * L.ru, L.ridge, L.rc]], false); t([[s * w, E, -11.8], [s * w, E, L.e0], [0, S.ridge, S.c1], [0, S.ridge, -10.9]], false); t([[s * D.r, E, D.c], [s * D.r, E, -44], [0, S.ridge, -40.45], [0, S.ridge, D.c]], false);
    t([[s * X, E, -16.6], [s * X, E, -11.8], [s * m, S.crossTop, -11.8]], false);
  }
  t([[-X, E, -16.6], [X, E, -16.6], [m, S.crossTop, -11.8], [-m, S.crossTop, -11.8]], true);
  for (let i = 0; i < n; i++) t([[pt(D.r, i)[0], E, pt(D.r, i)[1]], [pt(D.r, i + 1)[0], E, pt(D.r, i + 1)[1]], [0, S.ridge, D.c]], true);
  B.use('paint');
  for (const [a, b, c, d] of [[-e, e, L.e0 - 0.9, L.e0], [-e, e, L.e1, L.e1 + 0.9], [-e, -L.half, L.e1, L.e0], [L.half, e, L.e1, L.e0], [-X, X, -16.6, -15.6]]) box(B, F, a, b, E - 0.3, E + 0.01, c, d, K.copperDark, 'fblrd');
  for (const s of [-1, 1]) box(B, F, s > 0 ? S.half : -w, s > 0 ? w : -S.half, E - 0.3, E + 0.01, L.e0, -16.6, K.copperDark, 'lrd');
  if (near) {   // glass strips on the ridge and in the slopes
    B.use('glass'); const g = rgb('#46535c'), k = (S.ridge - E) / w;
    for (const s of [-1, 1]) { B.oquad(F(0, S.ridge + 0.08, -14), F(s * 0.8, S.ridge - 0.8 * k + 0.08, -14), F(s * 0.8, S.ridge - 0.8 * k + 0.08, -33.5), F(0, S.ridge + 0.08, -33.5), g, up); for (const c of [-15.8, -20, -24.2]) B.oquad(F(s * 2.9, S.ridge - 2.9 * k + 0.08, c), F(s * 5.4, S.ridge - 5.4 * k + 0.08, c), F(s * 5.4, S.ridge - 5.4 * k + 0.08, c - 2.9), F(s * 2.9, S.ridge - 2.9 * k + 0.08, c - 2.9), g, up); }
  }
  B.use('stone');
}

/** The two wings of the extension: grey stone, top storey of glass under a flat white-edged roof. */
function annex(B, F, near) {
  const X = TF.annex; B.pat = 0;
  for (const s of [-1, 1]) {
    const m = (a, b) => (s > 0 ? [a, b] : [-b, -a]), [r0, r1] = m(X.u0, X.u1), [l0, l1] = m(X.leg, X.u1);
    B.F = F; B.use('paint');
    box(B, F, r0, r1, X.top - 0.45, X.top, X.c1, X.c0, K.white, 'fblrd'); box(B, F, r0, r1, X.top - 0.01, X.top, X.c1, X.c0, K.gravel, 't'); box(B, F, l0, l1, X.top - 0.45, X.top, X.c0, X.legC, K.white, 'flrd'); box(B, F, l0, l1, X.top - 0.01, X.top, X.c0, X.legC, K.gravel, 't');
    for (const [a, b, c, d] of [[r0, r1, X.c1, X.c1 + 1.5], [...m(X.u1 - 1.5, X.u1), X.c1, X.legC]]) box(B, F, a, b, X.top, X.top + 0.2, c, d, K.white, near ? 'fblrt' : 't');
    B.use('stone'); const [k0, k1] = m(X.u0, X.link); box(B, F, k0, k1, X.base, X.top + 0.1, X.c0, X.linkC, K.slab, 'flr'); B.use('paint'); box(B, F, k0, k1, X.top + 0.1, X.top + 0.1, X.c0, X.linkC, K.gravel, 't'); // stairwell between annex and library
    // outer side, back, side to the library, courts
    const D = X.legC - 0.25 - X.wallC, side = s > 0 ? subFrame(F, X.wallU, X.legC - 0.25, 0, -1) : subFrame(F, -X.wallU, X.wallC, 0, 1), L = X.wallU - X.u0 - 1, back = s > 0 ? subFrame(F, X.wallU, X.wallC, -1, 0) : subFrame(F, -X.u0 - 1, X.wallC, -1, 0);
    const li = X.leg + 1.2, q = [[side, D, 6], [back, L, 9], [s > 0 ? subFrame(F, X.u0 + 1, X.wallC, 0, 1) : subFrame(F, -X.u0 - 1, X.c0, 0, -1), X.c0 - X.wallC, 2], [s > 0 ? subFrame(F, X.u0 + 1, X.c0, 1, 0) : subFrame(F, -li, X.c0, 1, 0), li - X.u0 - 1, 6], [s > 0 ? subFrame(F, li, X.c0, 0, 1) : subFrame(F, -li, X.legC - 0.25, 0, -1), X.legC - 0.25 - X.c0, 3], [s > 0 ? subFrame(F, li, X.legC - 0.25, 1, 0) : subFrame(F, -X.wallU, X.legC - 0.25, 1, 0), X.wallU - li, 0]];
    for (const [Fs, len, n] of q) {
      const ops = []; for (let i = 0; i < n; i++) for (const [y0, y1] of [[531.2, 533.6], [534.9, 537.2], [538.2, 541.3], [542.0, 545.1]]) ops.push(W(((i + 0.5) * len) / n, Math.min(2.3, (len / n) * 0.72), y0, y1, { depth: 0.35, blind: false }));
      wall(B, Fs, 0, len, X.base, 545.9, ops, K.slab, near, ASHLAR, K.slabDark, 3);
      B.use('glass'); box(B, Fs, 0, len, 545.9, X.top - 0.4, -0.4, -0.3, rgb('#3b454c'), 'f'); B.use('paint'); box(B, Fs, 0, len, 545.8, 546.1, -0.3, 0.02, K.slabDark, 'ft');
      if (near) for (let u = 0; u <= len + 0.01; u += len / Math.max(2, Math.round(len / 1.7))) box(B, Fs, u - 0.05, u + 0.05, 546.1, X.top - 0.4, -0.3, -0.2, K.slab, 'flr');
      B.use('stone');
    }
    B.F = F; B.use('paint'); box(B, F, ...m(X.u0 + 4, li), 545.72, 545.87, X.c0, X.c0 + 2.2, K.white, near ? 'fblrtd' : 'ft'); B.use('stone');
  }
  // raised garden in the right court with its glass pyramid
  B.F = F; B.use('stone'); box(B, F, 19.2, 40.8, 529.5, 537.8, -26.8, -12.4, K.shade, 'fblr'); B.use('paint'); box(B, F, 19.2, 40.8, 537.7, 537.8, -26.8, -12.4, K.garden, 't');
  B.use('glass'); for (const [a, b] of [[[27.9, -21.7], [31.5, -21.7]], [[31.5, -21.7], [31.5, -18.1]], [[31.5, -18.1], [27.9, -18.1]], [[27.9, -18.1], [27.9, -21.7]]]) B.otri(F(a[0], 537.8, a[1]), F(b[0], 537.8, b[1]), F(29.7, 539.2, -19.9), rgb('#59686f'), F.dir((a[0] + b[0]) / 2 - 29.7, 0.5, (a[1] + b[1]) / 2 + 19.9)); B.use('stone');
}

function forecourt(B, F, near) {
  const S = TF.stairs, T = TF, P = T.portico; B.F = F; B.use('stone'); B.pat = 0;
  box(B, F, -S.out, S.out, P.floor - 0.01, P.floor, T.block.c, S.c0, K.step, 't');
  const rise = (P.floor - S.foot) / S.n, run = (S.c1 - S.c0) / (S.n - 1);
  for (let i = 0; i < S.n; i++) { const y = P.floor - (i + 1) * rise, c = S.c0 + i * run; if (near) box(B, F, -S.half, S.half, T.base, y, c, c + run, K.step, c > S.cheek - run ? 'flrt' : 'ft'); }
  if (near) box(B, F, -S.half, S.half, P.floor - rise - 0.05, P.floor, S.c0 - 0.2, S.c0, K.step, 'f'); else B.quad(F(-S.half, P.floor, S.c0), F(-S.half, S.foot - 0.1, S.c1), F(S.half, S.foot - 0.1, S.c1), F(S.half, P.floor, S.c0), K.step);
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [S.half, S.out] : [-S.out, -S.half]; B.pat = near ? ASHLAR : 0; box(B, F, a, b, T.base, S.cheekY - 0.16, T.block.c, S.cheek, K.granite, 'flr'); B.pat = 0; box(B, F, a - (s > 0 ? 0 : 0.06), b + (s > 0 ? 0.06 : 0), S.cheekY - 0.16, S.cheekY, S.c0, S.cheek + 0.06, K.light, 'flrt');
    lantern(B, F, s * 8.5, 10.9, S.cheekY, near);
    if (near) { B.use('paint'); box(B, F, s * 8.45 - 0.9, s * 8.45 + 0.9, S.cheekY, S.cheekY + 0.32, 8.1, 9.5, rgb('#3f5a2c'), 'fblrt'); B.use('stone'); }
  }
  B.F = null;
}
/** The stone beside the wide flights: [left, right, ...] pieces of both sides in the frame. */
const lowerPieces = () => [-1, 1].flatMap((s) => [...TF.lower.both, ...(s < 0 ? TF.lower.west : TF.lower.east)].map(([a, b, ...q]) => (s < 0 ? [-b, -a, ...q] : [a, b, ...q])));
const plinths = () => { const p = TF.lower.plinth; return [[-p.u1, -p.u0, p.west], [p.u0, p.u1, p.east]].map(([a, b, y]) => [a, b, p.c0, p.c1, p.foot, y]); };
/** Walls of ashlar under cap stones that stand 6 cm out, plain plinths beside the first step, four stone cubes on either side of the landing. */
function lower(B, F, near) {
  const o = 0.06, h = 0.16, L = TF.lower.cubes; B.F = F; B.use('stone');
  for (const [a, b, c, d, y0, y1] of lowerPieces()) {
    if (!near) { box(B, F, a, b, y0, y1, c, d, K.granite, 'fblrt', K.light); continue; }
    B.pat = ASHLAR; box(B, F, a, b, y0, y1 - h, c, d, K.granite, 'fblr'); B.pat = 0; box(B, F, a - o, b + o, y1 - h, y1, c - o, d + o, K.light, 'fblrtd');
  }
  for (const [a, b, c, d, y0, y1] of plinths()) box(B, F, a, b, y0, y1, c, d, K.light, 'flrt');
  if (near) for (const s of [-1, 1]) for (const u of L.u) box(B, F, s * u - L.half, s * u + L.half, L.foot, L.top, L.c - L.half, L.c + L.half, K.relief, 'fblrt');
  B.F = null;
}
/** Bronze lamp post with five glass lanterns on a pedestal of the stairs. */
function lantern(B, F, u, c, y, near) {
  const [x, , z] = F(u, 0, c); B.use('paint');
  revolve(B, x, z, near ? [[0.55, y], [0.5, y + 0.14], [0.22, y + 0.3], [0.13, y + 0.5], [0.1, y + 2.1], [0.16, y + 2.25], [0.08, y + 2.4]] : [[0.3, y], [0.1, y + 0.4], [0.1, y + 2.4]], near ? 10 : 4, K.iron, { cap: false });
  if (!near) { box(B, F, u - 0.5, u + 0.5, y + 2.4, y + 3.2, c - 0.4, c + 0.4, K.iron, 'fblrt'); B.use('stone'); return; }
  for (const [du, dc, h] of [[0, 0, 0.3], [0.52, 0, 0], [-0.52, 0, 0], [0, 0.52, 0], [0, -0.52, 0]]) {
    if (du || dc) box(B, F, Math.min(u, u + du) - 0.03, Math.max(u, u + du) + 0.03, y + 2.2, y + 2.27, Math.min(c, c + dc) - 0.03, Math.max(c, c + dc) + 0.03, K.iron, 'fblrtd');
    const p = F(u + du, 0, c + dc); revolve(B, p[0], p[2], [[0.05, y + 2.2 + h], [0.13, y + 2.35 + h]], 6, K.iron, { cap: false }); revolve(B, p[0], p[2], [[0.13, y + 2.35 + h], [0.18, y + 2.75 + h]], 6, K.white, { cap: false }); revolve(B, p[0], p[2], [[0.21, y + 2.75 + h], [0.12, y + 2.88 + h], [0.02, y + 3.0 + h]], 6, K.iron, { cap: false });
  }
  B.use('stone');
}

export function buildTribunal(B, { lod = 'near' } = {}) {
  const near = lod === 'near', F = tfFrame();
  old(B, F, near); portico(B, F, near); attic(B, F, near); roofs(B, F, near); library(B, F, near); annex(B, F, near); forecourt(B, F, near); lower(B, F, near);
  B.F = null; B.pat = 0;
  return B;
}

/** What carries and stops the bicycle: { decks, circles, solids } in world metres. The generic footprint ends at the columns. */
export function tfColliders() {
  const F = tfFrame(), S = TF.stairs, P = TF.portico, xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; };
  const rect = (a, b, c, d) => [xz(a, c), xz(b, c), xz(b, d), xz(a, d)];
  return {
    decks: [{ pts: [at(0, S.c1, S.foot), at(0, S.c0, P.floor), at(0, TF.block.c, P.floor)], width: 2 * S.half + 0.1 }, ...plinths().map(([a, b, c, d, , y]) => ({ pts: [at((a + b) / 2, d, y), at((a + b) / 2, c, y)], width: b - a }))],
    circles: [...P.cols.map((u) => ({ p: xz(u, P.c), r: P.r + 0.1, y0: P.floor - 3, y1: P.soffit })), ...[-1, 1].flatMap((s) => TF.lower.cubes.u.map((u) => ({ p: xz(s * u, TF.lower.cubes.c), r: 0.27, y0: 527, y1: 528.9 })))],
    solids: [...[-1, 1].map((s) => ({ ring: rect(s * S.half, s * S.out, TF.block.c, S.cheek), y0: TF.base, y1: S.cheekY + 0.9 })), { ring: rect(-TF.block.half, TF.block.half, TF.wall - 1, TF.block.c), y0: TF.base, y1: TF.eave },
      ...lowerPieces().map(([a, b, c, d, y0, y1]) => ({ ring: rect(a, b, c, d), y0, y1: y1 + 0.9, kind: 'wall' }))],
  };
}
