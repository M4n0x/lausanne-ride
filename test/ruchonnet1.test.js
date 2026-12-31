// Avenue Louis-Ruchonnet 1, the former hotel at the east end of the row over the station square, with the low rounded house at its tip (w35: the old survey drew one plain beige block under a slate-grey look, up to 1.3 m before the real walls).
// Outline, roofs, eaves, the curve of the bay and of the tip: laser survey of 2025. Fronts: free photographs, each wall laid flat with a camera solved on the laser's corners - south side December 2019 (3 cm a pixel), avenue, east wall and tip 1985 and 2024,
// ground floor of the tip December 2026, south side of the tip December 2019 (behind a scaffold's net) and June 2023. Assumed: ground floor along the avenue (no picture shows it; the address stands at its middle axis), third window of the tip's south side
// (hidden in both pictures; it lies half way between the two that show), base of the tip. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { loadWorld } from '../src/robot/load-world.js';
import { triangles, axes, look } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { rider } from './riding.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { GROOVED, LOUVRE, SQUARED } from '../src/world/hero-palud/facade.js';

const H = KNOWN.ruchonnet1, NEAR = triangles(H, 'near'), FAR = triangles(H, 'far'), LODS = [['near', NEAR], ['far', FAR]], { world, heightfield: hf } = await loadWorld();
// Frame: u east along the south front, c out of it to the square. Walls, walked with the outside on the right hand
const RAD = Math.PI / 180, dir = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)], F = axes([-518.36, -403.98], dir(22.1), [-dir(22.1)[1], dir(22.1)[0]]);
const WEST = [[0, 0], [16.14, 0]], EAST = [[18.19, 0.96], [39, 0.855]], GABLE = [[39, 0.855], [40.458, -7.344]], AVENUE = [[40.458, -7.344], [0, -14.46]], TIP_S = [[39, 0.855], [57.386, 0.98]], TIP_N = [[57.847, -4.34], [40.458, -7.344]], R = 2.68, MID = [57.386, -1.7];
const on = (wall) => (L, s, y, from) => F.meet(L, wall, s, y, from), west = on(WEST), east = on(EAST), gable = on(GABLE), avenue = on(AVENUE), tipS = (L, u, y, from) => F.meet(L, TIP_S, u - 39, y, from), tipN = on(TIP_N);
/** The round end, s m along it from its south side. */
const round = (L, s, y, from) => { const a = 90 * RAD - s / R, p = [MID[0] + R * Math.cos(a), MID[1] + R * Math.sin(a)], t = [Math.sin(a), -Math.cos(a)]; return F.meet(L, [[p[0] - t[0], p[1] - t[1]], [p[0] + t[0], p[1] + t[1]]], 1, y, from); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`), say = (h) => `${h.part}/${h.pat} at ${h.d.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`;
const cream = ([r, g, b]) => b > 0.24 && g > 0.36 && r / b < 1.85 && r > g, pale = ([r, g, b]) => b > 0.36 && r / b < 1.5, wood = ([r, g, b]) => r < 0.35 && r > 1.6 * b && r > 0.06, rust = ([r, g, b]) => r > 2 * b && r > 0.08 && r < 0.4, dark = ([r, g, b]) => Math.max(r, g, b) < 0.16, rock = (h) => h.part === 'stone' && h.pat === SQUARED;
const solid = NEAR.filter((t) => t.part !== 'bars' && t.part !== 'pane'), bars = NEAR.filter((t) => t.part === 'bars');
const FIRST = [455.83, 457.85], SECOND = [458.99, 460.95], THIRD = [462.12, 464.03], GROUND = [452.57, 454.63], W6 = [0.75, 3.45, 6.2, 8.9, 11.6, 14.3], E4 = [3.325, 6.775, 10.21, 18.01], AX = Array.from({ length: 13 }, (_, k) => 2.1 + 3.13 * k);

test('ruchonnet1: cream walls on their lines, over a base of squared stone', () => {
  assert.ok(H, 'no model of the house');
  for (const [lod, L] of LODS) {
    for (const y of [456.9, 460, 463.1]) {
      for (const s of [2.1, 4.82, 7.55, 10.25, 12.95]) { const h = west(L, s, y); near(h.d, 0, 0.05, `${lod}, south wall at ${s}, ${y}`); assert.ok(pale(h.tone), `${lod}, south wall at ${s}: ${say(h)}`); }
      for (const s of [5.05, 8.5, 16.2, 20.2]) { const h = east(L, s, y); near(h.d, 0, 0.05, `${lod}, south wall, east part at ${s}, ${y}`); assert.ok(pale(h.tone), `${lod}, east part at ${s}: ${say(h)}`); }
    }
    for (const s of [0.7, 4.2, 7.7]) near(gable(L, s, 463.1).d, 0, 0.07, `${lod}, wall over the low house at ${s}`);
    for (const s of [3.66, 6.79, 9.8, 16.1, 25.6]) near(avenue(L, s, 460).d, 0, 0.05, `${lod}, wall to the avenue at ${s}`);
    for (const s of [2.1, 4.82, 10.25]) { const h = west(L, s, 449.9); near(h.d, 0, 0.08, `${lod}, base at ${s}`); assert.ok(rock(h), `${lod}, base of squared stone at ${s}: ${say(h)}`); } for (const s of [5, 8.4]) assert.ok(rock(east(L, s, 449.9)), `${lod}, base, east part at ${s}: ${say(east(L, s, 449.9))}`);
  }
  // under the stone a rendered foot, over it a plinth that stands out, the ground floor in grooves up to a string course; nothing of the grooves over it
  for (const [side, s] of [[west, 4.82], [west, 10.25], [east, 5.05], [east, 8.5]]) { const f = side(NEAR, s, 448), p = side(NEAR, s, 451.4), g = side(NEAR, s, 453.3), c = side(NEAR, s, 455.28), w = side(NEAR, s, 457); assert.ok(!rock(f) && cream(f.tone), `foot: ${say(f)}`); assert.ok(p.d > 0.02 && p.d < 0.12 && cream(p.tone), `plinth: ${say(p)}`); assert.equal(g.pat, GROOVED, `ground floor at ${s}: ${say(g)}`); assert.ok(c.d > 0.06 && c.d < 0.25, `string course: ${say(c)}`); assert.notEqual(w.pat, GROOVED); }
});

/** A window of the tall house: two leaves of brown wood behind a deep reveal, a pale frame round it, a sill, before it (not on the ground floor) a guard of wrought iron, bent out. */
function windowIs(side, [y0, y1], what, { half = 0.555, guard = true, deep = 0.24, frame = true } = {}) {
  const y = y0 + 0.8; for (const e of [-0.27, 0.27]) { const h = side(solid, e, y); assert.equal(h.part, 'glass', `${what}: ${say(h)}`); near(h.d, -deep, 0.06, `${what}: glass`); }
  const m = side(solid, 0, y); assert.ok(m.part === 'paint' && wood(m.tone) && m.d < -0.1, `${what}: no brown stile in the middle, ${say(m)}`); for (const e of [-half + 0.04, half - 0.04]) { const h = side(solid, e, y); assert.ok(h.part === 'paint' && wood(h.tone), `${what}: no brown frame at its edge, ${say(h)}`); }
  for (const q of [-1, 1]) { const h = side(solid, q * (half + (frame ? 0.1 : 0.045)), y); assert.ok(frame ? h.d > 0.035 && h.d < 0.14 : h.d > -0.09 && h.d < -0.05 && h.pat !== GROOVED, `${what}: ${frame ? 'frame round it' : 'smooth field round it, set back, no frame'}, ${say(h)}`); assert.ok(cream(h.tone), `${what}: ${say(h)}`); } for (const h of [y0 + 0.06, y1 - 0.06]) assert.ok(side(solid, 0.3, h).d < -0.05, `${what}: height of the opening at ${h}`); assert.ok(side(solid, 0.3, y1 + 0.05).d > (frame ? -0.01 : -0.09), `${what}: it is too high`);
  const s = side(solid, 0.4, y0 - 0.04); assert.ok(frame ? s.d > 0.05 && s.d < 0.24 : s.d > -0.02 && s.d < 0.06, `${what}: sill, ${say(s)}`);
  if (guard) { const b = side(bars, 0.02, y0 + 0.25); near(b.d, 0.16, 0.04, `${what}: guard`); assert.ok(b.pat === 3 && rust(b.tone), `${what}: guard of rusty iron, ${say(b)}`); assert.ok(side(bars, 0.02, y0 + 0.44).d > 0.1 && !(side(bars, 0.02, y0 + 0.52).d > 0), `${what}: it is 0.47 m high`); } else assert.ok(!(side(bars, 0.1, y0 + 0.4).d > 0), `${what}: a guard on the ground floor`);
}
test('ruchonnet1: windows of three storeys at the axes of the photograph, those of the first under round hoods, of the second under straight ones; plainer ones on the ground floor', () => {
  for (const [name, side, S] of [['west part', west, W6], ['east part', east, E4]]) for (const s of S) {
    const at = (L, e, y) => side(L, s + e, y); for (const [k, y] of [FIRST, SECOND, THIRD].entries()) { windowIs(at, y, `${name}, floor ${k + 1}, ${s}`); const h = side(FAR, s, y[0] + 1); assert.ok(dark(h.tone), `far, ${name}, floor ${k + 1}, ${s}: ${say(h)}`); }
    windowIs(at, GROUND, `${name}, ground floor, ${s}`, { guard: false, frame: false }); for (const e of [-0.7, 0.7]) if (s + e > 0 && s + e < 20.6) { const h = at(solid, e, 453.32); assert.ok(h.pat === GROOVED && Math.abs(h.d) < 0.01, `${name}, ${s}: the grooves reach to 0.64 m from the axis, ${say(h)}`); }
    // hood of the first floor: a level cornice with a low arch on it, hollow under the arch
    for (const e of [-1, 0, 1]) near(at(solid, e, 458.29).d, 0.28, 0.05, `${name}, ${s}: cornice of the hood at ${e}`); near(at(solid, 0, 458.69).d, 0.3, 0.05, `${name}, ${s}: crown of the arch`); { const h = at(solid, 0, 458.48); assert.ok(h.d > 0.04 && h.d < 0.18, `${name}, ${s}: hollow under the arch, ${say(h)}`); } assert.ok(at(solid, 0.85, 458.68).d < 0.06 && at(solid, -0.85, 458.68).d < 0.06, `${name}, ${s}: it is an arch`); assert.ok(at(solid, 1.2, 458.29).d < 0.05, `${name}, ${s}: the hood is too long`);
    for (const e of [-0.95, 0, 0.95]) near(at(solid, e, 461.34).d, 0.25, 0.05, `${name}, ${s}: straight hood of the second floor at ${e}`); assert.ok(at(solid, 0, 461.52).d < 0.2, `${name}, ${s}: it is straight`);
  }
});

test('ruchonnet1: in the base arched windows with shutters of salmon slats, some shut', () => {
  for (const s of W6.slice(1)) {
    const shut = s === 6.2 || s === 14.3, h = west(solid, s + 0.2, 450); if (shut) assert.ok(h.pat === LOUVRE && h.d < 0 && h.tone[0] > 1.4 * h.tone[2], `shut at ${s}: ${say(h)}`); else assert.ok(h.part === 'glass' && h.d < -0.15, `window of the base at ${s}: ${say(h)}`);
    assert.ok(west(solid, s, 450.86).d < 0 && west(solid, s + 0.5, 450.9).d > -0.02, `its arch at ${s}`); const b = west(solid, s, 448.95); assert.ok(!rock(b) && b.d < 0.12 && cream(b.tone), `pale block under it at ${s}: ${say(b)}`);
    assert.ok(dark(west(FAR, s, 450.2).tone) || west(FAR, s, 450.2).tone[0] > 1.4 * west(FAR, s, 450.2).tone[2], `far, window of the base at ${s}`);
  }
  assert.ok(rock(west(solid, W6[0], 450)), 'none under the first axis: the yard wall of the neighbour stands before it');
  // east part: a tall arched door, a window over a slab, a shut one between them, doors under the last axis, small windows of the cellar
  for (const [s, y] of [[3.4, 448.6], [17.86, 448.9]]) assert.ok(east(solid, s, y).d < -0.1, `door at ${s}`); for (const s of [3.22, 17.86]) for (const [y, what] of [[450.3, 'board over the pane'], [449.1, 'pane'], [448, 'board under it']]) { const h = east(solid, s + 0.2, y); assert.ok(what === 'pane' ? h.part === 'glass' : wood(h.tone), `door at ${s}, ${what}: ${say(h)}`); } { const h = east(solid, 6.78 + 0.2, 450); assert.ok(h.pat === LOUVRE, `shut window: ${say(h)}`); } assert.ok(east(solid, 10.0 + 0.2, 450).d < -0.1, 'window over the slab'); 
});

test('ruchonnet1: a bay curves out where the front steps forward: three lights of leaded glass on four floors, the middle one the widest', () => {
  const LIGHTS = [[[16.587, 0.443], [17.039, 0.711]], [[17.319, 0.822], [18.32, 0.96]], [[18.64, 0.958], [19.15, 0.955]]], ROWS = [[450.93, 453.03], [454.07, 456.12], [457.55, 459.28], [460.98, 463.02], [463.3, 464]];
  for (const [i, f] of LIGHTS.entries()) { const l = Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]); for (const [a, b] of ROWS) { const hits = [0.31, 0.5, 0.67].flatMap((k) => [0.3, 0.55, 0.72].map((q) => F.meet(solid, f, l * k, a + (b - a) * q))); const g = hits.filter((h) => h.part === 'glass'); assert.ok(g.length > 5, `light ${i + 1} at ${a}: ${say(hits[4])}`); for (const h of g) near(h.d, -0.24, 0.07, `depth of light ${i + 1} at ${a}`); assert.ok(dark(F.meet(FAR, f, l / 2, (a + b) / 2).tone), `far, light ${i + 1} at ${a}`); } }
  for (const [lod, L] of LODS) for (const [a, b] of [[LIGHTS[0][1], LIGHTS[1][0]], [LIGHTS[1][1], LIGHTS[2][0]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), h = F.meet(L, [a, b], l / 2, 455); near(h.d, 0, lod === 'near' ? 0.07 : 0.16, `${lod}, post between the lights`); assert.ok(cream(h.tone), `${lod}, post between the lights: ${say(h)}`); }
  // sills and cornices run round it: under the lowest lights, between the floors; on the second band a flat arch
  const f = LIGHTS[1], l = Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1]); for (const y of [450.8, 454.01, 456.7, 459.95]) for (const [q, m] of [[LIGHTS[0], 0.26], [f, l / 2]]) { const h = F.meet(solid, q, m, y); assert.ok(h.d > 0.05 && h.d < 0.4, `band at ${y}: ${say(h)}`); } { const h = F.meet(solid, f, 18 - f[0][0], 457.22); assert.ok(h.d > 0.12, `crown of the flat arch: ${say(h)}`); } assert.ok(F.meet(solid, LIGHTS[2], 0.4, 457.25).d < 0.06, 'the arch ends beside it');
  assert.ok(F.down(NEAR, 17.4, 1.5, 452) < 448, 'nothing stands before its foot');
  // it begins a hand's breadth round the corner: the grooves of the ground floor and the string course run on over the first piece of the curve; sills only under the lights, the two hoods reach farther
  const G = [[16.14, 0], [16.366, 0.264]], MUL = [[LIGHTS[0][1], LIGHTS[1][0]], [LIGHTS[1][1], LIGHTS[2][0]]], over = (q, m, y) => F.meet(solid, q, m, y); for (const y of [452.2, 453.4]) { const h = over(G, 0.16, y); assert.ok(h.pat === GROOVED && Math.abs(h.d) < 0.03, `grooves run on at ${y}: ${say(h)}`); } assert.ok(over(G, 0.16, 455.28).d > 0.06, 'string course runs on');
  for (const y of [450.8, 454.01, 457.5, 460.91]) { assert.ok(over(G, 0.16, y).d < 0.05, `sill at ${y} begins too early: ${say(over(G, 0.16, y))}`); const h = east(solid, 1.42, y); assert.ok(h.d < 0.05, `sill at ${y} ends too late: ${say(h)}`); } for (const y of [456.7, 459.95]) assert.ok(over(G, 0.3, y).d > 0.1, `hood at ${y} begins before the lights`);
  for (const q of LIGHTS) { const m = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 2; assert.ok(over(q, m, 453.88).d > 0.03, 'a small block hangs under the sill of every light'); assert.ok(over(q, m, 456.45).d < 0.06, 'none under the hood there'); } for (const q of MUL) { const m = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 2, h = over(q, m, 456.45); assert.ok(h.d > 0.08, `the arch stands on brackets over the posts: ${say(h)}`); assert.ok(over(q, m, 453.88).d < 0.03, 'none under a post'); }
  // the stone of the base runs on under it; its cellar opening is closed: a shallow niche, no hole
  for (const y of [448.6, 449.6, 450.4]) assert.ok(rock(over(f, 0.12, y)), `base under the bay at ${y}: ${say(over(f, 0.12, y))}`); for (const h of [over(f, 0.5, 448.95), east(solid, 13.66, 448.9)]) assert.ok(!dark(h.tone) && h.d < -0.04 && h.d > -0.2, `closed opening of the cellar: ${say(h)}`);
});

test('ruchonnet1: the stairs have two columns of small windows, each a step higher than its neighbour', () => {
  const A = [[450.95, 452.78], [454.75, 456.25], [457.95, 459.35], [461.2, 463], [463.35, 464]], B = [[450.95, 452.1], [454.15, 455.6], [457.35, 458.7], [460.55, 463], [463.35, 464]];
  for (const [s, ROWS] of [[13.16, A], [14.435, B]]) for (const [a, b] of ROWS) { for (const q of [0.28, 0.72]) for (const e of [-0.2, 0.2]) { const h = east(solid, s + e, a + (b - a) * q); assert.ok(h.d < -0.12, `window of the stairs at ${s}, ${a}: ${say(h)}`); } assert.ok(east(solid, s + 0.2, a - 0.06).d > 0 && east(solid, s, b + 0.06).d > -0.01, `its height at ${s}, ${a}`); assert.ok(dark(east(FAR, s, (a + b) / 2).tone), `far, window of the stairs at ${s}, ${a}`); }
  for (const [s, y] of [[13.16, 456.85], [14.435, 456.2], [13.16, 459.88], [14.435, 459.24]]) { const h = east(solid, s, y); assert.ok(h.d > 0.12, `hood over a window of the stairs at ${s}, ${y}: ${say(h)}`); } assert.ok(east(solid, 13.8, 455.28).d < 0.08, 'the string course stops before them');
});

test('ruchonnet1: a cornice on scroll consoles runs round the roof, its edge where the laser has it', () => {
  // edge of the gutter: south, round the bay, east over the low house, avenue
  const EDGE = [[4, 0.68], [12, 0.68], [17.56, 1.61], [22, 1.66], [34, 1.62], [39.6, 1.6], [40.6, -3.4], [41.2, -7.0], [33, -9.31], [20, -11.63], [6, -14.09]], OUT = [[0, 1], [0, 1], [-0.19, 0.98], [0, 1], [0, 1], [0, 1], [0.985, 0.17], [0.985, 0.17], [0.17, -0.985], [0.17, -0.985], [0.17, -0.985]];
  for (const [lod, L] of LODS) for (const [i, [u, c]] of EDGE.entries()) { const [a, b] = OUT[i]; near(F.down(L, u - 0.06 * a, c - 0.06 * b, 470), 465, 0.07, `${lod}, gutter at ${u}, ${c}`); assert.ok(F.down(L, u + 0.09 * a, c + 0.09 * b, 470) < 464.2, `${lod}: the cornice stands out too far at ${u}, ${c}`); }
  for (const [lod, L] of LODS) for (const [u, c, y] of [[4.29, -7.8, 464.84], [7.49, -4.28, 464.75], [14.42, -4.38, 464.87], [24.73, -4, 464.81], [24.73, -7.65, 464.82], [35.04, -4.27, 464.79], [38.32, -4.24, 464.97]]) near(F.down(L, u, c, 470), y, 0.1, `${lod}, roof at ${u}, ${c}`); // (it falls a hand's breadth from its edge to the middle)
  // south, east part: places of the consoles read off the photograph; between them the frieze lies back; over each a small block
  const S = [-0.42, 0.08, 0.63, 2.58, 3.28, 4.03, 6.03, 6.73, 7.48, 9.4, 9.9, 10.4, 13.6, 14.4, 15.2, 17.2, 18.1].map((e) => e + 1.81), KEYS = [1.52, 4.97, 8.4, 16.2].map((e) => e + 1.81);
  for (const s of S) { const h = east(solid, s, 464.38), k = east(solid, s, 464.05), b = east(solid, s, 464.57); assert.ok(h.d > 0.2 && h.d < 0.5, `console at ${s}: ${say(h)}`); assert.ok(k.d > 0.03 && k.d < h.d - 0.05, `it narrows downwards at ${s}: ${say(k)}`); assert.ok(b.d > h.d - 0.02, `block over it at ${s}`); } for (let i = 3; i < 16; i++) if (S[i + 1] - S[i] < 1) assert.ok(east(solid, (S[i] + S[i + 1]) / 2, 464.38).d < 0.12, `between the consoles at ${S[i]}`);
  for (const s of KEYS) assert.ok(east(solid, s, 464.38).d > 0.15, `key over the window at ${s}: ${say(east(solid, s, 464.38))}`); for (const s of W6) for (const e of [-0.95, 0.95]) if (s + e > 0.2 && s + e < 15.9) assert.ok(west(solid, s + e, 464.38).d > 0.2, `console beside the window at ${s}, ${e}`);
  for (const s of [0.055, 0.575, 1.225, 3.125, 3.775, 4.375, 4.925, 6.875, 7.475]) assert.ok(gable(solid, s, 464.38).d > 0.2, `console on the east wall at ${s}: ${say(gable(solid, s, 464.38))}`);
  let n = 0, was = false; for (let s = 0.6; s < 40.6; s += 0.05) { const d = avenue(solid, s, 464.38).d > 0.17; if (d && !was) n++; was = d; } assert.ok(n >= 60 && n <= 68, `${n} consoles along the avenue, one every 0.63 m`);
  const u = F.up(NEAR, 5, 0.55, 463); assert.ok(u > 464.45 && u < 464.75, `soffit of the cornice at ${u.toFixed(2)}`);
});

test('ruchonnet1: along the avenue thirteen axes; every third has a balcony on two big scrolls on each floor, of stone and of iron in turn', () => {
  const STONE = [[0, 0.2, 4], [6, 18.94, 22.9], [12, 37.76, 41]], IRON = [[3, 9.96, 13.06], [9, 28.8, 31.84]], TOPS = [455.31, 458.47, 461.57], P = (s, d) => { const t = [-0.98487, -0.17325], n = [0.17325, -0.98487]; return [40.458 + t[0] * s + n[0] * d, -7.344 + t[1] * s + n[1] * d]; }, down = (L, s, d, y) => F.down(L, ...P(s, d), y);
  for (const [lod, L] of LODS) for (const [k, a, b] of [...STONE, ...IRON]) for (const y of TOPS) {
    for (const s of [a + 0.5, (a + b) / 2, b - 0.5]) for (const d of [0.4, 1.2]) near(down(L, s, d, y + 1.6), y, 0.05, `${lod}, floor of the balcony at axis ${k}, ${y}`); assert.ok(down(L, (a + b) / 2, 1.56, y + 1.6) < y - 1 && down(L, a - 0.12, 0.8, y + 1.6) < y - 1, `${lod}: size of the balcony at axis ${k}, ${y}`);
  }
  for (const [k, a, b] of [...STONE, ...IRON]) for (const y of TOPS) { const s = (a + b) / 2, stone = k % 2 === 0, h = avenue(NEAR, s + 0.3, y + 0.97), m = avenue(solid, s + 0.3, y + 0.5); near(h.d, 1.42, 0.09, `rail at axis ${k}, ${y}`); if (stone) assert.ok(m.d > 1.3 && cream(m.tone), `solid front of stone at axis ${k}: ${say(m)}`); else { assert.ok(m.d < 0.4, `one looks through the railing at axis ${k}: ${say(m)}`); const g = avenue(bars, s + 0.3, y + 0.5); assert.ok(g.pat === 4 && rust(g.tone) && g.d > 1.3, `railing of iron at axis ${k}: ${say(g)}`); }
    // scrolls under both ends
    for (const e of [a + 0.35, b - 0.35]) { const q = avenue(solid, e, y - 0.62); assert.ok(q.d > 0.85 && q.d < 1.3, `scroll under the balcony at ${e.toFixed(2)}, ${y}: ${say(q)}`); assert.ok(avenue(solid, e, y - 1.15).d < 0.65, `it curves back to the wall, ${e.toFixed(2)}`); } assert.ok(avenue(solid, s + 0.45, y - 0.6).d < 0.3, `open between the scrolls, axis ${k}, ${y}: ${say(avenue(solid, s + 0.45, y - 0.6))}`); }
  // its sides: three balusters between piers, one looks between them
  for (const [, a] of STONE) for (const y of TOPS) { let on = 0, off = 0; for (let d = 0.3; d < 1.2; d += 0.03) { const [x, z] = F.at(...P(a - 1.2, d)), [x1, z1] = F.at(...P(a, d)), h = look(solid, [x, y + 0.62, z], [(x1 - x) / 1.2, 0, (z1 - z) / 1.2], 1.6); if (h) on++; else off++; } assert.ok(on > 6 && off > 6, `balusters in its side at ${a}, ${y}: ${on} on, ${off} between`); }
  for (const [k, s] of AX.entries()) for (const [f, y] of [FIRST, SECOND, THIRD].entries()) {
    const at = (L, e, h) => avenue(L, s + e, h, k % 3 ? 5 : 1.2); if (k % 3) windowIs(at, y, `avenue, axis ${k}, floor ${f + 1}`); else { for (const e of [-0.95, -0.55, 0.55, 0.95]) { const h = at(solid, e, y[0] + 1.3); assert.ok(h.part === 'glass' && h.d < -0.15, `twin doors at axis ${k}, floor ${f + 1}, ${e}: ${say(h)}`); } const h = at(solid, 0, y[0] + 1); assert.ok(f < 2 ? h.d > 0.12 && h.d < 0.45 && cream(h.tone) : h.d > -0.02 && h.d < 0.15, `between them ${f < 2 ? 'a column' : 'the wall'} at axis ${k}, floor ${f + 1}: ${say(h)}`); assert.ok(at(solid, 0.55, TOPS[f] + 0.25).d < -0.1, `they are doors, axis ${k}, floor ${f + 1}`); }
    assert.ok(dark(avenue(FAR, s + (k % 3 ? 0 : 0.7), y[0] + 1.3, k % 3 ? 5 : 1.2).tone), `far, window at axis ${k}, floor ${f + 1}`);
  }
  for (const k of [1, 2, 4, 5, 7, 8, 10, 11]) { near(avenue(solid, AX[k], 458.69).d, 0.3, 0.05, `round hood at axis ${k}`); near(avenue(solid, AX[k] + 0.7, 461.34).d, 0.25, 0.05, `straight hood at axis ${k}`); }
});

test('ruchonnet1: shops along the avenue between grooved piers, the entrance in the middle', () => {
  for (const [lod, L] of LODS) for (const [k, s] of AX.entries()) { const h = avenue(L, s + 0.4, 453.4, 3); assert.ok(h.d < 0.06 && (dark(h.tone) || wood(h.tone)), `${lod}, shop at axis ${k}: ${say(h)}`); }
  for (let k = 0; k < 12; k++) assert.equal(avenue(solid, AX[k] + 1.565, 452.9, 3).pat, GROOVED, `pier after axis ${k}`);
  const [x, z] = F.at(...((s) => [40.458 - 0.98487 * s + 0.17325 * 0.7, -7.344 - 0.17325 * s - 0.98487 * 0.7])(AX[6])), g = hf.getHeight(x, z), door = avenue(solid, AX[6] + 0.3, g + 0.4, 3); assert.ok(door.d < -0.1 && !cream(door.tone), `door at the middle axis: ${say(door)}`); assert.ok(avenue(solid, AX[5] + 0.3, g + 0.3, 3).d > -0.05, 'beside it the shop has a low wall under its window');
});

test('ruchonnet1: the wall over the low house has two axes of windows and fine joints', () => {
  for (const s of [2.345, 6.045]) for (const y of [SECOND, THIRD]) { windowIs((L, e, h) => gable(L, s + e, h), y, `east wall, ${s}, ${y[0]}`); assert.ok(dark(gable(FAR, s, y[0] + 1).tone), `far, east wall, ${s}`); } for (const s of [2.345, 6.045]) near(gable(solid, s, 461.34).d, 0.25, 0.05, `straight hood at ${s}`);
});

test('ruchonnet1: the low house at the tip: a nearly flat roof, a round end, windows on its axes over a pale ledge, a bed of pairs of consoles', () => {
  for (const [lod, L] of LODS) {
    for (const [u, c, y] of [[42.75, 0.75, 458.31], [42.75, -1.75, 458.46], [42.75, -4.5, 458.64], [42.75, -6.25, 458.45], [48.5, -0.25, 458.38], [48.5, -3.5, 458.63], [48.5, -5.25, 458.46], [54.5, 0.25, 458.37], [54.5, -2.6, 458.64], [54.5, -4.25, 458.44], [58.75, 0.25, 458.41], [57, -2.25, 458.64]]) near(F.down(L, u, c), y, 0.07, `${lod}, roof at ${u}, ${c}`); // (a low ridge runs to the middle of the round end)
    for (const [u, c, a, b] of [[45, 1.66, 0, 1], [54, 1.68, 0, 1], [60.72, -1.7, 1, 0], [59.74, 0.66, 0.7, 0.7], [59.8, -4.03, 0.72, -0.69], [50, -6.42, 0.17, -0.985], [44, -7.45, 0.17, -0.985]]) { near(F.down(L, u - 0.08 * a, c - 0.08 * b), 458.22, 0.07, `${lod}, edge of the roof at ${u}, ${c}`); assert.ok(F.down(L, u + 0.12 * a, c + 0.12 * b) < 457.6, `${lod}: the edge stands out too far at ${u}, ${c}`); }
    for (const s of [2.76, 5.16, 7.45]) { const h = round(L, s, 456.4); near(h.d, 0, lod === 'near' ? 0.05 : 0.12, `${lod}, round end at ${s}`); assert.ok(pale(h.tone), `${lod}, round end at ${s}: ${say(h)}`); }
    for (const u of [45.2, 51.5]) { const h = tipS(L, u, 456.4); near(h.d, 0, 0.05, `${lod}, south side at ${u}`); assert.ok(pale(h.tone), `${lod}, south side at ${u}: ${say(h)}`); } for (const s of [3.6, 6.25, 11.6]) near(tipN(L, s, 456.4).d, 0, 0.05, `${lod}, side to the avenue at ${s}`);
    for (const s of [1, 3.97, 7]) { const h = round(L, s, 455.4); assert.ok(h.d > 0.2 && h.d < 0.42 && pale(h.tone), `${lod}, ledge at ${s}: ${say(h)}`); }
  }
  const UP = [455.5, 457.42], half = 0.54, opt = { half, deep: 0.25 };
  for (const s of [1.55, 3.97, 6.35]) { windowIs((L, e, y) => { const a = 90 * RAD - s / R, p = [MID[0] + R * Math.cos(a), MID[1] + R * Math.sin(a)], t = [Math.sin(a), -Math.cos(a)], q = R * (1 - Math.cos(half / R)); return { ...F.meet(L, [[p[0] - 2 * t[0] - q * Math.cos(a), p[1] - 2 * t[1] - q * Math.sin(a)], [p[0] + 2 * t[0] - q * Math.cos(a), p[1] + 2 * t[1] - q * Math.sin(a)]], 2 + e, y) }; }, UP, `round end, ${s}`, { ...opt, sill: false }); assert.ok(dark(round(FAR, s, 456.6).tone), `far, round end, ${s}`); }
  for (const u of [41.95, 48.35, 54.75]) { windowIs((L, e, y) => tipS(L, u + e, y), UP, `south side, ${u}`, opt); windowIs((L, e, y) => tipS(L, u + e, y), GROUND, `south side, ground floor, ${u}`, { ...opt, guard: false, frame: false }); assert.ok(dark(tipS(FAR, u, 456.6).tone), `far, south side, ${u}`); } for (const s of [2.25, 4.92, 7.58, 10.25, 12.9, 15.55]) { windowIs((L, e, y) => tipN(L, s + e, y), UP, `to the avenue, ${s}`, opt); assert.ok(dark(tipN(FAR, s, 456.6).tone), `far, to the avenue, ${s}`); }
  // consoles under its eaves: pairs between the windows, one over each window; along the south side a row of small ones
  for (const s of [2.45, 3.08, 4.87, 5.5]) assert.ok(round(solid, s, 457.8).d > 0.2, `console of a pair at ${s}: ${say(round(solid, s, 457.8))}`); for (const s of [1.55, 3.97, 6.35]) assert.ok(round(solid, s, 457.8).d > 0.15, `key over the window at ${s}`); assert.ok(round(solid, 5.18, 457.8).d < 0.12, 'between a pair the frieze lies back');
  for (const m of [3.585, 6.25, 8.915, 11.575, 14.225]) for (const e of [-0.315, 0.315]) assert.ok(tipN(solid, m + e, 457.8).d > 0.2, `pair to the avenue at ${m}, ${e}`); let n = 0, was = false; for (let u = 39.4; u < 57.2; u += 0.03) { const d = tipS(solid, u, 457.85).d > 0.15; if (d && !was) n++; was = d; } assert.ok(n > 32 && n < 46, `${n} small consoles along the south side`);
});

test('ruchonnet1: ground floor of the tip: grooves, in the round end a wide opening with two banded columns', () => {
  for (const s of [0.6, 1.6, 6.4, 7.4]) assert.equal(round(solid, s, 453.4).pat, GROOVED, `grooves of the round end at ${s}: ${say(round(solid, s, 453.4))}`); for (const u of [45.2, 51.5]) assert.equal(tipS(solid, u, 453.4).pat, GROOVED, `south side at ${u}`);
  for (const s of [2.85, 5.17]) for (const y of [451.8, 452.9, 454.1]) { const h = round(solid, s, y); assert.ok(h.d > -0.45 && h.d < 0.1 && cream(h.tone), `column at ${s}, ${y}: ${say(h)}`); } { const D = []; for (let y = 451.75; y < 454.2; y += 0.01) D.push(round(solid, 2.85, y).d); let bands = 0; for (let i = 1; i < D.length; i++) if (D[i] < D[i - 1] - 0.015) bands++; assert.ok(bands >= 5 && bands <= 9, `${bands} bands round a column`); }
  for (const s of [3.6, 4.4]) { const h = round(solid, s, 453); assert.ok(h.part === 'glass' && h.d < -0.3, `middle of the opening at ${s}: ${say(h)}`); } for (const s of [2.36, 5.66]) assert.ok(round(solid, s, 453).d < -0.3, `narrow side bay at ${s}: ${say(round(solid, s, 453))}`); assert.ok(dark(round(FAR, 3.97, 453).tone), 'far: the opening is dark');
  for (const s of [2.25, 7.58, 12.9]) for (const [lod, L] of LODS) { const h = tipN(L, s + 0.35, 453.2); assert.ok(h.d < 0.06 && (dark(h.tone) || wood(h.tone)), `${lod}, window of the ground floor to the avenue at ${s}: ${say(h)}`); }
});

test('ruchonnet1: the flat roof falls to two low places, with a saddle between them, as in the laser survey', () => {
  const rows = [[1.5, -5, 464.9], [4.5, -8, 464.83], [4.5, -3, 464.81], [8, -5.5, 464.74], [8, -10, 464.84], [12.5, -4, 464.81], [12.5, -9, 464.83], [17, -7.5, 464.9], [17, -10.5, 464.95], [21.5, -6, 464.86], [23, -2, 464.85], [23, -8.5, 464.87],
    [29, -4, 464.74], [29, -8, 464.89], [35, -6.5, 464.89], [37.5, -5, 464.91], [24.5, 0.2, 464.89], [10, -0.6, 464.9]];
  for (const [lod, L] of LODS) for (const [u, c, y] of rows) near(F.down(L, u, c), y, 0.06, `${lod}, the flat roof at ${u}, ${c}`);
});
test('ruchonnet1: the paving of the square runs level up to the south walls: no heap of the slope under the house, no trench of the building site of 2025', () => {
  const at = (u, c) => { const [x, z] = F.at(u, c); return hf.getHeight(x, z); };
  for (const [[u0, c0], [u1, c1]] of [[[0.3, 0], [15.8, 0]], [[18.8, 0.956], [39, 0.855]], [[39, 0.855], [56.6, 0.975]]]) for (let u = u0; u < u1; u += 0.4) {
    const c = c0 + ((c1 - c0) * (u - u0)) / (u1 - u0), h = [0.06, 0.4, 0.8, 1.5].map((d) => at(u, c + d)); assert.ok(Math.max(...h) - Math.min(...h) < 0.12, `${u.toFixed(1)}: ${h.map((y) => y.toFixed(2))} from the wall outwards`);
    near(h[1], u < 24 ? 447.15 : 447.15 + (u - 24) * 0.0262, 0.13, `level before the wall at ${u.toFixed(1)}`);
  }
});
test('ruchonnet1: what stands on the roofs in the laser survey', () => {
  for (const [lod, L] of LODS) for (const [u, c, y] of [[17.9, -4.53, 464.91], [19.95, -3, 464.94], [17.1, -3.6, 464.97], [17.3, -1.75, 465.85], [19.25, -3.4, 465.88], [19.2, -4.6, 465.43]]) near(F.down(L, u, c), y, 0.06, `${lod}, the box is turned like the avenue, ${u}, ${c}`);
  for (const [lod, L] of LODS) for (const [u, c, y] of [[18.5, -3, 465.9], [28.3, -0.2, 466.08], [29.9, -0.6, 466.5], [32.5, 0, 465.35], [39.4, -3.25, 466.3], [51.7, 0.6, 459.7], [51.1, -3.2, 459.2]]) near(F.down(L, u, c), y, 0.1, `${lod}, on the roof at ${u}, ${c}`);
});

test('ruchonnet1: nobody looks through the house from inside; faces look outwards, no two flicker, the budget holds', () => {
  for (const [lod, L] of LODS) for (const [u, c, y] of [[8, -6, 460], [22, -5, 453], [34, -4, 461], [50, -2, 456.5], [57, -1.8, 453], [30, -4, 457]]) for (let k = 0; k < 180; k++) for (const e of [-0.1, 0, 0.15]) { const a = (k * 2 + 0.7) * RAD, [x, z] = F.at(u, c), d = [Math.cos(a), e, Math.sin(a)]; const h = look(L, [x, y, z], d, 80); assert.ok(h, `${lod}: a slit seen from ${u}, ${c}, ${y} at ${k * 2}°, ${e}`); }
  const made = Object.fromEntries(['near', 'far'].map((lod) => { const B = new Builder(); H.build(B, { lod }); return [lod, B]; }));
  assert.ok(made.near.triangles <= 30_000 && made.near.triangles > 12_000, `near ${made.near.triangles}`); assert.ok(made.far.triangles <= 2500, `far ${made.far.triangles}`);
  for (const [lod, B] of Object.entries(made)) for (const [m, p] of Object.entries(B.parts)) if (p.pos.length) assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${lod}, ${m}`);
  const P = Object.fromEntries(Object.entries(made.near.parts).filter(([m, p]) => p.pos.length && m !== 'bars').map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }]));
  assert.deepEqual(flicker(P, { ground: 447 }).map((e) => `${e.area.toFixed(2)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 8), []);
});

test('ruchonnet1: one rides along the real walls, round the tip as well, and is stopped by them', () => {
  const at = (u, c) => F.at(u, c), hit = (u, c, y) => { const [x, z] = at(u, c); return world.collide(x, z, 0.3, y, {}).hit; };
  // seven tenths of a metre before the real wall there is no wall any more (the survey's stood up to 1.3 m before it), at the wall itself there is one
  for (const [u, c, a, b] of [[8, 0, 0, 1], [15, 0, 0, 1], [25, 0.92, 0, 1], [36, 0.86, 0, 1], [45, 0.9, 0, 1], [55, 0.96, 0, 1], [60.066, -1.7, 1, 0], [52, -5.35, 0.17, -0.985], [30, -9.18, 0.17, -0.985], [10, -12.7, 0.17, -0.985]]) { const [x, z] = at(u + 0.7 * a, c + 0.7 * b), g = hf.getHeight(x, z); assert.ok(!hit(u + 0.7 * a, c + 0.7 * b, g), `something invisible stands before the wall at ${u}, ${c}`); assert.ok(hit(u + 0.1 * a, c + 0.1 * b, g), `one rides through the wall at ${u}, ${c}`); }
  const P = [[24, 2.2], [38, 2.1], [48, 2.2], [57, 2.3]].map(([u, c]) => { const [x, z] = at(u, c); return [x, z, hf.getHeight(x, z)]; }), r = rider(world, { toLocal: (x, z) => [x, z] })(P); assert.ok(r.ok, `along the south side: ${r.why}`);
});
