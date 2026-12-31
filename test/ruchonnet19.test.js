// Avenue Louis-Ruchonnet 19, the pale block of flats beside the long house over the museums' square (w32: the old survey drew a beige box with balconies at the wrong places).
// Walls, floors, balconies, bays and the whole roof were read from the laser survey of 2025; windows, frames, blinds and sheets of the west and the south side from two free photographs of April 2026, the skylight from the aerial
// photograph. No free picture shows the north and the east side: windows, loggias and bays stand where the laser met sills, floors and parapets, their look is that of the other sides; how far the darker base goes up there shows in the
// strength of the laser's echo (west 41,000 under the cornice and 46,500 over it, east the same, north 34,000 and 39,500 with the step at 463.1). Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { loadWorld } from '../src/robot/load-world.js';
import { triangles, axes } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { Builder } from '../src/world/hero-palud/geom.js';

const H = KNOWN.ruchonnet19, NEAR = triangles(H, 'near'), FAR = triangles(H, 'far'), LODS = [['near', NEAR], ['far', FAR]], { world, heightfield: hf } = await loadWorld();
// The house's own axes: u along the south front from its west corner, c out of that front to the square; the house is 25.64 m long and 20.57 m deep.
const { at, meet, down, up, along } = axes([-670.306, -482.57], [0.84841, 0.52934], [-0.52934, 0.84841]), LONG = 25.64, DEEP = -20.57, FLOORS = [460.55, 463.44, 466.33, 469.21, 472.1];
const south = (L, u, y, from) => meet(L, [[0, 0], [LONG, 0]], u, y, from), west = (L, c, y, from) => meet(L, [[0, DEEP], [0, 0]], c - DEEP, y, from), east = (L, c, y, from) => meet(L, [[LONG, 0], [LONG, DEEP]], -c, y, from), north = (L, u, y, from) => meet(L, [[LONG, DEEP], [0, DEEP]], LONG - u, y, from);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`), say = (h) => `${h.part} at ${h.d.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`;
const pale = ([r, g, b]) => Math.min(r, g, b) > 0.4 && r / b > 0.95 && r / b < 1.2, grey = ([r, g, b]) => Math.max(r, g, b) < 0.36 && Math.min(r, g, b) > 0.2 && r / b < 1.2, sheet = ([r, g, b]) => b > r * 1.1 && g > r && g < 0.27 && r > 0.12, dark = ([r, g, b]) => Math.max(r, g, b) < 0.2, red = ([r, g, b]) => r > 2.5 * g && r > 2 * b;
const COLUMNS = [-3.405, -6.275, -14.37, -17.25], SIDES = [['west', west], ['east', east]], BAYS = [[4.07, 7.93, 5.75], [17.69, 21.55, 19.44]], mid = -10.32;

test('ruchonnet19: pale walls over a darker ground storey, a cornice with a sloping cover between them, a band under the top floor', () => {
  assert.ok(H, 'no model of the house');
  for (const [lod, L] of LODS) {
    for (const [name, side] of SIDES) {
      for (const c of [-1.9, -4.85, -7.6, -13.2, -15.8, -19.2]) for (const f of FLOORS) { const h = side(L, c, f + 1.5); near(h.d, 0, 0.06, `${lod}, ${name} wall at ${c}, ${f + 1.5}`); assert.ok(pale(h.tone), `${lod}, ${name} wall at ${c}: ${say(h)}`); }
      for (const c of [-1.9, -4.85, -13.2, -15.8, -19.2]) { const h = side(L, c, 459); near(h.d, 0, 0.06, `${lod}, ${name}, ground storey at ${c}`); assert.ok(grey(h.tone), `${lod}, ${name}, ground storey at ${c}: ${say(h)}`); }
    }
    for (const u of [0.8, 3.3, 8.45, 10.6, 12.82, 15.1, 17.1, 22.2, 24.8]) for (const y of [464.9, 467.8, 470.7, 473.6]) { const h = north(L, u, y); near(h.d, 0, 0.06, `${lod}, north wall at ${u}, ${y}`); assert.ok(pale(h.tone), `${lod}, north wall at ${u}: ${say(h)}`); }
    for (const u of [0.8, 7.6, 10.6, 17.9, 24.8]) for (const y of [459.2, 461.1, 462.4]) { const h = north(L, u, y); near(h.d, 0, 0.06, `${lod}, north, base at ${u}, ${y}`); assert.ok(grey(h.tone), `${lod}, north: the darker base has two storeys, ${u}, ${y}: ${say(h)}`); }
  }
  for (const c of [-1.9, -4.85, -15.8]) for (const [name, side] of SIDES) {
    const u = name === 'west' ? (d) => -d : (d) => LONG + d; for (const [d, y] of [[0.06, 460.53], [0.2, 460.46], [0.33, 460.39]]) near(down(NEAR, u(d), c, 461), y, 0.04, `${name}, cover of the cornice ${d} m before the wall at ${c}`);
    near(side(NEAR, c, 460.26).d, 0.25, 0.04, `${name}, moulding under the cover at ${c}`); near(side(NEAR, c, 460.35).d, 0.37, 0.04, `${name}, edge of the cover at ${c}`); assert.ok(side(NEAR, c, 460.7).d < 0.03 && side(NEAR, c, 460.1).d < 0.03, `${name}, height of the cornice at ${c}`);
    const b = side(NEAR, c, 472.64); near(b.d, 0.2, 0.04, `${name}, band under the top floor at ${c}`); assert.ok(Math.min(...b.tone) > 0.3, `band ${say(b)}`); assert.ok(side(NEAR, c, 472.84).d < 0.03 && side(NEAR, c, 472.46).d < 0.03, `${name}, height of the band at ${c}`);
  }
  for (const u of [1, 10.6, 24.8]) { near(down(NEAR, u, DEEP - 0.2, 464), 463.34, 0.04, `north, cover of the cornice at ${u}`); near(north(NEAR, u, 463.16).d, 0.27, 0.05, `north, moulding under it at ${u}`); assert.ok(north(NEAR, u, 463.55).d < 0.03 && north(NEAR, u, 462.95).d < 0.03, `north, height of the cornice at ${u}`); near(north(NEAR, u, 472.64).d, 0.2, 0.04, `north, band under the top floor at ${u}`); }
});

// Roller blinds as on the day of the photographs, share of the opening they cover: [floor, c of the window on the west side] or [floor, u of the bay's window]
const BLINDS = { west: [[4, -3.405, 1], [3, -3.405, 1], [1, -3.405, 1], [0, -3.405, 0.55], [1, -6.275, 0.92], [0, -6.275, 0.88], [1, -14.37, 0.65]], bays: [[1, 5.75, 0.55], [3, 19.44, 0.88], [2, 19.44, 0.25], [1, 19.44, 0.5], [0, 19.44, 0.65]] };
const blind = (L, k, m) => L.find(([f, a]) => f === k && a === m)?.[2] ?? 0;
/** A window: two or four casements with white stiles in a pale frame, a slab under it as wide as that frame (on the top floor the band round the house: `band`), a low guard of three thin bars between two plates on the frame, a grey blind over part of it. `side(d, y)` looks at the wall d m beside its middle. */
function windowIs(side, half, y0, y1, share, what, { leaves = 2, band = false } = {}) {
  const cut = y1 - (y1 - y0) * share, look = (d, y) => side(d, y);
  if (share > 0) { const h = look(0.2, y1 - 0.12); assert.ok(dark(h.tone) && h.d < -0.02 && h.d > -0.12, `${what}: no blind, ${say(h)}`); const f = look(0.2, cut + 0.1); assert.ok(dark(f.tone) && f.part !== 'glass', `${what}: the blind is too short, ${say(f)}`); }
  if (share < 0.8) { const y = (y0 + cut) / 2 + 0.05; for (let i = 0; i < leaves; i++) { const d = -half + ((2 * i + 1) * half) / leaves, h = look(d, y); assert.equal(h.part, 'glass', `${what}, leaf ${i + 1}: ${say(h)}`); assert.ok(h.d < -0.05 && h.d > -0.15, `${what}: glass at ${h.d.toFixed(2)}`); } for (let i = 1; i < leaves; i++) { const h = look(-half + (2 * i * half) / leaves, y); assert.ok(h.part === 'paint' && Math.min(...h.tone) > 0.45, `${what}, white stile ${i}: ${say(h)}`); } }
  for (const e of [-1, 1]) { const h = look(e * (half + 0.07), (y0 + y1) / 2); assert.ok(h.d > 0.01 && h.d < 0.1 && Math.min(...h.tone) > 0.4, `${what}: frame ${say(h)}`); assert.ok(Math.abs(look(e * (half + 0.35), (y0 + y1) / 2).d) < 0.03, `${what}: width of the frame`); }
  const s = look(0.1, y0 - 0.1); near(s.d, 0.2, 0.04, `${what}: slab under it`); assert.ok(band || grey(s.tone), `${what}: slab ${say(s)}`); if (!band) assert.ok(look(half + 0.11, y0 - 0.1).d > 0.15 && Math.abs(look(half + 0.22, y0 - 0.1).d) < 0.03 && look(0.1, y0 - 0.17).d > 0.15 && Math.abs(look(0.1, y0 - 0.26).d) < 0.03, `${what}: size of the slab`);
  for (const y of [0.1, 0.23, 0.36]) assert.ok([0, 0.004, -0.004, 0.008, -0.008].some((e) => { const h = look(0.1, y0 + y + e); return h.d > 0.06 && h.d < 0.12; }), `${what}: no bar of the guard ${y} over the sill`); for (const y of [0.17, 0.3]) assert.ok(look(0.1, y0 + y).d < 0.02, `${what}: the bars are too thick`);
  for (const e of [-1, 1]) { const h = look(e * (half + 0.07), y0 + 0.18); assert.ok(h.d > 0.065 && h.d < 0.12 && Math.max(...h.tone) < 0.3, `${what}: plate of the guard ${say(h)}`); }
}
test('ruchonnet19: on the west side four windows on every floor, blinds as in the photograph; the same rows on the east side', () => {
  for (const [k, f] of FLOORS.entries()) for (const c of COLUMNS) {
    windowIs((d, y) => west(NEAR, c + d, y), 0.58, f + 0.64, f + 2.17, blind(BLINDS.west, k, c), `west, floor ${k + 1}, ${c}`, { band: k > 3 });
    const e = east(NEAR, c + 0.25, f + 0.9); assert.ok(e.d < -0.01 && e.d > -0.3 && dark(e.tone), `east, floor ${k + 1}, ${c}: ${say(e)}`);
    for (const [name, side] of SIDES) { const h = side(FAR, c, f + 1.5); assert.ok(dark(h.tone), `far, ${name}, floor ${k + 1}, ${c}: ${say(h)}`); }
  }
  // ground storey: the same columns, and two slightly narrower windows under the loggias
  for (const c of COLUMNS) { assert.ok(west(NEAR, c + 0.25, 459.2).d < -0.01, `west, ground storey, ${c}`); assert.ok(west(NEAR, c + 0.55, 459.2).d < -0.01 && west(NEAR, c, 459.83).d > 0.03, `its size, ${c}`); }
  for (const c of [-11.32, -9.35]) { assert.equal(west(NEAR, c + 0.2, 459.2).part, 'glass', `under the loggias at ${c}`); for (const e of [-1, 1]) assert.ok(west(NEAR, c + e * 0.49, 459.5).d < -0.02 && west(NEAR, c + e * 0.56, 459.5).d > 0.03, `their width, ${c}`); }
});

test('ruchonnet19: in the middle of the west and the east side a column of loggias for two flats each, a rounded parapet with a deep slab on it before them', () => {
  for (const [name, side] of SIDES) for (const [k, f] of FLOORS.entries()) {
    const what = `${name}, loggia of floor ${k + 1}`, u = name === 'west' ? (d) => -d : (d) => LONG + d, top = k < 4 ? FLOORS[k + 1] - 0.3 : 474.6;
    for (const [lod, L] of LODS) {
      for (const c of [-11.6, mid + 0.3, -8.9]) { const h = side(L, c, f + 0.3); near(h.d, 0.4, 0.06, `${lod}, ${what}: parapet at ${c}`); assert.ok(pale(h.tone), `${lod}, ${what}: parapet ${say(h)}`); near(down(L, u(0.35), c, f + 1.2), f + 0.63, 0.06, `${lod}, ${what}: slab on the parapet`); }
      const h = side(L, -11.5, f + 1.5); assert.ok(lod === 'far' ? dark(h.tone) : h.d < -0.7 && h.d > -1.25, `${lod}, ${what}: not deep, ${say(h)}`);
    }
    for (const y of [0.49, 0.59]) near(side(NEAR, -10.9, f + y).d, 0.53, 0.05, `${what}: edge of the slab`); near(down(NEAR, u(-0.4), -11.4, f + 1.8), f, 0.05, `${what}: floor`); near(up(NEAR, u(-0.3), -11.4, f + 1), top, 0.12, `${what}: ceiling`);
    assert.ok(side(NEAR, -12.37, f + 0.3).d < 0.36 && side(NEAR, -12.37, f + 0.3).d > 0.05 && side(NEAR, -12.6, f + 0.3).d < 0.03, `${what}: the corners of the parapet are round`);
    for (const c of [-11.14, -9.21]) assert.equal(side(NEAR, c + 0.28, f + 1.4).part, 'glass', `${what}: door at ${c}, ${say(side(NEAR, c + 0.28, f + 1.4))}`);
    const wall = along(NEAR, [name === 'west' ? 0.45 : LONG - 0.45, mid - 0.75], f + 1.5, [0, 1]); near(wall.d, 0.75, 0.06, `${what}: sheet between the two flats`);
    for (const r of [0.74, 0.87, 1]) assert.ok([0, 0.005, -0.005].some((e) => { const h = side(NEAR, -9, f + r + e); return h.d > 0.2 && h.d < 0.55; }), `${what}: thin rail ${r} m over the floor`); for (const r of [0.8, 0.93]) assert.ok(side(NEAR, -8.8, f + r).d < 0.2, `${what}: nothing between the rails`);
  }
  for (const [name, side] of SIDES) for (const c of [-11.4, mid, -9]) { near(side(NEAR, c, 460.25).d, 0.53, 0.04, `${name}: the moulding of the cornice runs round the lowest loggia, ${c}`); near(side(NEAR, c, 460.34).d, 0.63, 0.04, `${name}: and so does its cover, ${c}`); }
  for (const c of [-11.4, -9.3]) assert.ok(red(west(NEAR, c, FLOORS[4] - 0.4).tone), `rolled red awning at ${c}: ${say(west(NEAR, c, FLOORS[4] - 0.4))}`);
});

test('ruchonnet19: two bays on the south front from the first floor to a terrace on the top one, a window of four leaves on each floor', () => {
  for (const [i, [a, b, m]] of BAYS.entries()) {
    for (const [lod, L] of LODS) {
      for (const f of FLOORS.slice(0, 4)) for (const [u, y] of [[a + 0.25, f + 1.4], [b - 0.25, f + 1.4], [m, f + 2.6]]) { const h = south(L, u, y, 2); near(h.d, 1.4, 0.05, `${lod}, bay ${i + 1} at ${u}, ${y}`); assert.ok(pale(h.tone), `${lod}, bay ${i + 1}: ${say(h)}`); }
      near(up(L, m, 0.8, 458.6), 460.05, 0.06, `${lod}, underside of bay ${i + 1}`); near(down(L, m, 1.42, 474), 472.72, 0.05, `${lod}, parapet of bay ${i + 1}`); near(down(L, m, 0.85, 474), 472.1, 0.05, `${lod}, terrace on bay ${i + 1}`);
    }
    for (const [k, f] of FLOORS.slice(0, 4).entries()) { windowIs((d, y) => { const h = south(NEAR, m + d, y, 3); return { ...h, d: h.d - 1.4 }; }, 1.035, f + 0.64, f + 2.17, blind(BLINDS.bays, k, m), `bay ${i + 1}, floor ${k + 1}`, { leaves: 4, band: k === 0 }); assert.ok(dark(south(FAR, m + 0.3, f + 1.5, 2).tone), `far, bay ${i + 1}, floor ${k + 1}`); }
    assert.ok([0, 0.02, -0.02].some((e) => south(NEAR, m, 473.13 + e, 3).d > 1.2), `rail of the terrace on bay ${i + 1}`);
    for (const u of [a + 0.15, m, b - 0.15]) { near(south(NEAR, u, 461.09, 3).d, 1.6, 0.05, `string course under the lowest window of bay ${i + 1} at ${u}`); near(south(NEAR, u, 460.28, 3).d, 1.47, 0.04, `moulding at the foot of bay ${i + 1} at ${u}`); near(south(NEAR, u, 460.13, 3).d, 1.4, 0.03, `foot of bay ${i + 1} at ${u}`); }
  }
});

const FRONTS = [[0.4, 3.9], [8.1, 17.5], [21.75, 25.9]];
test('ruchonnet19: between and beside the bays three balconies on every floor behind blue-grey sheets, the outer ones run round the corners; a fourth along the whole ground storey', () => {
  for (const [lod, L] of LODS) {
    for (const f of FLOORS) for (const [i, [a, b]] of FRONTS.entries()) {
      for (const u of [a, (a + b) / 2 + 0.17, b]) { const h = south(L, u, f + 0.5); near(h.d, 2.4, 0.06, `${lod}, balcony ${i + 1}, ${f}: sheet at ${u}`); assert.ok(sheet(h.tone), `${lod}, balcony ${i + 1}: ${say(h)}`); }
      near(down(L, (a + b) / 2, 1.9, f + 0.9), f, 0.05, `${lod}, floor of balcony ${i + 1}`); near(up(L, (a + b) / 2, 1.2, f - 2), f - 0.22, 0.12, `${lod}, underside of balcony ${i + 1}`);
    }
    for (const f of FLOORS) { const l = along(L, [-5, 1.6], f + 0.5, [1, 0]), r = along(L, [31, 1.6], f + 0.5, [-1, 0]); near(5 - l.d, 0.81, 0.08, `${lod}, west end of the balcony, ${f}`); near(31 - r.d, 26.32, 0.12, `${lod}, east end of the balcony, ${f}`); assert.ok(sheet(l.tone) && sheet(r.tone), `${lod}, ends: ${say(l)}, ${say(r)}`); near(5 - along(L, [-5, 0], f + 0.5, [1, 0]).d, 0.52, 0.1, `${lod}, it slants towards the wall`); }
    for (const u of [0.4, 3.5, 6, 10, 13.4, 20, 24.4]) { const h = south(L, u, 458.1); near(h.d, 2.4, 0.06, `${lod}, ground storey: sheet at ${u}`); assert.ok(sheet(h.tone), `${lod}, ground storey: ${say(h)}`); near(down(L, u, 1.9, 458.5), 457.66, 0.05, `${lod}, its floor at ${u}`); }
  }
  // near: a rail over the sheets, darker than they are; the sheets reach down to the floor, under them a dark slot and the slab's edge, only a little lighter; posts one hardly sees
  for (const f of FLOORS) for (const u of [2.3, 11, 24]) {
    assert.ok([0, 0.015, -0.015, 0.03].some((e) => Math.abs(south(NEAR, u, f + 1.06 + e).d - 2.4) < 0.08), `rail at ${u}, ${f}`); assert.ok(south(NEAR, u + 0.1, f + 0.97).d < 1.4, `gap under the rail at ${u}, ${f}`);
    { const r = south(NEAR, u, f + 1.06), s = south(NEAR, u, f + 0.03); assert.ok(sheet(s.tone) && Math.abs(s.d - 2.4) < 0.05, `foot of the sheet at ${u}, ${f}: ${say(s)}`); assert.ok(r.tone[1] < 0.75 * s.tone[1], `the rail is darker: ${say(r)}`); }
    for (const y of [-0.1, -0.18]) { const edge = south(NEAR, u, f + y); assert.ok(edge.d > 2.25 && edge.d < 2.42 && edge.tone[1] > 0.18 && edge.tone[1] < 0.27, `edge of the slab at ${u}: ${say(edge)}`); } assert.ok(south(NEAR, u, f - 0.045).d < 2.33, `slot under the sheet at ${u}`);
  }
  { const p = Array.from({ length: 121 }, (_, i) => south(NEAR, 8.6 + i * 0.012, 463.9)).filter((h) => h.d > 2.405); assert.ok(p.length > 0 && p.length < 12 && p.every((h) => h.tone[1] < 0.27 && h.tone[1] > 0.17), `posts: ${p.length}, ${p[0] && say(p[0])}`); }
  for (const f of [457.66, ...FLOORS]) for (const u of [2.08, 9.44, 12.93, 16.2, 23.6]) { const h = south(NEAR, u + 0.2, f + 1.6, 2); assert.ok(h.part === 'glass' && h.d < -0.05 && h.d > -0.3, `window behind the balcony at ${u}, ${f}: ${say(h)}`); }
  // between two posts the slot is dark, at every post a pale fixing closes it
  for (const f of FLOORS) for (const [u, open] of [[9.165, false], [9.77, true], [12.81, false], [13.42, true]]) { const h = south(NEAR, u + 0.04, f - 0.045); assert.equal(h.d < 2.33, open, `slot under the sheet at ${u}, ${f}: ${say(h)}`); }
  // the awnings: rolled ones of a faded red with a pale end piece, three before the middle balcony (the seams at 10.9 and 15.35 m), one at each end; the eastern one of the middle is let down. Two cranks hang from them
  { const roll = (u, k) => red(south(NEAR, u, FLOORS[k - 1] - 0.27).tone); for (const u of [-0.15, 1.6, 3.4, 8.45, 10.7, 11.1, 13, 15.2, 22.2, 25.9]) assert.ok(roll(u, 4), `rolled awning at ${u}: ${say(south(NEAR, u, FLOORS[3] - 0.27))}`); for (const u of [-0.45, 3.62, 8.15, 10.89, 21.85]) assert.ok(!roll(u, 4), `no awning at ${u}: ${say(south(NEAR, u, FLOORS[3] - 0.27))}`); }
  for (const u of [15.6, 17.35]) assert.ok(red(south(NEAR, u, 468.72).tone), `the awning let down reaches ${u}`); for (const u of [15.2, 17.62]) assert.ok(!red(south(NEAR, u, 468.72).tone), `the awning let down is too long: ${u}`);
  for (const [u, y0, y1] of [[10.9, 467.6, 468.85], [21.75, 464.9, 466]]) for (const y of [y0 + 0.05, (y0 + y1) / 2, y1 - 0.05]) { const h = Array.from({ length: 9 }, (_, i) => south(NEAR, u - 0.04 + i * 0.01, y)).reduce((a, b) => (b.d > a.d ? b : a)); assert.ok(h.d > 2.1 && h.d < 2.4 && Math.min(...h.tone) > 0.2, `crank at ${u}, ${y}: ${say(h)}`); }
  // the screens beside the terraces are a paler, plainer grey than the sheets; the downpipe stands at the front corner of the eastern bay
  { const h = along(NEAR, [7.2, 0.7], 473.4, [1, 0]); near(h.d, 0.63, 0.05, 'screen beside the terrace'); assert.ok(h.tone[0] / h.tone[2] > 0.75 && h.tone[0] > 0.165 && h.tone[2] < 0.26, `screen ${say(h)}`); }
  for (const y of [462, 465, 468, 470.5]) { const h = along(NEAR, [17.2, 1.43], y, [1, 0]); assert.ok(h.d > 0.3 && h.d < 0.45 && dark(h.tone), `downpipe at the corner of the bay, ${y}: ${say(h)}, ${h.d.toFixed(2)}`); }
  for (const u of [10, 13]) { assert.ok(red(south(NEAR, u, 468.94).tone), `rolled awning at ${u}: ${say(south(NEAR, u, 468.94))}`); assert.ok(!red(south(NEAR, u, 468.86).tone) && south(NEAR, u, 468.86).d > 2, `pale bar under it at ${u}`); }
  { const h = south(NEAR, 16.8, 468.72); assert.ok(red(h.tone) && h.d > 2.5 && h.d < 3.4, `awning let down: ${say(h)}`); }
});

test('ruchonnet19: to the street behind two closed bays from the second floor up with French windows, a band under them, a parapet on top', () => {
  for (const [i, [a, b]] of [[3.87, 8.05], [17.57, 21.7]].entries()) {
    const m = (a + b) / 2;
    for (const [lod, L] of LODS) {
      for (const f of FLOORS.slice(1, 4)) for (const u of [a + 0.25, b - 0.25]) { const h = north(L, u, f + 1.4); near(h.d, 1, 0.06, `${lod}, north bay ${i + 1} at ${u}, ${f}`); assert.ok(pale(h.tone), `${lod}, north bay ${i + 1}: ${say(h)}`); }
      near(up(L, m, DEEP - 0.5, 459), 462.95, 0.06, `${lod}, underside of north bay ${i + 1}`); near(down(L, m, DEEP - 1.05, 474), 472.76, 0.06, `${lod}, its parapet`); near(down(L, m, DEEP - 0.45, 474), 472.15, 0.08, `${lod}, its terrace`);
      assert.ok(dark(north(L, m + 0.4, 468.3).tone), `${lod}, its window`);
    }
    for (const f of FLOORS.slice(1, 4)) { for (const y of [0.35, 1.9]) { const h = north(NEAR.filter((t) => t.part !== 'bars'), m + 0.3, f + y); assert.ok(h.part === 'glass' && h.d < 0.95 && h.d > 0.6, `French window of north bay ${i + 1}, ${f + y}: ${say(h)}`); } near(north(NEAR, m, f - 0.08).d, 1.2, 0.05, `ledge before it, ${f}`); }
  }
  for (const f of FLOORS) for (const u of [2.2, 9.42, 11.6, 14.04, 16.22, 23.44]) { const h = north(NEAR, u + 0.25, f + 1.5); assert.ok(h.part === 'glass' && h.d < -0.08, `north window at ${u}, ${f}: ${say(h)}`); }
});

test('ruchonnet19: a hipped roof with a flat middle and a skylight, eaves 0.6 m before the walls', () => {
  // (tiles from the laser: all four slopes rise 0.256 per metre)
  for (const [lod, L] of LODS) {
    for (const [u, c, y] of [[12.52, -18.46, 475.63], [17.36, -19.3, 475.42], [4.72, -15.3, 476.32], [21.3, -15.3, 476.22], [3.1, -12.72, 475.91], [2.82, -10, 475.86], [22.5, -11.6, 475.91], [2.4, -4.18, 475.75], [12.8, -5.3, 476.49], [23.9, -4.46, 475.54], [7.58, -2.7, 475.82], [13.5, -2.7, 475.82], [13.5, -0.5, 475.24], [25.32, -12.72, 475.23]]) near(down(L, u, c), y, 0.08, `${lod}, tiles at ${u}, ${c}`);
    for (const [u, c] of [[7.5, -12.8], [17.8, -9], [17.8, -12.5]]) near(down(L, u, c), 476.97, 0.06, `${lod}, flat middle at ${u}, ${c}`); near(down(L, 12.7, -10.2), 477.15, 0.08, `${lod}, skylight`);
    for (const [u, c] of [[-0.42, -10], [26.1, -10], [12.8, 0.5], [12.8, -21.1]]) near(down(L, u, c), 474.98, 0.1, `${lod}, eaves at ${u}, ${c}`); for (const [u, c] of [[-0.7, -5], [26.4, -5], [12.8, -21.4]]) assert.ok(down(L, u, c) < 474, `${lod}: the roof is too wide at ${u}, ${c}`);
    for (const [u, c, y] of [[17.3, -16.2, 477.31], [8.7, -8.2, 477.8]]) near(down(L, u, c), y, 0.1, `${lod}, on the roof at ${u}, ${c}`);
  }
  const glass = NEAR.filter((t) => t.part === 'glass' && t[1] > 476.5); assert.ok(glass.length >= 20, 'panes of the skylight');
  for (const [u, c, y] of [[8.24, -5.3, 476.95], [4.5, -10.77, 476.75], [4.5, -9.77, 476.75], [21.4, -9.9, 476.75]]) near(down(NEAR, u, c), y, 0.12, `on the roof at ${u}, ${c}`);
  { const h = west(NEAR, -5, 474.64); near(h.d, 0.45, 0.1, 'white board of the eaves'); assert.ok(Math.min(...h.tone) > 0.45, `white board: ${say(h)}`); const g = west(NEAR, -5, 474.86); assert.ok(g.d > 0.4 && dark(g.tone), `dark edge over it: ${say(g)}`); }
});

test('ruchonnet19: triangles face outside, nothing flickers, the budget holds', () => {
  const made = Object.fromEntries(['near', 'far'].map((lod) => { const B = new Builder(); H.build(B, { lod }); return [lod, B]; }));
  assert.ok(made.near.triangles <= 20_000 && made.near.triangles > 5000, `near ${made.near.triangles}`); assert.ok(made.far.triangles <= 1500, `far ${made.far.triangles}`);
  for (const [lod, B] of Object.entries(made)) for (const [m, p] of Object.entries(B.parts)) if (p.pos.length) assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${lod}, ${m}`);
  const P = Object.fromEntries(Object.entries(made.near.parts).filter(([m, p]) => p.pos.length && m !== 'bars').map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }]));
  assert.deepEqual(flicker(P, { ground: 453 }).map((e) => `${e.area.toFixed(2)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 8), []);
});

test('ruchonnet19: nobody rides through its walls, under the balconies the garden is free', () => {
  const g = (u, c) => { const [x, z] = at(u, c); return [x, z, hf.getHeight(x, z)]; }, hit = (u, c, y) => { const [x, z] = at(u, c); return world.collide(x, z, 0.3, y, {}).hit; };
  for (const [u, c, du, dc] of [[6, 0, 0, 1], [13, 0, 0, 1], [20, 0, 0, 1], [0, -5, -1, 0], [0, -14, -1, 0], [LONG, -5, 1, 0], [LONG, -14, 1, 0], [6, DEEP, 0, -1], [13, DEEP, 0, -1], [21, DEEP, 0, -1]]) {
    const y = g(u + du * 1.3, c + dc * 1.3)[2]; assert.ok(hit(u + du * 0.15, c + dc * 0.15, y), `through the wall at ${u}, ${c}`); assert.ok(!hit(u + du * 0.85, c + dc * 0.85, y), `stopped before the wall at ${u}, ${c}`);
  }
  for (const u of [2, 6, 13, 20, 23]) { const [x, z, y] = g(u, 1.6); near(world.groundAt(x, z, y + 0.5, {}).y, y, 0.05, `garden under the balcony at ${u}`); assert.ok((world.ceilingAt(x, z, y + 0.2) ?? Infinity) > y + 2.5, `head room at ${u}`); }
});
