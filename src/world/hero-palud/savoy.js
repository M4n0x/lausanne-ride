// Hôtel Royal Savoy (1909, w19), Avenue d'Ouchy: the two street-side wings, the middle part and the tower pavilion with its round corner turrets, north and garden side. Owner: hero-palud.
// The surveyed volume and its brown roofs stay (block 2192, with the later house to the south); new are the walls with their windows, the turrets, battlements and the porch.
// Wall planes, floors (balconies), eaves, turrets, porch: 2025 laser survey. Windows, colours, stone ground floor, frieze, tower front: free photos from the avenue and the garden.
// No photo shows the porch from close by or the two short ends, the garden front only from afar (its windows have no stone frames here): glazed arches between stone piers, and the windows of the street front.
// Frame: u along the street front to the south-west, y up, c outward to the street (north-west).
import { box, planeFan, makeFrame, rgb } from './geom.js';
import { band, railing } from './kit.js';
import { front, rectRing, spin, strips, edge, runLength } from './fronts.js';

const L = Math.hypot(57.9, 27.3), T = [-57.9 / L, -27.3 / L];
export const SV = {
  frame: { o: [-391.7, 319.3], t: T, n: [-T[1], T[0]] }, base: 409.4, stone: 415.95, floors: [416.25, 419.7, 423.1, 426.5], eave: 429.95, deck: 437.35,
  // surveyed wall lines that go (they stand under the edge of the eaves)
  gone: [[[0.1, -1.4], [12.4, -1.3]], [[12.4, -1.3], [12.4, -6.2]], [[12.4, -6.2], [15.6, -6.0]], [[15.6, -6.1], [15.6, -3.8]], [[15.6, -3.8], [51.6, -3.5]], [[51.6, -3.5], [51.6, -5.9]], [[51.6, -5.8], [54.1, -5.8]], [[54.1, -5.8], [54.1, -1.0]], [[54.1, -1.0], [67.1, -0.9]], [[67.1, -0.9], [67.3, -24.3]], [[67.3, -24.3], [0.3, -24.8]], [[0.3, -24.8], [0.1, -1.4]]],
  tower: { u: [25.0, 42.0], mid: [30.4, 36.6], cN: -3.4, cM: -4.0, cS: -23.9, shaft: [29.95, 37.25, -11.55, -4.0], eave: 441.75, glazed: [26.0, 40.8, -19.5, -12.0], turrets: [[25.1, -3.5, true], [41.9, -3.5, true], [30.3, -3.75, false], [36.7, -3.75, false], [25.2, -23.6, true], [41.6, -23.6, true]] },
  porch: { u: [25.2, 42.3], c: 1.85, back: -3.4, y: 416.55, floor: 411.9 },
};
export const svFrame = () => makeFrame(SV.frame.o, SV.frame.t, SV.frame.n);
export const svHide = () => { const F = svFrame(); return [...strips(F, SV.gone, 0.35, 0.35), ...[[24.9, 43.1, -5.1, -3.45], [26.4, 27.2, -22.8, -4.3], [41.1, 41.95, -22.8, -4.3], [28.6, 38.6, -3.6, -2.9], [28.7, 29.3, -12.95, -3.2], [37.9, 38.5, -12.95, -3.2], [28.6, 38.6, -13.1, -12.5], [24.6, 42.8, -3.3, 2.7]].map((r) => rectRing(F, r))]; };

const K = { wall: rgb('#e4d2a5'), trim: rgb('#d2ccbd'), stone: rgb('#a9a397'), stoneT: rgb('#bdb7a9'), frieze: rgb('#d6b795'), bar: rgb('#efece2'), tile: rgb('#5a4238'), iron: rgb('#26282a'), leaf: rgb('#4a3526'), soffit: rgb('#8b6f55'), sign: rgb('#8d7440'), glassy: rgb('#6f7f86') };
const S = { pat: -1, col: K.wall, trim: K.trim, bar: K.bar, reveal: K.trim }, G = { pat: 4, col: K.stone, trim: K.stoneT, bar: K.bar, reveal: K.stoneT };
const tall = (at, k, w = 1.25, more = {}) => ({ at, w, y0: SV.floors[k] + 0.06, y1: SV.floors[k] + 2.35, cols: 2, rows: 2, barW: 0.035, trimW: 0.2, sill: false, ...more });
const top = (at, w = 1.25) => tall(at, 3, w, { arch: true, rise: w / 2.4, seg: 4, trimSeg: 4 });
const ground = (at, w = 1.3) => ({ at, w, y0: 412.7, y1: 415.1, arch: true, rise: 0.4, cols: 2, rows: 3, barW: 0.035, trimW: 0.22, seg: 4, trimSeg: 4 });

/** Stone foot, plaster above, cornice under the eaves. `free` = the arched top windows whose gaps carry the frieze. */
function side(ctx, F, run, { low = [], rows = [], tops = [], bal = [], y1 = SV.eave, base = SV.base, plain = false }) {
  const { B, near } = ctx, l = runLength(run); front(ctx, F, run, { y0: base, y1: SV.stone, style: G, rows: low });
  const Q = front(ctx, F, run, { y0: SV.stone, y1, style: S, rows: [...(plain ? rows.map((r) => ({ ...r, trim: false })) : rows), ...(tops.length ? [top(tops)].map((r) => (plain ? { ...r, trim: false } : r)) : [])], bands: [[SV.stone - 0.1, SV.stone + 0.12, 0.14, K.trim], ...(y1 > 429 ? [[SV.floors[3] - 0.15, SV.floors[3], 0.08, K.trim], [y1 - 0.35, y1, 0.3, K.trim]] : [])] });
  if (tops.length) { B.F = Q; B.use('paint'); B.pat = 0; const e = [0, ...tops.flatMap((u) => [u - 0.95, u + 0.95]), l]; for (let i = 0; i + 1 < e.length; i += 2) if (e[i + 1] - e[i] > 0.3) box(B, Q, e[i], e[i + 1], 427.75, 428.95, 0, 0.03, K.frieze, 'f'); }
  for (const [u, y] of bal) { B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, u - 1.0, u + 1.0, y - 0.16, y, 0, 0.62, K.trim, near ? 'flrtd' : 'fd'); if (near) { railing(ctx, Q, [[u - 0.96, 0.58], [u + 0.96, 0.58]], y, 0.92, K.iron, 0.48); for (const x of [u - 0.96, u + 0.96]) box(B, Q, x - 0.015, x + 0.015, y + 0.86, y + 0.92, 0, 0.58, K.iron, 'lr'); } }
  return Q;
}
const every = (us, ks = [0, 1, 2]) => ks.map((k) => tall(us, k)), rails = (us, ks = [0, 1, 2, 3]) => us.flatMap((u) => ks.map((k) => [u, SV.floors[k]]));
/** Group of n lights under one lintel. */
const lights = (u, y0, y1, w, n, more = {}) => ({ at: [u], w, y0, y1, mull: n - 1, post: 0.09, cols: 1, rows: 1, barW: 0.035, trimW: 0.16, ...more });

function tower(ctx) {
  const { B, near } = ctx, F = svFrame(), W = SV.tower, [u0, u1] = W.u, [m0, m1] = W.mid, f = SV.floors, D = SV.deck;
  const flank = (run, low = []) => { const l = runLength(run), a = l / 2, two = (y, h, o = {}) => ({ at: [a - 0.95, a + 0.95], w: 1.3, y0: y, y1: y + h, mull: 1, post: 0.06, cols: 1, rows: 1, transom: 0.68, barW: 0.03, trimW: 0.14, sill: true, ...o });
    side(ctx, F, run, { low, y1: D, rows: [two(f[0] + 0.3, 2.3), two(f[1] + 0.3, 2.3), two(f[2] + 0.3, 2.3), two(f[3] + 0.3, 2.3), two(430.0, 2.0, { arch: true, rise: 0.5, seg: 4, trimSeg: 4, transom: null, mull: 0 }), lights(a, 433.4, 435.6, 3.6, 5, { transom: 0.5, sill: true })] });
    const Q = edge(F, run); B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, 0, l, D - 0.25, D + 0.02, 0, 0.35, K.trim, 'flrtd'); if (near) for (let i = 0, n = Math.round(l / 0.62); i < n; i++) box(B, Q, (i + 0.25) * (l / n), (i + 0.75) * (l / n), D - 0.75, D - 0.25, 0, 0.28, K.trim, 'fl'); railing(ctx, Q, [[0, 0.05], [l, 0.05]], D, 0.95, K.iron, 0.6); };
  const middle = (run, back) => { const l = runLength(run), a = l / 2, w = 3.7; side(ctx, F, run, { y1: back ? D : W.eave, rows: [lights(a, f[0] + 0.5, f[0] + 2.4, w, 4, { transom: 0.6 }), lights(a, f[1] + 0.5, f[1] + 2.4, w, 4, { transom: 0.6 }), lights(a, f[2] + 0.5, f[2] + 2.4, w, 4, { transom: 0.6 }), lights(a, 426.9, 431.9, w, 4, { transom: 0.55, rows: 4 }), ...(back ? [lights(a, 433.4, 435.6, w, 5)] : [lights(a, 438.35, 440.5, w, 5, { transom: 0.5 })])] });
    if (!back) { const Q = edge(F, run); B.F = Q; B.use('paint'); box(B, Q, 0.9, l - 0.9, 433.1, 435.0, 0, 0.05, K.trim, 'flrtd'); box(B, Q, 1.2, l - 1.2, 433.35, 434.75, 0.05, 0.07, K.sign, 'f'); } };
  flank([[u0, W.cN], [m0, W.cN]]); flank([[m1, W.cN], [u1, W.cN]]); middle([[m0, W.cM], [m1, W.cM]], false);
  for (const [u, s] of [[m0, 'r'], [m1, 'l']]) { B.F = F; B.use('stone'); B.pat = 0; box(B, F, u, u, SV.base, D, W.cM, W.cN, K.wall, s); }
  // garden side
  flank([[u1, W.cS], [m1, W.cS]]); flank([[m0, W.cS], [u0, W.cS]]); middle([[m1, W.cS - 0.02], [m0, W.cS - 0.02]], true);
  { const Q = edge(F, [[m1, W.cS], [m0, W.cS]]); B.F = Q; B.use('stone'); box(B, Q, 0, m1 - m0, D - 0.25, D + 0.02, 0, 0.35, K.trim, 'flrtd'); railing(ctx, Q, [[0, 0.05], [m1 - m0, 0.05]], D, 0.95, K.iron, 0.6); }
  // the sides above the roofs of the middle part, the terrace, the shaft under the pyramid
  front(ctx, F, [[u0, W.cS], [u0, W.cN]], { y0: 429.6, y1: D, style: S, rows: [{ at: [4, 16.5], w: 1.2, y0: 433.6, y1: 435.6, trimW: 0.15 }] }); front(ctx, F, [[u1, W.cN], [u1, W.cS]], { y0: 429.6, y1: D, style: S, rows: [{ at: [4, 16.5], w: 1.2, y0: 433.6, y1: 435.6, trimW: 0.15 }] });
  B.F = F; B.use('stone'); B.pat = 0; for (const [a, b, c, d] of [[u0, W.shaft[0], W.cS, W.cN], [W.shaft[1], u1, W.cS, W.cN], [W.shaft[0], W.shaft[1], W.cS, W.shaft[2]]]) box(B, F, a, b, D - 0.02, D + 0.03, c, d, K.stoneT, 't');
  box(B, F, u0, u0 + 0.7, D, D + 0.83, W.cS, W.cN, K.wall, 'lrtfb');
  const [a, b, c, d] = W.shaft, up = [lights(1.9, 438.35, 440.5, 2.2, 3, { transom: 0.5 }), lights((d - c) - 1.9, 438.35, 440.5, 2.2, 3, { transom: 0.5 })];
  front(ctx, F, [[b, d], [b, c]], { y0: D - 0.1, y1: W.eave, style: S, rows: up }); front(ctx, F, [[a, c], [a, d]], { y0: D - 0.1, y1: W.eave, style: S, rows: up }); front(ctx, F, [[b, c], [a, c]], { y0: D - 0.1, y1: W.eave, style: S, rows: [lights((b - a) / 2, 438.35, 440.5, 3.7, 5, { transom: 0.5 })] });
  // glazed storey on the terrace behind the pyramid (2015), flat roof
  { const [p, q, r, v] = W.glazed, y = 440.75; B.F = F; B.use('paint'); box(B, F, p, q, y - 0.22, y, r, v, K.stoneT, 'fblrtd'); B.use('glass'); box(B, F, p + 0.4, q - 0.4, D, y - 0.22, r + 0.4, v - 0.4, K.glassy, 'fblr');
    if (near) { B.use('paint'); for (let i = 0; i <= 8; i++) { const u = p + 0.4 + ((q - p - 0.8) * i) / 8; box(B, F, u - 0.04, u + 0.04, D, y - 0.22, r + 0.34, r + 0.4, K.iron, 'b'); } } }
  B.F = F; B.use('paint'); box(B, F, 29.0, 38.2, W.eave - 0.15, W.eave + 0.03, -12.8, -3.3, K.soffit, 'fblrd');
  // round turrets: corbelled out under the attic, the outer ones with a pointed roof
  for (const [u, c, roof] of W.turrets) {
    spin(ctx, F, u, c, [[0.12, 431.6], [0.4, 432.3], [0.62, 432.5], [0.62, 432.8], [0.78, 433.0], [0.78, 433.3], [0.68, 433.35], [0.68, D + 0.55], [0.84, D + 0.7], [0.84, D + 1.0]], K.wall, 9, 'stone');
    if (roof) { spin(ctx, F, u, c, [[0.9, D + 0.98], [0.62, D + 1.7], [0.06, D + 3.7], [0.12, D + 3.85], [0.03, D + 4.0]], K.tile, 9); if (near) spin(ctx, F, u, c, [[0.03, D + 4.0], [0.012, D + 6.4]], K.iron, 4); } else spin(ctx, F, u, c, [[0.84, D + 1.0], [0.05, D + 1.15]], K.stoneT, 9, 'stone');
  }
}

function porch(ctx) {
  const { B, near } = ctx, F = svFrame(), P = SV.porch, [u0, u1] = P.u, s = { pat: 4, col: K.stone, trim: K.stoneT, bar: K.iron, reveal: K.stoneT }, arch = (u, w, h = 414.9, o = {}) => ({ at: [u], w, y0: P.floor + 0.05, y1: h, arch: true, rise: w / 2.6, cols: 4, rows: 3, barW: 0.03, trimW: 0.25, sill: false, seg: 6, trimSeg: 6, ...o });
  const plan = [[u0, P.back + 0.1], [u0, -2.5], [28.9, P.c], [37.9, P.c], [u1, -2.6], [u1, P.back + 0.1]], y0 = SV.base;
  front(ctx, F, [plan[0], plan[1]], { y0, y1: P.y, style: s }); front(ctx, F, [plan[4], plan[5]], { y0, y1: P.y, style: s });
  // the two carriage arches stand aslant, each under a round gable whose barrel roof runs back into the main one
  for (const r of [[plan[1], plan[2]], [plan[3], plan[4]]]) {
    const l = runLength(r), n = 8, arc = Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [l / 2 + (l / 2) * Math.cos(a), 416.2 + 2.75 * Math.sin(a)]; }), Q = front(ctx, F, r, { y0, y1: 419, style: s, outline: [[0, y0], [l, y0], ...arc], rows: [arch(l / 2, 3.5, 416.9, { rise: 1.5, cols: 5, rows: 3 })] });
    B.F = Q; B.use('roof'); B.pat = 0; for (let i = 0; i < n; i++) { const [p, q] = [arc[i], arc[i + 1]], up = Q.dir((p[0] + q[0] - l) / 2, (p[1] + q[1]) / 2 - 416, 0), o = (v, c) => Q(l / 2 + (v[0] - l / 2) * 1.05, v[1] + 0.12, c); B.oquad(o(p, 0.45), o(q, 0.45), o(q, -3.2), o(p, -3.2), K.tile, up); B.use('paint'); B.oquad(Q(p[0], p[1], 0.02), Q(q[0], q[1], 0.02), o(q, 0.45), o(p, 0.45), K.soffit, Q.dir(0, 0, 1)); B.use('roof'); }
  }
  front(ctx, F, [plan[2], plan[3]], { y0, y1: P.y, style: s, rows: [arch(1.55, 2.0), arch(4.5, 2.6, 415.0, { kind: 'door', leaf: K.leaf, panes: 1 }), arch(7.45, 2.0)] });
  // brown tiled roof: one slope down from the tower, low flat ends beside it
  const slope = (c) => 418.7 - ((c + 3.35) * 2.9) / 7.35, oq = (p, q, r, t) => { B.F = F; B.use('roof'); B.pat = 0; B.oquad(...[p, q, r, t].map((v) => F(...v)), K.tile, [0, 1, 0]); };
  oq([28.0, slope(-3.35), -3.35], [39.6, slope(-3.35), -3.35], [39.6, slope(4), 4], [28.0, slope(4), 4]); oq([28.0, 418.6, -3.35], [28.0, slope(1.5), 1.5], [25.4, 417.0, 0.6], [25.4, 417.4, -3.35]); oq([39.6, 418.6, -3.35], [39.6, slope(1.5), 1.5], [42.1, 417.0, 0.6], [42.1, 417.4, -3.35]);
  B.use('paint'); box(B, F, 28.0, 39.6, slope(4) - 0.22, slope(4) + 0.02, 1.8, 4.0, K.soffit, 'flrd');
  for (const [a, b] of [[22.6, 25.5], [42.0, 44.4]]) { B.use('roof'); box(B, F, a, b, 415.9, 416.15, -4.8, -2.3, K.tile, 'fblrt'); B.use('stone'); box(B, F, a + 0.3, b - 0.3, SV.base, 415.9, -4.8, -2.55, K.stone, 'flr'); }
}

export function buildSavoy(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = svFrame(), e = SV.eave, W = SV.tower;
  // street front: wing, middle, tower, middle, wing
  const two = [2.8, 7.9]; side(ctx, F, [[0.95, -2.6], [11.6, -2.6]], { low: [ground(two)], rows: every(two), tops: two, bal: rails(two) }); side(ctx, F, [[55.0, -2.3], [66.2, -2.3]], { low: [ground([3.0, 8.2])], rows: every([3.0, 8.2]), tops: [3.0, 8.2], bal: rails([3.0, 8.2]) });
  side(ctx, F, [[11.6, -2.6], [11.6, -4.85]], {}); side(ctx, F, [[55.0, -4.75], [55.0, -2.3]], {});
  const mid = [2.4, 6.4, 10.4]; side(ctx, F, [[11.6, -4.85], [25.0, -4.85]], { low: [ground(mid, 1.6)], rows: every(mid), tops: mid, bal: rails(mid, [1, 2]) }); side(ctx, F, [[42.0, -4.75], [55.0, -4.75]], { low: [ground(mid, 1.6)], rows: every(mid), tops: mid, bal: rails(mid, [1, 2]) });
  B.F = F; B.use('stone'); B.pat = 0; for (const [u, s] of [[W.u[0], 'l'], [W.u[1], 'r']]) box(B, F, u, u, SV.base, SV.deck, -4.9, W.cN, K.wall, s);
  // ends and garden front
  const end = [2.6, 6.8, 11.0, 15.2, 19.2]; side(ctx, F, [[66.2, -2.3], [66.4, -24.2]], { plain: true, low: [ground(end)], rows: every(end), tops: end, bal: rails([6.8, 15.2], [1, 2]) }); side(ctx, F, [[0.95, -24.6], [0.95, -2.6]], { plain: true, low: [ground(end)], rows: every(end), tops: end, bal: rails([6.8, 15.2], [1, 2]) });
  const g2 = [2.7, 8.2]; side(ctx, F, [[66.4, -24.2], [55.0, -24.4]], { plain: true, rows: every(g2), tops: g2, bal: rails(g2, [1, 3]) }); side(ctx, F, [[12.0, -24.7], [0.95, -24.6]], { plain: true, rows: every(g2), tops: g2, bal: rails(g2, [1, 3]) });
  side(ctx, F, [[55.0, -23.7], [42.0, -23.7]], { plain: true, rows: every(mid), tops: mid, bal: rails(mid, [1, 2]) }); side(ctx, F, [[25.0, -23.7], [12.0, -23.9]], { plain: true, rows: every(mid), tops: mid, bal: rails(mid, [1, 2]) });
  B.F = F; B.use('stone'); for (const [u, a, b, s] of [[55.0, -24.4, -23.7, 'l'], [12.0, -24.7, -23.9, 'r'], [42.0, -23.9, -23.7, 'r'], [25.0, -23.9, -23.7, 'l']]) box(B, F, u, u, SV.base, e, a, b, K.wall, s);
  // boarded underside of the eaves, which stand out over the walls
  B.use('paint'); for (const [a, b, c, d] of [[0.1, 12.4, -2.65, -1.35], [54.1, 67.1, -2.35, -0.95], [12.4, 15.6, -6.1, -4.8], [15.6, 25.0, -4.9, -3.7], [42.0, 51.6, -4.8, -3.55], [51.6, 54.1, -5.9, -4.7], [0.1, 1.0, -24.7, -2.6], [66.1, 67.2, -24.3, -2.3], [0.3, 67.2, -24.75, -23.6]]) box(B, F, a, b, e - 0.02, e + 0.05, c, d, K.soffit, 'fblrd');
  B.use('roof'); for (const [a, b] of [[15.6, 25.0], [42.0, 51.6]]) B.oquad(F(a, e + 0.06, -3.6), F(b, e + 0.06, -3.55), F(b, 431.2, -4.35), F(a, 431.2, -4.4), K.tile, [0, 1, 0]);   // (the edge of the roof, one strip along the whole front in the survey)
  tower(ctx); porch(ctx); B.F = null; return B;
}
