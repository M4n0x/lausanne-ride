// Maison Mercier (1898-1900, w19), Rue du Grand-Chêne 8 / Promenade Derrière-Bourg: white neo-Gothic stone house above the Flon, with three pointed towers, six tall gables
// and dormers. Owner: hero-palud. The surveyed walls' lines, the mansard roof and the low wings stay (part of block 992); new are the stone fronts to the street, to the west and
// to the Flon with their windows, the towers, gables, pinnacles and dormers. Storeys, gables, towers, dormers: 2025 laser survey. Windows, roofs, balconies: free photos
// from the street, the Grand-Pont and the Flon. The real shops stay (keepShops).
// Frame: u along the street front to the west, y up, c to the north (the Flon); the street front looks to -c.
import { box, bandAlong, makeFrame, rgb } from './geom.js';
import { wall, railing } from './kit.js';
import { edge, front, openings, rectRing, runLength, squareRoof, spin, strips } from './fronts.js';

const L = Math.hypot(58, 8.4), T = [-58 / L, -8.4 / L];
export const MM = {
  frame: { o: [-183.7, -616.4], t: T, n: [-T[1], T[0]] }, eave: 515.0, terrace: 504.1, floors: [504.55, 508.0, 511.55],
  // left end first, seen from outside: street, west, Flon; `low`: the front goes on below the terrace
  runs: { street: [[52.7, 0], [26.75, 0]], west: [[54.9, 27.25], [52.7, 0]], flon: [[30.1, 27.2], [54.9, 27.25]] },
  gables: { street: [3.9, 23.1], west: [3.55, 23.7], flon: [3.7, 21.1] }, towers: { street: 8.1, west: 13.6, flon: 16.45 }, dormers: { street: [12.0, 15.1, 18.2], west: [8.4, 19.3], flon: [7.9, 10.4, 12.9] },
  gable: { half: 3.35, apex: 522.6, top: 524.6 }, tower: { half: 2.15, out: 1.55, axis: 0.3, eave: 519.05, tip: 529.2 },
};
export const mmFrame = () => makeFrame(MM.frame.o, MM.frame.t, MM.frame.n);
export const mmHide = () => { const F = mmFrame(), keep = (ring) => ({ ring, keepShops: true }); return [keep(rectRing(F, [26.8, 72.6, -1.6, 1.4])), keep(rectRing(F, [30.15, 75.15, 26.75, 28.9])), ...strips(F, [MM.runs.west, [[59.9, 27.2], [57.7, 0]]], 0.4, 0.4).map(keep)]; };

const K = { stone: rgb('#c6c2b5'), trim: rgb('#d6d2c6'), low: rgb('#bab5a8'), bar: rgb('#54412f'), tile: rgb('#74402f'), dark: rgb('#4d3a30'), copper: rgb('#6fae99'), iron: rgb('#2a2d2e'), door: rgb('#3f3024') };
const S = { pat: 1, col: K.stone, trim: K.trim, bar: K.bar, reveal: K.trim }, G = { ...S, col: K.low };
const win = (at, y0, h, w = 1.15, o = {}) => ({ at, w, y0, y1: y0 + h, cols: 2, rows: 1, barW: 0.04, trimW: 0.14, ...o });

/** Tall gable over the eaves: two windows and one above, coping, stepped top, its roof running back into the mansard. */
function gable(ctx, Q, u) {
  const { B, near } = ctx, g = MM.gable, e = MM.eave, c = 0.22, h = g.half, P = [[u - h, e - 0.1], [u + h, e - 0.1], [u + h, e + 0.5], [u + 0.75, g.apex], [u - 0.75, g.apex], [u - h, e + 0.5]];
  wall(ctx, Q, u - h, u + h, e - 0.1, g.apex, { ...S, c }, openings([win([u - 0.85, u + 0.85], e + 0.75, 2.1, 1.0, { arch: true, rise: 0.4, seg: 4, trimSeg: 4 }), win([u], e + 4.0, 1.3, 0.8, { trimW: 0.1 })], 0), P);
  B.F = Q; B.use('stone'); B.pat = 0; bandAlong(B, Q, [P[3], P[2]], 0.34, 0.3, K.trim, { c: c - 0.1 }); bandAlong(B, Q, [P[5], P[4]], 0.34, 0.3, K.trim, { c: c - 0.1 });
  for (const s of [-1, 1]) B.oquad(Q(u + s * h, e + 0.5, c), Q(u + s * 0.75, g.apex, c), Q(u + s * 0.75, g.apex, -3.4), Q(u + s * h, e + 0.5, -0.4), K.dark, Q.dir(s, 0.6, 0));
  box(B, Q, u - 0.62, u + 0.62, g.apex - 0.3, g.top - 0.55, -0.75, c + 0.08, K.stone, 'fblr'); box(B, Q, u - 0.85, u + 0.85, g.top - 0.55, g.top - 0.3, -0.95, c + 0.25, K.trim, 'fblrtd'); box(B, Q, u - 0.5, u + 0.5, g.top - 0.3, g.top, -0.6, c, K.trim, 'fblrt');
  if (near) { box(B, Q, u - 1.75, u + 1.75, e + 3.55, e + 3.75, c, c + 0.3, K.trim, 'flrtd'); for (const s of [-1, 1]) box(B, Q, u + s * (h - 0.25) - 0.2, u + s * (h - 0.25) + 0.2, e + 0.4, e + 1.7, c - 0.3, c + 0.2, K.trim, 'flrt'); }
}
/** Oriel tower from the terrace up: windows on three sides, open top storey, steep patterned roof with a copper tip. */
function tower(ctx, Q, u, from) {
  const { B, near } = ctx, t = MM.tower, h = t.half, d = t.out, f = MM.floors, y1 = t.eave;
  const side = (r, w2) => { const q = edge(Q, r), l = runLength(r), m = l / 2; front(ctx, Q, r, { y0: from, y1, style: S, rows: w2 ? [...f.map((y) => win([m - 0.72, m + 0.72], y + 0.3, 2.1, 0.95)), win([m - 1.05, m, m + 1.05], 515.7, 2.2, 0.72, { arch: true, seg: 3, trimSeg: 3, trimW: 0.1 })] : [...f.map((y) => win([m], y + 0.3, 2.1, 0.7)), win([m], 515.7, 2.2, 0.8, { arch: true, seg: 3, trimSeg: 3, trimW: 0.1 })], bands: [[507.45, 507.65, 0.14, K.trim], [511.0, 511.2, 0.14, K.trim], [514.85, 515.1, 0.25, K.trim], [y1 - 0.4, y1, 0.32, K.trim]] }); return q; };
  side([[u - h, 0], [u - h, d]], false); side([[u - h, d], [u + h, d]], true); side([[u + h, d], [u + h, 0]], false);
  B.F = Q; B.use('stone'); B.pat = 0; for (const [a, b, s] of [[u - h, u - h, 'l'], [u + h, u + h, 'r']]) box(B, Q, a, b, 514.5, y1, -2.2, 0, K.stone, s); box(B, Q, u - h, u + h, 515, y1, -2.25, -2.2, K.stone, 'b'); box(B, Q, u - 1.15, u + 1.15, y1, 521.05, -3.4, -0.6, K.dark, 'fblrt');   // (the roof behind the spire)
  for (const [a, b, z] of [[0, 0.5, 0.75], [0.5, 1.0, 0.45]]) box(B, Q, u - h + a, u + h - a, from - b, from - a, 0, d * z + 0.2, K.trim, 'flrd');
  const c = t.axis; box(B, Q, u - h - 0.3, u + h + 0.3, y1 - 0.02, y1 + 0.06, -2.5, d + 0.3, K.trim, 'fblrtd');
  squareRoof(ctx, Q, u, c, [[h + 0.25, y1 + 0.05], [h - 0.45, y1 + 1.1], [0.95, 524.0]], K.tile, 'roof', 0.72); squareRoof(ctx, Q, u, c, [[0.95, 524.0], [0.55, 526.0]], K.dark, 'roof', 0.72); squareRoof(ctx, Q, u, c, [[0.62, 526.0], [0.28, 527.1], [0.06, 527.6]], K.copper, 'paint', 0.8);
  spin(ctx, Q, u, c, [[0.05, 527.5], [0.22, 527.75], [0.05, 528.0], [0.03, t.tip]], K.copper, 6);
  if (near) { railing(ctx, Q, [[u - h - 0.5, d + 0.1], [u - h - 0.5, d + 0.75], [u + h + 0.5, d + 0.75], [u + h + 0.5, d + 0.1]], f[1], 0.95, K.iron, 0.6); box(B, Q, u - h - 0.55, u + h + 0.55, f[1] - 0.2, f[1], d - 0.1, d + 0.8, K.trim, 'flrtd'); }
  box(B, Q, u - 0.45, u + 0.45, y1 + 0.3, y1 + 1.5, d - 0.6, d + 0.15, K.trim, 'flrt');
}
/** Small stone dormer on the eaves with a pointed front. */
function dormer(ctx, Q, u) {
  const { B } = ctx, e = MM.eave, P = [[u - 0.95, e], [u + 0.95, e], [u + 0.95, e + 2.5], [u, e + 4.2], [u - 0.95, e + 2.5]]; wall(ctx, Q, u - 0.95, u + 0.95, e, e + 4.2, { ...S, c: 0.1 }, openings([win([u], e + 0.55, 2.0, 0.95, { arch: true, rise: 0.35, seg: 3, trimSeg: 3, trimW: 0.12 })], 0), P);
  B.F = Q; B.use('paint'); B.pat = 0; for (const s of [-1, 1]) { B.oquad(Q(u + s * 0.95, e, 0.1), Q(u + s * 0.95, e + 2.5, 0.1), Q(u + s * 0.95, e + 2.5, -1.3), Q(u + s * 0.95, e, -0.2), K.dark, Q.dir(s, 0, 0)); B.oquad(Q(u + s * 1.05, e + 2.4, 0.2), Q(u, e + 4.3, 0.2), Q(u, e + 4.3, -2.2), Q(u + s * 1.05, e + 2.4, -1.4), K.dark, Q.dir(s, 0.6, 0)); }
  spin(ctx, Q, u, 0.0, [[0.12, e + 4.2], [0.18, e + 4.45], [0.03, e + 5.0]], K.trim, 6, 'stone');
}

export function buildMercier(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = mmFrame(), f = MM.floors, t = MM.terrace, e = MM.eave;
  for (const [k, r] of Object.entries(MM.runs)) {
    const l = runLength(r), Q = edge(F, r), gs = MM.gables[k], ds = MM.dormers[k], tw = MM.towers[k];
    const gw = gs.flatMap((u) => [u - 1.15, u + 1.15]).filter((u) => Math.abs(u - tw) > 2.9), all = [...gw, ...ds];
    front(ctx, F, r, { y0: t, y1: e, style: S, rows: f.map((y, i) => win(all, y + 0.3, i === 2 ? 2.05 : 2.25, 1.15)), bands: [[507.45, 507.65, 0.14, K.trim], [511.0, 511.2, 0.14, K.trim], [e - 0.4, e, 0.4, K.trim]] });
    for (const u of gs) { gable(ctx, Q, u); if (near && Math.abs(u - tw) > 5) { B.F = Q; B.use('stone'); box(B, Q, u - 2.0, u + 2.0, f[2] - 0.2, f[2], 0, 0.7, K.trim, 'flrtd'); railing(ctx, Q, [[u - 1.95, 0.05], [u - 1.95, 0.66], [u + 1.95, 0.66], [u + 1.95, 0.05]], f[2], 0.92, K.iron, 0.65); } }
    for (const u of ds) dormer(ctx, Q, u); tower(ctx, Q, tw, k === 'west' ? t : 504.1);
    B.F = Q; B.use('stone'); B.pat = 0; for (const u of [0.25, l - 0.25]) box(B, Q, u - 0.28, u + 0.28, t, e, 0, 0.14, K.trim, 'flr');
  }
  // below the terrace, street side: shops (they stay), arcade storey, the door under the tower; on to the end of the low wing
  const arc = (a, y = 501.0) => win(a, y, 2.35, 1.0, { arch: true, seg: 3, trimSeg: 3, trimW: 0.12 });
  front(ctx, F, [[57.75, 0.2], [26.75, 0.4]], { y0: 477.5, y1: t, style: G, rows: [arc([1.4, 2.7, 4.0, 5.9, 7.2, 8.5, 12.3, 14.4, 16.5, 17.8, 19.9, 21.2, 23.3, 24.6, 26.7, 28.0, 29.3]), win([57.75 - 44.4], 496.7, 3.5, 1.7, { kind: 'door', leaf: K.door, arch: true, panes: 1, sill: false, trimW: 0.35, depth: 0.5 }), win([57.75 - 48.4], 496.9, 3.1, 2.8, { cols: 3, sill: false })], bands: [[500.35, 500.65, 0.3, K.trim], [t - 0.3, t, 0.4, K.trim]] });
  front(ctx, F, [[72.7, 0.6], [57.75, 0.2]], { y0: 477.5, y1: 500.4, style: G, rows: [], bands: [[500.1, 500.4, 0.25, K.trim]] });
  front(ctx, F, [[59.95, 27.2], [57.75, 0.2]], { y0: 497, y1: t, style: G, rows: [{ ...arc([2.0, 3.3, 4.6, 7.0, 8.3, 9.6, 12.2, 13.5, 14.8, 17.2, 18.5, 19.8, 22.4, 23.7, 25.0]), trim: false }], bands: [[t - 0.3, t, 0.35, K.trim]] });
  // side to the Flon: the storeys above the promenade (lower down another house stands before it), arcade under the terrace; the low wing goes on to the west
  const n0 = 30.1, bays = Array.from({ length: 9 }, (_, i) => 2.1 + i * 3.25), three = bays.flatMap((x) => [x - 0.98, x, x + 0.98]);
  front(ctx, F, [[n0, 27.2], [59.95, 27.2]], { y0: 477.5, y1: t, style: G, rows: [win(three, 500.95, 2.4, 0.74, { arch: true, seg: 3, trimSeg: 3, cols: 1, trimW: 0.1, sill: false }), win(bays.flatMap((x) => [x - 0.75, x + 0.75]), 497.4, 2.7, 1.0, { sill: false }), win(bays.slice(4), 493.6, 2.4, 2.1, { cols: 4, trim: false }), win(bays.slice(4), 490.1, 2.4, 2.1, { cols: 4, trim: false })], bands: [[500.4, 500.65, 0.25, K.trim], [496.85, 497.1, 0.35, K.trim], [489.45, 489.7, 0.3, K.trim], [t - 0.3, t, 0.4, K.trim]] });
  front(ctx, F, [[59.95, 27.2], [75.2, 27.2]], { y0: 477.5, y1: 497.5, style: G, rows: [win([1.6, 3.1, 5.0, 6.5, 8.4, 9.9, 11.8, 13.3], 493.4, 2.3, 1.05, { trim: false }), win([1.6, 3.1, 5.0, 6.5, 8.4, 9.9, 11.8, 13.3], 490.1, 2.3, 1.05, { trim: false })], bands: [[489.45, 489.7, 0.3, K.trim], [497.1, 497.5, 0.35, K.trim]] });
  railing(ctx, F, [[59.6, 27.0], [57.6, 0.15], [52.7, 0.05]], t, 0.95, K.iron, 0.5);
  B.F = null; return B;
}
