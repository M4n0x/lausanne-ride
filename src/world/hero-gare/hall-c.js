// The hall of the eastern pavilion inside: from the arch at the square one walks past two lifts straight on to platform 1; from its middle a stair and two escalators go down to the underpass (w30; they and their railing of glass belong to
// the metro layer, pipeline/metro/wells.py). After photos from the square (28 February 2020) and from the tracks (10 March 2022): three shops under flat arches in the eastern wall, an arch as wide into the lobby before the passage to the
// great hall, boards, machines, the ledge with its lanterns, the wide way out. Its floor is the asphalt of the square (pipeline/cover/gare.json); ceiling and upper walls are kept plain. Near model only. Node-safe. Numbers: hall-plan.js HALL_C.
import { faceNorth, faceSouth, faceWest, faceEast, polyDir, archPts, picture } from './facade.js';
import { mould, liftBox, FC } from './fronts.js';
import { WALLS, PORCHES } from './station-plan.js';
import { HALL_C as C, THINGS, DOOR } from './hall-plan.js';
import { slopes, slopeAt } from './platform-plan.js';
import { OPENINGS } from './south-plan.js';
import { lighted } from './hall-light.js';
import { lit, litAt } from './hall-pictures.js';
import { HC, sheet, level, side, metal, shown, blind } from './hall.js';
import { shopWindow } from './hall-w.js';

const MID = WALLS.c.mid, SIX = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((q) => [MID + q * 1.655 - 0.575, MID + q * 1.655 + 0.575]), GLASS = { n: -2.42, s: 21.52 }, BIG = [C.w, C.e, 452.3, 459.85], LANTERNS = [0.9, 2.7, 4.6], BASE = 446.9, A = C.arch, L = C.lobby, DEEP = C.front - C.e;
const DAY = [0.95, 1, 1.06], WARM = [1.15, 0.97, 0.7], SHOP = [1.02, 1, 0.92], AMBER = [1.2, 0.72, 0.3], DARK = [0.03, 0.033, 0.036], face = (p, n, area, c, k) => ({ p, n, area, c: c.map((x) => x * k) });
/** Its light: six windows and the arch in the north, one big window over the way out in the south, three lanterns, the shops; in the lobby a lamp and the lit front of a shop. */
export const C_LIGHT = {
  own: 'c', base: [0.18, 0.173, 0.164], lamps: [],
  faces: [...SIX.map(([a, b]) => face([(a + b) / 2, 456.6, GLASS.n], [0, 0, 1], 7, DAY, 0.85)), ...[182, 184.6, 187.3, 190].map((u) => face([u, 456.1, GLASS.s], [0, 0, -1], 19, DAY, 1.1)), face([MID, 450.2, C.n], [0, 0, 1], 44, DAY, 0.35), ...[182.4, 186, 189.5].map((u) => face([u, 449.1, C.s], [0, 0, -1], 11.5, DAY, 0.25)),
    ...LANTERNS.flatMap((v) => [face([C.w + 0.4, 453, v], [1, 0, 0], 0.15, WARM, 5), face([C.w + 0.4, 453, v], [0, 1, 0], 0.15, WARM, 5)]), ...[5.4, 14.2].map((v) => face([MID, 456.4, v], [0, -1, 0], 1, WARM, 1.2)),
    ...C.shops.map((v) => face([C.front - 0.1, 449, v], [-1, 0, 0], 10, SHOP, 0.25)), face([177.6, L.ceiling, 3.6], [0, -1, 0], 0.8, SHOP, 3), face([177.6, 449, L.s - 0.1], [0, 0, -1], 9, AMBER, 0.3)],
};

/** The box round one of the flat arches: a hole in the pieces of its wall. */
const hole = (c) => [c - A.half, c + A.half, BASE, A.top];
/** What stays of the wall in that box, the two sides and the vault, `deep` into the wall; through = seen from behind too. */
function arch(ctx, F, c, deep, through = false) {
  const { B } = ctx, [s0, s1] = hole(c), P = archPts({ s0, s1, y1: A.top, arch: A.top - A.spring }, 12), back = F.N.map((x) => -x);
  for (const [s, q] of [[s0, 1], [s1, -1]]) { side(ctx, F, s, BASE, C.granite, -deep, 0, q, HC.granite, 3); side(ctx, F, s, C.granite, A.spring, -deep, 0, q, HC.low, 6); }
  B.use('stone'); for (let k = 0; k < 12; k++) {
    B.jt = 6; for (const [d, n] of through ? [[0, F.N], [-deep, back]] : [[0, F.N]]) polyDir(B, [F.P(k < 6 ? s0 : s1, A.top, d), F.P(...P[k], d), F.P(...P[k + 1], d)], HC.wall, n);
    B.jt = 0; polyDir(B, [F.P(...P[k], 0), F.P(...P[k + 1], 0), F.P(...P[k + 1], -deep), F.P(...P[k], -deep)], HC.low, [0, -1, 0]);
  }
}
/** A dark window or niche: four sides and what is behind it. */
function recess(ctx, F, [a, b, y0, y1], deep = 0.16) {
  const { B } = ctx; for (const [s, q] of [[a, 1], [b, -1]]) side(ctx, F, s, y0, y1, -deep, 0, q, HC.low, 6);
  for (const [y, q] of [[y0, 1], [y1, -1]]) { B.use('stone'); polyDir(B, [F.P(a, y, -deep), F.P(b, y, -deep), F.P(b, y, 0), F.P(a, y, 0)], HC.low, [0, q, 0]); } lit(B, F, a, b, y0, y1, -deep, 'pane', DARK);
}
/** Long walls: granite, courses of sandstone, a ledge, tall blind fields over it; the arches and what is dark in them. */
function longWalls(ctx) {
  const W = faceEast(C.w), E = faceWest(C.e), slits = [[-1.5, -0.85, 449.45, 450.72], [16.96, 17.87, C.granite, 450.6], [19.47, 20.43, C.granite, 450.6]];
  for (const [F, arches, dark] of [[W, [C.west], slits], [E, C.shops, [[-0.15, 0.85, C.granite, 450.7]]]]) {
    const cut = arches.map(hole), mid = [1.2, 5.8, 10.4, 15, 19.2].map((v) => [v - (v > 18 ? 1.2 : 1.35), v + (v > 18 ? 1.2 : 1.35), 453.7, 459]);
    sheet(ctx, F, C.n, C.s, BASE, C.granite, { col: HC.granite, jt: 3, holes: cut }); sheet(ctx, F, C.n, C.s, C.granite, C.ceiling, { holes: [...cut, ...dark, ...mid] }); for (const h of mid) blind(ctx, F, ...h); for (const c of arches) arch(ctx, F, c, F === W ? C.w - L.e : DEEP, F === W); for (const h of dark) recess(ctx, F, h);
    mould(ctx, F, C.n, C.s, [[0, 452.46], [0.05, 452.5], [0.16, 452.6], [0.18, 452.7], [0, 452.73]], HC.light, { ends: false }); mould(ctx, F, C.n, C.s, [[0, 459.5], [0.06, 459.56], [0.2, 459.8], [0.24, 459.96], [0.24, 460.06], [0.3, C.ceiling]], HC.light, { ends: false });
  }
  // a roll on the granite of the western wall, a sill under its narrow window; lanterns on the ledge
  const g = C.granite, [v0, v1] = hole(C.west); for (const [a, b] of [[C.n, v0], [v1, C.s]]) mould(ctx, W, a, b, [[0, g - 0.06], [0.05, g - 0.03], [0.05, g + 0.03], [0, g + 0.06]], HC.granite, { ends: false }); mould(ctx, W, -1.6, -0.75, [[0, 449.36], [0.06, 449.38], [0.06, 449.44], [0, 449.45]], HC.light);
  for (const v of LANTERNS) { metal(ctx, W, v - 0.14, v + 0.14, 452.72, 452.78, 0.02, 0.3, HC.iron, 'flru'); metal(ctx, W, v - 0.15, v + 0.15, 453.16, 453.24, 0.01, 0.31, HC.iron, 'flrdu'); for (const [G, a, b, d] of [[W, v - 0.11, v + 0.11, 0.27], [faceNorth(v - 0.11), C.w + 0.05, C.w + 0.27, 0], [faceSouth(v + 0.11), C.w + 0.05, C.w + 0.27, 0]]) lit(ctx.B, G, a, b, 452.78, 453.16, d, 'white', [1.5, 0.85, 0.32]); }
}
/** The wall over the arch with its six windows and the backs of the two boards that hang in it; the wall over the way out with the big window, both from inside; in the way out the asphalt rises to the platform. */
function endWalls(ctx) {
  const { B } = ctx, N = faceSouth(C.n), P = PORCHES[3], o = { s0: P[0], s1: P[1], y1: 453, arch: 1.8 }, Q = archPts(o, 18), holes = SIX.flatMap(([a, b]) => [[a, b, 453.6, 458.35], [a, b, 458.9, 459.9]]);
  for (const [a, b] of [[C.w, P[0]], [P[1], C.e]]) { sheet(ctx, N, a, b, BASE, C.granite, { col: HC.granite, jt: 3 }); sheet(ctx, N, a, b, C.granite, 453, {}); } sheet(ctx, N, C.w, C.e, 453, C.ceiling, { holes }); B.use('stone'); B.jt = 6; for (let k = 0; k < 18; k++) polyDir(B, [N.P(k < 9 ? o.s0 : o.s1, 453, 0), N.P(...Q[k], 0), N.P(...Q[k + 1], 0)], HC.wall, N.N); B.jt = 0;
  const deep = GLASS.n - C.n; for (const [a, b, y0, y1] of holes) { for (const [s, q] of [[a, 1], [b, -1]]) side(ctx, N, s, y0, y1, deep, 0, q, HC.wall, 6); for (const [y, q] of [[y0, 1], [y1, -1]]) { B.use('stone'); polyDir(B, [N.P(a, y, deep), N.P(b, y, deep), N.P(b, y, 0), N.P(a, y, 0)], HC.light, [0, q, 0]); } if (y1 > 459) lit(B, N, a, b, y0, y1, deep, 'skyTop', [0.95, 1.02, 1.1]); else for (let k = 0; k < 2; k++) lit(B, N, a, b, y0 + ((y1 - y0) * k) / 2, y0 + ((y1 - y0) * (k + 1)) / 2, deep, 'sky', [0.98, 1.06, 1.16]); }
  for (const [a, b, key] of [[187.5, 190.12, 'townE'], [181.73, 184.04, 'townW']]) shown(ctx, faceSouth(-2.515), a, b, 450.83, 451.27, 0, key, 2.2);
  const S = faceNorth(C.s), H = C.out.map(([a, b, t]) => [a, b, BASE, t]), dg = C.s - GLASS.s, back = C.s - (WALLS.c.s - DOOR); sheet(ctx, S, C.w, C.e, C.granite, BIG[2], { holes: H }); sheet(ctx, S, C.w, C.e, BIG[3], C.ceiling, {}); for (const [y, q] of [[BIG[2], 1], [BIG[3], -1]]) { B.use('stone'); polyDir(B, [S.P(C.w, y, dg), S.P(C.e, y, dg), S.P(C.e, y, 0), S.P(C.w, y, 0)], HC.light, [0, q, 0]); } for (const [s, q] of [[C.w, 1], [C.e, -1]]) side(ctx, S, s, BIG[2], BIG[3], dg, 0, q, HC.low, 6);
  // (the opening in the outer wall is a little wider than the hall: the ends of the long walls, seen from the platform)
  const O = faceSouth(C.s - back), [o0, o1] = OPENINGS.find(([p]) => Math.abs(p - C.out[0][0]) < 0.6); for (const [p, q] of [[o0 - 0.02, C.w], [C.e, o1 + 0.02]]) { sheet(ctx, O, p, q, BASE, C.granite, { col: HC.granite, jt: 3 }); sheet(ctx, O, p, q, C.granite, C.out[0][2] + 0.03, { col: HC.low }); }
  H.forEach(([a, b, , t]) => { for (const [s, q] of [[a, 1], [b, -1]]) { side(ctx, S, s, BASE, C.granite, back, 0, q, HC.granite, 3); side(ctx, S, s, C.granite, t, back, 0, q, HC.low, 6); } B.use('stone'); for (let k = 0; k < 4; k++) { const [p, q] = [a + ((b - a) * k) / 4, a + ((b - a) * (k + 1)) / 4]; polyDir(B, [S.P(p, t, back), S.P(q, t, back), S.P(q, t, 0), S.P(p, t, 0)], HC.low, [0, -1, 0]); } const m = (a + b) / 2; metal(ctx, S, m - 1.3, m + 1.3, t + 0.2, t + 0.62, 0, 0.1, HC.black, 'lrdu'); lit(B, S, m - 1.28, m + 1.28, t + 0.22, t + 0.6, 0.102, 'door70', [0.85, 0.85, 1]); });
  const n = 7, w = (BIG[1] - BIG[0]) / n; for (let k = 0; k < n; k++) for (const [y0, y1] of [[BIG[2], 455.2], [455.2, 457.45], [457.45, BIG[3]]]) lit(B, S, BIG[0] + k * w, BIG[0] + (k + 1) * w, y0, y1, dg, 'south', [1.12, 1.14, 1.12]);
  for (const s of [181.25 + 10.3 / 3, 181.25 + 20.6 / 3]) metal(ctx, S, s - 0.14, s + 0.14, BIG[2], BIG[3], dg, dg + 0.24, HC.iron, 'flr'); for (const y of [455.2, 457.45]) metal(ctx, S, BIG[0], BIG[1], y - 0.08, y + 0.08, dg, dg + 0.14, HC.iron, 'fdu');
  B.use('stone'); B.jt = 0; for (const s of slopes(ctx.D)) if (C.out.some(([a]) => a === s.u0)) for (let k = 0; k < 4; k++) { const u = (q) => s.u0 + ((s.u1 - s.u0) * q) / 4, G = (u, v) => [u, slopeAt(s, v, ctx.env.ground(u, s.from) + 0.025), v]; polyDir(B, [G(u(k), s.from), G(u(k + 1), s.from), G(u(k + 1), s.wall), G(u(k), s.wall)], FC.asphalt, [0, 1, 0]); }
}
/** The shops under the eastern arches: steel and glass set back, a board over them, a light over that; a café, a kiosk, sandwiches. */
function shops(ctx) {
  const { B } = ctx, E = faceWest(C.e), D = -DEEP, glow = [0.42, 0.4, 0.36], F = (m, cuts, y, keys) => { shopWindow(ctx, E, [m - A.half, ...cuts, m + A.half], 447.44, y, D, keys, BASE, glow); };
  const over = (m, y, col) => lit(B, E, m - A.half, m + A.half, y, A.top + 0.03, D, 'white', col), board = (a, b, y0, y1, d, key, col, k) => { metal(ctx, E, a, b, y0, y1, D, D + d, col, 'lrdu'); lit(B, E, a, b, y0, y1, D + d, key, k); }, [cafe, kiosk, bread] = C.shops;
  F(cafe, [3.3, 4.05, 4.8, 5.6], 450.03, ['shop3', 'shop0', 'shop1', 'shop0', 'shop2']); over(cafe, 450.03, DARK); board(2.73, 6.72, 450.03, 450.34, 0.14, 'coffee', HC.steel, [0.72, 0.66, 0.6]);
  F(kiosk, [9.95, 11.6, 12.5], 450, ['shop1', 'shop1', 'shop3', 'shop0']); over(kiosk, 450, [0.19, 0.2, 0.19]); board(9.97, 11.58, 450, 450.33, 0.26, 'kiosk', HC.blue, [1.05, 1.02, 0.95]);
  F(bread, [17.95, 18.45, 18.95, 19.45], 450.1, ['shop2', 'shop1', 'shop3', 'shop3', 'shop0']); over(bread, 450.1, [0.24, 0.25, 0.24]); board(16.62, 20.78, 450.1, 450.5, 0.1, 'sandwichs', HC.green, [0.85, 0.85, 0.82]);
  for (const v of [17.54, 17.69]) metal(ctx, E, v - 0.02, v + 0.02, 450.5, A.top + 0.02, D, D + 0.04, HC.iron, 'flr'); metal(ctx, E, 18.55, 19.38, 449.02, 449.06, D + 0.07, D + 0.1, HC.steel, 'fdu'); lit(B, E, 17, 17.58, 448.73, 449.56, D + 0.012, 'ad0', [0.5, 0.5, 0.48]);
  // under the arch of the kiosk: a machine with snacks, a yellow lamp over it, a board in an orange frame leaning at its window
  const [a, , c, d, h] = THINGS.centre[6], g = ctx.env.ground(191, 13.4), M = faceWest(a); metal(ctx, M, c, d, g + 0.08, g + h, -0.72, 0, [0.62, 0.37, 0.04], 'lru'); metal(ctx, M, c + 0.03, d - 0.03, g - 0.2, g + 0.08, -0.7, -0.05, HC.black, 'f'); lit(B, M, c, d, g + 0.08, g + h, 0, 'snacks', [0.66, 0.64, 0.6]);
  lit(B, faceWest(191.55), c + 0.02, c + 0.26, 449.66, 449.8, 0, 'white', [2.2, 1.1, 0.12]); metal(ctx, faceWest(191.56), c, c + 0.28, 449.63, 449.83, -0.1, 0, HC.black, 'flrdu'); metal(ctx, faceWest(191.62), 10.05, 10.6, g, g + 0.95, -0.04, 0, [0.7, 0.2, 0.04], 'flru'); metal(ctx, faceWest(191.62), 10.1, 10.55, g + 0.12, g + 0.9, 0, 0.006, HC.white, 'f');
}
/** On the eastern wall: two flat displays, one of them dark, each with its cable; before its end a post to stamp tickets; in the corner of the way out a small box that shines. */
function eastThings(ctx) {
  const { B } = ctx, E = faceWest(C.e); for (const [a, b, y0, y1, on, s] of [[8, 9.2, 449, 451.15, true, 8.85], [14.83, 16, 449.02, 451.12, false, 15.6]]) { metal(ctx, E, a, b, y0, y1, 0, 0.26, HC.black, on ? 'lrdu' : 'flrdu'); lit(B, E, a + (on ? 0 : 0.05), b - (on ? 0 : 0.05), y0 + (on ? 0 : 0.05), y1 - (on ? 0 : 0.05), on ? 0.26 : 0.264, on ? 'tall' : 'pane', on ? [0.95, 0.95, 0.95] : DARK); metal(ctx, E, s - 0.02, s + 0.02, 447.4, y0, 0, 0.03, HC.steel, 'flr'); }
  const [a, b, c, d, h] = THINGS.centre[7], g = ctx.env.ground(191, 21.2), u = (a + b) / 2, v = (c + d) / 2; B.use('metal'); B.jt = 2; B.cyl(u, v, 0.075, g - 0.2, g + h - 0.45, HC.steel, { seg: 10 }); B.jt = 0; for (const [F, s0, s1, p, q] of [[faceWest(a), c, d, a - b, 0], [faceSouth(d), a, b, 0, 0], [faceNorth(c), a, b, 0, 0], [faceEast(b), c, d, 0, 0]]) metal(ctx, F, s0, s1, g + h - 0.45, g + h, p, q, [0.75, 0.19, 0.03], F.N[0] < -0.5 ? 'fdu' : 'f'); metal(ctx, faceWest(a), c + 0.07, d - 0.07, g + h - 0.2, g + h - 0.16, 0, 0.004, HC.black, 'f');
  const F = faceSouth(22.02); metal(ctx, F, 190.7, C.e, 450.35, 450.69, -0.12, -0.004, HC.iron, 'flrdub'); lit(B, F, 190.72, 191.27, 450.38, 450.66, 0, 'white', [0.62, 0.68, 0.68]);
}
/** Along the western wall: bins, a red and white panel, signs, two ticket machines with a letter box between them, a machine with drinks; before the railing of the stair a display with two faces. */
function westThings(ctx) {
  const { B } = ctx, W = faceEast(C.w), T = THINGS.centre, G = (k) => ctx.env.ground((T[k][0] + T[k][1]) / 2, (T[k][2] + T[k][3]) / 2);
  { const [a, b, c, d, h] = T[0], g = G(0), F = faceEast(b), m = c + 0.35; metal(ctx, F, m, d, g + 0.04, g + h, a - b, 0, HC.steel, 'flru'); shown(ctx, F, m + 0.03, d - 0.03, g + 0.09, g + h - 0.05, 0.004, 'bins', 3.2); metal(ctx, F, c, m - 0.02, g + 0.02, g + h - 0.06, a - b, 0, [0.28, 0.06, 0.05], 'flru'); metal(ctx, F, c + 0.06, m - 0.08, g + 0.8, g + 0.93, 0, 0.004, HC.black, 'f'); }
  metal(ctx, W, 0.49, 1.06, 449.53, 449.82, 0, 0.1, HC.white, 'flru'); metal(ctx, W, 0.49, 1.06, 448.53, 449.53, 0, 0.1, HC.red, 'flrd'); for (const y of [449.42, 449.34]) metal(ctx, W, 0.55, 0.85, y, y + 0.03, 0.1, 0.104, HC.white, 'f'); metal(ctx, W, 0.05, 0.33, 448.82, 449.34, 0, 0.012, HC.white, 'flr'); picture(B, W, 0.04, 0.34, 449.36, 449.84, 0.014, 'smoke');
  for (const k of [1, 3]) { const [a, b, c, d, h] = T[k], g = G(k), F = faceEast(b); metal(ctx, F, c, d, g - 0.2, g + h, a - b, 0, FC.navy, 'lru'); picture(B, F, c, d, g, g + h, 0, 'ticket'); lit(B, F, c + 0.04, d - 0.04, g + h - 0.15, g + h - 0.05, 0.006, 'white', [0.95, 1, 1.05]); }
  { const [a, b, c, d, h] = T[2], g = G(2), F = faceEast(b), foot = g + h - 1; metal(ctx, F, c, d, foot, g + h, a - b, 0, [0.72, 0.5, 0.02], 'flrdu'); metal(ctx, F, c + 0.06, d - 0.06, g - 0.2, foot, a - b, -0.06, HC.grey, 'flr'); metal(ctx, F, c + 0.07, d - 0.07, foot + 0.78, foot + 0.82, 0, 0.004, HC.black, 'f'); metal(ctx, F, c + 0.07, c + 0.27, foot + 0.4, foot + 0.68, 0, 0.004, HC.white, 'f'); }
  { const [a, b, c, d, h] = T[4], g = G(4), F = faceSouth(d); metal(ctx, F, a, b, g - 0.2, g + h - 0.1, c - d, 0, [0.42, 0.035, 0.028], 'lrb'); shown(ctx, F, a, b, g, g + h - 0.1, 0, 'drinks', 3.4); metal(ctx, F, a - 0.0, b + 0.03, g + h - 0.1, g + h, c - d - 0.03, 0.04, HC.light, 'fblrdu'); }
  { const [a, b, c, d, h] = T[5], g = G(5); for (const [F, s] of [[faceSouth(d), 1], [faceNorth(c), 0]]) { metal(ctx, F, a, b, g - 0.2, g + h, c - d, 0, [0.2, 0.215, 0.225], s ? 'flru' : 'f'); metal(ctx, F, a + 0.05, b - 0.05, g + 0.3, g + h - 0.03, 0, 0.012, HC.black, 'flrdu'); lit(B, F, a + 0.21, b - 0.21, g + 0.52, g + h - 0.22, 0.016, 'tall', [0.85, 0.85, 0.85]); } }
}
/** Behind the western arch: the back of its wall, a poster in the north, in the south the lit front of a shop under a blue band with the ways, a ceiling with a long lamp. */
function lobby(ctx) {
  const { B } = ctx, K = faceWest(L.e), N = faceSouth(L.n), S = faceNorth(L.s), W = faceEast(L.w), T = L.ceiling, win = [L.w + 0.35, L.e - 0.25, BASE, 449.83], two = (F, a, b, holes = []) => { sheet(ctx, F, a, b, BASE, C.granite, { col: HC.granite, jt: 3, holes }); sheet(ctx, F, a, b, C.granite, T, { holes }); };
  two(K, L.n, L.s, [hole(C.west)]); two(N, L.w, L.e); two(S, L.w, L.e, [win]); two(W, L.n, 3.5); level(ctx, L.w - 0.01, L.e, L.n, L.s, T, HC.white, -1, 2.7);
  for (const [s, q] of [[win[0], 1], [win[1], -1]]) side(ctx, S, s, BASE, win[3], -0.12, 0, q, HC.low, 6); B.use('stone'); polyDir(B, [S.P(win[0], win[3], -0.12), S.P(win[1], win[3], -0.12), S.P(win[1], win[3], 0), S.P(win[0], win[3], 0)], HC.low, [0, -1, 0]); for (const [s, q] of [[win[0], (win[0] + win[1]) / 2], [(win[0] + win[1]) / 2, win[1]]]) lit(B, S, s, q, 447.44, win[3], -0.12, 'lobby', [0.95, 0.95, 0.95]); metal(ctx, S, win[0], win[1], 447.4, 447.56, -0.12, -0.06, HC.black, 'fu');
  metal(ctx, N, 176.6, 178.55, 449.15, 450.4, 0, 0.04, HC.steel, 'flrdu'); picture(B, N, 176.64, 178.51, 449.19, 450.36, 0.044, 'netmap');
  metal(ctx, S, L.w + 0.2, L.e - 0.1, 449.84, 450.14, 0, 0.07, FC.navy, 'flrdu'); shown(ctx, S, 175.28, 177.05, 449.84, 450.14, 0.074, 'onward', 2.4);
  B.use('lit'); const uv = Array(4).fill(litAt('white', 0.5, 0.5)); polyDir(B, [[176.6, T - 0.012, 3.5], [178.6, T - 0.012, 3.5], [178.6, T - 0.012, 3.72], [176.6, T - 0.012, 3.72]], [1.35, 1.33, 1.2], [0, -1, 0], uv);
}
/** A plain ceiling between beams, two round lamps on rods, the lifts. */
function above(ctx) {
  const { B } = ctx, Y = C.ceiling, T = 2 * Math.PI; level(ctx, C.w, C.e, GLASS.n, GLASS.s, Y, HC.white, -1, 2.7); const n = 6, d = (C.s - C.n) / n; for (let k = 1; k < n; k++) { const v = C.n + k * d; for (const [F, a] of [[faceNorth(v - 0.22), 0], [faceSouth(v + 0.22), 0]]) sheet(ctx, F, C.w, C.e, Y - 0.34, Y, { d: a, col: HC.plaster, jt: 0, step: 3 }); level(ctx, C.w, C.e, v - 0.22, v + 0.22, Y - 0.34, HC.plaster, -1, 3); }
  for (const v of [5.4, 14.2]) { const c = (r, a, y) => [MID + r * Math.cos(a), y, v + r * Math.sin(a)]; B.use('metal'); B.jt = 2; B.beam([MID, 456.75, v], [MID, Y, v], 0.05, 0.05, HC.iron, [1, 0, 0]); for (let k = 0; k < 14; k++) { const [a, b] = [(T * k) / 14, (T * (k + 1)) / 14], m = (a + b) / 2; B.use('metal'); B.jt = 2; polyDir(B, [c(0.62, a, 456.62), c(0.62, b, 456.62), c(0.62, b, 456.76), c(0.62, a, 456.76)], HC.iron, [Math.cos(m), 0, Math.sin(m)]); polyDir(B, [[MID, 456.76, v], c(0.62, a, 456.76), c(0.62, b, 456.76)], HC.iron, [0, 1, 0]); B.use('lit'); B.jt = 0; const uv = [0, 1, 2, 3].map(() => litAt('white', 0.5, 0.5)); polyDir(B, [c(0.6, a, 456.62), c(0.6, b, 456.62), c(0.34, b, 456.36), c(0.34, a, 456.36)], [1.35, 1.2, 0.92], [Math.cos(m), -1, Math.sin(m)], uv); polyDir(B, [[MID, 456.32, v], c(0.34, a, 456.36), c(0.34, b, 456.36)], [1.35, 1.2, 0.92], [0, -1, 0], uv.slice(1)); } }
  B.jt = 0; for (const [k, l] of C.lifts.entries()) liftBox(ctx, l, k ? 450.4 : 451.96);
}

/** For the camera, lower ones first. */
export const HALL_C_CEILINGS = [...C.out.map(([a, b, y]) => ({ u0: a, u1: b, v0: C.s, v1: 22, y: y - 0.1 })), { u0: L.e, u1: C.w, v0: hole(C.west)[0], v1: hole(C.west)[1], y: A.spring + 0.3 }, { u0: L.w, u1: L.e, v0: L.n, v1: L.s, y: L.ceiling - 0.1 }, { u0: PORCHES[3][0], u1: PORCHES[3][1], v0: -3.1, v1: C.n, y: 451.6 }, { u0: C.w, u1: C.e, v0: C.n, v1: C.s, y: 455.6 }];

export function hallCTasks(ctx0) {
  const ctx = { ...ctx0, light: C_LIGHT }, step = (draw) => () => lighted(ctx.B, C_LIGHT, () => draw(ctx));
  return [step(longWalls), step(endWalls), step(shops), step(eastThings), step(westThings), step(lobby), step(above)];
}
