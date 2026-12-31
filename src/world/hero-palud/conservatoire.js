// The music school between the Rue de la Grotte and the Rue du Midi (HEMU and Conservatoire de Lausanne, built 1908-09 as the Galeries du Commerce; w20, report 152): a head at each end with a
// roof terrace, two halls with a glass ridge, a pavilion with curved gables and a pyramid roof between them. The front to the forecourt is in conservatoire-front.js. Owner: hero-palud.
// It takes the place of the whole surveyed house (block 1124), roofs too. Its collider stays, the feet of the pilasters are added.
// Walls, storeys, ledges, window axes, roofs, terraces: laser survey of 2025, folded over the eight bays of the halls, to 5 cm. Solar panels, glass ridge, parasols: aerial photo of 2023.
// ASSUMED: panes and leaves of the windows of the long fronts, the openings to the street, the end walls over the terraces. No free photo shows them.
// Frame G: u east along the house from the wall of the front, c south from its south corner. The house is the same on both sides of its middle: the south fronts look like the north ones,
// but the street lies 5.6 m deeper in the south.
import { bandAlong, box, hash, makeFrame, moulding, revolve, rgb } from './geom.js';
import { edge, front, rectRing, runLength } from './fronts.js';
import { deck, DRESSED } from './facade.js';
import { buildFront, CF, grid, K as F_ } from './conservatoire-front.js';

const T = [0.97306, 0.23056];
export const CN = {
  frame: { o: [-20.8504, -477.48], t: T, n: [-T[1], T[0]] }, mid: -14.72, centre: -48.05,
  street: 478.7, lane: 484.2, terrace: 494.76, parapet: 495.78, eaves: 499.12,
  front: [[0.02, 0], [-0.05, -29.7]],
  // halls: wall lines, width of a bay, middle of the first pilaster (its west one); what the walls are made of lies before (+) or behind these lines
  hall: { c: [-25.1, -4.3], bay: 6.8, runs: [[-39.9, -11.0], [-85.4, -56.2]], first: [-39.46, -83.96], panel: -0.13, post: 0.06, pilaster: 0.25, attic: 0.07 }, pav: { u: [-56.2, -39.9], c: [-26.67, -2.8] },
  heads: [{ u: [-11.6, -0.06], c: [-29.76, 0.2] }, { u: [-95.08, -84.6], c: [-26.62, -2.66] }],
  ridge: { side: 3.97, low: 499.32, foot: 500.43, top: 501.57 }, bridges: [[-7.1, -4.85, -38.2], [-91.15, -88.85, -37.6]],
};
export const cnFrame = () => makeFrame(CN.frame.o, CN.frame.t, CN.frame.n);
export const cnAt = () => { const F = cnFrame(); return [[-5, -15], [-25, -15], [-48, -15], [-70, -15], [-90, -15]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); };
export const cnHide = () => [rectRing(cnFrame(), [-97.8, 2.6, -32.6, 2.8])];
// The house has no big lettering: only the banners of the front name it, so pipeline/signs must hang none of these on it (the café's name stays).
export const cnNames = () => ['Haute école de musique de Lausanne et Conservatoire de Lausanne', 'HEMU - Haute École de Musique', 'HEMU', 'Conservatoire de Lausanne'];
export const cnColliders = () => {
  const G = cnFrame(), P = (u, c) => { const p = G(u, 0, c); return [p[0], p[2]]; }, box = (u0, u1, c0, c1, y0, y1) => ({ ring: [P(u0, c0), P(u1, c0), P(u1, c1), P(u0, c1)], y0, y1, kind: 'building' });
  const feet = [-1, 1].flatMap((k) => [[5.45, 6.86, 0.9], [1.36, 2.8, 1.17]].map(([a, b, d]) => { const s = [CF.axis + k * a, CF.axis + k * b].map((u) => -u); return box(-0.3, d, Math.min(...s), Math.max(...s), 480, 491); }));
  return { decks: [], solids: feet };
};

const K = { ...F_, metal: rgb('#6f7c73'), seam: rgb('#5d6a62'), clear: rgb('#d9ddd3'), matt: rgb('#aeb7aa'), solar: rgb('#23262f'), solarLine: rgb('#6d747c'), paving: rgb('#b9b3a4'), rough: rgb('#a5a092'), red: rgb('#b5562f'), cloth: rgb('#e9e8e2'), bush: rgb('#3f5a2a'), leaf: rgb('#5d7a35'), wood: rgb('#8a7a63'), iron: rgb('#3a3f42') };
const PLASTER = { pat: DRESSED, col: K.pale, trim: K.light, bar: K.white, reveal: K.light, c: 0 }, ASH = 14, ASHLAR = { ...PLASTER, col: K.stone };

/** Moulded course along a front, [distance before the line c, height] from the wall out and up; far: its three outer corners only. */
const course = ({ B, near }, Q, u0, u1, P, { c = 0, caps = true, col = K.light } = {}) => { B.F = Q; B.use('stone'); B.pat = DRESSED; moulding(B, Q, u0, u1, near ? P : [P[0], P[P.length - 2], P[P.length - 1]], col, { c, caps }); };
/** Ledge whose front edge lies at y, d before the wall, h high. */
const ledge = (ctx, Q, u0, u1, y, d, h, c = 0, caps = true) => course(ctx, Q, u0, u1, [[0, y - h], [d * 0.35, y - h * 0.92], [d * 0.45, y - h * 0.6], [d * 0.9, y - h * 0.5], [d, y - h * 0.4], [d, y], [0, y]], { c, caps });
/** Hood over a window: its top slopes back steeply to the wall, which it meets at y. */
const hood = (ctx, Q, u0, u1, y, d, c) => course(ctx, Q, u0, u1, [[0, y - 0.74], [d * 0.6, y - 0.7], [d * 0.96, y - 0.62], [d, y - 0.53], [0, y]], { c });
/** Stone sills that fall outwards, in the openings of a front whose wall lies at c: [middle, half width, lower edge, depth]. */
const sills = ({ B, near }, Q, c, list) => { if (!near) return; B.F = Q; B.use('stone'); B.pat = DRESSED; for (const [u, h, y, d] of list) B.oquad(Q(u - h, y, c + 0.01), Q(u + h, y, c + 0.01), Q(u + h, y + 0.16, c - d), Q(u - h, y + 0.16, c - d), K.light, Q.dir(0, 1, 0.4)); };
/** The great cornice of the heads, as on the front. */
function cornice(ctx, Q, a, b, c = 0) {
  const { B, near } = ctx, z = CF.eaves - 0.13; B.F = Q; B.use('stone'); B.pat = DRESSED;
  moulding(B, Q, a, b, near ? [[0, 493.86], [0.08, 493.96], [0.2, 494.04], [0.3, 494.14], [0.3, 494.42]] : [[0, 493.9], [0.3, 494.1], [0.3, 494.42]], K.light, { c, caps: false });
  if (near) { const n = Math.max(1, Math.round((b - a) / 0.36)), w = (b - a) / n; for (let i = 0; i < n; i++) box(B, Q, a + (i + 0.24) * w, a + (i + 0.76) * w, 494.18, 494.38, c + 0.28, c + 0.5, K.light, 'flrd'); }
  const o = 0.8; moulding(B, Q, a - o, b + o, near ? [[-0.2, 494.42], [0.62, 494.42], [0.7, 494.6], [o, 494.7], [o, z]] : [[-0.2, 494.42], [o, 494.7], [o, z]], K.light, { c, caps: false }); B.use('paint'); B.oquad(Q(a - o, z, c + o), Q(b + o, z, c + o), Q(b + o, z + 0.2, c + 0.05), Q(a - o, z + 0.2, c + 0.05), K.lead, Q.dir(0, 1, 0.2));
}

/** One long side of a hall: four bays between giant pilasters, a post in the middle of each, wide windows under sloping hoods over sunk panels, a cornice that rises over every bay, a low top floor. */
function hallSide(ctx, G, [ua, ub], first, north) {
  const { B, near } = ctx, H = CN.hall, W = H.bay, L = ub - ua, k = north ? -1 : 1, w = H.c[north ? 0 : 1], line = (d) => (north ? [[ub, w - d], [ua, w - d]] : [[ua, w + d], [ub, w + d]]), X = Array.from({ length: 5 }, (_, i) => first + i * W).map((u) => (north ? ub - u : u - ua)).sort((a, b) => a - b), y0 = north ? CN.lane : CN.street, bays = X.slice(0, -1), Q = edge(G, line(0));
  const at = bays.flatMap((x) => [x + 1.87, x + W - 1.87]), wide = { w: 2.04, cols: 3, rows: 2, barW: 0.035, trim: false, sill: false, depth: north ? 0.32 : 0.22 }, rows = [{ at, y0: 487.08, y1: 489.78, ...wide }, { at, y0: 491.06, y1: 493.72, ...wide }];
  if (!north) rows.push({ at, y0: 483.2, y1: 485.76, ...wide }, { at, y0: 479.3, y1: 482.3, ...wide, bar: K.steel, depth: 0.36 });
  front(ctx, G, line(H.panel), { y0, y1: 494.4, style: ASHLAR, rows }); front(ctx, G, line(H.attic), { y0: 494.4, y1: CN.eaves, style: ASHLAR, rows: [{ at: bays.flatMap((x) => [x + W / 2 - 0.95, x + W / 2 + 0.95]), w: 0.92, y0: 495.4, y1: 498.1, cols: 2, rows: 3, barW: 0.028, trimW: 0.1, sill: false, depth: 0.28 }] });
  sills(ctx, Q, H.panel, at.flatMap((u) => [[u, 1.02, 487.08, wide.depth], [u, 1.02, 491.06, wide.depth]]));
  const solid = (a, b, c0, c1, d, col = K.stone, faces = 'flr') => { B.F = Q; B.use('stone'); box(B, Q, Math.max(0, a), Math.min(L, b), c0, c1, H.panel, d, col, faces); };
  const foot = north ? 486.4 : 483.0;
  for (const x of bays) { B.pat = near ? ASH : DRESSED; solid(x + 2.89, x + 3.9, foot, 494.4, H.post); if (!north) solid(x + 2.86, x + 3.93, y0, 482.7, 0.1); }
  for (const x of X) { // pilasters
    B.pat = near ? ASH : DRESSED; solid(x - 0.76, x + 0.76, foot, 493.2, 0.1); solid(x - 0.52, x + 0.52, foot, 493.2, H.pilaster); if (!north) solid(x - 0.6, x + 0.6, y0, 482.7, 0.17); B.pat = DRESSED;
    if (near) { solid(x - 0.56, x + 0.56, foot, foot + 0.6, 0.33, K.light, 'flrt'); solid(x - 0.55, x + 0.55, 493.0, 493.08, 0.31, K.light, 'flrtd'); solid(x - 0.62, x + 0.62, 493.2, 493.42, 0.42, K.light, 'flrd'); } solid(x - 0.77, x + 0.77, 493.42, 493.6, 0.6, K.light, near ? 'flrtd' : 'ft'); }
  const n = near ? 9 : 3; B.F = Q; B.use('stone'); B.pat = DRESSED;
  for (const x of bays) grid(B, Q, Array.from({ length: n + 1 }, (_, i) => { const t = i / n, y = 494.32 + 0.45 * Math.sin(Math.PI * t), P = near ? [[-0.72, H.panel], [-0.66, 0.2], [-0.5, 0.38], [-0.3, 0.42], [-0.22, 0.54], [0, 0.57], [0.3, H.attic]] : [[-0.7, H.panel], [-0.1, 0.54], [0.3, H.attic]]; return P.map(([dy, c]) => [x + W * t, y + dy, c]); }), K.light);
  for (const x of bays) for (const [a, b] of [[x + 0.52, x + 2.89], [x + 3.9, x + W - 0.52]]) { if (!north) hood(ctx, Q, a, b, 486.46, 0.45, H.panel); hood(ctx, Q, a, b, 490.46, north ? 0.36 : 0.45, H.panel); }
  if (near) for (const x of bays) box(B, Q, x + W / 2 - 1.7, x + W / 2 + 1.7, 495.2, 495.36, 0, 0.17, K.light, 'flrtd');
  // the gutter hangs before the eaves, open above
  B.use('paint'); grid(B, Q, [0, L].map((u) => (near ? [[498.8, H.attic], [498.86, 0.3], [498.98, 0.52], [499.1, 0.6], [499.24, 0.62]] : [[498.8, H.attic], [499.24, 0.62]]).map(([y, c]) => [u, y, c])), K.lead); for (const [c0, y, c1, z] of [[0.62, 499.24, 0.1, 498.95], [0.1, 498.95, -0.3, CN.eaves]]) B.oquad(Q(0, y, c0), Q(L, y, c0), Q(L, z, c1), Q(0, z, c1), K.lead, Q.dir(0, 1, 0));
  if (!north) { course(ctx, Q, 0, L, [[0, 482.6], [0.35, 482.66], [0.62, 482.76], [0.66, 482.98], [0, 483.17]]); return; }
  B.F = Q; B.use('stone'); B.pat = near ? ASH : DRESSED; box(B, Q, 0, L, y0, 486.3, H.panel, 0.08, K.stone, 'fl'); B.pat = DRESSED;
  if (ub < -20) { course(ctx, Q, 0, L, [[0, 486.08], [0.35, 486.12], [0.56, 486.2], [0.6, 486.35], [0, 486.58]]); return; }
  // eastern hall: the light well of its basement, under a sloping roof of glass and sheet metal behind a wall
  B.pat = DRESSED; box(B, Q, 0, L, y0, 486.44, 2.3, 2.62, K.rough, 'fblrt'); B.pat = DRESSED; const P = [[H.panel, 487.26], [0.3, 487.2], [0.62, 486.72], [0.72, 486.68], [2.3, 485.79]], N = 15;
  for (let i = 0; i < 4; i++) for (let j = 0; j < (i === 3 ? N : 1); j++) { const m = i === 3 ? N : 1, a = (L * j) / m, b = (L * (j + 1)) / m, pane = i === 3 && hash(j, 5) < 0.72; B.use(pane ? 'glass' : 'paint'); B.pat = pane ? 3 : 0; B.oquad(Q(a, P[i][1], P[i][0]), Q(b, P[i][1], P[i][0]), Q(b, P[i + 1][1], P[i + 1][0]), Q(a, P[i + 1][1], P[i + 1][0]), i === 3 ? (pane ? rgb('#4d585a') : K.matt) : K.metal, Q.dir(0, 1, 0.6)); }
  B.pat = DRESSED; B.use('paint'); if (near) for (let i = 0; i <= N; i++) { const x = (L * i) / N, e = 0.03; B.oquad(Q(x - e, 486.71, 0.72), Q(x + e, 486.71, 0.72), Q(x + e, 485.82, 2.3), Q(x - e, 485.82, 2.3), K.iron, Q.dir(0, 1, 0.6)); } for (const x of [0, L]) { const d = Q.dir(x ? 1 : -1, 0, 0); B.use('stone'); B.oquad(Q(x, y0, 0), Q(x, y0, 2.3), Q(x, 485.79, 2.3), Q(x, 486.7, 0.7), K.rough, d); B.otri(Q(x, y0, 0), Q(x, 486.7, 0.7), Q(x, 487.2, 0), K.rough, d); }
}

/** Front of the pavilion: five windows in a row between two flat corner piers, nine narrow ones in the top floor, a gable that swings up in the middle. */
function pavilionSide(ctx, G, north) {
  const { B, near } = ctx, { u: [ua, ub] } = CN.pav, L = ub - ua, M = L / 2, w = CN.pav.c[north ? 0 : 1], line = (d) => (north ? [[ub, w - d], [ua, w - d]] : [[ua, w + d], [ub, w + d]]), y0 = north ? CN.lane : CN.street, Q = edge(G, line(0)), panel = -0.13, axes = [-5, -2.5, 0, 2.5, 5], at = axes.map((x) => M + x), wn = { w: 1.95, cols: 2, rows: 2, barW: 0.04, trim: false, sill: false, depth: 0.2 };
  const rise = (x) => 500.05 + 0.74 * (1 + Math.cos(Math.PI * Math.min(1, Math.abs(x - M) / 6.9))), n = near ? 16 : 6, top = Array.from({ length: n + 1 }, (_, i) => L - 1.2 - ((L - 2.4) * i) / n).map((x) => [x, rise(x)]);
  const rows = [{ at, y0: 487.08, y1: 489.8, ...wn }, { at, y0: 490.95, y1: 493.75, ...wn }]; if (!north) rows.push({ at, y0: 484.05, y1: 486.2, ...wn }, { at, y0: 479.25, y1: 482.6, ...wn, bar: K.steel, depth: 0.4 });
  front(ctx, G, line(panel), { y0, y1: 495.0, style: ASHLAR, rows });
  const slim = [0, 1.26, 2.5, 3.7, 4.87].flatMap((x) => (x ? [M - x, M + x] : [M])); front(ctx, G, line(0.03), { y0: 495.0, y1: 500.05, style: ASHLAR, outline: [[0, 495.0], [L, 495.0], [L, 500.05], ...top, [0, 500.05]], rows: [{ at: slim, w: 0.84, y0: 495.35, y1: 497.6, cols: 1, rows: 3, barW: 0.03, trim: false, sill: false, depth: 0.15 }] });
  const solid = (a, b, c0, c1, d, col = K.stone, faces = 'flr', from = panel) => { B.F = Q; B.use('stone'); box(B, Q, a, b, c0, c1, from, d, col, faces); }, base = north ? 486.2 : 483.6;
  B.pat = near ? ASH : DRESSED; for (const x of [-3.75, -1.25, 1.25, 3.75]) solid(M + x - 0.27, M + x + 0.27, y0, 494.6, 0.08);
  for (const s of [-1, 1]) { const e = (a, b) => [M + Math.min(s * a, s * b), M + Math.max(s * a, s * b)]; solid(...e(5.98, 6.8), y0, 494.6, 0.08); solid(...e(6.8, 7.95), y0, 494.6, 0.22); solid(...e(7.95, L / 2), y0, 494.6, 0); solid(...e(6.8, 7.95), 495.0, 499.55, 0.2, K.stone, 'flrt', 0.03); }
  for (const x of [0.62, 1.88, 4.28, 5.5, 3.1]) for (const s of [-1, 1]) solid(M + s * x - 0.2, M + s * x + 0.2, 495.1, 497.66, x === 3.1 ? 0.1 : 0.2, K.stone, 'flr', 0.03);
  B.pat = DRESSED; solid(M - 6.8, M + 6.8, 497.64, 499.5, 0.2, K.stone, 'fdt', 0.03); solid(M - 6.8, M + 6.8, 497.64, 498.05, 0.32, K.light, near ? 'flrdt' : 'f', 0.2);
  if (north) course(ctx, Q, 0, L, [[0, 485.86], [0.45, 485.92], [0.7, 486.04], [0.74, 486.25], [0, 486.6]]); else { course(ctx, Q, 0, L, [[0, 483.1], [0.45, 483.16], [0.76, 483.3], [0.8, 483.56], [0, 483.9]]); course(ctx, Q, M - 6.8, M + 6.8, [[0, 486.2], [0.3, 486.28], [0.46, 486.42], [0.5, 486.62], [0.02, 487.0]]); if (near) for (const x of [-6.2, -3.75, -1.25, 1.25, 3.75, 6.2]) box(B, Q, M + x - 0.22, M + x + 0.22, 485.7, 486.3, 0.05, 0.42, K.light, 'flrd'); }
  for (const x of at) hood(ctx, Q, x - 1.0, x + 1.0, 490.46, 0.38, panel); course(ctx, Q, 0, L, [[0, 494.28], [0.35, 494.36], [0.5, 494.5], [0.6, 494.6], [0.62, 494.78], [0.05, 495.12]]);
  // coping of the gable, seen from behind as well
  const rim = [[0, 500.05], ...top.slice().reverse(), [L, 500.05]]; B.F = Q; B.use('stone'); B.pat = DRESSED; grid(B, Q, rim.map(([x, y]) => (near ? [[x, y - 0.34, 0.03], [x, y - 0.3, 0.14], [x, y - 0.12, 0.2], [x, y - 0.1, 0.32], [x, y + 0.04, 0.34], [x, y + 0.06, -0.4], [x, y - 0.1, -0.42]] : [[x, y - 0.3, 0.03], [x, y + 0.04, 0.34], [x, y + 0.06, -0.4]])), K.light);
  for (let i = 0; i + 1 < rim.length; i++) { const [a, b] = [rim[i], rim[i + 1]]; B.oquad(Q(a[0], 499.3, -0.35), Q(b[0], 499.3, -0.35), Q(b[0], b[1], -0.35), Q(a[0], a[1], -0.35), K.pale, Q.dir(0, 0, -1)); }
}

/** End of a head building: ground floor with a ledge, over it two storeys of three windows. `out`: their middle part `mid` stands out by so much over the ground floor; 0: flat, with a strip at each corner. */
function headEnd(ctx, G, run, { y0, axes, out = 0, mid, low, foot }) {
  const { B, near } = ctx, L = runLength(run), Q = edge(G, run), pt = (u, c) => { const q = G.inv(Q(u, 0, c)); return [q[0], q[2]]; }, part = (a, b, c) => [pt(a, c), pt(b, c)], [m0, m1] = out ? mid : [0, L], up = { w: 1.94, cols: 2, rows: 2, barW: 0.045, trim: false, sill: false, depth: out ? 0.32 : 0.28 };
  const rows = [...(low ? [{ at: axes, w: 1.9, cols: 2, rows: 2, barW: 0.045, bar: K.steel, trimW: 0.18, sill: false, ...low }] : []), ...(foot ? [{ at: axes, w: 1.9, ...foot, cols: 2, rows: 2, barW: 0.05, bar: K.steel, trim: false, depth: 0.45 }] : [])];
  front(ctx, G, run, { y0, y1: 486.4, style: ASHLAR, rows }); if (out) for (const [a, b] of [[0, m0], [m1, L]]) front(ctx, G, part(a, b, 0), { y0: 486.4, y1: 493.98, style: ASHLAR, rows: [] });
  front(ctx, G, part(m0, m1, out), { y0: 486.4, y1: 493.98, style: out ? PLASTER : ASHLAR, rows: [{ at: axes.map((u) => u - m0), y0: 487.09, y1: 489.75, ...up }, { at: axes.map((u) => u - m0), y0: 491.09, y1: 493.35, ...up }] }); sills(ctx, Q, out, axes.flatMap((u) => [[u, 0.97, 487.09, up.depth], [u, 0.97, 491.09, up.depth]]));
  const solid = (a, b, c0, c1, d, col = K.stone, faces = 'flr', from = 0) => { B.F = Q; B.use('stone'); box(B, Q, a, b, c0, c1, from, d, col, faces); };
  if (out) { B.pat = near ? ASH : DRESSED; solid(m0, m0, 486.4, 494.2, out, K.stone, 'l'); solid(m1, m1, 486.4, 494.2, out, K.stone, 'r'); course(ctx, Q, m0 - 0.3, m1 + 0.3, [[0, 485.72], [0.3, 485.78], [out + 0.26, 485.94], [out + 0.36, 486.06], [out + 0.37, 486.3], [out, 486.52]]); for (const [a, b] of [[0, m0 - 0.3], [m1 + 0.3, L]]) ledge(ctx, Q, a, b, 486.4, 0.16, 0.34); }
  else { B.pat = near ? ASH : DRESSED; for (const [a, b] of [[0.1, 1.1], [L - 1.1, L - 0.1]]) solid(a, b, 487.05, 493.9, 0.12); B.pat = DRESSED; ledge(ctx, Q, 0, L, 487.02, 0.22, 0.4); }
  course(ctx, Q, m0, m1, [[0, 486.72], [0.08, 486.76], [0.11, 486.96], [0, 487.1]], { c: out }); if (near) for (const u of axes) course(ctx, Q, u - 1.1, u + 1.1, [[0, 490.82], [0.08, 490.86], [0.1, 490.98], [0, 491.09]], { c: out });
  if (foot) ledge(ctx, Q, 0, L, 482.36, 0.17, 0.3); cornice(ctx, Q, 0, L, out ? 0.12 : 0); if (out) { B.pat = DRESSED; solid(m0, m1, 493.98, 494.44, out + 0.1, K.light, 'flrd'); }
}

/** Floor of a roof terrace with the wall around it, open where the hall stands and at the footbridge. */
function terrace(ctx, G, { u: [ua, ub], c: [cn, cs] }, west, gap) {
  const { B, near } = ctx, y = west ? 494.72 : CN.terrace, z = CN.parapet, w = 0.6, h = CN.hall.c, wall = (a, b, c, d) => { B.F = G; B.use('stone'); B.pat = DRESSED; box(B, G, a, b, y - 0.2, z - 0.08, c, d, K.pale, 'fblr'); box(B, G, a - 0.04, b + 0.04, z - 0.08, z, c - 0.04, d + 0.04, K.light, near ? 'fblrtd' : 'fblrt'); };
  deck(ctx, G, [[ua, cs], [ub, cs], [ub, cn], [ua, cn]], y, K.paving, near ? 11 : 0); const e = 0.1;
  wall(ua + e, ub - e, cs - w - e, cs - e); wall(ua + e, gap[0], cn + e, cn + e + w); wall(gap[1], ub - e, cn + e, cn + e + w); if (west) wall(ua + e, ua + e + w, cn + e + w, cs - e - w); else wall(ub - e - w, ub - e, cn + e + w, cs - e - w);
  const [p, q] = west ? [ub - e - w, ub - e] : [ua + e, ua + e + w]; wall(p, q, h[1] + 0.05, cs - e - w); if (h[0] - cn > 1.2) wall(p, q, cn + e + w, h[0] - 0.05);
}
/** End wall of a hall over the terrace: a gable that stands up over the glass ridge, windows beside a half-round bay of glass. */
function hallEnd(ctx, G, west) {
  const { B, near } = ctx, H = CN.hall, u = west ? H.runs[1][0] : H.runs[0][1], k = west ? -1 : 1, run = west ? [[u, H.c[0]], [u, H.c[1]]] : [[u, H.c[1]], [u, H.c[0]]], L = H.c[1] - H.c[0], y0 = 494.5, m = L / 2, R = CN.ridge, w = { w: 1.5, y0: 495.4, y1: 498.1, cols: 2, rows: 3, barW: 0.035, trimW: 0.12, sill: true, depth: 0.25 };
  const Q = front(ctx, G, run, { y0, y1: CN.eaves + 0.12, style: PLASTER, rows: [{ at: [1.7, 4.3, L - 4.3, L - 1.7], ...w }] }), g = [[m - 5.35, 498.9], [m - 5.35, 500.72], [m, 502.42], [m + 5.35, 500.72], [m + 5.35, 498.9]], d = 0.48; ledge(ctx, Q, 0, L, CN.eaves, 0.4, 0.3);
  B.F = Q; B.use('stone'); B.pat = DRESSED; for (const [c, dir] of [[d, 1], [-0.12, -1]]) { const p = g.map(([x, y]) => Q(x, y, c)); for (let i = 1; i < 4; i++) B.otri(p[0], p[i], p[i + 1], K.pale, Q.dir(0, 0, dir)); } B.pat = DRESSED; for (let i = 0; i < 4; i++) { const [a, b] = [g[i], g[i + 1]]; B.oquad(Q(...a, -0.12), Q(...b, -0.12), Q(...b, d), Q(...a, d), K.light, Q.dir(...(i === 0 ? [-1, 0, 0] : i === 3 ? [1, 0, 0] : [0, 1, 0]))); } box(B, Q, m - 5.35, m + 5.35, 498.9, 498.9, 0, d, K.light, 'd');
  if (near) for (const [a, b] of [[1, 2], [2, 3]]) bandAlong(B, Q, [g[a], g[b]], 0.14, 0.12, K.light, { c: d - 0.02 });
  // the bay: glass between steel posts under a flat metal roof
  const P = [[-4.35, 0], [-2.1, 2.55], [2.05, 2.75], [4.1, 0]].map(([x, c]) => [m + x * k, c + 0.02]).sort((a, b) => a[0] - b[0]), y1 = 498.05;
  for (let i = 0; i < 3; i++) { const S = edge(Q, [P[i], P[i + 1]]), l = runLength([P[i], P[i + 1]]), n = Math.max(1, Math.round(l / 1.05)); B.F = S; B.use('stone'); B.pat = DRESSED; box(B, S, 0, l, y0, 495.15, -0.1, 0, K.stone, 'ft'); B.use('glass'); B.pat = 0; if (near) for (let j = 0; j < n; j++) box(B, S, (l * j) / n + 0.03, (l * (j + 1)) / n - 0.03, 495.15, y1, -0.05, -0.05, K.glass, 'f'); else box(B, S, 0, l, 495.15, y1, -0.05, -0.05, K.glass, 'f');
    B.use('paint'); if (near) { for (let j = 0; j <= n; j++) box(B, S, (l * j) / n - 0.035, (l * j) / n + 0.035, 495.15, y1, -0.06, 0.02, K.iron, 'flr'); for (const y of [496.1, 497.2]) box(B, S, 0, l, y - 0.025, y + 0.025, -0.05, 0.01, K.iron, 'f'); } box(B, S, -0.1, l + 0.1, y1, 498.3, -0.05, 0.16, K.metal, near ? 'fdlr' : 'f'); }
  B.F = Q; B.use('paint'); const T_ = P.map(([x, c]) => Q(x + Math.sign(x - m) * 0.1, 498.32, c + (c > 1 ? 0.16 : 0))); B.oquad(T_[0], T_[1], T_[2], T_[3], K.metal, [0, 1, 0]); box(B, Q, m - 4.3, m + 4.3, 498.3, 499.1, 0, 0.5, K.metal, near ? 'flrt' : 'f');
}

/** Roof of a hall: nearly flat metal with rows of solar panels on both sides of the glass ridge. */
function hallRoof(ctx, G, [ua, ub], west) {
  const { B, near } = ctx, R = CN.ridge, m = CN.mid, [cn, cs] = CN.hall.c, a = ua - (west ? 0.35 : 0), b = ub + (west ? 0 : 0.35), slope = (c0, y0, c1, y1, col, mat = 'paint') => { B.F = G; B.use(mat); B.pat = DRESSED; B.oquad(G(a, y0, c0), G(b, y0, c0), G(b, y1, c1), G(a, y1, c1), col, [0, 1, 0]); };
  for (const [s, eave] of [[1, cs + 0.42], [-1, cn - 0.42]]) {
    const at = (d) => m + s * d, D = Math.abs(eave - m); slope(eave, CN.eaves, at(R.side), R.low, K.metal); B.oquad(G(a, R.low, at(R.side)), G(b, R.low, at(R.side)), G(b, R.foot, at(R.side)), G(a, R.foot, at(R.side)), K.matt, G.dir(0, 0, s)); slope(at(R.side + 0.12), R.foot, m, R.top, s > 0 ? K.clear : K.matt);
    const flat = (d) => CN.eaves + ((R.low - CN.eaves) * (D - d)) / (D - R.side) + 0.07, along = west ? [[ua + 1.6, ua + 12.4], [ua + 13.8, ub - 0.9]] : [[ua + 0.9, ua + 12.6], [ua + 14.0, ub - 1.7]];
    for (const [p, q] of along) for (const [d0, d1] of [[8.0, 9.75], [4.55, 7.2]]) { const y = flat((d0 + d1) / 2), v = [at(d0), at(d1)], c0 = Math.min(...v), c1 = Math.max(...v); B.use('paint'); box(B, G, p, q, y - 0.05, y, c0, c1, K.solar, near ? 'fblrt' : 't'); if (near) { for (let i = 1, n = Math.round((q - p) / 1.72); i < n; i++) { const u = p + ((q - p) * i) / n; box(B, G, u - 0.02, u + 0.02, y + 0.004, y + 0.004, c0, c1, K.solarLine, 't'); } if (d1 - d0 > 2) box(B, G, p, q, y + 0.004, y + 0.004, (c0 + c1) / 2 - 0.03, (c0 + c1) / 2 + 0.03, K.solarLine, 't'); } }
    if (near) { const n = Math.round((b - a) / 1.12); for (let i = 1; i < n; i++) { const u = a + ((b - a) * i) / n, e = 0.03; B.oquad(G(u - e, R.foot + e, at(R.side + 0.12)), G(u + e, R.foot + e, at(R.side + 0.12)), G(u + e, R.top + e, m), G(u - e, R.top + e, m), s > 0 ? K.matt : K.seam, [0, 1, 0]); } }
  }
}

/** Roofs of the pavilion: terrace roof behind the gables, pyramid of metal on a low wall, lantern, lift house. */
function pavilionRoof(ctx, G) {
  const { B, near } = ctx, { u: [ua, ub], c: [cn, cs] } = CN.pav, m = CN.centre, z = CN.mid, y = (u) => 499.83 - (0.36 * Math.abs(u - (ua + ub) / 2)) / 8.1; B.F = G; B.use('paint'); B.pat = DRESSED; const mid = (ua + ub) / 2;
  for (const [a, b] of [[ua, mid], [mid, ub]]) B.oquad(G(a, y(a), cn + 0.3), G(b, y(b), cn + 0.3), G(b, y(b), cs - 0.3), G(a, y(a), cs - 0.3), K.metal, [0, 1, 0]);
  for (const [a, b, s] of [[ua, ua + 0.45, -1], [ub - 0.45, ub, 1]]) { B.use('stone'); box(B, G, a, b, 499.0, 500.05, cn, cs, K.light, 'fblrt'); const o = s < 0 ? a : b; for (const [c, d] of [[CN.hall.c[1], cs], [cn, CN.hall.c[0]]]) { const st = c < -20 ? CN.lane : CN.street; B.pat = near ? ASH : DRESSED; box(B, G, o, o, st, 499.05, c, d, K.stone, s < 0 ? 'l' : 'r'); B.pat = DRESSED; } }
  const P = [ua + 0.02, ub - 0.02, z - 5.7, z + 5.7], Q = [m - 1.3, m + 1.3, z - 1.2, z + 1.2], e = 501.95, t = 505.95, r = (R, h) => [G(R[0], h, R[3]), G(R[1], h, R[3]), G(R[1], h, R[2]), G(R[0], h, R[2])], D = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  B.use('stone'); B.pat = DRESSED; box(B, G, P[0] + 0.25, P[1] - 0.25, 499.3, e, P[2] + 0.25, P[3] - 0.25, K.pale, 'fblr'); B.use('paint'); box(B, G, P[0] - 0.05, P[1] + 0.05, e - 0.16, e, P[2] - 0.05, P[3] + 0.05, K.metal, 'fblrd');
  { const a = r([P[0] - 0.05, P[1] + 0.05, P[2] - 0.05, P[3] + 0.05], e), b = r(Q, t); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.oquad(a[i], a[j], b[j], b[i], K.metal, G.dir(D[i][0], 1, D[i][1])); } }
  if (near) for (const [s, n] of [[1, 24], [-1, 24]]) for (let i = 1; i < n; i++) { // standing seams on the two long slopes, cut off by the hips
    const u = P[0] + ((P[1] - P[0]) * i) / n, f = Math.min(1, u < Q[0] ? (u - P[0]) / (Q[0] - P[0]) : u > Q[1] ? (P[1] - u) / (P[1] - Q[1]) : 1), c0 = z + s * 5.7, c1 = z + s * (5.7 - 4.5 * f); B.oquad(G(u - 0.03, e + 0.03, c0), G(u + 0.03, e + 0.03, c0), G(u + 0.03, e + (t - e) * f + 0.03, c1), G(u - 0.03, e + (t - e) * f + 0.03, c1), K.seam, G.dir(0, 1, s)); }
  B.use('glass'); B.pat = near ? 3 : 0; box(B, G, Q[0] + 0.05, Q[1] - 0.05, 505.5, 506.75, Q[2] + 0.05, Q[3] - 0.05, K.clear, 'fblr'); B.pat = DRESSED; B.use('paint'); { const o = [Q[0] - 0.12, Q[1] + 0.12, Q[2] - 0.12, Q[3] + 0.12]; box(B, G, ...o.slice(0, 2), 506.75, 506.9, ...o.slice(2), K.cloth, 'fblrd'); const a = r(o, 506.9), top = G(m, 507.25, z); for (let i = 0; i < 4; i++) B.otri(a[i], a[(i + 1) % 4], top, K.cloth, G.dir(D[i][0], 3, D[i][1])); }
  // lift house on the north slope and the two lower parts beside it, mast
  B.use('paint'); box(B, G, m - 1.75, m + 1.1, 499.4, 503.72, -23.1, z - 3.0, K.matt, 'fblrt', K.metal); box(B, G, m - 3.05, m + 2.85, 499.4, 502.18, -22.7, z - 4.6, K.matt, 'fblrt', K.metal); box(B, G, -51.85, -51.77, 499.6, 506.5, -24.0, -23.92, K.iron, near ? 'fblr' : 'f');
}

/** Footbridge over the lane from a terrace to the level of the upper town. */
function bridge({ B, near }, G, [a, b, far], c0) {
  B.F = G; B.use('stone'); B.pat = DRESSED; box(B, G, a, b, 494.4, 494.75, far, c0, K.pale, 'fblrd'); box(B, G, a, b, 494.75, 494.75, far, c0, K.paving, 't'); B.use('paint');
  for (const u of [a + 0.05, b - 0.05]) { box(B, G, u - 0.03, u + 0.03, 495.74, 495.8, far, c0, K.iron, 'lrtd'); if (near) for (let i = 0, n = 48; i <= n; i++) { const c = far + ((c0 - far) * i) / n, e = i % 8 ? 0.012 : 0.03; box(B, G, u - 0.012, u + 0.012, 494.75, 495.74, c - e, c + e, K.iron, 'lr'); } else box(B, G, u, u, 495.2, 495.26, far, c0, K.iron, 'lr'); }
}

/** Life on the terrace of the front: parasols of the café in the south half, tubs with shrubs that part it off, an awning, lamps. */
function cafe(ctx, G) {
  const { B, near } = ctx, y = CN.terrace; B.F = G; B.use('paint'); B.pat = DRESSED;
  const parasol = (u, c, half, lo, hi, n) => { const P = Array.from({ length: n }, (_, i) => { const a = (Math.PI * 2 * (i + 0.5)) / n, r = half / Math.cos(Math.PI / n); return G(u + r * Math.cos(a), lo, c + r * Math.sin(a)); }), top = G(u, hi, c); for (let i = 0; i < n; i++) { const q = P[(i + 1) % n]; B.otri(P[i], q, top, K.cloth, [0, 1, 0]); if (near) { const d = [P[i], q].map((p) => [p[0], p[1] - 0.22, p[2]]); B.oquad(P[i], q, d[1], d[0], K.cloth, [(P[i][0] + q[0]) / 2 - top[0], 0, (P[i][2] + q[2]) / 2 - top[2]]); } } box(B, G, u - 0.05, u + 0.05, y, hi, c - 0.05, c + 0.05, K.iron, 'fblr'); };
  parasol(-3.9, -9.2, 3.2, 497.75, 499.6, 4); parasol(-3.6, -3.75, 2.9, 497.75, 499.5, 4); parasol(-6.3, -15.2, 1.6, 497.3, 498.2, 8); parasol(-3.2, -15.4, 1.6, 497.3, 498.2, 8);
  B.oquad(G(-11.0, 497.1, -4.9), G(-11.0, 497.1, -0.85), G(-7.9, 496.95, -0.85), G(-7.9, 496.95, -4.9), K.red, [0, 1, 0]); if (near) for (const c of [-4.8, -0.95]) box(B, G, -7.98, -7.9, y, 496.95, c - 0.04, c + 0.04, K.iron, 'fblr');
  const tubs = [[-9.0, -17.6], [-7.6, -17.75], [-6.2, -17.8], [-4.8, -17.75], [-3.5, -18.0], [-2.3, -18.6], [-1.4, -19.6], [-1.2, -21.0]];
  for (const [u, c] of tubs) { B.use('stone'); box(B, G, u - 0.6, u + 0.6, y, y + 0.5, c - 0.25, c + 0.25, K.wood, 'fblrt'); B.use('paint'); if (near) for (const d of [-0.3, 0.3]) { const [x, , z] = G(u + d, 0, c), r = 0.32 + 0.12 * hash(Math.round(u * 9), Math.round(d * 9)); revolve(B, x, z, [[r * 0.7, y + 0.45], [r, y + 0.7], [r * 0.8, y + 1.0], [r * 0.2, y + 1.2]], 7, K.bush, { rot: u, colFn: (i) => (i ? K.leaf : K.bush) }); } else box(B, G, u - 0.55, u + 0.55, y + 0.5, y + 1.05, c - 0.25, c + 0.25, K.bush, 'fblrt'); }
  if (near) for (const [u, c, along] of [[-3.0, -28.2, 0], [-3.9, -22.0, 1], [-91.9, -22.0, 1], [-91.9, -7.3, 1]]) { const [a, b] = along ? [0.09, 0.65] : [0.8, 0.09]; box(B, G, u - 0.05, u + 0.05, 494.7, 498.0, c - 0.05, c + 0.05, K.iron, 'fblr'); box(B, G, u - a, u + a, 498.0, 498.12, c - b, c + b, K.iron, 'fblrtd'); }
}

export function buildConservatoire(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, G = cnFrame(), [E, W] = CN.heads, [r0, r1] = CN.hall.runs, [cn, cs] = CN.hall.c;
  buildFront(ctx, edge(G, CN.front)); // (its north end stands back by 7 cm)
  B.F = G; B.use('stone'); B.pat = DRESSED; box(B, G, -0.05, -0.05, CN.street, CF.floor + 0.05, -29.7, E.c[1], K.stone, 'r'); // its foot, where the ground falls to the street in the south
  for (const [run, first] of [[r0, CN.hall.first[0]], [r1, CN.hall.first[1]]]) { for (const north of [false, true]) hallSide(ctx, G, run, first, north); hallRoof(ctx, G, run, run === r1); }
  for (const north of [false, true]) pavilionSide(ctx, G, north); pavilionRoof(ctx, G);
  // both ends of the heads; the sides that look into the angles beside the halls are plain
  const street = { foot: { y0: 479.3, y1: 481.9 }, low: { y0: 482.7, y1: 485.75, arch: true, depth: 0.2 } };
  headEnd(ctx, G, [[E.u[0], E.c[1]], [E.u[1], E.c[1]]], { y0: CN.street, axes: [3.25, 5.85, 8.45], mid: [1.62, 9.95], out: 0.43, ...street }); headEnd(ctx, G, [[0, E.c[0]], [E.u[0] - 0.15, E.c[0]]], { y0: 483.4, axes: [3.25, 5.97, 8.85] });
  headEnd(ctx, G, [[W.u[0], W.c[1]], [W.u[1], W.c[1]]], { y0: 478.4, axes: [2.67, 5.27, 7.87], mid: [1.05, 9.5], out: 0.4, ...street }); headEnd(ctx, G, [[W.u[1], W.c[0]], [W.u[0], W.c[0]]], { y0: 484.0, axes: [2.65, 5.25, 7.85] });
  for (const [u, s, c0, c1, y0, k] of [[E.u[0], 'l', cs, E.c[1], CN.street, 0], [E.u[0], 'l', E.c[0], cn, CN.lane, 0], [W.u[1], 'r', cs, W.c[1], CN.street, 0], [W.u[1], 'r', W.c[0], cn, CN.lane, 0]]) { B.F = G; B.use('stone'); B.pat = near ? ASH : DRESSED; box(B, G, u, u, y0, 494.44, c0, c1, K.stone, s); B.pat = DRESSED; const o = s === 'l' ? -0.8 : 0.8, v = [u, u + o]; box(B, G, Math.min(...v), Math.max(...v), 494.44, CF.eaves, c0 - (c0 < -20 ? 0.8 : -0.4), c1 + (c1 > -4 ? 0.8 : -0.4), K.light, near ? 'fblrtd' : 'fblrt'); }
  westFront(ctx, G); terrace(ctx, G, E, false, CN.bridges[0]); terrace(ctx, G, W, true, CN.bridges[1]); hallEnd(ctx, G, false); hallEnd(ctx, G, true);
  bridge(ctx, G, CN.bridges[0], E.c[0] + 0.7); bridge(ctx, G, CN.bridges[1], W.c[0] + 0.7); cafe(ctx, G);
  B.pat = 0; B.F = null; return B;
}

/** West front to the garden: five windows in each storey, two pilasters beside the middle one, a door under a gable; the street climbs along it by 5.6 m. */
function westFront(ctx, G) {
  const { B, near } = ctx, { u: [u0], c: [cn, cs] } = CN.heads[1], run = [[u0, cn], [u0, cs]], L = cs - cn, m = L / 2, at = [-8.25, -4.4, 0, 4.4, 8.25].map((x) => m + x), up = { w: 1.9, cols: 2, rows: 2, barW: 0.045, trimW: 0.24, sill: false, depth: 0.42 };
  const Q = front(ctx, G, run, { y0: 478.4, y1: 493.98, style: ASHLAR, rows: [{ at: [at[0], at[1], at[3], at[4]], y0: CF.sill, y1: 489.75, ...up }, { at: [m], y0: 487.75, y1: 490.0, ...up }, { at, y0: CF.upper, y1: 493.35, ...up }, { at: at.slice(3), w: 2.1, y0: 482.6, y1: 485.8, arch: true, cols: 2, rows: 2, barW: 0.045, bar: K.steel, trimW: 0.18, sill: false, depth: 0.5 }, { at: [m], w: 2.0, y0: 482.0, y1: 485.9, arch: true, kind: 'door', leaf: K.steel, trimW: 0.2, depth: 0.6 }] });
  ledge(ctx, Q, 6.0, L, 482.4, 0.2, 0.3); for (const [a, b] of [[0, m - 2.85], [m + 2.85, L]]) ledge(ctx, Q, a, b, 487.05, 0.16, 0.36); ledge(ctx, Q, 0, L, 490.55, 0.12, 0.26);
  B.F = Q; B.use('stone'); B.pat = near ? ASH : DRESSED; for (const [a, b] of [[0.1, 1.15], [L - 1.15, L - 0.1]]) box(B, Q, a, b, 487.05, 493.9, 0, 0.11, K.stone, 'flr'); for (const s of [-1, 1]) { const u = m + s * 2.35; B.use('stone'); B.pat = near ? ASH : DRESSED; box(B, Q, u - 0.42, u + 0.42, 481, 493.3, 0, 0.25, K.stone, 'flr'); B.pat = DRESSED; box(B, Q, u - 0.6, u + 0.6, 493.3, 493.7, 0, 0.44, K.light, near ? 'flrtd' : 'f'); }
  const X = [[-1.75, 486.95], [-1.2, 486.95], [0, 487.7], [1.2, 486.95], [1.75, 486.95]], P = near ? [[-0.42, 0], [-0.3, 0.3], [-0.18, 0.42], [0, 0.46], [0.1, 0]] : [[-0.4, 0], [0, 0.44], [0.1, 0]]; grid(B, Q, X.map(([s, y]) => P.map(([dy, c]) => [m + s, y + dy, c])), K.light); cornice(ctx, Q, 0, L);
}
