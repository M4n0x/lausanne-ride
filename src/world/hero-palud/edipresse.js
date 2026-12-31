// Tour Edipresse, Avenue de la Gare 33 (w19, report 124): the tower of the press house (Jean-Marc Lamunière and Pierre Bussat, 1957-64; steel painted white in 1998) with its two low black steel pavilions.
// Owner: hero-palud. Replaces the surveyed tower and pavilions; the L-shaped house to the Avenue de la Rasude behind them stays as surveyed.
// Laser 2025: grid of 1.45 m (8 x 16 fields), white bands every 3.056 m (0.9 m high, the first from 470.5), crossbar of the high top row 504.3, roof 507.15, lift house 509.6, mast 512.3; pavilions 466.85, plant on
// the western one 468.1 and 469; lobby floor 463.0, drive under the lobby 458.4. Photos (looked at only: City of Lausanne, Wikimedia Commons, KartaView 2017 and 2018): fields 2 + 4 + 4 + 4 + 2 between four columns that
// stand out on the long sides, flat short fronts, blue mirror glass, glazed lobby set back under the first floor, the drive that passes under it, "24 heures" on the pavilion and on the white pillar.
// ASSUMED: core and furniture of the lobby, south end of the ground floor, east pavilion and back of the west one (as its street side), exact place of the pillar. Signs as of 2018.
// Frame: u from the north-east corner of the tower along its short front to the north-west one (as seen from the avenue), c outward to the avenue.
import { box, makeFrame, subFrame, rgb, hash, scale } from './geom.js';
import { four } from './kit.js';
import { rectRing, DETAIL } from './fronts.js';
import { face, windows, deck, PANEL, TOWER } from './facade.js';
import { write, textWidth } from './capitole-text.js';

export const ED = {
  o: [76.38, -285.99], t: [-0.8682, -0.4962], n: [0.4962, -0.8682], grid: 1.45, W: 11.6, D: 23.2, fields: [8, 16], floors: 11,
  first: 470.7, pitch: 3.056, band: 0.9, soffit: 470.5, head: 506.35, bar: [504.25, 504.42], top: 507.15, columns: [2.9, 8.7, 14.5, 20.3], column: [0.23, 0.45],
  lobby: { floor: 463.0, slab: 462.4, r: [0.85, 10.75, -20.4, -3.05], bar: 466.35 }, drive: { y: 458.4, c: [-8.55, -3.15], head: 461.8 },
  house: [1.4, 7.5, -14.8, -8.5, 509.6], mast: 512.3,
  west: { r: [11.75, 33.8, -37.4, -9.0], top: 466.85, foot: 453.8 }, east: { r: [-11.1, 0.15, -20.0, -8.9], top: 466.65, foot: 454 }, bay: [33.7, 37.4, -34.2, -29.0],
  // forecourt (laser): deck, its edge along the avenue with a railing, the plinth before the entrance
  court: { y: 462.56, plan: [[15, -2.9], [15, 1.2], [0.4, 8.3], [-1.5, 8.3], [-1.5, 0], [11.6, 0], [11.6, -2.9]], edge: [[15, 1.2], [0.4, 8.3]], plinth: [-6.1, 9.1, 0, 2.6, 463.0] },
  pillar: { u: 14.4, c: -1.7, w: 1.2, y: [462.1, 468.0] },
};
export const edFrame = () => makeFrame(ED.o, ED.t, ED.n);
/** Lower edge of the white band under storey k (0 the first over the lobby). */
export const edBand = (k) => ED.first + k * ED.pitch;
const TW = [0, ED.W, -ED.D, 0];
const K = {
  white: rgb('#dfe3e4'), shade: rgb('#c3c8ca'), joint: rgb('#8e9497'), soffit: rgb('#cfd3d3'), glass: [[0.038, 0.09, 0.19], [0.046, 0.105, 0.215], [0.03, 0.074, 0.162], [0.042, 0.094, 0.186]], clear: rgb('#31424c'), black: rgb('#282727'), blackD: rgb('#131516'), dark: [0.018, 0.024, 0.03],
  frame: rgb('#b9bdbe'), roof: rgb('#7f7e7c'), metal: rgb('#b4babd'), conc: rgb('#a9a498'), concD: rgb('#77746c'), floor: rgb('#8d8a84'), core: rgb('#c9c4b8'), wood: rgb('#6d4a33'), lamp: rgb('#f5ecd2'), red: rgb('#c4161c'), orange: rgb('#e3592a'), blue: rgb('#1d3f77'), pure: rgb('#f0f1f1'), steel: rgb('#7f8588'),
};
const plain = (B) => { B.use('stone'); B.pat = -1; };

/** One front of the tower: n fields, `long` with the four columns. */
function tower(ctx, Q, L, n, long, side) {
  const { B, near } = ctx, g = L / n, top = edBand(10); B.F = Q;
  if (!near) {
    windows(ctx, Q, 0, L, ED.first, top, 0, n, K.white, TOWER, 10); face(ctx, Q, 0, L, top, top + ED.band, 0, K.white, -1);
    face(ctx, Q, 0, L, top + ED.band, ED.head, 0, K.white, TOWER, (u, y) => [900 + side * 40 + (n * u) / L, 0.31 + (0.68 * (y - top - ED.band)) / (ED.head - top - ED.band)]);
    face(ctx, Q, 0, L, ED.bar[0], ED.bar[1], 0.02, K.white, -1); face(ctx, Q, 0, L, ED.soffit, ED.first, 0, K.white, -1); face(ctx, Q, 0, L, ED.head, ED.top, 0, K.white, -1);
  } else {
    for (let k = 0; k < ED.floors; k++) {
      const y0 = k ? edBand(k) : ED.soffit, y1 = edBand(k) + ED.band, y2 = k === 10 ? ED.head : edBand(k + 1);
      plain(B); box(B, Q, 0, L, y0, y1, -0.1, 0, K.white, 'ftd'); box(B, Q, 0, L, y1 - 0.09, y1, 0, 0.045, K.white, 'ftd', K.shade); box(B, Q, 0, L, y0 + 0.1, y0 + 0.125, 0, 0.004, K.joint, 'f');
      B.use('glass'); B.pat = 3; // (mirror glass: no rooms behind it, the photos show the sky only)
      for (let i = 0; i < n; i++) for (const [a, b] of k === 10 ? [[y1, ED.bar[0]], [ED.bar[1], y2]] : [[y1, y2]]) box(B, Q, i * g + 0.04, (i + 1) * g - 0.04, a, b, -0.09, -0.08, K.glass[Math.floor(hash(i, k, side) * 4)], 'f');
    }
    plain(B); box(B, Q, 0, L, ED.bar[0], ED.bar[1], -0.1, 0.01, K.white, 'ftd'); box(B, Q, 0, L, ED.head, ED.top, -0.35, 0, K.white, 'fbtd'); box(B, Q, 0, L, ED.top - 0.06, ED.top + 0.02, -0.02, 0.05, K.shade, 'ftd');
    const d = long ? 0.13 : 0.05; // the posts run through over the bands
    for (let i = 1; i < n; i++) if (!long || i % 4 !== 2) box(B, Q, i * g - 0.045, i * g + 0.045, ED.soffit, ED.head + 0.1, -0.1, d, K.white, 'flrd');
    for (const [a, b] of [[0, 0.16], [L - 0.16, L]]) box(B, Q, a, b, ED.soffit, ED.top, -0.1, 0.05, K.white, 'flrd');
  }
  if (long) for (const c of ED.columns) { const u = side === 1 ? c : L - c, [h, d] = ED.column; plain(B); box(B, Q, u - h, u + h, ED.soffit - 0.01, ED.top + 0.03, -0.1, d, K.white, near ? 'flrt' : 'flr'); box(B, Q, u - h, u + h, ED.drive.y - 0.9, ED.soffit, -0.3, d, K.white, 'fblr'); if (near) for (let k = 0; k < 11; k++) box(B, Q, u - h, u + h, edBand(k) + 0.42, edBand(k) + 0.44, d, d + 0.004, K.joint, 'f'); }
}

function lobby(ctx, F) {
  const { B, near } = ctx, G = ED.lobby, [a, b, c0, c1] = G.r, W = four(F, G.r), y1 = ED.soffit, [d0, d1] = ED.drive.c; B.F = F; plain(B);
  // underside of the first floor in square panels, slab of the lobby, the piers of the base on both sides of the drive
  box(B, F, 0, ED.W, y1, y1 + 0.02, -ED.D, 0, K.soffit, 'd'); box(B, F, 0, ED.W, G.slab, G.floor, -ED.D, -0.02, K.white, 'blrtd', K.floor); box(B, F, 0, ED.W, G.slab, G.floor, -0.1, -0.01, K.conc, 'f');
  for (const [p, q] of [[-ED.D, d0], [d1, -0.02]]) box(B, F, 0.02, ED.W - 0.02, 455.4, G.slab, p, q, K.conc, 'fblr');
  box(B, F, -5.6, 0, 455, 468.3, -ED.D - 0.06, -ED.D, K.black, 'fb'); // wall of the house behind, where the surveyed tower leaned on it
  if (!near) { B.use('glass'); B.pat = 0; for (const [Q, L] of W) for (const [p, q] of [[G.floor, G.bar], [G.bar + 0.3, y1]]) box(B, Q, 0, L, p, q, -0.02, 0, K.dark, 'f'); plain(B); for (const [Q, L] of W) box(B, Q, 0, L, G.bar, G.bar + 0.3, -0.05, 0.03, K.white, 'f'); return; }
  for (let i = 1; i < 8; i++) box(B, F, i * 1.45 - 0.012, i * 1.45 + 0.012, y1 - 0.004, y1, -ED.D, 0, K.joint, 'd'); for (let i = 1; i < 16; i++) box(B, F, 0, ED.W, y1 - 0.004, y1, -i * 1.45 - 0.012, -i * 1.45 + 0.012, K.joint, 'd');
  for (let i = 0; i < 7; i++) for (let j = 0; j < 12; j++) for (const s of [0.36, 1.09]) { const u = a + 0.05 + i * 1.4 + s, c = c1 - 0.7 - j * 1.43; box(B, F, u - 0.06, u + 0.06, y1 - 0.02, y1 - 0.015, c - 0.06, c + 0.06, K.lamp, 'd'); }
  // core with lifts, desk, benches
  box(B, F, 3.6, 8, G.floor, y1, -17.6, -10.2, K.core, 'fblr'); for (const u of [4.3, 5.4, 6.5]) box(B, F, u, u + 0.85, G.floor, G.floor + 2.2, -10.2, -10.17, K.steel, 'f'); box(B, F, 1.9, 2.7, G.floor, G.floor + 1.1, -9.8, -6.2, K.wood, 'fblrt', K.pure); for (const c of [-5.4, -7.2]) box(B, F, 7.4, 9.4, G.floor, G.floor + 0.42, c - 0.4, c + 0.4, K.blackD, 'fblrt');
  for (const [k, [Q, L]] of W.entries()) {
    const n = Math.round(L / 1.42), w = L / n; B.F = Q; B.use('pane'); B.pat = -1; box(B, Q, 0, L, G.floor, y1, -0.02, -0.02, K.clear, 'f'); plain(B);
    for (let i = 0; i <= n; i++) box(B, Q, i * w - 0.035, i * w + 0.035, G.floor, y1, -0.07, 0.03, K.frame, 'fblr');
    box(B, Q, 0, L, G.bar, G.bar + 0.3, -0.08, 0.06, K.white, 'fbtd'); box(B, Q, 0, L, G.floor, G.floor + 0.12, -0.06, 0.04, K.frame, 'fbt'); if (k) box(B, Q, 0, L, 464.75, 464.83, -0.05, 0.04, K.frame, 'fbtd');
    if (k === 0) { const m = L / 2; box(B, Q, m - 1.5 * w, m + 1.5 * w, 465.35, 465.5, -1.1, 0.5, K.steel, 'fblrtd'); for (let i = 0; i < 12; i++) { const e = (i / 12) * Math.PI * 2, f = ((i + 1) / 12) * Math.PI * 2, P = (t, y) => Q(m + 1.05 * Math.cos(t), y, -0.3 + 1.05 * Math.sin(t)); if (i % 6 < 2 || i % 6 > 3) B.oquad(P(e, G.floor), P(f, G.floor), P(f, 465.35), P(e, 465.35), K.black, Q.dir(Math.cos(e), 0, Math.sin(e))); } }
  }
}

function court(ctx, F) {
  const { B, near } = ctx, C = ED.court, [p, q] = C.edge, L = Math.hypot(q[0] - p[0], q[1] - p[1]), Q = subFrame(F, q[0], q[1], p[0] - q[0], p[1] - q[1]), [a, b, c0, c1, y] = C.plinth;
  deck(ctx, F, C.plan, C.y, K.floor); plain(B); B.F = Q; box(B, Q, 0, L, 459.6, C.y + 0.1, -0.22, 0.07, K.conc, near ? 'flrtb' : 'f'); B.F = F; box(B, F, 14.9, 15, 459, C.y, -2.9, 1.2, K.conc, 'r');
  box(B, F, a, b, 462, y, c0, c1, K.conc, 'flrt', K.core); box(B, F, a - 0.34, b + 0.34, 462, y - 0.22, c0, c1 + 0.34, K.conc, 'flrt', K.core);
  if (!near) return;
  B.F = Q; for (const h of [0.3, 0.6, 0.95]) box(B, Q, 0, L, C.y + h, C.y + h + 0.035, -0.09, -0.055, K.black, 'fbtd'); for (let i = 0, n = Math.round(L / 1.45); i <= n; i++) { const u = 0.03 + ((L - 0.06) * i) / n; box(B, Q, u - 0.02, u + 0.02, C.y, C.y + 0.98, -0.1, -0.05, K.black, 'fblr'); }
}

/** Front of a black pavilion: two storeys of large panes in pale frames. */
function black(ctx, Q, L, top, foot, s) {
  const { B, near } = ctx, n = Math.max(3, Math.round(L / 2.8)), w = L / n, rows = [[459.35, 462.35], [463.25, 465.95]]; B.F = Q; plain(B); box(B, Q, 0, L, foot, top, -0.3, 0, K.black, near ? 'fbt' : 'ft');
  for (let i = 0; i < n; i++) for (const [r, [y0, y1]] of rows.entries()) {
    const a = i * w + 0.13, b = (i + 1) * w - 0.13; B.use('glass'); B.pat = 0; box(B, Q, a + 0.07, b - 0.07, y0 + 0.07, y1 - 0.07, 0, 0.012, scale(K.dark, 0.8 + 0.5 * hash(i, r, s)), 'f'); if (!near) continue;
    plain(B); for (const [p, q] of [[a, a + 0.07], [b - 0.07, b]]) box(B, Q, p, q, y0, y1, 0, 0.05, K.frame, 'flr'); for (const y of [y0, y1 - 0.07]) box(B, Q, a, b, y, y + 0.07, 0, 0.05, K.frame, 'ftd');
  }
  if (!near) return;
  plain(B); for (let i = 0; i <= n; i++) box(B, Q, Math.max(0, i * w - 0.07), Math.min(L, i * w + 0.07), foot, top - 0.02, 0, 0.11, K.black, 'flr'); for (const y of [462.4, 466.0]) box(B, Q, 0, L, y, y + 0.05, 0, 0.09, K.blackD, 'ftd'); box(B, Q, 0, L, top - 0.05, top + 0.03, -0.32, 0.12, K.black, 'fbtd');
}

/** "24 heures" as on the pavilion: black figures on white, the word white on red; u, y the lower left corner, h the height of the board. */
function paper(B, Q, u, y, h, c) {
  const w = h * 3.9; plain(B); box(B, Q, u, u + w, y, y + h, c - 0.1, c, K.pure, 'fblrtd'); box(B, Q, u + 0.05 * h, u + w - 0.05 * h, y + 0.05 * h, y + 0.95 * h, c, c + 0.006, K.red, 'f'); box(B, Q, u + 0.16 * h, u + 1.2 * h, y + 0.14 * h, y + 0.86 * h, c, c + 0.012, K.pure, 'f');
  const f = 0.56 * h, line = (P) => { for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), r = 0.085 * f, d = [((q[0] - p[0]) / l) * r, ((q[1] - p[1]) / l) * r], at = (v, e, s) => Q(v[0] + e * d[0] - s * d[1], v[1] + e * d[1] + s * d[0], c + 0.018); B.oquad(at(p, -1, -1), at(q, 1, -1), at(q, 1, 1), at(p, -1, 1), K.blackD, Q.dir(0, 0, 1)); } };
  const fig = (x, P) => line(P.map(([a, b]) => [u + x + a * f, y + 0.22 * h + b * f])); fig(0.27 * h, [[0, 0.78], [0.12, 0.96], [0.36, 0.98], [0.5, 0.78], [0.44, 0.52], [0, 0.04], [0.54, 0.04]]); fig(0.7 * h, [[0.42, 0], [0.42, 0.98], [0, 0.32], [0.62, 0.32]]);
  write(B, Q, 'heures', u + 1.32 * h, y + 0.27 * h, f * 1.05, c + 0.014, K.pure, 0.13 * f);
}

export function buildEdipresse(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', ctx = { B, near }, F = edFrame();
  for (const [s, [Q, L]] of four(F, TW).entries()) tower(ctx, Q, L, s % 2 ? 16 : 8, s % 2 === 1, s);
  lobby(ctx, F); court(ctx, F);
  // roof: gravel, lift house of pale sheet metal, the lattice of the mast
  const ring = ([a, b, c, d]) => [[a, c], [b, c], [b, d], [a, d]]; deck(ctx, F, ring([0.05, ED.W - 0.05, -ED.D + 0.05, -0.05]), ED.top - 0.08, K.roof);
  const [a, b, c, d, y] = ED.house; for (const [Q, L] of four(F, [a, b, c, d])) face(ctx, Q, 0, L, ED.top - 0.1, y, 0, K.metal, near ? PANEL : -1); deck(ctx, F, ring([a, b, c, d]), y, K.metal); B.F = F; plain(B);
  { for (const [u, v] of near ? [[0.9, -11.2], [2.4, -9.6], [5.2, -8.9]] : [[2.4, -9.6]]) box(B, F, u - 0.05, u + 0.05, ED.top, ED.mast, v - 0.05, v + 0.05, K.steel, 'fblrt'); if (near) for (const h of [510.2, 511.2, 512.2]) { box(B, F, 0.9, 5.2, h, h + 0.06, -9.0, -8.94, K.steel, 'fbtd'); box(B, F, 0.87, 0.93, h, h + 0.06, -11.2, -8.94, K.steel, 'lrtd'); } if (near) for (const [u, v] of [[3, -17.5], [8.6, -6], [8.8, -19]]) box(B, F, u, u + 0.9, ED.top - 0.1, ED.top + 0.45, v, v + 0.9, K.metal, 'fblrt'); }
  // the pavilions
  for (const [i, H] of [ED.west, ED.east].entries()) { for (const [s, [Q, L]] of four(F, H.r).entries()) black(ctx, Q, L, H.top, H.foot, s + 4 * i); deck(ctx, F, ring([H.r[0] + 0.2, H.r[1] - 0.2, H.r[2] + 0.2, H.r[3] - 0.2]), H.top - 0.1, K.roof); }
  plain(B); B.F = F; { const [p, q, r, t] = ED.bay; box(B, F, p, q, 457, 466.6, r, t, K.black, 'fbrt', K.roof); } // stair at the west side
  const faces = near ? 'fblrt' : 'ft';
  box(B, F, 19.7, 30.9, 466.7, 468.12, -28.7, -22.6, K.blackD, 'fblrt', [0.03, 0.04, 0.05]); box(B, F, 12.9, 19.7, 466.7, 468.12, -23.6, -22.6, K.metal, faces); box(B, F, 12.2, 33.4, 466.7, 467.0, -15.7, -15.1, K.metal, faces);
  for (const v of [-31.1, -33.6]) { box(B, F, 20.4, 30.9, 466.7, 469.0, v, v + 1.4, K.pure, 'fblrt'); if (near) for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { const u = 21.2 + i * 1.27, p = (e) => F(u + 0.46 * Math.cos((e * Math.PI) / 4), 469.012, v + 0.7 + 0.46 * Math.sin((e * Math.PI) / 4)); B.otri(F(u, 469.012, v + 0.7), p(k), p(k + 1), K.blackD, [0, 1, 0]); } }
  if (near) for (let i = 1; i < 8; i++) box(B, F, 19.7 + i * 1.4 - 0.03, 19.7 + i * 1.4 + 0.03, 468.12, 468.16, -28.7, -22.6, K.frame, 'lrt');
  // floor of the drive under the lobby
  box(B, F, -2.6, 14.2, ED.drive.y - 0.4, ED.drive.y, ED.drive.c[0], ED.drive.c[1], K.concD, 'lrt');
  // signs: board on the west side of the pavilion, the white pillar beside the lobby
  const [Qw] = four(F, ED.west.r)[1]; B.F = Qw; if (near) paper(B, Qw, 3.05, 466.02, 0.76, 0.36); else { box(B, Qw, 3.05, 6.0, 466.02, 466.78, 0.1, 0.36, K.red, 'f'); }
  const P = ED.pillar, [y0, y1] = P.y, w = P.w / 2; B.F = F;
  for (const [s, [Q, L]] of four(F, [P.u - 0.14, P.u + 0.14, P.c - w, P.c + w]).entries()) {
    B.F = Q; box(B, Q, 0, L, y0, y1, -0.02, 0, K.pure, 'f'); if (s % 2 === 0 || !near) continue;
    const m = L / 2; box(B, Q, m - 0.24, m + 0.24, y1 - 0.42, y1 - 0.34, 0, 0.012, K.black, 'f'); box(B, Q, m - 0.05, m + 0.05, y1 - 0.8, y1 - 0.34, 0, 0.012, K.black, 'f');
    paper(B, Q, 0.08, 466.3, 0.265, 0.03); for (const [k, t] of [[0, ['Le Matin']], [1, ['Le Matin', 'Dimanche']]]) { const hh = 0.26 + 0.12 * k, yy = 465.9 - k * 0.48; box(B, Q, 0.08, L - 0.08, yy, yy + hh, 0, 0.02, K.orange, 'f'); t.forEach((x, j) => write(B, Q, x, m, yy + hh - 0.19 * (j + 1), 0.15 - 0.02 * k, 0.026, K.pure, 0.022, true)); }
    box(B, Q, 0.08, 0.42, 464.85, 465.15, 0, 0.02, K.blue, 'f');
  }
  if (near) box(B, F, P.u - 0.14, P.u + 0.14, y1 - 0.02, y1, P.c - w, P.c + w, K.pure, 't');
  B.pat = 0;
}
export const edNames = () => ['24 heures', '24heures', 'Tour Edipresse'];
export const edTextFits = () => textWidth('Dimanche', 0.13) < ED.pillar.w - 0.16;
/** The surveyed tower with its lift house, the two pavilions. */
export const edHide = () => { const F = edFrame(); return [[-0.35, 11.95, -23.45, 0.7], [11.6, 34.75, -37.6, -8.75], [33.9, 37.65, -34.4, -28.8], [-11.35, 0.1, -20.2, -8.65]].map((r) => rectRing(F, r)); };
export const edDetails = () => { const F = edFrame(), d = DETAIL; return [[-d, 34 + d, -37.4, d], [-11.2 - d, 0, -20.1, -8.9 + d]].map((r) => rectRing(F, r)); };
/** The ground under the first floor and the drive are open (pipeline/buildings/collider_patches.json); solid here: lobby, piers, columns, pillar. */
export function edColliders() {
  const F = edFrame(), xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, ring = (a, b, c, d) => [xz(a, c), xz(b, c), xz(b, d), xz(a, d)], at = (u, y) => { const p = xz(u, (ED.drive.c[0] + ED.drive.c[1]) / 2); return { x: p[0], z: p[1], y }; }, [d0, d1] = ED.drive.c, G = ED.lobby, [a, b, c0, c1] = G.r, [h, d] = ED.column;
  const [pa, pb, pc, pd] = ED.court.plinth, flat = ([u, c]) => { const p = xz(u, c); return { x: p[0], z: p[1], y: ED.court.y }; };
  const deckOf = (u0, u1, c, w) => ({ pts: [u0, u1].map((u) => { const p = xz(u, c); return { x: p[0], z: p[1], y: G.floor }; }), width: w });
  return {
    decks: [{ pts: [at(14.2, ED.drive.y), at(-2.6, ED.drive.y)], width: d1 - d0 }, deckOf(0, ED.W, c1 / 2, -c1), deckOf(pa, pb, (pc + pd) / 2, pd - pc),
      { pts: [[15.2, -1.1], [-0.4, 6.5]].map(flat), width: 4.2 }, { pts: [[15, -0.8], [9, -0.8]].map(flat), width: 4.2 }],
    rails: [{ a: xz(...ED.court.edge[0]), b: xz(...ED.court.edge[1]), y0: 461, y1: ED.court.y + 0.98 }],
    solids: [{ ring: ring(a, b, d0, c1), y0: G.slab, y1: ED.soffit }, { ring: ring(0, ED.W, d1, -0.05), y0: 455, y1: G.floor - 0.05 }, { ring: ring(P0, P1, ED.pillar.c - ED.pillar.w / 2, ED.pillar.c + ED.pillar.w / 2), y0: 461, y1: ED.pillar.y[1] },
      ...[[-d, 0.3], [ED.W - 0.3, ED.W + d]].flatMap(([p, q]) => ED.columns.slice(0, 2).map((c) => ({ ring: ring(p, q, -c - h, -c + h), y0: 457, y1: ED.soffit })))],
  };
}
const P0 = ED.pillar.u - 0.14, P1 = ED.pillar.u + 0.14;
