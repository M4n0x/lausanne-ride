// The great hall of the station inside (w29): stone floor, two rows of shops, the wide arch to the square under five baskets of flowers, the clock with its two figures over the doors to
// platform 1, twenty tall windows, a coffered ceiling with its lamp of three globes. Every number: hall-plan.js. Near model only. Node-safe.
// Its light is laid into the colours (hall-light.js); what shines or carries a picture is material 'lit' (hall-pictures.js). The figures are plain draped shapes.
import { rgb, hash } from './geom.js';
import { faceNorth, faceSouth, faceWest, faceEast, makeFace, rect, fbox, polyDir, archPts } from './facade.js';
import { mould } from './fronts.js';
import { ornAt, ornUV, carve, eggs, melt, setShape, body, hung, band, rosette } from './hall-carving.js';
import { HALL, ARCH, EXITS, DOOR, SHOP_BAYS, THINGS } from './hall-plan.js';
import { WALLS, PORCHES } from './station-plan.js';
import { slopes, slopeAt } from './platform-plan.js';
import { lighted, shownAt, GREAT_LIGHT } from './hall-light.js';
import { lit, litUV, litAt } from './hall-pictures.js';
import { hallCTasks } from './hall-c.js';

export const HC = {
  wall: rgb('#d0c5b5'), light: rgb('#dacfbf'), low: rgb('#b5a997'), line: rgb('#9a8a78'), gold: rgb('#b49b68'), gilt: rgb('#c5a970'), umber: rgb('#6b5330'), granite: rgb('#747b84'), panel: rgb('#5c6064'), white: rgb('#dadbd8'), plaster: rgb('#d3d4d0'),
  slab: rgb('#abaaa2'), band: rgb('#908f8a'), cross: rgb('#807f7b'), joint: rgb('#ad8a70'), wood: rgb('#84452a'), brown: rgb('#4b2a1a'), black: rgb('#1c1c1d'), iron: rgb('#26292b'), steel: rgb('#9ba1a4'), blue: rgb('#2f4f9e'), red: rgb('#c43a3a'), green: rgb('#2f8a72'), grey: rgb('#3a4047'), bench: rgb('#a8763f'), crown: rgb('#7f8d99'),
};
const M = HALL.mid, F0 = HALL.granite, LOW = HALL.low, HIGH = HALL.high, BASE = 446.9;

/** A wall in pieces of at most `step` metres (each corner gets its own light); holes = [s0, s1, y0, y1]. */
export function sheet({ B }, F, s0, s1, y0, y1, { d = 0, col = HC.wall, jt = 6, holes = [], step = 2.6 } = {}) {
  const cut = (a, b, q) => { const L = [...new Set([a, b, ...q.filter((x) => x > a + 1e-3 && x < b - 1e-3)])].sort((x, y) => x - y), R = []; for (let i = 0; i + 1 < L.length; i++) { const n = Math.max(1, Math.ceil((L[i + 1] - L[i]) / step - 1e-6)); for (let k = 0; k < n; k++) R.push(L[i] + ((L[i + 1] - L[i]) * k) / n); } return [...R, b]; };
  const S = cut(s0, s1, holes.flatMap((h) => [h[0], h[1]])), Y = cut(y0, y1, holes.flatMap((h) => [h[2], h[3]])); B.use('stone'); B.jt = jt;
  for (let j = 0; j + 1 < Y.length; j++) for (let i = 0; i + 1 < S.length; i++) { const s = (S[i] + S[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; if (!holes.some((h) => s > h[0] && s < h[1] && y > h[2] && y < h[3])) rect(B, F, S[i], S[i + 1], Y[j], Y[j + 1], d, col); }
  B.jt = 0;
}
/** Level surface in pieces; dir 1 = seen from above. */
export function level({ B }, u0, u1, v0, v1, y, col, dir = 1, step = 2.6, jt = 0) {
  const n = Math.max(1, Math.ceil((u1 - u0) / step)), m = Math.max(1, Math.ceil((v1 - v0) / step)), du = (u1 - u0) / n, dv = (v1 - v0) / m; B.use('stone'); B.jt = jt;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const [a, c] = [u0 + i * du, v0 + j * dv]; polyDir(B, [[a, y, c], [a + du, y, c], [a + du, y, c + dv], [a, y, c + dv]], col, [0, dir, 0]); } B.jt = 0;
}
/** Side of a step or an opening: a vertical strip at s from depth d0 to d1, looking along the wall (q = 1: to larger s). */
export function side({ B }, F, s, y0, y1, d0, d1, q, col = HC.wall, jt = 0) {
  B.use('stone'); B.jt = jt; const n = Math.max(1, Math.ceil((y1 - y0) / 3)); for (let k = 0; k < n; k++) { const [a, b] = [y0 + ((y1 - y0) * k) / n, y0 + ((y1 - y0) * (k + 1)) / n]; polyDir(B, [F.P(s, a, d0), F.P(s, b, d0), F.P(s, b, d1), F.P(s, a, d1)], col, [F.t[0] * q, 0, F.t[1] * q]); } B.jt = 0;
}
/** Under or upper side of a step at height y. */
const ledge = ({ B }, F, s0, s1, y, d0, d1, dir, col = HC.wall) => { B.use('stone'); B.jt = 0; polyDir(B, [F.P(s0, y, d0), F.P(s1, y, d0), F.P(s1, y, d1), F.P(s0, y, d1)], col, [0, dir, 0]); };
export const metal = ({ B }, F, s0, s1, y0, y1, d0, d1, col, faces = 'flrdu') => { B.use('metal'); B.jt = 2; fbox(B, F, s0, s1, y0, y1, d0, d1, col, faces); B.jt = 0; };
/** Something with a picture that does not shine itself: as bright as the hall is there. */
export const shown = (ctx, F, s0, s1, y0, y1, d, key, k = 1) => lit(ctx.B, F, s0, s1, y0, y1, d, key, shownAt(ctx.light, F.P((s0 + s1) / 2, (y0 + y1) / 2, d), F.N).map((x) => x * k));
const both = (f) => { f(-1); f(1); };

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- floor

/** Square slabs in pairs, framed by darker bands that meet the pilasters of the shops. areas: [u0, u1, v0, v1, a way out (platform-plan.js) in which it rises to the platform]. */
export function floorOf(ctx, areas, { mid = M, u = 1.94, v = 1.91, v0 = 0.4 } = {}) {
  const { B, env } = ctx, cuts = (a, b, c, p) => { const L = [], w = (p - 0.42) / 2; for (let k = Math.floor((a - c) / p) - 1; k <= (b - c) / p + 1; k++) { const q = c + k * p; L.push([q - 0.21, q + 0.21, 1], [q + 0.21, q + 0.21 + w, 0], [q + 0.21 + w, q + 0.21 + 2 * w, 0]); } return L.map(([x, y, z]) => [Math.max(a, x), Math.min(b, y), z, x]).filter(([x, y]) => y - x > 0.02); };
  B.use('stone'); B.jt = 0; const low = (x, z) => env.ground(x, z) + 0.025;
  for (const [a, b, c, d, out] of areas) for (const [u0, u1, bu, x] of cuts(a, b, mid, u)) for (const [w0, w1, bv, z] of cuts(c, d, v0, v)) { const h = hash(Math.round(x * 50), Math.round(z * 50)), k = (bu && bv ? 0.95 : 0.9) + 0.2 * h, base = bu && bv ? HC.cross : bu || bv ? HC.band : HC.slab, P = (x, z) => [x, out ? slopeAt(out, z, low(x, out.from)) : low(x, z), z]; polyDir(B, [P(u0, w0), P(u1, w0), P(u1, w1), P(u0, w1)], [base[0] * k, base[1] * k, base[2] * k * (1.02 - 0.04 * h)], [0, 1, 0]); }
}

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- shops

/** One row of shops: pilasters of golden stone on granite, a grilled window over a panel, a strip of light, the shop window; a cornice that steps round every pilaster. */
function shops(ctx, key) {
  const { B } = ctx, R = SHOP_BAYS[key], west = key === 'west', F = west ? faceEast(R.u) : faceWest(R.u), d1 = -0.16, d2 = -0.32, top = 454.02, edge = [R.from, ...R.mid.flatMap((m) => [m - 0.55, m + 0.55]), R.to], path = [];
  for (let k = 0; k < edge.length; k += 2) {
    const [a, b] = [edge[k], edge[k + 1]], p = k ? a + 0.13 : a, q = k + 2 < edge.length ? b - 0.13 : b;
    for (const [y0, y1, col, jt] of [[BASE, F0, HC.granite, 3], [F0, top, HC.gold, 0]]) {
      sheet(ctx, F, p, q, y0, y1, { col, jt }); if (p > a) { sheet(ctx, F, a, p, y0, y1, { d: d1, col, jt }); side(ctx, F, p, y0, y1, d1, 0, -1, col, jt); side(ctx, F, a, y0, y1, d2, d1, -1, col, jt); } if (q < b) { sheet(ctx, F, q, b, y0, y1, { d: d1, col, jt }); side(ctx, F, q, y0, y1, d1, 0, 1, col, jt); side(ctx, F, b, y0, y1, d2, d1, 1, col, jt); }
    }
    B.use('stone'); for (const y of [453.7, 453.8]) rect(B, F, p, q, y, y + 0.03, 0.004, HC.umber); path.push([p, 0], [q, 0], [q, d1], [b, d1]); if (k + 2 < edge.length) path.push([b, d2 + 0.06], [edge[k + 2], d2 + 0.06], [edge[k + 2], d1], [edge[k + 2] + 0.13, d1]);
  }
  R.mid.forEach((m, k) => {
    const [a, b] = [m - 0.55, m + 0.55], n = west ? k : 7 + k; sheet(ctx, F, a, b, 453.5, top, { d: d2, col: HC.gold, jt: 0 }); sheet(ctx, F, a, b, 450.9, 452.15, { d: d2, col: HC.gold, jt: 0 });
    B.use('stone'); B.jt = 3; rect(B, F, m - 0.2, m + 0.2, 451.2, 451.92, d2 + 0.012, HC.panel); B.jt = 0; for (const s of [-0.34, 0.26]) fbox(B, F, m + s, m + s + 0.08, 451.05, 452.05, d2, d2 + 0.03, HC.gilt, 'flr'); fbox(B, F, a, b, 452.09, 452.17, d2, d2 + 0.07, HC.umber, 'fdu');
    const on = [0.85, 0.12, 0.7, 0.1, 0.45, 0.9, 0.1][n % 7]; lit(B, F, a, b, 452.17, 453.5, d2 - 0.03, 'grille', [on, on * 0.95, on * 0.85]);
    metal(ctx, F, a, b, 450.22, 450.9, d2, d2 + 0.12, HC.steel); lit(B, F, a + 0.02, b - 0.02, 450.25, 450.88, d2 + 0.122, 'white', [0.8, 0.79, 0.74]);
    lit(B, F, a, b, 447.42, 450.22, d2 - 0.02, 'shop' + ((n * 3) % 4), [0.46, 0.43, 0.37]); for (const s of [a, b - 0.05]) metal(ctx, F, s, s + 0.05, 447.3, 450.22, d2, d2 + 0.05, HC.iron, 'flr');
  });
  // cornice, the flat roof behind it, the ends of the row
  B.use('stone'); B.jt = 0; const at = path.filter(([s, d], k) => !k || s !== path[k - 1][0] || d !== path[k - 1][1]).map(([s, d]) => { const p = F.P(s, 0, d); return [p[0], p[2]]; }); B.sweep(at, top, [[0, 0], [0.035, 0.03], [0.045, 0.1], [0.1, 0.18], [0.12, 0.2], [0.12, 0.31], [-0.12, 0.33]], HC.gilt, { side: west ? -1 : 1 });
  const [w0, w1] = west ? [HIGH.w, R.u] : [R.u, HIGH.e]; level(ctx, w0, w1, R.from, R.to, HALL.roof, HC.gold);
  const Fe = west ? faceSouth(R.to) : faceNorth(R.from); sheet(ctx, Fe, w0, w1, BASE, F0, { col: HC.granite, jt: 3 }); sheet(ctx, Fe, w0, w1, F0, top, { col: HC.gold, jt: 0 }); mould(ctx, Fe, west ? w0 - 0.01 : w0, west ? w1 : w1 + 0.01, [[0, top], [0.045, top + 0.1], [0.12, top + 0.2], [0.12, HALL.roof], [0, HALL.roof]], HC.gilt);
  const bay = (k) => R.mid[k], name = (k, w, y0, y1, d, pic, col, back) => { metal(ctx, F, bay(k) - w, bay(k) + w, y0, y1, d2, d - 0.004, back, 'lrdu'); lit(B, F, bay(k) - w, bay(k) + w, y0, y1, d, pic, col); };
  if (west) { name(0, 0.5, 449.93, 450.16, -0.17, 'visitor', [0.7, 0.7, 0.68], HC.steel); name(6, 0.4, 449.9, 450.16, -0.17, 'kiosk', [0.9, 0.95, 1], HC.steel); name(1, 0.66, 453.62, 453.86, 0.1, 'restaurant', [1.1, 0.8, 0.7], HC.black); name(5, 0.45, 453.6, 453.9, 0.1, 'cafe', [1.1, 0.8, 0.7], HC.black); } else name(1, 0.5, 449.93, 450.16, -0.17, 'cafe', [0.9, 0.8, 0.7], HC.black);
}

/** Walls of the two corners without shops, the ways through them into the wings. */
function corners(ctx) {
  const way = (F, [v0, v1, top], a, b, deep, holes = []) => {                // wall with a wide opening in a black frame; its sides and lintel go on through the thick of the wall
    const h = [[v0, v1, BASE, top], ...holes]; sheet(ctx, F, a, b, BASE, F0, { col: HC.granite, jt: 3, holes: h }); sheet(ctx, F, a, b, F0, 454.2, { holes: h });
    for (const [s, q] of [[v0, 1], [v1, -1]]) { side(ctx, F, s, BASE, F0, -deep, 0, q, HC.granite, 3); side(ctx, F, s, F0, top, -deep, 0, q, HC.low, 6); } ledge(ctx, F, v0, v1, top, -deep, 0, -1, HC.low);
    metal(ctx, F, v0 - 0.08, v0 + 0.1, 447.2, top + 0.12, -0.06, 0.05, HC.black, 'flr'); metal(ctx, F, v1 - 0.1, Math.min(b, v1 + 0.08), 447.2, top + 0.12, -0.06, 0.05, HC.black, 'flr'); metal(ctx, F, v0, v1, top - 0.1, top + 0.12, -0.06, 0.05, HC.black, 'fdu');
  };
  way(faceEast(HALL.sw[0]), EXITS.west, 16, 19.8, 2); way(faceWest(HALL.ne[1]), EXITS.east, 0, 7.5, 2);
}

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- north wall

const CY = ARCH.top - 7.365;                                              // middle of the circle of the arch
/** Point of the north wall at radius r of the arch and angle a from its crown. */
const onArch = (F, r, a, d) => F.P(M + r * Math.sin(a), CY + r * Math.cos(a), d);
const HALF = Math.asin(5.15 / 7.365), SPRING = ARCH.top - ARCH.rise;

function northWall(ctx) {
  const { B } = ctx, F = faceSouth(LOW.n), top = 457.8, W = HC.wall, E = [ARCH.s0 - 0.55, ARCH.s1 + 0.55];
  // granite, wall with the arch cut out (to its carved frame), what stands before it beside the frame
  for (const s of [-1, 1]) {
    const at = (a, b) => (s < 0 ? [M - b, M - a] : [M + a, M + b]), end = s < 0 ? M - LOW.w : HALL.ne[1] - M, col = (a, b, d) => { const [p, q] = at(a, b); sheet(ctx, F, p, q, BASE, F0, { d, col: HC.granite, jt: 3 }); return [p, q]; };
    { const [p, q] = col(5.7, 6.1, 0); sheet(ctx, F, p, q, F0, top, {}); } { const [p, q] = col(6.1, 6.8, 0.12); sheet(ctx, F, p, q, F0, 457.95, { d: 0.12 }); ledge(ctx, F, p, q, 457.95, -0.3, 0.12, 1); } { const [p, q] = col(6.8, 8.55, 0.35); sheet(ctx, F, p, q, F0, 458.5, { d: 0.35 }); ledge(ctx, F, p, q, 458.5, -0.4, 0.35, 1); sheet(ctx, F, p, q, 457, 458.5, { d: -0.4 }); }
    for (const [a, d0, d1, y1] of [[6.1, 0, 0.12, 457.95], [6.8, 0.12, 0.35, 458.5]]) { side(ctx, F, M + s * a, BASE, F0, d0, d1, -s, HC.granite, 3); side(ctx, F, M + s * a, F0, y1, d0, d1, -s, W, 6); }
    side(ctx, F, M + s * 8.55, s > 0 ? BASE : 454.3, F0 > 454.3 ? F0 : s > 0 ? F0 : 458.5, 0, 0.35, s, s > 0 ? HC.granite : W, s > 0 ? 3 : 6); if (s > 0) side(ctx, F, M + 8.55, F0, 458.5, -0.4, 0.35, 1, W, 6); else side(ctx, F, M - 8.55, 457, 458.5, -0.4, 0, -1, W, 6);
    // beyond it the plain wall, over the shops in the west, down to the floor in the east
    const [p, q] = s < 0 ? [HIGH.w, M - 8.55] : [M + 8.55, HALL.ne[1]]; if (s > 0) { sheet(ctx, F, p, q, BASE, F0, { col: HC.granite, jt: 3 }); sheet(ctx, F, p, q, F0, 457, {}); } else sheet(ctx, F, p, q, 454.2, 457, {}); void end;
    frieze(ctx, F, p + 0.3, q - 0.3, 455.45, 456.5); level(ctx, p, q, HIGH.n, LOW.n, 457, HC.low);
    // carved strip beside the arch, string round the block
    const [g0, g1] = at(6.32, 6.76); hung(ctx, F, (g0 + g1) / 2, (g1 - g0) / 2, 449.9, 455.06, 0.09, { rep: 1.29, d: 0.12, col: HC.light }); const [b0, b1] = at(6.8, 8.55); mould(ctx, F, b0, b1, [[0.35, 455.28], [0.4, 455.31], [0.41, 455.42], [0.35, 455.47]], HC.light);
    // jambs of the arch, carved
    const [j0, j1] = at(5.15, 5.7); sheet(ctx, F, j0, j1, BASE, F0, { d: -0.02, col: HC.granite, jt: 3 }); side(ctx, F, M + s * 5.7, BASE, F0, -0.02, 0, -s, HC.granite);
    side(ctx, F, M + s * 5.15, BASE, F0, -1, -0.02, -s, HC.granite, 3); side(ctx, F, M + s * 5.15, F0, SPRING, -1, -0.13, -s, HC.low, 6);
  }
  // over the arch: arch stones, wall up to the walk before the windows
  const n = 28, ys = (u) => CY + Math.sqrt(Math.max(0, 7.93 ** 2 - (u - M) ** 2)); B.use('stone'); for (let k = 0; k < n; k++) { const [a, b] = [E[0] + ((E[1] - E[0]) * k) / n, E[0] + ((E[1] - E[0]) * (k + 1)) / n], [p, q] = [ys(a), ys(b)], cut = [Math.max(p, q) + 0.01, 454, 455.28].filter((y, i) => !i || y > Math.max(p, q) + 0.05); B.jt = 6; polyDir(B, [F.P(a, p, 0), F.P(b, q, 0), F.P(b, cut[0], 0), F.P(a, cut[0], 0)], W, F.N); for (let i = 0; i < cut.length; i++) rect(B, F, a, b, cut[i], cut[i + 1] ?? top, 0, W); }
  B.jt = 0; stones(ctx, F, 7.93, (a) => 8.7 + 0.32 * Math.max(0, Math.abs(a) - 0.35), Math.asin(5.7 / 7.93), 27, 0.006);
  // the carved frame of the arch and its jambs, whose rings meet where the arch springs; its soffit
  const end = (q) => Math.asin((q - 2.215) / q), n1 = 24, n2 = 4, foot = (q) => CY + q * Math.cos(end(q));
  rim(ctx, n1, (q, k, d) => onArch(F, q, end(q) * ((2 * k) / n1 - 1), d), (k) => { const a = HALF * ((2 * k) / n1 - 1); return [Math.sin(a), Math.cos(a)]; });
  for (const s of [-1, 1]) { rim(ctx, n2, (q, k, d) => F.P(M + s * (q - 2.215), F0 + ((foot(q) - F0) * k) / n2, d), () => [s, 0]); B.use('stone'); for (let i = 0; i + 1 < RIM.length; i++) { const [[p, d0], [q, d1]] = [RIM[i], RIM[i + 1]], x = (r) => M + s * (r - 2.215); polyDir(B, [F.P(x(p), F0, d0), F.P(x(q), F0, d1), F.P(x(q), F0, -0.14), F.P(x(p), F0, -0.14)], HC.low, [0, -1, 0]); } }
  B.use('stone'); for (let k = 0; k < n1; k++) { const [a, b] = [HALF * ((2 * k) / n1 - 1), HALF * ((2 * (k + 1)) / n1 - 1)], c = (a + b) / 2; polyDir(B, [onArch(F, 7.365, a, -0.13), onArch(F, 7.365, b, -0.13), onArch(F, 7.365, b, -1), onArch(F, 7.365, a, -1)], HC.low, [-Math.sin(c), -Math.cos(c), 0]); }
}
/** Profile of the frame round the arch from outside: [radius, before the wall, colour, 1 = carved from here to the next]: two fillets, a round moulding with shields between curled leaves. */
const RIM = [[7.99, 0, HC.light], [7.97, 0.07, HC.light], [7.88, 0.07, HC.low], [7.86, 0.02, HC.light, 1], [7.72, 0.01, HC.light, 1], [7.56, -0.04, HC.wall, 1], [7.44, -0.12, HC.light], [7.365, -0.13]];
function rim({ B }, n, P, out) {
  for (let k = 0; k < n; k++) for (let i = 0; i + 1 < RIM.length; i++) { const [r0, d0, col, cut] = RIM[i], [r1, d1] = RIM[i + 1], o = out(k + 0.5), h = (q) => (q - 7.44) / 0.42; B.use('stone'); B.jt = cut ? 5 : 0; polyDir(B, [P(r0, k, d0), P(r0, k + 1, d0), P(r1, k + 1, d1), P(r1, k, d1)], col, [o[0] * (d1 - d0), o[1] * (d1 - d0), r0 - r1], cut ? [[0, r0], [1, r0], [1, r1], [0, r1]].map(([x, q]) => ornAt('egg', x, h(q))) : undefined); }
  B.jt = 0;
}
/** Back of the loggia, seen from the hall through the arch: stone between the outlines of its three vaults. */
function vaultEnds(ctx) {
  const { B } = ctx, F = faceSouth(-1), V = PORCHES.slice(0, 3).map(([a, b], k) => { const w = (b - a) / 2, r = (w * w + 2.58 * 2.58) / 5.16; return { a, b, m: (a + b) / 2, r, y: (k === 1 ? 453.1 : 453) - r }; }), low = (u) => { const o = V.find((q) => u > q.a && u < q.b); return o ? o.y + Math.sqrt(o.r ** 2 - (u - o.m) ** 2) : 450.45; };
  const U = [...new Set([ARCH.s0, ARCH.s1, ...V.flatMap((o) => [o.a, o.b]).filter((u) => u > ARCH.s0 && u < ARCH.s1), ...Array.from({ length: 27 }, (_, k) => ARCH.s0 + (10.3 * (k + 0.5)) / 27)])].sort((p, q) => p - q); B.use('stone'); B.jt = 6;
  for (let k = 0; k + 1 < U.length; k++) { const [a, b] = [U[k], U[k + 1]], top = (u) => CY + Math.sqrt(7.365 ** 2 - (u - M) ** 2) + 0.02, [p, q] = [low(a + 1e-5), low(b - 1e-5)]; if (top(a) > p + 0.01 || top(b) > q + 0.01) polyDir(B, [F.P(a, p, 0), F.P(b, q, 0), F.P(b, Math.max(q, top(b)), 0), F.P(a, Math.max(p, top(a)), 0)], HC.wall, F.N); } B.jt = 0;
}
/** Ring of arch stones, flush with the wall, in thin red joints. */
function stones({ B }, F, r0, r1, a1, n, d, c = [M, CY]) {
  B.use('stone'); B.jt = 0; const P = (r, a, q) => F.P(c[0] + r * Math.sin(a), c[1] + r * Math.cos(a), q), w = 0.0036 / r0;
  for (let k = 0; k < n; k++) { const [a, b] = [-a1 + (2 * a1 * k) / n, -a1 + (2 * a1 * (k + 1)) / n], t = 0.95 + 0.1 * hash(k, 31), col = HC.wall.map((x, i) => x * t * [1.01, 1, 0.98][i]), o = r1((a + b) / 2); polyDir(B, [P(r0, a, d), P(r0, b, d), P(o, b, d), P(o, a, d)], col, F.N); polyDir(B, [P(r0, b - w, d + 0.003), P(o, b - w, d + 0.003), P(o, b + w, d + 0.003), P(r0, b + w, d + 0.003)], HC.joint, F.N); polyDir(B, [P(o, a, d + 0.003), P(o, b, d + 0.003), P(o + 0.008, b, d + 0.003), P(o + 0.008, a, d + 0.003)], HC.joint, F.N); }
}
/** Frieze of shallow flutes with stems of two and three flowers in turn, in groups of `per`, 0.3 m each. */
function frieze(ctx, F, s0, s1, y0, y1, per = 6) {
  const p = 0.297, gap = 0.37, w = per * p, n = Math.max(1, Math.floor((s1 - s0 + gap) / (w + gap))), a = (s0 + s1 - n * w - (n - 1) * gap) / 2; for (let k = 0; k < n; k++) band(ctx, F, a + k * (w + gap), a + k * (w + gap) + w, y0, y1, [0.004, 0.004], ['buds2', 'buds3', 'buds2'], p, HC.wall);
}

/** Five stacks of three flower baskets on a crown of leaves over the arch: [half width, how far it stands out, share of the height]; the bowls narrow at their cords, the heaps of flowers swell. */
const VASE = [[0.66, 0.26, 0], [0.68, 0.32, 0.06], [0.64, 0.3, 0.15], [0.6, 0.25, 0.17], [0.62, 0.28, 0.22], [0.64, 0.3, 0.25], [0.68, 0.37, 0.27], [0.68, 0.38, 0.36], [0.62, 0.33, 0.44], [0.57, 0.26, 0.45], [0.6, 0.29, 0.54], [0.66, 0.36, 0.57], [0.65, 0.36, 0.65], [0.6, 0.31, 0.72], [0.55, 0.25, 0.73], [0.58, 0.28, 0.8], [0.63, 0.34, 0.83], [0.61, 0.32, 0.91], [0.5, 0.22, 0.97], [0.3, 0.08, 1]];
/** Between two stacks: three rows of scrolls with a hanging garland each (as the picture 'swag' has them). x0…x1 = the whole picture. */
const swag = (x0, x1, y0, y1) => { const w = x1 - x0, h = y1 - y0, r = 0.135 * w; return (s, y) => { let f = 9, z = 0; const x = Math.min(s - x0, x1 - s); for (const t of [0.7, 0.42, 0.13]) { const c = y0 + h * t, a = Math.hypot(x - 1.12 * r, y - c) - r; if (a < 0) z = Math.max(z, 0.1 - 0.05 * Math.min(1, (a + r) / r)); f = Math.min(f, a); const q = Math.min(1, Math.max(0, (x / w - 0.27) / 0.23)), m = Math.sin((Math.PI / 2) * q), half = h * 0.036 * (0.5 + 0.5 * m), b = x < 0.24 * w ? Math.hypot(x - 0.27 * w, y - c + 0.45 * r) - half : (Math.abs(y - (c - 0.45 * r - 0.088 * h * m)) - half) / (1.35 - 0.35 * m); if (b < 0) z = Math.max(z, 0.02 + 0.065 * Math.sqrt(Math.min(1, -b / half))); f = Math.min(f, b); } return [f, z]; }; };
/** The stacks, scrolls and garlands between them, carved pendants under them, the string they stand on. */
function baskets(ctx) {
  const { B } = ctx, F = faceSouth(LOW.n), U = [101.9, 104.47, 107.08, 109.64, 112.16], y0 = 455.37, y1 = 457.78, feet = [[452.69, 453.32], [454.14, 454.43], [454.64, 454.65], [454.49, 454.21], [453.42, 452.79]], block = (a, b, p, q, d, col = HC.light, faces = 'flrd') => fbox((B.use('stone'), B), F, a, b, p, q, 0, d, col, faces);
  mould(ctx, F, M - 6.1, M + 6.1, [[0, 455.24], [0.06, 455.28], [0.07, 455.36], [0, 455.38]], HC.light, { ends: false });
  U.forEach((u, k) => {
    body(ctx, F, u, VASE.map(([w, q, t]) => [w, q, y0 + (y1 - y0) * t]), { col: HC.light, uv: ornUV('vase', u - 0.69, u + 0.69, y0, y1) }); block(u - 0.72, u + 0.72, 455.14, y0, 0.29, HC.light, 'flrdu');
    [-1, 1].forEach((s, i) => { const c = u + s * 0.43; block(c - 0.17, c + 0.17, 454.97, 455.14, 0.17); hung(ctx, F, c, 0.13, feet[k][i], 454.97, 0.1, { rep: 0.78, col: HC.light, tip: true }); }); band(ctx, F, u - 0.29, u + 0.29, 454.72, 454.95, [0.03, 0.05], 'buds', 0.29, HC.light); rect(B, F, u - 0.26, u + 0.26, 454.95, 455.14, 0.012, HC.light);
    if (k < 4) { const [a, b] = [u + 0.6, U[k + 1] - 0.6]; carve(ctx, F, [a - 0.02, b + 0.02, y0 + 0.02, y1 - 0.12], 14, 24, swag(a, b, y0 + 0.05, y1 - 0.1), { col: HC.wall, uv: ornUV('swag', a, b, y0 + 0.05, y1 - 0.1) }); band(ctx, F, u + 0.76, U[k + 1] - 0.76, 455.08, 455.235, [0.004, 0.004], 'flutes', 3, HC.light, 0.4); }
  });
  const w = U[1] - U[0] - 1.2, half = swag(0, w, y0 + 0.05, y1 - 0.1), pic = ornUV('swag', 0, w, y0 + 0.05, y1 - 0.1); for (const [e, a, b] of [[U[0], -0.96, -0.58], [U[4], 0.58, 0.96]]) carve(ctx, F, [e + a, e + b, y0 + 0.02, y1 - 0.12], 5, 24, (u, y) => { const q = Math.abs(u - e) - 0.6, [f, z] = half(Math.min(q, 0.2 * w), y); return [f + Math.max(0, q - 0.2 * w), z]; }, { col: HC.wall, uv: (u, y) => pic(Math.abs(u - e) - 0.6, y) });      // outside the scrolls alone
  // walk before the windows with its thin rail
  level(ctx, M - 6.8, M + 6.8, HIGH.n, LOW.n, 457.8, HC.low); B.use('metal'); B.jt = 2; for (const y of [458.12, 458.44]) B.beam([M - 6.75, y, -0.12], [M + 6.75, y, -0.12], 0.035, 0.035, HC.steel, [0, 1, 0]); for (let k = 0; k <= 8; k++) B.beam([M - 6.75 + k * 1.6875, 457.8, -0.12], [M - 6.75 + k * 1.6875, 458.44, -0.12], 0.035, 0.035, HC.steel, [1, 0, 0]); B.jt = 0;
}

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- windows

const WIN = [[8.07, 9.29], [6.22, 7.47], [4.16, 5.43], [2.31, 3.59], [0.35, 1.6]], SPANS = [...WIN.map(([a, b]) => [-b, -a]), ...WIN.slice().reverse()];
/** Ten tall windows between eight-sided columns, small ones over them, the walls beside and above. north: a ledge with a platform instead of the two upper ones in the middle. */
function windows(ctx, north) {
  const { B } = ctx, F = north ? faceSouth(HIGH.n) : faceNorth(HIGH.s), dg = north ? HALL.glass.n - HIGH.n : HIGH.s - HALL.glass.s, foot = north ? 457.8 : 458.43, y0 = 459, top = HALL.cornice, E = [-10, 10], cuts = [E[0], ...SPANS.flat(), E[1]], bright = north ? [1.57, 1.6, 1.62] : [1.72, 1.72, 1.68];
  for (let k = 0; k < cuts.length; k += 2) {                                  // columns: two slanting faces, a flat front, the sides back to the glass
    const [a, b] = [M + cuts[k], M + cuts[k + 1]], w = Math.min(0.17, (b - a) * 0.27), first = !k, last = k + 2 === cuts.length, p = first ? a : a + w, q = last ? b : b - w, d1 = dg * 0.45, sl = (s0, e0, s1, e1, dir) => { for (let i = 0; i < 4; i++) { const [m, n] = [y0 - 0.02 + (i * (468.1 - y0)) / 4, y0 - 0.02 + ((i + 1) * (468.1 - y0)) / 4]; B.use('stone'); B.jt = 6; polyDir(B, [F.P(s0, m, e0), F.P(s1, m, e1), F.P(s1, n, e1), F.P(s0, n, e0)], HC.wall, [F.N[0] + F.t[0] * dir, 0, F.N[2] + F.t[1] * dir]); } };
    sheet(ctx, F, p, q, y0, 468.1, { step: 2.3 }); if (!first) { sl(a, d1, p, 0, -1); side(ctx, F, a, y0, 468.1, dg, d1, -1, HC.wall, 6); } if (!last) { sl(q, 0, b, d1, 1); side(ctx, F, b, y0, 468.1, dg, d1, 1, HC.wall, 6); }
    if (!first && !last && k % 4 === 0) for (const s of [0.3, 0.5, 0.7]) { B.use('stone'); rect(B, F, p + (q - p) * s - 0.012, p + (q - p) * s + 0.012, y0 + 0.4, 467.8, 0.004, HC.low); }
  }
  sheet(ctx, F, M - 10, M + 10, 468.1, top, {}); ledge(ctx, F, M - 9.48, M + 9.48, 468.1, dg, 0, -1); sheet(ctx, F, M - 10, M + 10, foot, y0, { col: HC.light, jt: 0 }); ledge(ctx, F, M - 9.48, M + 9.48, y0 - 0.02, dg, 0, 1, HC.light);
  SPANS.forEach(([a, b]) => {
    const [s0, s1] = [M + a, M + b], c = (s0 + s1) / 2, mid = north && Math.abs(a + b) < 2.5, t = mid ? 464.98 : 465.18; for (let j = 0; j < 3; j++) { const [p, q] = [y0 + ((t - y0) * j) / 3, y0 + ((t - y0) * (j + 1)) / 3]; lit(B, F, s0, s1, p, q, dg, 'sky', bright); }
    if (mid) return; fbox((B.use('stone'), B), F, s0, s1, t, 465.8, dg - 0.02, dg * 0.35, HC.wall, 'fdu'); for (const [p, q] of [[s0, c], [c, s1]]) lit(B, F, p, q, 465.8, 468.1, dg, 'skyTop', bright.map((x) => x * 0.85)); B.use('stone'); B.jt = 0; const o = F.P(c, 0, dg + 0.08), f = north ? 0 : Math.PI; B.cyl(o[0], o[2], 0.115, 465.8, 468.1, HC.light, { a0: f, a1: f + Math.PI, seg: 6 });
  });
  // walls beside them with a tall blind field, to the corners
  const side0 = north ? 0 : HIGH.s - LOW.s, y = north ? 456.9 : 458.43; for (const s of [-1, 1]) { const [p, q] = s < 0 ? [HIGH.w, M - 10] : [M + 10, HIGH.e], c = s < 0 ? 95.8 : 118.3; sheet(ctx, F, p, q, y, top, { d: side0, holes: [[c - 0.8, c + 0.8, 459, 467]] }); blind(ctx, F, c - 0.8, c + 0.8, 459, 467, side0); if (side0) side(ctx, F, s < 0 ? q : p, y, top, 0, side0, -s, HC.wall, 6); }
  if (north) {                                                                // ledge, platform with its rail and two doors of sheet, a ladder in its cage
    const w = 1.75; sheet(ctx, F, M - w, M + w, 464.98, 468.1, { d: -0.02 }); mould(ctx, F, M - w - 0.1, M + w + 0.1, [[0, 465.02], [0.1, 465.08], [0.14, 465.2], [0.3, 465.28], [0.3, 465.42], [0, 465.46]], HC.light); metal(ctx, F, M - 1.5, M + 1.5, 465.62, 465.74, -0.02, 0.75, HC.light, 'flrdu'); metal(ctx, F, M - 1.3, M + 1.3, 466.2, 467.75, -0.02, 0.05, HC.light, 'flru'); metal(ctx, F, M - 0.015, M + 0.015, 466.2, 467.75, 0.05, 0.06, HC.low, 'f');
    B.use('metal'); B.jt = 2; const L = (p, q, t = 0.03) => B.beam(p, q, t, t, HC.white, [0.02, 0.01, 1]); for (const h of [466.2, 466.65]) { L(F.P(M - 1.5, h, 0.72), F.P(M + 1.5, h, 0.72)); } for (let k = 0; k <= 4; k++) L(F.P(M - 1.5 + 0.75 * k, 465.74, 0.72), F.P(M - 1.5 + 0.75 * k, 466.65, 0.72)); const u = 108.72; for (const s of [-0.22, 0.22]) L(F.P(u + s, 458.4, 0.14), F.P(u + s, 467.2, 0.14), 0.04); for (let h = 458.7; h < 467; h += 0.6) L(F.P(u - 0.22, h, 0.14), F.P(u + 0.22, h, 0.14), 0.025);
    for (let h = 460.6; h < 467; h += 1.5) for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 6, b = ((k + 1) * Math.PI) / 6; L(F.P(u + 0.35 * Math.cos(a), h, 0.14 + 0.6 * Math.sin(a)), F.P(u + 0.35 * Math.cos(b), h, 0.14 + 0.6 * Math.sin(b))); } for (const a of [0.8, 1.57, 2.34]) L(F.P(u + 0.35 * Math.cos(a), 460.6, 0.14 + 0.6 * Math.sin(a)), F.P(u + 0.35 * Math.cos(a), 466.6, 0.14 + 0.6 * Math.sin(a)), 0.02); B.jt = 0;
  }
}
/** Tall blind field: two steps back into the wall. */
export function blind(ctx, F, s0, s1, y0, y1, d = 0, col = HC.wall) {
  const w = 0.13; let [a, b, c, e, q] = [s0, s1, y0, y1, d]; for (const t of [0.06, 0.05]) { side(ctx, F, a, c, e, q - t, q, 1, HC.low); side(ctx, F, b, c, e, q - t, q, -1, HC.low); ledge(ctx, F, a, b, c, q - t, q, 1, HC.low); ledge(ctx, F, a, b, e, q - t, q, -1, HC.low); q -= t; if (t > 0.055) { sheet(ctx, F, a, b, c, e, { d: q, col, holes: [[a + w, b - w, c + w, e - w]] }); a += w; b -= w; c += w; e -= w; } else sheet(ctx, F, a, b, c, e, { d: q, col }); }
}

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- south wall

function southWall(ctx) {
  const { B } = ctx, F = faceNorth(LOW.s), top = 458.3, back = [96.3, 97.6, BASE, 450.05], X = EXITS.south.map(([a, b, t]) => [a, b, BASE, t]), rec = [[99.5, 103.4], [110.7, 114.6]], holes = [...X, back];
  sheet(ctx, F, HIGH.w, LOW.e, BASE, F0, { col: HC.granite, jt: 3, holes }); sheet(ctx, F, HIGH.w, LOW.e, F0, top, { holes: [...rec.map(([a, b]) => [a, b, F0, 454.2]), back] }); sheet(ctx, F, LOW.e, HIGH.e, 454.2, top, {});
  X.forEach(([a, b, , t], k) => {                                             // recess round a door, the blind arch over it with a basket of flowers
    const [r0, r1] = rec[k], c = (a + b) / 2, d = -0.08, R = (1.6 ** 2 + 0.83 ** 2) / (2 * 0.83), cy = 453.33 - R, o = { s0: c - 1.6, s1: c + 1.6, y1: 453.33, arch: 0.83 }, A = archPts(o, 14);
    sheet(ctx, F, r0, r1, F0, 454.2, { d, holes: [[a, b, BASE, t], [o.s0, o.s1, t, 453.33]] }); side(ctx, F, r0, F0, 454.2, d, 0, 1); side(ctx, F, r1, F0, 454.2, d, 0, -1); ledge(ctx, F, r0, r1, 454.2, d, 0, -1); B.use('stone'); B.jt = 6; for (let i = 0; i < 14; i++) polyDir(B, [F.P(i < 7 ? o.s0 : o.s1, 453.33, d), F.P(...A[i], d), F.P(...A[i + 1], d)], HC.wall, F.N); B.jt = 0;
    for (let i = 0; i < 14; i++) polyDir(B, [F.P(...A[i], d), F.P(...A[i + 1], d), F.P(...A[i + 1], d - 0.12), F.P(...A[i], d - 0.12)], HC.low, [F.t[0] * (c - A[i][0]) * 0.4, -1, 0]); side(ctx, F, o.s0, 451.35, 452.5, d - 0.12, d, 1, HC.low); side(ctx, F, o.s1, 451.35, 452.5, d - 0.12, d, -1, HC.low); ledge(ctx, F, o.s0, o.s1, 451.35, d - 0.12, d, 1, HC.light);
    B.use('stone'); polyDir(B, [F.P(o.s0, 451.35, d - 0.12), F.P(o.s1, 451.35, d - 0.12), ...A.slice().reverse().map((p) => F.P(...p, d - 0.12))], HC.wall, F.N); stones(ctx, F, R, () => R + 0.68, Math.asin(1.6 / R), 9, d + 0.012, [c, cy]);
    B.use('stone'); B.jt = 0; const thin = (P, col = HC.joint) => polyDir((B.use('stone'), B), P.map(([x, h, q]) => F.P(c + x, h, q)), col, F.N); polyDir(B, [F.P(o.s0, t, d), F.P(o.s1, t, d), F.P(o.s1, 451.35, d), F.P(o.s0, 451.35, d)], HC.wall, F.N); for (let q = -3.5; q <= 3.5; q++) { const [x0, x1] = [q * 0.36, q * 0.41]; thin([[x0 - 0.005, t, d + 0.003], [x0 + 0.005, t, d + 0.003], [x1 + 0.005, 451.34, d + 0.003], [x1 - 0.005, 451.34, d + 0.003]]); }
    for (const q of [1.5, 1.43]) { const e = Math.asin((q - 0.32) / q), P = (g, z) => [z * Math.sin(g), cy + z * Math.cos(g), d - 0.117]; for (let g = 0; g < 12; g++) thin([P(-e + (e * g) / 6, q), P(-e + (e * (g + 1)) / 6, q), P(-e + (e * (g + 1)) / 6, q + 0.016), P(-e + (e * g) / 6, q + 0.016)], HC.line); for (const x of [-(q - 0.32), q - 0.32]) thin([[x - 0.008, 451.5, d - 0.117], [x + 0.008, 451.5, d - 0.117], [x + 0.008, cy + q * Math.cos(e), d - 0.117], [x - 0.008, cy + q * Math.cos(e), d - 0.117]], HC.line); }
    const dome = eggs([[c, 452.2, 0.86, 0.45, 0.13]]), under = eggs([-1, 1].flatMap((q) => [[c + q * 0.82, 451.8, 0.14, 0.28, 0.1], [c + q * 0.73, 451.57, 0.13, 0.11, 0.09], [c + q * 0.46, 451.8, 0.3, 0.17, 0.07], [c + q * 1.0, 451.62, 0.24, 0.15, 0.08], [c + q * 1.17, 451.56, 0.18, 0.11, 0.07]])), box = [c - 1.35, c + 1.35, 451.45, 452.68];      // a cushion of roses on two scrolled legs, leaves hanging under it, flowers at its feet
    carve(ctx, F, box, 26, 13, (x, h) => { const [f, z] = dome(x, h), [g, q] = under(x, h), e = Math.max(f, 451.99 - h); return [Math.min(e, g), Math.max(e < 0 ? Math.max(0.05, z) : 0, q)]; }, { d: d - 0.12, col: HC.light, uv: ornUV('basket', c - 1.35, c + 1.35, 451.45, 452.65) });
    // doors of dark wood, folded back; glass over them, a blue sign
    const Y = 449.78, G = ctx.env.ground(c, LOW.s), back1 = LOW.s - (WALLS.hall.s - DOOR); for (const [s, q] of [[a, 1], [b, -1]]) { side(ctx, F, s, BASE, F0, back1, 0, q, HC.granite, 3); side(ctx, F, s, F0, t, back1, 0, q, HC.low, 6); metal(ctx, F, Math.min(s, s + q * 0.1), Math.max(s, s + q * 0.1), G - 0.2, t, -0.32, -0.12, HC.brown, 'fblr'); const Fl = makeFace(s + q * 0.16, LOW.s, 0, 1, q, 0); leaf(ctx, Fl, 0.35, 1.5, G + 0.02, Y - 0.05, HC.brown); }
    ledge(ctx, F, a, b, t, back1, 0, -1, HC.low); metal(ctx, F, a + 0.1, b - 0.1, Y - 0.05, Y + 0.09, -0.3, -0.14, HC.brown, 'fbdu'); metal(ctx, F, c - 0.05, c + 0.05, Y + 0.09, t - 0.4, -0.28, -0.16, HC.brown, 'fblr'); glass(ctx, [F.P(a + 0.1, Y + 0.09, -0.22), F.P(b - 0.1, Y + 0.09, -0.22), F.P(b - 0.1, t - 0.4, -0.22), F.P(a + 0.1, t - 0.4, -0.22)], F.N);
    metal(ctx, F, a + 0.05, b - 0.05, t - 0.42, t - 0.02, -0.2, 0.05, HC.black, 'lrdub'); lit(B, F, a + 0.07, b - 0.07, t - 0.4, t - 0.04, 0.052, k ? 'door70' : 'door39', [0.85, 0.85, 1]);
  });
  // the small brown door in the western corner
  side(ctx, F, back[0], BASE, back[3], -0.25, 0, 1, HC.granite); side(ctx, F, back[1], BASE, back[3], -0.25, 0, -1, HC.granite); ledge(ctx, F, back[0], back[1], back[3], -0.25, 0, -1, HC.low); leaf(ctx, faceNorth(LOW.s + 0.2), back[0], back[1], 447.4, back[3], HC.wood, 0.5);
  // strings, buds under flutes, plain pilasters with a strip of flowers beside them, the edge under the windows
  for (const s of [-1, 1]) {
    const at = (a, b) => (s < 0 ? [M - b, M - a] : [M + a, M + b]), [c0, c1] = s < 0 ? [HIGH.w, M - 3.75] : [M + 3.75, HIGH.e]; mould(ctx, F, c0, c1, [[0, 454.48], [0.045, 454.485], [0.045, 454.56], [0, 454.6]], HC.wall, { ends: false });
    for (const [a, b, n] of [[3.94, 5.44, 5], [5.81, 7.6, 6], [7.97, 9.76, 6], [10.2, 12, 6], [12.36, 13.85, 5]]) frieze(ctx, F, ...at(a, b), 454.95, 456, n);
    const [p, q] = at(2.92, 3.72); for (const [y0, y1, col, jt] of [[BASE, F0, HC.granite, 3], [F0, 456.8, HC.wall, 6]]) { sheet(ctx, F, p, q, y0, y1, { d: 0.1, col, jt }); side(ctx, F, p, y0, y1, 0, 0.1, -1, col, jt); side(ctx, F, q, y0, y1, 0, 0.1, 1, col, jt); } ledge(ctx, F, p, q, 456.8, 0, 0.1, 1, HC.light); hung(ctx, F, M + s * 2.635, 0.185, 449.7, 454.25, 0.09, { rep: 1.13, col: HC.light, tip: true });
  }
  mould(ctx, F, M - 10, M + 10, [[0, top], [0.05, top + 0.02], [0.05, top + 0.13], [LOW.s - HIGH.s, top + 0.132]], HC.light); for (const s of [-1, 1]) { const [p, q] = s < 0 ? [HIGH.w, M - 10] : [M + 10, HIGH.e]; sheet(ctx, F, p, q, top, 458.45, {}); }
  // small black lamps on it, one before each column
  for (const s of [-9.7, -7.77, -5.83, -3.88, 0, 3.88, 5.83, 7.77, 9.7]) { const on = Math.abs(s) !== 5.83; metal(ctx, F, M + s - 0.11, M + s + 0.11, top + 0.16, top + 0.38, -0.14, 0.08, HC.black, 'flrd'); if (on) { const P = [[-0.09, -0.12], [0.09, -0.12], [0.09, 0.06], [-0.09, 0.06]].map(([a, b]) => F.P(M + s + a, top + 0.385, b)), was = B.use('lit'); polyDir(B, P, [2.4, 1.7, 0.9], [0, 1, 0], P.map(() => litAt('white', 0.5, 0.5))); B.use(was); } }
  // three bands of cloth from the ceiling in the corner, and across the hall
  for (const [G2, s, y, col] of [[F, 93.62, 454.66, HC.blue], [faceEast(HIGH.w), 19.6, 454.8, HC.red], [faceEast(HIGH.w), 19.2, 455.9, HC.green], [faceWest(HIGH.e), 1.2, 457.2, HC.red], [faceWest(HIGH.e), 1.6, 457.2, HC.green], [faceWest(HIGH.e), 2, 457.2, HC.blue]]) for (let k = 0; k < 4; k++) { const [a, b] = [y + ((HALL.ceiling - y) * k) / 4, y + ((HALL.ceiling - y) * (k + 1)) / 4]; metal(ctx, G2, s - 0.13, s + 0.13, a, b, 0.06, 0.075, col, 'flr'); }
}
/** One leaf of a door on a face: a frame of wood round glass, a dark foot, a steel handle. */
export function leaf(ctx, F, s0, s1, y0, y1, col, foot = 0.72) {
  const w = 0.13; for (const [a, b, c, d] of [[s0, s0 + w, y0 + foot, y1], [s1 - w, s1, y0 + foot, y1], [s0 + w, s1 - w, y1 - w, y1], [s0 + w, s1 - w, y0 + foot, y0 + foot + 0.09]]) metal(ctx, F, a, b, c, d, -0.03, 0.03, col, 'fblrdu'); metal(ctx, F, s0, s1, y0, y0 + foot, -0.035, 0.035, HC.black, 'fblru');
  glass(ctx, [F.P(s0 + w, y0 + foot + 0.09, 0), F.P(s1 - w, y0 + foot + 0.09, 0), F.P(s1 - w, y1 - w, 0), F.P(s0 + w, y1 - w, 0)], F.N); metal(ctx, F, s1 - w - 0.02, s1 - w + 0.02, y0 + 0.55, y1 - 0.5, 0.05, 0.09, HC.steel, 'flr');
}
/** Clear glass (glazing shader, style 4). */
export function glass({ B }, pts, n) { const was = B.use('glazing'); B.jt = 4; polyDir(B, pts, [0.16, 0.18, 0.19], n); B.jt = 0; B.use(was); }

/** The clock over the middle of the southern wall: two fluted consoles, a slab whose ends stand forward on them, the dial in a ring and a wreath, flowers under it, a canopy with leaves under its
 *  edge, two seated figures wrapped in cloth. */
function clock(ctx) {
  const { B } = ctx, F = faceNorth(LOW.s), c = 107.03, y = 456.08, T = 2 * Math.PI, b = (s0, s1, y0, y1, d0, d1, col = HC.wall, f = 'flrdu') => { B.use('stone'); B.jt = 0; fbox(B, F, s0, s1, y0, y1, d0, d1, col, f); };
  for (const s of [-1, 1]) {
    const q = c + s * 1.66, e = c + s * 1.71; b(q - 0.4, q + 0.4, 452.95, 453.22, 0, 0.42, HC.light); b(q - 0.36, q + 0.36, 452.3, 452.95, 0, 0.3, HC.wall, 'flr'); mould(ctx, F, q - 0.36, q + 0.36, [[0, 452.08], [0.12, 452.12], [0.3, 452.3]], HC.light); band(ctx, F, q - 0.33, q + 0.33, 452.36, 452.9, [0.304, 0.304], 'flutes', 1, HC.light, 0.15);
    mould(ctx, F, e - 0.44, e + 0.44, [[0.42, 453.22], [0.47, 453.26], [0.47, 453.38], [0.52, 453.41], [0.52, 453.53], [0.58, 453.56], [0.58, 453.67], [0.65, 453.7], [0.65, 453.78], [0.7, 453.79], [0.7, 453.9], [0, 453.9]], HC.light); band(ctx, F, c + s * 1.85 - 0.32, c + s * 1.85 + 0.32, 454.6, 457.28, [0.125, 0.125], 'flutes', 1, HC.light, 0.15);
  }
  mould(ctx, F, c - 1.3, c + 1.3, [[0.3, 453.22], [0.35, 453.26], [0.35, 453.38], [0.4, 453.41], [0.4, 453.53], [0.46, 453.56], [0.46, 453.67], [0.53, 453.7], [0.53, 453.78], [0.58, 453.79], [0.58, 453.9], [0, 453.9]], HC.light, { ends: false }); band(ctx, F, c - 1.25, c + 1.25, 453.0, 453.21, [0.05, 0.14], 'leaves', 0.62, HC.light); b(c - 2.24, c + 2.24, 453.9, 457.4, 0, 0.12, HC.wall, 'flr');
  // dial, smooth ring, wreath round its upper part
  const n = 36, P = (q, k, d) => F.P(c + q * Math.cos((T * k) / n), y + q * Math.sin((T * k) / n), d), ring = [[1.42, 0.12], [1.405, 0.2, 1], [1.2, 0.3], [1.185, 0.34], [1.05, 0.31], [0.97, 0.21]];
  for (let j = 0; j + 1 < ring.length; j++) for (let k = 0; k < n; k++) { const a = (T * (k + 0.5)) / n, [[q0, d0, leafy], [q1, d1]] = [ring[j], ring[j + 1]]; if (j < 2 && Math.sin(a) < -0.35) continue; B.use('stone'); B.jt = leafy ? 5 : 0; polyDir(B, [P(q0, k, d0), P(q0, k + 1, d0), P(q1, k + 1, d1), P(q1, k, d1)], HC.light, [Math.cos(a) * (d1 - d0), Math.sin(a) * (d1 - d0), q0 - q1], leafy ? [[k % 2, 1], [0.5, 1], [0.5, 0], [k % 2, 0]].map(([x, h]) => ornAt('wreath', x, h)) : undefined); } B.jt = 0;
  for (let k = 0; k < n; k++) { const a = (T * (k + 0.5)) / n; if (Math.sin(a) < -0.35) polyDir((B.use('stone'), B), [P(1.18, k, 0.12), P(1.18, k + 1, 0.12), P(1.18, k + 1, 0.32), P(1.18, k, 0.32)], HC.light, [Math.cos(a), Math.sin(a), 0]); }
  { const L = shownAt(ctx.light, F.P(c, y, 0.24), F.N), uv = litUV(F, c - 0.985, c + 0.985, y - 0.985, y + 0.985, 'dial'), D = Array.from({ length: n }, (_, k) => [c + 0.975 * Math.cos((T * k) / n), y + 0.975 * Math.sin((T * k) / n)]); B.use('lit'); polyDir(B, D.map((p) => F.P(...p, 0.215)), L.map((x) => x * 1.1), F.N, D.map((p) => uv(...p))); B.use('stone'); }
  // flowers under it; at the foot an open one between two scrolls and heaps of small ones
  for (const s of [-1, 1]) { for (const [x, h, q] of [[0.65, 455, 0.13], [0.4, 454.88, 0.12], [0.69, 454.78, 0.1]]) rosette(ctx, F, c + s * x, h, q, 0.05, { d: 0.12, col: HC.light }); for (const [x, h, q, o] of [[0.6, 454.16, 0.13, 0.13], [0.76, 454.3, 0.14, 0.12], [0.86, 454.1, 0.12, 0.13], [0.7, 454.46, 0.1, 0.08], [0.72, 454.02, 0.12, 0.2]]) rosette(ctx, F, c + s * x, h, q, o, { d: 0.12, col: HC.light }); }
  carve(ctx, F, [c - 0.58, c + 0.58, 453.98, 454.34], 14, 5, eggs([[c - 0.34, 454.15, 0.24, 0.12, 0.12], [c + 0.34, 454.15, 0.24, 0.12, 0.12], [c, 454.12, 0.3, 0.09, 0.09]]), { d: 0.12, col: HC.wall, uv: ornUV('swag', c - 0.62, c + 0.62, 452.9, 454.95) }); rosette(ctx, F, c, 454.2, 0.18, 0.15, { d: 0.12, col: HC.light });
  // canopy
  band(ctx, F, c - 2.3, c + 2.3, 457.2, 457.38, [0.19, 0.3], 'leaves', 0.92, HC.light); for (const s of [-1, 1]) side(ctx, F, c + s * 2.3, 457.2, 457.4, 0.12, 0.25, s, HC.low); mould(ctx, F, c - 2.58, c + 2.58, [[0, 457.4], [0.66, 457.36], [0.7, 457.34], [0.76, 457.37], [0.76, 457.48], [0, 457.52]], HC.light);
  const cloak = melt(CLOAK, [0.72, 2.4, 453.84, 456.36, -0.06, 0.68], 0.06, 0.034), fold = (p) => ornAt('folds', Math.min(0.98, Math.max(0.02, 0.5 + (p[0] - 1.42 + 0.35 * p[2]) / 2)), Math.min(0.98, Math.max(0.02, (p[1] - 453.8) / 2.5))), hollow = (p) => { const q = ((p[0] - 1.49) / 0.09) ** 2 + ((p[1] - 455.8) / 0.12) ** 2; return p[2] > 0.3 ? 1 - 0.62 * Math.exp(-q * q) : 1; }; for (const s of [-1, 1]) setShape(ctx, F, cloak, c, s, 0.12, HC.light, fold, hollow);
}
/** A seated figure under a heavy cloak and a hood, its head bowed, one knee to the outside, an arm bent to the head: thick rods of cloth, melted into one another; [outwards, height, before the wall,
 *  half thickness]. */
const CLOAK = (() => {
  const line = (...P) => P.slice(1).map((p, k) => [P[k], p]);
  return [
    ...line([1.32, 454.3, 0.18, 0.3], [1.36, 454.9, 0.2, 0.27], [1.4, 455.34, 0.22, 0.24]), ...line([1.16, 455.4, 0.18, 0.17], [1.66, 455.44, 0.24, 0.16]), ...line([1.44, 455.74, 0.3, 0.15], [1.41, 455.96, 0.24, 0.155]),          // body, shoulders, the hood over the bowed head
    ...line([1.32, 455.92, 0.16, 0.16], [1.14, 455.56, 0.08, 0.17], [1.02, 455, 0.08, 0.19], [1.02, 454.2, 0.12, 0.21], [1.06, 453.92, 0.14, 0.22]),                                                                                             // the cloak from the hood down the back
    ...line([1.64, 455.44, 0.28, 0.15], [2.05, 455.76, 0.34, 0.12], [1.58, 456.08, 0.34, 0.085]), ...line([1.84, 455.58, 0.26, 0.12], [1.88, 455.32, 0.18, 0.1]), ...line([1.66, 455.94, 0.2, 0.11], [1.76, 455.72, 0.16, 0.14], [1.7, 455.5, 0.18, 0.14]),                                                                                 // the arm, its wide sleeve, the veil that hangs from it
    ...line([1.34, 454.6, 0.24, 0.24], [2.1, 454.68, 0.4, 0.18], [2.06, 454, 0.32, 0.16]), ...line([1.34, 454.26, 0.24, 0.22], [2, 454.06, 0.28, 0.17]), ...line([1.6, 454.38, 0.26, 0.2], [1.92, 454.3, 0.3, 0.18]),                              // knee, shin, the other leg, the cloth between them
    ...line([1.12, 455.34, 0.22, 0.15], [1.02, 454.98, 0.28, 0.13], [1.44, 454.66, 0.42, 0.095]),                                                                                                                                                 // the other arm
  ];
})();

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- upper walls, ceiling, lamp

/** The long walls over the shops: six tall blind fields each, a thin string under the ceiling. */
function longWalls(ctx) {
  for (const F of [faceEast(HIGH.w), faceWest(HIGH.e)]) {
    const mid = [-0.95, 4.15, 6.72, 9.28, 11.85, 16.95].map((v) => [v - 0.82, v + 0.82, 459.2, 467.15]); sheet(ctx, F, HIGH.n - 0.6, HIGH.s + 0.4, 454.2, HALL.cornice, { holes: mid }); for (const h of mid) blind(ctx, F, ...h); mould(ctx, F, HIGH.n, LOW.s, [[0, 468.12], [0.03, 468.14], [0.03, 468.2], [0, 468.22]], HC.light, { ends: false });
  }
}
/** Ceiling: a flat soffit round the walls, one row of coffers along them, strips of teeth, a long ring round three rows of coffers that run to its two middles. */
function ceiling(ctx) {
  const { B } = ctx, Y = HALL.ceiling, y = Y - 0.012, [w, e, n, s] = [HIGH.w, HIGH.e, HIGH.n - 0.45, HIGH.s + 0.3]; level(ctx, w, e, n, s, Y, HC.white, -1, 2.4, 7);
  for (const [a, b, c, d] of [[w, e, n, HIGH.n + 0.63], [w, e, LOW.s - 0.6, s], [w, w + 0.63, HIGH.n + 0.63, LOW.s - 0.6], [e - 0.63, e, HIGH.n + 0.63, LOW.s - 0.6]]) level(ctx, a, b, c, d, HALL.cornice, HC.plaster, -1, 3, 7);
  B.use('stone'); for (const [F, a, b] of [[faceSouth(HIGH.n + 0.63), w + 0.63, e - 0.63], [faceNorth(LOW.s - 0.6), w + 0.63, e - 0.63], [faceEast(w + 0.63), HIGH.n + 0.63, LOW.s - 0.6], [faceWest(e - 0.63), HIGH.n + 0.63, LOW.s - 0.6]]) sheet(ctx, F, a, b, HALL.cornice, Y, { col: HC.plaster, jt: 7, step: 3.5 });
  const flat = (P, col, q = y) => { B.use('stone'); B.jt = 7; polyDir(B, P.map(([a, b]) => [a, q, b]), col, [0, -1, 0]); };
  // a coffer: its corners in plan; two frames whose sides look inwards, the field in them
  const coffer = (Q) => { const m = [0, 1].map((i) => Q.reduce((t, p) => t + p[i], 0) / Q.length), at = (k) => Q.map((p) => [m[0] + (p[0] - m[0]) * k, m[1] + (p[1] - m[1]) * k]), n2 = Q.length; B.use('stone'); B.jt = 7; for (const [k0, k1, tilt] of [[1, 0.86, 0.9], [0.8, 0.68, 0.9]]) { const [A, C] = [at(k0), at(k1)]; for (let i = 0; i < n2; i++) { const j = (i + 1) % n2, o = [m[0] - (A[i][0] + A[j][0]) / 2, m[1] - (A[i][1] + A[j][1]) / 2], l = Math.hypot(...o), N = [(o[0] / l) * tilt, -Math.sqrt(1 - tilt * tilt), (o[1] / l) * tilt], P = [A[i], A[j], C[j], C[i]].map(([a, b]) => [a, y, b]), up = (P[1][0] - P[0][0]) * (P[2][2] - P[0][2]) - (P[1][2] - P[0][2]) * (P[2][0] - P[0][0]); B.poly(up > 0 ? P : P.reverse(), HC.plaster, null, N); } } flat(at(0.66), HC.plaster.map((x) => x * 0.94), y - 0.002); };
  const sq = (u, v, h) => coffer([[u - h, v - h], [u + h, v - h], [u + h, v + h], [u - h, v + h]]); for (let k = -6; k <= 6; k++) for (const v of [-2.04, 18.34]) sq(M + 2.1 * k, v, k % 2 ? 0.55 : 0.8); for (let k = 1; k <= 9; k++) for (const u of [94.45, 119.65]) sq(u, -2.04 + 2.038 * k, k % 2 ? 0.55 : 0.8);
  const dark = HC.plaster.map((x) => x * 0.72), line = (a, b, c, d) => flat([[a, c], [b, c], [b, d], [a, d]], dark);                         // teeth: strips of 1.3 m with gaps
  for (const q of [-0.9, -0.3, 17.2, 16.6]) for (let u = 97.8 + (Math.abs(q % 1) > 0.5 ? 0.85 : 0); u < 116; u += 1.7) { line(u, u + 1.3, q - 0.05, q + 0.05); } for (const q of [96.0, 97.1, 118.1, 117]) for (let v = 0.6; v < 15.5; v += 1.7) line(q - 0.05, q + 0.05, v, v + 1.3); for (const v of [1.3, 15]) line(97.5, 116.6, v - 0.035, v + 0.035); for (const u of [97.5, 116.6]) line(u - 0.035, u + 0.035, 1.3, 15);
  // the ring: two half circles and straight pieces between them
  const [c0, c1, cv] = [104.95, 109.15, 8.15], ring = (rr, t) => { const P = []; for (let k = 0; k <= 16; k++) { const a = Math.PI / 2 + (Math.PI * k) / 16; P.push([c0 + rr * Math.cos(a), cv + rr * Math.sin(a), Math.cos(a), Math.sin(a)]); } for (let k = 0; k <= 16; k++) { const a = -Math.PI / 2 + (Math.PI * k) / 16; P.push([c1 + rr * Math.cos(a), cv + rr * Math.sin(a), Math.cos(a), Math.sin(a)]); } P.forEach(([a, b, x, z], i) => { const [p, q, x1, z1] = P[(i + 1) % P.length]; flat([[a, b], [p, q], [p + x1 * t, q + z1 * t], [a + x * t, b + z * t]], dark); }); };
  ring(6.35, 0.09); ring(6.62, 0.05); for (const [R, z] of [[4.85, 1.5], [3.0, 1.1], [1.65, 0.75]]) { const wedge = (c, a) => { const h = z / 2, da = Math.min(0.165, (0.36 * h) / R + h / R / 1.35), P = (rr, b) => [c + rr * Math.cos(b), cv + rr * Math.sin(b)]; coffer([P(R - h, a - da * 0.92), P(R + h, a - da * 0.92), P(R + h, a + da * 0.92), P(R - h, a + da * 0.92)]); }; for (let k = -4; k <= 4; k++) { wedge(c1, (k * 20 * Math.PI) / 180); wedge(c0, Math.PI + (k * 20 * Math.PI) / 180); } for (const du of [-0.98, 0.98]) for (const v of [cv - R, cv + R]) sq(M + du, v, z * 0.43); }
  for (const u of [98.7, 115.4]) for (const v of [2.7, 13.6]) for (const h of [0.95, 0.62]) coffer(Array.from({ length: 8 }, (_, k) => [u + h * Math.cos((k + 0.5) * Math.PI / 4), v + h * Math.sin((k + 0.5) * Math.PI / 4)]));
  B.jt = 0;
}
/** Three globes of leaded glass in black rings, black scrollwork between them, a wavy crown of openwork round the whole with oval shields and knobs, rods and chains to the ceiling. */
function lamp(ctx) {
  const { B } = ctx, U = [105.1, 107.2, 109.35], v = 8.3, y = 457.78, n = 12, Y = 458.12, T = 2 * Math.PI, W = 0.43, R = 0.71, c = (u, q, a, h) => [u + q * Math.cos(a), h, v + q * Math.sin(a)], pane = [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]].map((p) => litAt('pane', ...p)), plain = litAt('white', 0.5, 0.5), lum = (p, N, col, k = 1) => shownAt(ctx.light, p, N).map((x, i) => x * col[i] * k);
  for (const u of U) {
    const rows = [[0.24, -0.62], [0.41, -0.52], [0.55, -0.35], [0.63, -0.15], [0.65, 0.05], [0.63, 0.28]].map(([q, h]) => [q, y + h]); B.use('lit'); B.jt = 0;
    for (let k = 0; k < n; k++) { const [a, b] = [(T * k) / n, (T * (k + 1)) / n], m = (a + b) / 2; for (let j = 0; j + 1 < rows.length; j++) { const [[q0, h0], [q1, h1]] = [rows[j], rows[j + 1]], g = 0.98 - 0.04 * j + 0.05 * hash(k, j + 7); polyDir(B, [c(u, q0, a, h0), c(u, q0, b, h0), c(u, q1, b, h1), c(u, q1, a, h1)], [g * 1.04, g * 0.97, g * 0.82], [Math.cos(m) * (h1 - h0), -(q1 - q0), Math.sin(m) * (h1 - h0)], pane); } polyDir(B, [[u, y - 0.655, v], c(u, 0.24, a, y - 0.62), c(u, 0.24, b, y - 0.62)], [1.08, 1.02, 0.88], [0, -1, 0], [plain, plain, plain]); }
    const ringP = [[0.62, Y - 0.1], [0.7, Y - 0.08], [0.735, Y - 0.01], [0.73, Y + 0.06], [0.69, Y + 0.1]]; B.use('metal'); B.jt = 2; for (let k = 0; k < 24; k++) { const [a, b] = [(T * k) / 24, (T * (k + 1)) / 24], m = (a + b) / 2; for (let j = 0; j + 1 < ringP.length; j++) { const [[q0, h0], [q1, h1]] = [ringP[j], ringP[j + 1]]; polyDir(B, [c(u, q0, a, h0), c(u, q0, b, h0), c(u, q1, b, h1), c(u, q1, a, h1)], HC.black, [Math.cos(m) * (h1 - h0), -(q1 - q0), Math.sin(m) * (h1 - h0)]); } }
    for (let k = 0; k < 12; k++) { const a = (T * (k + 0.5)) / 12; B.beam(c(u, 0.68, a, Y - 0.085), c(u, 0.73, a, Y - 0.075), 0.032, 0.032, HC.steel, [0, 1, 0], true); }
    B.beam([u, Y + 0.05, v], [u, HALL.ceiling, v], 0.045, 0.045, HC.iron, [1, 0, 0]); for (let k = 0; k < 4; k++) { const a = T * (k / 4 + 0.125); B.beam(c(u, 0.7, a, Y + 0.38), c(u, 0.42, a, HALL.ceiling), 0.026, 0.026, HC.iron, [1, 0, 0.3]); } B.cyl(u, v, 0.2, HALL.ceiling - 0.12, HALL.ceiling, HC.black, { seg: 8 }); for (let k = 0; k < 4; k++) { const a = T * (k / 4 + 0.125); B.cyl(u + 0.42 * Math.cos(a), v + 0.42 * Math.sin(a), 0.07, HALL.ceiling - 0.07, HALL.ceiling, HC.black, { seg: 6 }); } B.jt = 0;
    for (const a of [T / 4, -T / 4]) { const F = makeFace(u, v + 0.8 * Math.sin(a), 1, 0, 0, Math.sin(a)), p = F.P(0, Y + 0.3, 0); lit(B, F, -0.15, 0.15, Y + 0.09, Y + 0.49, 0, 'medal', lum(p, F.N, HC.crown, 2.2)); }
  }
  // level scrollwork between two rings, its flower a little under it, the two bars along its edges
  const half = Math.sqrt(R * R - W * W); for (let k = 0; k < 2; k++) { const [a, b] = [U[k] + half, U[k + 1] - half], uv = [[0, 0], [1, 0], [1, 1], [0, 1]].map((p) => litAt('scroll', ...p)); B.use('lit'); B.jt = 0; polyDir(B, [[a, Y - 0.04, v - W], [b, Y - 0.04, v - W], [b, Y - 0.04, v + W], [a, Y - 0.04, v + W]], [0.02, 0.02, 0.022], [0, -1, 0], uv); B.use('metal'); B.jt = 2; for (const z of [-W, W]) { B.beam([a - 0.05, Y - 0.03, v + z], [b + 0.05, Y - 0.03, v + z], 0.05, 0.07, HC.black, [0, 1, 0]); B.cyl((a + b) / 2, v + z, 0.04, Y + 0.3, Y + 0.38, HC.crown, { seg: 6 }); } B.jt = 0; }
  // the crown: once round the outside of rings and bars, higher at the globes than between them
  const L = [], t0 = Math.asin(W / R), arc = (u, a, b, m) => { for (let k = 0; k <= m; k++) { const q = a + ((b - a) * k) / m; L.push([u + R * Math.cos(q), v + R * Math.sin(q), 0.26 + 0.17 * Math.abs(Math.sin(((q - a) / (b - a)) * Math.PI)) ** 0.6]); } };
  arc(U[0], t0, T - t0, 12); arc(U[1], Math.PI + t0, T - t0, 5); arc(U[2], -Math.PI + t0, Math.PI - t0, 12); arc(U[1], t0, Math.PI - t0, 5);
  L.forEach(([a, z0, h0], k) => { const [b, z1, h1] = L[(k + 1) % L.length], far = Math.hypot(b - a, z1 - z0), m = Math.max(1, Math.round(far / 0.32)); for (let q = 0; q < m; q++) { const P = [q / m, (q + 1) / m].map((t) => [a + (b - a) * t, z0 + (z1 - z0) * t, h0 + (h1 - h0) * t]), N = [z1 - z0, 0, a - b].map((x) => x / far), out = (p) => { const u = U.reduce((x, y) => (Math.abs(y - p[0]) < Math.abs(x - p[0]) ? y : x)), e = p[2] < 0.27 ? 0 : 0.32 * p[2]; return [p[0] + ((p[0] - u) / R) * e, Y + 0.08 + p[2], p[1] + ((p[1] - v) / R) * e]; }, i = (k * 3 + q) % 8, col = lum([P[0][0], Y + 0.2, P[0][1]], N, HC.crown, 1.9).map((x, e) => 0.6 * x + 0.4 * lum([P[0][0], Y + 0.2, P[0][1]], N.map((w) => -w), HC.crown, 1.9)[e]); B.use('lit'); B.jt = 0; polyDir(B, [[P[0][0], Y + 0.08, P[0][1]], [P[1][0], Y + 0.08, P[1][1]], out(P[1]), out(P[0])], col, N, [[i / 8, 0], [(i + 1) / 8, 0], [(i + 1) / 8, 1], [i / 8, 1]].map((p) => litAt('crown', ...p))); } });
}

// --------------------------------------------------------------------------------------------------------------------------------------------------------------- the screen in the arch, things on the floor

/** Iron and glass in the wide arch: panes under the vault, the long blue sign, doors of wood and steel, of which two stand open. */
function screen(ctx) {
  const { B } = ctx, v = ARCH.screen, F = faceSouth(v), G = 447.45, head = 450.68, arch = (u) => CY + Math.sqrt(Math.max(0, 7.365 ** 2 - (u - M) ** 2)), bar = (s0, y0, s1, y1, t = 0.05, col = HC.black) => { B.use('metal'); B.jt = 2; B.beam(F.P(s0, y0, 0), F.P(s1, y1, 0), t, t * 1.6, col, [0.01, 0, 1]); B.jt = 0; };
  const A = Array.from({ length: 21 }, (_, k) => { const u = ARCH.s0 + (10.3 * k) / 20; return [u, arch(u)]; }); for (let k = 0; k < 20; k++) bar(...A[k], ...A[k + 1], 0.09);
  for (let k = 1; k < 14; k++) { const u = ARCH.s0 + (10.3 * k) / 14, thick = k === 5 || k === 9 || k === 1 || k === 13; bar(u, head, u, arch(u), thick ? 0.1 : 0.045); } for (const y of [451.55, 452.45]) { const w = Math.sqrt(7.365 ** 2 - (y - CY) ** 2); bar(M - Math.min(w, 5.15), y, M + Math.min(w, 5.15), y, 0.045); }
  glass(ctx, [F.P(ARCH.s0, head, 0), F.P(ARCH.s1, head, 0), ...A.slice().reverse().map((p) => F.P(...p, 0))], F.N);
  // beam over the doors, posts, leaves: wood with a dark foot; in the middle the sliding door of steel
  metal(ctx, F, ARCH.s0, ARCH.s1, head - 0.13, head + 0.05, -0.1, 0.1, HC.wood, 'fbdu'); metal(ctx, F, 104.85, 109.4, head - 0.08, head + 0.18, 0.1, 0.32, HC.steel, 'flrdu'); for (const u of [101.95, 103.28, 105.02, 105.86, 108.43, 108.8, 110.23, 111.45, 112.12]) metal(ctx, F, u - 0.055, u + 0.055, 447.1, head - 0.1, -0.09, 0.09, u > 105.5 && u < 108.5 ? HC.steel : HC.wood, 'fblr');
  const y1 = head - 0.16; leaf(ctx, F, 102.02, 103.22, G + 0.02, y1, HC.wood); leaf(ctx, F, 103.35, 104.96, G + 0.02, y1, HC.wood); for (const [a, b] of [[105.05, 105.86], [108.45, 108.8]]) { metal(ctx, F, a, b, G, G + 0.3, 0.12, 0.17, HC.steel, 'fblru'); glass(ctx, [F.P(a, G + 0.3, 0.14), F.P(b, G + 0.3, 0.14), F.P(b, y1, 0.14), F.P(a, y1, 0.14)], F.N); } leaf(ctx, F, 111.5, 112.1, G + 0.02, y1, HC.wood); leaf(ctx, F, 110.29, 111.4, G + 0.02, y1, HC.wood); leaf(ctx, faceWest(110.33), v + 0.12, v + 1.3, G + 0.02, y1, HC.wood);
  // long sign and three small green ones under it
  const Fs = faceSouth(v + 0.42); metal(ctx, Fs, 103.2, 111, 451.1, 451.42, -0.14, -0.002, HC.black, 'blrdu'); lit(B, Fs, 103.2, 111, 451.1, 451.42, 0, 'band', [0.8, 0.82, 1]); for (const u of [104.4, 107.3, 110.3]) { metal(ctx, Fs, u - 0.32, u + 0.32, 450.93, 451.06, -0.08, -0.002, HC.steel, 'blrdu'); lit(B, Fs, u - 0.24, u + 0.24, 450.94, 451.05, 0, 'white', [0.12, 0.75, 0.4]); } for (const u of [104, 107.1, 110.2]) { B.use('metal'); B.jt = 2; B.beam([u, 451.42, v + 0.35], [u, arch(u) - 0.05, v + 0.05], 0.025, 0.025, HC.iron, [1, 0, 0]); B.jt = 0; }
}

function things(ctx) {
  const { B } = ctx, G = (u, v) => ctx.env.ground(u, v), T = THINGS;
  { // bakery: a dark box with glass sides and bread on shelves, counter to the north
    const [a, b, v0, v1] = T.kiosk, g = G(107, 17.4), F = faceNorth(v0), y1 = 450.05, y2 = 450.52; metal(ctx, F, a, b, 449.28, y1, -(v1 - v0), 0, HC.grey, 'flrd'); metal(ctx, F, a - 0.12, b + 0.12, y1, y2, -(v1 - v0) - 0.1, 0.18, HC.grey, 'fblrdu'); shown(ctx, F, a + 0.3, b - 0.3, 449.33, 450.02, 0.012, 'fascia', 4.2); metal(ctx, F, 105.5, 108.55, 450.1, 450.78, 0.18, 0.27, HC.grey, 'flrdub'); shown(ctx, F, 105.55, 108.5, 450.14, 450.74, 0.275, 'bakery', 4.4);
    lit(B, F, a + 0.5, b - 0.12, g + 0.12, 449.28, -0.35, 'counter', [0.53, 0.5, 0.44]); metal(ctx, F, a, b, g - 0.1, g + 0.14, -0.4, 0, HC.black, 'flru'); metal(ctx, F, a + 0.5, b - 0.12, g + 1.05, g + 1.12, -0.35, 0.05, HC.steel, 'fdu'); for (const s of [a, a + 0.42, b - 0.12]) metal(ctx, F, s, s + 0.1, g, 449.3, -0.36, 0, HC.black, 'flr'); lit(B, F, a + 0.1, a + 0.42, g + 0.14, 449.28, -0.02, 'shelves', [0.46, 0.42, 0.32]);
    for (const Fs of [faceWest(a), faceEast(b)]) { lit(B, Fs, v0 + 0.1, v1 - 0.1, g + 0.55, 449.28, -0.03, 'shelves', [0.5, 0.46, 0.36]); metal(ctx, Fs, v0, v1, g - 0.1, g + 0.55, -0.05, 0, HC.black, 'f'); for (const s of [v0, v1 - 0.1]) metal(ctx, Fs, s, s + 0.1, g, 449.3, -0.05, 0.005, HC.black, 'flr'); } const Fb = faceSouth(v1); metal(ctx, Fb, a, b, g - 0.1, 449.3, -0.05, 0.006, HC.grey, 'f'); }
  { const [a, b, v0, v1, h] = T.bin, g = G(112.9, 7.8); metal(ctx, faceWest(a), v0, v1, g + 0.05, g + h, -(b - a), 0, HC.steel, 'fblru'); shown(ctx, faceWest(a), v0 + 0.04, v1 - 0.04, g + 0.1, g + h - 0.06, 0.004, 'bins', 3.4); shown(ctx, faceEast(b), v0 + 0.04, v1 - 0.04, g + 0.1, g + h - 0.06, 0.004, 'bins', 3.4); for (let k = 0; k < 4; k++) { const z = v0 + 0.15 + k * 0.267; polyDir((B.use('metal'), (B.jt = 2), B), Array.from({ length: 8 }, (_, i) => [(a + b) / 2 + 0.24 * Math.cos((i * Math.PI) / 4), g + h + 0.004, z + 0.1 * Math.sin((i * Math.PI) / 4)]), HC.black, [0, 1, 0]); } B.jt = 0; }
  { const [a, b, v0, v1] = T.bench, g = G(113.3, 10.4), F = faceWest(a), n = 3; metal(ctx, F, v0, v1, g + 0.4, g + 0.46, -0.46, 0, HC.bench, 'fblrdu'); metal(ctx, F, v0, v1, g + 0.56, g + 0.86, -0.52, -0.47, HC.bench, 'fblrdu'); for (let k = 0; k < n; k++) { const z = v0 + 0.2 + (k * (v1 - v0 - 0.4)) / (n - 1); metal(ctx, F, z - 0.03, z + 0.03, g - 0.05, g + 0.4, -0.44, -0.04, HC.iron, 'fblr'); metal(ctx, F, z - 0.03, z + 0.03, g + 0.4, g + 0.8, -0.56, -0.52, HC.iron, 'fblr'); } void b; }
  { const [a, b, v0, v1, h] = T.vending, g = G(99, 13.7); metal(ctx, faceEast(b), v0, v1, g, g + h, -(b - a), 0, rgb('#d06a24'), 'flru'); shown(ctx, faceEast(b), v0 + 0.02, v1 - 0.02, g + 0.02, g + h - 0.02, 0.004, 'vending', 4); }
  { const [a, b, v0, , h] = T.leaflets, g = G(99.5, 19.6), F = faceNorth(v0); metal(ctx, F, a, b, g + 0.25, g + h, -0.25, 0, rgb('#b7241f'), 'flrdu'); shown(ctx, F, a + 0.03, b - 0.03, g + 0.5, g + h - 0.05, 0.004, 'leaflets', 4); }
  { const [a, b, v0, v1] = T.stand, g = G(114.3, 1), F = faceSouth(v1 - 0.06), y = 450.42; metal(ctx, F, a + 0.07, b - 0.07, 448.58, y - 0.15, -0.12, 0, HC.grey, 'flrdub'); lit(B, F, a + 0.08, b - 0.08, 448.59, y - 0.16, 0.004, 'arrivals', [0.6, 0.63, 0.67]); B.use('metal'); B.jt = 2; for (const d of [0.02, -0.16]) { const P = [[a, g - 0.05], [a, y - 0.1], [a + 0.1, y], [b - 0.1, y], [b, y - 0.1], [b, g - 0.05]].map(([s, h]) => F.P(s, h, d)); for (let k = 0; k < 5; k++) B.beam(P[k], P[k + 1], 0.045, 0.045, HC.steel, [0.01, 0.02, 1]); } for (const s of [a, b]) B.beam(F.P(s, g + 0.3, -0.16), F.P(s, g + 0.3, 0.02), 0.045, 0.045, HC.steel, [0, 1, 0]); B.jt = 0; void v0; }
  // board of the departures before the north-eastern corner, screen before the south-western one, on black posts
  { const F = faceWest(116), [y0, y1] = [450.5, 453.7]; metal(ctx, F, 1, 7, y0, y1, -0.25, 0, HC.black, 'blrdu'); lit(B, F, 1, 7, y0, y1, 0.002, 'board', [0.75, 0.75, 0.72]); for (const [a, b, v0, v1] of T.board) { B.use('metal'); B.jt = 2; B.box(a, b, 447.2, y0 + 0.2, v0, v1, HC.black, 'xXzZ'); B.jt = 0; } }
  { const F = faceEast(98.95), [y0, y1] = [450.6, 452.42]; metal(ctx, F, 16.45, 19.45, y0, y1, -0.4, 0, HC.black, 'blrdu'); lit(B, F, 16.52, 19.38, y0 + 0.06, y1 - 0.06, 0.002, 'screen', [0.9, 0.9, 0.95]); for (const [a, b, v0, v1] of T.display) { B.use('metal'); B.jt = 2; B.box(a, b, 447.2, y0 + 0.2, v0, v1, HC.black, 'xXzZ'); B.jt = 0; } }
}

/** Undersides for the camera: { u0, u1, v0, v1, y }; the lower ones first. */
export const HALL_CEILINGS = [...EXITS.south.map(([a, b, y]) => ({ u0: a, u1: b, v0: 19.8, v1: 22, y: y - 0.1 })), { u0: 91, u1: 92.9, v0: 16.9, v1: 20, y: EXITS.west[2] - 0.1 }, { u0: 121.2, u1: 123, v0: 3.4, v1: 6.6, y: EXITS.east[2] - 0.1 }, { u0: ARCH.s0, u1: ARCH.s1, v0: -1.05, v1: 0, y: 450.4 },
  { u0: HALL.low.w, u1: HALL.low.e, v0: 0, v1: HALL.low.s, y: 455.8 }, { u0: HALL.ne[0], u1: HALL.ne[1], v0: 0, v1: 7.5, y: 455.8 }, { u0: HALL.sw[0], u1: HALL.sw[1], v0: 16, v1: 19.8, y: 455.8 }];

/** Floor in the ways out to platform 1. */
export const waysOut = (ctx, list) => slopes(ctx.D).filter((s) => list.some(([a]) => a === s.u0)).map((s) => [s.u0, s.u1, s.from, s.wall, s]);
/** Build steps of both halls; ctx = { B, D, env, near, G }. */
export function hallTasks(ctx0) {
  if (!ctx0.near) return []; const ctx = { ...ctx0, light: GREAT_LIGHT }, step = (draw) => () => lighted(ctx.B, ctx.light, () => draw(ctx)), e = EXITS;
  return [
    step((c) => floorOf(c, [[LOW.w, LOW.e, 0, LOW.s], [LOW.w - 0.4, LOW.w, 0, HALL.sw[2]], [LOW.e, LOW.e + 0.4, HALL.ne[3], LOW.s], HALL.ne, HALL.sw, [ARCH.s0, ARCH.s1, -1, 0], [90.9, HALL.sw[0], e.west[0], e.west[1]], [HALL.ne[1], 123.1, e.east[0], e.east[1]], ...waysOut(c, e.south)])),
    step((c) => shops(c, 'west')), step((c) => shops(c, 'east')), step(corners), step(northWall), step(vaultEnds), step(baskets), step((c) => windows(c, true)), step(southWall), step(clock), step((c) => windows(c, false)), step(longWalls), step(ceiling), step(lamp), step(screen), step(things),
    ...hallCTasks(ctx0),
  ];
}
