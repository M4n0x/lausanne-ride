// Horloge de la Palud (report 90): the animated clock over the pharmacy at Place de la Palud 23, made by craftsmen of the canton for the national exhibition of 1964: a stage of
// grey sheet metal with the old town in relief, a sun as a dial and painted metal figures that come out of the wall. Owner: hero-palud. The show itself: horloge-show.js.
// Here: the front of the house (white render, green shutters: the stage takes the place of its first floor), the stage, and the figures.
// The front and the stage are parts of the model of the Hôtel de Ville beside it (index.js), so they cost no draw call; figures and hands are one mesh.
// Heights: laser survey of 2025 (canopy 496.2 to 496.4 and 0.7 m deep, eaves 503.05 and 1 m deep). Stage, dial, colours, figures of the first scene, watchman: free-to-view photos
// of the City of Lausanne and others, looked at only. The figures of the second and third scene are drawn after the City's description (deputies of 1803, six couples in costume).
// Frame: u along the wall to the right as seen from the square, y up, c outward.
import { Builder, makeFrame, box, planeFan, revolve, inscription, rgb, mix } from './geom.js';
import { wall, band, railing } from './kit.js';

const A = [-39.67, -841.02], B_ = [-42.52, -833.76], LEN = Math.hypot(B_[0] - A[0], B_[1] - A[1]), T_ = [(B_[0] - A[0]) / LEN, (B_[1] - A[1]) / LEN];
export const HL = {
  L: LEN, foot: 489.4, plinth: 496.38, eaves: 503.05,
  stage: { u0: 0.12, u1: 7.36, y0: 494.05, floor: 494.2, y1: 496.12, depth: 0.6 },
  dial: { u: 5.13, y: 495.36, c: 0.165 },
  /** The figures come out behind the screen beside the town hall and go into the houses under the cathedral. */
  track: { from: 6.3, to: 1.72, c: 0.46, seen: [1.98, 6.0] },
  watchman: { u: 0.58, y: 495.34, c: 0.36 },
  windows: { at: [1.4, 3.9, 6.4], w: 1.02, rows: [[497.2, 498.98], [500.15, 501.9]] },
};
export const hlFrame = () => makeFrame(A, T_, [-T_[1], T_[0]]);
/** The old wall goes; the pharmacy and its sign stay, its cross does not: it would hang in the stage, and the real one has none there. */
export function hlHide() {
  const F = hlFrame(), ring = [[0.02, -0.75], [LEN - 0.02, -0.75], [LEN - 0.02, 0.4], [0.02, 0.4]].flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; });
  return { ring, keepShops: true, noBlades: true };
}

const K = {
  wall: rgb('#ebe8df'), base: rgb('#d6d4c7'), trim: rgb('#dedbd0'), bar: rgb('#eceae4'), shutter: rgb('#5b8a42'), slat: rgb('#486f35'), iron: rgb('#26282a'), tile: rgb('#8a6452'), board: rgb('#6a5848'),
  zinc: rgb('#7d8185'), dark: rgb('#54575b'), light: rgb('#94979a'), roof: rgb('#86857f'), brown: rgb('#5a4c48'), hole: rgb('#141517'), lid: rgb('#6b6467'),
  copper: rgb('#6e4635'), eye: rgb('#b56c4b'), rust: rgb('#a9512e'), gold: rgb('#d9ac3c'), black: rgb('#1d1e22'),
};

/** The front of the house: ground floor and first floor in stone colour, two floors with shutters, the flared eaves under the steep roof. */
function house(ctx, F) {
  const { B, near } = ctx, W = HL.windows, S = { pat: -1, col: K.wall, trim: K.trim, bar: K.bar, reveal: K.trim }, y = HL.eaves;
  ctx.plain = -1;
  wall(ctx, F, 0, LEN, HL.foot, HL.plinth, { ...S, col: K.base });
  const ops = W.rows.flatMap(([y0, y1]) => W.at.map((u) => ({ u, w: W.w, y0, y1, cols: 2, rows: 3, barW: 0.03, trimW: 0.1, depth: 0.2 })));
  wall(ctx, F, 0, LEN, HL.plinth, 505.86, S, ops, [[0, HL.plinth], [LEN, HL.plinth], [LEN, 505.44], [7.54, 505.48], [1.95, 505.86], [0, 505.82]]);
  band(ctx, F, 0, LEN, 493.96, 494.05, 0.1, K.trim); band(ctx, F, 0, LEN, 502.72, 502.98, 0.12, K.trim);
  B.use('paint'); B.pat = 0; B.F = F;
  for (const o of ops) for (const s of [-1, 1]) {
    const u = o.u + s * (o.w / 2 + 0.36), h = 0.24; box(B, F, u - h, u + h, o.y0 - 0.02, o.y1 + 0.04, 0.07, 0.11, K.shutter, near ? 'flrt' : 'f');
    if (near) for (let i = 1; i < 12; i++) { const v = o.y0 + ((o.y1 - o.y0) * i) / 12; if (i !== 6) box(B, F, u - h + 0.05, u + h - 0.05, v - 0.022, v + 0.022, 0.11, 0.114, K.slat, 'f'); }
  }
  if (near) for (const o of ops) railing(ctx, F, [[o.u - o.w / 2, 0.04], [o.u + o.w / 2, 0.04]], o.y0 + 0.02, 0.42, K.iron, 0.16);
  // tiled foot of the steep roof (laser: 1 m out at 503.05, 0.1 m out at 503.75, then steep up to the surveyed roof)
  B.use('paint'); box(B, F, 0, LEN, y - 0.09, y + 0.02, 0, 1, K.board, 'fd'); B.use('roof'); const P = [[1.02, y], [0.12, 503.75], [0.03, 505.5]];
  for (let i = 0; i < 2; i++) { const [c0, y0] = P[i], [c1, y1] = P[i + 1]; B.oquad(F(0, y0, c0), F(LEN, y0, c0), F(LEN, y1, c1), F(0, y1, c1), K.tile, F.dir(0, 0.3, 1)); }
  B.use('paint'); for (const [u, s] of [[0, -1], [LEN, 1]]) B.otri(F(u, y, 1.02), F(u, y, 0), F(u, 503.75, 0.12), K.board, F.dir(s, 0, 0));
}

/** One house of the relief: a closed box with a lean-to roof over it. roof: [rise, overhang]. */
function hut(B, F, [u0, u1, y1, c1], col, roof, side = 'lr') {
  const y0 = HL.stage.floor - 0.12; box(B, F, u0, u1, y0, y1, 0.04, c1, col, `f${side}`);
  if (!roof) { box(B, F, u0, u1, y1 - 0.01, y1, 0.04, c1, col, 't'); return; }
  const [h, o] = roof, e = 0.03, up = F.dir(0, 1, 0.5), a = [u0 - e, y1 - 0.02, c1 + o], b = [u1 + e, y1 - 0.02, c1 + o], d = [u1 + e, y1 + h, 0.06], g = [u0 - e, y1 + h, 0.06];
  B.oquad(F(...a), F(...b), F(...d), F(...g), K.roof, up); box(B, F, a[0], b[0], y1 - 0.045, y1 - 0.02, c1 - 0.02, c1 + o, K.dark, 'fd');
  for (const u of [u0, u1]) B.otri(F(u, y1 - 0.02, c1), F(u, y1 - 0.02, 0.05), F(u, y1 + h, 0.05), col, F.dir(u === u0 ? -1 : 1, 0, 0));
}
const arch = (u, y0, w, h, n = 6) => [[u - w / 2, y0], [u + w / 2, y0], ...Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [u + (w / 2) * Math.cos(a), y0 + h - w / 2 + (w / 2) * Math.sin(a)]; })];
/** Window with its shutters, door, row of diamonds: flat relief on the plane c. */
function pane(B, F, u, y, w, h, c, shut = true) {
  box(B, F, u - w / 2, u + w / 2, y, y + h, c, c + 0.004, K.hole, 'f'); box(B, F, u - w / 2 - 0.01, u + w / 2 + 0.01, y - 0.02, y, c, c + 0.02, K.light, 'ft');
  box(B, F, u - 0.006, u + 0.006, y, y + h, c, c + 0.008, K.light, 'f'); if (shut) for (const s of [-1, 1]) box(B, F, u + s * w * 0.72 - w * 0.2, u + s * w * 0.72 + w * 0.2, y - 0.005, y + h, c, c + 0.014, K.brown, 'flr');
}
const diamond = (B, F, u, y, r, c, col = K.brown) => { const p = [[u - r, y], [u, y - r], [u + r, y], [u, y + r]], m = F(u, y, c + 0.03); for (let i = 0; i < 4; i++) { const [a, b] = [p[i], p[(i + 1) % 4]]; B.otri(F(...a, c), F(...b, c), m, mix(col, K.light, i > 1 ? 0.35 : 0), F.dir(0, 0, 1)); } };
const spire = (B, F, u, y0, y1, r, c, col) => { const q = [[u - r, c - r], [u + r, c - r], [u + r, c + r], [u - r, c + r]]; for (let i = 0; i < 4; i++) { const [a, b] = [q[i], q[(i + 1) % 4]]; B.otri(F(a[0], y0, a[1]), F(b[0], y0, b[1]), F(u, y1, c), col, F.dir((a[0] + b[0]) / 2 - u, 0.1, (a[1] + b[1]) / 2 - c)); } };

/** The stage of sheet metal with the relief of the old town and the dial (without its hands). */
function stage(ctx, F) {
  const { B, near } = ctx, S = HL.stage, y = S.floor; B.F = F; B.use('paint'); B.pat = 0;
  box(B, F, S.u0, S.u1, S.y0, S.y1 + 0.1, 0, 0.05, K.zinc, 'flr'); box(B, F, S.u0, S.u1, S.y0, y, 0.05, S.depth, K.zinc, 'flrtd', K.dark);
  // canopy: laser 496.37 at the wall, 496.26 at its edge
  const [a, b] = [S.u0 - 0.12, S.u1 + 0.08], up = F.dir(0, 1, 0); B.oquad(F(a, 496.4, 0), F(b, 496.4, 0), F(b, 496.26, 0.74), F(a, 496.26, 0.74), K.lid, up); B.oquad(F(a, 496.22, 0), F(b, 496.22, 0), F(b, 496.14, 0.74), F(a, 496.14, 0.74), K.dark, F.dir(0, -1, 0));
  box(B, F, a, b, 496.12, 496.26, 0.7, 0.74, K.lid, 'fbd'); for (const [u, s] of [[a, -1], [b, 1]]) B.oquad(F(u, 496.14, 0), F(u, 496.4, 0), F(u, 496.26, 0.74), F(u, 496.12, 0.74), K.lid, F.dir(s, 0, 0));
  if (!near) { box(B, F, S.u0, 1.98, y, 495.0, 0.05, 0.55, K.zinc, 'frt'); box(B, F, 6.02, S.u1, y, 495.35, 0.05, 0.56, K.zinc, 'flt'); box(B, F, 2.7, 4.27, y, 495.4, 0.05, 0.25, K.dark, 'flrt'); planeFan(B, F, ring(HL.dial, 0.42, 0.38, 10), 0.12, K.copper); return; }
  // left: the cathedral's towers over the houses of the Cité
  for (const [u, w, h, c] of [[0.46, 0.1, 495.62, 0.14], [0.76, 0.12, 495.78, 0.2], [0.98, 0.2, 495.5, 0.16], [1.2, 0.09, 495.66, 0.14]]) { box(B, F, u - w / 2, u + w / 2, 494.9, h, c - w / 2, c + w / 2, K.dark, 'flr'); spire(B, F, u, h, h + 0.3 + w, w * 0.62, c, K.black); box(B, F, u - 0.012, u + 0.012, h - 0.22, h - 0.08, c + w / 2, c + w / 2 + 0.003, K.hole, 'f'); }
  { const { u, y: v, c } = HL.watchman; box(B, F, u - 0.13, u + 0.13, 495.0, v, 0.05, c + 0.07, K.dark, 'flrt'); box(B, F, u - 0.13, u + 0.13, v + 0.3, v + 0.33, 0.05, c + 0.05, K.roof, 'flrtd'); for (const s of [-1, 1]) box(B, F, u + s * 0.12 - 0.012, u + s * 0.12 + 0.012, v, v + 0.3, 0.05, c + 0.05, K.dark, 'flr'); }
  hut(B, F, [S.u0 + 0.02, 0.74, 494.98, 0.55], K.zinc, [0.3, 0.05]); hut(B, F, [0.72, 1.42, 495.02, 0.5], K.zinc, [0.18, 0.06]); hut(B, F, [1.38, 1.98, 495.3, 0.55], K.zinc, [0.34, 0.05]);
  for (const u of [0.27, 0.56]) { diamond(B, F, u, y + 0.13, 0.1, 0.55); diamond(B, F, u, y + 0.34, 0.09, 0.55, K.dark); pane(B, F, u, y + 0.5, 0.12, 0.2, 0.55, false); }
  for (const u of [0.85, 1.28]) diamond(B, F, u, y + 0.4, 0.1, 0.5); pane(B, F, 1.07, y + 0.42, 0.13, 0.18, 0.5); planeFan(B, F, arch(0.86, y - 0.1, 0.16, 0.36), 0.505, K.brown); planeFan(B, F, arch(1.12, y - 0.1, 0.2, 0.32), 0.505, K.hole); for (const u of [1.52, 1.82]) { diamond(B, F, u, y + 0.1, 0.11, 0.55); pane(B, F, u, y + 0.72, 0.11, 0.24, 0.55); }
  { const m = 1.68; B.oquad(F(m - 0.28, y + 0.55, 0.55), F(m + 0.28, y + 0.55, 0.55), F(m + 0.28, y + 0.45, 0.66), F(m - 0.28, y + 0.45, 0.66), K.roof, F.dir(0, 1, 1)); box(B, F, m - 0.28, m + 0.28, y + 0.4, y + 0.45, 0.65, 0.66, K.light, 'fb'); }
  box(B, F, 1.98, 1.984, y, y + 0.54, 0.38, 0.54, K.hole, 'r');   // the gate they go in by
  // middle: the houses behind the fountain of Justice
  hut(B, F, [2.7, 3.15, 495.32, 0.2], K.zinc, [0.4, 0.05]); hut(B, F, [3.17, 3.56, 495.34, 0.15], K.dark, [0.4, 0.04]); hut(B, F, [3.58, 4.27, 495.3, 0.23], K.zinc, [0.32, 0.08]);
  planeFan(B, F, arch(2.92, y, 0.24, 0.5), 0.205, K.brown); pane(B, F, 2.92, y + 0.72, 0.13, 0.28, 0.2); pane(B, F, 3.36, y + 0.62, 0.12, 0.34, 0.15); box(B, F, 3.27, 3.37, y, y + 0.36, 0.15, 0.155, K.hole, 'f'); pane(B, F, 4.1, y + 0.62, 0.12, 0.32, 0.23); box(B, F, 3.58, 4.27, y + 0.5, y + 0.53, 0.23, 0.27, K.light, 'ftd');
  box(B, F, 3.4, 4.02, y, y + 0.2, 0.2, 0.35, K.zinc, 'flrt', K.dark); for (let i = 0; i < 4; i++) diamond(B, F, 3.48 + i * 0.153, y + 0.1, 0.07, 0.35, K.dark);
  { const [x, , z] = F(3.72, 0, 0.28), o = [[0.03, y + 0.2], [0.028, y + 0.52], [0.05, y + 0.54], [0.05, y + 0.57]]; revolve(B, x, z, o, 7, K.dark); revolve(B, x, z, [[0.055, y + 0.57], [0.03, y + 0.75], [0.045, y + 0.84], [0.015, y + 0.88]], 7, K.black); revolve(B, x, z, [[0.012, y + 0.87], [0.028, y + 0.91], [0.02, y + 0.95], [0.004, y + 0.96]], 7, K.black); box(B, F, 3.655, 3.665, y + 0.74, y + 0.98, 0.3, 0.31, K.black, 'flr'); }
  // right: the screen they come out behind, and the Hôtel de Ville
  { const p = arch(5.86, y, 0.3, 0.58, 8); planeFan(B, F, p, 0.545, K.brown); planeFan(B, F, p, 0.525, K.hole); }
  hut(B, F, [6.02, S.u1 - 0.02, 495.28, 0.52], K.zinc, null); box(B, F, 6.02, 6.02 + 0.004, y, y + 0.5, 0.36, 0.52, K.hole, 'l');
  for (const [m, v] of [[6.28, 0], [7.1, 0]]) B.oquad(F(m - 0.28, 495.24 + v, 0.6), F(m + 0.26, 495.24 + v, 0.6), F(m + 0.26, 495.5 + v, 0.08), F(m - 0.28, 495.5 + v, 0.08), K.roof, F.dir(0, 1, 0.5));
  box(B, F, 6.56, 6.82, 495.28, 495.62, 0.1, 0.5, K.zinc, 'flr'); spire(B, F, 6.69, 495.62, 495.98, 0.17, 0.3, K.brown); planeFan(B, F, ring({ u: 6.69, y: 495.45 }, 0.07, 0.07, 10), 0.505, K.light); box(B, F, 6.0, S.u1, y + 0.6, y + 0.63, 0.5, 0.56, K.light, 'ftd');
  for (let i = 0; i < 6; i++) { const u = 6.15 + i * 0.212; planeFan(B, F, arch(u, y - 0.1, 0.13, 0.36), 0.525, K.brown); planeFan(B, F, arch(u, y + 0.32, 0.12, 0.24), 0.525, i % 3 === 1 ? K.hole : K.brown); pane(B, F, u, y + 0.7, 0.09, 0.26, 0.52, false); }
  // balustrade before the track: cut balusters in groups
  box(B, F, 1.98, 6.02, S.y0, y + 0.012, S.depth - 0.02, S.depth, K.zinc, 'fbt'); box(B, F, 1.96, 6.02, y, y + 0.022, S.depth - 0.03, S.depth + 0.02, K.light, 'fbtd');
  for (const [u, n] of [[2.1, 12], [3.45, 7], [4.3, 4], [5.05, 2], [5.55, 5]]) for (let i = 0; i < n; i++) { const m = u + i * 0.075, v = S.y0 + 0.075; planeFan(B, F, [[m - 0.028, v], [m, v - 0.055], [m + 0.028, v], [m, v + 0.055]], S.depth + 0.004, K.brown); }
  // the sun with the face that is the dial
  const D = HL.dial, at = (r, q, k = 1) => [D.u + r * Math.sin(q), D.y + r * k * Math.cos(q)];
  for (let i = 0; i < 16; i++) { const q = (i * Math.PI) / 8, w = 0.13, long = i % 2 ? 0.6 : 0.7; planeFan(B, F, [at(0.39, q - w), at(0.39, q + w), at(long, q)], 0.09, i === 2 || i === 6 ? K.rust : K.black); }
  planeFan(B, F, ring(D, 0.43, 0.4, 20), 0.13, K.zinc); planeFan(B, F, ring(D, 0.36, 0.33, 18), 0.14, K.copper);
  for (const s of [-1, 1]) { const o = { u: D.u + s * 0.15, y: D.y + 0.03 }; planeFan(B, F, ring(o, 0.105, 0.105, 14), 0.15, K.eye); planeFan(B, F, ring(o, 0.055, 0.055, 10), 0.158, mix(K.eye, K.black, 0.5)); box(B, F, o.u - 0.1, o.u + 0.1, D.y + 0.16, D.y + 0.185, 0.14, 0.165, K.eye, 'fdt'); }
  B.otri(F(D.u - 0.035, D.y - 0.09, 0.14), F(D.u + 0.035, D.y - 0.09, 0.14), F(D.u, D.y + 0.08, 0.145), K.eye, F.dir(0, 0, 1)); box(B, F, D.u - 0.085, D.u + 0.085, D.y - 0.165, D.y - 0.145, 0.14, 0.16, K.eye, 'fdt'); box(B, F, D.u - 0.06, D.u + 0.06, D.y - 0.19, D.y - 0.175, 0.14, 0.155, K.eye, 'fdt');
  for (let i = 0; i < 12; i++) { const [u, v] = at(0.385, (i * Math.PI) / 6, 0.93); planeFan(B, F, ring({ u, y: v }, 0.018, 0.018, 7), 0.145, K.gold); }
  inscription(B, F, 'OMEGA', D.u, D.y - 0.275, 0.05, 0.146, K.gold);
}
function ring({ u, y }, rx, ry, n) { return Array.from({ length: n }, (_, i) => { const a = (i * 2 * Math.PI) / n; return [u + rx * Math.cos(a), y + ry * Math.sin(a)]; }); }

/** Front of the house and stage, into the model of the Hôtel de Ville. */
export function buildHorloge(B, { lod = 'near' } = {}) { const ctx = { B, near: lod === 'near' }, F = hlFrame(); house(ctx, F); stage(ctx, F); B.F = null; return B; }

// ------------------------------------------------------------------------------------------------ figures (local metres: x along the wall, y up from the feet, z outward)
const C = {
  skin: rgb('#dba884'), blue: rgb('#26406e'), light: rgb('#7fa9cf'), red: rgb('#b32a28'), white: rgb('#e9e6dc'), black: K.black, gold: K.gold, wood: rgb('#7b4a26'), green: rgb('#2f7a3c'), straw: rgb('#d9bd74'),
  brown: rgb('#4a3226'), wine: rgb('#5c2230'), bottle: rgb('#23402f'), grey: rgb('#4e5158'), hair: rgb('#cfcabd'), yellow: rgb('#dba62c'), apron: rgb('#c9d3da'),
};
const I = makeFrame([0, 0], [1, 0], [0, 1]);
/** Flat piece of painted sheet: convex outline [[x, y], …] between z0 and z1. */
function slab(B, pts, z0, z1, col) {
  planeFan(B, I, pts, z1, col); let s = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; }); const P = s < 0 ? pts.slice().reverse() : pts;
  for (let i = 1; i < P.length - 1; i++) B.tri(I(...P[0], z0), I(...P[i + 1], z0), I(...P[i], z0), col);
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; B.quad(I(...p, z0), I(...q, z0), I(...q, z1), I(...p, z1), col); });
}
const rod = (B, a, b, w, z, col) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = [(-d[1] / l) * w, (d[0] / l) * w]; slab(B, [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], z - w, z + w, col); };
const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A man in profile, walking to the left; o: coat, legs, socks, boots, vest, tails, cuff, hair, hat 'tri' | 'bi' | 'shako' | 'round', trim. */
function man(B, o) {
  for (const [x, z] of [[-0.03, 0.008], [0.026, -0.012]]) { // legs
    slab(B, rect(x - 0.018, x + 0.018, 0.02, 0.12), z, z + 0.02, o.socks); slab(B, [[x - 0.034, 0], [x + 0.018, 0], [x + 0.018, 0.03], [x - 0.012, 0.03]], z - 0.002, z + 0.022, C.black); slab(B, [[x - 0.02, 0.11], [x + 0.02, 0.11], [0.036, 0.22], [-0.034, 0.22]], z, z + 0.02, o.legs);
  }
  slab(B, [[-0.004, 0.12], [0.05, 0.11], [0.044, 0.24], [-0.03, 0.24]], -0.02, 0.028, o.tails ?? o.coat); slab(B, [[-0.036, 0.2], [0.042, 0.2], [0.04, 0.345], [-0.032, 0.345]], -0.022, 0.03, o.coat);
  slab(B, [[-0.04, 0.215], [-0.014, 0.21], [-0.012, 0.335], [-0.034, 0.34]], -0.02, 0.034, o.vest); slab(B, rect(-0.034, 0.014, 0.335, 0.352), -0.014, 0.02, C.white);
  const h = [[-0.034, 0.36], [-0.014, 0.348], [0.02, 0.352], [0.026, 0.385], [0.014, 0.408], [-0.022, 0.408], [-0.032, 0.39]]; slab(B, h, -0.016, 0.018, C.skin); slab(B, [[0.004, 0.35], [0.03, 0.352], [0.032, 0.4], [0.006, 0.408]], -0.019, 0.021, o.hair ?? C.brown);
  if (o.hat === 'shako') { slab(B, [[-0.028, 0.398], [0.024, 0.398], [0.03, 0.448], [-0.032, 0.448]], -0.02, 0.024, C.black); slab(B, rect(-0.036, 0.02, 0.395, 0.404), -0.022, 0.028, o.trim); }
  else if (o.hat === 'round') { slab(B, rect(-0.045, 0.045, 0.4, 0.41), -0.03, 0.034, o.hatCol ?? C.black); slab(B, rect(-0.024, 0.024, 0.41, 0.442), -0.018, 0.022, o.hatCol ?? C.black); }
  else { slab(B, o.hat === 'bi' ? [[-0.058, 0.4], [0.05, 0.4], [0.03, 0.43], [0, 0.45], [-0.03, 0.436]] : [[-0.052, 0.405], [0.044, 0.4], [0.05, 0.424], [0, 0.436], [-0.056, 0.426]], -0.022, 0.026, C.black); slab(B, rect(-0.04, 0.036, 0.4, 0.406), -0.024, 0.029, o.trim ?? C.grey); }
}
const arm = (B, a, b, c, col, cuff, z = 0.036) => { rod(B, a, b, 0.012, z, col); rod(B, b, c, 0.011, z, cuff); slab(B, rect(c[0] - 0.01, c[0] + 0.01, c[1] - 0.01, c[1] + 0.01), z - 0.01, z + 0.012, C.skin); };

function davel(B) {
  man(B, { coat: C.blue, tails: C.red, legs: C.white, socks: C.yellow, vest: C.white, hair: C.hair, hat: 'tri', trim: C.gold });
  arm(B, [0.0, 0.325], [-0.045, 0.27], [-0.085, 0.27], C.blue, C.red); rod(B, [-0.09, 0.25], [-0.094, 0.44], 0.005, 0.04, C.hair); rod(B, [-0.106, 0.272], [-0.072, 0.27], 0.006, 0.04, C.gold); rod(B, [0.02, 0.21], [0.105, 0.1], 0.006, 0.036, C.gold); arm(B, [0.02, 0.325], [0.045, 0.26], [0.03, 0.21], C.blue, C.red, 0.04);
  for (const x of [-0.03, 0.036]) slab(B, rect(x - 0.016, x + 0.016, 0.335, 0.35), -0.026, 0.036, C.red);
}
function soldier(B, shoulder, red) {
  man(B, { coat: C.blue, tails: red ? C.red : C.blue, legs: C.blue, socks: C.white, vest: C.light, hat: 'shako', trim: C.gold }); slab(B, rect(0.04, 0.066, 0.24, 0.33), -0.018, 0.024, C.wood); rod(B, [-0.032, 0.335], [0.036, 0.215], 0.006, 0.036, C.white);
  if (shoulder) { rod(B, [-0.062, 0.23], [0.098, 0.4], 0.007, 0.042, C.wood); rod(B, [0.04, 0.338], [0.115, 0.418], 0.004, 0.044, C.grey); arm(B, [0.004, 0.32], [-0.015, 0.26], [-0.052, 0.25], C.blue, C.red, 0.05); } else { rod(B, [-0.062, 0.01], [-0.054, 0.36], 0.007, 0.04, C.wood); rod(B, [-0.054, 0.33], [-0.05, 0.42], 0.003, 0.04, C.grey); arm(B, [0.004, 0.32], [-0.006, 0.25], [-0.054, 0.24], C.blue, C.red, 0.046); }
}
function cannon(B) {
  slab(B, [[-0.17, 0.27], [-0.158, 0.31], [0.1, 0.165], [0.085, 0.115]], -0.03, 0.03, C.green); slab(B, [[-0.18, 0.268], [-0.164, 0.318], [-0.152, 0.312], [-0.168, 0.262]], -0.035, 0.035, C.gold); slab(B, [[-0.02, 0.1], [0.06, 0.14], [0.2, 0.02], [0.17, 0.0]], -0.022, 0.022, C.green);
  for (const z of [-0.055, 0.045]) { const r = 0.108, at = (i, k = r) => [k * Math.cos((i * Math.PI) / 7), 0.112 + k * Math.sin((i * Math.PI) / 7)]; for (let i = 0; i < 14; i++) slab(B, [at(i, r - 0.016), at(i + 1, r - 0.016), at(i + 1), at(i)], z, z + 0.012, C.yellow); for (let i = 0; i < 7; i++) rod(B, [0, 0.112], at(i * 2, r - 0.01), 0.005, z + 0.006, C.yellow); slab(B, ring({ u: 0, y: 0.112 }, 0.022, 0.022, 7), z - 0.004, z + 0.018, C.gold); }
}
function usher(B) { // the usher of the Grand Council in the colours of the canton, white and green
  man(B, { coat: C.green, tails: C.white, legs: C.black, socks: C.white, vest: C.white, hat: 'bi', trim: C.green }); slab(B, [[0.0, 0.08], [0.066, 0.07], [0.046, 0.345], [0.006, 0.345]], -0.03, 0.038, C.green); slab(B, [[0.03, 0.075], [0.068, 0.07], [0.048, 0.345], [0.036, 0.345]], -0.034, 0.042, C.white); rod(B, [-0.07, 0], [-0.07, 0.46], 0.006, 0.04, C.wood); slab(B, ring({ u: -0.07, y: 0.47 }, 0.014, 0.014, 6), 0.028, 0.052, C.gold); arm(B, [-0.004, 0.32], [-0.03, 0.27], [-0.068, 0.28], C.green, C.white);
}
function deputy(B, i) {
  const coat = [C.black, C.brown, C.bottle, C.wine, C.grey, C.blue][i % 6]; man(B, { coat, legs: [C.black, C.straw, C.grey][i % 3], socks: C.white, vest: i % 2 ? C.white : C.yellow, hair: i % 3 ? C.brown : C.hair, hat: i % 4 === 3 ? 'round' : 'bi', trim: coat });
  if (i % 3 === 0) { arm(B, [0.0, 0.322], [0.006, 0.255], [-0.045, 0.265], coat, C.white); slab(B, rect(-0.075, -0.04, 0.25, 0.3), 0.034, 0.042, C.white); } else if (i % 3 === 1) { arm(B, [0.0, 0.322], [0.0, 0.25], [-0.045, 0.22], coat, C.white); rod(B, [-0.075, 0], [-0.046, 0.235], 0.004, 0.038, C.wood); } else arm(B, [0.0, 0.322], [0.03, 0.26], [0.012, 0.205], coat, C.white);
}
/** A couple in the costume of the canton, dancing: she with the straw hat with its knob, both turn about their middle. */
function couple(B, i) {
  const x = 0.052, seg = 8, spin = (u, p, col, n = seg) => revolve(B, u, 0, p, n, col);
  spin(x, [[0.066, 0.03], [0.05, 0.12], [0.022, 0.22]], [C.wine, C.blue, C.bottle][i % 3]); spin(x, [[0.068, 0.03], [0.067, 0.045]], C.red); slab(B, [[x - 0.03, 0.06], [x + 0.03, 0.06], [x + 0.014, 0.215], [x - 0.014, 0.215]], 0.034, 0.05, C.apron); spin(x, [[0.024, 0.21], [0.032, 0.285], [0.016, 0.32]], C.black); spin(x, [[0.03, 0.29], [0.022, 0.318], [0.01, 0.326]], C.white);
  spin(x, [[0.008, 0.32], [0.026, 0.345], [0.024, 0.372], [0.004, 0.385]], C.skin); spin(x, [[0.052, 0.366], [0.024, 0.386], [0.007, 0.392], [0.012, 0.404], [0.002, 0.412]], C.straw);
  const m = -x; for (const z of [-0.018, 0.018]) { box(B, I, m - 0.014, m + 0.014, 0.0, 0.03, z - 0.014, z + 0.02, C.black, 'fblrt'); box(B, I, m - 0.012, m + 0.012, 0.03, 0.12, z - 0.012, z + 0.012, C.white, 'fblr'); box(B, I, m - 0.017, m + 0.017, 0.11, 0.225, z - 0.017, z + 0.017, C.brown, 'fblr'); }
  spin(m, [[0.03, 0.215], [0.038, 0.31], [0.018, 0.34]], i % 2 ? C.red : C.bottle); spin(m, [[0.012, 0.335], [0.027, 0.36], [0.024, 0.395], [0.004, 0.4]], C.skin); spin(m, [[0.05, 0.394], [0.05, 0.4], [0.026, 0.402], [0.024, 0.43], [0.002, 0.434]], C.black);
  for (const z of [-0.034, 0.034]) { box(B, I, m + 0.01, 0, 0.285, 0.305, z - 0.009, z + 0.009, C.white, 'fbtd'); box(B, I, 0, x - 0.01, 0.28, 0.298, z - 0.009, z + 0.009, C.white, 'fbtd'); }
}
/** The watchman of the cathedral in his tower: he opens and closes the show. */
function watchman(B) {
  revolve(B, 0, 0, [[0.05, 0], [0.042, 0.12], [0.02, 0.17]], 8, C.red); slab(B, rect(-0.02, 0.02, 0.02, 0.15), 0.03, 0.048, C.yellow); revolve(B, 0, 0, [[0.01, 0.165], [0.026, 0.19], [0.022, 0.215], [0.004, 0.226]], 8, C.skin); revolve(B, 0, 0, [[0.048, 0.212], [0.022, 0.22], [0.018, 0.25], [0.002, 0.254]], 8, C.black);
  rod(B, [0.04, 0.13], [0.075, 0.1], 0.008, 0.02, C.red); box(B, I, 0.066, 0.09, 0.05, 0.09, 0.008, 0.032, C.yellow, 'fblrt');
}
/** Hand of the dial, pointing up from its axis. */
const hand = (B, l, w, z) => slab(B, [[0, -0.06], [w, l * 0.3], [0, l], [-w, l * 0.3]], z, z + 0.008, C.gold);

/** The three scenes: figures in their order and their place in the row (m behind the first). */
const row = (n, d, fn) => Array.from({ length: n }, (_, i) => ({ at: i * d, build: (B) => fn(B, i) }));
export const SCENES = [
  { name: 'davel', figures: [{ at: 0, build: davel }, ...[[0.4, 1, 0], [0.58, 1, 0], [0.96, 0, 1], [1.14, 0, 1], [1.95, 1, 0], [2.13, 1, 0]].map(([at, s, r]) => ({ at, build: (B) => soldier(B, !!s, !!r) })), { at: 1.5, build: cannon }] },
  { name: 'grand-conseil', figures: [{ at: 0, build: usher }, ...row(8, 0.25, deputy).map((f) => ({ ...f, at: f.at + 0.36 }))] },
  { name: 'danse', turning: true, figures: row(6, 0.42, couple) },
];
/** All that moves, each piece in its own coordinates: → [{ kind, scene, at, pos, nrm, col }]. The first three (watchman, hour hand, minute hand) are always seen. */
export function movingPieces() {
  const make = (kind, build, more = {}) => { const B = new Builder(); B.F = I; B.use('paint'); build(B); const p = B.parts.paint; return { kind, ...more, pos: new Float32Array(p.pos), nrm: new Float32Array(p.nrm), col: new Float32Array(p.col) }; };
  return [make('watchman', watchman), make('hour', (B) => hand(B, 0.2, 0.03, 0)), make('minute', (B) => { hand(B, 0.31, 0.024, 0.014); slab(B, ring({ u: 0, y: 0 }, 0.026, 0.026, 8), 0.02, 0.03, C.gold); }),
    ...SCENES.flatMap((s, scene) => s.figures.map((f) => make(s.turning ? 'couple' : 'figure', f.build, { scene, at: f.at })))];
}
