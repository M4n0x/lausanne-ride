// Opéra de Lausanne (1871, altered 1932 and 2012; w19), Avenue du Théâtre 12: the old theatre's front to the avenue with its end walls, the foyer of glass doors between striped
// piers under an iron canopy, and the stage tower in strips of metal. Owner: hero-palud. The surveyed volume and roofs stay (block 1234), so do the café in the west wing and
// the later wings behind. Planes, storeys, cornice, attic, pediment, tower: 2025 laser survey. Windows, pediments over them, piers, canopy, metal: free photos.
// The lettering on the building is on no free photo: only the red banner beside the entrance carries the name, as on the photo.
// Frame: u along the front to the south-west from the corner of the Rue Charles-Monnard, y up, c outward to the avenue (north).
import { box, bandAlong, hash, inscription, makeFrame, mix, rgb } from './geom.js';
import { edge, front, rectRing, runLength, spin, strips } from './fronts.js';

const L = Math.hypot(31.9, 9.9), T = [-31.9 / L, -9.9 / L];
export const OP = {
  frame: { o: [251.678, -428.797], t: T, n: [-T[1], T[0]] }, base: 482.4, belt: 489.9, cornice: 496.25, c: -1.1, u: [-0.3, 40.4], mid: [10.4, 29.6], gable: { u: 19.9, half: 2.75, y: 499.15, top: 500.6 }, attic: 498.0,
  foyer: { c: 0.9, top: 490.15 }, tower: { u: [7.85, 33.05], c: [-48.15, -33.4], y0: 480, y: 506.35 },
};
export const opFrame = () => makeFrame(OP.frame.o, OP.frame.t, OP.frame.n);
export const opHide = () => { const F = opFrame(), c = OP.c, [a, b] = OP.u, [m0, m1] = OP.mid, t = OP.tower;
  return [{ ring: rectRing(F, [a - 0.2, b + 0.1, c - 0.35, c + 0.35]), keepShops: true }, rectRing(F, [m0 - 0.2, m1 + 0.2, c + 0.35, OP.foyer.c + 0.5]), ...strips(F, [[[a, -16.8], [a, c]], [[b, c], [b, -10.7]], [[t.u[1], t.c[1]], [t.u[1], t.c[0]]], [[t.u[1], t.c[0]], [t.u[0], t.c[0]]], [[t.u[0], t.c[1]], [t.u[1], t.c[1]]]], 0.35, 0.35), ...strips(F, [[[t.u[0], t.c[0]], [t.u[0], t.c[1]]]], 0.35, 0.1), rectRing(F, [17.4, 22.8, -2.7, -1.1])]; };

const K = { stone: rgb('#b3b096'), trim: rgb('#c6c3aa'), low: rgb('#aaa690'), bar: rgb('#e4e2d6'), dark: rgb('#26292a'), white: rgb('#d9d8d0'), iron: rgb('#1f2425'), glass: rgb('#7f918f'), red: rgb('#a3202c'), metal: rgb('#b9bfc4'), deep: rgb('#6c747b') };
const S = { pat: 1, col: K.stone, trim: K.trim, bar: K.bar, reveal: K.trim }, G = { ...S, pat: 2, col: K.low, bar: K.dark };
const tall = (at, more = {}) => ({ at, w: 1.5, y0: 490.95, y1: 493.95, cols: 2, rows: 3, barW: 0.045, trimW: 0.22, sill: true, ...more });

/** Rounded pediment on two brackets over a window. */
function hood({ B, near }, Q, u, y, half = 1.35) {
  const n = near ? 7 : 3, arc = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (0.18 + (0.64 * i) / n); return [u + (half * Math.cos(a)) / Math.cos(Math.PI * 0.18), y + 0.2 + 0.95 * (Math.sin(a) - Math.sin(Math.PI * 0.18))]; });
  B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, u - half - 0.12, u + half + 0.12, y, y + 0.2, 0, 0.32, K.trim, 'flrtd'); bandAlong(B, Q, arc, 0.2, 0.3, K.trim); if (near) for (const s of [-1, 1]) box(B, Q, u + s * half - 0.14, u + s * half + 0.14, y - 0.55, y, 0, 0.2, K.trim, 'flrd');
}

export function buildOpera(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = opFrame(), c = OP.c, y0 = OP.base, yb = OP.belt, yc = OP.cornice, [a, b] = OP.u, [m0, m1] = OP.mid;
  const bands = [[yb, yb + 0.3, 0.16, K.trim], [490.7, 490.85, 0.08, K.trim], [495.3, 495.45, 0.1, K.trim], [495.85, 496.05, 0.3, K.trim], [496.05, yc + 0.1, 0.5, K.trim]];
  /** Upper storey over the rustic ground floor; windows with rounded pediments at `us`. */
  const piece = (run, us, low, more = []) => { const Q = edge(F, run); front(ctx, F, run, { y0, y1: yb, style: G, rows: low }); front(ctx, F, run, { y0: yb, y1: yc, style: S, rows: [tall(us), ...more], bands }); for (const u of us) hood(ctx, Q, u, 494.4); return Q; };
  const shopwin = (at, w = 2.5) => ({ at, w, y0: 484.6, y1: 488.6, cols: 3, rows: 2, barW: 0.05, trimW: 0.2, sill: false });
  // two wings and the middle; its front stands a hand's breadth before them
  piece([[a, c], [m0, c]], [3.4, 7.9], [shopwin([3.4, 7.9])]); piece([[m1, c], [b, c]], [2.6, 7.4], []);
  const Q = piece([[m0, c + 0.18], [m1, c + 0.18]], [2.2, 17.0], [], [{ at: [6.6, 9.6, 12.6], w: 1.6, y0: 490.95, y1: 494.75, arch: true, cols: 2, rows: 3, barW: 0.045, trimW: 0.26, seg: 8, sill: true }]);
  B.F = Q; B.use('stone'); B.pat = 0; for (const u of [0.4, 4.4, 8.1, 11.1, 14.8, 18.8]) { box(B, Q, u - 0.3, u + 0.3, 490.85, 495.0, 0, 0.16, K.trim, near ? 'flr' : 'f'); if (near) box(B, Q, u - 0.42, u + 0.42, 495.0, 495.3, 0, 0.26, K.trim, 'flrtd'); }
  // attic with its small pediment, urns at the ends
  const g = OP.gable, z = c + 0.18, P = [[g.u - g.half, yc], [g.u + g.half, yc], [g.u + g.half, g.y], [g.u, g.top], [g.u - g.half, g.y]];
  B.F = F; B.use('stone'); B.pat = near ? 1 : 0; box(B, F, m0, m1, yc, OP.attic - 0.2, z - 0.8, z, K.stone, 'fblr'); B.pat = 0; box(B, F, m0 - 0.1, m1 + 0.1, OP.attic - 0.2, OP.attic, z - 0.9, z + 0.14, K.trim, 'fblrtd');
  B.pat = 0; box(B, F, g.u - 3.85, g.u + 3.85, OP.attic - 0.05, 498.74, z - 0.95, z + 0.05, K.trim, 'fblrt'); for (const e of [-1, 1]) B.oquad(F(g.u + e * g.half, g.y + 0.1, z + 0.3), F(g.u, g.top + 0.08, z + 0.3), F(g.u, g.top + 0.08, z - 1.8), F(g.u + e * g.half, g.y + 0.1, z - 1.8), K.trim, F.dir(e * 0.5, 1, 0));
  front(ctx, F, [[g.u - g.half, z + 0.12], [g.u + g.half, z + 0.12]], { y0: yc, y1: g.top, style: S, outline: P.map(([u, y]) => [u - g.u + g.half, y]), rows: [{ at: [g.half], w: 2.6, y0: 497.0, y1: 498.4, kind: 'door', leaf: K.trim, trim: false, depth: 0.08 }] });
  for (const [p, q] of [[P[3], P[2]], [P[4], P[3]]]) bandAlong(B, F, [p, q], 0.22, 0.32, K.trim, { c: z + 0.1 }); B.pat = 0; box(B, F, g.u - g.half - 0.15, g.u + g.half + 0.15, 498.75, 498.95, z + 0.1, z + 0.36, K.trim, 'flrtd'); for (const s of [-1, 1]) box(B, F, g.u + s * g.half, g.u + s * g.half, yc, g.y, z - 1.6, z + 0.12, K.stone, s > 0 ? 'r' : 'l');
  for (const u of [m0 + 0.6, m1 - 0.6]) { box(B, F, u - 0.5, u + 0.5, yc, OP.attic + 0.05, z - 0.95, z + 0.18, K.trim, 'fblrt'); spin(ctx, F, u, z - 0.35, [[0.2, 498.0], [0.12, 498.15], [0.4, 498.45], [0.3, 498.7], [0.05, 498.85]], K.trim, 8, 'stone'); }
  // end walls: two tall windows, then three low storeys
  const back = (at) => [[491.2, 1.5], [494.0, 1.2]].map(([y, h]) => ({ at, w: 0.95, y0: y, y1: y + h, cols: 2, rows: 2, barW: 0.04, trimW: 0.14 })), lowb = (at) => [{ at, w: 0.95, y0: 485.2, y1: 487.6, cols: 2, rows: 2, barW: 0.04, trimW: 0.14 }];
  { const r = [[a, -16.8], [a, c]], l = runLength(r); piece(r, [l - 6.6, l - 2.6], [shopwin([l - 6.6, l - 2.6], 1.9), ...lowb([2.4, 5.4])], back([2.4, 5.4])); }
  piece([[b, c], [b, -10.7]], [2.6, 6.8], []);
  // foyer: glass doors between black and white piers, iron canopy with bows
  const E = OP.foyer, n = 6, w = (m1 - m0) / n; B.F = F; B.use('stone'); B.pat = 0; box(B, F, m0, m1, 488.75, 489.55, c, E.c, K.low, 'flrd'); box(B, F, m0, m1, y0, 484.95, c, E.c + 0.15, K.trim, 'flrt');
  B.use('glass'); box(B, F, m0 + 0.2, m1 - 0.2, 484.95, 488.75, E.c - 0.45, E.c - 0.4, rgb('#25302f'), 'f'); B.use('paint'); box(B, F, m0, m0, 484.9, 488.75, c, E.c, K.dark, 'l'); box(B, F, m1, m1, 484.9, 488.75, c, E.c, K.dark, 'r');
  for (let i = 0; i <= n; i++) { const u = Math.min(m1 - 0.4, Math.max(m0 + 0.4, m0 + i * w)), k = near ? 10 : 5; for (let j = 0; j < k; j++) box(B, F, u - 0.4, u + 0.4, 484.95 + (3.8 * j) / k, 484.95 + (3.8 * (j + 1)) / k, E.c - 0.5, E.c, j % 2 ? K.white : K.dark, 'flr'); }
  if (near) for (let i = 0; i < n; i++) { const u = m0 + (i + 0.5) * w; for (const d of [-0.78, 0, 0.78]) box(B, F, u + d - 0.035, u + d + 0.035, 484.95, 488.75, E.c - 0.42, E.c - 0.34, K.iron, 'f'); box(B, F, u - w / 2 + 0.4, u + w / 2 - 0.4, 487.3, 487.4, E.c - 0.42, E.c - 0.34, K.iron, 'f'); }
  const c1 = E.c + 2.1, y = 489.75; B.use('paint'); box(B, F, m0 - 0.6, m1 + 0.6, y - 0.32, y, c1 - 0.12, c1, K.iron, 'fbltd'); for (const u of [m0 - 0.6, m1 + 0.48]) box(B, F, u, u + 0.12, y - 0.32, y, E.c - 0.4, c1, K.iron, 'lrtd');
  B.oquad(F(m0 - 0.6, y, E.c - 0.4), F(m1 + 0.6, y, E.c - 0.4), F(m1 + 0.6, y - 0.06, c1), F(m0 - 0.6, y - 0.06, c1), K.glass, [0, 1, 0]); B.oquad(F(m0 - 0.6, y - 0.02, E.c - 0.4), F(m1 + 0.6, y - 0.02, E.c - 0.4), F(m1 + 0.6, y - 0.08, c1), F(m0 - 0.6, y - 0.08, c1), K.glass, [0, -1, 0]);
  if (near) for (let i = 0; i <= n; i++) { const u = m0 + i * w, R = c1 - E.c + 0.9; let p = null; for (let j = 0; j <= 5; j++) { const t = (Math.PI / 2) * (j / 5), q = [y + 1.05 * Math.sin(t), c1 - 0.05 - R * (1 - Math.cos(t))]; if (p) for (const s of [-1, 1]) B.oquad(F(u + s * 0.03, p[0], p[1]), F(u + s * 0.03, q[0], q[1]), F(u + s * 0.03, q[0] - 0.09, q[1] - 0.05), F(u + s * 0.03, p[0] - 0.09, p[1] - 0.05), K.iron, F.dir(s, 0, 0)); if (p) B.oquad(F(u - 0.03, p[0], p[1]), F(u + 0.03, p[0], p[1]), F(u + 0.03, q[0], q[1]), F(u - 0.03, q[0], q[1]), K.iron, F.dir(0, 0.7, 0.7)); p = q; } }
  // red banner at the end of the east wing
  B.F = F; box(B, F, 9.15, 10.35, 485.2, 495.7, c + 0.2, c + 0.24, K.red, 'fblr'); if (near) [['OPERA', 0.24], ['DE', 0.24], ['LAU', 0.4], ['SAN', 0.4], ['NE', 0.4]].forEach(([t, h], i) => inscription(B, F, t, 9.75, 494.8 - i * 0.62, h, c + 0.26, K.white));
  // stage tower: five rows of upright metal strips in changing greys
  const t = OP.tower, rows = near ? 5 : 2, step = near ? 0.62 : 2.4, yt = 492.5;
  for (const r of [[[t.u[0], t.c[1]], [t.u[1], t.c[1]]], [[t.u[1], t.c[1]], [t.u[1], t.c[0]]], [[t.u[1], t.c[0]], [t.u[0], t.c[0]]], [[t.u[0], t.c[0]], [t.u[0], t.c[1]]]]) {
    const q = edge(F, r), l = runLength(r), k = Math.round(l / step); B.F = q; B.use('stone'); B.pat = 0; box(B, q, 0, l, t.y0, yt, -0.05, 0, K.low, 'f'); B.use('paint'); box(B, q, 0, l, yt, t.y, -0.05, 0, K.deep, 'f');
    for (let j = 0; j < rows; j++) for (let i = 0; i < k; i++) { const h = hash(i * 3 + j * 71, Math.round(l * 7) + Math.round(r[0][0])); if (near && h < 0.14) continue; box(B, q, (l * i) / k + 0.02, (l * (i + 1)) / k - 0.02, yt + ((t.y - yt) * j) / rows, yt + ((t.y - yt) * (j + 1)) / rows - 0.05, 0, 0.06, mix(K.metal, h > 0.55 ? K.white : K.deep, Math.abs(h - 0.55) * 1.3), 'f'); }
    box(B, q, -0.06, l + 0.06, t.y - 0.05, t.y + 0.05, -1.0, 0.1, K.metal, 'flrtd');
  }
  B.F = null; return B;
}
