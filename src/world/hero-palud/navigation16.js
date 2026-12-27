// Place de la Navigation 16-18 and the low shops beside it (w19, report 134). Owner: hero-palud. Replaces the surveyed house whole (two more houses share its number and stay) and the front of the shops.
// Laser 2025: edge of the balconies (origin and T of the frame), slabs 382.0 / 385.1 / 388.1 / 391.1, terrace 394.1, glass canopy 396.4-397.2, roofs 397.1 and 400.2, dark band over the shops 379.0-379.5,
// flat roof of the shops 379.4, terrace wall of the tea-room 377.0. Free photos of 2023 along the avenue: slabs, rails, dark windows, smooth first floor, band with pale letters, estate agents' windows, rubble wall.
// ASSUMED: rhythm of the windows behind the balconies, the walls to the court, the rooms behind the glass, how far the stone goes on the west side. Letters: pipeline/signs (places.json).
// Frame: u along the edge of the balconies on the avenue from the corner to the east, y up, c outward (to the lake).
import { box, makeFrame, rgb, hash, mix, wallWithHoles, rectOutline } from './geom.js';
import { room } from './etraz.js';
import { edge, runLength, strips, DETAIL } from './fronts.js';

const T = [0.822, 0.5695];
export const NV = {
  o: [-685.9, 716.9], t: T, n: [-T[1], T[0]], ground: 375.5, W: 24.9, skew: 0.0868, stone: -13.4, north: -27.3,
  slabs: [382.0, 385.1, 388.1, 391.1, 394.1], thick: 0.45, rail: 1.0, canopy: [396.45, 397.2], roof: 397.15, upper: 400.2, wall: -1.75, side: 1.85,
  band: { y: [378.95, 379.5], u: [-1, 25.3], c: 1.6, back: -1.75 }, shop: { c: -0.1, u: [2.1, 25.3], step: [20.6, 1.05] },
  low: { u: [25.3, 41.5], c: 2.15, y: [378.75, 379.5], glass: 1.55 },
  terrace: { u: [2.0, 10.1], c: 3.7, top: 377.0, w: 0.32, gate: [8.2, 9.4] },
};
export const nvFrame = () => makeFrame(NV.o, NV.t, NV.n);
/** u of the west edge of the balconies at depth c. */
export const nvWest = (c) => c * NV.skew;
const FOOT = [[-668.6, 691.4], [-679.4, 710.7], [-681.2, 711.9], [-683.6, 716.9], [-683, 717.9], [-683.6, 718.9], [-671.2, 727.9], [-668.1, 730.1], [-666.1, 731.6], [-664.9, 731.2], [-666.8, 727.9], [-665, 724.8], [-664.9, 722.6], [-660.6, 715.3], [-662.6, 711.8], [-661.4, 709.6], [-659.3, 709.1], [-655, 699], [-657.3, 697.7]];
const UPPER = [[-678.9, 715.8], [-667.7, 723.4], [-665.6, 722.9], [-663, 717.5], [-666.6, 713.6], [-657.3, 697.7], [-665.6, 693.1]];
const loc = (F, [x, z]) => { const p = F.inv([x, 0, z]); return [p[0], p[2]]; };
/** Ring of the whole surveyed house, 0.25 m wider: its walls and roofs go. */
const ring = () => { const P = FOOT, m = [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length]; return P.flatMap(([x, z]) => { const l = Math.hypot(x - m[0], z - m[1]); return [x + ((x - m[0]) / l) * 0.3, z + ((z - m[1]) / l) * 0.3]; }); };
const LOWRUN = [[[-666.3, 733.1], [-653.1, 742.4]]];
export const nvHide = () => { const F = nvFrame(); return [ring(), ...strips(F, LOWRUN.map(([a, b]) => [loc(F, a), loc(F, b)]), 0.6, 0.35)]; };
export const nvDetails = () => { const F = nvFrame(); return strips(F, LOWRUN.map(([a, b]) => [loc(F, a), loc(F, b)]), DETAIL, 1.2); };
/** Terrace wall of the tea-room: pieces [u0, u1, c0, c1, rubble]. */
export const nvTerraceWall = () => { const { u: [a, b], c, w, gate } = NV.terrace; return [[a, 5.9, c - w, c, false], [5.9, gate[0], c - w, c, true], [gate[1], b, c - w, c, true], [a, a + w, 0.15, c - w, false], [b - w, b, 1.7, c - w, true]]; };
export const nvColliders = () => { const F = nvFrame(); return { decks: [], solids: [[NV.shop.step[0], NV.shop.u[1], -0.4, NV.shop.step[1] + 0.05, NV.band.y[1]], ...nvTerraceWall().map(([a, b, c, d]) => [a, b, c, d, NV.terrace.top])].map(([a, b, c, d, y1]) => ({ ring: [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => { const p = F(u, 0, v); return [p[0], p[2]]; }), y0: NV.ground - 0.5, y1 })) }; };

const K = {
  slab: rgb('#b3aea4'), under: rgb('#8f8b83'), stone: rgb('#a39a8d'), stoneB: rgb('#978e81'), pale: rgb('#a59f94'), dark: rgb('#2c2e31'), panel: rgb('#3d4044'), metal: rgb('#9aa0a4'), frame: rgb('#202327'), glass: rgb('#26313b'), glassD: rgb('#14181d'), blind: rgb('#b9b9b2'), rail: rgb('#7b8d97'),
  band: rgb('#33302e'), bandD: rgb('#201e1d'), roof: rgb('#8d8a82'), edge: rgb('#c4c4be'), canopy: rgb('#8fa6b0'), rubble: rgb('#8c8172'), cap: rgb('#a8a196'), paper: rgb('#eceae3'), photo: [rgb('#6f8ba0'), rgb('#8a9a6c'), rgb('#b09a7c')], red: rgb('#b3202a'), white: rgb('#e6e6e2'), tint: rgb('#8a5a35'), floor: rgb('#7d766c'), yellow: rgb('#ffcc00'),
};
const st = (B, p = -1) => { B.use('stone'); B.pat = p; }, pt = (B) => { B.use('paint'); B.pat = 0; }, gl = (B) => { B.use('glass'); B.pat = B.near ? 3 : 0; };
/** Flat polygon at height y, cut in triangles, seen from above or from below. */
function sheet(B, F, P, y, col, up = true) {
  const H = (u, v) => F(u, y, v); const tris = []; const Q = { tri: (a, b, c) => tris.push([a, b, c]), get pat() { return 0; }, set pat(v) {} };
  wallWithHoles(Q, H, 0, 0, 0, 0, 0, [], col, { depth: 0, outline: P }); for (const [a, b, c] of tris) B.otri(a, b, c, col, [0, up ? 1 : -1, 0]);
}

/** Outline of the slabs, and of the walls behind them. */
export const nvPlan = () => {
  const F = nvFrame(), w = nvWest, N = NV.north, c = NV.wall, s = NV.side, back = FOOT.slice(9).map((p) => loc(F, p));
  const slab = [[w(0), 0], [NV.W, 0], [24.1, -5.5], [22, -5.5], [22, c - 0.5], [w(c) + s + 0.3, c - 0.5], [w(N) + s + 0.3, N], [w(N), N]];
  const walls = [[w(c) + s, c], [NV.W - 0.15, c], [24, -5.6], ...back.slice(2), loc(F, FOOT[0])];
  return { slab, walls };
};
const runs = (P) => P.map((p, i) => [p, P[(i + 1) % P.length]]);

/** Balcony slab and rail along the west edge from c0 and along the avenue. */
function balcony(B, F, k, near) {
  const y = NV.slabs[k], P = nvPlan().slab, w = nvWest, from = NV.stone, E = [[[w(from), from], [w(0), 0]], [[w(0), 0], [NV.W, 0]], [[NV.W, 0], [24.1, -5.5]]];
  st(B); sheet(B, F, P, y, k === 4 ? K.roof : K.slab); sheet(B, F, P, y - NV.thick, K.under, false);
  for (const r of [[[w(NV.north), NV.north], [w(0), 0]], E[1], E[2]]) { const Q = edge(F, r), L = runLength(r); B.F = Q; st(B); box(B, Q, 0, L, y - NV.thick, y + 0.05, 0, 0, K.slab, 'f'); if (near) box(B, Q, 0, L, y - NV.thick, y - NV.thick + 0.04, 0, 0.02, K.under, 'ftd'); }
  for (const r of k === 4 ? [[[w(NV.north), NV.north], [w(0), 0]], E[1], E[2]] : E.slice(0, 2)) rail(B, edge(F, r), runLength(r), y + 0.05, near);
}
/** Rail: posts, a hand rail and a bar in metal, panes under them. */
function rail(B, Q, L, y, near) {
  B.F = Q; const c = -0.1, h = NV.rail, both = (y0, y1, col) => { box(B, Q, 0, L, y0, y1, c - 0.02, c + 0.02, col, 'fbt'); };
  pt(B); both(y + h - 0.05, y + h, K.metal); if (!near) { both(y + 0.08, y + h - 0.25, K.rail); return; }
  both(y + h - 0.2, y + h - 0.17, K.metal); both(y + 0.06, y + 0.1, K.metal); B.use('pane'); B.pat = -1; box(B, Q, 0, L, y + 0.1, y + h - 0.22, c, c, K.rail, 'f');
  pt(B); const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) { const u = Math.min(L - 0.03, Math.max(0.03, (L * i) / n)); box(B, Q, u - 0.02, u + 0.02, y, y + h, c - 0.02, c + 0.02, K.metal, 'fblr'); }
}
/** Dark front behind a balcony: groups of tall windows between narrow panels, a blind here and there. */
function glazing(B, Q, L, y0, y1, near, seed) {
  const n = Math.max(1, Math.round(L / 3.8)), w = L / n; B.F = Q; pt(B); box(B, Q, 0, L, y0, y1, 0, 0, K.dark, 'f');
  for (let i = 0; i < n; i++) {
    const a = i * w + 0.28, b = (i + 1) * w - 0.28, m = hash(seed, i), k = m < 0.5 ? 3 : 2; st(B); box(B, Q, i * w, i * w + 0.24, y0, y1, 0, 0.05, m < 0.35 ? K.pale : K.panel, near ? 'flr' : 'f');
    gl(B); box(B, Q, a, b, y0 + 0.08, y1 - 0.3, 0.02, 0.02, mix(K.glass, K.glassD, m), 'f'); if (m > 0.66) { pt(B); const t = y1 - 0.3, d = (m > 0.84 ? 1.6 : 0.8); box(B, Q, a, a + ((b - a) * Math.ceil(k / 2)) / k, t - d, t, 0.03, 0.05, K.blind, near ? 'fd' : 'f'); }
    if (!near) continue; pt(B); for (let j = 0; j <= k; j++) { const u = a + ((b - a) * j) / k; box(B, Q, Math.max(a, u - 0.035), Math.min(b, u + 0.035), y0 + 0.05, y1 - 0.28, 0, 0.08, K.frame, 'flr'); } for (const y of [y0 + 0.05, y1 - 0.34]) box(B, Q, a, b, y, y + 0.07, 0, 0.08, K.frame, 'ftd');
  }
}
/** Stone wall with square windows in rows: { y0, y1, w, step }. */
function masonry(B, Q, L, y0, y1, rows, col, near, seed) {
  B.F = Q; const H = []; for (const [j, r] of rows.entries()) { const n = Math.max(0, Math.floor((L - 0.6) / r.step)), m = (L - (n - 1) * r.step) / 2; for (let i = 0; i < n; i++) H.push([m + i * r.step, r, hash(seed + j, i)]); }
  st(B); if (near) wallWithHoles(B, Q, 0, L, y0, y1, 0, H.map(([u, r]) => rectOutline(u - r.w / 2, u + r.w / 2, r.y0, r.y1)), col, { depth: 0.2, revealCol: K.stoneB }); else box(B, Q, 0, L, y0, y1, 0, 0, col, 'f');
  for (const [u, r, h] of H) { const d = near ? -0.19 : 0.02; gl(B); box(B, Q, u - r.w / 2, u + r.w / 2, r.y0, r.y1, d, d, mix(K.glass, K.glassD, h), 'f'); if (near) { pt(B); box(B, Q, u - 0.03, u + 0.03, r.y0, r.y1, d, d + 0.05, K.frame, 'flr'); for (const x of [u - r.w / 2, u + r.w / 2 - 0.06]) box(B, Q, x, x + 0.06, r.y0, r.y1, d, d + 0.05, K.frame, 'f'); } }
}

function house(B, near) {
  const F = nvFrame(), { walls } = nvPlan(), S = NV.slabs, w = nvWest, [south, east, ...rest] = runs(walls), west = rest.pop(), base = NV.ground, top = S[4] - NV.thick, s0 = S[0] - NV.thick;
  // behind the balconies: four storeys of dark windows to the avenue and on the south half of the west side
  const cut = NV.stone, wx = (c) => w(c) + NV.side, W1 = [[wx(cut), cut], south[0]], W0 = [west[0], [wx(cut), cut]], N0 = [west[0], [wx(NV.north) + 0.01, NV.north]];
  for (let k = 0; k < 4; k++) { const y0 = S[k], y1 = S[k + 1] - NV.thick; glazing(B, edge(F, south), runLength(south), y0, y1, near, 7 + k * 3); glazing(B, edge(F, W1), runLength(W1), y0, y1, near, 31 + k * 3); }
  for (let k = 0; k < 5; k++) balcony(B, F, k, near);
  // north half of the west side: pale stone flush with the edge of the slabs, a deep loggia and two windows on every floor
  { const r = [[w(NV.north), NV.north], [w(cut), cut]], Q = edge(F, r), L = runLength(r), d = 1.5; B.F = Q;
    for (let k = 0; k < 4; k++) { const y0 = S[k] + 0.05, y1 = S[k + 1] - NV.thick, [a, b] = [L - 5.6, L - 1.2], wins = [2.1, 5.2].map((u) => rectOutline(u - 0.75, u + 0.75, y0 + 0.75, y1 - 0.3)); st(B);
      wallWithHoles(B, Q, 0, L, y0, y1, 0, near ? [...wins, rectOutline(a, b, y0, y1)] : [], K.stone, { depth: near ? 0.22 : 0, revealCol: K.stoneB });
      gl(B); for (const u of [2.1, 5.2]) box(B, Q, u - 0.75, u + 0.75, y0 + 0.75, y1 - 0.3, near ? -0.2 : 0.02, near ? -0.2 : 0.02, K.glassD, 'f'); box(B, Q, a, b, y0, y1, near ? -d : 0.02, near ? -d : 0.02, K.glassD, 'f');
      if (near) { st(B); for (const [u, q] of [[a, 1], [b, -1]]) B.oquad(Q(u, y0, -0.2), Q(u, y1, -0.2), Q(u, y1, -d), Q(u, y0, -d), K.stoneB, Q.dir(q, 0, 0)); pt(B); for (let j = 0; j <= 3; j++) { const u = a + ((b - a) * j) / 3; box(B, Q, u - 0.04, u + 0.04, y0, y1, -d, -d + 0.07, K.frame, 'flr'); } rail(B, Object.assign((u, y, c) => Q(u + a, y, c), { dir: Q.dir, inv: Q.inv, t: Q.t, n: Q.n, o: Q.o }), b - a, y0, true); } }
    const e = edge(F, [[w(cut), cut], [wx(cut), cut]]), n = edge(F, [[wx(NV.north), NV.north], [w(NV.north), NV.north]]); for (const G of [e, n]) { B.F = G; st(B); box(B, G, 0, NV.side, S[0], top, 0, 0, K.stone, 'f'); } }
  // smooth first floor with small square windows, the ground floor of the west side (the street climbs 2.4 m along it)
  const first = [{ y0: 379.95, y1: 381.1, w: 1.15, step: 1.95 }]; masonry(B, edge(F, south), runLength(south), 379.3, s0 + 0.02, first, K.pale, near, 3); masonry(B, edge(F, W1), runLength(W1), base, s0 + 0.02, first, K.pale, near, 5); masonry(B, edge(F, W0), runLength(W0), base, s0 + 0.02, first, K.stone, near, 6);
  { const r = [[wx(NV.wall), NV.wall], [wx(NV.wall), 0]], Q = edge(F, [r[0], [NV.shop.u[0], NV.shop.c]]); B.F = Q; st(B); box(B, Q, 0, runLength([r[0], [NV.shop.u[0], NV.shop.c]]), base, NV.band.y[0] + 0.05, 0, 0, K.pale, 'f'); }
  masonry(B, edge(F, N0), runLength(N0), s0, top, [0, 1, 2, 3].map((k) => ({ y0: S[k] + 0.8, y1: S[k + 1] - 0.8, w: 1.1, step: 2.6 })), K.stone, near, 8);
  // to the court
  const court = [0, 1, 2, 3, 4].map((k) => ({ y0: 380.2 + 3.03 * k, y1: 381.7 + 3.03 * k, w: 1.5, step: 3.1 }));
  for (const [i, r] of [east, ...rest, W0].entries()) { const L = runLength(r); if (L < 0.3) continue; if (r === W0) { masonry(B, edge(F, r), L, top, NV.canopy[0], [], K.stone, near, 9); continue; } masonry(B, edge(F, r), L, base, i < 2 ? S[4] : NV.roof, L > 3 ? court : [], K.stone, near, 50 + i); }
  attic(B, F, near);
}

/** Set-back top floor under the glass canopy, both roofs. */
function attic(B, F, near) {
  const y0 = NV.slabs[4], [y1, y2] = NV.canopy, w = nvWest, N = NV.north, U = UPPER.map((p) => loc(F, p)), A = [[w(-3.6) + 3.7, -3.6], [22, -3.6]], NW = loc(F, FOOT[0]), Wn = [w(NW[1]) + 3.7, NW[1]];
  const eave = [[w(-1.9) + 2.1, -1.9], [22.3, -1.9]], P = [eave[0], eave[1], ...nvPlan().walls.slice(3, -1), [w(NW[1]) + 2.1, NW[1]]];
  for (const [r, s] of [[A, 90], [[Wn, A[0]], 95], [[A[1], [22, -5.6]], 98]]) glazing(B, edge(F, r), runLength(r), y0, y1, near, s);
  st(B); sheet(B, F, P, NV.roof, K.roof);
  for (const [r, inn] of [[[[w(NW[1]) + 2.1, NW[1]], eave[0]], 1.7], [eave, 1.7]]) { const Q = edge(F, r), L = runLength(r); B.F = Q; pt(B); box(B, Q, 0, L, NV.roof - 0.16, NV.roof + 0.05, -0.2, 0, K.edge, 'fbtd'); st(B); box(B, Q, 0, L, NV.roof - 0.16, NV.roof - 0.15, -inn, 0, K.under, 'd');
    // glass louvres on ribs under the edge of the roof
    pt(B); B.oquad(Q(0, y1, 0.62), Q(L, y1, 0.62), Q(L, y2 - 0.1, -0.1), Q(0, y2 - 0.1, -0.1), K.canopy, Q.dir(0, 1, 1)); B.oquad(Q(0, y1 - 0.01, 0.62), Q(L, y1 - 0.01, 0.62), Q(L, y2 - 0.12, -0.1), Q(0, y2 - 0.12, -0.1), K.canopy, Q.dir(0, -1, -1));
    if (near) { const n = Math.round(L / 1.25); for (let i = 0; i <= n; i++) { const u = (L * i) / n; for (const e of [-1, 1]) B.oquad(Q(u + e * 0.03, y1 - 0.12, 0.66), Q(u + e * 0.03, y1 + 0.03, 0.66), Q(u + e * 0.03, y2, -0.12), Q(u + e * 0.03, y2 - 0.28, -0.12), K.metal, Q.dir(e, 0, 0)); B.oquad(Q(u - 0.03, y1 + 0.03, 0.66), Q(u + 0.03, y1 + 0.03, 0.66), Q(u + 0.03, y2, -0.12), Q(u - 0.03, y2, -0.12), K.metal, Q.dir(0, 1, 1)); } box(B, Q, 0, L, y1 - 0.03, y1 + 0.04, 0.58, 0.66, K.metal, 'ftd'); } }
  for (const r of runs(U)) { const Q = edge(F, r), L = runLength(r); B.F = Q; st(B); box(B, Q, 0, L, NV.roof - 0.05, NV.upper, 0, 0, K.pale, 'f'); pt(B); box(B, Q, 0, L, NV.upper - 0.1, NV.upper + 0.26, -0.2, 0.1, K.edge, near ? 'fbtd' : 'ft'); if (L > 5) { gl(B); box(B, Q, 0.6, L - 0.6, NV.roof + 0.9, NV.upper - 0.5, 0.02, 0.02, K.glass, 'f'); if (near) { pt(B); const n = Math.round(L / 1.6); for (let i = 0; i <= n; i++) { const u = 0.6 + ((L - 1.2) * i) / n; box(B, Q, u - 0.04, u + 0.04, NV.roof + 0.9, NV.upper - 0.5, 0.02, 0.07, K.frame, 'flr'); } } } }
  st(B); sheet(B, F, U, NV.upper, K.roof);
}

/** Shop window [a, b] at depth c with posts, a low dark base, a room behind it; offers: sheets of the estate agents. */
function shop(B, F, a, b, y0, y1, c, { near, step = 1.7, offers = 0, seed = 1, doors = [], lit = true }) {
  if (!near) { gl(B); box(B, F, a, b, y0, y1, c, c, K.glassD, 'f'); return; }
  const n = Math.max(1, Math.round((b - a) / step)), w = (b - a) / n; if (lit) { B.use('pane'); B.pat = -1; box(B, F, a, b, y0, y1, c, c, K.glassD, 'f'); } else { gl(B); for (let i = 0; i < n; i++) box(B, F, a + i * w, a + (i + 1) * w, y0, y1, c, c, mix(K.glass, K.glassD, hash(seed, i)), 'f'); }
  pt(B); for (let i = 0; i <= n; i++) { const u = a + i * w; box(B, F, u - 0.035, u + 0.035, y0, y1, c - 0.05, c + 0.05, K.frame, 'flr'); } box(B, F, a, b, y0, y0 + 0.28, c - 0.05, c + 0.05, K.frame, 'ft'); box(B, F, a, b, y1 - 0.1, y1, c - 0.05, c + 0.06, K.frame, 'fd');
  for (const i of doors) { box(B, F, a + i * w, a + (i + 1) * w, y0 + 2.25, y0 + 2.33, c - 0.04, c + 0.06, K.frame, 'ftd'); box(B, F, a + (i + 0.5) * w - 0.03, a + (i + 0.5) * w + 0.03, y0, y0 + 2.3, c, c + 0.06, K.frame, 'flr'); }
  if (lit) room(B, F, a, b, y0 + 0.02, y1, c - 0.06, 3, seed, K.tint);
  if (offers) for (let i = 0; i < n; i++) if (!doors.includes(i)) for (let j = 0; j < 3; j++) for (let k = 0; k < offers; k++) { const u = a + (i + 0.5) * w + (j - 1) * 0.42, y = y0 + 0.85 + k * 0.44; pt(B); box(B, F, u - 0.17, u + 0.17, y, y + 0.36, c + 0.012, c + 0.012, K.paper, 'f'); box(B, F, u - 0.14, u + 0.14, y + 0.15, y + 0.32, c + 0.016, c + 0.016, K.photo[Math.floor(hash(i * 3 + j, k, seed) * 3)], 'f'); }
}

function shops(B, near) {
  const F = nvFrame(), b = NV.band, s = NV.shop, l = NV.low, y0 = NV.ground, g = 375.86; B.F = F;
  pt(B); box(B, F, b.u[0], b.u[1], b.y[0], b.y[1], b.back, b.c, K.band, near ? 'fltdr' : 'flt', K.roof); if (near) { box(B, F, b.u[0], b.u[1], b.y[1] - 0.05, b.y[1] + 0.04, b.c - 0.1, b.c + 0.05, K.metal, 'ftd'); for (let u = 0.6; u < b.u[1]; u += 1.6) box(B, F, u - 0.07, u + 0.07, b.y[0] - 0.02, b.y[0] - 0.005, 0.7, 0.84, K.white, 'd'); }
  // (from u 20.6 the front steps out to the low shops, as the outline of the survey does; behind it lies the roof garden, level with the band)
  const [us, cs] = s.step; pt(B); box(B, F, 17, b.u[1], b.y[1], 379.68, b.back, 0.8, K.band, 'flrt', K.roof);
  st(B); for (const [p, q, c] of [[s.u[0], s.u[0] + 0.45, 0.05], [11, 11.45, 0.05], [us, us + 0.4, cs + 0.12]]) box(B, F, p, q, y0, b.y[0] + 0.02, -0.4, c, K.panel, near ? 'flr' : 'fl');
  shop(B, F, 2.55, 11, g, b.y[0], s.c, { near, step: 2.1, seed: 41, doors: [3] }); shop(B, F, 11.45, 16.4, g - 0.05, b.y[0], s.c, { near, step: 1.65, seed: 43, doors: [2] }); shop(B, F, 16.4, us, g - 0.05, b.y[0], s.c, { near, step: 1.4, seed: 45, lit: false }); shop(B, F, us + 0.4, s.u[1], g - 0.1, b.y[0], cs, { near, step: 1.45, offers: 4, seed: 44, lit: false });
  st(B); for (const [p, q, c] of [[2.1, us, s.c], [us, l.u[0], cs]]) box(B, F, p, q, y0, g - 0.05, c - 0.2, c + 0.08, K.stoneB, 'ft');
  if (near) for (const [a, b1, c0, c1, rubble] of nvTerraceWall()) { const t = NV.terrace.top; st(B, rubble ? 4.25 : -1); box(B, F, a, b1, y0, t - 0.06, c0, c1, rubble ? K.rubble : K.pale, 'fblr'); st(B); box(B, F, a - 0.03, b1 + 0.03, t - 0.06, t, c0 - 0.03, c1 + 0.03, K.cap, 'fblrt'); }
}
function lowShops(B, near) {
  const F = nvFrame(), s = NV.shop, l = NV.low, y0 = NV.ground; B.F = F;
  // the low shops: the same band 0.5 m further out, the estate agents' windows under it
  const [p, q] = l.u; pt(B); box(B, F, p, q + 0.1, l.y[0], l.y[1], l.glass - 1, l.c, K.band, 'fltdr'); if (near) box(B, F, p, q + 0.1, l.y[1] - 0.05, l.y[1] + 0.05, l.c - 0.12, l.c + 0.05, K.metal, 'ftd');
  st(B); for (const [a, c] of [[p, p + 0.4], [p + 9.4, p + 9.8], [q - 0.35, q + 0.05]]) box(B, F, a, c, y0, l.y[0] + 0.02, l.glass - 0.4, l.glass + 0.12, K.panel, near ? 'flr' : 'f'); box(B, F, p, p + 0.02, y0, l.y[0], s.step[1], l.glass, K.panel, 'l');
  shop(B, F, p + 0.4, p + 9.4, 375.72, l.y[0], l.glass, { near, step: 1.5, offers: 4, seed: 46, doors: [2], lit: false }); shop(B, F, p + 9.8, q - 0.35, 375.66, l.y[0], l.glass, { near, step: 1.5, offers: 3, seed: 47, doors: [3], lit: false });
  st(B); box(B, F, p, q, 375.3, 375.7, l.glass - 0.2, l.glass + 0.08, K.stoneB, 'ft');
  if (!near) return;
  { const u = q + 0.75, c = l.c - 0.35; pt(B); box(B, F, u - 0.32, u + 0.32, 375.4, 377.75, c - 0.06, c + 0.06, K.white, 'fblrt'); for (const e of [-0.17, 0.17]) box(B, F, u + e - 0.05, u + e + 0.05, 376.2, 377.4, c + 0.061, c + 0.061, K.dark, 'f'); } // (white panel of the estate agents at the end)
}

export function buildNavigation16(B, { lod = 'near' } = {}) { const near = B.near = lod === 'near'; house(B, near); shops(B, near); lowShops(B, near); B.F = null; return B; }
