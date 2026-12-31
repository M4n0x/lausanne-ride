// Casino de Montbenon (w19). Owner: hero-palud.
// Measured in the 2025 laser survey (eaves, ridges, towers, dome, canopy, terrace); windows, portal, ironwork and colours from free photos of the lake side
// and of the entrance. No photo shows the west end nor the two projections to the north closely: they have plain windows.
// Frame: u along the lake front (right = east when facing it from the lake), y up, c outward to the lake; u = 0 and c = 4.6 is the middle of the rotunda.
// - rotunda on an oval plan under a copper roof, portal with a round gable towards the lake, iron canopy, terrace with two flights of steps
// - two square towers with open arches, wide eaves and a lantern on top; long tiled wings; entrance under a shell on the side of the esplanade
import { box, archOutline, moulding, bandAlong, revolve, planeFan, subFrame, makeFrame, wallWithHoles, rgb } from './geom.js';
import { wall, band, hipRoof, railing, four, inset, row, GLASS } from './kit.js';

export const CM = {
  frame: { o: [-682.56, -694.31], t: [0.95517, 0.29605], n: [-0.29605, 0.95517] },
  base: 483.4, north: 488.2,
  // eaves rectangles [u0, u1, c0, c1], height of the tiles there, rise per metre; walls `over` further in
  west: { r: [-40.2, -16, -18.0, 2.6], y: 498.45, slope: 0.34 }, low: { r: [-47.4, -36, -17.4, 1.6], y: 495.85, slope: 0.33 },
  middle: { r: [-16.2, 16.2, -12.0, -2.4], y: 499.85, slope: 0.417 }, projW: { r: [-16.95, -8.95, -19.0, -7.4], y: 499.45, slope: 0.52 }, projE: { r: [8.95, 17.1, -18.5, -7.4], y: 499.45, slope: 0.52 },
  east: { r: [9.4, 24.2, -17.4, 3.75], y: 497.55, slope: 0.42 }, over: 0.95,
  towers: [[-12.9, -0.7], [13.1, -0.3]], tower: { half: 2.8, eaves: 3.8, y: 506.65, slope: 0.62, lantern: 1.02, lanternEaves: 1.6, y1: 508.0, y2: 510.65, top: 511.35, finial: 512.5 },
  rotunda: { c: 4.6, a: 11.2, b: 9.1, wall: 0.6, rim: 495.5, r: 3.2, neck: 498.9, neckSide: 499.85, top: 503.15, finial: 504.1 },
  portal: { half: 5.0, c: 12.6, spring: 495.6, crown: 497.5, crest: 499.2 },
  canopy: { back: 4.4, front: 5.9, c0: 12.6, c1: 19.0, y: 494.0 },
  annex: { r: [-19.0, -10.5, 2.0, 7.9], y: 493.85 },
  terrace: { y: 488.65, ring: [[-19.1, 1.6], [-19.1, 11.6], [-16.4, 12.6], [-11.9, 12.8], [-10, 14.6], [-7, 16.6], [-3.6, 18.1], [0, 18.6], [3.6, 18.1], [7, 16.6], [10, 14.6], [12.2, 12.9], [16.8, 12.6], [18.9, 11.3], [18.9, 3.0]] },
  stair: { u: -14.4, half: 1.6, c0: 12.7, c1: 17.3, n: 14, foot: 486.3 },
  east2: { u: 14.4, half: 1.9 },                                            // the flight on the other side belongs to the stairs layer
  gallery: { half: 10.0, c: -14.9, y: 493.9 }, entrance: { half: 3.3, c: -15.75, floor: 488.85, arch: 2.35, top: 496.6 },
};
export const cmFrame = () => makeFrame(CM.frame.o, CM.frame.t, CM.frame.n);

const ASHLAR = 1, RENDER = -1, RUBBLE = 3;
const K = {
  stone: rgb('#8b8d7c'), light: rgb('#9c9d8b'), render: rgb('#dcd9ce'), granite: rgb('#98948a'), step: rgb('#a19d93'), tile: rgb('#7d6756'), ridge: rgb('#887062'), wood: rgb('#5c4335'), bar: rgb('#d8d5ca'),
  copper: rgb('#768380'), seam: rgb('#697670'), brown: rgb('#4c4338'), iron: rgb('#59655a'), oak: rgb('#87592f'), marble: rgb('#c9c4ba'), floor: rgb('#a8a39a'),
};
const S = { ashlar: { pat: ASHLAR, col: K.stone, trim: K.light, bar: K.bar }, render: { pat: RENDER, col: K.render, trim: K.stone, bar: K.bar }, granite: { pat: RUBBLE, col: K.granite, trim: K.light, bar: K.bar } };
const roof = (ctx, F, q, hips) => hipRoof(ctx, F, { u0: q.r[0], u1: q.r[1], c0: q.r[2], c1: q.r[3], y: q.y, slope: q.slope, col: K.tile, ridge: K.ridge, under: K.wood, over: CM.over, brackets: 1.35, hips, along: q.along, end: q.end });

function wings(ctx, F) {
  const M = CM, o = M.over, G = 494.3;
  // hall wing: tall arched windows to the lake under a frieze, two rows to the esplanade
  for (const [k, [W, L]] of four(F, inset(M.west.r, o)).entries()) {
    if (k === 1) continue;
    const top = M.west.y - 0.1, y0 = k === 2 ? M.north - 1 : M.base;
    const arches = k === 0 ? row(5, L, { w: 2.3, y0: 489.9, y1: 494.1, arch: true, cols: 4, rows: 4 }, 3.2) : [];
    wall(ctx, W, 0, L, y0, k === 0 ? 488.7 : 489.4, S.granite, k === 0 ? row(5, L, { w: 1.2, y0: 486.4, y1: 487.7 }, 3.2) : []);
    wall(ctx, W, 0, L, k === 0 ? 488.7 : 489.4, 495.2, S.ashlar, k === 0 ? arches : k === 2 ? row(5, L, { w: 1.4, y0: 490.2, y1: 493.2, rows: 3 }, 2.8) : []);
    wall(ctx, W, 0, L, 495.2, top, k === 0 ? S.ashlar : S.render, k === 2 ? row(5, L, { w: 1.1, y0: 495.8, y1: 497.4 }, 2.8) : []);
    band(ctx, W, -0.1, L + 0.1, 495.1, 495.35, 0.16, K.light); band(ctx, W, -0.06, L + 0.06, 488.6, 488.8, 0.1, K.light);
  }
  for (const [k, [W, L]] of four(F, inset(M.low.r, o)).entries()) { if (k === 1) continue; wall(ctx, W, 0, k === 3 ? L : 7.2, k === 2 ? 487 : M.base, M.low.y - 0.1, S.render, k === 3 ? row(4, L, { w: 1.1, y0: 491.6, y1: 493.8 }, 2.6) : k === 0 ? row(2, 7.2, { w: 1.1, y0: 491.6, y1: 493.8 }) : []); band(ctx, W, 0, k === 3 ? L : 7.2, 488.6, 488.8, 0.08, K.light); }
  // the two projections towards the esplanade, the middle between them
  for (const q of [M.projW, M.projE]) for (const [k, [W, L]] of four(F, inset(q.r, o)).entries()) {
    if (k === 0) continue;
    const len = L, w = k === 2 ? row(2, L, { w: 1.15, y0: 0, y1: 0 }, 1.75) : [];
    wall(ctx, W, 0, len, M.north - 1, 489.2, { ...S.granite, col: K.marble, pat: 0 }); wall(ctx, W, 0, len, 489.2, G, S.ashlar, w.map((v) => ({ ...v, y0: 490.2, y1: 492.7, rows: 3 }))); wall(ctx, W, 0, len, G, q.y - 0.1, S.render, w.map((v) => ({ ...v, y0: 495.6, y1: 497.5 }))); band(ctx, W, -0.08, len + 0.08, G - 0.15, G + 0.1, 0.14, K.light);
  }
  const [, , [Wn, Ln], ] = four(F, inset(M.middle.r, o)), mid = Ln / 2;
  wall(ctx, Wn, mid - 10.2, mid + 10.2, 493.5, M.middle.y - 0.1, S.render, [-6.6, -3.3, 0, 3.3, 6.6].map((d) => ({ u: mid + d, w: 0.95, y0: 497.55, y1: 498.85 })));
  const [Ws, Ls] = four(F, inset(M.middle.r, o))[0]; wall(ctx, Ws, 0, Ls, 490, M.middle.y - 0.1, S.render, [-6.5, -3.9, 3.9, 6.5].map((d) => ({ u: Ls / 2 + d, w: 0.8, y0: 497.9, y1: 498.9 })));
  // east wing: render with stone windows, two floors over a granite foot
  for (const [k, [W, L]] of four(F, inset(M.east.r, o)).entries()) {
    if (k === 3) continue;
    const at = k === 1 ? row(4, L, {}, 2.4) : k === 0 ? [{ u: L - 2.0 }, { u: L - 5.0 }] : [{ u: 2.0 }, { u: 5.0 }], y0 = k === 0 ? M.base : 484;
    wall(ctx, W, 0, L, y0, 488.7, S.granite, k ? [] : [{ ...at[0], w: 1.2, y0: 486.3, y1: 487.6 }]); wall(ctx, W, 0, L, 488.7, 493.7, S.render, at.map((v) => ({ ...v, w: 1.15, y0: 489.7, y1: 492.4, rows: 3 }))); wall(ctx, W, 0, L, 493.7, M.east.y - 0.1, S.render, at.map((v) => ({ ...v, w: 1.15, y0: 494.7, y1: 496.8, hood: true })));
    band(ctx, W, -0.08, L + 0.08, 493.6, 493.85, 0.12, K.stone);
    if (ctx.near) { ctx.B.pat = ASHLAR; for (const [a, b] of [[0, 0.7], [L - 0.7, L]]) box(ctx.B, W, a, b, 488.7, 497.2, 0, 0.07, K.stone, 'flr'); ctx.B.pat = 0; }
  }
  roof(ctx, F, { ...M.low, along: 'u' }, [true, false]); roof(ctx, F, { ...M.west, end: 10.3 }, [true, false]); roof(ctx, F, { ...M.middle }, [false, false]); roof(ctx, F, { ...M.projW, along: 'c' }, [true, false]); roof(ctx, F, { ...M.projE, along: 'c' }, [true, false]); roof(ctx, F, { ...M.east, along: 'c', end: 4.6 });
  // the ridge of the west wing runs on to the middle
  const { B } = ctx, [, , w0, w1] = M.west.r, top = M.west.y + ((w1 - w0) / 2) * M.west.slope, cm = (w0 + w1) / 2; B.use('roof'); B.F = F; for (const c of [w0, w1]) B.otri(F(-16, top, cm), F(-16, M.west.y, c), F(-12, M.west.y, cm), K.tile, [0, 1, 0]);
  B.use('stone'); B.pat = 0; box(B, F, -9.6, -8.5, 500, 502.9, -8.2, -7.3, K.stone, 'fblrt');       // chimney on the ridge
}

/** Open storey with an arch to each side, wide bracketed eaves, a lantern on top. */
function tower(ctx, F0, [uc, cc]) {
  const { B, near } = ctx, T = CM.tower, h = T.half, F = subFrame(F0, uc, cc, 1, 0), rect = [-h, h, -h, h], sill = 502.6;
  for (const [k, [W, L]] of four(F, rect).entries()) {
    const m = L / 2;
    wall(ctx, W, 0, L, CM.base, 488.7, S.granite); wall(ctx, W, 0, L, 488.7, 497.5, S.ashlar, [{ u: m, w: 1.3, y0: 489.3, y1: 491.7, arch: true, rows: 3 }, { u: m, w: 1.15, y0: 493.4, y1: 495.0 }]);
    wall(ctx, W, 0, L, 497.5, sill, S.render, [{ u: m, w: 1.25, y0: 498.9, y1: 501.0, trimW: 0.32 }]);
    // storey with the arch: seen through, with its thickness
    B.F = W; B.use('stone'); B.pat = near ? ASHLAR : 0;
    const a = archOutline(m - 1.45, m + 1.45, sill + 0.15, 503.75, near ? 12 : 6), top = T.y - 0.1, t = 0.45;
    wallWithHoles(B, W, 0, L, sill, top, 0, [a], K.light, { depth: t, revealCol: K.light }); B.pat = 0; wallWithHoles(B, subFrame(W, L, -t, -1, 0), t, L - t, sill, top, 0, [a], K.stone, { depth: 0 });
    if (near) {
      bandAlong(B, W, a.slice(2).reverse(), 0.28, 0.08, K.light); B.pat = 0;
      B.pat = ASHLAR; for (const [p, q] of [[0, 0.75], [L - 0.75, L]]) box(B, W, p, q, 497.5, sill, 0, 0.07, K.stone, 'flr'); B.pat = 0;
      B.use('roof'); B.oquad(W(m - 1.5, 502.05, 0.75), W(m + 1.5, 502.05, 0.75), W(m + 1.5, 502.5, 0), W(m - 1.5, 502.5, 0), K.tile, [0, 1, 0]); B.use('paint'); box(B, W, m - 1.5, m + 1.5, 501.9, 502.05, 0, 0.75, K.wood, 'flrd'); B.use('stone');
      box(B, W, m - 1.25, m + 1.25, 497.75, 498.0, 0, 0.55, K.light, 'flrtd'); box(B, W, m - 1.25, m + 1.25, 498.65, 498.8, 0.35, 0.55, K.light, 'fblrtd'); for (let u = -1.1; u <= 1.11; u += 0.275) box(B, W, m + u - 0.06, m + u + 0.06, 498.0, 498.65, 0.38, 0.52, K.light, 'fblr');
      for (const s of [-1, 1]) box(B, W, m + s * 0.95 - 0.14, m + s * 0.95 + 0.14, 497.3, 497.75, 0, 0.45, K.light, 'flrd');
    }
    band(ctx, W, -0.12, L + 0.12, 497.35, 497.6, 0.12, K.light); band(ctx, W, -0.1, L + 0.1, sill - 0.05, sill + 0.15, 0.12, K.light); band(ctx, W, -0.1, L + 0.1, 505.85, 506.0, 0.14, K.light);
  }
  B.F = F; B.use('stone'); B.pat = 0; box(B, F, -h, h, sill, sill + 0.05, -h, h, K.floor, 't'); B.use('paint'); box(B, F, -h, h, 506.3, 506.35, -h, h, K.wood, 'd');
  const e = T.eaves; hipRoof(ctx, F, { u0: -e, u1: e, c0: -e, c1: e, y: T.y, slope: T.slope, top: T.y + e * T.slope, col: K.tile, ridge: K.ridge, under: K.wood, over: e - h, brackets: 0.95 });
  // lantern: four posts under a little roof, a ball on top
  const l = T.lantern, y0 = T.y1 - 0.2; B.use('stone'); B.pat = 0; box(B, F, -l - 0.15, l + 0.15, y0, T.y1 + 0.55, -l - 0.15, l + 0.15, K.light, 'fblrt');
  for (const s of [-1, 1]) for (const r of [-1, 1]) box(B, F, s * (l - 0.17) - 0.17, s * (l - 0.17) + 0.17, T.y1 + 0.55, T.y2 - 0.15, r * (l - 0.17) - 0.17, r * (l - 0.17) + 0.17, K.light, 'fblr');
  if (near) for (const [W, L] of four(F, [-l, l, -l, l])) { const p = archOutline(L / 2 - 0.62, L / 2 + 0.62, T.y1 + 0.6, 509.6, 8); wallWithHoles(B, W, 0.3, L - 0.3, 509.55, T.y2 - 0.1, 0, [], K.light, { depth: 0, outline: [[0.3, T.y2 - 0.1], [0.4, 509.6], ...p.slice(3, -1).reverse(), [L - 0.4, 509.6], [L - 0.3, T.y2 - 0.1]] }); }
  const g = T.lanternEaves; hipRoof(ctx, F, { u0: -g, u1: g, c0: -g, c1: g, y: T.y2, slope: 0.45, top: T.top, col: K.tile, ridge: K.ridge, under: K.wood, over: g - l, brackets: 0.8 });
  const [x, , z] = F(0, 0, 0); B.use('paint'); revolve(B, x, z, [[0.12, T.top - 0.1], [0.08, T.top + 0.35], [0.24, T.top + 0.55], [0.24, T.top + 0.75], [0.06, T.top + 0.95], [0.02, T.finial]], near ? 8 : 4, K.copper, { cap: false }); B.use('stone');
}

const rim = (deg, e = 0) => { const R = CM.rotunda, t = (deg * Math.PI) / 180; return [(R.a - e) * Math.cos(t), R.c + (R.b - e) * Math.sin(t)]; };
function rotunda(ctx, F) {
  const { B, near } = ctx, R = CM.rotunda, P = CM.portal, T = CM.terrace.y; B.F = F;
  // flat strip behind the drum, between the towers
  B.use('paint'); box(B, F, -10.1, 10.1, 496.6, 497.0, -4, -1.2, K.copper, 'ft'); B.use('stone');
  // bays of the drum: a wide one beside the portal, a smaller one up to the tower; each in three facets, a pier between them
  const bays = [[63, 27], [21, -9], [117, 153], [159, 189]];
  for (const [a, b] of bays) {
    const cut = [0, 0.24, 0.76, 1].map((t) => rim(a + (b - a) * t, R.wall)); if (b > a === false) cut.reverse();
    for (let i = 0; i < 3; i++) {
      let [p, q] = [cut[i], cut[i + 1]]; const out = F.dir((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2 - R.c); let W = subFrame(F, p[0], p[1], q[0] - p[0], q[1] - p[1]);
      if (W.n[0] * out[0] + W.n[1] * out[2] < 0) W = subFrame(F, q[0], q[1], p[0] - q[0], p[1] - q[1]);
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), wide = i === 1;
      wall(ctx, W, 0, L, T, 493.4, { ...S.ashlar, bar: K.iron }, [{ u: L / 2, w: L - 0.24, y0: T + 0.12, y1: 493.05, cols: wide ? 5 : 2, rows: 4, trim: false, sill: false, depth: 0.3 }]);
      wall(ctx, W, 0, L, 493.4, 494.75, S.render); band(ctx, W, 0, L, 493.3, 493.5, 0.12, K.light); B.use('stone');
      moulding(B, W, -0.12, L + 0.12, [[0, 494.6], [0.1, 494.65], [0.1, 494.9], [0.34, 495.1], [0.42, 495.3], [0.42, R.rim - 0.03]], K.light);
    }
  }
  for (const d of [24, 156, 66, 114, -12, 192]) { const p = rim(d, R.wall - 0.12), W = subFrame(F, p[0], p[1], ...((t) => [-t[1], t[0]])([Math.cos((d * Math.PI) / 180) * R.b, Math.sin((d * Math.PI) / 180) * R.a])), n = F.dir(p[0], 0, p[1] - R.c), s = W.n[0] * n[0] + W.n[1] * n[2] > 0 ? 1 : -1; B.F = W; B.pat = near ? ASHLAR : 0; box(B, W, -0.6, 0.6, T, 495.0, s > 0 ? -0.5 : -0.2, s > 0 ? 0.2 : 0.5, K.stone, 'fblr'); B.pat = 0; box(B, W, -0.75, 0.75, 495.0, 495.5, s > 0 ? -0.5 : -0.4, s > 0 ? 0.4 : 0.5, K.light, 'fblrtd'); }
  // copper roof: from the oval rim to the round neck, with standing seams
  B.F = F; B.use('paint');
  const n = near ? 48 : 20, lo = (k, y = 0) => { const p = rim((k * 360) / n); return F(p[0], R.rim + y, p[1]); }, hi = (k, y = 0) => { const t = (k * 2 * Math.PI) / n; return F(R.r * Math.cos(t), R.neck + (R.neckSide - R.neck) * Math.cos(t) ** 2 + y, R.c + R.r * Math.sin(t)); };
  for (let k = 0; k < n; k++) { B.oquad(lo(k), lo(k + 1), hi(k + 1), hi(k), K.copper, [0, 1, 0]); if (near) { const o = 0.012; B.oquad(lo(k - o * 2, 0.07), lo(k + o * 2, 0.07), hi(k + o * 5, 0.07), hi(k - o * 5, 0.07), K.seam, [0, 1, 0]); } }
  const [x, , z] = F(0, 0, R.c);
  revolve(B, x, z, [[3.2, 498.8], [3.2, 499.95], [2.6, 500.1], [2.6, 500.65], [2.95, 500.85], [2.95, 501.1], [2.4, 501.25], [2.2, 501.9], [1.7, 502.5], [1.0, 502.92], [0.3, R.top], [0.22, 503.3], [0.34, 503.55], [0.2, 503.8], [0.03, R.finial]], near ? 28 : 10, K.brown, { cap: false, colFn: (i) => (i >= 6 && i <= 9 ? K.copper : K.brown) });
  // portal: a tall glazed arch under a round gable with a carved crest
  B.use('stone'); const H = P.half, W = subFrame(F, -H, P.c, 1, 0), rad = ((H * H + (P.crown - P.spring) ** 2) / (2 * (P.crown - P.spring))), arc = (r, m) => { const a = Math.asin(H / rad); return Array.from({ length: m + 1 }, (_, i) => { const t = -a + (2 * a * i) / m; return [H + r * Math.sin(t), P.crown - rad + r * Math.cos(t)]; }); }, m = near ? 16 : 8, top = arc(rad, m);
  wall(ctx, W, 0, 2 * H, T, P.spring, { ...S.ashlar, bar: K.iron }, [{ u: H, w: 6.6, y0: T + 0.02, y1: 495.0, arch: true, rise: 1.5, cols: 6, rows: 5, sill: false, depth: 0.45, trimW: 0.35 }], [[0, T], [2 * H, T], ...top.slice().reverse()]);
  for (let i = 0; i < m; i++) { const [p, q] = [top[i], top[i + 1]]; B.use('paint'); B.oquad(W(p[0], p[1], 0.15), W(q[0], q[1], 0.15), W(q[0], q[1], -4.5), W(p[0], p[1], -4.5), K.copper, [0, 1, 0]); B.use('stone'); }
  bandAlong(B, W, arc(rad - 0.55, m), 0.55, 0.3, K.light); if (near) bandAlong(B, W, arc(rad - 0.95, m), 0.2, 0.14, K.light);
  B.pat = 0; for (const [s, t] of [[-1, 0], [1, 2 * H]]) box(B, W, t - 0.65, t + 0.65, T, 496.0, -2.2, 0.35, K.stone, 'fblrt');
  const crest = [[H - 1.6, 496.8], [H + 1.6, 496.8], [H + 1.35, 497.9], ...Array.from({ length: 7 }, (_, i) => { const t = (i * Math.PI) / 6; return [H + 1.15 * Math.cos(t), 498.3 + 0.9 * Math.sin(t)]; }), [H - 1.35, 497.9]]; planeFan(B, W, crest, 0.42, K.light); planeFan(B, subFrame(W, 2 * H, -0.4, -1, 0), crest, 0, K.light);
  crest.forEach((p, i) => { const q = crest[(i + 1) % crest.length]; B.oquad(W(p[0], p[1], 0.42), W(q[0], q[1], 0.42), W(q[0], q[1], -0.4), W(p[0], p[1], -0.4), K.light, W.dir((p[0] + q[0]) / 2 - H, (p[1] + q[1]) / 2 - 498, 0)); });
  if (near) { bandAlong(B, W, Array.from({ length: 12 }, (_, i) => [H + 0.62 * Math.cos((i * Math.PI) / 6), 498.15 + 0.62 * Math.sin((i * Math.PI) / 6)]).reverse(), 0.12, 0.1, K.stone, { closed: true, c: 0.42 }); planeFan(B, W, Array.from({ length: 12 }, (_, i) => [H + 0.45 * Math.cos((i * Math.PI) / 6), 498.15 + 0.45 * Math.sin((i * Math.PI) / 6)]), 0.5, K.stone); }
  canopy(ctx, F);
}

function canopy(ctx, F) {
  const { B, near } = ctx, C = CM.canopy, T = CM.terrace.y, k = [[-C.back, C.c0], [C.back, C.c0], [C.front, C.c1], [-C.front, C.c1]]; B.F = F; B.use('paint'); B.pat = 0;
  const q = (y, col, up) => B.oquad(...k.map(([u, c]) => F(u, y, c)), col, [0, up, 0]); q(C.y, K.seam, 1); q(C.y - 0.35, K.oak, -1);
  for (let i = 1; i < 4; i++) { const [a, b] = [k[i], k[(i + 1) % 4]]; B.oquad(F(a[0], C.y - 0.38, a[1]), F(b[0], C.y - 0.38, b[1]), F(b[0], C.y, b[1]), F(a[0], C.y, a[1]), K.brown, F.dir(a[1] === b[1] ? 0 : a[0], 0, a[1] === b[1] ? 1 : 0)); }
  const posts = [[-5.45, 18.3], [-4.2, 18.3], [4.2, 18.3], [5.45, 18.3], [-4.95, 16.0], [4.95, 16.0], [-4.6, 13.9], [4.6, 13.9]];
  for (const [u, c] of posts) { const [x, , z] = F(u, 0, c); revolve(B, x, z, near ? [[0.16, T], [0.16, T + 0.5], [0.085, T + 0.62], [0.075, C.y - 0.75], [0.17, C.y - 0.5], [0.17, C.y - 0.35]] : [[0.1, T], [0.09, C.y - 0.35]], near ? 7 : 4, K.iron, { cap: false }); }
  // arched iron spandrels between the posts
  const arch = (W, L, d) => { const m = near ? 10 : 5, p = Array.from({ length: m + 1 }, (_, i) => { const t = i / m; return [L * t, C.y - 0.5 - d * (2 * t - 1) ** 2]; }); bandAlong(B, W, p, 0.07, 0.05, K.iron); if (near) for (let i = 1; i < m; i++) box(B, W, p[i][0] - 0.015, p[i][0] + 0.015, p[i][1], C.y - 0.35, 0, 0.03, K.iron, 'fb'); };
  arch(subFrame(F, -4.2, 18.3, 1, 0), 8.4, 0.95); for (const s of [-1, 1]) { const a = [s * 5.45, 18.3], b = [s * 4.6, 13.9]; arch(s > 0 ? subFrame(F, ...a, b[0] - a[0], b[1] - a[1]) : subFrame(F, ...b, a[0] - b[0], a[1] - b[1]), Math.hypot(a[0] - b[0], a[1] - b[1]), 0.8); if (near) { const W = subFrame(F, Math.min(s * 5.45, s * 4.2), 18.3, 1, 0); for (const y of [491.6, 492.9]) box(B, W, 0, 1.25, y, y + 0.05, 0, 0.04, K.iron, 'fb'); for (let i = 1; i < 6; i++) box(B, W, i * 0.208 - 0.015, i * 0.208 + 0.015, 491.65, 493.5, 0, 0.03, K.iron, 'fb'); } }
  B.use('stone');
}

function terrace(ctx, F) {
  const { B, near } = ctx, T = CM.terrace, r = T.ring, A = CM.annex; B.F = F; B.use('stone'); B.pat = 0;
  for (let i = 1; i + 2 < r.length + 1; i++) B.otri(F(r[0][0], T.y, r[0][1]), F(r[i][0], T.y, r[i][1]), F(r[i + 1][0], T.y, r[i + 1][1]), K.floor, [0, 1, 0]);
  for (let i = 0; i + 1 < r.length; i++) {
    const [a, b] = [r[i + 1], r[i]], [p, q] = [b, a], W = subFrame(F, p[0], p[1], q[0] - p[0], q[1] - p[1]), L = Math.hypot(q[0] - p[0], q[1] - p[1]), out = i > 3 && i < 11 && i % 2 === 1;
    wall(ctx, W, 0, L, CM.base, T.y - 0.25, S.granite, L > 3 && (out || i === 0) ? [{ u: L / 2, w: 1.5, y0: 486.55, y1: 487.85, trim: false }] : []); band(ctx, W, -0.05, L + 0.05, T.y - 0.25, T.y, 0.12, K.light);
  }
  // iron railing on its edge, open at the two flights
  railing(ctx, F, [[-19.0, 7.9], [-19.0, 11.5], [-16.3, 12.5]], T.y, 1.0, K.iron); railing(ctx, F, [[-12.5, 12.7], ...r.slice(4, 11).map(([u, c]) => [u * 0.993, c - 0.1]), [12.3, 12.75]], T.y, 1.0, K.iron); railing(ctx, F, [[16.6, 12.5], [18.8, 11.2], [18.8, 3.75]], T.y, 1.0, K.iron);
  // the flight on the west side, between two low walls
  const S0 = CM.stair, rise = (T.y - S0.foot) / S0.n, run = (S0.c1 - S0.c0) / (S0.n - 1);
  for (let i = 1; i < S0.n; i++) box(B, F, S0.u - S0.half, S0.u + S0.half, 485.4, T.y - i * rise, S0.c0 + (i - 1) * run - 0.2, S0.c0 + i * run, K.step, 'ft');
  for (const s of [-1, 1]) { const a = S0.u + s * S0.half, b = a + s * 0.35, [p, q] = [Math.min(a, b), Math.max(a, b)], y = (c) => T.y + 0.15 - ((c - S0.c0) * (T.y - S0.foot)) / (S0.c1 - S0.c0), c0 = S0.c0 - 0.1, c1 = S0.c1 + 0.2; B.oquad(F(p, y(c0), c0), F(q, y(c0), c0), F(q, y(c1), c1), F(p, y(c1), c1), K.light, [0, 1, 0]); for (const u of [p, q]) B.oquad(F(u, 485.4, c0), F(u, 485.4, c1), F(u, y(c1), c1), F(u, y(c0), c0), K.granite, F.dir(u === p ? -1 : 1, 0, 0)); box(B, F, p, q, 485.4, y(c1), c1 - 0.1, c1, K.granite, 'f'); railing(ctx, F, [[(p + q) / 2, c0, y(c0)], [(p + q) / 2, c1, y(c1)]], 0, 0.85, K.iron, 0.4); B.use('stone'); }
  for (const [y, c] of [[488.34, 13.65], [488.5, 13.3]]) box(B, F, CM.east2.u - 1.9, CM.east2.u + 1.9, 487, y, 12.5, c, K.step, 'flrt');       // the last steps of the flight on the east side
  // glazed room with a flat roof beside the west tower
  for (const [k, [W, L]] of four(F, A.r).entries()) if (k !== 2 && k !== 1) { wall(ctx, W, 0, L, k === 3 ? CM.base : T.y - 0.1, A.y - 0.45, S.ashlar, k === 0 ? row(3, L, { w: 2.0, y0: 489.3, y1: 492.4, cols: 4, rows: 3 }, 1.6) : [{ u: L - 1.7, w: 2.0, y0: 489.3, y1: 492.4, cols: 4, rows: 3 }]); band(ctx, W, -0.2, L + 0.2, A.y - 0.45, A.y, 0.22, K.light); }
  B.use('paint'); box(B, F, A.r[0] - 0.2, A.r[1], A.y - 0.05, A.y, A.r[2], A.r[3] + 0.2, K.seam, 't'); B.use('stone');
}

/** Side of the esplanade: ground floor under a balcony, in its middle the portal under a shell. */
function entrance(ctx, F0) {
  const { B, near } = ctx, G = CM.gallery, E = CM.entrance, F = subFrame(F0, G.half, G.c, -1, 0), m = G.half, y0 = CM.north - 0.8, H = E.half, d = G.c - E.c, bar = K.bar;
  const at = [4.65, 6.45, 8.25];
  for (const s of [-1, 1]) {
    const a = s < 0 ? 0 : m + H, b = s < 0 ? m - H : 2 * m; wall(ctx, F, a, b, y0, 489.6, { ...S.ashlar, pat: 0 }); wall(ctx, F, a, b, 489.6, G.y - 0.55, S.ashlar, at.map((u) => ({ u: m + s * u, w: 1.28, y0: 490.0, y1: 492.6, cols: 3, rows: 4, bar, trim: false })));
    if (near) for (const u of [3.75, 5.55, 7.35, 9.15]) { box(B, F, m + s * u - 0.18, m + s * u + 0.18, 489.7, 493.0, 0, 0.14, K.light, 'flr'); box(B, F, m + s * u - 0.25, m + s * u + 0.25, 493.0, 493.2, 0, 0.2, K.light, 'flrtd'); }
    B.use('stone'); moulding(B, F, a, b, [[0, 493.2], [0.1, 493.25], [0.1, 493.5], [0.35, 493.7], [0.35, G.y]], K.light);
  }
  B.use('stone'); box(B, F0, -m, m, G.y - 0.1, G.y, G.c, -11.4, K.floor, 't');
  for (const s of [-1, 1]) railing(ctx, F, [[m + s * H, 0.2], [m + s * m, 0.2]], G.y, 0.95, K.iron);
  for (const s of [-1, 1]) { B.F = F; const c0 = -3.4, c1 = -1.5, u0 = m + s * 5.6 - 1.9, u1 = u0 + 3.8; B.use('glass'); box(B, F, u0, u1, G.y, 496.0, c0, c1, GLASS, 'flr'); B.oquad(F(u0, 496, c1), F(u1, 496, c1), F(u1, 496.9, c0), F(u0, 496.9, c0), GLASS, [0, 1, 0]); if (near) { B.use('paint'); for (let i = 0; i <= 5; i++) { const u = u0 + (3.8 * i) / 5; box(B, F, u - 0.03, u + 0.03, G.y, 496, c1, c1 + 0.04, K.iron, 'flr'); B.oquad(F(u - 0.03, 496.03, c1), F(u + 0.03, 496.03, c1), F(u + 0.03, 496.93, c0), F(u - 0.03, 496.93, c0), K.iron, [0, 1, 0]); } for (const y of [494.7, 496]) box(B, F, u0, u1, y - 0.03, y + 0.03, c1, c1 + 0.05, K.iron, 'ftd'); } B.use('stone'); }   // glass houses on the balcony
  // portal block
  const W = subFrame(F, m - H, d, 1, 0), yc = 493.95, r = E.arch;
  wall(ctx, W, 0, 2 * H, y0, G.y, S.ashlar, [{ u: H, w: 2.3, y0: E.floor, y1: 492.0, kind: 'door', leaf: K.oak, panes: 1, depth: 0.5, sill: false, trimW: 0.3 }]);
  for (const s of [0, 1]) { B.F = W; B.use('stone'); B.pat = near ? ASHLAR : 0; const e = s ? subFrame(W, 2 * H, 0, 0, -1) : subFrame(W, 0, -d, 0, 1); box(B, e, 0, d, y0, G.y, -0.1, 0, K.stone, 'f'); B.pat = 0; const u = s ? 2 * H - 0.45 : 0.45; B.pat = near ? 2 : 0; box(B, W, u - 0.45, u + 0.45, y0, 494.4, 0, 0.32, K.stone, 'flr'); B.pat = 0; box(B, W, u - 0.55, u + 0.55, 494.4, 494.65, -0.5, 0.42, K.light, 'fblrtd'); const [x, , z] = W(u, 0, 0); revolve(B, x, z, [[0.2, 494.65], [0.15, 494.8], [0.36, 495.05], [0.36, 495.25], [0.12, 495.55], [0.03, 495.7]], near ? 9 : 5, K.light, { cap: false }); }
  moulding(B, W, H - 1.75, H + 1.75, [[0, 492.35], [0.12, 492.4], [0.12, 492.8], [0.4, 493.05], [0.4, 493.2]], K.light); band(ctx, W, 0, 2 * H, 493.6, G.y, 0.2, K.light);
  if (near) for (const s of [-1, 1]) { const [x, , z] = W(H + s * 1.62, 0, 0.12); revolve(B, x, z, [[0.24, E.floor], [0.24, 489.2], [0.19, 489.35], [0.16, 492.0], [0.24, 492.3]], 9, K.light, { cap: false }); }
  // the shell: ribs in a half-round niche, a moulded arch over it
  const n = near ? 14 : 7, pt = (k, q) => { const t = Math.PI - (Math.PI * k) / n; return [H + q * Math.cos(t), yc + q * Math.sin(t)]; };
  for (let k = 0; k < n; k++) { const [a, b, mid] = [pt(k, r), pt(k + 1, r), pt(k + 0.5, r)], o = [H, yc]; B.otri(W(...o, -0.35), W(...a, 0), W(...mid, -0.12), K.light, W.dir(0, 0, 1)); B.otri(W(...o, -0.35), W(...mid, -0.12), W(...b, 0), K.stone, W.dir(0, 0, 1)); }
  bandAlong(B, W, Array.from({ length: n + 1 }, (_, k) => pt(k, r)), 0.32, 0.28, K.light); for (let k = 0; k < n; k++) { const [a, b] = [pt(k, r + 0.32), pt(k + 1, r + 0.32)]; B.oquad(W(...a, 0.28), W(...b, 0.28), W(...b, -0.8), W(...a, -0.8), K.stone, W.dir(a[0] - H, a[1] - yc, 0)); }
  { const back = subFrame(W, 2 * H, -0.8, -1, 0); planeFan(B, back, Array.from({ length: n + 1 }, (_, k) => pt(k, r + 0.32)), 0, K.stone); }
  if (near) { planeFan(B, W, [[H - 0.55, 494.0], [H + 0.55, 494.0], [H + 0.7, 494.6], [H + 0.45, 495.3], [H, 495.5], [H - 0.45, 495.3], [H - 0.7, 494.6]], 0.12, K.light); for (const s of [-1, 1]) planeFan(B, W, [[H + s * 0.7, 494.0], [H + s * 1.9, 494.0], [H + s * 1.5, 494.5], [H + s * 0.75, 494.8]], 0.06, K.light); }
  // three round steps
  for (let i = 0; i < 4; i++) { const w = 1.75 + i * 0.38, c = 0.75 + i * 0.36, y = E.floor - i * 0.16; box(B, W, H - w, H + w, y0, y, -0.4, c, K.step, 'flrt'); }
}

export function buildCasino(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, F = cmFrame();
  wings(ctx, F); for (const t of CM.towers) tower(ctx, F, t); rotunda(ctx, F); terrace(ctx, F); entrance(ctx, F);
  B.F = null; return B;
}

/** What carries and stops the bicycle: { decks, circles, solids, rails } in world metres. The building's own outline is cut open on the terrace (collider_patches.json). */
export function cmColliders() {
  const F = cmFrame(), xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; }, T = CM.terrace, Q = CM.stair, A = CM.annex.r, y1 = T.y + 1.0;
  const rail = (p) => p.slice(1).map((q, i) => ({ a: xz(...p[i]), b: xz(...q), y0: T.y - 0.3, y1 })), oval = Array.from({ length: 23 }, (_, k) => xz(...rim(-12 + (k * 204) / 22, 0.4)));
  return {
    decks: [{ pts: [at(-19.0, 7.3, T.y), at(18.8, 7.3, T.y)], width: 11 }, { pts: [at(-10.6, 14.2, T.y), at(10.6, 14.2, T.y)], width: 3.2 }, { pts: [at(-6.5, 16.8, T.y), at(6.5, 16.8, T.y)], width: 3.4 }, { pts: [at(Q.u, Q.c1 + 0.1, Q.foot), at(Q.u, Q.c0 - 0.1, T.y), at(Q.u, Q.c0 - 1, T.y)], width: 2 * Q.half }, { pts: [at(CM.east2.u, 13.95, 488.17), at(CM.east2.u, 12.95, T.y), at(CM.east2.u, 12.3, T.y)], width: 2 * CM.east2.half }],
    circles: [[-5.45, 18.3], [-4.2, 18.3], [4.2, 18.3], [5.45, 18.3], [-4.95, 16], [4.95, 16], [-4.6, 13.9], [4.6, 13.9]].map((p) => ({ p: xz(...p), r: 0.16, y0: T.y - 0.5, y1: CM.canopy.y })),
    solids: [
      { ring: T.ring.map((p) => xz(...p)), y0: CM.base, y1: T.y - 0.6 }, { ring: oval, y0: T.y - 0.5, y1: 497 }, { ring: [[-5.6, 9], [5.6, 9], [5.6, 12.95], [-5.6, 12.95]].map((p) => xz(...p)), y0: T.y - 0.5, y1: 498 },
      { ring: [[A[0], 1.6], [A[1], 1.6], [A[1], A[3]], [A[0], A[3]]].map((p) => xz(...p)), y0: T.y - 0.5, y1: 494 },
      ...[-1, 1].map((s) => { const a = Q.u + s * Q.half, b = a + s * 0.35; return { ring: [[a, Q.c0 - 0.1], [b, Q.c0 - 0.1], [b, Q.c1 + 0.2], [a, Q.c1 + 0.2]].map((p) => xz(...p)), y0: 485, y1: T.y + 0.9 }; }),
      { ring: [[-CM.entrance.half, CM.gallery.c + 0.2], [CM.entrance.half, CM.gallery.c + 0.2], [CM.entrance.half, CM.entrance.c - 0.35], [-CM.entrance.half, CM.entrance.c - 0.35]].map((p) => xz(...p)), y0: 487, y1: 497 },
    ],
    rails: [...rail([[-19.0, 7.9], [-19.0, 11.5], [-16.3, 12.5]]), ...rail([[-12.5, 12.7], ...T.ring.slice(4, 11).map(([u, c]) => [u * 0.993, c - 0.1]), [12.3, 12.75]]), ...rail([[16.6, 12.5], [18.8, 11.2], [18.8, 3.75]])],
  };
}
