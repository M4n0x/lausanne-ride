// Ancien évêché (w19): the bishop's old palace beside the cathedral, today part of the museum of history (MHL). Owner: hero-palud.
// Only its oldest part is a model: the square tower over the Rue Pierre-Viret with its machicolations, the brick corner beside it, the stone wing behind. The museum's large
// house and the neighbours keep the surveyed volume (the same merged block): `hide` is the outline that is taken away from it.
// Walls, eaves, ridges, chimneys: 2025 laser survey; windows, brick, corbels, painted shutters: free photos from the garden, from the street and from the south.
// Frame: u along the wing to the east, y up, c outward to the south (street side); c = 0 is the south wall of the tower's upper storey.
import { box, archOutline, rectOutline, planeFan, revolve, makeFrame, rgb } from './geom.js';
import { wall, band, hipRoof, eaves, four, DARK } from './kit.js';

export const EV = {
  frame: { o: [54, -860], t: [0.99382, -0.11098], n: [0.11098, 0.99382] },
  base: 511.6, garden: 521.0,
  shaft: [1.0, 6.7, -7.2, -0.45], head: [0.35, 6.9, -7.3, 0.15], floor: 531.2, batter: { y: 521.5, foot: 513.0, out: 1.25 },
  roof: { r: [0.2, 7.2, -7.4, 0.75], y: 533.8, bend: [1.2, 5.1, -5.6, -0.5], yb: 535.3, top: 538.1, ridge: [[3.1, -4.0], [3.1, -2.4]], finial: 540.2 },
  wing: { r: [0.9, 18.2, -9.15, -0.35], eave: [0.55, 18.55, -10.15, 0.95], yN: 532.2, yS: 532.1, ridge: 535.5, ridgeC: -5.1 }, brick: 4.9, museum: 14.4,
  chimneys: [[9.35, -9.2, 0.95, 0.5, 536.2], [10.0, -1.6, 0.75, 0.6, 536.7]],
  hide: [[-2.5, -9.75], [14.35, -9.75], [14.35, -4.4], [18.7, -4.4], [18.7, 2.2], [-2.5, 2.2]],
};
export const evFrame = () => makeFrame(EV.frame.o, EV.frame.t, EV.frame.n);
export const evHide = () => { const F = evFrame(); return EV.hide.flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); };

const K = { stone: rgb('#a59b84'), old: rgb('#8f8874'), light: rgb('#b0a68f'), brick: rgb('#7b4b3c'), tile: rgb('#8d5a45'), ridge: rgb('#99654f'), wood: rgb('#4b3a30'), bar: rgb('#5a4334'), white: rgb('#ddd9cd'), iron: rgb('#26282a') };
const S = { stone: { pat: 1, col: K.stone, trim: K.light, bar: K.bar }, brick: { pat: 5, col: K.brick, trim: null, reveal: K.brick, bar: K.bar } };

export function buildEveche(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = evFrame(), E = EV, W = E.wing, [u0, u1, c0, c1] = W.r, up = [0, 1, 0];
  // the wing: garden side (brick at the corner, stone with cross windows), street side, gable end over the lower house to the east
  const N = four(F, [u0, E.museum, c0, c1])[2][0], nu = (u) => E.museum - u, top = W.yN - 0.15;
  wall(ctx, N, 0, nu(E.brick), E.garden, top, S.stone, [{ u: nu(12.0), w: 1.25, y0: 525.6, y1: 527.5, cols: 2, rows: 2, bar: K.light }, { u: nu(8.4), w: 1.25, y0: 525.6, y1: 527.5, cols: 2, rows: 2, bar: K.light }, { u: nu(12.35), w: 0.6, y0: 529.9, y1: 531.35, cols: 1, rows: 3 }, { u: nu(11.55), w: 0.6, y0: 529.9, y1: 531.35, cols: 1, rows: 3 }, { u: nu(12.0), w: 0.6, y0: 523.4, y1: 524.3 }, { u: nu(8.0), w: 0.55, y0: 523.7, y1: 524.5 }]);
  wall(ctx, N, nu(E.brick), nu(u0), 519, top, S.brick, [{ u: nu(3.75), w: 0.6, y0: 529.6, y1: 530.75, arch: true, cols: 1, sill: false }, { u: nu(2.15), w: 0.6, y0: 529.6, y1: 530.75, arch: true, cols: 1, sill: false }, { u: nu(4.2), w: 0.4, y0: 526.9, y1: 527.4, cols: 1, rows: 1, sill: false }]);
  if (near) { box(B, N, nu(10.4) - 0.4, nu(10.4) + 0.4, 527.9, 528.8, 0, 0.06, K.light, 'flrt'); box(B, N, nu(10.4) - 0.28, nu(10.4) + 0.28, 528.0, 528.7, 0.06, 0.1, K.old, 'flrt'); for (let u = nu(E.brick) + 0.15; u < nu(u0); u += 0.3) box(B, N, u, u + 0.15, 531.4, 531.7, 0, 0.1, K.brick, 'flrd'); }
  const Q = four(F, [u0, u1, c0, c1])[0][0], q = (u) => u - u0;
  wall(ctx, Q, q(6.5), q(u1), 517, W.yS - 0.15, S.stone, [{ u: q(8.0), w: 0.75, y0: 530.2, y1: 531.1 }, { u: q(12.9), w: 1.25, y0: 529.9, y1: 531.4, rows: 2 }, { u: q(16.2), w: 0.9, y0: 530.0, y1: 531.3 }, { u: q(8.0), w: 1.0, y0: 526.1, y1: 527.6 }, { u: q(12.9), w: 1.1, y0: 526.0, y1: 527.8 }, { u: q(16.2), w: 0.9, y0: 526.0, y1: 527.6 }]);
  const Ea = four(F, [u0, u1, -4.4, c1])[1][0]; wall(ctx, Ea, 0, 4.4 + c1 + 0.0, 526, W.yS - 0.15, S.stone); B.use('stone'); B.F = Ea; B.otri(Ea(0, W.yS - 0.2, 0), Ea(4.4 + c1, W.yS - 0.2, 0), Ea(4.4 + c1, W.ridge - 0.2, 0), K.stone, Ea.dir(0, 0, 1));
  const Nw = four(F, [u0, u1, c0, -7.0])[3]; wall(ctx, Nw[0], 0, Nw[1], 517.5, top, S.brick, [{ u: Nw[1] / 2 - 0.1, w: 0.6, y0: 529.8, y1: 530.9, arch: true, cols: 1, sill: false }, { u: Nw[1] / 2 - 0.1, w: 0.6, y0: 526.7, y1: 528.4, arch: true, cols: 1, sill: false }, { u: Nw[1] / 2 + 0.1, w: 0.65, y0: 523.3, y1: 524.6, cols: 1, sill: false }]);
  // roof of the wing: two slopes, a hip to the west
  const [e0, e1, d0, d1] = W.eave, rc = W.ridgeC, r0 = e0 + 4.4; B.F = F; B.use('roof'); B.pat = 0;
  B.oquad(F(e0, W.yN, d0), F(E.museum, W.yN, d0), F(E.museum, W.ridge, rc), F(r0, W.ridge, rc), K.tile, up); B.oquad(F(e0, W.yS, d1), F(e1, W.yS, d1), F(e1, W.ridge, rc), F(r0, W.ridge, rc), K.tile, up); B.otri(F(e0, W.yN, d0), F(e0, W.yS, d1), F(r0, W.ridge, rc), K.tile, up);
  eaves(ctx, F, { u0: e0, u1: E.museum, c0: d0, c1: rc, y: W.yN, under: K.wood, brackets: 0 }); eaves(ctx, F, { u0: r0, u1: e1, c0: -4.4, c1: d1, y: W.yS, under: K.wood, brackets: 0 });
  // the tower: battered foot, shaft, corbelled storey under a steep roof with two finials
  const T = E.shaft, G = E.batter, sides = four(F, T);
  for (const k of [0, 3]) {
    const [Fs, L] = sides[k], o = G.out, a = k === 0 ? -o : 0, b = k === 0 ? 0 : o; B.F = Fs; B.use('stone'); B.pat = near ? 1 : 0;
    B.oquad(Fs(a, G.foot, o), Fs(L + b, G.foot, o), Fs(L, G.y, 0), Fs(0, G.y, 0), K.old, Fs.dir(0, 0.2, 1)); box(B, Fs, a, L + b, E.base, G.foot, o - 0.1, o, K.old, 'f'); B.pat = 0;
    const m = L / 2;
    wall(ctx, Fs, 0, L, G.y, E.floor - 1.1, { ...S.stone, trim: K.old }, k === 0 ? [{ u: m + 0.3, w: 0.35, y0: 527.4, y1: 528.4, cols: 1, rows: 1, trim: false }, { u: m + 2.0, w: 0.35, y0: 523.2, y1: 524.4, cols: 1, rows: 1, trim: false }] : [{ u: m, w: 0.65, y0: 527.5, y1: 528.4, cols: 1, rows: 1, trim: false }, { u: m + 0.1, w: 0.5, y0: 523.6, y1: 524.7, cols: 1, rows: 1, trim: false }]);
  }
  for (const k of [1]) { const [Fs, L] = sides[k]; wall(ctx, Fs, 0, L, G.y - 6, E.roof.y - 0.1, S.stone, [{ u: 0.5, w: 0.28, y0: 527.6, y1: 528.6, cols: 1, rows: 1, trim: false, sill: false }]); }
  const heads = four(F, E.head), y1 = E.roof.y - 0.1;
  for (const k of [0, 3, 1, 2]) {
    const [Fs, L] = heads[k], d = k === 0 ? E.head[3] - T[3] : T[0] - E.head[0], m = L / 2, w = k === 1 || k === 2 ? [] : k === 0 ? [{ u: m - 0.5, w: 0.8, y0: 532.25, y1: 533.2, trim: false }] : [{ u: m - 1.35, w: 0.75, y0: 532.3, y1: 533.2, trim: false }, { u: m + 1.35, w: 0.75, y0: 532.3, y1: 533.2, trim: false }];
    wall(ctx, Fs, 0, L, E.floor, y1, { ...S.stone, col: K.old, trim: K.old }, w); if (k === 1 || k === 2) continue;
    B.F = Fs; B.use('stone'); B.pat = 0; box(B, Fs, 0, L, E.floor, E.floor + 0.02, -d, 0, K.old, 'd');
    if (near) {
      const n = 8, s = L / n; // three stepped stones carry each arch
      for (let i = 0; i <= n; i++) { const u = Math.min(L - 0.16, Math.max(0.16, i * s)); [[0, 0.42], [0.42, 0.8], [0.8, 1.2]].forEach(([a, b], j) => box(B, Fs, u - 0.16, u + 0.16, E.floor - b, E.floor - a, -d - 0.05, -d + (d * (3 - j)) / 3.2, K.stone, 'flrd')); }
      for (let i = 0; i < n; i++) { const a = i * s + 0.16, b = (i + 1) * s - 0.16, r = (b - a) / 2, p = archOutline(a, b, E.floor - 0.3, E.floor - r + 0.12, 6); B.use('paint'); planeFan(B, Fs, p, 0.012, DARK); B.use('stone'); }
      // painted shutters: a black lozenge in a white field
      for (const u of k === 0 ? [m + 0.55] : [m - 2.35, m + 2.35]) { B.use('paint'); box(B, Fs, u - 0.44, u + 0.44, 532.25, 533.2, 0, 0.05, K.white, 'flrt'); planeFan(B, Fs, [[u, 532.32], [u + 0.36, 532.72], [u, 533.13], [u - 0.36, 532.72]], 0.055, K.iron); planeFan(B, Fs, [[u, 532.55], [u + 0.16, 532.72], [u, 532.9], [u - 0.16, 532.72]], 0.06, K.white); B.use('stone'); }
    } else box(B, Fs, 0, L, E.floor - 1.0, E.floor, -d, -d * 0.4, K.old, 'fd');
  }
  // its roof is flatter at the eaves and steep above the bend
  const R = E.roof, [a0, a1, b0, b1] = R.r, [g0, g1, h0, h1] = R.bend, [p, r] = R.ridge.map(([u, c]) => F(u, R.top, c)), v = (u, c) => F(u, R.y, c), w = (u, c) => F(u, R.yb, c); B.F = F; B.use('roof');
  for (const [q0, q1, k0, k1] of [[v(a0, b0), v(a0, b1), w(g0, h0), w(g0, h1)], [v(a1, b0), v(a1, b1), w(g1, h0), w(g1, h1)], [v(a0, b1), v(a1, b1), w(g0, h1), w(g1, h1)], [v(a0, b0), v(a1, b0), w(g0, h0), w(g1, h0)]]) B.oquad(q0, q1, k1, k0, K.tile, up);
  B.oquad(w(g0, h0), w(g0, h1), r, p, K.tile, up); B.oquad(w(g1, h0), w(g1, h1), r, p, K.tile, up); B.otri(w(g0, h1), w(g1, h1), r, K.tile, up); B.otri(w(g0, h0), w(g1, h0), p, K.tile, up);
  eaves(ctx, F, { u0: a0, u1: a1, c0: b0, c1: b1, y: R.y, under: K.wood, brackets: 0 });
  B.use('paint'); for (const [u, c] of R.ridge) { const [x, , z] = F(u, 0, c); revolve(B, x, z, [[0.09, R.top - 0.2], [0.05, R.top + 0.9], [0.14, R.top + 1.05], [0.14, R.top + 1.2], [0.02, R.top + 1.35], [0.01, R.finial]], near ? 6 : 3, K.iron, { cap: false }); }
  // brick chimneys with a corbelled crown
  B.use('stone'); for (const [u, c, w, d, y] of E.chimneys) { B.pat = near ? 5 : 0; box(B, F, u - w * 0.8, u + w * 0.8, 531.5, y - 0.9, c - d * 0.8, c + d * 0.8, K.brick, 'fblr'); box(B, F, u - w, u + w, y - 0.9, y - 0.2, c - d, c + d, K.brick, 'fblrtd'); B.pat = 0; for (const s of [-1, 1]) box(B, F, u + s * w * 0.75 - w * 0.25, u + s * w * 0.75 + w * 0.25, y - 0.2, y + 0.15, c - d, c + d, K.brick, 'fblrt'); }
  B.F = null; return B;
}

/** The tower's foot stands out from the surveyed outline: { decks, solids }. */
export function evColliders() {
  const F = evFrame(), G = EV.batter, T = EV.shaft, o = G.out * 0.8, ring = [[T[0] - o, T[2]], [T[1], T[2]], [T[1], T[3] + o], [T[0] - o, T[3] + o]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; });
  return { decks: [], solids: [{ ring, y0: EV.base, y1: G.y - 2 }] };
}
