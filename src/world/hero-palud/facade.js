// Large modern buildings as layers of bands, windows and panels round a plan (w19): one quad per layer and side, the detail is drawn by facade-shader.js. Owner: hero-palud.
// Frames as in geom.js; a plan is walked so that its outside lies to the right hand of +c: south-west, south-east, north-east, north-west (x east, z south).
import earcut from 'earcut';
import { subFrame, box, makeFrame, hash } from './geom.js';

/** World frame: u = x, c = z. */
export const world = () => makeFrame([0, 0], [1, 0], [0, 1]);
export const GROOVED = -8, SQUARED = -2.75, TILES = -7, AGG = 6, PANEL = 7, WIN = 8, CURTAIN = 9, STRIP = 10, SLAB = 11, LOUVRE = 12, BEDS = 13, TOWER = 18, PLANTED = 19, STEEL = 21, SMOOTH = -1, PAINTED = -1.25, DRESSED = 14.3; // GROOVED: plaster with a level groove at every whole number of uv.y; SMOOTH: plaster, without the colour of the stone's grain; PAINTED: fine render under paint, hardly any relief; DRESSED: smooth stone, in relief too
export const JOINT = 7.38;

/** One quad of a front with its own pattern coordinates: uv(u, y) -> [x, y]; without it metres. */
export function face({ B }, F, u0, u1, y0, y1, c, col, pat, uv = null) {
  if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
  B.F = F; B.use('stone'); B.pat = pat; const old = B.uvp; B.uvp = (p) => { const q = F.inv(p); return uv ? uv(q[0], q[1]) : [q[0], q[1]]; };
  B.quad(F(u0, y0, c), F(u1, y0, c), F(u1, y1, c), F(u0, y1, c), col); B.uvp = old; B.pat = 0;
}
/** n windows (or panes) side by side as one quad; `rows` storeys of them, for fronts seen from far away. */
export function windows(ctx, F, u0, u1, y0, y1, c, n, col, pat = WIN, rows = 1) {
  const [x, , z] = F(u0, 0, c), id = Math.floor(hash(Math.round(x * 10), Math.round(z * 10), Math.round(y0 * 10)) * 900), row = Math.round(y0 * 3) % 97;
  face(ctx, F, u0, u1, y0, y1, c, col, pat, (u, y) => [id + (n * (u - u0)) / (u1 - u0), row + 0.0005 + ((rows - 0.001) * (y - y0)) / (y1 - y0)]);
}
/** Flat roof or terrace over a plan [[x, z], ...]. */
export function deck({ B }, F, pts, y, col, pat = 0, along = 'x') {
  B.F = F; B.use('stone'); B.pat = pat; const old = B.uvp; B.uvp = (p) => (along === 'x' ? [p[0], p[2]] : [p[2], p[0]]);
  const I = earcut(pts.flat()), at = (i) => F(pts[i][0], y, pts[i][1]);
  for (let i = 0; i < I.length; i += 3) B.otri(at(I[i]), at(I[i + 1]), at(I[i + 2]), col, [0, 1, 0]);
  B.uvp = old; B.pat = 0;
}
/** Sides of a plan: { F, L, e0, e1 } with e = +1 at an outer corner, -1 at an inner one. */
export function sides(F, P) {
  const n = P.length, turn = (i) => { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n]; return Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) <= 0 ? 1 : -1; };
  return P.map((a, i) => { const b = P[(i + 1) % n]; return { F: subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]), L: Math.hypot(b[0] - a[0], b[1] - a[1]), e0: turn(i), e1: turn((i + 1) % n) }; });
}
export const rect = ([x0, x1, z0, z1]) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
/** Band of concrete that stands out by d from one side, mitred at the corners. first: distance of the first joint from the corner of the band. */
export function ledge(ctx, S, y0, y1, d, col, { pat = AGG, first = 2.1, top = true, under = null, c = 0 } = {}) {
  const { B } = ctx, { F, L, e0, e1 } = S, a = -e0 * d, b = L + e1 * d;
  face(ctx, F, a, b, y0, y1, c + d, col, pat, (u, y) => [u - a - first + 100 * JOINT, y]);
  B.F = F; B.use('stone'); B.pat = 0; const k = under ?? [col[0] * 0.75, col[1] * 0.75, col[2] * 0.75];
  if (top && ctx.near) B.oquad(F(a, y1, c + d), F(b, y1, c + d), F(L, y1, c), F(0, y1, c), col, [0, 1, 0]);
  if (ctx.near || d > 0.5) B.oquad(F(a, y0, c + d), F(b, y0, c + d), F(L, y0, c), F(0, y0, c), k, [0, -1, 0]);
}
/** Metal handrail with posts along one side. */
export function rail({ B, near }, S, y0, y, d, col, step = 3.69) {
  const { F, L, e0, e1 } = S, a = -e0 * d, b = L + e1 * d; B.F = F; const m = B.use('paint'); B.pat = 0;
  box(B, F, a, b, y - 0.06, y, d - 0.06, d, col, near ? 'fbt' : 'f');
  if (near) for (let i = 0, n = Math.max(1, Math.round((b - a) / step)); i <= n; i++) { const u = a + 0.05 + ((b - a - 0.1) * i) / n; box(B, F, u - 0.025, u + 0.025, y0, y - 0.05, d - 0.05, d, col, 'flr'); }
  B.use(m);
}

/**
 * Building block. s: { plan (or r: [x0, x1, z0, z1]), y0, top, layers: [[kind, height], …] from the top, roof: { col, pat, y, along }, skip: 'indices of sides without a front', col }.
 * Kinds: agg (band, stands out by `out`), white, panel, plain, win / strip (rows of windows in groups of `n` windows of width `w`, `gap` between groups), louvre, glass. The last layer reaches down to y0.
 */
export function blockOf(ctx, F, s) {
  const P = s.plan ?? rect(s.r), S = sides(F, P), K = s.col, near = ctx.near;
  S.forEach((side, i) => {
    if (s.skip?.includes(i)) return;
    const layers = s.on?.[i] ?? s.layers; let y = s.top;
    layers.forEach(([kind, h, o = {}], j) => {
      const y0 = j === layers.length - 1 ? s.y0 : y - h, { F: Q, L } = side;
      if (kind === 'agg') { const d = o.out ?? s.out ?? 0.35; ledge(ctx, side, y0, y, d, K.agg, { first: o.first ?? 2.1 }); }
      else if (kind === 'white') { const d = o.out ?? 0.12; ledge(ctx, side, y0, y, d, K.white, { pat: SLAB }); }
      else if (kind === 'panel') face(ctx, Q, 0, L, y0, y, 0, o.col ?? K.panel, PANEL);
      else if (kind === 'slab') face(ctx, Q, 0, L, y0, y, 0, o.col ?? K.white, SLAB);
      else if (kind === 'plain') face(ctx, Q, 0, L, y0, y, 0, o.col ?? K.plain, 0);
      else if (kind === 'louvre') face(ctx, Q, 0, L, y0, y, 0, o.col ?? K.louvre, LOUVRE);
      else if (kind === 'glass') windows(ctx, Q, 0, L, y0, y, 0, Math.max(1, Math.round(L / (o.w ?? 1.25))), o.col ?? K.glass, CURTAIN);
      else {
        const w = o.w ?? 1.25, n = o.n ?? 5, gap = o.gap ?? 1.16, unit = n * w + gap, m = Math.floor((L - gap) / unit), e = (L - m * unit + gap) / 2, sill = o.sill ?? 0.15;
        face(ctx, Q, 0, L, y0, y, -0.02, K.panel, PANEL);
        if (kind === 'strip') windows(ctx, Q, gap, L - gap, y0 + sill, y - 0.05, 0.02, Math.max(1, Math.round((L - 2 * gap) / w)), K.panel, STRIP);
        else if (!near) windows(ctx, Q, e, L - e, y0 + sill, y - 0.1, 0.04, m * n, K.panel, WIN);
        else for (let q = 0; q < m; q++) windows(ctx, Q, e + q * unit, e + q * unit + n * w, y0 + sill, y - 0.1, 0.02, n, K.panel, WIN);
      }
      y = y0;
    });
  });
  if (s.roof) deck(ctx, F, P, s.roof.y ?? s.top - 0.02, s.roof.col, s.roof.pat, s.roof.along);
  if (s.coping) { ctx.B.use('stone'); for (const side of S) { const { F: Q, L } = side; box(ctx.B, Q, 0, L, s.top - 0.03, s.top + 0.06, -0.35, 0.03, s.coping, near ? 'fbt' : 't'); } }
}
