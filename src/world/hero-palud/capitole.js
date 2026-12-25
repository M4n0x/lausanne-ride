// The Capitole (cinema of 1928, Avenue du Théâtre 6; w19, report 59), the bank beside it and the end of Coop City under the same roof. Owner: hero-palud.
// Measured in the 2025 laser survey: roofs, both canopies, courts, lantern, pavement. The front was read from street photos of autumn 2024 whose cameras were
// placed by the edge of the canopy, a tram mast and the pavement (they agree within 0.3 m at the Capitole, about 1 m at the far end of Coop City).
// Not on any photo, so kept plain: the side to the park, the courts, the back, the inside of the recess at Coop City.
// Frame: u along the front, uphill (right when facing it), c out to the street; u = 0, c = 0 is the corner of the canopy at the park, c = W the wall.
import earcut from 'earcut';
import { box, planeFan, revolve, subFrame, makeFrame, wallWithHoles, rectOutline, rgb, mix } from './geom.js';
import { write, SCRIPT } from './capitole-text.js';

export const CP = {
  frame: { o: [167.997, -478.422], t: [-0.86164, -0.50752], n: [0.50752, -0.86164] },
  side: { t: [0.318, -0.9481], n: [0.9481, 0.318], len: 38.5, wall: -1.9, canopy: 20.5, lip: -1.3 },     // to the park, seen from there
  wall: -2.85, lip: 495.38, soffit: [494.97, 495.16], roof: 495.48, corner: 1.34,
  // the pavement along the front: height every 4 m of u
  pave: [488.42, 488.63, 488.83, 488.98, 489.23, 489.43, 489.62, 489.79, 489.98, 490.17, 490.46, 490.68, 490.88, 491.1, 491.35, 491.57],
  glass: 20, end: 37.9, canopyEnd: 42, coop: { u0: 44, c0: -3.2, u1: 58.64, c1: -3.51, tip: 61.3, edge: -0.45, back: -8, top: 495.5 },
  panel: { u0: 24.1, u1: 33.5, y0: 492.5, y1: 494.3, n: 9 }, band: 492.12, hall: { back: -9, top: 492.12 }, cols: [[25.55, -3.4], [32.75, -3.4]], colR: 0.52, recess: -6.5,
  lantern: { at: [153.95, -472.6], a: [0.9553, 0.2957], half: 3.95, eave: 496.3, top: 496.82 },
  patio: [[133.2, -488.7], [142.9, -485.0], [140.9, -481.4], [131.6, -485.0]], patioY: 494.48,
  // corners of the roof beside the front (x, z): courts and the neighbours
  white: [[126.23, -499.24], [124.87, -494.76], [129.54, -493.25], [118.62, -459.62], [137.07, -453.63], [141.39, -466.93]], gravel: [[141.39, -466.93], [145.93, -465.46], [139.96, -447.09], [154.2, -442.46]], split: 21.4,
};
export const cpFrame = () => makeFrame(CP.frame.o, CP.frame.t, CP.frame.n);
export const cpSide = () => { const { o } = CP.frame, S = CP.side; return makeFrame([o[0] - S.t[0] * S.len, o[1] - S.t[1] * S.len], S.t, S.n); };
export const paveAt = (u) => { const P = CP.pave, k = Math.max(0, Math.min(P.length - 2, Math.floor(u / 4))); return P[k] + ((P[k + 1] - P[k]) * (u - 4 * k)) / 4; };
const xz = (F, u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };

/** What goes from the surveyed block (rings, world, flat): everything under this roof, and the front of the part of Coop City behind it. */
export const cpHide = () => {
  const F = cpFrame(), A = xz(F, 46.4, -2.6), B = xz(F, 58.7, -2.9), C = xz(F, 58.5, -4.1), D = xz(F, 46.7, -4.1);
  return [[118.24, -459.43, 137.26, -453.25, 141.58, -466.55, 145.55, -465.27, 139.58, -446.9, 154.39, -442.08, 166.5, -479.39, 126.95, -502.11, 124.49, -494.57, 129.16, -493.06], [...A, ...B, ...C, ...D]];
};
/** What is taken out of the collider of the block: the pavement under the canopy, the entrance hall, the recess (pipeline/buildings/collider_patches.json). */
export const cpOpen = () => { const F = cpFrame(), P = CP.panel, W = CP.wall; return [[-5, 1], [47.4, 1], [47.4, -3.25], [44, CP.coop.c0], [44, CP.recess], [CP.end, CP.recess], [CP.end, W], [P.u1, W], [P.u1, CP.hall.back], [P.u0, CP.hall.back], [P.u0, W], [-5, W]].map(([u, c]) => xz(F, u, c)); };

const K = {
  stone: rgb('#b3aa9c'), slab: rgb('#a59c8e'), beam: rgb('#bdb8ae'), joint: rgb('#6f685d'), dark: rgb('#1d1e1f'), black: rgb('#101112'), frame: rgb('#3a3c3d'), metal: rgb('#8b877e'), metalDark: rgb('#6a665f'), pale: rgb('#a5a197'), sheet: rgb('#77756f'),
  green: rgb('#136350'), greenBar: rgb('#0d4438'), glass: rgb('#2b3539'), frost: rgb('#a3bbb0'), spandrel: rgb('#6f6d68'), white: rgb('#d3d2ce'), soffit: rgb('#98968f'), soffitJoint: rgb('#827f78'), brown: rgb('#6a5145'), tooth: rgb('#a5a39e'),
  column: rgb('#b4b3af'), gravel: rgb('#8a8378'), membrane: rgb('#aaa9a6'), tin: rgb('#8b9ca2'), hall: rgb('#34322f'), ceiling: rgb('#5a5852'), floor: rgb('#3b3a39'), strip: rgb('#7c7973'), asphalt: rgb('#55565a'),
  coop: rgb('#92796a'), coopLight: rgb('#a68f7f'), coopDark: rgb('#2a2523'), steel: rgb('#2d3237'), steelGlass: rgb('#46555e'), render: rgb('#b5b0a5'), court: rgb('#aaa69d'), gold: rgb('#7d6a45'), ink: rgb('#4f6f63'), grey: rgb('#85888a'),
  red: rgb('#ff1c08', 0.3), redEdge: rgb('#a01610'), orange: rgb('#ff4a12', 0.3), lit: rgb('#dfe6e8', 0.25), film: rgb('#62727a', 0.16), film2: rgb('#7d745e', 0.16), milk: rgb('#dde6e3', 0.17),
};
const up = [0, 1, 0], down = [0, -1, 0];

/** Upright strip [u0, u1] at depth c whose foot follows the pavement (`sink` under it) and whose top is y1. */
function footed(B, Q, u0, u1, y1, c, col, sink = 0.5, at = paveAt) { B.oquad(Q(u0, at(u0) - sink, c), Q(u1, at(u1) - sink, c), Q(u1, y1, c), Q(u0, y1, c), col, Q.dir(0, 0, 1)); }
const face = (B, Q, u0, u1, y0, y1, c, col) => box(B, Q, u0, u1, y0, y1, c, c, col, 'f');

/** Glass of a window in its frame: `cols` x `rows` panes, bars t wide. */
function pane(ctx, Q, [u0, u1, y0, y1], c, { cols = 1, rows = 1, t = 0.05, bar = K.frame, col = K.glass, mat = 'glass', deep = 0.24 } = {}) {
  const { B, near } = ctx; B.use(mat); face(B, Q, u0, u1, y0, y1, c, col); B.use('paint');
  if (!near) return;
  const q = (p, d) => B.oquad(...p, bar, Q.dir(...d)), f = c + deep; // the sides of the opening, out to the wall
  if (deep) { q([Q(u0, y0, c), Q(u0, y1, c), Q(u0, y1, f), Q(u0, y0, f)], [1, 0, 0]); q([Q(u1, y0, c), Q(u1, y1, c), Q(u1, y1, f), Q(u1, y0, f)], [-1, 0, 0]); q([Q(u0, y0, c), Q(u1, y0, c), Q(u1, y0, f), Q(u0, y0, f)], [0, 1, 0]); q([Q(u0, y1, c), Q(u1, y1, c), Q(u1, y1, f), Q(u0, y1, f)], [0, -1, 0]); }
  const e = c + 0.05; for (const [a, b, p, q] of [[u0, u0 + t, y0, y1], [u1 - t, u1, y0, y1], [u0, u1, y0, y0 + t], [u0, u1, y1 - t, y1]]) box(B, Q, a, b, p, q, c, e, bar, 'flrt');
  for (let i = 1; i < cols; i++) { const u = u0 + ((u1 - u0) * i) / cols; box(B, Q, u - t / 2, u + t / 2, y0, y1, c, e, bar, 'flr'); }
  for (let i = 1; i < rows; i++) { const y = y0 + ((y1 - y0) * i) / rows; box(B, Q, u0, u1, y - t / 2, y + t / 2, c, e, bar, 'ftd'); }
}

/** The bank and the kitchen shop at the park corner: pillars of stone slabs, windows on two storeys, the door to the flats. */
function bank(ctx, F) {
  const { B, near } = ctx, W = CP.wall, back = W - 0.22, piers = [[CP.corner, 2.1], [8.85, 10.3], [11.95, 13.15], [15.1, 16.45], [18.5, 20.0]];
  B.F = F; B.use('paint'); B.pat = 0;
  face(B, F, CP.corner, 20, 494.25, 494.97, W + 0.02, K.beam); B.oquad(F(CP.corner, 494.25, W + 0.02), F(20, 494.25, W + 0.02), F(20, 494.25, back), F(CP.corner, 494.25, back), K.slab, down);
  for (const [a, b] of piers) {
    B.use('stone'); B.pat = -1; footed(B, F, a, b, 494.25, W + 0.06, K.stone);
    if (!near) continue;
    for (const [u, s] of [[a, -1], [b, 1]]) B.oquad(F(u, 488, back), F(u, 488, W + 0.06), F(u, 494.25, W + 0.06), F(u, 494.25, back), K.slab, F.dir(s, 0, 0));
    B.use('paint'); for (let y = 493.52; y > paveAt(a) + 0.2; y -= 0.73) face(B, F, a, b, y - 0.012, y + 0.012, W + 0.065, K.joint); if (b - a > 1) face(B, F, (a + b) / 2 + 0.12, (a + b) / 2 + 0.135, paveAt(b), 494.25, W + 0.065, K.joint);
  }
  // kitchen shop: two wide windows under a dark frieze
  for (const [a, b] of [[2.1, 5.22], [5.6, 8.85]]) {
    B.use('stone'); B.pat = -1; footed(B, F, a, b, 489.05, W, K.slab); B.use('paint'); face(B, F, a, b, 491.8, 492.35, W - 0.05, K.beam);
    pane(ctx, F, [a, b, 489.05, 491.3], back, { t: 0.07, cols: 1 }); B.use('paint'); face(B, F, a, b, 491.3, 491.8, W - 0.12, K.dark); pane(ctx, F, [a, b, 492.35, 494.25], back, { cols: 3, t: 0.06, bar: K.pale });
  }
  B.use('paint'); B.oquad(F(5.22, 488.2, W + 0.04), F(5.6, 488.2, W + 0.04), F(5.6, 494.25, W + 0.04), F(5.22, 494.25, W + 0.04), K.stone, F.dir(0, 0, 1));
  // door under its slab, its two show cases
  const y = paveAt(11.1); B.use('paint'); face(B, F, 10.3, 11.95, 487.9, y + 0.03, W - 0.3, K.slab); face(B, F, 10.3, 11.95, y + 2.1, 491.9, W - 0.35, K.metalDark); face(B, F, 10.45, 11.85, y, y + 2.1, W - 0.4, K.sheet);
  if (near) { face(B, F, 11.14, 11.16, y, y + 2.1, W - 0.39, K.dark); face(B, F, 10.45, 11.85, y + 2.08, y + 2.16, W - 0.33, K.dark); box(B, F, 11.62, 11.66, y + 0.8, y + 1.3, W - 0.4, W - 0.33, K.beam, 'flr'); for (const u of [10.3, 11.95]) B.oquad(F(u, y - 0.2, W), F(u, y - 0.2, W - 0.4), F(u, 491.9, W - 0.4), F(u, 491.9, W), K.stone, F.dir(u < 11 ? 1 : -1, 0, 0)); }
  B.oquad(F(10.3, y, W - 0.4), F(11.95, y, W - 0.4), F(11.95, y, W + 0.06), F(10.3, y, W + 0.06), K.slab, up);
  box(B, F, 9.1, 12.25, 491.9, 492.05, back, -2.05, K.beam, 'flrtd'); pane(ctx, F, [10.3, 11.95, 492.35, 494.25], back, { cols: 3, bar: K.pale }); face(B, F, 10.3, 11.95, 492.05, 492.35, W - 0.1, K.beam);
  if (near) for (const [a, b, p, q, col] of [[9.62, 9.92, y + 0.75, y + 2.1, K.beam], [9.68, 9.86, y + 1.0, y + 1.75, K.dark], [12.75, 13.1, y + 0.8, y + 2.0, K.dark]]) box(B, F, a, b, p, q, W + 0.06, W + (col === K.beam ? 0.16 : 0.19), col, 'flrtd');
  // the bank: dark windows above, frosted green glass below, the foot of pale stone
  for (const [k, [a, b]] of [[13.15, 15.1], [16.45, 18.5]].entries()) {
    B.use('stone'); B.pat = -1; footed(B, F, a, b, 489.45, W + 0.04, K.stone); pane(ctx, F, [a, b, 492.35, 494.25], back, { t: 0.07 }); face(B, F, a, b, 491.9, 492.35, W - 0.1, K.spandrel); box(B, F, a, b, 489.45, 489.55, back, W, K.dark, 'ft');
    pane(ctx, F, [a, b, 489.55, 491.9], back, { t: 0.05, col: K.frost });
    if (near) { const L = k ? [['Votre', K.white], ['banque privée,', K.white], ['créatrice', K.white], ['de sérénité', rgb('#9cc95c')]] : [['Piguet', K.white], ['Galland & Cie', K.white]]; L.forEach(([t, col], i) => write(B, F, t, a + 0.2, 491.2 - i * 0.24, 0.17, back + 0.02, col, 0.02)); }
  }
}

/** Entrance hall behind the two round columns: striped floor, dark walls with lit film screens, bar tables. */
function hall(ctx, F) {
  const { B, near } = ctx, P = CP.panel, W = CP.wall, T = CP.hall.top, D = CP.hall.back, a = P.u0, b = P.u1, g = paveAt; B.F = F; B.use('paint'); B.pat = 0;
  const flat = (u0, u1, c0, c1, y, col, s) => B.oquad(F(u0, y(u0), c0), F(u1, y(u1), c0), F(u1, y(u1), c1), F(u0, y(u0), c1), col, [0, s, 0]);
  flat(a, b, D, W, (u) => g(u) + 0.04, K.floor, 1); flat(a, b, D, W + 0.08, () => T, K.ceiling, -1);
  face(B, F, a, b, 488.6, T, D, K.hall);
  for (const [u, s] of [[a, 1], [b, -1]]) B.oquad(F(u, 488.6, D), F(u, 488.6, W + 0.04), F(u, T, W + 0.04), F(u, T, D), K.hall, F.dir(s, 0, 0));
  // black show wall with screens at the back and on the side that one sees from below
  const side = subFrame(F, b - 0.12, D, 0, 1), y = g(b);
  box(B, F, a + 1.2, b - 1.4, g(29) - 0.2, 491.85, D, D + 0.12, K.black, 'flrt'); face(B, side, 0.6, 5.0, g(a), 491.8, 0, K.black);
  B.use(near ? 'neon' : 'paint'); for (const [u, w, col] of [[26.2, 1.3, K.film], [28.0, 1.3, K.film2], [29.8, 1.3, K.film]]) face(B, F, u, u + w, 490.75, 491.55, D + 0.14, col); for (const [u, w, col] of [[1.0, 0.9, K.film], [2.3, 0.9, K.film2], [3.7, 0.55, K.film]]) face(B, side, u, u + w, y + 0.95, y + 1.6, 0.02, col);
  B.use('paint'); if (!near) return;
  for (let i = 0; i < 6; i++) flat(a, b, W - 0.3 - i * 0.62, W - 0.02 - i * 0.62, (u) => g(u) + 0.048, K.strip, 1);
  face(B, side, 0.6, 5.0, y + 0.62, y + 0.7, 0.03, K.sheet); box(B, F, a + 1.6, b - 1.8, g(29) - 0.2, g(29) + 1.05, D + 0.12, D + 0.75, K.black, 'flrt');
  for (const [u, c] of [[28.0, -4.7], [30.3, -5.4], [27.2, -6.6]]) { const [x, , z] = F(u, 0, c), h = g(u) + 0.02; revolve(B, x, z, [[0.27, h], [0.06, h + 0.55], [0.3, h + 1.08], [0.3, h + 1.12]], 8, K.black); }
  B.use('neon'); for (const u of [26.5, 28.8, 31.1]) for (const c of [-4.6, -6.6]) B.oquad(F(u - 0.12, T - 0.01, c - 0.12), F(u + 0.12, T - 0.01, c - 0.12), F(u + 0.12, T - 0.01, c + 0.12), F(u - 0.12, T - 0.01, c + 0.12), K.lit, down); B.use('paint');
}

/** The front of the cinema: green glass with the neon script, the band with the name of the Cinémathèque, two window bays, the open hall. */
function cinema(ctx, F) {
  const { B, near } = ctx, W = CP.wall, P = CP.panel, g = paveAt, bd = CP.band; B.F = F; B.use('paint'); B.pat = 0;
  footed(B, F, 20, 20.3, 494.97, W - 0.1, K.dark); footed(B, F, 20.3, 20.9, 494.97, W, K.metal); footed(B, F, 23.35, P.u0, 494.97, W + 0.05, K.metal); footed(B, F, P.u1, 33.95, 494.97, W + 0.05, K.metal); footed(B, F, 37, CP.end, 494.97, W + 0.05, K.metal);
  face(B, F, 20.9, 37, P.y1, 494.97, W + 0.02, K.metal); face(B, F, 20.9, 37, bd, P.y0, W + 0.08, K.pale); B.oquad(F(20.9, bd, W + 0.08), F(37, bd, W + 0.08), F(37, bd, W - 0.2), F(20.9, bd, W - 0.2), K.metalDark, down);
  for (const [a, b] of [[CP.corner, P.u0], [P.u1, CP.end]]) face(B, F, a, b, 487.5, 494.97, W - 0.45, K.black); // (behind the windows: no light through the joints)
  // green glass, one pane beside the other
  B.use('glass'); face(B, F, P.u0, P.u1, P.y0, P.y1, W - 0.02, K.green); B.use('paint');
  const w = (P.u1 - P.u0) / P.n;
  if (near) {
    for (let i = 0; i <= P.n; i++) { const u = P.u0 + i * w; face(B, F, u - 0.02, u + 0.02, P.y0, P.y1, W, K.greenBar); }
    face(B, F, P.u0, P.u1, P.y1 - 0.05, P.y1, W + 0.03, K.dark); for (let u = 21.6; u < 37; u += w) face(B, F, u - 0.012, u + 0.012, P.y1, 494.97, W + 0.025, K.metalDark);
    B.oquad(F(20.9, P.y0, W), F(37, P.y0, W), F(37, P.y0, W + 0.08), F(20.9, P.y0, W + 0.08), K.pale, up);
    for (const u of [20.62, 23.7, 37.3, 37.6]) face(B, F, u - 0.015, u + 0.015, g(u), 494.97, W + 0.06, K.metalDark);
    write(B, F, 'cinémathèque suisse', 28.1, 492.27, 0.15, W + 0.09, K.gold, 0.026); planeFan(B, F, Array.from({ length: 10 }, (_, k) => [27.95 + 0.09 * Math.cos(k * 0.628), 492.33 + 0.11 * Math.sin(k * 0.628)]), W + 0.09, K.gold);
  }
  // window bays: panes above and below the band; on the left a metal sheet as a foot, on the right glass down to the floor
  pane(ctx, F, [20.9, 23.35, P.y0, P.y1], W - 0.18, { cols: 4, bar: K.metalDark }); pane(ctx, F, [33.95, 37, P.y0, P.y1], W - 0.18, { cols: 4, bar: K.metalDark });
  pane(ctx, F, [20.9, 23.35, 490.35, bd], W - 0.18, { cols: 4, bar: K.metalDark }); footed(B, F, 20.9, 23.35, 490.35, W - 0.06, K.sheet); pane(ctx, F, [33.95, 37, g(37) + 0.05, bd], W - 0.18, { cols: 4, bar: K.metalDark }); footed(B, F, 33.95, 37, g(37) + 0.07, W - 0.05, K.pale);
  hall(ctx, F);
  for (const [u, c] of CP.cols) { const [x, , z] = F(u, 0, c), y = g(u); B.use('paint'); revolve(B, x, z, near ? [[CP.colR * 0.93, y - 0.3], [CP.colR * 0.93, y + 0.08], [CP.colR, y + 0.09], [CP.colR, CP.hall.top]] : [[CP.colR, y - 0.3], [CP.colR, CP.hall.top]], near ? 20 : 6, K.column, { cap: false }); }
  if (near) { const u = 33.3, c = -3.4; box(B, F, u - 0.05, P.u1, g(u), CP.hall.top, c, c + 0.08, K.white, 'fb'); }
  script(ctx, F);
}

/** "Capitole": neon tube on its dark red letters. */
function script(ctx, F) {
  const { B, near } = ctx, W = CP.wall; B.use('paint'); B.F = F; B.pat = 0;
  for (const line of SCRIPT) {
    const p = near ? line : line.filter((_, i) => i % 3 === 0 || i === line.length - 1), n = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const strip = (r, c, d, col, sides) => { for (let i = 0; i + 1 < p.length; i++) { const P = (k, s, e) => F(p[k][0] + s * r * n[k][0], p[k][1] + s * r * n[k][1], e); B.oquad(P(i, -1, c + d), P(i + 1, -1, c + d), P(i + 1, 1, c + d), P(i, 1, c + d), col, F.dir(0, 0, 1)); if (sides) for (const s of [-1, 1]) B.oquad(P(i, s, c), P(i + 1, s, c), P(i + 1, s, c + d), P(i, s, c + d), col, F.dir(s * n[i][0], s * n[i][1], 0)); } };
    B.use('paint'); strip(near ? 0.085 : 0.08, W + 0.04, 0.1, near ? K.redEdge : K.red, near); if (near) { B.use('neon'); strip(0.042, W + 0.15, 0.035, K.red, true); }
  }
  B.use('paint');
}

/** The white canopy over bank and cinema: glass on white cross bars up to CP.glass and along the park, then a closed underside of long panels. */
function canopy(ctx, F, R) {
  const { B, near } = ctx, W = CP.wall, S = CP.side, [si, so] = CP.soffit, L = CP.lip, e = CP.canopyEnd, g = CP.glass, C0 = CP.corner, v0 = S.len - S.canopy; B.F = F; B.use('paint'); B.pat = 0;
  const q = (Q, pts, y, col, s) => B.oquad(...pts.map(([u, c]) => Q(u, typeof y === 'function' ? y(c) : y, c)), col, [0, s, 0]);
  const cw = S.len - 2.51, ys = (c) => so + ((si - so) * c) / W;
  // glazed part: along the front and round the corner along the park
  const wings = [[F, [[C0, W], [g, W], [g, 0], [0, 0]], C0, g, W, (k) => (k < C0 ? 0 : 1), 0.95], [R, [[v0, S.wall], [cw, S.wall], [S.len, 0], [v0, 0]], v0, cw, S.wall, () => 1, 0.95]];
  for (const [Q, ring, a, b, w, , step] of wings) {
    B.F = Q; if (near) { B.use('pane'); q(Q, ring, L - 0.03, K.tin, 1); B.use('neon'); q(Q, ring, L - 0.06, K.milk, -1); B.use('paint'); } else { q(Q, ring, L, K.tin, 1); q(Q, ring, so + 0.04, K.white, -1); }
    const n = Math.round((b - a) / step);
    if (near) for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n, t = i % 3 ? 0.035 : 0.075, y0 = i % 3 ? L - 0.2 : so - 0.04; box(B, Q, u - t, u + t, y0, L - 0.05, w, -0.08, K.white, 'lrd'); }
    if (near) box(B, Q, a, b, si + 0.02, L - 0.03, w, w + 0.12, K.white, 'fd');
  }
  if (near) { const m = F(C0, 0, W), t = subFrame(F, C0, W, -C0, -W), l = Math.hypot(C0, W); B.F = t; if (m) box(B, t, 0, l, so - 0.04, L - 0.05, -0.07, 0.07, K.white, 'fbd'); }
  // closed part
  B.F = F; q(F, [[g, W], [e, W], [e, 0], [g, 0]], ys, K.soffit, -1); q(F, [[g, W], [e, W], [e, 0], [g, 0]], L, K.tin, 1); q(F, [[CP.end, CP.recess], [e, CP.recess], [e, W], [CP.end, W]], si, K.soffit, -1);
  B.oquad(F(e, si, CP.recess), F(e, si, W), F(e, L, W), F(e, L, CP.recess), K.white, F.dir(1, 0, 0)); B.oquad(F(e, si, W), F(e, so, 0), F(e, L, 0), F(e, L, W), K.white, F.dir(1, 0, 0)); B.oquad(F(g, si, W), F(g, so, 0), F(g, L, 0), F(g, L, W), K.white, F.dir(-1, 0, 0));
  if (near) { for (let i = 1; i < 7; i++) { const c = (W * i) / 7; q(F, [[g, c - 0.012], [e, c - 0.012], [e, c + 0.012], [g, c + 0.012]], (k) => ys(k) - 0.006, K.soffitJoint, -1); } }
  // edge: brown sheet over a white strip with fine teeth
  for (const [Q, a, b] of [[F, 0, e], [R, v0, S.len]]) {
    B.F = Q; face(B, Q, a, b, L - 0.1, L + 0.05, 0.03, K.brown); face(B, Q, a, b, so, L - 0.1, 0, K.white); B.oquad(Q(a, L + 0.05, 0.03), Q(b, L + 0.05, 0.03), Q(b, L + 0.05, -0.2), Q(a, L + 0.05, -0.2), K.brown, up); B.oquad(Q(a, L - 0.1, 0.03), Q(b, L - 0.1, 0.03), Q(b, L - 0.1, 0), Q(a, L - 0.1, 0), K.brown, down); B.oquad(Q(a, L + 0.05, -0.2), Q(b, L + 0.05, -0.2), Q(b, L, -0.2), Q(a, L, -0.2), K.brown, Q.dir(0, 0, -1));
    if (near) for (let u = a + 0.05; u < b; u += 0.17) face(B, Q, u, u + 0.07, so + 0.005, L - 0.12, 0.008, K.tooth);
  }
  B.F = R; B.oquad(R(v0, so, 0), R(v0, so, S.wall), R(v0, L + 0.05, S.wall), R(v0, L + 0.05, 0), K.white, R.dir(-1, 0, 0)); B.F = F;
}

/** The end of Coop City: brown slabs, three black-framed windows, a poster in the recess, the dark canopy with its hanging signs. */
function coop(ctx, F) {
  const { B, near } = ctx, C = CP.coop, Q = subFrame(F, C.u0, C.c0, C.u1 - C.u0, C.c1 - C.c0), L = Math.hypot(C.u1 - C.u0, C.c1 - C.c0), g = (u) => paveAt(C.u0 + u), y1 = 495.12, wins = [[0.35, 4.0, 490.98], [4.55, 8.55, 491.18], [9.1, 13.3, 491.4]], top = 494.05;
  B.F = Q; B.use('stone'); B.pat = -1;
  wallWithHoles(B, Q, 0, L, 489.9, y1, 0, near ? wins.map(([a, b, y]) => rectOutline(a, b, y, top)) : [], K.coopLight, { depth: 0.12, revealCol: K.black });
  for (const [a, b, y] of wins) pane(ctx, Q, [a, b, y, top], near ? -0.12 : 0.03, { t: 0.13, bar: K.black, cols: b - a > 4.1 ? 2 : 1, deep: 0 });
  B.use('paint');
  if (near) {
    for (const y of [494.42, 494.77]) face(B, Q, 0, L, y - 0.01, y + 0.01, 0.006, K.coop); for (const u of [0.18, 4.27, 8.82, 13.95]) { for (const y of [494.3, 494.5, 494.7]) face(B, Q, u - 0.14, u + 0.14, y - 0.045, y + 0.045, 0.01, K.coopDark); face(B, Q, u - 0.14, u + 0.14, 492.1, 492.2, 0.01, K.coopDark); }
    for (const u of [2.2, 6.55, 11.1, 14.3]) face(B, Q, u - 0.01, u + 0.01, top + 0.02, y1, 0.006, K.coop);
    for (const [u, w, h, col] of [[1.0, 0.9, 1.7, rgb('#c9c2b6')], [7.1, 0.9, 1.9, rgb('#8c3b32')], [11.6, 0.9, 1.7, rgb('#b8bcc0')]]) face(B, Q, u, u + w, 491.7, 491.7 + h, -0.1, col);
  }
  // the wall round the corner in the recess, with the tall poster
  const E = subFrame(F, C.u0, CP.recess, 0, C.c0 - CP.recess), D = C.c0 - CP.recess, gy = paveAt(C.u0); B.F = E; B.use('stone'); B.pat = -1; face(B, E, 0, D, 489.6, 495.3, 0, K.coop); B.use('paint');
  for (const [y0, y1b] of [[494.0, 494.1], [491.95, 492.05]]) face(B, E, 0, D, y0, y1b, 0.01, K.coopDark); box(B, E, D - 1.02, D - 0.12, gy + 0.3, 494.0, 0, 0.06, K.black, 'flrt'); face(B, E, D - 0.92, D - 0.22, gy + 0.45, 493.9, 0.07, K.white);
  if (near) { face(B, E, D - 0.92, D - 0.22, gy + 0.45, gy + 1.1, 0.075, K.grey); planeFan(B, E, Array.from({ length: 12 }, (_, k) => [D - 0.57 + 0.24 * Math.cos(k * 0.5236), 492.9 + 0.24 * Math.sin(k * 0.5236)]), 0.075, rgb('#a9a3a8')); for (const y of [491.3, 492.7, 493.4]) face(B, E, 0, D - 1.05, y - 0.01, y + 0.01, 0.008, K.coopDark); }
  // recess: plain back wall with glazed doors, the side of the cinema
  B.F = F; const r = CP.recess, e0 = CP.end, yf = (u) => paveAt(u) + 0.045; B.oquad(F(e0, yf(e0), r), F(C.u0, yf(C.u0), r), F(C.u0, yf(C.u0), CP.wall), F(e0, yf(e0), CP.wall), K.asphalt, up);
  face(B, F, e0, C.u0, 489.6, 495.3, r, K.metalDark); pane(ctx, F, [e0 + 0.7, C.u0 - 0.7, paveAt(C.u0) + 0.02, 493.1], r + 0.03, { cols: 4, bar: K.black, t: 0.09, deep: 0 }); B.oquad(F(e0, 489.6, r), F(e0, 489.6, CP.wall + 0.05), F(e0, 495.3, CP.wall + 0.05), F(e0, 495.3, r), K.metal, F.dir(1, 0, 0)); B.oquad(F(CP.canopyEnd, 495.25, r), F(C.u0, 495.25, r), F(C.u0, 495.25, C.c0), F(CP.canopyEnd, 495.25, C.c0), K.soffit, down);
  // canopy: glass on dark steel, round the corner at its upper end
  const T = C.top, a = CP.canopyEnd, b = C.tip, w = -3.3, m = C.edge;
  for (const [u0, u1, c0, c1] of [[a, b, w, m], [C.u1, b, C.back, w]]) {
    const ring = [[u0, c0], [u1, c0], [u1, c1], [u0, c1]], lay = (y, col, s) => B.oquad(...ring.map(([u, c]) => F(u, y, c)), col, [0, s, 0]);
    if (near) { B.use('pane'); lay(T - 0.02, K.steelGlass, 1); lay(T - 0.08, K.steelGlass, -1); B.use('paint'); } else { lay(T, K.steelGlass, 1); lay(T - 0.12, K.steel, -1); }
  }
  face(B, F, a, b, T - 0.2, T, m, K.steel); B.oquad(F(b, T - 0.2, C.back), F(b, T - 0.2, m), F(b, T, m), F(b, T, C.back), K.steel, F.dir(1, 0, 0)); B.oquad(F(a, T - 0.2, w), F(a, T - 0.2, m), F(a, T, m), F(a, T, w), K.steel, F.dir(-1, 0, 0));
  if (near) {
    for (let i = 1; i < 6; i++) { const c = w + ((m - w) * i) / 6; box(B, F, a, b, T - 0.16, T - 0.09, c - 0.03, c + 0.03, K.steel, 'fbd'); }
    for (let i = 0; i <= 8; i++) { const u = a + 0.1 + ((b - a - 0.2) * i) / 8; B.oquad(F(u - 0.04, T - 0.42, w), F(u + 0.04, T - 0.42, w), F(u + 0.04, T - 0.2, m), F(u - 0.04, T - 0.2, m), K.steel, down); for (const s of [-1, 1]) B.oquad(F(u + s * 0.04, T - 0.42, w), F(u + s * 0.04, T - 0.2, m), F(u + s * 0.04, T - 0.09, m), F(u + s * 0.04, T - 0.09, w), K.steel, F.dir(s, 0, 0)); }
    for (let c = -7.4; c < w; c += 1.3) box(B, F, C.u1, b, T - 0.18, T - 0.09, c - 0.03, c + 0.03, K.steel, 'fbd');
    for (const [u, wd, y, h, rows] of [[43.2, 1.05, 494.3, 0.48, [['IMPORT', K.orange, 0.17, 0.27, 0.03], ['PARFUMERIE', K.lit, 0.09, 0.09, 0.017]]], [46.5, 0.98, 494.35, 0.31, [['coop city', K.orange, 0.15, 0.09, 0.034]]], [56, 0.85, 494.3, 0.38, [['coop', K.orange, 0.16, 0.18, 0.036], ['restaurant', K.lit, 0.075, 0.05, 0.014]]]]) for (const s of [-1, 1]) {
      const H = subFrame(F, u + s * 0.08, -1.3 + (s * wd) / 2, 0, -s); B.F = H; B.use('paint'); box(B, H, 0, wd, y, y + h, -0.08, 0, K.black, 'flrtd'); for (const p of [0.12, wd - 0.12]) box(B, H, p - 0.012, p + 0.012, y + h, T - 0.1, -0.09, -0.07, K.steel, 'flr');
      B.use('neon'); for (const [t, col, size, dy, pen] of rows) write(B, H, t, wd / 2, y + dy, size, 0.012, col, pen, true); B.use('paint');
    }
  }
  B.F = F;
}

/** Roofs (gravel, white sheet), the sunk yard and the glass lantern on them, the walls to the park and to the courts. */
function shell(ctx, F, R) {
  const { B, near } = ctx, S = CP.side, Y = CP.roof, W = CP.wall, X = makeFrame([0, 0], [1, 0], [0, 1]), v0 = S.len - S.canopy, cw = S.len - 2.51; B.F = X; B.use('paint'); B.pat = 0;
  const M = xz(F, CP.split, W), flat = (ring, holes, y, col) => { const p = [...ring, ...holes.flat()].flat(), I = []; let n = ring.length; for (const h of holes) { I.push(n); n += h.length; } const t = earcut(p, I.length ? I : null, 2), V = (i) => [p[2 * i], y, p[2 * i + 1]]; for (let i = 0; i < t.length; i += 3) B.otri(V(t[i]), V(t[i + 1]), V(t[i + 2]), col, up); };
  flat([xz(F, CP.corner, W), M, ...CP.gravel, xz(R, 0, S.lip), xz(R, v0, S.lip), xz(R, v0, S.wall)], [], Y, K.gravel); flat([M, xz(F, CP.canopyEnd, W), xz(F, CP.canopyEnd, -3.3), xz(F, 46.5, -3.3), ...CP.white], [CP.patio], Y, K.membrane);
  // (the edge of the roof over the canopy, over the far part of the park side)
  B.F = F; face(B, F, CP.corner, 46.5, CP.lip, Y, W - 0.02, K.white); B.F = R; face(B, R, v0, cw, CP.lip, Y, S.wall - 0.02, K.white); face(B, R, 0, v0, Y - 0.35, Y, S.lip, K.beam); B.oquad(R(0, Y - 0.35, S.lip), R(v0, Y - 0.35, S.lip), R(v0, Y - 0.35, S.wall), R(0, Y - 0.35, S.wall), K.beam, down);
  B.F = X; flat(CP.patio, [], CP.patioY, K.membrane);
  // upright walls between two corners, seen from the side where the roof is not
  const wall = (a, b, y0, y1, col, out) => { const Q = subFrame(X, a[0], a[1], b[0] - a[0], b[1] - a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]); B.F = Q; B.oquad(Q(0, y0, 0), Q(L, y0, 0), Q(L, y1, 0), Q(0, y1, 0), col, [out * Q.n[0], 0, out * Q.n[1]]); };
  CP.patio.forEach((p, i) => wall(p, CP.patio[(i + 1) % 4], CP.patioY, Y + 0.12, K.spandrel, 1));
  B.use('stone'); B.pat = -1; const w = CP.white, g = CP.gravel; for (const [a, b, y] of [[w[0], w[1], 483], [w[1], w[2], 483], [w[2], w[3], 483], [w[4], w[5], 480], [w[5], g[1], 480], [g[1], g[2], 480], [g[2], g[3], 491.7]]) wall(a, b, y, Y, K.court, -1);
  // side to the park: pillars and plain fields under the canopy, plain wall behind it
  B.F = R; B.use('stone'); B.pat = -1; face(B, R, 0, cw, 481, 494.97, S.wall, K.render); const ey = (u) => [488.51, 488.26, 487.5, 486.65, 486.11, 485.78, 484.96, 484.59, 483.83, 483.04, 482.54][Math.max(0, Math.min(10, Math.round((S.len - u) / 4)))];
  for (let i = 0; i < 6; i++) { const b = cw - i * 3.4, a = b - 1.3; if (a > v0) box(B, R, a, b, ey(a) - 1.2, 494.3, S.wall, S.wall + 0.2, K.stone, 'flr'); }
  B.use('paint'); box(B, R, v0, cw, 494.3, 494.97, S.wall, S.wall + 0.16, K.beam, 'fld'); face(B, R, 0, cw, 488.55, 488.68, S.wall + 0.02, K.slab);
  // lantern: a flat glass pyramid on a white kerb
  const N = CP.lantern, G = makeFrame(N.at, N.a, [-N.a[1], N.a[0]]), h = N.half, y = (a, b) => N.eave + (N.top - N.eave) * (1 - Math.max(Math.abs(a), Math.abs(b)) / h); B.F = G; box(B, G, -h, h, Y, N.eave, -h, h, K.white, 'fblr'); B.use('glass');
  const k = [[-h, -h], [h, -h], [h, h], [-h, h]]; k.forEach((p, i) => { const q = k[(i + 1) % 4]; B.otri(G(p[0], N.eave, p[1]), G(q[0], N.eave, q[1]), G(0, N.top, 0), rgb('#5d7478'), up); }); B.use('paint');
  if (near) for (let i = -3; i <= 3; i++) for (const s of [0, 1]) { const o = (i * h) / 3.5, P = [-h, -Math.abs(o), Math.abs(o), h], at = (t, d) => { const [a, b] = s ? [o + d, t] : [t, o + d]; return G(a, y(s ? o : t, s ? t : o) + 0.05, b); }; for (let j = 0; j < 3; j++) if (P[j + 1] - P[j] > 0.01) B.oquad(at(P[j], -0.05), at(P[j + 1], -0.05), at(P[j + 1], 0.05), at(P[j], 0.05), K.white, up); }
  B.F = X; box(B, X, 157.2, 158.0, Y, 497.5, -468.7, -466.7, K.metal, 'fblrt'); B.F = F;
}

/** Pavement under the canopies, from the drawn one up to the walls. */
function apron({ B }, F) {
  B.F = F; B.use('paint'); B.pat = 0; const y = (u) => paveAt(u) + 0.06;
  for (let u = CP.corner; u < 58.6;) { const e = Math.min(58.6, 4 * Math.floor(u / 4 + 1)), w = u >= 44 ? CP.coop.c1 : CP.wall; B.oquad(F(u, y(u), w), F(e, y(e), w), F(e, y(e), -0.25), F(u, y(u), -0.25), K.asphalt, up); u = e; }
}

export function buildCapitole(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, F = cpFrame(), R = cpSide();
  shell(ctx, F, R); canopy(ctx, F, R); bank(ctx, F); cinema(ctx, F); coop(ctx, F); apron(ctx, F);
  return B;
}

/** Floors one can ride on (pavement up to the walls, hall, recess) and the two columns. */
export function cpColliders() {
  const F = cpFrame(), line = (us, c) => us.map((u) => { const [x, z] = xz(F, u, c); return { x, z, y: paveAt(u) + 0.04 }; }), P = CP.panel, us = CP.pave.map((_, i) => 4 * i).filter((u) => u < 60), r = CP.recess;
  return { decks: [{ pts: line([1.4, ...us.slice(1, 11), 43.9], -1.7), width: 2.4 }, { pts: line([P.u0, 28, 32, P.u1], (CP.wall + CP.hall.back) / 2 + 0.2), width: CP.wall - CP.hall.back + 0.4 }, { pts: line([CP.end, 40, 43.95], (CP.wall + r) / 2 + 0.2), width: CP.wall - r + 0.4 }],
    circles: CP.cols.map(([u, c]) => ({ p: xz(F, u, c), r: CP.colR, y0: 489, y1: 492.2 })) };
}
/** Underside of the canopies and of the hall over (x, z), or null: the camera stays under it. */
export function cpCeiling() {
  const F = cpFrame(), P = CP.panel;
  return (x, z) => { const [u, , c] = F.inv([x, 0, z]); if (c > 0 || u < 0 || u > CP.coop.u1) return null; if (c > CP.wall) return 494.95; if (u > P.u0 && u < P.u1 && c > CP.hall.back) return CP.hall.top; return u > CP.end && u < CP.coop.u0 && c > CP.recess ? 494.95 : null; };
}
