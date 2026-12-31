// Avenue Louis-Ruchonnet 15 and 17, the yellow corner house with the mansard roof over the museums' square (w33: the old survey drew a beige block under a plain light roof with one big red chimney, its walls half a metre before the real ones).
// Walls, eaves, the curve of the mansard, dormers, upper roof, chimneys, annex and the terrace over the yard were read from the laser survey of 2025; windows, guards, strips, pilasters, blinds of the west and the south side from two free photographs
// (December 2019 and April 2026), laid flat with cameras solved to 4 cm. No free picture shows the avenue and the yard: there the axes and sills of windows and shops are places where the laser went through the panes; that these windows look like the
// others is assumed. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { buildVaults } from '../src/world/hero-palud/arcades.js';
import { loadWorld } from '../src/robot/load-world.js';
import { triangles, axes, look } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { rider } from './riding.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { LOUVRE, TILES } from '../src/world/hero-palud/facade.js';

const H = KNOWN.ruchonnet15, NEAR = triangles(H, 'near'), FAR = triangles(H, 'far'), LODS = [['near', NEAR], ['far', FAR]], { world, heightfield: hf } = await loadWorld();
// Two frames, for the house has two wings 11.6° askew. South wing: u east along the south front, c out of it to the square; 13.35 m wide, w = -c is the way north along its sides. Wing along the avenue: u east along the avenue, c into the house.
const dir = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)], turn = ([a, b]) => [-b, a];
const S = axes([-623.305, -449.885], dir(20.15), turn(dir(20.15))), N = axes([-621.64, -485.12], dir(31.76), turn(dir(31.76))), WIDE = 13.35;
const west = (L, w, y, from) => S.meet(L, [[0, -22.3], [0, 0]], 22.3 - w, y, from), east = (L, w, y, from) => S.meet(L, [[WIDE, 0], [WIDE, -28.7]], w, y, from), south = (L, u, y, from) => S.meet(L, [[0, -0.22], [WIDE, 0.155]], u, y, from);
const avenue = (L, u, y, from) => N.meet(L, [[24.4, 0], [1.7, 0]], 24.4 - u, y, from), garden = (L, c, y, from) => N.meet(L, [[1.7, 0], [1.7, 10.87]], c, y, from), court = (L, u, y, from) => N.meet(L, [[1.7, 10.87], [10.2, 10.87]], u - 1.7, y, from);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`), say = (h) => `${h.part} at ${h.d.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`;
const yellow = ([r, g, b]) => r > 0.38 && r / b > 1.8 && g / b > 1.4, cream = ([r, g, b]) => Math.min(r, g, b) > 0.26 && r / b < 1.55, stone = ([r, g, b]) => Math.max(r, g, b) < 0.36 && Math.min(r, g, b) > 0.13 && r / b < 1.75, dark = ([r, g, b]) => Math.max(r, g, b) < 0.2, green = ([r, g, b]) => g > 1.3 * r && g > b && g < 0.25, brown = ([r, g, b]) => r / b > 1.15 && r / b < 2.2 && r > g && g > 0.022 && g < 0.05, tile = (h) => h.part === 'stone' && h.pat === TILES && brown(h.tone), pan = (h) => h.part === 'roof';
// (brown: in the photograph of April 2026 the tiles are an eighth as bright as the yellow fields under them)
const WEST = [2.63, 6.47, 9.88, 13.23, 19.95], SOUTH = [2.98, 6.68, 10.38], YARD = [2.8, 6.5, 21.65, 25.3], AVENUE = [15, 18.5, 22], FIRST = [461.98, 464.04], SECOND = [465.47, 467.42];

test('ruchonnet15: yellow fields between pale strips over a grey base, stone pilasters with a broader head at the corners', () => {
  assert.ok(H, 'no model of the house');
  for (const [lod, L] of LODS) {
    for (const y of [462.4, 464.3, 466.7]) {
      for (const w of [1.5, 4.5, 8.2, 11.5, 14.9, 18.3]) { const h = west(L, w, y); near(h.d, 0, 0.05, `${lod}, west field at ${w}, ${y}`); assert.ok(yellow(h.tone), `${lod}, west field at ${w}: ${say(h)}`); }
      for (const u of [1.6, 4.8, 8.5, 11.9]) { const h = south(L, u, y); near(h.d, 0, 0.05, `${lod}, south field at ${u}, ${y}`); assert.ok(yellow(h.tone), `${lod}, south field at ${u}: ${say(h)}`); }
    }
    for (const u of [1.3, 4, 6.6, 9.5, 12.8]) { const h = south(L, u, 461); near(h.d, 0.03, 0.06, `${lod}, base at ${u}`); assert.ok(cream(h.tone) || stone(h.tone), `${lod}, base: ${say(h)}`); }
    for (const w of [4.5, 11.5]) assert.ok(cream(west(L, w, 467.4).tone), `${lod}: a pale frieze runs under the eaves, ${say(west(L, w, 467.4))}`);
  }
  for (const w of WEST) for (const [y, what] of [[464.5, 'under the window of the second floor'], [461.6, 'under that of the first']]) for (const e of [-0.7, 0.7]) { const h = west(NEAR, w + e, y); near(h.d, 0.035, 0.03, `strip ${what}, ${w}`); assert.ok(cream(h.tone), `strip ${what}, ${w}: ${say(h)}`); }
  for (const [name, side, U] of [['west', west, [0.4, 0.95]], ['south', south, [0.2, 0.85]], ['south', south, [12.5, 13.2]]]) for (const u of U) { for (const y of [462.2, 464, 465.9]) { const h = side(NEAR, u, y); near(h.d, 0.05, 0.04, `${name}, pilaster at ${u}, ${y}`); assert.ok(stone(h.tone), `${name}, pilaster at ${u}: ${say(h)}`); } near(side(NEAR, u, 466.6).d, 0.16, 0.05, `${name}, head of the pilaster at ${u}`); assert.ok(side(NEAR, u, 467.3).d < 0.06, `${name}: the head ends under the frieze`); }
});

/** A window of the old house: two white leaves with a transom, a pale slab under it, before it a low guard of rings between two green bars, a green blind box at its head, from which the blind comes down over `share` of it. */
function windowIs(side, [y0, y1], share, what) {
  const cut = y1 - (y1 - y0) * share, g = NEAR.filter((t) => t.part !== 'bars');
  if (share < 0.5) {
    const y = y0 + 0.75; for (const e of [-0.27, 0.27]) { const h = side(g, e, y); assert.equal(h.part, 'glass', `${what}: ${say(h)}`); near(h.d, -0.2, 0.08, `${what}: glass`); }
    const m = side(g, 0, y); assert.ok(m.part === 'paint' && Math.min(...m.tone) > 0.45 && m.d < -0.08, `${what}: no white stile in the middle, ${say(m)}`); for (const e of [-0.485, 0.485]) { const h = side(g, e, y); assert.ok(h.part === 'paint' && Math.min(...h.tone) > 0.45, `${what}: no white frame at its edge, ${say(h)}`); }
  }
  if (share < 0.2) assert.ok([-0.03, -0.01, 0.01, 0.03].some((e) => { const h = side(g, 0.12, y1 - 0.52 + e); return h.part === 'paint' && Math.min(...h.tone) > 0.45; }), `${what}: no transom`);
  { const h = side(g, 0.2, y1 - 0.08); assert.ok(green(h.tone) && h.d < 0.03, `${what}: no blind box, ${say(h)}`); } if (share > 0.2) { const h = side(g, 0.2, cut + 0.08); assert.ok(green(h.tone), `${what}: the blind is too short, ${say(h)}`); assert.ok(!green(side(g, 0.27, cut - 0.1).tone), `${what}: the blind is too long`); }
  const s = side(NEAR, 0.4, y0 - 0.1); near(s.d, 0.185, 0.05, `${what}: slab under it`); assert.ok(side(NEAR, 0.4, y0 - 0.24).d < 0.06, `${what}: the slab is too thick`);
  let iron = 0, open = 0; for (let e = -0.45; e < 0.46; e += 0.0225) { const h = side(NEAR, e, y0 + 0.15); if (h.d > 0.12 && h.d < 0.24) { assert.ok(h.tone[1] > h.tone[0] && h.tone[1] < 0.5, `${what}: guard ${say(h)}`); iron++; } else open++; } assert.ok(iron > 6 && open > 14, `${what}: rings of the guard, ${iron} of ${iron + open} rays`);
  for (const y of [0.02, 0.29]) assert.ok([0, 0.006, -0.006, 0.012].some((e) => { const h = side(NEAR, 0.05, y0 + y + e); return h.d > 0.12 && h.d < 0.24; }), `${what}: no bar ${y} over the sill`); assert.ok(side(g, 0.05, y0 + 0.4).d < 0, `${what}: the guard is low`);
}
test('ruchonnet15: windows of two storeys at the axes of the photographs, one over the other; the stairs have windows of their own between the floors', () => {
  const half = { 'west 2 2.63': 0.42, 'west 2 13.23': 0.29, 'south 1 10.38': 0.68, 'south 2 10.38': 0.71 };
  for (const [name, side, U] of [['west', west, WEST], ['south', south, SOUTH]]) for (const u of U) for (const [k, y] of [[1, FIRST], [2, SECOND]]) { windowIs((L, e, h) => side(L, u + e, h), y, half[`${name} ${k} ${u}`] ?? 0, `${name}, floor ${k}, ${u}`); const h = side(FAR, u, y[0] + 0.9); assert.ok(dark(h.tone), `far, ${name}, floor ${k}, ${u}: ${say(h)}`); }
  // windows measured by the laser: over the yard its rays went through the panes at these places, on both floors
  for (const w of [2.8, 6.5, 21.65, 25.3, 9.95, 12.45, 15.25, 17.75]) for (const y of [462.9, 466.2]) { const h = east(NEAR, w + 0.27, y); assert.ok(h.d < 0.05 && dark(h.tone), `yard, window at ${w}, ${y}: ${say(h)}`); assert.ok(east(NEAR, w + 0.75, y).d > -0.02, `yard, width of the window at ${w}`); assert.ok(dark(east(FAR, w, y).tone), `far, yard, window at ${w}, ${y}`); }
  // (stairs: a small window under the eaves, a tall one of brown wood under it)
  { const a = west(NEAR, 16.8, 467.2), b = west(NEAR, 16.8, 465.4), c = west(NEAR, 16.56, 466.4), d = west(NEAR, 16.56, 465); assert.ok(a.part === 'glass' || dark(a.tone), `small window of the stairs: ${say(a)}`); assert.equal(b.part, 'glass', `tall window: ${say(b)}`); assert.ok(cream(c.tone), `wall between them: ${say(c)}`); assert.ok(d.part === 'paint' && d.tone[0] > 1.6 * d.tone[2] && Math.max(...d.tone) < 0.3, `its frame is of brown wood: ${say(d)}`); }
  // base to the square: four wide windows under rolled turquoise awnings, 0.7 m deep in the wall (its right side fills 0.65 m of the photograph laid flat, 0.83 m for every metre of depth); between them shallow niches, no black slots
  for (const u of [2.41, 5.18, 8.03, 10.83]) { const h = south(NEAR, u + 0.4, 459.3); assert.ok(h.part === 'glass' && h.d < -0.6 && h.d > -0.8, `window of the base at ${u}: ${say(h)}`); const b = south(NEAR, u + 0.4, 460.36); assert.ok(b.tone[2] > 1.7 * b.tone[0] && b.tone[1] > 0.7 * b.tone[2] && b.d < -0.2, `turquoise awning over it: ${say(b)}`); for (const e of [-0.78, 0.78]) assert.ok(south(NEAR, u + e, 459.3).d < -0.1, `its width at ${u}`); }
  for (const u of [3.93, 6.78, 9.65]) { const [a, b] = [460.5, 461.05].map((y) => south(NEAR, u, y)); near(a.d, b.d, 0.03, `niche at ${u}`); assert.ok(a.tone[1] > 0.8 * b.tone[1] && a.tone[1] < 1.1 * b.tone[1], `niche at ${u}: ${say(a)}, wall ${say(b)}`); }
  // a framed panel under every window of the second floor
  for (const [side, U] of [[west, WEST], [south, SOUTH], [east, YARD], [avenue, AVENUE]]) for (const u of U) { const m = side(NEAR, u, 464.8), P = [[0, 464.97], [0, 464.63], [-0.575, 464.8], [0.575, 464.8]].map(([e, y]) => side(NEAR, u + e, y)); for (const p of P) assert.ok(Math.abs(p.tone[1] / m.tone[1] - 1) > 0.08 && Math.abs(p.d - m.d) < 0.02, `no frame of the panel at ${u}: ${say(p)}, inside ${say(m)}`); }
});

// The bell-cast mansard: medians of the laser between the dormers, [m before the wall, height] of its flat foot and of its steep upper part, on every side of the house; along the avenue all of it lies 0.16 m farther in, and the newer end has a straighter foot
const CURVES = [
  ['west', west, [4.6, 8.2, 11.6, 14.9, 18.3], [[1.06, 468.03], [0.9, 468.2], [0.68, 468.4], [0.52, 468.62]], [[0.21, 469.2], [0.08, 469.6], [0.02, 470], [-0.1, 470.8], [-0.14, 471.15]]],
  ['south', south, [4.8, 8.5], [[1, 468.03], [0.8, 468.2], [0.61, 468.4], [0.47, 468.62]], [[0.12, 469.2], [-0.02, 470.4]]],
  ['yard', east, [4.7, 8, 20, 23.5, 27], [[1.02, 468.03], [0.81, 468.2], [0.57, 468.4], [0.4, 468.62]], [[0.13, 469.2], [-0.02, 469.6], [-0.06, 470], [-0.21, 470.8]]],
  ['avenue', avenue, [16.8, 20.2, 23.5], [[0.89, 468.03], [0.69, 468.2], [0.44, 468.4], [0.29, 468.62]], [[-0.04, 469.2], [-0.18, 469.6], [-0.23, 470.4], [-0.27, 471.15]]],
  ['newer end, avenue', avenue, [2.2, 5.3], [[0.84, 468.03], [0.55, 468.2], [0.24, 468.4]], []],
  ['newer end, west', garden, [2, 8.6], [[0.93, 468.03], [0.66, 468.2], [0.42, 468.4], [0.2, 468.62]], [[0.06, 469.2], [0.05, 470], [-0.01, 470.8]]],
  ['newer end, south', court, [2.5, 5.5, 9.3], [[0.7, 468.03], [0.46, 468.2], [0.13, 468.4]], []],
];
/** height of the uppermost surface d m before a wall at s */
const over = (side, L, s, d, top = 468.95) => { let y = -1; for (let h = top; h > 467.6; h -= 0.01) { const r = side(L, s, h, 5); if (r.d >= d) { y = h; break; } } return y; };
test('ruchonnet15: a tiled mansard curved like a bell round both wings, eaves 1.4 m before the walls; one sheet roof on top', () => {
  for (const [lod, L] of LODS) {
    for (const [name, side, U, foot, steep] of CURVES) for (const u of U) { for (const [d, y] of foot) near(over(side, L, u, d), y, lod === 'near' ? 0.09 : 0.2, `${lod}, ${name}, tiles ${d} m before the wall at ${u}`); for (const [d, y] of steep) { const h = side(L, u, y); assert.ok(tile(h), `${lod}, ${name} at ${u}, ${y}: ${say(h)}`); near(h.d, d, lod === 'near' ? 0.08 : 0.2, `${lod}, ${name}, m before the wall at ${u}, ${y}`); } }
    // the sheet on top: ridges over the middle of each wing, a flat top on the newer end; medians of the laser
    for (const [u, w, y] of [[6.65, 16, 472.56], [6.65, 21.6, 472.57], [6.65, 4.8, 472.24], [2.2, 10.5, 471.84], [4.6, 21, 472.26], [10, 5.5, 472.01], [10.6, 21, 471.92], [6.5, 0.8, 471.61], [9.3, 13.9, 472.51], [12.1, 13.75, 472.55], [10.7, 15.2, 471.94], [11.4, 14.75, 472.15]]) near(S.down(L, u, -w), y, 0.12, `${lod}, upper roof at ${u}, ${w}`);
    for (const [u, c, y] of [[15, 1, 471.7], [15, 4.3, 472.55], [15, 6.2, 472.1], [12, 7.4, 471.79], [22.2, 5.4, 472.01], [8.2, 1.8, 471.86], [7.6, 4.6, 472.58], [7.6, 6.2, 472.57], [8, 8.6, 471.94], [5, 5.4, 472.27], [3, 5.4, 471.74]]) near(N.down(L, u, c), y, 0.12, `${lod}, upper roof of the avenue's wing at ${u}, ${c}`);
    assert.ok(S.down(L, -1.6, -4.5) < 467.5 && S.down(L, 4.8, 1.75) < 467.5, `${lod}: the eaves are too wide`);
  }
  // under the eaves a pale soffit, before them a white board with the gutter
  for (const w of [4.5, 11.5]) { near(S.up(NEAR, -0.8, -w, 466), 467.69, 0.06, `soffit at ${w}`); const h = west(NEAR, w, 467.79); near(h.d, 1.4, 0.06, `board of the eaves at ${w}`); assert.ok(Math.min(...h.tone) > 0.36, `white board: ${say(h)}`); }
  assert.ok(tile(west(NEAR, 4.5, 469.9)) && tile(south(NEAR, 8.5, 469.9)), 'the mansard has tiles');
});

/** A dormer with a round head: its pale front 0.12 m before the wall from the foot at 468.62 to the crown at 471.33, the head broader than its body, the tiles cut out beside it, window and guard in it. */
function dormerIs(side, what, flare, high, closed = false) {
  for (const [e, y] of [[-0.75, 468.9], [0.75, 468.9], [-0.75, 470.2], [0.75, 470.2], [0, 471.05], [0.55, 470.95], [0.97, 470.62], [-0.97, 470.62]]) { const h = side(NEAR, e, y); near(h.d, 0.13, 0.05, `${what}: front at ${e}, ${y}`); assert.ok(cream(h.tone), `${what}: front ${say(h)}`); }
  for (const e of [-1.0, 1.0]) { const h = side(NEAR, e, 469); assert.ok(h.d < 0.16, `${what}: the tiles are not cut out beside its foot, ${say(h)}`); assert.ok(side(NEAR, e, 470.3).d < 0.1, `${what}: the body is narrower than the head`); const t = side(NEAR, e * 1.25, 469); assert.ok(tile(t), `${what}: tiles farther beside it, ${say(t)}`); near(t.d, flare, 0.1, `${what}: curve of the tiles beside it`); }
  // (the tiles go up to the round head and over it: no hole in the corners)
  for (const [e, y] of [[-1.0, 471.2], [1.0, 471.2], [-0.85, 471.3], [0.85, 471.3], [-0.95, 471.05], [0.95, 471.05], [0, 471.46]]) { const t = side(NEAR, e, y); assert.ok(tile(t), `${what}: no tiles beside its head at ${e}, ${y}, ${say(t)}`); near(t.d, high + (471.2 - y) * 0.2, 0.06, `${what}: tiles beside its head at ${e}, ${y}`); }
  // (under it an apron of sheet, flatter than the tiles beside it: medians of the laser before the dormers)
  for (const [d, y] of [[0.25, 468.36], [0.45, 468.27], [0.65, 468.2], [0.85, 468.1]]) near(over(side, NEAR, 0.1, d, 468.6), y, 0.12, `${what}: apron ${d} m before the wall`); assert.ok(!tile(side(NEAR, 0.1, 468.25)), `${what}: apron ${say(side(NEAR, 0.1, 468.25))}`); assert.ok(side(NEAR, 0, 471.45).d < 0.12, `${what}: it is too high`);
  const h = side(NEAR.filter((t) => t.part !== 'paint' || t.col[1] > 0.45), 0.25, 469.6); if (closed) assert.ok(green(side(NEAR, 0.25, 469.6).tone), `${what}: no green blind, ${say(side(NEAR, 0.25, 469.6))}`); else assert.ok(h.part === 'glass' && h.d < 0, `${what}: no window, ${say(h)}`);
  { const b = side(NEAR, 0, 470.6); assert.ok(b.tone[1] > 0.2 && b.tone[1] < 0.42 && b.tone[2] > 1.1 * b.tone[0] && b.d < 0.09, `${what}: pale blue-green board under the arch, ${say(b)}`); } assert.ok(side(NEAR, 0.56, 469.6).d > 0.08 && side(NEAR, 0.44, 469.6).d < 0.05, `${what}: width of its window`);
}
test('ruchonnet15: dormers with round heads over the windows, set into the curve of the tiles', () => {
  for (const [w, shut] of [[2.63, true], [6.47], [9.88], [13.23, true], [16.56], [19.95]]) dormerIs((L, e, y) => west(L, w + e, y, 2), `west dormer at ${w}`, 0.3, -0.18, shut);
  for (const [u, shut] of [[2.98, true], [6.68, true], [10.38]]) dormerIs((L, e, y) => south(L, u + e, y), `south dormer at ${u}`, 0.2, -0.17, shut);
  for (const [w, shut] of [[2.8], [6.5, true], [21.65], [25.3]]) dormerIs((L, e, y) => east(L, w + e, y), `dormer over the yard at ${w}`, 0.2, -0.24, shut);
  for (const [u, shut] of [[15], [18.5, true], [22]]) dormerIs((L, e, y) => avenue(L, u + e, y), `dormer over the avenue at ${u}`, 0.06, -0.32, shut);
  for (const [name, side, U] of [['west', west, [2.63, 6.47, 9.88, 13.23, 16.56, 19.95]], ['south', south, SOUTH], ['yard', east, YARD], ['avenue', avenue, AVENUE]]) for (const u of U) { const h = side(FAR, u, 469.6); assert.ok(dark(h.tone) && h.d > 0.05, `far, ${name}, window of the dormer at ${u}: ${say(h)}`); assert.ok(cream(side(FAR, u + 0.72, 469.8).tone), `far, ${name}, front of the dormer at ${u}`); }
  // a roof window in the west slope, a dormer with a round head in the corner between the wings
  { const h = west(NEAR, 21.95, 469.95, 2); assert.ok(h.part === 'glass' && h.d > 0, `roof window: ${say(h)}`); } { const h = N.meet(NEAR, [[10.2, 8.9], [12.6, 8.9]], 1.2 + 0.75, 469.9, 1.6); near(h.d, 0.13, 0.05, 'dormer in the corner between the wings'); }
});

test('ruchonnet15: the sides of the dormers are of grey sheet, lighter than the tiles; a strip of the rolled-up blind shows under the board in their arch', () => {
  // (both photographs: sheet under the windows half as bright again as the tiles, beside them about twice as bright, grey)
  const t = west(NEAR, 4.5, 469.9).tone[1], sheet = (h, d, lo, hi, what) => { near(h.d, d, 0.07, what); const k = h.tone[1] / t; assert.ok(h.part === 'stone' && h.pat !== TILES && k > lo && k < hi && Math.max(...h.tone) < 1.45 * Math.min(...h.tone), `${what}: ${say(h)}, ${k.toFixed(2)} times the tiles`); };
  for (const w of [2.63, 6.47, 9.88, 13.23]) {
    for (const e of [-1, 1]) { sheet(S.along(NEAR, [-0.07, -(w + 1.9 * e)], 470.2, [0, e]), 0.92, 1.7, 3, `side of the dormer at ${w}, ${e}`); sheet(S.along(NEAR, [-0.35, -w], 468.6, [0, e]), 1.075, 1.7, 3, `side of the tiles cut out beside its foot at ${w}, ${e}`); }
    for (const e of [-0.6, 0.1, 0.6]) sheet(west(NEAR, w + e, 468.25), 0.6, 1.25, 2.1, `sheet under its front at ${w}, ${e}`);
  }
  for (const w of [6.47, 9.88, 16.56, 19.95]) for (const e of [-0.3, 0.2]) { const a = west(NEAR, w + e, 470.39, 2), b = west(NEAR.filter((q) => q.part !== 'paint'), w + e, 470.25, 2); assert.ok(green(a.tone) && a.d < 0.08, `rolled-up blind of the dormer at ${w}: ${say(a)}`); assert.ok(b.part === 'glass', `the blind is up at ${w}: ${say(b)}`); }
});

test('ruchonnet15: round tiles in a row cover the corners of the mansard; boards under the eaves', () => {
  // (places of the corner: south-west, where the curves of both sides meet at that height; seen at half a right angle)
  for (const [y, u, c] of [[470.1, 0, -0.23], [470.9, 0.12, -0.32], [471.3, 0.2, -0.41]]) { const h = S.along(NEAR, [u - 3, c + 3], y, [Math.SQRT1_2, -Math.SQRT1_2]), out = 3 * Math.SQRT2 - h.d; assert.ok(out > 0.05 && out < 0.2, `south-west corner at ${y}: ${out.toFixed(2)} m before the edge`); assert.ok(h.tone[0] > 1.15 * h.tone[2] && h.tone[0] < 0.1, `round tile at ${y}: ${say(h)}`); }
  { const O = []; for (let y = 469.9; y < 471.3; y += 0.02) O.push(3 * Math.SQRT2 - S.along(NEAR, [-3, 2.77], y, [Math.SQRT1_2, -Math.SQRT1_2]).d); let steps = 0; for (let i = 1; i < O.length; i++) if (Math.abs(O[i] - O[i - 1]) > 0.012) steps++; assert.ok(steps > 2 && steps < 12, `the round tiles lie one over the other: ${steps} steps`); }
  for (const w of [4.5, 11.5]) { let lines = 0, was = false; for (let d = 0.1; d < 1.36; d += 0.01) { const [x, z] = S.at(-d, -w), h = look(NEAR, [x, 466.5, z], [0, 1, 0], 3), dk = h.tone[1] < 0.35 * 0.9; if (dk && !was) lines++; was = dk; } assert.ok(lines >= 4 && lines <= 6, `joints between the boards of the soffit at ${w}: ${lines}`); }
});

test('ruchonnet15: over the yard a middle part without eaves up to 472.1, a low gable on it, four windows on every floor', () => {
  for (const [lod, L] of LODS) {
    for (const w of [9, 10.6, 18.4, 19.2]) { near(S.down(L, WIDE - 0.1, -w), 472.1, 0.07, `${lod}, top of the middle part at ${w}`); assert.ok(S.down(L, WIDE + 0.75, -w, 471) < 462, `${lod}: eaves before the middle part at ${w}`); }
    near(S.down(L, WIDE + 0.3, -13.85), 472.8, 0.08, `${lod}, the gable`); near(S.down(L, WIDE + 0.3, -12.75), 472.38, 0.1, `${lod}, its slope`); near(S.down(L, WIDE + 0.3, -14.95), 472.38, 0.1, `${lod}, its other slope`); near(S.down(L, WIDE - 1, -13.85), 472.55, 0.1, `${lod}: its roof runs back to the ridge`);
    for (const w of [9.95, 12.45, 15.25, 17.75]) assert.ok(dark(east(L, w + (lod === 'near' ? 0.25 : 0), 469.9).tone), `${lod}, attic window at ${w}: ${say(east(L, w + 0.25, 469.9))}`);
    for (const w of [9, 11.2, 13.85, 16.5]) near(east(L, w, 466).d, 0.15, 0.08, `${lod}, the middle part stands before the walls beside it, ${w}`);
  }
  near(S.down(NEAR, WIDE + 1, -7.9, 471), 468.05, 0.08, 'the eaves end beside it'); near(S.down(NEAR, WIDE + 1, -20.1, 471), 468.05, 0.08, 'and begin again');
  for (const w of [9.6, 12.4, 17.75]) near(east(NEAR, w, 464.28).d, 0.32, 0.06, `hood over the window at ${w}`); for (const w of [9.2, 18.6]) { near(east(NEAR, w, 471.6).d, 0.45, 0.12, `cornice at ${w}`); near(east(NEAR, w, 467.9).d, 0.33, 0.08, `band at the height of the eaves, ${w}`); }
  // under the terrace: windows of the cellar over the sunken yard
  for (const w of [2.6, 6.5, 11.3]) assert.ok(east(NEAR, w + 0.25, 454).d < 0, `cellar window at ${w}`);
});

test('ruchonnet15: along the avenue shops, eaves, dormers and a bay with a balcony', () => {
  for (const [lod, L] of LODS) {
    near(N.down(L, 11.5, -0.6, 466), 464.65, 0.06, `${lod}, floor of the balcony`); assert.ok(N.down(L, 9.6, -0.6, 466) < 460 && N.down(L, 13.3, -0.6, 466) < 460 && N.down(L, 11.5, -1.2, 466) < 460, `${lod}, size of the balcony`);
    near(N.down(L, 9.6, 0.05), 471.9, 0.07, `${lod}, top of the bay`); near(N.down(L, 11.4, 0.05), 472.2, 0.07, `${lod}, its raised middle`); for (const u of [10.2, 12.4]) for (const d of [0.4, 0.75, 1.1]) near(N.down(L, u, -d, 471), 467.97, 0.05, `${lod}: the eaves run on before the bay, flat, ${u}, ${d}`);
    for (const [u, d, y] of [[10.78, 0.56, 468.93], [10.98, 0.71, 468.89], [11.15, 0.89, 468.95], [11.17, 1.02, 468.89], [11.18, 0.42, 468.66], [11.33, 0.87, 468.96], [11.41, 0.5, 468.75], [11.62, 0.81, 468.97]]) near(N.down(L, u, -d, 471), y, 0.08, `${lod}: a block with a level top in the middle of these eaves, ${u}, ${d}`);
    for (const u of AVENUE) for (const y of [462.9, 466.1]) assert.ok(dark(avenue(L, u + (lod === 'near' ? 0.27 : 0), y).tone), `${lod}, window at ${u}, ${y}: ${say(avenue(L, u + 0.27, y))}`);
    // places where the laser went through a shop window, a hand's breadth over its sill
    for (const [u, y] of [[2.9, 458.75], [4.5, 458.75], [6.8, 458.4], [8, 458.4], [11.6, 458.4], [12.6, 458.9], [15.5, 458.4], [16.8, 458.4], [21.6, 457.95], [23.2, 457.95]]) { const h = avenue(L, u, y); assert.ok(dark(h.tone) && h.d < 0.06, `${lod}, shop window at ${u}: ${say(h)}`); }
  }
  for (const u of [10.3, 11.5, 12.7]) { const h = avenue(NEAR, u, 465.51); near(h.d, 1.02, 0.08, `rail of the balcony at ${u}`); }
  for (const u of [9.85, 12.75]) { const h = avenue(NEAR, u, 469.8); near(h.d, 0.1, 0.05, `the bay goes on up through the mansard, ${u}`); } for (const [y, d] of [[468.6, 0.8], [469.1, 0.65], [469.9, 0.45]]) for (const u of [9.4, 13.3]) near(avenue(NEAR, u, y).d, d, 0.1, `scroll beside its window at ${u}, ${y}`);
});

test('ruchonnet15: the newer end is plain and pale, with flat dormers, one of them a door to a small balcony; it ends in a sheet-clad gable over the corner between the wings', () => {
  for (const [lod, L] of LODS) {
    for (const u of [2.4, 5.6, 9]) for (const y of [462.9, 466.2]) { const h = court(L, u, y); near(h.d, 0, 0.05, `${lod}, wall at ${u}, ${y}`); assert.ok(cream(h.tone), `${lod}, wall at ${u}: ${say(h)}`); }
    for (const [u, y] of [[4, 466.2], [6.6, 466.2], [7.6, 466.2]]) assert.ok(court(L, u + 0.13, y).tone[2] < 0.12, `${lod}, window at ${u}: ${say(court(L, u + 0.13, y))}`);
    { const h = court(L, 4.35, 469.2); assert.ok(h.d < 0.2 && h.tone[2] < 0.12, `${lod}, flat dormer: ${say(h)}`); } { const h = N.along(L, [11.6, 10.6], 470.2, [-1, 0]); near(h.d, 1.4, 0.08, `${lod}: the end of the mansard over the corner`); assert.ok(!tile(h), `${lod}: it is clad in sheet, ${say(h)}`); }
  }
  // flat dormers: their fronts lie in the wall; a level roof with a deep edge, behind it sheet that rises to the upper edge of the mansard (laser; to the avenue one roof over both windows)
  near(court(NEAR, 4.1, 470.5).d, 0.02, 0.04, 'frame of the flat dormer'); near(court(NEAR, 4.1, 470.7).d, 0.1, 0.04, 'edge of its roof'); near(garden(NEAR, 5.35, 470.7).d, 0.26, 0.04, 'edge of the roof to the garden'); near(avenue(NEAR, 5.3, 470.7).d, 0.29, 0.04, 'to the avenue it runs on between the windows');
  for (const [u, c] of [[4.1, 10.92], [7.2, 10.92], [5.4, -0.15], [1.55, 5.4]]) near(N.down(NEAR, u, c, 471.8), 470.8, 0.04, `level roof of the dormer at ${u}, ${c}`); for (const [u, c, y] of [[4.1, 10.65, 471.05], [7.2, 10.65, 471.05], [4.1, 10.45, 471.38]]) near(N.down(NEAR, u, c, 471.8), y, 0.12, `the sheet behind it at ${u}, ${c}`);
  // a balcony in the slope: floor just over the gutter, solid sides, glass between two posts in front, over it the awning
  near(N.down(NEAR, 7.2, 11.7, 469.2), 467.93, 0.04, 'floor of the small balcony'); for (const u of [5.89, 8.46]) { near(N.down(NEAR, u, 11.4, 469.6), 468.95, 0.05, `top of its side at ${u}`); assert.ok(cream(N.along(NEAR, [u < 7 ? 5 : 9.4, 11.5], 468.6, [u < 7 ? 1 : -1, 0]).tone), `its side at ${u}`); } { const h = court(NEAR, 5.97, 468.5); near(h.d, 1.18, 0.05, 'its left post'); assert.ok(cream(h.tone), `its left post: ${say(h)}`); } near(court(NEAR, 7.2, 468.87).d, 1.15, 0.06, 'rail over the glass'); assert.ok(court(NEAR.filter((t) => t.part !== 'pane'), 6.7, 468.5).d < 0.1, 'its front is not of glass');
  { const h = court(NEAR, 7.2, 469.95); assert.ok(h.d > 0.5 && h.d < 0.75 && h.tone[0] > 0.4 && h.tone[0] / h.tone[2] > 1.4, `awning: ${say(h)}`); near(court(NEAR, 7.2, 469.66).d, 0.9, 0.05, 'its front edge'); }
  { const h = N.meet(NEAR, [[10.2, 8.9], [12.6, 8.9]], 1.2 + 0.27, 466.2, 3); assert.ok(h.part === 'glass' && h.d < -0.1, `window in the corner between the wings: ${say(h)}`); near(N.meet(NEAR, [[10.2, 8.9], [12.6, 8.9]], 0.3, 464.8, 3).d, 0, 0.05, 'the wall there lies two metres back'); }
  for (const c of [2, 9]) { const h = garden(NEAR, c, 466); near(h.d, 0, 0.05, `west end at ${c}`); assert.ok(cream(h.tone), `west end: ${say(h)}`); }
});

test('ruchonnet15: chimneys of brick on pale stacks, each under a steep little roof of tiles, stand where the laser has them', () => {
  for (const [lod, L] of LODS) for (const [u, c, y, beside = 1.3] of [[6.27, -8, 474.4], [4.2, -8.35, 474.02], [1.12, -7.56, 473.47], [1.22, -5.2, 473.56], [6.32, -11.5, 474.42], [1.7, -14.8, 473.75], [1.6, -18.36, 473.76], [1, -20.96, 473.64], [6.25, -19.2, 474.62], [6.25, -23.2, 474.62], [9.1, -16.91, 474.3, 1.7], [12.12, -4.9, 473.67]]) { near(S.down(L, u, c), y, 0.12, `${lod}, chimney at ${u}, ${c}`); assert.ok(S.down(L, u - beside, c) < 472.9, `${lod}: nothing beside the chimney at ${u}, ${c}`); }
  for (const [lod, L] of LODS) for (const [u, c, y] of [[17.65, 1.3, 473.69], [9.2, 1.8, 474.16]]) near(N.down(L, u, c), y, 0.12, `${lod}, chimney of the avenue's wing at ${u}, ${c}`);
  { const at = (y) => S.along(NEAR, [3, -19.05], y, [1, 0]), [g, h, r] = [473, 473.4, 474.3].map(at); assert.ok(cream(g.tone) || stone(g.tone), `its stack is rendered: ${say(g)}`); assert.ok(h.tone[0] > 1.4 * h.tone[1] && h.tone[0] > 1.4 * h.tone[2] && h.tone[1] > 1.1 * west(NEAR, 4.5, 469.9).tone[1], `its head is of red brick, lighter than the tiles: ${say(h)}`); assert.ok(pan(r) && r.d > h.d + 0.1, `its roof is steep and of tiles: ${say(r)}`); near(S.down(NEAR, 6.6, -19.2), 474.05, 0.12, 'slope of that roof'); }
  // one is rendered all over, grey as in April 2026; a small one on the flat top of the newer end has a thin cover and openings between pale posts
  for (const y of [472.7, 473.05]) { const h = S.along(NEAR, [10.6, -4.9], y, [1, 0]); assert.ok(h.d < 1.4 && Math.max(...h.tone) / Math.min(...h.tone) < 1.5, `grey chimney at ${y}: ${say(h)}`); } assert.ok(!pan({ part: look(NEAR, [...S.at(12.3, -4.9).slice(0, 1), 475, S.at(12.3, -4.9)[1]], [0, -1, 0], 5).part }), 'its cover is of render');
  for (const [lod, L] of LODS) { near(N.down(L, 8.7, 5.8), 473.45, 0.08, `${lod}, small chimney on the flat top`); assert.ok(N.down(L, 8.7, 6.7) < 472.8 && N.down(L, 7.9, 5.8) < 472.8 && N.down(L, 8.7, 4.9) < 472.8, `${lod}: size of that chimney`); } { const T = []; for (let c = 5.4; c < 6.26; c += 0.05) T.push(N.along(NEAR, [7.3, c], 473.2, [1, 0]).tone[1]); assert.ok(T.filter((g) => g < 0.1).length > 4 && T.filter((g) => g > 0.25).length > 4, `its openings: ${T.map((g) => g.toFixed(2))}`); }
  // no brick where the aerial photograph shows a dish on a pole and a few vents
  for (const [L, u, c] of [[N, 8.5, 4.6], [N, 9.3, 5.9], [S, 11.8, -16.9]]) assert.ok(L.down(FAR, u, c) < 472.95, `a chimney that is none at ${u}, ${c}`);
});

test('ruchonnet15: between the wings a low annex with a flat roof and bands of windows', () => {
  const front = (L, s, y, from) => S.meet(L, [[-15.79, -0.36], [0, -0.17]], s, y, from), side = (L, s, y, from) => S.meet(L, [[-12.4, -17.15], [-15.79, -0.36]], 17.13 - s, y, from);
  for (const [lod, L] of LODS) {
    for (const [u, c] of [[-14, -2], [-9, -8], [-6, -14], [-12.6, -16.9], [-6, -16.3]]) near(S.down(L, u, c), 461.37, 0.05, `${lod}, flat roof at ${u}, ${c}`); near(S.down(L, -2.4, -7), 461.43, 0.05, `${lod}, the strip beside the house`); assert.ok(S.down(L, -2.4, 0.05, 462) < 459, `${lod}: that strip ends at the wall`); near(front(L, 5, 461.3).d, 0.28, 0.06, `${lod}, edge of the roof to the south`); near(side(L, 8, 461.3).d, 0.42, 0.06, `${lod}, and to the west`);
    for (const s of [1.3, 2.85, 4.25, 5.85, 7.25, 8.75]) assert.ok(front(L.filter((t) => t.part !== 'bars'), s, 459.1).tone[1] < 0.2, `${lod}, band of windows to the south at ${s}: ${say(front(L, s, 459.1))}`); for (const s of [2.65, 5.55, 8.45, 11.35, 14.25]) assert.ok(side(L.filter((t) => t.part !== 'bars'), s, 459.1).tone[1] < 0.2, `${lod}, to the west at ${s}: ${say(side(L, s, 459.1))}`);
    for (const s of [0.4, 10.4]) assert.ok(cream(front(L, s, 459.5).tone), `${lod}, wall beside the band at ${s}: ${say(front(L, s, 459.5))}`);
  }
  // thin roof: a light edge, under it the soffit slants back to the wall
  near(front(NEAR, 5, 461.36).d, 0.3, 0.05, 'edge of the roof'); for (const [y, d] of [[461.25, 0.24], [461.12, 0.06]]) near(front(NEAR, 5, y).d, d, 0.06, `its soffit at ${y}`); assert.ok(front(NEAR, 5, 461.36).tone[1] > 1.2 * front(NEAR, 5, 461.2).tone[1], 'the edge is lighter than the soffit');
  // the blinds as in April 2026, when the annex had been done up (in 2019 they were pale and open): let down and closed before all panes but the last ones to the west, slats 8.5 cm high, dark grey like the boxes over them
  const shut = (h, what) => assert.ok(h.part === 'stone' && h.pat === LOUVRE && h.tone[1] > 0.04 && h.tone[1] < 0.12 && h.d < 0 && h.d > -0.12, `${what}: ${say(h)}`);
  for (const y of [458.6, 459.5, 460.4]) { for (const s of [1.3, 2.9, 4.6, 5.9, 7.4, 8.8]) shut(front(NEAR, s, y), `blind of the band to the south at ${s}, ${y}`); for (const s of [3.875, 5.325, 8.2, 11.1, 13.9]) shut(side(NEAR, s, y), `blind to the west at ${s}, ${y}`); }
  for (const s of [2, 2.8]) for (const y of [459.2, 460.2]) { const h = side(NEAR, s, y); assert.ok(h.part === 'glass' && h.d < -0.1, `open window beside the corner at ${s}, ${y}: ${say(h)}`); } { const a = side(NEAR, 1.74, 459.2), b = side(NEAR, 2.3, 459.2); assert.ok(Math.min(...a.tone) > 0.25 && a.d > -0.05, `pale post beside it: ${say(a)}`); assert.ok(b.part === 'paint' && b.d < -0.08 && Math.max(...b.tone) < 0.12, `its dark frame: ${say(b)}`); }
  for (const s of [3, 8, 13]) { const h = side(NEAR, s, 460.7); assert.ok(h.d > 0.05 && h.d < 0.14 && h.tone[1] < 0.12, `dark box of the blinds to the west at ${s}: ${say(h)}`); near(side(NEAR, s, 460.86).d, h.d, 0.02, `height of that box at ${s}`); }
  // a second window of three leaves, 2.75 m wide, with a box of its own
  { const g = NEAR.filter((t) => t.part !== 'bars'); for (const s of [12.8, 13.55, 14.4]) assert.ok(front(g, s, 459.1).part === 'glass', `second window at ${s}: ${say(front(g, s, 459.1))}`); for (const s of [12.45, 13.15, 13.98, 14.8]) assert.ok(Math.min(...front(g, s, 459).tone) > 0.3, `its post at ${s}: ${say(front(g, s, 459))}`); for (const s of [12.4, 15]) { const h = front(NEAR, s, 460.42); assert.ok(h.d > 0.02 && h.tone[2] > h.tone[0], `its box at ${s}: ${say(h)}`); } for (const s of [12.8, 13.55, 14.4]) shut(front(NEAR, s, 459.9), `its blind, half down, at ${s}`); assert.ok(cream(front(NEAR, 11.6, 459.5).tone) && cream(front(NEAR, 15.5, 459.5).tone), 'wall beside it'); }
  near(S.down(NEAR, -2.4, -3), 461.57, 0.04, 'raised panes in that strip'); for (const s of [2, 4.5, 8]) { const h = front(NEAR, s, 460.65); assert.ok(h.d > 0.03 && h.tone[1] < 0.12, `dark box of the blinds at ${s}: ${say(h)}`); near(front(NEAR, s, 457.25).d, 0.12, 0.04, `ledge at ${s}`); } for (const s of [2.3, 3.82, 5.4, 6.78, 8.27]) for (const e of [-0.1, 0.1]) { const h = front(NEAR.filter((t) => t.part !== 'bars'), s + e, 459.4); assert.ok(Math.min(...h.tone) > 0.27 && Math.max(...h.tone) < 0.45, `double post at ${s}: ${say(h)}`); }
});

test('ruchonnet15: the two low houses before it reach its walls with their roof terraces', () => {
  const B = new Builder(); buildVaults(B, { lod: 'near' }); const L = Object.entries(B.parts).flatMap(([part, { pos: P, col: C }]) => Array.from({ length: P.length / 9 }, (_, i) => Object.assign(P.slice(9 * i, 9 * i + 9), { part, col: C.slice(9 * i, 9 * i + 3) })));
  for (const u of [1.5, 7.5, 11]) { near(S.down(L, u, 0.12 + 0.0281 * u - 0.22, 458.2), 457.47, 0.06, `terrace at the foot of the house, ${u}`); const h = south(L, u, 457.7, 1.2); assert.ok(!(h.d > 0.02), `something stands ${h.d.toFixed(2)} m before the wall at ${u}: ${say(h)}`); } near(S.down(L, -2.5, 0.1, 458.2), 457.47, 0.06, 'terrace at the foot of the annex');
});

test('ruchonnet15: from inside the house daylight shows nowhere: no slit between tiles and dormers, walls and roofs, near and from far off', () => {
  const closed = (what, h) => assert.ok(Number.isFinite(h.d), `a slit ${what}`), SKIN = LODS.map(([lod, L]) => [lod, L.filter((t) => t.part !== 'pane')]);
  for (const [lod, L] of SKIN) {
    // on either side of the flat dormers of the newer end, and where the sheet of their roofs ends on the tiles
    for (const y of [469.1, 469.7, 470.3]) for (const e of [-1, 1]) {
      for (const [u, half] of [[3.5, 0.8], [7.05, 1.05]]) closed(`beside the dormer at ${u} to the avenue, ${lod}, ${y}`, N.along(L, [u + e * (half + 0.015), 1.2], y, [0, -1], 3));
      for (const [u, half] of [[4.1, 0.81], [7.2, 1.07]]) closed(`beside the dormer at ${u} to the south, ${lod}, ${y}`, N.along(L, [u + e * (half + 0.015), 9.4], y, [0, 1], 3));
      closed(`beside the dormer to the west, ${lod}, ${y}`, N.along(L, [3.2, 5.35 + e * 0.865], y, [-1, 0], 3));
    }
    for (const y of [470.9, 471.1, 471.3, 471.4]) for (const [p, e] of [[2.78, -1], [8.25, 1]]) closed(`beside the roof of the dormers to the avenue at ${p}, ${lod}, ${y}`, N.along(L, [p + e * 0.35, 0.5], y, [-e * 0.35, -0.3], 2));
    for (const y of [470.9, 471.1, 471.3, 471.4]) for (const [p, e] of [[3.15, -1], [5.05, 1], [5.99, -1], [8.43, 1]]) closed(`beside the roof of the dormers to the south at ${p}, ${lod}, ${y}`, N.along(L, [p + e * 0.35, 10.27], y, [-e * 0.35, 0.3], 2));
    // the strip of sheet from the upper edge of the tiles to the upper roof, all round
    for (const [what, y] of [['west', S.down(L, 0.37, -4.5)], ['west', S.down(L, 0.37, -12)], ['south', S.down(L, 5, -0.44)], ['yard', S.down(L, WIDE - 0.4, -4.5)], ['avenue', N.down(L, 16.7, 0.52)], ['west end', N.down(L, 1.98, 3)], ['south side of the end', N.down(L, 5.5, 10.35)]]) near(y, 471.55, 0.07, `${lod}, strip over the tiles, ${what}`);
    near(N.along(L, [10.6, 4.7], 472.565, [-1, 0], 3).d, 0.4, 0.05, `${lod}: end wall of the newer roof under its flat top`);
    // annex: its south wall runs 5 cm before the corner of the house; roof and edge
    for (const y of [458.2, 459.5, 460.9]) closed(`between the annex and the corner of the house, ${lod}, ${y}`, S.along(L, [-2, -1.195], y, [2, 1], 4)); for (const u of [-0.5, -1.5, -2.5]) near(S.down(L, u, -0.17 + 0.012 * u - 0.005, 466), 461.42, 0.06, `${lod}: roof of the annex at its south wall, ${u}`);
    // the bay over the avenue stands before the base: one sees its underside
    for (const u of [9.6, 11.4, 13.2]) near(N.up(L, u, -0.07, 461.17), 461.23, 0.03, `${lod}: underside of the bay at ${u}`);
    // and all round from four rooms
    const out = []; for (const [F, u, c, y] of [[S, 6.5, -4, 464], [S, 6.5, -20, 470], [N, 6, 5, 470], [S, -6, -5, 459.5]]) { const [x, z] = F.at(u, c); for (let el = -10; el < 88; el += 5) for (let az = 0; az < 360; az += 5 / Math.max(0.15, Math.cos((el * Math.PI) / 180))) { const a = ((az + 0.37) * Math.PI) / 180, e = ((el + 0.21) * Math.PI) / 180; if (!look(L, [x, y, z], [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)])) out.push(`from ${u}, ${c}, ${y} to ${az.toFixed(0)}°, ${el}° up`); } } assert.deepEqual(out, [], lod);
  }
});

test('ruchonnet15: triangles face outside, nothing flickers, the budget holds', () => {
  const made = Object.fromEntries(['near', 'far'].map((lod) => { const B = new Builder(); H.build(B, { lod }); return [lod, B]; }));
  assert.ok(made.near.triangles <= 30_000 && made.near.triangles > 8000, `near ${made.near.triangles}`); assert.ok(made.far.triangles <= 2500, `far ${made.far.triangles}`);
  for (const [lod, B] of Object.entries(made)) for (const [m, p] of Object.entries(B.parts)) if (p.pos.length) assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${lod}, ${m}`);
  const P = Object.fromEntries(Object.entries(made.near.parts).filter(([m, p]) => p.pos.length && m !== 'bars').map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }]));
  assert.deepEqual(flicker(P, { ground: 452 }).map((e) => `${e.area.toFixed(2)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 8), []);
});

test('ruchonnet15: nobody rides through its walls; from the avenue one can ride onto the terrace of the cafe under the glass roof', () => {
  const hit = (F, u, c, y) => { const [x, z] = F.at(u, c); return world.collide(x, z, 0.3, y, {}).hit; }, ground = (F, u, c) => { const [x, z] = F.at(u, c); return hf.getHeight(x, z); };
  for (const u of [3.5, 7.4, 12, 16, 20, 23]) { const y = ground(N, u, -1.3); assert.ok(hit(N, u, -0.1, y), `through the wall to the avenue at ${u}`); assert.ok(!hit(N, u, -0.8, y), `stopped before that wall at ${u}`); }
  for (const c of [2, 5, 9]) { const y = ground(N, 0.4, c); assert.ok(hit(N, 1.6, c, y), `through the west end at ${c}`); assert.ok(!hit(N, 0.9, c, y), `stopped before the west end at ${c}`); }
  for (const [w, y] of [[13, 457.28], [18, 457.26], [22, 457.2], [26, 456.97]]) { const [x, z] = S.at(WIDE + 1.2, -w); near(world.groundAt(x, z, y + 0.4, {}).y, y, 0.06, `floor of the terrace at ${w}`); assert.ok(S.up(NEAR, WIDE + 1.2, -w, y + 0.5) > y + 1.7, `head room on the terrace at ${w}`); near(S.down(NEAR, WIDE + 0.5, -w, y + 0.9), y, 0.05, `drawn floor of the terrace at ${w}`); }
  for (const w of [12, 16]) { const h = S.up(NEAR, WIDE + 1.2, -w, 460); near(h, 461.3, 0.12, `glass roof over the terrace at ${w}`); } assert.ok(S.up(NEAR, WIDE + 1.2, -21.4, 460) > 465, 'the glass roof ends');
  { const P = [[1.2, 32], [1.2, 29.5], [1.2, 27], [1.2, 23]].map(([o, w]) => { const [x, z] = S.at(WIDE + o, -w); return [x, z, w > 28.6 ? hf.getHeight(x, z) : w > 26 ? 456.97 : 457.13]; }); const ride = rider(world, { toLocal: (x, z) => [x, z] })(P); assert.ok(ride.ok, `from the avenue onto the terrace: ${ride.why}`); }
  for (const w of [13, 21]) { const [x, z] = S.at(WIDE + 2.35, -w); assert.ok(world.collide(x, z, 0.3, 457.3, {}).hit, `no guard at the edge of the terrace, ${w}`); }
});
