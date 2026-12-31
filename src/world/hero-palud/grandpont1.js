// Rue du Grand-Pont 1: the low shop on the Grand-Pont and the start of the Passerelle du Grand-Pont beside it (w20, report 156 "wall issue"). Owner: hero-palud.
// The surveyed house (block 974) has its north wall right across the walkway, a roof over it and no wall to the shop. In the laser points of 2025 the walkway leaves the pavement level with it
// and runs in the open between the shop's wall (4.4 m in) and a low parapet, under the edges of two thin roofs. Those pieces of the house are cut out of the mesh and of its collider
// (pipeline/buildings/deck_cuts.mjs SPACES, collider_patches.json), this module draws what stands there: glazed fronts to the street and to the walkway, thin eaves on a post, the canopy
// over the parapet with its struts, the parapet, and the sign of the metro. The raised roof stays as surveyed, the railing on the parapet is the bridge's (roads).
// Measured (laser 2025): lines, eaves 495.32 to 495.68, roof and walkway levels. From street photos: bronze posts, panes with a band of perforated shutters over them, metal edge with joints,
// colours, corner posts and sign. ASSUMED: how many panes there are, where the door is, everything behind the glass. Frame: u along the walkway from the street, c out towards the Flon.
import { box, makeFrame, rgb, subFrame, hash } from './geom.js';
import { edge, runLength, spin, rectRing } from './fronts.js';
import { room } from './etraz.js';
import earcut from 'earcut';

export const GP = {
  house: 974, o: [-187.37, -671.72], t: [-0.9103, 0.4139],
  wall: -4.42, end: 14.85, street: [[-3.0, -22.7], [0.047, -4.42]], corner: [[-2.46, -25.02], [-3.05, -22.7]],
  soffit: 495.32, eave: 495.68, top: 495.74, glass: 494.45, band: [494.6, 495.2], floor: 492.47,
  // the thin roof, outer edge from the walkway round the street front to its south end, then back under the raised roof
  eaves: [[13.69, -2.26], [-1.89, -2.53], [-5.34, -25.63], [-5.27, -26.26], [0.1, -27.2], [0.95, -24.97], [-2.4, -24.94], [-2.97, -22.68], [0.14, -4.46], [14.2, -4.6]], outer: 5,
  post: [-4.55, -23.65], canopy: { u: [-0.15, 13.55], c: [-0.85, 0.1], y: [495.38, 495.68], ends: [[-0.15, 0.55], [13.25, 13.55]], struts: [2.1, 5.4, 8.7, 12.2] },
  parapet: { u: [0.35, 13.7], c: [-0.2, 0.02], h: 0.55 }, posts: [0.3, 13.4], sign: { u: 0.08, c: -0.04, y: [495.0, 496.0], w: 0.66 },
};
/** Level of the walkway over u */
export const deckAt = (u) => 492.45 + 0.0335 * Math.min(14, Math.max(0, u));
export const gpFrame = () => makeFrame(GP.o, GP.t, [-GP.t[1], GP.t[0]]);
/** No shop of the common kind on the two fronts, nor in the walkway */
export const gpHide = () => {
  const F = gpFrame(), Q = edge(F, GP.street), L = runLength(GP.street);
  return [rectRing(F, [-0.6, GP.end, -4.0, 0.6]), rectRing(Q, [-2.6, L + 0.2, -0.7, 0.8])].map((ring) => ({ ring, details: true, noShops: true }));
};
export const gpAt = () => { const p = gpFrame()(6, 0, -12); return [[p[0], p[2]]]; };
export function gpColliders() {
  const F = gpFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, rect = (a, b, c, d) => [at(a, c), at(b, c), at(b, d), at(a, d)], P = GP.parapet, n = 6, w = (P.u[1] - P.u[0]) / n;
  return {
    decks: [],
    solids: [{ ring: rect(-0.05, GP.end, GP.wall - 0.4, GP.wall), y0: 491.2, y1: GP.top, kind: 'building' },
      ...Array.from({ length: n }, (_, i) => { const u = P.u[0] + i * w; return { ring: rect(u, u + w, ...P.c), y0: deckAt(u) - 0.7, y1: deckAt(u + w) + P.h, kind: 'wall' }; })],
    circles: [{ p: at(GP.sign.u, GP.sign.c), r: 0.1, y0: 492, y1: GP.sign.y[1] }, { p: at(...GP.post), r: 0.12, y0: 492, y1: GP.soffit }],
  };
}

const K = {
  bronze: rgb('#5d534a'), bronzeD: rgb('#453d36'), bronzeL: rgb('#766a5e'), band: rgb('#b7b09f'), bandD: rgb('#8b8475'), metal: rgb('#aaa89f'), joint: rgb('#77756d'), soffit: rgb('#3a3c41'), roof: rgb('#8b8a84'),
  rust: rgb('#7c3a2a'), ochre: rgb('#9a5a2c'), dark: rgb('#2a2d32'), blue: rgb('#3b4656'), conc: rgb('#a3a198'), concD: rgb('#86847c'), white: rgb('#e9e8e3'), red: rgb('#c8102e'), sign: rgb('#4a5163'), ink: rgb('#c9ccd4'),
  tint: rgb('#a92c2c'), steel: rgb('#8f9498'), bare: rgb('#d9d6cf'), hair: rgb('#efece6'),
};
const PANE = [rgb('#20272b'), rgb('#2a3236'), rgb('#191f23')], WEAR = ['#c23a22', '#1f3f6d', '#20242a', '#d8d6cf', '#2f6f86', '#e08a1e', '#54606a', '#7a1f33'].map((c) => rgb(c));
const face = (B, F, u0, u1, y0, y1, c, col) => box(B, F, u0, u1, y0, y1, c, c, col, 'f');

export function buildGrandpont1(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', F = gpFrame(), ctx = { B, F, near, plain: -1 }; B.F = F; B.use('paint'); B.pat = -1;
  street(ctx); walkway(ctx); roofs(ctx); parapet(ctx); if (near) metro(ctx);
  B.F = F; B.pat = 0;
}

/** One bay between two posts: sill, pane with what stands behind it, transom, the band of perforated shutters, the strip up to the eaves. s: { a, b, sill, low, deep, seed, tint, door } */
function bay({ B, near }, Q, s) {
  const { a, b, sill, low, deep, seed } = s, [y0, y1] = GP.band, g = -0.1; B.F = Q; B.pat = -1;
  if (near) { room(B, Q, a, b, sill, GP.glass, g - 0.02, deep, seed, s.tint ?? K.tint); goods(B, Q, s, g - 0.02); B.use('pane'); face(B, Q, a, b, sill, GP.glass, g, PANE[seed % 3]); } else { B.use('glass'); face(B, Q, a, b, sill, GP.glass, g, PANE[seed % 3]); }
  B.use('paint'); box(B, Q, a, b, low, sill, g, 0.02, K.bronzeD, near ? 'ft' : 'f'); box(B, Q, a, b, GP.glass, y0, g, 0.02, K.bronze, near ? 'fd' : 'f'); face(B, Q, a, b, y0, y1, -0.03, K.band); box(B, Q, a, b, y1, GP.top, -0.05, 0.02, K.bronze, 'f');
  if (near) for (let y = y0 + 0.05; y < y1 - 0.02; y += 0.075) face(B, Q, a + 0.04, b - 0.04, y, y + 0.022, -0.026, K.bandD);
  if (s.door && near) { // two leaves that slide
    const m = (a + b) / 2; for (const u of [a + 0.03, m - 0.04, m, b - 0.07]) box(B, Q, u, u + 0.04, sill, GP.glass, g, g + 0.05, K.bronzeL, 'flr');
    for (const y of [sill, GP.glass - 0.09]) box(B, Q, a, b, y, y + 0.08, g, g + 0.05, K.bronzeL, 'ft'); for (const u of [m - 0.13, m + 0.1]) box(B, Q, u, u + 0.03, sill + 0.8, sill + 1.5, g + 0.05, g + 0.1, K.steel, 'flrt');
  }
}
const post = ({ B, near }, Q, u0, u1, low) => { B.F = Q; B.use('paint'); box(B, Q, u0, u1, low, GP.top, -0.16, 0.05, K.bronze, near ? 'flr' : 'f'); };

/** A rail of clothes or a figure in the window */
function goods(B, Q, { a, b, sill, deep, seed, door, shallow }, c) {
  if (door || deep < 0.8) return; B.use('paint');
  const m = (a + b) / 2, z = c - Math.min(deep * 0.45, 1.1);
  if (seed % 3 === 1 && !shallow) { // a rail with twelve pieces
    box(B, Q, a + 0.2, b - 0.2, sill + 1.42, sill + 1.45, z - 0.015, z + 0.015, K.steel, 'fbtd'); for (const u of [a + 0.22, b - 0.25]) box(B, Q, u, u + 0.03, sill, sill + 1.42, z - 0.015, z + 0.015, K.steel, 'flr');
    for (let i = 0; i < 12; i++) { const u = a + 0.3 + ((b - a - 0.6) * i) / 12, h = hash(seed * 31 + i, 5); box(B, Q, u, u + 0.075, sill + 0.55 + h * 0.2, sill + 1.38, z - 0.2, z + 0.2, WEAR[Math.floor(h * 97) % WEAR.length], 'flr'); }
    return;
  }
  for (const [k, u] of (seed % 3 === 0 ? [m - 0.35, m + 0.35] : [m]).entries()) figure(B, Q, u, sill, z, WEAR[(seed * 3 + k) % WEAR.length], WEAR[(seed * 5 + 2 * k + 1) % WEAR.length]);
}
function figure(B, Q, u, y, c, top, legs) {
  const part = (u0, u1, y0, y1, d, col) => box(B, Q, u + u0, u + u1, y + y0, y + y1, c - d, c + d, col, 'flrt');
  part(-0.24, 0.24, 0, 0.1, 0.2, K.bare); part(-0.15, -0.015, 0.1, 0.92, 0.07, legs); part(0.015, 0.15, 0.1, 0.92, 0.07, legs); part(-0.19, 0.19, 0.9, 1.46, 0.1, top); part(-0.27, -0.195, 0.85, 1.42, 0.055, top); part(0.195, 0.27, 0.85, 1.42, 0.055, top);
  part(-0.045, 0.045, 1.46, 1.54, 0.04, K.hair); part(-0.08, 0.08, 1.54, 1.78, 0.09, K.hair);
}

/** The front to the Grand-Pont: nine bays, the door in the middle one, a broad post at the corner of the walkway */
function street(ctx) {
  const { B, F } = ctx, Q = edge(F, GP.street), L = runLength(GP.street), n = 9, u0 = 0.3, w = (L - 0.65 - u0) / n, low = 492.2;
  for (let i = 0; i < n; i++) { const door = i === 4; bay(ctx, Q, { a: u0 + i * w + 0.08, b: u0 + (i + 1) * w - 0.08, sill: door ? GP.floor + 0.02 : GP.floor + 0.12, low, deep: 3, seed: 201 + i, door }); if (i) post(ctx, Q, u0 + i * w - 0.08, u0 + i * w + 0.08, low); }
  post(ctx, Q, 0, u0 + 0.08, low); post(ctx, Q, L - 0.65 - 0.08, L + 0.05, low);
  const S = edge(F, GP.corner), l = runLength(GP.corner); B.F = S; B.use('paint'); box(B, S, 0, l, low, GP.top, 0, 0.05, K.bronze, 'flr'); if (ctx.near) for (let u = 0.6; u < l; u += 0.6) face(B, S, u - 0.01, u + 0.01, low, GP.soffit, 0.054, K.bronzeD);
}

/** The front to the walkway: shop windows, then the optician's door and windows and a closed panel */
function walkway(ctx) {
  const { B, F, near } = ctx, W = subFrame(F, 0, GP.wall, 1, 0), low = 492.1, list = [];
  for (let i = 0; i < 4; i++) list.push({ a: 0.65 + i * 1.9, b: 2.55 + i * 1.9, sill: 0.3 });
  list.push({ a: 8.65, b: 9.75, sill: 0.02, door: true, tint: K.white }, ...[0, 1, 2].map((i) => ({ a: 9.75 + 1.3 * i, b: 11.05 + 1.3 * i, sill: 0.45, tint: K.white })));
  for (const [i, s] of list.entries()) { bay(ctx, W, { ...s, a: s.a + 0.06, b: s.b - 0.06, sill: deckAt((s.a + s.b) / 2) + s.sill, low, deep: s.a < 8 ? 1.0 : 1.4, seed: 220 + i, shallow: true }); post(ctx, W, s.a - 0.06, s.a + 0.06, low); }
  for (const [a, b] of [[0.05, 0.71], [8.19, 8.71], [13.59, GP.end]]) post(ctx, W, a, b, low);
  if (near) { B.F = W; B.use('paint'); for (const u of [14.05, 14.45]) face(B, W, u - 0.01, u + 0.01, low, GP.soffit, 0.054, K.bronzeD); }
}

/** Thin eaves round both fronts, the raised roof goes on over them; the canopy over the parapet, its cross pieces and struts; the post at the south end */
function roofs({ B, F, near }) {
  const E = GP.eaves, flat = E.flat(), I = earcut(flat), V = (i, y) => F(E[i][0], y, E[i][1]), { soffit: y0, eave: y1 } = GP; B.F = F; B.use('paint'); B.pat = -1;
  for (let i = 0; i < I.length; i += 3) for (const [y, col, up] of [[y0, K.soffit, -1], [y1, K.roof, 1]]) B.otri(V(I[i], y), V(I[i + 1], y), V(I[i + 2], y), col, [0, up, 0]);
  for (let i = 0; i + 1 < GP.outer; i++) {
    const [p, q] = [E[i], E[i + 1]], Q = edge(F, [q, p]), l = runLength([p, q]); B.F = Q; box(B, Q, 0, l, y0 - 0.03, y1 + 0.03, -0.04, 0, K.metal, near ? 'fbtd' : 'f');
    if (near) { for (let u = 0.6; u < l - 0.1; u += 0.6) face(B, Q, u - 0.008, u + 0.008, y0 - 0.03, y1 - 0.02, 0.003, K.joint); box(B, Q, 0, l, y1 - 0.02, y1 + 0.03, 0, 0.025, K.metal, 'ftd'); }
  }
  B.F = F; const C = GP.canopy, [a, b] = C.u, [c0, c1] = C.c, [z0, z1] = C.y;
  box(B, F, a, b, z0, z1, c0, c1, K.blue, near ? 'blrd' : 'bd', K.roof); face(B, F, a, b, z0, z1, c1, K.rust); box(B, F, a, b, z1, z1, c0, c1, K.roof, 't');
  for (const [p, q] of C.ends) box(B, F, p, q, z0, z1, -2.5, c0, K.blue, near ? 'lrtd' : 'ld', K.blue); if (near) for (const u of C.struts) box(B, F, u - 0.05, u + 0.05, z0 + 0.06, z1 - 0.06, -2.5, c0, K.dark, 'lrtd');
  const G = { B, near, plain: -1 }; for (const u of GP.posts) spin(G, F, u, -0.1, [[0.075, deckAt(u)], [0.075, z0]], K.dark, near ? 10 : 5); spin(G, F, ...GP.post, [[0.07, 492.2], [0.07, y0]], K.dark, near ? 10 : 5);
}

/** The low concrete parapet between walkway and Flon; its top follows the walkway */
function parapet({ B, F, near }) {
  const { u: [a, b], c: [c0, c1], h } = GP.parapet, n = near ? 6 : 1; B.F = F; B.use('stone'); B.pat = 0;
  const q = (p, r, s, t, col, w) => B.oquad(F(...p), F(...r), F(...s), F(...t), col, F.dir(...w));
  for (let i = 0; i < n; i++) {
    const u0 = a + ((b - a) * i) / n, u1 = a + ((b - a) * (i + 1)) / n, d0 = deckAt(u0), d1 = deckAt(u1), e = near && i ? 0.006 : 0;
    for (const [c, w] of [[c0, -1], [c1, 1]]) q([u0 + e, d0 - 0.7, c], [u1, d1 - 0.7, c], [u1, d1 + h, c], [u0 + e, d0 + h, c], K.conc, [0, 0, w]);
    q([u0, d0 + h, c0 - 0.02], [u1, d1 + h, c0 - 0.02], [u1, d1 + h, c1 + 0.02], [u0, d0 + h, c1 + 0.02], K.conc, [0, 1, 0]); if (near) for (const [c, w] of [[c0 - 0.02, -1], [c1 + 0.02, 1]]) q([u0, d0 + h - 0.07, c], [u1, d1 + h - 0.07, c], [u1, d1 + h, c], [u0, d0 + h, c], K.concD, [0, 0, w]);
  }
  for (const [u, w] of [[a, -1], [b, 1]]) { const d = deckAt(u); q([u, d - 0.7, c0], [u, d - 0.7, c1], [u, d + h, c1], [u, d + h, c0], K.conc, [w, 0, 0]); } B.use('paint'); B.pat = -1;
}

/** Flat iron at the corner with the sign of the metro, out over the pavement: red disc on white, the way to the station on grey */
function metro({ B, F }) {
  const { u, c, y: [y0, y1], w } = GP.sign; B.F = F; B.use('paint'); B.pat = -1;
  box(B, F, u - 0.05, u + 0.05, 492.3, y1, c - 0.015, c + 0.015, K.rust, 'fblrt'); box(B, F, u - 0.05, u + 0.52, 494.95, 495.09, c - 0.045, c - 0.015, K.ochre, 'fblrtd');
  const a = u - 0.06 - w, b = u - 0.06, m = y0 + 0.34, r = 0.19, cx = (a + b) / 2 - 0.02, cy = (m + y1) / 2 + 0.05; box(B, F, a, b, y0, y1, c - 0.03, c + 0.03, K.white, 'fblrtd');
  for (const [d, s] of [[c + 0.031, 1], [c - 0.031, -1]]) { // both faces read from left to right
    const X = (v) => cx + s * v, q = (p, t, e, g, col, o) => B.oquad(F(p, t, d + s * o), F(e, t, d + s * o), F(e, g, d + s * o), F(p, g, d + s * o), col, F.dir(0, 0, s)); q(a, y0, b, m, K.sign, 0.001);
    for (let i = 0; i < 20; i++) { const g = (k) => (Math.PI * 2 * k) / 20; B.otri(F(X(0), cy, d + s * 0.002), F(X(r * Math.cos(g(i))), cy + r * Math.sin(g(i)), d + s * 0.002), F(X(r * Math.cos(g(i + 1))), cy + r * Math.sin(g(i + 1)), d + s * 0.002), K.red, F.dir(0, 0, s)); }
    for (const [x0, z0, x1, z1] of [[-0.62, -0.22, -0.1, 0.42], [-0.3, -0.5, 0.34, 0.42], [0.12, -0.5, 0.64, 0.2]]) { const l = Math.hypot(x1 - x0, z1 - z0), e = 0.12 * r, nx = (-(z1 - z0) / l) * e, ny = ((x1 - x0) / l) * e, p = (x, z, k) => F(X(x * r + k * nx), cy + z * r + k * ny, d + s * 0.004); B.oquad(p(x0, z0, -1), p(x1, z1, -1), p(x1, z1, 1), p(x0, z0, 1), K.white, F.dir(0, 0, s)); }
    for (let i = 0; i < 4; i++) q(X(-0.2), y0 + 0.05 + i * 0.065, X(0.02 + 0.2 * hash(i, 9)), y0 + 0.075 + i * 0.065, K.ink, 0.003);
  }
}
