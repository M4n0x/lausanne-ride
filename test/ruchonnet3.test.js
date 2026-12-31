// Avenue Louis-Ruchonnet 3, 5, 7 and 9, four houses of the row over the station square, with the low annex and its terrace before number 3 (w36: the old survey drew one plain beige block with even rows of windows, 0.35 to 0.45 m before the real walls).
// Walls, slabs, eaves, slopes, dormers, chimneys: laser survey of 2025. Fronts: free photographs laid flat with cameras solved on the laser's corners - number 3 to the square February 2015 (1.5 cm a pixel), its west wing beside number 5 and the annex December 2019,
// number 9 April 2026, the loggias June 2007 from the air; the avenue 1985 and 2024 from its end, April 1949 from the air. Assumed: ground floor along the avenue, how its windows are divided, the back walls of the loggias. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { loadWorld } from '../src/robot/load-world.js';
import { triangles, axes, look } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { rider } from './riding.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { LOUVRE } from '../src/world/hero-palud/facade.js';

const H = KNOWN.ruchonnet3, NEAR = triangles(H, 'near'), FAR = triangles(H, 'far'), LODS = [['near', NEAR], ['far', FAR]], { world, heightfield: hf } = await loadWorld();
// Frame: u east along the avenue, c out to the square. south: what one meets who looks straight at a front c m out, d = metres before it; north: the same from the avenue
const RAD = Math.PI / 180, dir = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)], F = axes([-592.17, -447.85], dir(31.6), [-dir(31.6)[1], dir(31.6)[0]]);
const south = (L, u, y, c = 0, from = 5) => F.meet(L, [[0, c], [90, c]], u, y, from), north = (L, u, y, from = 5) => F.meet(L, [[90, -15.95], [0, -15.95]], 90 - u, y, from);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`), say = (h) => `${h.part}/${h.pat} at ${h.d.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`;
const pale = ([r, g, b]) => b > 0.3 && g > 0.4 && r / b < 1.7, white = ([r, g, b]) => Math.min(r, g, b) > 0.5, ochre = ([r, g, b]) => r > 1.3 * b && g > 0.25, dark = ([r, g, b]) => Math.max(r, g, b) < 0.16, iron = ([r, g, b]) => Math.max(r, g, b) < 0.15, brown = ([r, g, b]) => r > 1.35 * b && r < 0.25 && r > 0.05, slate = ([r, g, b]) => r < 0.2 && Math.abs(r - b) < 0.05, brick = ([r, g, b]) => r > 2 * b && r > 0.12;
const green = (t) => t.part === 'leaves' || t.part === 'loose', solid = NEAR.filter((t) => t.part !== 'bars' && t.part !== 'pane' && !green(t)), bars = NEAR.filter((t) => t.part === 'bars'), leaves = NEAR.filter(green), skin = leaves.filter((t) => t.part === 'leaves' && !(t[1] < 457.6 && Math.abs((t[0] + 592.17) * dir(31.6)[0] + (t[2] + 447.85) * dir(31.6)[1] - 81) < 1)) /* without the two flower boxes on the railing */, loose = leaves.filter((t) => t.part === 'loose');
// every house stands a step higher than its neighbour down the street
const STEP = { 9: 2.3, 7: 1.5, 5: 0.66, 3: 0 }, ROWS = [[453.3, 455.47], [457.48, 459.41], [460.72, 462.58], [463.92, 465.68], [467, 468.75]];
// wings to the square: middle of their windows, front, house
const WINGS = [[14.5, -0.6, 9], [27.3, -0.6, 9], [32.25, -0.39, 7], [44.9, -0.15, 7], [49.85, -0.26, 5], [62.9, 0, 5], [67.93, 0, 3], [82.195, -1.15, 3]], OPEN = WINGS.slice(0, 7);

test('ruchonnet3: eight wings stand on their lines, each round a strip of pale stone', () => {
  assert.ok(H, 'no model of the houses');
  for (const [lod, L] of LODS) for (const [m, c, n] of WINGS) for (const y of [461.6, 464.8, 468]) {
    for (const e of [-2.15, 2.2]) { const h = south(L, m + e, y + STEP[n], c); near(h.d, 0, 0.05, `${lod}, wing at ${m}, field at ${e}, ${y}`); assert.ok(pale(h.tone), `${lod}, wing at ${m}: ${say(h)}`); }
    for (const e of [-1.7, 1.7]) { const h = south(L, m + e, y + STEP[n], c); assert.ok(h.d > 0.005 && h.d < 0.07 && pale(h.tone), `${lod}, strip of the wing at ${m}, ${e}: ${say(h)}`); }
  }
  // under them the garden floor; the walls go down into the ground
  for (const [lod, L] of LODS) for (const [m, c, n] of OPEN) { const [x, z] = F.at(m + 2.2, c + 0.4), h = south(L, m + 2.2, hf.getHeight(x, z) + 0.3, c, 3); near(h.d, 0, 0.08, `${lod}, foot of the wing at ${m}`); } // (from 3 m: the pier on the edge of the wall stands farther out)
});

test('ruchonnet3: on every floor of a wing a triple window with a post in the middle one, a slab under it, a low guard of iron in each', () => {
  for (const [m, c, n] of WINGS) for (const [k, [a, b]] of ROWS.entries()) {
    if (m > 80 && k < 2) continue; const d = STEP[n], at = (L, e, y) => south(L, m + e, y + d, c), y = a + 0.75, what = `wing at ${m}, floor ${k}`;
    for (const e of [-1.35, -0.95, -0.25, 0.25, 0.95, 1.35]) { const h = at(solid, e, y); assert.equal(h.part, 'glass', `${what}, ${e}: ${say(h)}`); near(h.d, -0.2, 0.07, `${what}, ${e}: glass`); }
    { const h = at(solid, 0, y); assert.ok(h.part === 'paint' && white(h.tone) && h.d < -0.08, `${what}: white post, ${say(h)}`); } for (const e of [-0.65, 0.65]) { const h = at(solid, e, y); assert.ok(h.d > -0.01 && (k ? pale : ochre)(h.tone), `${what}: pier, ${say(h)}`); }
    for (const e of [-1.15, 0.25, 1.15]) { assert.ok(at(solid, e, b - 0.05).d < -0.05 && at(solid, e, a + 0.09).d < -0.05, `${what}: height of the opening at ${e}`); assert.ok(at(solid, e, b + 0.06).d > -0.02, `${what}: it is too high at ${e}`); assert.ok(at(FAR, e, y).part === 'glass', `far, ${what}, ${e}: ${say(at(FAR, e, y))}`); }
    if (k) { for (const e of [-1.55, 0, 1.5]) { const h = at(solid, e, a - 0.07); assert.ok(h.d > 0.08 && h.d < 0.2 && pale(h.tone), `${what}: slab, ${say(h)}`); } assert.ok(at(solid, 1.75, a - 0.07).d < 0.06, `${what}: the slab ends`); const g = at(bars, 0.2, a + 0.15); assert.ok(iron(g.tone) && g.d > -0.1 && g.d < 0.12, `${what}: guard, ${say(g)}`); assert.ok(!(at(bars, 0.2, a + 0.45).d > -1), `${what}: it is low`); }
  }
  // round those of the garden floor a band of ochre; under the slabs of the second and third floor a panel with a thin line
  for (const [m, c, n] of OPEN) for (const e of [-1.6, 1.6]) { const h = south(solid, m + e, 454.4 + STEP[n], c); assert.ok(ochre(h.tone), `ochre band at ${m}: ${say(h)}`); }
  for (const [m, c, n] of WINGS) for (const y of [459.62, 462.82]) { let line = false; for (let e = -0.03; e < 0.03; e += 0.003) line ||= south(solid, m + 0.3, y + e + STEP[n], c).tone[0] < 0.75 * south(solid, m + 0.3, y + 0.2 + STEP[n], c).tone[0]; assert.ok(line, `no line of the panel under the window at ${m}, ${y}`); }
});

test('ruchonnet3: under the top floor a cornice on two long consoles, over the garden floor a broad string course', () => {
  for (const [lod, L] of LODS) for (const [m, c, n] of WINGS) { const at = (e, y) => south(L, m + e, y + STEP[n], c); for (const e of [-1.9, 0, 1.9]) { const h = at(e, 466.77); assert.ok(h.d > 0.24 && h.d < 0.38 && pale(h.tone), `${lod}, cornice at ${m}, ${e}: ${say(h)}`); } if (m < 80) for (const e of [-1.9, 0, 1.9]) { const h = at(e, 456.72); assert.ok(h.d > 0.28 && h.d < 0.4, `${lod}, string course at ${m}, ${e}: ${say(h)}`); } }
  for (const [m, c, n] of WINGS) {
    const at = (e, y) => south(solid, m + e, y + STEP[n], c); for (const e of [-1.74, 1.74]) { const a = at(e, 466.36), b = at(e, 465.8); assert.ok(a.d > 0.2 && a.d < 0.34, `console at ${m}, ${e}: ${say(a)}`); assert.ok(b.d > 0.05 && b.d < a.d - 0.06, `it narrows downwards: ${say(b)}`); assert.ok(at(e, 465.1).d < 0.05, 'it ends over the head of the window'); }
    for (const e of [-0.66, 0.66]) assert.ok(at(e, 466.5).d > 0.14, `block under the cornice at ${m}, ${e}: ${say(at(e, 466.5))}`); assert.ok(at(1.3, 466.5).d < 0.13, `between block and console the wall shows: ${say(at(1.3, 466.5))}`); assert.ok(at(0, 466.24).d > 0.04, 'double moulding');
  }
  // the cornices of two houses do not run into each other
  for (const [u, n] of [[29.8, 7], [47.4, 5], [65.4, 5]]) assert.ok(south(solid, u - 0.2, 466.77 + STEP[n], 0).d < 0.1, `the cornices run together at ${u}`);
});

test('ruchonnet3: between the wings of 9, 7 and 5 five storeys of loggias behind iron railings, over them a set-back attic', () => {
  const TOPS = [453.14, 456.74, 459.94, 463.19, 466.39, 469.54];
  for (const [n, u0, c] of [[9, 12, -0.45], [7, 29.75, -0.12], [5, 47.35, 0.02]]) for (const [k, t] of TOPS.entries()) {
    const y = t + STEP[n]; for (const [lod, L] of LODS) for (const u of [u0 + 7.2, u0 + 10.6]) { near(F.down(L, u, c - 0.6, y + 0.8), y, 0.05, `${lod}, number ${n}, slab ${k} at ${u.toFixed(1)}`); const h = south(L, u, y - 0.12, c); near(h.d, 0, 0.04, `${lod}, number ${n}, edge of slab ${k}`); }
    const rail = south(solid, u0 + 7.2, y + 0.93, c, 3); near(rail.d, -0.05, 0.08, `number ${n}, handrail over slab ${k}`); assert.ok(iron(rail.tone), `handrail: ${say(rail)}`); { const b = south(bars, u0 + 7.3, y + 0.5, c, 3); assert.ok(iron(b.tone) && b.d > -0.15, `number ${n}, bars over slab ${k}: ${say(b)}`); }
    // the wall at the back, with a door and a window for each half; numbers 9 and 5 have a wall between the halves
    const depth = k < 5 ? -1.75 : -0.87, wall = south(solid, u0 + 6, y + 1.5, c, 0); near(wall.d, depth, 0.08, `number ${n}, back wall of storey ${k}`); assert.ok(ochre(wall.tone), `it is ochre: ${say(wall)}`);
    for (const e of [5.8, 9.15]) for (const x of [0.72, 2]) { const h = [-0.25, 0.25].map((q) => south(solid, u0 + e + x + q, y + 1.45, c, 0)); assert.ok(h.every((g) => g.part === 'glass'), `number ${n}, storey ${k}: door and window of a half at ${e + x}: ${h.map(say)}`); } assert.ok(south(solid, u0 + 5.8 + 0.72 - 0.25, y + 0.3, c, -0.2).d < depth + 0.02, 'the door reaches down');
    if (k < 5) { const p = south(solid, u0 + 8.925, y + 1.6, c, 1); assert.ok(n === 7 ? p.d < -1.5 : p.d > -0.35 && p.d < 0, `number ${n}, wall between the halves: ${say(p)}`); }
  }
  // their sides are the walls of the wings, under the lowest slab a solid wall
  for (const [n, c, a, b] of [[9, -1.2, 17.8, 24.05], [7, -1, 35.55, 41.8], [5, -0.9, 53.15, 59.4]]) for (const [lod, L] of LODS) { const y = 461.7 + STEP[n], w = F.along(L, [(a + b) / 2 - 1, c], y, [-1, 0]), e = F.along(L, [(a + b) / 2 + 1, c], y, [1, 0]); if (n === 7) { near(w.d, (b - a) / 2 - 1, 0.05, `${lod}, west side of the loggias of ${n}`); near(e.d, (b - a) / 2 - 1, 0.05, `${lod}, their east side`); } assert.ok(south(L, a + 1.5, 452.4 + STEP[n], c + 0.6).d > -0.2, `${lod}, number ${n}: solid under the lowest slab`); }
});

test('ruchonnet3: number 3 has a recess between its wings: two columns of windows, between them the stairs half a floor lower', () => {
  const at = (L, u, y) => south(L, u, y, -3.15, 2.4), LEFT = [[453.4, 455.73], [457.38, 459.38], [460.65, 462.55], [463.85, 465.69], [467.03, 468.75]], RIGHT = [[460.69, 462.54], [463.88, 465.7], [467, 468.75]], STAIRS = [[455.77, 457.78], [459.04, 461.05], [462.28, 464.28], [465.48, 467.16]];
  for (const [lod, L] of LODS) for (const [u, y] of [[72.9, 461.6], [72.9, 464.8], [75.9, 468], [75.9, 464.8]]) { const h = at(L, u, y); near(h.d, 0, 0.05, `${lod}, wall of the recess at ${u}, ${y}`); assert.ok(pale(h.tone), say(h)); }
  for (const [m, w, R] of [[71.715, 1.09, LEFT], [77.29, 1.12, RIGHT], [74.25, 1.12, STAIRS]]) for (const [a, b] of R) { for (const e of [-0.27, 0.27]) for (const q of [0.3, 0.6]) { const h = at(solid, m + e, a + (b - a) * q); assert.ok(h.d < -0.04 && h.d > -0.3, `window of the recess at ${m}, ${a}: ${say(h)}`); } assert.ok(at(solid, m + 0.27, b + 0.04).d > -0.02 && at(solid, m + 0.27, a - 0.05).d > -0.02, `height of the window at ${m}, ${a}`); assert.ok(at(solid, m + w / 2 + 0.06, (a + b) / 2).d > -0.02, `width of the window at ${m}, ${a}`); assert.ok(at(FAR, m, a + 1).part === 'glass' || !pale(at(FAR, m, a + 1).tone), `far, window at ${m}, ${a}: ${say(at(FAR, m, a + 1))}`); }
  // hoods over the highest and the lowest window of the stairs; the cornice steps up round the upper one
  for (const [u, y] of [[74.2, 467.53], [74.2, 458.34], [73.36, 467], [75.1, 467]]) assert.ok(at(solid, u, y).d > 0.04, `hood of the stairs at ${u}, ${y}: ${say(at(solid, u, y))}`); assert.ok(at(solid, 74.25, 466.75).d < 0, 'the cornice stops before the window'); for (const u of [72.6, 76.2]) assert.ok(at(solid, u, 466.77).d > 0.2, `cornice of the recess at ${u}`);
  // sides of the recess
  for (const [lod, L] of LODS) { near(F.along(L, [74, -1.6], 464.7, [-1, 0]).d, 2.97, 0.05, `${lod}, side of the west wing`); near(F.along(L, [76, -2.6], 464.7, [1, 0]).d, 2.65, 0.05, `${lod}, side of the east wing`); }
});

test('ruchonnet3: before number 3 a low cream annex with three windows behind slats, on it a terrace with a railing under a vine', () => {
  const A = [[75, 2.55], [84.67, 1.1]], at = (L, s, y) => F.meet(L, A, s, y);
  for (const [lod, L] of LODS) { for (const [s, y] of [[1, 453], [3.5, 454.9], [6.3, 453.4], [9, 455.3]]) { const h = at(L, s, y); near(h.d, 0, 0.05, `${lod}, front of the annex at ${s}`); assert.ok(pale(h.tone), say(h)); } for (const [u, c] of [[76.5, 0], [80, 0.8], [83.5, 0.5], [76.5, -2.4]]) near(F.down(L, u, c, 456.9), 456.15, 0.06, `${lod}, terrace at ${u}, ${c}`); near(F.along(L, [73.5, 0], 455, [1, 0]).d, 1.45, 0.06, `${lod}, west side`); }
  for (const [i, s] of [2.16, 4.9, 7.63].entries()) {
    for (const e of [-0.5, 0.5]) { const h = at(solid, s + e, 455.2); assert.ok(h.pat === LOUVRE && h.d < -0.02 && h.d > -0.16, `slats of window ${i}: ${say(h)}`); } assert.ok(at(solid, s, 455.68).d > -0.01 && at(solid, s + 0.75, 455).d > -0.01, `size of window ${i}`); const q = at(solid, s, 454.45); assert.ok(q.d > 0.08 && q.d < 0.2, `slab under it: ${say(q)}`);
    const f = at(FAR, s, 455); assert.ok(f.tone[0] < 0.8 * at(FAR, 3.5, 455).tone[0], `far, window ${i}: ${say(f)}`);
  }
  for (const s of [2.22, 4.83, 7.33]) { const h = at(solid, s + 0.04, 451.92); assert.ok(h.d < -0.05 && dark(h.tone), `opening of the cellar at ${s}: ${say(h)}`); }
  // moulding, gutter and edge of sheet over the wall
  assert.ok(at(solid, 5, 455.93).d > 0.03, 'moulding'); { const h = at(solid, 5, 455.9); assert.ok(h.d > 0.62 && h.d < 0.86, `edge of the sheet: ${say(h)}`); near(F.down(solid, 79.05, 1.93 + 0.55, 457), 455.96, 0.07, 'its slope outside the railing'); near(F.along(solid, [73, 0], 455.9, [1, 0]).d, 1.3, 0.12, 'its west side'); }
  // railing round the terrace, a door out of the east wing, posts and leaves over it
  { const b = at(bars, 4.05, 456.8); assert.ok(b.d > -0.2 && b.d < 0.4, `railing of the terrace: ${say(b)}`); } near(F.down(solid, 79.05, 1.78, 458.5), 457.33, 0.05, 'handrail'); { const D = south(solid, 80.9, 456.5, -1.15, 1), G = south(solid, 80.9, 457.9, -1.15, 1); assert.ok(D.d < -0.05 && white(D.tone) && G.part === 'glass', `door to the terrace: ${say(D)}, ${say(G)}`); }
  // the vine is one thick mass: over the whole terrace as far as its door, before the railing as a fringe that hangs lower in the west, at the corner down to the garden (November 2019 and the aerial photograph of 2023)
  let n = 0; for (let u = 75.5; u < 84.5; u += 0.5) for (const c of [-0.6, 0.5, 1.4]) { const y = F.down(leaves, u, c, 463); if (y > 459.3 && y < 460.8) n++; } assert.ok(n >= 52, `leaves over the terrace at ${n} of 54 places`); for (const [u, c] of [[76.5, -2], [78, -2.2], [79.6, 2.6], [76, 3.2]]) assert.ok(F.down(leaves, u, c, 463) > 459, `they reach as far as ${u}, ${c}`);
  for (const [u, y, is] of [[76, 457.3, 1], [77.4, 457.3, 1], [79.5, 458.6, 1], [82, 458.9, 1], [84, 458.9, 1], [81.5, 457.2, 0], [83.5, 457.2, 0], [78, 456.1, 0], [73.9, 456, 1], [74.4, 455.2, 1], [74, 453.6, 0]]) { const h = south(leaves, u, y, 2, 4), there = h.d > 0; assert.equal(there, !!is, `${is ? 'no leaves' : 'leaves'} at ${u}, ${y}: ${say(h)}`); }
  for (const u of [77, 80, 83]) { const y = F.up(leaves, u, 0.3, 456.6); assert.ok(y > 458.4 && y < 459.6, `one stands under them at ${u}: ${y}`); } { const v = leaves[0].col ?? leaves[0].cols?.[0]; assert.ok(v[1] > 1.3 * v[0] && v[1] < 0.16, `a full green: ${v}`); } assert.ok(F.along(solid, [73.6, 2], 452.8, [1, 0]).d < 0.7, 'trunk of the vine beside the annex');
});

test('ruchonnet3: to the avenue numbers 3 and 7 have rounded bay windows, a balcony between them on the top floor and a round gable over each', () => {
  for (const [n, m] of [[3, 74.4], [7, 38.6]]) {
    const d = STEP[n], at = (L, e, y, from) => north(L, m + e, y + d, from);
    for (const [lod, L] of LODS) for (const e of [-7, 7]) { for (const y of [461.6, 464.8, 467.8]) { const h = at(L, e + 0.7, y); near(h.d, 0.55, 0.05, `${lod}, number ${n}, front of the bay at ${e}, ${y}`); assert.ok(pale(h.tone), say(h)); } const s = at(L, e + 1.15, 464.8); assert.ok(s.d > 0.2 && s.d < 0.53, `${lod}, number ${n}: its corner is round, ${say(s)}`); near(at(L, e + 0.75, 458.9).d, 0, 0.05, `${lod}, number ${n}: under it the wall of the first floor`); assert.ok(at(L, e, 459.95).d > 0.5, `${lod}: base of the bay`); near(F.down(L, m + e, -16.3, 475 + d), 471.42 + d, 0.08, `${lod}, crown of the gable over the bay at ${e}`); assert.ok(at(L, e + 1.25, 471.2).d < 0.4, `${lod}: the gable is round`); }
    for (const e of [-3.5, 0, 3.5]) { for (const [a, b] of ROWS.slice(1, 4)) { for (const q of [-0.25, 0.25]) assert.equal(at(solid, e + q, a + 1).part, 'glass', `number ${n}, window at ${e}, ${a}: ${say(at(solid, e + q, a + 1))}`); assert.ok(at(solid, e, b + 0.06).d > -0.02 && at(solid, e + 0.62, a + 1).d > -0.02, `its size at ${e}, ${a}`); assert.equal(at(FAR, e, a + 1).part, 'glass', `far, number ${n}, window at ${e}, ${a}`); } const h = at(solid, e + 0.25, 467.3, 0.4); assert.equal(h.part, 'glass', `number ${n}, door to the balcony at ${e}: ${say(h)}`); assert.ok(at(solid, e, 463.1).d > 0.2, `hood over the second floor at ${e}`); }
    for (const e of [-7, 7]) for (const [a] of ROWS.slice(2)) { const h = at(solid, e + 0.25, a + 1); assert.ok(h.part === 'glass' && h.d > 0.2, `number ${n}, window in the bay at ${e}, ${a}: ${say(h)}`); assert.equal(at(FAR, e, a + 1).part, 'glass', `far, window in the bay at ${e}`); assert.ok(iron(at(bars, e + 0.2, a + 0.15).tone), `its guard: ${say(at(bars, e + 0.2, a + 0.15))}`); }
    for (const [lod, L] of LODS) { near(F.down(L, m + 1.7, -16.25, 468 + d), 466.5 + d, 0.05, `${lod}, number ${n}, floor of the balcony`); assert.ok(F.down(L, m + 1.7, -16.8, 468 + d) < 464 + d, `${lod}: how far it stands out`); } { const r = at(solid, 1.7, 467.48); assert.ok(r.d > 0.4 && iron(r.tone), `number ${n}, rail of the balcony: ${say(r)}`); assert.ok(iron(at(bars, 1.7, 467).tone), 'its bars'); }
  }
});

test('ruchonnet3: to the avenue numbers 5 and 9 are flat, with broad windows, a balcony on the second floor and a deep ledge under the third', () => {
  for (const [n, m] of [[5, 56.4], [9, 20.9]]) {
    const d = STEP[n], at = (L, e, y, from) => north(L, m + e, y + d, from);
    for (const [lod, L] of LODS) { for (const e of [-5.25, -1.75, 1.75, 5.25]) for (const y of [458.6, 464.8, 468]) { const h = at(L, e, y); near(h.d, 0, 0.05, `${lod}, number ${n}, wall at ${e}, ${y}`); assert.ok(pale(h.tone), say(h)); } near(F.down(L, m + 1.7, -16.3, 462 + d), 460.14 + d, 0.05, `${lod}, number ${n}, floor of the balcony`); assert.ok(F.down(L, m + 5.6, -16.4, 462 + d) < 458 + d, `${lod}: its length`); for (const e of [-6, 0, 6]) { const l = at(L, e, 463.55), k = at(L, e, 466.62); assert.ok(l.d > 0.28 && l.d < 0.42, `${lod}, number ${n}, ledge at ${e}: ${say(l)}`); assert.ok(k.d > 0.36 && k.d < 0.52, `${lod}, cornice at ${e}: ${say(k)}`); } }
    for (const e of [-7, -3.5, 0, 3.5, 7]) for (const [k, [a, b]] of ROWS.slice(1).entries()) { const from = k === 1 ? 0.5 : 5; for (const q of [-0.4, 0.4]) assert.equal(at(solid, e + q, a + 1, from).part, 'glass', `number ${n}, window at ${e}, ${a}: ${say(at(solid, e + q, a + 1, from))}`); assert.ok(white(at(solid, e, a + 1, from).tone), `post in the middle at ${e}, ${a}`); assert.ok(at(solid, e + 0.82, a + 1, from).d > -0.02, `width at ${e}, ${a}`); assert.equal(at(FAR, e, a + 1, from).part, 'glass', `far, number ${n}, window at ${e}, ${a}`); }
    { const r = at(solid, 1.7, 461.07); assert.ok(r.d > 0.5 && iron(r.tone), `number ${n}, rail of the balcony: ${say(r)}`); } assert.equal(at(solid, 0.4, 460.5, 0.5).part, 'glass', 'doors to it'); assert.ok(at(solid, 7.4, 460.5).d > -0.02, 'beside it windows with a wall under them');
  }
});

test('ruchonnet3: shops along the avenue between pale piers under a flat band, the house doors where the addresses stand', () => {
  const DOOR = { 9: 20.9, 7: 38.6, 5: 59.9, 3: 77.9 }, MID = { 9: 20.9, 7: 38.6, 5: 56.4, 3: 74.4 };
  for (const n of [9, 7, 5, 3]) for (const e of [-7, -3.5, 0, 3.5, 7]) {
    const u = MID[n] + e, [x, z] = F.at(u, -16.6), g = hf.getHeight(x, z), door = Math.abs(u - DOOR[n]) < 0.1, what = `number ${n}, axis ${e}`;
    for (const [lod, L] of LODS) { const h = north(L, u + 0.35, g + 1.6, 2); assert.ok(h.d < 0.06 && !pale(h.tone), `${lod}, ${what}, opening: ${say(h)}`); } { const p = north(solid, u + 1.75, g + 1.6, 2); if (e < 7) assert.ok(p.d > -0.02 && pale(p.tone), `${what}: pier beside it, ${say(p)}`); }
    const low = north(solid, u + 0.35, g + 0.2, 2); assert.ok(door ? low.d < -0.1 : low.d > -0.02, `${what}: ${door ? 'the door reaches down to the pavement' : 'a low wall under the window'}, ${say(low)}`);
    for (const q of [-0.9, 0, 0.9]) for (const y of [455.8, 456.3, 456.8]) if (!(n === 9 && e < 0) && !(n === 3 && e === -3.5)) near(north(solid, u + q, y + STEP[n], 2).d, 0, 0.05, `${what}: flat band for the signs at ${q}, ${y}`);
  }
});

test('ruchonnet3: the sides of its windows and doors are rendered and painted like the wall round them, not of rough stone (they looked cracked and mottled close by)', () => {
  for (const [m, c, n] of WINGS) { const h = F.along(solid, [m, c - 0.08], 465.2 + STEP[n], [1, 0], 1); assert.ok(h.part === 'stone' && h.pat === -1.25, `beside the middle window of the wing at ${m}: ${say(h)}`); }
  const rough = NEAR.filter((t) => t.part === 'stone' && t.pat === 0); assert.equal(rough.length, 0, `${rough.length} faces of rough stone, e.g. at ${F.at(0, 0) && rough[0]?.slice(0, 3).map((v) => v.toFixed(1))}`);
});

test('ruchonnet3: eaves, slopes and flat roofs as in the laser survey; to the square number 3 has brown tiles between pale hips', () => {
  // [u, c, height], 0.1 m off no edge
  const rows = [[16.5, 0.1, 471.65], [16.5, -0.3, 472], [16.6, -1.3, 475.13], [24.6, 0.2, 471.55], [34.6, 0.1, 471.28], [34.6, 0.6, 471], [34.7, -1.3, 474.27], [42.1, 0.1, 471.28], [52.6, 0.1, 470.22], [52.6, 0.65, 469.95], [60, 0.1, 470.22], [52.4, -1.3, 473.36], [70, 0.4, 469.68], [66.3, 0.4, 469.68], [71.45, -1.2, 469.65], [73, -2.75, 469.72], [76, -2.75, 469.72], [79.8, -0.7, 469.67], [84.3, -0.7, 469.67], [84.9, -8, 469.52],
    [12.6, -16.6, 471.93], [25.9, -16.6, 471.93], [36.1, -16.6, 471.15], [54.2, -16.6, 470.3], [72.3, -16.4, 469.7], [20.9, -2, 475.14], [38.6, -2, 474.28], [56.4, -2, 473.38], [21, -14.4, 475.5], [38, -13, 474.77], [56, -12, 473.87], [75, -12, 473.06], [69, -5.5, 472.96], [82, -5, 473]];
  for (const [lod, L] of LODS) for (const [u, c, y] of rows) near(F.down(L, u, c, 474 + (u < 30 ? 2.2 : u < 48 ? 1.3 : u < 66 ? 0.5 : 0)), y, 0.17, `${lod}, roof at ${u}, ${c}`);
  for (const [lod, L] of LODS) { for (const [u, c] of [[69.3, -0.65], [79.9, -1.95], [83, -1.95], [75.7, -4]]) { const h = south(L, u, 471.2, c); assert.ok(brown(h.tone), `${lod}, tiles over the square at ${u}: ${say(h)}`); } for (const u of [11.0 + 5.2, 34.8, 53, 36.3]) { const h = u === 36.3 ? north(L, u, 472.9) : south(L, u, u < 30 ? 473.6 : u < 48 ? 472.8 : 472, 0); assert.ok(slate(h.tone) || u === 53, `${lod}, slate-grey sheet of the others at ${u}: ${say(h)}`); } }
  // nothing under the edges but the soffit
  for (const [u, c, n] of [[16.5, 0, 9], [34.6, 0.3, 7], [62.9, 0.5, 5], [68, 0.5, 3], [74, -2.6, 3]]) { const y = F.up(NEAR, u, c, 468.9 + STEP[n]); near(y, 469.25 + STEP[n], 0.09, `soffit at ${u}`); }
});

test('ruchonnet3: dark solar panels lie on the flat roofs of 9, 7 and 5, a hand over the pale sheet', () => {
  // [middle of a field, height of its glass in the laser]: along the avenue, on the raised box, to the square, the small ones at the corners, the turned ones between them; seen in the aerial photograph of 2023
  const at = (L, u, c) => { const [x, z] = F.at(u, c), h = look(L, [x, 478.5, z], [0, -1, 0], 20); return { ...h, d: 0, y: 478.5 - h.t }; };
  const P = [[20.2, -12, 475.77], [13.8, -12, 475.77], [27.6, -12, 475.75], [20.2, -3, 475.29], [17.3, -3, 475.29], [24.7, -2.4, 475.24], [21.6, -7.5, 477.08], [38.1, -12, 474.87], [31.6, -12, 474.83], [38.1, -3, 474.45], [35, -3, 474.44], [39.2, -7.5, 476.28], [49.6, -12, 473.93], [63.4, -12, 473.92], [57.2, -2.5, 473.49], [53, -2.5, 473.49], [53, -6.8, 473.9], [57.7, -7.3, 475.49]], SMALL = [[13.4, -2.5, 475.5], [28.2, -2.4, 475.52], [14.9, -3.8, 475.51], [26.4, -3.7, 475.54], [31.4, -2.4, 474.64], [46.1, -2.3, 474.68], [49.4, -1.8, 473.77], [64.2, -1.7, 473.75], [17.4, -5.2, 475.5], [23.2, -5.2, 475.51]];
  for (const [lod, L] of LODS) for (const [u, c, y] of lod === 'near' ? [...P, ...SMALL] : P) { const h = at(L, u, c); assert.ok(Math.max(...h.tone) < 0.12, `${lod}, no panel at ${u}, ${c}: ${say(h)}`); near(h.y, y, 0.1, `${lod}, panel at ${u}, ${c}`); }
  // four fields of number 5 are a paler, blueish glass
  for (const [lod, L] of LODS) for (const u of [52.4, 55.2, 57.4, 60.2]) { const h = at(L, u, -11.4); assert.ok(h.tone[2] > 1.15 * h.tone[0] && h.tone[2] < 0.25, `${lod}, glass at ${u}: ${say(h)}`); near(h.y, 473.92, 0.1, `${lod}, glass at ${u}`); }
  // round them the sheet shows
  for (const [lod, L] of LODS) for (const [u, c] of [[12.6, -12], [17, -8.95], [43.4, -8.4], [20.5, -14.55], [38, -14.5], [50.85, -12], [53.5, -12], [61.9, -12], [66.9, -9], [56, -9.2]]) { const h = at(L, u, c); assert.ok(Math.min(...h.tone) > 0.3, `${lod}, sheet at ${u}, ${c}: ${say(h)}`); }
  // near by one tells the panels of a field apart
  let n = 0; for (let u = 13, was = false; u < 28.6; u += 0.01) { const line = at(NEAR, u, -12.3).tone[0] > 0.13; if (line && !was) n++; was = line; } assert.equal(n, 17, `${n} joints in the field of eighteen`);
});

test('ruchonnet3: every dormer the laser has on the slopes, long chimneys on the walls between the houses, glass roofs astride them', () => {
  // [middle, inside its front, height of its roof, before its front, away from the slope]
  const S = [[14, -0.85, 474.6, 9], [27.2, -0.6, 474.6, 9], [31.9, -0.6, 473.7, 7], [44.9, -0.5, 473.74, 7], [49.9, -0.6, 472.78, 5], [62.8, -0.55, 472.82, 5], [67.65, -0.25, 472.1, 3], [71.4, -3.6, 472.2, 3], [74.05, -4, 471.85, 3], [77.55, -3.7, 471.95, 3], [81.7, -1.6, 472.2, 3]], N = [[14, 474.6], [17.3, 474.6], [20.4, 474.6], [24.4, 474.6], [27.7, 474.6], [34.7, 473.8], [38.3, 473.8], [42, 473.8], [49.4, 472.86], [52.6, 472.86], [56.4, 472.86], [59.9, 472.86], [63.1, 472.86], [70.3, 472.2]];
  for (const [lod, L] of LODS) { for (const [u, c, y, n] of S) { near(F.down(L, u, c), y, 0.15, `${lod}, dormer to the square at ${u}`); const w = south(L, u + 0.12, y - 0.95, c + 0.3, 3); assert.ok(w.part === 'glass' || n === 3, `${lod}, its window at ${u}: ${say(w)}`); } for (const [u, y] of N) near(F.down(L, u, u > 70 ? -15.45 : -15.55), y, 0.12, `${lod}, dormer to the avenue at ${u}`);
    for (const [u, y, c] of [[31.35, 475.7, -15.5], [45.3, 475.7, -15.5], [67.3, 473.58, -15.2], [81.2, 473.58, -15.2], [20.5, 475.9, -14.9], [56.2, 474.26, -14.9]]) near(F.down(L, u, c), y, 0.15, `${lod}, tall dormer at ${u}`);
    for (const [u, c, y] of [[11.8, -12.7, 477.2], [11.8, -10.15, 477.33], [31.95, -7.75, 477.8], [29.7, -13, 476.17], [29.7, -10, 476.35], [47.5, -13, 475.35], [47.5, -10, 475.55], [65.5, -12.6, 474.5], [65.5, -9.3, 474.75], [84.3, -3.4, 472.63], [83.7, -10.4, 472.62], [81.8, -7.7, 474.72], [70.6, -1.7, 472.45]]) near(F.down(L, u, c), y, 0.3, `${lod}, chimney at ${u}, ${c}`); // (pots stand on them)
    for (const [u, c, y] of [[13.5, -7.2, 477.51], [31.5, -7, 476.66], [49.5, -6.9, 475.75], [67.5, -6.8, 474.99]]) { near(F.down(L, u, c), y, 0.06, `${lod}, ridge of the glass roof at ${u}`); assert.ok(F.down(L, u, c + 1.2) < y - 0.35, `${lod}: it falls to both sides at ${u}`); } for (const [u, y] of [[21, 477.08], [39, 476.26], [57, 475.53]]) near(F.down(L, u, -7.5), y, 0.06, `${lod}, glazed box at ${u}`); }
  // number 9: four casements in a front of the mansard's own sheet, over their heads a strip of it; the dormer of number 3's east wing: a window that begins close over its foot, round it grey sheet
  for (const [m, side] of [[14, 12.44], [27.2, 25.41]]) { for (const e of [-1.15, -0.4, 0.4, 1.15]) for (const y of [472.6, 473.7]) assert.equal(south(solid, m + e, y, 0, 3).part, 'glass', `casement at ${m + e}, ${y}: ${say(south(solid, m + e, y, 0, 3))}`); for (const [u, y] of [[m + 0.3, 474.15], [side, 473.2]]) { const h = south(solid, u, y, 0, 3); assert.ok(slate(h.tone) && h.part !== 'glass', `front of the dormer at ${u}, ${y}: ${say(h)}`); } }
  for (const [u, y, is] of [[81.4, 470.35, 1], [82, 470.35, 1], [81.4, 471.5, 1], [81.7, 472.02, 0], [81.1, 470.9, 0]]) { const h = south(solid, u, y, -1.15, 3); assert.equal(h.part === 'glass', !!is, `dormer of the east wing at ${u}, ${y}: ${say(h)}`); if (!is) assert.equal(white(h.tone), y < 472, `white posts under a hood of zinc: ${say(h)}`); } { const h = south(solid, 73.62, 470.5, -3.15, 3); assert.ok(!white(h.tone) && !brown(h.tone), `round the round dormer zinc: ${say(h)}`); }
  for (const [u, c] of [[84.4, -3.4], [83.75, -10.4]]) assert.ok(brick(F.along(solid, [88, c], 471.6, [-1, 0]).tone), `brick at ${u}, ${c}: ${say(F.along(solid, [88, c], 471.6, [-1, 0]))}`);
});

test('ruchonnet3: the vine is no sheet of leaves: bunches with ragged rims stand out from its skin, shoots hang from its edge, its old stem is as thick as a post', () => {
  // (photograph of November 2019: uneven all along its edge, with gaps, the longest shoots at the corner; stem February 2015: 0.4 to 0.6 m thick, nearly black)
  const B = new Builder(); H.build(B, { lod: 'near' }); const p = B.parts.loose; assert.ok(p && p.n > 500 && p.n < 1500, `${p?.n} triangles of loose leaves`); const { pos, nrm } = p, len = (i) => Math.hypot(nrm[3 * i], nrm[3 * i + 1], nrm[3 * i + 2]);
  // every one of them closed in one corner, the middle of its bunch, and nearly bare at its rim
  for (let i = 0; i < p.n * 3; i += 3) { const L = [0, 1, 2].map((k) => len(i + k)).sort((a, b) => a - b); assert.ok(L[2] > 0.6 && L[2] <= 1.001 && L[1] < 0.35, `corners of a bunch: ${L.map((v) => v.toFixed(2))}`); }
  // the outline over the terrace goes up and down, everywhere over the skin
  const top = (L, u) => Math.max(...[2.6, 2.2, 1.8, 1.4, 1, 0.6].map((c) => F.down(L, u, c, 463))), T = []; for (let u = 74; u < 84.6; u += 0.21) { const a = top(loose, u), b = top(skin, u); T.push(a); assert.ok(a > b - 0.02 && a < b + 0.9, `at ${u.toFixed(1)} the bunches reach ${(a - b).toFixed(2)} m over the skin`); }
  const m = T.reduce((a, b) => a + b, 0) / T.length, s = Math.sqrt(T.reduce((a, b) => a + (b - m) ** 2, 0) / T.length); assert.ok(m > 459.85 && m < 460.35 && s > 0.06, `top at ${m.toFixed(2)}, uneven by ${s.toFixed(2)}`);
  // before the railing: bunches before the skin at nine of ten places, single shoots lower than it
  let n = 0, all = 0; for (let u = 74; u < 84.4; u += 0.37) for (const y of [459.6, 459.2, 458.8, 458.4, 457.6, 457]) { const b = south(skin, u, y, 2, 4), a = south(loose, u, y, 2, 4); if (!(b.d > 0)) continue; all++; if (a.d > b.d + 0.02 && a.d < b.d + 0.6) n++; } assert.ok(all > 80 && n > 0.88 * all, `bunches before the skin at ${n} of ${all} places`);
  const foot = (L, u) => { let y = 460; for (let v = 459.5; v > 453; v -= 0.05) if (south(L, u, v, 2, 4).d > 0) y = v; return y; }; let low = 0; for (let u = 75.3; u < 84.6; u += 0.31) if (foot(loose, u) < foot(skin, u) - 0.2) low++; assert.ok(low >= 9, `single shoots hang down at ${low} of 30 places`);
  const pale = loose.reduce((a, t) => a + t.col[1], 0) / loose.length; assert.ok(skin.every((t) => t.col[1] < 0.6 * pale), 'between them it is dark');
  for (const y of [454, 455, 455.6]) { const W = [2, 2.1, 2.2, 2.3, 2.4, 2.5].map((c) => { const a = F.along(solid, [73.2, c], y, [1, 0], 1.7), b = F.along(solid, [74.9, c], y, [-1, 0], 1.7); return a.d < 1.7 ? [1.7 - a.d - b.d, a.tone] : [0]; }), [w, tone] = W.sort((a, b) => b[0] - a[0])[0]; assert.ok(w > 0.3 && w < 0.7 && dark(tone), `stem at ${y}: ${w.toFixed(2)} m thick, ${tone?.map((v) => v.toFixed(2))}`); }
});

test('ruchonnet3: where the wall over the square gets lower stands a rendered pier under a thick cap; from it to the annex a pale railing of flat pickets', () => {
  // photographs of November 2019 (from the east) and February 2015 (from the square), laser: pier 453.3 high, railing 453.18
  const at = (u) => 4.51 - (u - 64.7) * 0.171;
  for (const [lod, L] of [['near', solid], ['far', FAR]]) {
    near(F.down(L, 64.7, 4.55), 453.3, 0.05, `${lod}, top of the pier`); near(F.along(L, [70, 4.5], 452.8, [-1, 0]).d, 70 - 65.05, 0.05, `${lod}, its east face`); near(south(L, 64.7, 452.8, 4.86).d, 0, 0.05, `${lod}, its face over the wall`);
    for (let u = 66; u < 73.6; u += 0.7) near(F.down(L, u, at(u)), 453.18, 0.03, `${lod}, top of the railing at ${u.toFixed(1)}`);
  }
  near(F.along(solid, [70, 4.5], 453.2, [-1, 0]).d, 70 - 65.12, 0.04, 'its cap stands out'); assert.ok(F.up(solid, 64.7, 4.9, 452.9) < 453.16, 'also to the square');
  assert.ok(south(solid, 69.1, 452.7, 4, 0.5).d < -0.3, 'one looks through between the pickets');
  // the pickets: one sheet, a bar of 5.5 cm every 20.8 cm, between the rails
  const B = new Builder(); H.build(B, { lod: 'near' }); const { pos, uv, pat } = B.parts.bars, K = [];
  for (let i = 0; i < pos.length / 3; i += 3) { const P = [0, 1, 2].map((k) => { const [x, y, z] = pos.slice(3 * (i + k), 3 * (i + k) + 3), dx = x + 592.17, dz = z + 447.85, r = 31.6 * RAD; return { u: dx * Math.cos(r) + dz * Math.sin(r), c: -dx * Math.sin(r) + dz * Math.cos(r), y, s: uv[2 * (i + k)] }; }); if (P.every((q) => q.y < 453.2 && q.c > 2.8)) K.push({ P, pat: pat[i] }); }
  assert.ok(K.length >= 2, 'no pickets'); const all = K.flatMap((k) => k.P), U = all.map((q) => q.u), Y = all.map((q) => q.y); assert.ok(Math.min(...U) < 65.2 && Math.max(...U) > 73.7, `they go from ${Math.min(...U)} to ${Math.max(...U)}`); near(Math.min(...Y), 452.22, 0.04, 'their feet'); near(Math.max(...Y), 453.16, 0.03, 'their heads');
  for (const { P: [p, q, r], pat: code } of K) { const m = [[p, q], [q, r], [r, p]].map(([a, b]) => [Math.hypot(a.u - b.u, a.c - b.c), Math.abs(a.s - b.s)]).find(([l]) => l > 1); near(m[0] / m[1], 0.208, 0.003, 'from picket to picket'); near(code - 1, 0.264, 0.01, 'share of a picket'); }
  // one does not walk off the edge there
  for (const u of [66, 68, 70, 72, 73.5]) { const [x, z] = F.at(u, at(u) - 0.1); assert.ok(world.collide(x, z, 0.2, 452.05, {}).hit, `nothing stops one at ${u}`); }
});

test('ruchonnet3: number 3 closes against the former hotel, whose wall and cornice end at it', () => {
  const HOTEL = triangles(KNOWN.ruchonnet1, 'near'), both = [...NEAR, ...HOTEL].filter((t) => t.part !== 'bars' && t.part !== 'pane' && !green(t));
  const EAST = [[85.21, -1.15], [83.4, -15.95]]; for (const [lod, L] of LODS) for (const s of [2, 6, 10, 14]) for (const y of [465.6, 468.4]) { const h = F.meet(L, EAST, s, y); near(h.d, 0, 0.05, `${lod}, east wall over the hotel at ${s}`); assert.ok(pale(h.tone), say(h)); }
  near(F.meet(NEAR, EAST, 14.75, 458).d, 0, 0.05, 'its strip beside the wall of the hotel along the avenue');
  // from the square one sees no gap between the two: neither under the cornice nor beside it
  for (const y of [452.5, 454, 456.5, 458, 460, 461.5, 463, 464.2, 464.85]) for (let u = 84.2; u < 87; u += 0.03) { const h = south(both, u, y, -1.2, 9); assert.ok(h.d > -1.2, `gap beside the hotel at ${u.toFixed(2)}, ${y}: ${say(h)}`); }
  for (const y of [453.5, 456, 459, 462]) for (let u = 82; u < 84.4; u += 0.03) { const h = north(both, u, y, 6); assert.ok(h.d > -1.1, `gap beside the hotel to the avenue at ${u.toFixed(2)}, ${y}: ${say(h)}`); }
});

test('ruchonnet3: nobody looks through the houses from inside; faces look outwards, no two flicker, the budget holds', () => {
  for (const [lod, L] of LODS) for (const [u, c, y] of [[15, -8, 461], [27, -5, 466], [38, -9, 458], [45, -5, 463], [50, -8, 459], [62, -6, 465], [68, -5, 459], [76, -9, 463], [81, -7, 467], [79, -0.4, 454], [21, -8, 474], [57, -8, 472.6]]) for (let k = 0; k < 120; k++) for (const e of [-0.1, 0.02, 0.17]) { const a = (k * 3 + 0.7) * RAD, [x, z] = F.at(u, c), h = look(L, [x, y, z], [Math.cos(a), e, Math.sin(a)], 100); assert.ok(h, `${lod}: a slit seen from ${u}, ${c}, ${y} at ${k * 3}°, ${e}`); }
  const made = Object.fromEntries(['near', 'far'].map((lod) => { const B = new Builder(); H.build(B, { lod }); return [lod, B]; }));
  assert.ok(made.near.triangles <= 30_000 && made.near.triangles > 10_000, `near ${made.near.triangles}`); assert.ok(made.far.triangles <= 2800, `far ${made.far.triangles}`);
  for (const [lod, B] of Object.entries(made)) for (const [m, p] of Object.entries(B.parts)) if (p.pos.length) assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${lod}, ${m}`);
  const P = Object.fromEntries(Object.entries(made.near.parts).filter(([m, p]) => p.pos.length && m !== 'bars' && m !== 'leaves' && m !== 'loose').map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }]));
  assert.deepEqual(flicker(P, { ground: 447 }).map((e) => `${e.area.toFixed(2)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 8), []);
});

test('ruchonnet3: one rides along the real walls on the avenue and is stopped by them, nothing invisible before them', () => {
  const hit = (u, c, y) => { const [x, z] = F.at(u, c); return world.collide(x, z, 0.3, y, {}).hit; }, ground = (u, c) => hf.getHeight(...F.at(u, c));
  for (let u = 13; u < 83; u += 3.3) { assert.ok(!hit(u, -16.32, ground(u, -16.4)), `something invisible stands before the wall at ${u.toFixed(1)}`); assert.ok(hit(u, -16.05, ground(u, -16.4)), `one rides through the wall at ${u.toFixed(1)}`); }
  for (const [u, c] of [[14.5, -0.6], [21, -0.5], [32, -0.39], [62.9, 0], [68, 0]]) { assert.ok(!hit(u, c + 0.4, ground(u, c + 0.5)), `something invisible stands before the wall to the square at ${u}`); assert.ok(hit(u, c + 0.1, ground(u, c + 0.5)), `one walks through it at ${u}`); }
  // the pavement runs level up to the walls: no heap and no hole where the old survey stood
  for (let u = 12.6; u < 83.2; u += 0.8) { const h = [-16, -16.3, -16.7, -17.2].map((c) => ground(u, c)); assert.ok(Math.max(...h) - Math.min(...h) < 0.14, `pavement at the wall, ${u.toFixed(1)}: ${h.map((y) => y.toFixed(2))}`); }
  // between the masts and the tree on it
  for (const [from, to] of [[72, 47.5], [40, 19.5]]) { const P = [0, 0.25, 0.5, 0.75, 1].map((t) => { const [x, z] = F.at(from + (to - from) * t, -16.8); return [x, z, hf.getHeight(x, z)]; }), r = rider(world, { toLocal: (x, z) => [x, z] })(P); assert.ok(r.ok, `along the avenue's pavement from ${from}: ${r.why}`); }
});
