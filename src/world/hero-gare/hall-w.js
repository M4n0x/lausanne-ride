// The passage through the western wing inside (w30): from the bay at the square, with the stair to the underpass along its western wall, to platform 1; from its middle a corridor to the great hall, beside it the ramp
// that comes up from the underpass (stair and ramp themselves: the metro layer, pipeline/metro/wells.py). On photos one sees its eastern wall from the square (2013, 2026: a dark door under a lit board, fluted stone, an
// opening) and the corner towards the platform (28 February 2020: a pharmacy's windows set back behind a pillar, a grey copier); the rest is kept plain. Near model only. Node-safe. Numbers: hall-plan.js HALL_W.
import { faceNorth, faceSouth, faceWest, faceEast, polyDir, picture } from './facade.js';
import { strip, FC } from './fronts.js';
import { WALLS } from './station-plan.js';
import { HALL_W as W, THINGS, DOOR } from './hall-plan.js';
import { slopes, slopeAt } from './platform-plan.js';
import { lighted } from './hall-light.js';
import { lit, litAt } from './hall-pictures.js';
import { HC, sheet, level, side, metal, shown } from './hall.js';

const BASE = 446.9, HIGH = W.ceiling, LOWER = W.corridor.ceiling, S = W.shop, C = W.corridor, END = S.south[1][1] + 0.13, STAIR = W.cuts.stair, RAMP = W.cuts.ramp, STEEL = [0.075, 0.08, 0.08], PAINT = [0.84, 0.84, 0.82];
/** Stone and foot against the white paint, as on the photo of 2020: a pale limestone and a light blue-grey granite, both much lighter than in the great hall. */
const STONE = [0.66, 0.615, 0.535], RIM = [0.61, 0.57, 0.495], GRANITE = [0.27, 0.29, 0.315];
/** Long lamps in the ceilings: [u0, u1, v0, v1, y]. */
const LAMPS = [...[2.6, 6, 9.4, 12.8, 16.2, 19.6].flatMap((v) => [49.2, 52.8].map((u) => [u - 0.12, u + 0.12, v - 0.75, v + 0.75, HIGH])), [57.2, 58.7, 20.1, 20.34, HIGH], ...[56.5, 60.5, 64.5, 68.5, 72.5, 76.5, 80.5, 84.5].map((u) => [u - 0.75, u + 0.75, 13.88, 14.12, LOWER]), ...[65, 70, 75, 80].map((u) => [u - 0.75, u + 0.75, 18.3, 18.54, LOWER]), [88.3, 89.8, 18.3, 18.54, LOWER]];
const DAY = [0.95, 1, 1.06], COOL = [0.98, 1, 0.96], SHOP = [0.98, 1, 0.95], face = (p, n, area, c, k) => ({ p, n, area, c: c.map((x) => x * k) });
/** Its light: the bay at the square, the two ways out to the platform, the lamps in its ceilings, the windows of the pharmacy. */
export const W_LIGHT = {
  own: 'c', base: [0.2, 0.197, 0.188], lamps: [],
  faces: [face([W.bay.mid, 449.2, 0.55], [0, 0, 1], 28, DAY, 0.35), face([51.6, 449.2, 21.6], [0, 0, -1], 23, DAY, 0.3), face([86.85, 449.2, 21.6], [0, 0, -1], 10, DAY, 0.3), ...LAMPS.map(([a, b, c, d, y]) => face([(a + b) / 2, y, (c + d) / 2], [0, -1, 0], (b - a) * (d - c), COOL, 3)),
    face([S.w - 0.05, 450, 17.1], [-1, 0, 0], 4.6, SHOP, 0.3), face([56.8, 449.5, S.s - S.deep], [0, 0, 1], 4.2, SHOP, 0.3), face([60.7, 449.5, S.s - S.deep], [0, 0, 1], 3, SHOP, 0.3), face([W.e, 449.3, 9.2], [-1, 0, 0], 11, SHOP, 0.28), face([58.7, 449.3, C.n], [0, 0, 1], 9, SHOP, 0.26), face([58.2, 449.3, C.s], [0, 0, -1], 9, SHOP, 0.26)],
};

/** A piece of wall from the floor to the ceiling: a foot of granite, courses of pale sandstone, white paint over them. foot: where it begins. */
function wallOf(ctx, F, a, b, top, { foot = BASE, holes = [], d = 0 } = {}) {
  sheet(ctx, F, a, b, foot, W.granite, { d, col: GRANITE, jt: 3, holes }); sheet(ctx, F, a, b, W.granite, W.stone, { d, col: STONE, holes }); sheet(ctx, F, a, b, W.stone, top, { d, col: PAINT, jt: 0, holes });
}
/** Fluted stone before the wall. */
const flutes = (ctx, F, s, w = 0.52, y1 = W.stone - 0.02) => strip(ctx, F, s - w / 2, s + w / 2, W.granite + 0.02, y1, 'flutes', { out: 0.03, col: STONE });
/** Both sides and the head of an opening that goes `deep` into the wall. */
function niche(ctx, F, a, b, y0, y1, deep) {
  for (const [s, q] of [[a, 1], [b, -1]]) { if (y0 < W.granite) side(ctx, F, s, y0, Math.min(y1, W.granite), -deep, 0, q, GRANITE, 3); if (y1 > W.granite) side(ctx, F, s, Math.max(y0, W.granite), y1, -deep, 0, q, RIM, 6); }
  const { B } = ctx; B.use('stone'); B.jt = 0; polyDir(B, [F.P(a, y1, -deep), F.P(b, y1, -deep), F.P(b, y1, 0), F.P(a, y1, 0)], RIM, [0, -1, 0]);
}
/** A picture in a slim frame of steel; own = one of the lit canvas, otherwise of the signs. */
function framed(ctx, F, s, w, y0, y1, key, own = true) {
  metal(ctx, F, s - w / 2, s + w / 2, y0, y1, 0, 0.05, HC.steel, 'flrdu'); const at = [s - w / 2 + 0.045, s + w / 2 - 0.045, y0 + 0.045, y1 - 0.045, 0.054]; if (own) shown(ctx, F, ...at, key, 3.4); else picture(ctx.B, F, ...at, key);
}
const F4 = [0.985, 449.12, 450.5], F12 = [2.775, 449.18, 450.55];
/** A window of a shop in dark steel, `cuts` = where its posts stand; what is behind it shines. */
export function shopWindow(ctx, F, cuts, y0, y1, d, keys, foot = null, glow = [0.4, 0.4, 0.385]) {
  const n = cuts.length - 1, w = 0.07; for (let k = 0; k < n; k++) lit(ctx.B, F, cuts[k], cuts[k + 1], y0, y1, d, keys[k % keys.length], glow);
  cuts.forEach((s, k) => { const a = k ? (k < n ? s - w / 2 : s - w) : s; metal(ctx, F, a, a + w, y0, y1, d, d + 0.06, STEEL, 'flr'); }); for (const [p, q, f] of [[y0, y0 + w, 'fu'], [y1 - w, y1, 'fd']]) metal(ctx, F, cuts[0], cuts[n], p, q, d, d + 0.052, STEEL, f);
  if (foot !== null) metal(ctx, F, cuts[0], cuts[n], foot, y0, d, d + 0.03, GRANITE, 'fu');
}
/** Two dark leaves of a service room, set back; over them a board that shines. */
function serviceDoor(ctx, F, a, b, y1, board) {
  niche(ctx, F, a, b, BASE, y1, 0.2); shown(ctx, F, a, b, 447.42, y1, -0.2, 'service', 1.5); if (!board) return; metal(ctx, F, a - 0.02, b + 0.02, y1 + 0.03, y1 + 0.4, 0, 0.13, HC.steel, 'flrdu'); lit(ctx.B, F, a, b, y1 + 0.05, y1 + 0.38, 0.132, 'white', board);
}
const PALE = [0.95, 0.86, 0.55];

/** Its western wall over the stair and beyond it, the wall over the bay, seen from inside, and the ends of the walls beside the bay. */
function west(ctx) {
  const F = faceEast(W.w), N = faceSouth(W.n), O = faceNorth(W.n); for (const [a, b, foot] of [[W.n, STAIR[0], BASE], [STAIR[0], STAIR[1], STAIR[2]], [STAIR[1], W.s, BASE]]) wallOf(ctx, F, a, b, HIGH, { foot });
  for (const v of [0.92, 7.3, 10.9, 14.4, 17.9, 20.8]) flutes(ctx, F, v); framed(ctx, F, 3.9, ...F12, 'poster', false); framed(ctx, F, 9.1, 1.95, 449.2, 450.42, 'netmap', false); framed(ctx, F, 12.65, ...F4, 'ad0'); framed(ctx, F, 16.15, 1.05, 449.12, 450.42, 'plan', false); framed(ctx, F, 19.35, ...F4, 'ad1');
  sheet(ctx, N, W.w, W.e, W.bay.top, HIGH, { col: PAINT, jt: 0 }); wallOf(ctx, O, W.bay.u[0], W.w, W.bay.top); wallOf(ctx, O, W.e, W.bay.u[1], W.bay.top); flutes(ctx, O, 55.2);
}
/** Its eastern wall as far as the corridor: the dark door under its board, fluted stone, a deep opening with another board, the front of the pharmacy. */
function east(ctx) {
  const F = faceWest(W.e), door = [1.5, 2.75, BASE, 449.95], deep = [4.72, 5.6, BASE, 450.02], shop = [6.5, 11.9, BASE, 450.62], holes = [door, deep, shop]; wallOf(ctx, F, W.n, C.n, HIGH, { holes }); sheet(ctx, F, C.n, C.s, LOWER, HIGH, { col: PAINT, jt: 0 });
  serviceDoor(ctx, F, door[0], door[1], door[3], PALE); serviceDoor(ctx, F, deep[0], deep[1], deep[3], [0.72, 0.72, 0.68]); for (const v of [3.3, 6.05, 12.2]) flutes(ctx, F, v, v > 5 ? 0.4 : 0.6);
  niche(ctx, F, shop[0], shop[1], BASE, shop[3], 0.14); const D = -0.14, y = 450.06; shopWindow(ctx, F, [6.5, 8.05], 447.78, y, D, ['chem0'], BASE); shopWindow(ctx, F, [10.35, 11.9], 447.78, y, D, ['chem2'], BASE); shopWindow(ctx, F, [8.05, 9.2, 10.35], 447.46, y, D - 0.03, ['chem1', 'chem0']);
  metal(ctx, F, shop[0], shop[1], y, shop[3], D, D + 0.1, HC.white, 'fd'); lit(ctx.B, F, 7.6, 10.8, y + 0.03, shop[3] - 0.03, D + 0.104, 'pharmacy', [0.92, 0.95, 0.9]);
}
/** The corridor along the ramp: its northern wall with a window of the pharmacy, doors and posters, its end. */
function corridor(ctx) {
  const F = faceSouth(C.n), win = [56.1, 61.3, 448.1, 450.35], doors = [[65.2, 66.45], [74.2, 75.45], [81.2, 82.45]]; wallOf(ctx, F, W.e, C.e, LOWER, { holes: [win, ...doors.map(([a, b]) => [a, b, BASE, 449.75])] });
  niche(ctx, F, ...win, 0.12); shopWindow(ctx, F, [56.1, 57.83, 59.57, 61.3], win[2], win[3], -0.12, ['chem2', 'chem1', 'chem4']); doors.forEach(([a, b], k) => serviceDoor(ctx, F, a, b, 449.75, k === 1 ? PALE : null));
  for (const u of [55.2, 62.3, 67.6, 73, 77.4, 84.6]) flutes(ctx, F, u); framed(ctx, F, 63.8, ...F4, 'ad1'); framed(ctx, F, 70.3, ...F12, 'poster', false); framed(ctx, F, 79.3, ...F4, 'ad0'); const E = faceWest(C.e); wallOf(ctx, E, C.n, W.great.n, LOWER); framed(ctx, E, 14.7, 1.05, 449.12, 450.42, 'plan', false);
}
/** Between corridor and platform: the block of the pharmacy with its windows, the pillar before them; the wall that ends the strip before them. */
function block(ctx) {
  const N = faceNorth(C.s), P = faceWest(S.w), F = faceSouth(S.s), D = -S.deep, low = [55.4, 60.9, 448.1, 450.35], [[a, b], [c, d]] = S.south, sill = 448.6, head = 450.33;
  wallOf(ctx, N, S.w, W.e, HIGH); wallOf(ctx, N, W.e, S.e, LOWER, { holes: [low] }); niche(ctx, N, ...low, 0.12); shopWindow(ctx, N, [55.4, 57.23, 59.07, 60.9], low[2], low[3], -0.12, ['chem3', 'chem0', 'chem4']);
  const side_ = [...S.west, W.granite, 451.3]; wallOf(ctx, P, C.s, S.s, HIGH, { holes: [side_] }); niche(ctx, P, ...side_, 0.1); shopWindow(ctx, P, [S.west[0], 17.08, S.west[1]], side_[2], side_[3], -0.1, ['chem2', 'chem0']);
  // towards the platform: pier with three flutes, window, pillar with a poster, window; over the windows a white panel and dark glass
  wallOf(ctx, F, S.w, a, HIGH); flutes(ctx, F, S.w + 0.32, 0.5, 451.9); wallOf(ctx, F, b, c, HIGH); for (const [s, q] of [[a, 1], [b, -1], [c, 1]]) for (const [y0, y1, col, jt] of [[BASE, W.granite, GRANITE, 3], [W.granite, W.stone, RIM, 6], [W.stone, HIGH, PAINT, 0]]) side(ctx, F, s, y0, y1, D, 0, q, col, jt);
  for (const [p, q, posts] of [[a, b, [a, 56.2, b]], [c, d, [c, d]]]) { shopWindow(ctx, F, posts, sill, head, D, p === a ? ['chem3', 'chem1'] : ['chem2'], BASE); metal(ctx, F, p, q, head, 450.77, D, D + 0.1, HC.white, 'fd'); lit(ctx.B, F, p, q, 450.77, HIGH, D, 'pane', [0.022, 0.026, 0.028]); metal(ctx, F, p, q, 450.77, 450.85, D, D + 0.06, STEEL, 'fu'); }
  framed(ctx, F, (b + c) / 2, 0.96, 449.11, 450.41, 'ad0'); const Q = faceWest(END); wallOf(ctx, Q, S.s - S.deep, W.s, HIGH); wallOf(ctx, faceEast(RAMP[0]), C.s, W.ramp.s, LOWER, { foot: 447.2 });
}
/** Along the ramp and at its head: the wall towards the platform with its two ways out, in which the asphalt rises to the platform, the way into the great hall. */
function south(ctx) {
  const { B } = ctx, F = faceNorth(W.s), back = W.s - (WALLS.wing.s - DOOR), H = W.out.map(([a, b, y]) => [a, b, BASE, y]), R = faceNorth(W.ramp.s); wallOf(ctx, F, W.w, END, HIGH, { holes: H }); wallOf(ctx, F, W.ramp.e, W.great.u, LOWER, { holes: H });
  wallOf(ctx, R, RAMP[0], W.ramp.e, LOWER, { foot: RAMP[2] }); for (const u of [63, 69.1, 75.8, 82.7]) flutes(ctx, R, u); framed(ctx, R, 66, ...F12, 'poster', false); framed(ctx, R, 71.4, ...F4, 'ad0'); framed(ctx, R, 73.4, ...F4, 'ad1'); framed(ctx, R, 79.2, ...F12, 'poster', false); wallOf(ctx, faceEast(W.ramp.e), W.ramp.s, W.s, LOWER);
  H.forEach(([a, b, , y]) => { niche(ctx, F, a, b, BASE, y, -back); const m = (a + b) / 2; metal(ctx, F, m - 1.3, m + 1.3, y + 0.06, y + 0.48, 0, 0.1, HC.black, 'flrdu'); lit(B, F, m - 1.25, m + 1.25, y + 0.075, y + 0.465, 0.103, 'door70', [0.8, 0.8, 1]); }); flutes(ctx, F, 55.6, 0.4); flutes(ctx, F, 84.5);
  B.use('stone'); B.jt = 0; for (const s of slopes(ctx.D)) if (W.out.some(([a]) => a === s.u0)) { const P = (u, v) => [u, slopeAt(s, v, ctx.env.ground(u, s.from) + 0.025), v]; polyDir(B, [P(s.u0, s.from), P(s.u1, s.from), P(s.u1, s.wall), P(s.u0, s.wall)], FC.asphalt, [0, 1, 0]); }
  const G = faceSouth(W.great.n), E = faceWest(W.great.u); wallOf(ctx, G, C.e, W.great.u, LOWER); framed(ctx, G, 89.2, 1.95, 449.2, 450.42, 'netmap', false); wallOf(ctx, E, W.great.n, W.s, LOWER, { holes: [[W.great.n, W.great.s, BASE, 450.4]] });
}
/** Ceilings and their lamps; what hangs from them: a green cross before the pharmacy, the way down to the platforms over the head of the ramp. */
function above(ctx) {
  const { B } = ctx, dark = (p, q) => { B.use('metal'); B.jt = 2; B.beam(p, q, 0.03, 0.03, HC.iron, [1, 0, 0.01]); B.jt = 0; }; for (const [a, b, c, d, y] of [[W.w, W.e, W.n, W.s, HIGH], [W.e, END, S.s - S.deep, W.s, HIGH], [W.e, S.e, C.n, C.s, LOWER], [S.e, C.e, C.n, W.ramp.s, LOWER], [W.ramp.e, C.e, W.ramp.s, W.s, LOWER], [C.e, W.great.u, W.great.n, W.s, LOWER]]) level(ctx, a, b, c, d, y, PAINT, -1, 2.7);
  B.use('lit'); B.jt = 0; const uv = Array(4).fill(litAt('white', 0.5, 0.5)); for (const [a, b, c, d, y] of LAMPS) polyDir(B, [[a, y - 0.012, c], [b, y - 0.012, c], [b, y - 0.012, d], [a, y - 0.012, d]], [1.35, 1.38, 1.3], [0, -1, 0], uv);
  { const v = 19, F = faceSouth(v + 0.06), N = faceNorth(v - 0.06), y = [450.28, 450.78]; metal(ctx, F, 59.3, 60.2, ...y, -0.12, 0, HC.white, 'fblrdu'); for (const G of [F, N]) lit(B, G, 59.5, 60, ...y, 0.003, 'cross', [0.95, 1, 0.95]); for (const u of [59.45, 60.05]) dark([u, y[1], v], [u, HIGH, v]); }
  { const u = 82.95, F = faceEast(u + 0.05), y = [450.35, 450.82]; metal(ctx, F, 17.95, 18.95, ...y, -0.1, 0, HC.blue, 'fblrdu'); picture(B, F, 17.95, 18.95, ...y, 0.004, 'down9'); for (const v of [18.1, 18.8]) dark([u, y[1], v], [u, LOWER, v]); }
}
/** On the floor beside the way out: a grey copier, a bench of three boards. */
function things(ctx) {
  const [[a, b, c, d, h], [p, q, r, s]] = THINGS.west, g = ctx.env.ground(a, c), F = faceNorth(c), N = faceNorth(r), k = g + h; metal(ctx, F, a, b, g + 0.06, k - 0.16, c - d, 0, [0.56, 0.57, 0.56], 'flr'); metal(ctx, F, a + 0.04, b - 0.04, g, g + 0.06, c - d, -0.04, HC.black, 'f'); metal(ctx, F, a - 0.02, b + 0.02, k - 0.16, k, c - d, 0.02, [0.2, 0.21, 0.22], 'flrdu');
  metal(ctx, F, a + 0.08, b - 0.08, g + 0.2, g + 0.62, 0, 0.012, [0.44, 0.45, 0.45], 'flrdu'); lit(ctx.B, F, b - 0.4, b - 0.12, k - 0.13, k - 0.03, 0.024, 'screen', [0.6, 0.7, 0.8]);
  for (let i = 0; i < 3; i++) metal(ctx, N, p, q, g + 0.43, g + 0.47, r - s + 0.02 + i * 0.16, r - s + 0.16 + i * 0.16, HC.bench, 'fbud'); for (let i = 0; i < 2; i++) metal(ctx, N, p, q, g + 0.6 + i * 0.13, g + 0.71 + i * 0.13, r - s, r - s + 0.03, HC.bench, 'fbud'); for (const u of [p + 0.25, q - 0.32]) { metal(ctx, N, u, u + 0.07, g, g + 0.43, r - s + 0.04, -0.03, HC.iron, 'flrb'); metal(ctx, N, u, u + 0.07, g + 0.43, g + 0.85, r - s, r - s + 0.02, HC.iron, 'lru'); }
}

/** For the camera, lower ones first: { u0, u1, v0, v1, y }. */
export const HALL_W_CEILINGS = [...W.out.map(([a, b, y]) => ({ u0: a, u1: b, v0: W.s, v1: 22, y: y - 0.1 })), { u0: W.bay.u[0], u1: W.bay.u[1], v0: 0, v1: W.n, y: W.bay.top - 0.1 }, ...[[W.e, S.e, C.n, C.s], [S.e, C.e, C.n, W.s], [C.e, W.great.u, W.great.n, W.s]].map(([u0, u1, v0, v1]) => ({ u0, u1, v0, v1, y: LOWER - 0.1 })), { u0: W.w, u1: W.e, v0: W.n, v1: W.s, y: HIGH - 0.1 }, { u0: W.e, u1: END, v0: S.s - S.deep, v1: W.s, y: HIGH - 0.1 }];

/** Build steps; ctx = { B, D, env, near, G }. */
export function hallWTasks(ctx0) {
  if (!ctx0.near) return []; const ctx = { ...ctx0, light: W_LIGHT }, step = (draw) => () => lighted(ctx.B, W_LIGHT, () => draw(ctx));
  return [step(west), step(east), step(corridor), step(block), step(south), step(above), step(things)];
}
