// The art museum at Plateforme 10 (MCBA), measured anew for w30: eighty-two brick fins between two end walls, the bays that are glazed, the entrance box, the portal in the east, the small door and the
// tall window in the west, the seven rows of north lights on the roof, and on the railway side the gable of the engine shed of 1911 that was kept, with the museum's name beside it.
// The model of w11 had 95 fins at 1.5 m, the entrance 20 m too far west and 8.6 m high, a flat roof with three strips of glass, and a shed that was too short by a metre and a half.
// Positions: laser survey of April 2025 (fins, box, roof, shed); openings: free photographs of 2019 to 2024, whose cameras were fitted to the laser's fins; rows of windows: number of the bay.
// All in the museum's own axes: a along the tracks to the east, b across to the south, h over 447.05 m, the square before the front.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSite, colliderShapes } from '../src/world/hero-lakeside/models.js';
import { localFrame } from '../src/world/hero-lakeside/kit.js';
import * as layout from '../src/world/hero-lakeside/layout.js';
import { HOUSES } from '../src/ui/report/places.js';
import { loadWorld } from '../src/robot/load-world.js';
import { look } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { rider } from './riding.js';

const { DATA_FILE, CASTERS = [] } = layout, data = JSON.parse(readFileSync(new URL(`../public/data/${DATA_FILE}`, import.meta.url))), site = data.sites.find((s) => s.key === 'mcba'), LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), G = 447.05;
const { world, heightfield: hf } = await loadWorld(), kits = Object.fromEntries(['near', 'far'].map((lod) => [lod, buildSite(site, lod, (x, z) => hf.getHeight(x, z))]));
/** The triangles of the model in [a, h, b], each with material and colour. */
const flat = (kit) => Object.entries(kit.parts).flatMap(([part, { pos: P, col: C }]) => Array.from({ length: P.length / 9 }, (_, i) => { const T = []; for (let k = 0; k < 9; k += 3) { const [a, b] = LF.L(P[9 * i + k], P[9 * i + k + 2]); T.push(a, P[9 * i + k + 1] - G, b); } return Object.assign(T, { part, col: C.slice(9 * i, 9 * i + 3), cols: C.slice(9 * i, 9 * i + 9) }); }));
const near = flat(kits.near), far = flat(kits.far);
const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], fin = (i) => 0.65 + 1.7495 * i, bay = (i) => fin(i) + 0.875, range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** What one meets who looks from p along d: where (a, h, b), material, colour. */
const see = (p, d, L = near, reach = 60) => { const h = look(L, p, d, reach); return h ? { a: p[0] + h.t * d[0], h: p[1] + h.t * d[1], b: p[2] + h.t * d[2], part: h.part, col: h.tone } : { a: NaN, h: NaN, b: NaN, part: 'nothing', col: [0, 0, 0] }; };
const north = (a, h, L = near, from = -30) => see([a, h, from], [0, 0, 1], L), south = (a, h, L = near, from = 25) => see([a, h, from], [0, 0, -1], L), above = (a, b, L = near, from = 40) => see([a, from, b], [0, -1, 0], L);
const fits = (rows, tol, what) => assert.deepEqual(rows.filter(([, is, want]) => !(Math.abs(is - want) <= tol)).slice(0, 12).map(([at, is, want]) => `${at}: ${is.toFixed(2)}, not ${want}`), [], what);

// what stands where the fins do not come down to the ground
const BOX = [48, 54], PORTAL = [77, 78], DOOR = 15, TALL = [12, 13], cut = (i, h) => (i >= BOX[0] && i <= BOX[1] && h < 5.05) || (i >= PORTAL[0] && i <= PORTAL[1] && h < 4.82) || (i === DOOR && h < 3.44) || (i >= TALL[0] && i <= TALL[1] && h > 5.97 && h < 16.4);

test('MCBA, front: eighty-two fins a quarter of a metre thick, 1.75 m apart, 1.45 m deep, up to the edge of the roof; an end wall on either side', () => {
  const heights = [0.4, 2, 4.2, 5.6, 8, 12, 17, 21.9], rows = [], gaps = [];
  for (const h of heights) for (const i of range(1, 82)) if (!cut(i, h)) {
    for (const d of [-0.11, 0, 0.11]) rows.push([`fin ${i} at ${h}`, north(fin(i) + d, h).b, -21.95]);
    for (const d of [-0.16, 0.16]) { const j = d < 0 ? i - 1 : i; if (!(cut(j, h) || cut(j + 1, h)) && !(j >= 14 && j <= 15 && h < 3.44) && !(j >= 11 && j <= 13 && h > 5.9 && h < 16.5) && !(j >= 47 && j <= 54 && h < 5.1) && !(j >= 76 && j <= 78 && h < 4.9)) gaps.push([`beside fin ${i} at ${h}`, north(fin(i) + d, h).b, -20.45]); }
  }
  fits(rows, 0.015, 'the fins'); fits(gaps, 0.15, 'between them the wall'); assert.ok(rows.length > 1700 && gaps.length > 1000);
  fits(range(1, 82).map((i) => [`top of fin ${i}`, above(fin(i), -21.4).h, 22.2]), 0.05, 'their tops'); fits(range(0, 82).filter((i) => i < 47 || i > 54).map((i) => [`between ${i} and ${i + 1}`, above(bay(i), -21.4).h, i > 10 && i < 14 ? 16.4 : i === 14 || i === 15 ? 3.44 : i > 75 && i < 79 ? 4.82 : 0.04]), 0.04, 'nothing between them');
  fits([['west', see([-8, 11, -15], [1, 0, 0]).a, 0.3], ['west, front edge', see([-8, 11, -21.8], [1, 0, 0]).a, 0.3], ['east', see([155, 11, -15], [-1, 0, 0]).a, 146.2], ['east, front edge', see([155, 6, -21.8], [-1, 0, 0]).a, 146.2], ['south', south(60, 11).b, 0]], 0.02, 'the other three walls');
  const [foot, brick] = [0.5, 1.6].map((h) => north(fin(30), h)); assert.equal(foot.part, 'marble'); assert.equal(brick.part, 'brick'); assert.ok(light(foot.col) > light(brick.col), 'a foot of smooth pale concrete, one metre high'); assert.equal(north(fin(30), 0.95).part, 'marble'); assert.equal(north(fin(30), 1.05).part, 'brick');
});

// rows of windows: height looked at, the bays that are glazed there. Bays 20, 40, 50 and 51 follow from the row they belong to; 64 from the paved strip that leads to it (aerial of 2023). Nothing is known of 65 to 68 and 75.
const ROWS = [
  ['the low windows', 2.0, [...range(17, 21), ...range(29, 37), ...range(40, 43), ...range(58, 62), 64, ...range(69, 71), 73, 74]],
  ['the ground floor', 4.0, [...range(29, 37), ...range(40, 43), ...range(58, 62), 64, ...range(69, 71), 73, 74]],
  ['the first floor', 8.5, [...range(22, 26), ...range(40, 43), ...range(58, 61)]],
  ['the second floor', 15.5, [...range(34, 37), ...range(50, 53)]],
  ['above', 20, []],
];
test('MCBA, front: glazed from fin to fin where the photographs show it, brick everywhere else', () => {
  for (const [name, h, glazed] of ROWS) {
    const is = range(0, 82).filter((i) => !(h < 5 && i >= 47 && i <= 54) && !(h < 4.5 && i >= 76 && i <= 78) && !(h < 3.2 && (i === 14 || i === 15)) && !(h > 5.9 && h < 16.5 && i >= 11 && i <= 13)), glass = is.filter((i) => north(bay(i), h).part === 'glass');
    assert.deepEqual(glass, glazed, name);
    const rest = is.filter((i) => !glazed.includes(i) && !(h < 4.5 && (i === 2 || i === 56))).map((i) => [i, north(bay(i), h).part]).filter(([, p]) => p !== 'brick'); assert.deepEqual(rest, [], `${name}: brick`);
  }
  // sill and head of each row, one bay of each: [bay, foot, head]
  const rows = []; for (const [i, y0, y1] of [[18, 1.05, 3.05], [24, 6.52, 10.95], [42, 6.52, 10.95], [60, 6.52, 10.95], [36, 12.92, 18.36], [52, 12.92, 18.36], [31, 0.04, 4.53], [61, 0.04, 4.53]]) {
    const glass = (h) => north(bay(i), h).part === 'glass'; let lo = null, hi = null; for (let h = y0 - 0.3; h < y1 + 0.3; h += 0.01) if (glass(h)) { lo ??= h; hi = h; }
    rows.push([`bay ${i}, foot`, lo ?? NaN, y0 + 0.08], [`bay ${i}, head`, hi ?? NaN, y1 - 0.07]);
  }
  fits(rows, 0.09, 'heights');
  for (const i of [37, 64, 71, 73]) { const bar = north(bay(i), 2.25); assert.equal(bar.part, 'metal', `door ${i}: a bar at 2.25`); assert.equal(north(bay(i), 1.5).part, 'glass'); }
  assert.equal(north(bay(31), 2.25).part, 'glass', 'none across a window'); for (const i of [2, 56]) { const s = north(bay(i), 2.8); assert.equal(s.part, 'metal', `a door of sheet metal in bay ${i}`); assert.ok(light(s.col) < 0.12); }
  const frame = north(fin(31) + 0.15, 3); assert.equal(frame.part, 'metal', 'a thin frame beside the fin'); assert.ok(light(frame.col) > 0.2, 'of pale metal');
});

test('MCBA, entrance: a box of concrete five metres high and eleven broad before the front, open to the square, with fins standing on its roof', () => {
  fits([['west side', see([70, 2.5, -24], [1, 0, 0]).a, 84.35], ['east side', see([110, 2.5, -24], [-1, 0, 0]).a, 95.45], ['west jamb', north(84.55, 2, near, -40).b, -26], ['east jamb', north(95.2, 2, near, -40).b, -26], ['lintel', north(90, 4.8, near, -40).b, -26],
    ['roof', above(90, -24).h, 5.05], ['ceiling', see([90, 2, -24], [0, 1, 0]).h, 4.53], ['inner side in the west', see([90, 2, -24], [-1, 0, 0]).a, 84.8], ['inner side in the east', see([90, 2, -24], [1, 0, 0]).a, 95], ['back', north(90, 2, near, -40).b, -18.5], ['floor', see([90, 2, -24], [0, -1, 0]).h, 0.03]], 0.06, 'the box');
  const [out, back] = [north(90, 4.8, near, -40), north(90, 1.5, near, -40)]; assert.ok(light(back.col) < 0.45 * light(out.col), 'dark at its back'); assert.equal(out.part, 'marble');
  const ceiling = see([90, 2, -22], [0, 1, 0]), warm = (c) => c[0] > 1.7 * c[2]; assert.ok(warm(back.col) && warm(ceiling.col), 'the light of its lamps is warm'); assert.ok(light(ceiling.col) < 0.3 * light(out.col), 'and the ceiling dark');
  fits([48, 51, 54].flatMap((i) => [[`fin ${i}`, north(fin(i), 5.3, near, -40).b, -21.95], [`roof before fin ${i}`, above(fin(i), -22.2).h, 5.05]]), 0.02, 'fins on its roof');
  // nothing of the old model: no hall of 8.6 m over the bays 36 to 43
  fits(range(36, 43).map((i) => [`before bay ${i}`, above(bay(i), -23.5).h > 1 ? 1 : 0, 0]), 0.01, 'free ground there'); assert.ok(Math.abs(north(fin(38), 7).b + 21.95) < 0.02);
});

test('MCBA, front: portal in the east, small door and tall window in the west, all between the fins and flush with them', () => {
  fits([['portal, lintel', north(136.2, 4.6).b, -21.95], ['lintel, underside', see([136.2, 2, -21.5], [0, 1, 0]).h, 4.41], ['lintel, top', above(135.8, -21.6).h, 4.82], ['west side', see([136.2, 2, -21.5], [-1, 0, 0]).a, 133.74], ['east side', see([136.2, 2, -21.5], [1, 0, 0]).a, 138.74], ['fin on it', north(fin(77), 5).b, -21.95]], 0.03, 'portal');
  assert.ok(north(136.2, 2).b > -20.2, 'one looks into it'); assert.ok(light(north(136.2, 2).col) < 0.1, 'it is dark');
  fits([['door, lintel', north(26.9, 3.3).b, -21.95], ['underside', see([26.9, 1.5, -21.5], [0, 1, 0]).h, 3.14], ['top', above(26.2, -21.6).h, 3.44], ['fin 15 on it', north(fin(15), 3.6).b, -21.95]], 0.03, 'small door'); assert.ok(north(26.9, 1.6).b > -20.3 && light(north(26.9, 1.6).col) < 0.12);
  const glass = (a, h) => { const s = north(a, h); return s.part === 'glass' && s.b < -21.75; };
  for (const a of [20.9, 22.6, 24.2]) for (const h of [6.4, 9, 11, 16]) assert.ok(glass(a, h), `tall window at ${a}, ${h}: ${JSON.stringify(north(a, h))}`);
  for (const [a, h] of [[22.6, 5.7], [22.6, 16.7], [19.4, 10], [25.9, 10]]) assert.ok(!glass(a, h), `no glass at ${a}, ${h}`);
  for (const [a, h] of [[22.6, 9.74], [fin(12), 12], [fin(13), 8]]) assert.equal(north(a, h).part, 'metal', `bar at ${a}, ${h}`);
  assert.ok(Math.abs(north(fin(12), 5.5).b + 21.95) < 0.02 && north(fin(12), 5.5).part === 'brick', 'the fins go on below it');
});

// The brick, measured on the frontal photograph of the bookshop: 25 cm from joint to joint, 12.5 courses to the metre, half over half; a fin is one brick broad, a bay six.
test('MCBA, front: laid in bricks of 25 cm, 12.5 courses to the metre, a fin one brick broad and a bay six, the courses at one height all round', () => {
  const { tile, bond } = layout.PBR.brick; assert.deepEqual(bond, [0.25, 0.0801]); const across = tile[0] / bond[0], up = tile[1] / bond[1]; assert.ok(Math.abs(across - Math.round(across)) < 1e-3 && Math.abs(up / 2 - Math.round(up / 2)) < 1e-3, `a tile of ${across} bricks and ${up} courses`);
  const { pos: P, uv: U, nrm: N } = kits.near.parts.brick, off = { fin: 0, bay: 0, course: 0 }, n = { fin: 0, bay: 0, course: 0 }, joint = (x) => Math.abs(x / bond[0] - Math.round(x / bond[0])) * bond[0];
  for (let i = 0; i < P.length / 3; i++) {
    const [a, b] = LF.L(P[3 * i], P[3 * i + 2]), h = P[3 * i + 1] - G, [na, nb] = LF.L(N[3 * i] + site.frame.ox, N[3 * i + 2] + site.frame.oz); n.course++; off.course = Math.max(off.course, Math.abs(U[2 * i + 1] - h - (U[1] - (P[1] - G))));
    if (nb > -0.9 || a < 1 || a > 145.5) continue; const at = b < -21.9 ? 'fin' : 'bay', k = Math.round((a - 0.65) / 1.7495), edge = at === 'fin' ? 0.125 : 0; if (Math.abs(Math.abs(a - fin(k)) - edge) > 0.02) continue;      // (the wall runs behind the fins: its pieces end in their middle)
    n[at]++; off[at] = Math.max(off[at], joint(U[2 * i] + (at === 'bay' ? 0.125 : 0)));
  }
  assert.ok(n.fin > 400 && n.bay > 60 && n.course > 1500, JSON.stringify(n)); assert.ok(off.course < 0.002, `courses ${off.course}`); assert.ok(off.fin < 0.007, `a fin begins ${off.fin.toFixed(3)} m beside a joint`); assert.ok(off.bay < 0.015, `a bay ${off.bay.toFixed(3)} m`);
});

// Six photographs of overcast days and of the shade: a fin's side has 0.46 to 0.49 of the light of its front at the edge and 0.25 to 0.29 at the wall, the wall 0.37 to 0.44, the step 0.44 to 0.9. (In the picture; the game's ambient light knows no
// such slots, and its screen-space occlusion fades with distance: without this the front goes flat from thirty metres on.)
test('MCBA, front: the sides of the fins lie in shade that deepens to the wall, the step in the slot is no brighter than the fins; the windows there mirror brick, not sky', () => {
  for (const i of [5, 24, 40, 60, 80]) for (const h of [0.5, 5.6, 11.5, 20]) {
    const front = light(north(fin(i), h).col), side = (b, d) => { const s = see([fin(i) + d * 0.7, h, b], [-d, 0, 0]); assert.ok(Math.abs(s.a - fin(i) - d * 0.125) < 0.01, `side of fin ${i} at ${h}: ${s.a}`); return light(s.col) / front; };
    for (const d of [-1, 1]) { const o = side(-21.85, d), m = side(-21.2, d), w = side(-20.6, d); assert.ok(o > 0.5 && o < 0.7 && m < o && w < m && w > 0.38 && w < 0.56, `fin ${i} at ${h}: ${[o, m, w].map((v) => v.toFixed(2))}`); }
  }
  const step = above(bay(8), -21.3); assert.ok(Math.abs(step.h - 0.04) < 0.03 && light(step.col) < 0.26, `step ${light(step.col).toFixed(2)}`);
  for (const [i, h] of [[31, 2], [60, 3], [24, 8.5], [52, 15]]) { const g = north(bay(i), h); assert.equal(g.part, 'glass'); assert.ok(g.col[0] > 1.3 * g.col[2], `bay ${i}: ${g.col.map((v) => v.toFixed(3))}`); }
  // from afar the wall between the fins stands for their sides too
  const k = light(north(bay(38), 12, far).col) / light(north(fin(40), 12, far).col); assert.ok(k > 0.5 && k < 0.68, `far ${k.toFixed(2)}`);
});

// three photographs laid flat: dark spots every five metres, 28 cm inside the pale edge of the gravel
test('MCBA, front: low dark lamps in the gravel along it, five metres apart, none in the way to the entrance or to a door', () => {
  const b = -25.87; for (const a of [37.78, 42.8, 47.83, 52.86, 57.9, 62.9, 67.95, 72.97, 78, 103.43, 108.5, 113.6, 118.7, 123.7, 128.8, 133.9]) { const s = above(a, b); assert.ok(s.h > 0.06 && s.h < 0.12 && light(s.col) < 0.08, `a lamp at ${a}: ${s.h}`); assert.ok(!(above(a + 2.5, b).h > 0) || (a > 77 && a < 98), `nothing at ${a + 2.5}`); }
  for (const a of [5, 26, 27.7, 66.2, 136, ...range(80, 97)]) assert.ok(!(above(a, b).h > 0 && above(a, b).h < 1), `one in the way at ${a}`);
});

// laser of 2025, medians: [a, b, h]
const ROOF = [[40, -16.35, 21.74], [40, -16.95, 21.25], [60, -11.25, 21.55], [60, -8.85, 21.43], [110, -16.35, 21.8], [110, -5.85, 21.83], [130, -3.45, 21.64], [89, -11.25, 21.55], [50, -15.1, 20.45], [120, -12.5, 20.5], [70, -7.2, 20.5], [27, -15, 20.2], [27, -10, 20.3], [27, -3, 20.2], [82.6, -9.8, 20.3], [97.4, -4.8, 20.2], [101.4, -12, 20.3], [141.8, -7, 20.25],
  [81, -16.4, 21.7], [99.3, -8.85, 21.5], [143.8, -3.45, 21.65], [40, -0.5, 22.2], [100, -0.5, 22.2], [27, -20.1, 22.2], [120, -20.1, 22.2], [0.8, -9, 22.2], [145.8, -9, 22.2]];
test('MCBA, roof: seven rows of north lights in three long fields and three rows of small ones, after the laser, inside an edge of 1.9 m', () => {
  fits(ROOF.map(([a, b, h]) => [`(${a}, ${b})`, above(a, b).h, h]), 0.17, 'heights'); fits(ROOF.filter(([, b, h]) => h > 21 && h < 22.1 && b > -20).map(([a, b, h]) => [`far (${a}, ${b})`, a > 79 && a < 83 ? h : a > 98 && a < 101 ? h : a > 142 ? h : above(a, b, far).h, h]), 0.3, 'from afar too');
  for (const a of [35, 74, 90, 105, 138]) { const tops = []; let was = 0, up = false; for (let b = -19.5; b < -1.1; b += 0.05) { const { h } = above(a, b); if (h > was + 0.005) up = true; if (up && h < was - 0.8) { tops.push(b); up = false; } was = h; }
    assert.equal(tops.length, 7, `rows at ${a}: ${tops.map((v) => v.toFixed(1))}`); fits(tops.map((b, k) => [`row ${k + 1} at ${a}`, b, -18.21 + 2.64 * k]), 0.12, 'their upper edges'); }
  // the panes look north and up, their backs are upright
  const n = near.filter((T) => T.part !== 'brick').map((T) => { const u = [3, 4, 5].map((k) => T[k] - T[k - 3]), v = [6, 7, 8].map((k) => T[k] - T[k - 6]), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c) || 1; return { c: c.map((x) => x / l), area: l / 2, h: (T[1] + T[4] + T[7]) / 3 }; });
  const panes = n.filter((t) => t.h > 20.4 && t.c[1] > 0.7 && t.c[1] < 0.9 && t.c[2] < -0.5).reduce((s, t) => s + t.area, 0); assert.ok(panes > 1100 && panes < 1500, `panes: ${panes.toFixed(0)} m2`);
});

test('MCBA, railway side: the gable of the old engine shed after the laser, its round window, the sign over it, the windows in its sides', () => {
  const tiles = [[79, 8.93], [82, 10.74], [85, 12.54], [88, 14.35], [89.9, 15.47], [92, 14.23], [95, 12.42], [98, 10.6], [101, 8.79]];
  fits(tiles.flatMap(([a, h]) => [[`tiles (${a}, 2)`, above(a, 2).h, h], [`tiles (${a}, 9)`, above(a, 9).h, h]]), 0.07, 'roof'); fits(tiles.map(([a, h]) => [`tiles (${a}, 5) from afar`, above(a, 5, far).h, h]), 0.12, 'roof from afar');
  fits([[80, 10.17], [84, 12.58], [87.5, 14.7], [92.5, 14.5], [96, 12.38], [100, 9.96], [78.5, 9.52], [101.4, 9.52], [89.9, 16.87], [88.8, 16.66], [91.1, 16.66]].map(([a, h]) => [`coping at ${a}`, above(a, 10.4).h, h]), 0.07, 'its edge of zinc');
  fits([['gable', south(80, 5).b, 10.62], ['gable, above', south(88, 13.4).b, 10.62], ['west side', see([70, 5.9, 5], [1, 0, 0]).a, 78.73], ['east side', see([110, 5.9, 5], [-1, 0, 0]).a, 101.03], ['north of the gable: tiles only', above(90.5, 9.3).h, 15.14]], 0.05, 'walls');
  // the window: half round over 6.22, radius 4.98 about a 89.93, set back; the band of stone round it a little before the wall
  const ring = (r, t) => { const p = (t * Math.PI) / 180; return south(89.93 + r * Math.cos(p), 6.22 + r * Math.sin(p)); };
  for (const t of [12, 33, 58, 80, 100, 124, 147, 168]) { assert.ok(ring(4.85, t).b < 10.45, `open inside at ${t} degrees: ${ring(4.85, t).b.toFixed(2)}`); assert.ok(ring(5.2, t).b > 10.64, `stone at ${t} degrees: ${ring(5.2, t).b.toFixed(2)}`); assert.ok(Math.abs(ring(5.75, t).b - 10.62) < 0.03 || ring(5.75, t).b > 10.66); }
  assert.ok(ring(4.7, 183).b < 10.45 && ring(4.7, -3).b < 10.45); assert.deepEqual([[89, 7.8], [92.2, 9.1], [87.4, 5.2]].map(([a, h]) => south(a, h).part), ['glass', 'glass', 'glass']);
  for (const a of [86.6, 88.27, 89.93, 91.59, 93.25]) assert.equal(south(a, 7.8).part, 'metal', `a mullion at ${a}`);
  const sign = south(88.0, 12.25); assert.ok(sign.b > 10.68 && sign.col[2] > 2 * sign.col[0], `blue sign: ${JSON.stringify(sign)}`); assert.ok(south(87.7, 12.6).b < 10.68 && south(92.05, 12.6).b < 10.68 && south(90, 13.2).b < 10.68); let white = 0; for (let a = 87.9; a < 91.85; a += 0.05) if (light(south(a, 12.6).col) > 0.5) white++; assert.ok(white > 14 && white < 50, `letters: ${white}`);
  for (const from of [70, 110]) for (const [b, h, want] of [[3.5, 1.2, 'glass'], [3.5, 3.6, 'glass'], [7.9, 1.2, 'glass'], [7.9, 4.6, 'glass'], [5.75, 2, 'ashlar'], [1.1, 2, 'ashlar'], [3.5, 6.2, 'ashlar']]) assert.equal(see([from, h, b], [from < 90 ? 1 : -1, 0, 0]).part, want, `side seen from ${from}: (${b}, ${h})`);
});

test('MCBA, railway side: the name of the museum in one row of pale letters 1.33 m high under the edge in the east, nothing else on the wall', () => {
  const pale = (a, h) => { const s = south(a, h); return s.part === 'marble' && light(s.col) > 0.55; }, hits = []; for (let a = 104; a < 146; a += 0.06) for (const h of [18.7, 19.0, 19.3, 19.55, 19.9, 20.15, 20.4]) if (pale(a, h)) hits.push([a, h]);
  const at = (h) => hits.filter((p) => p[1] === h).map((p) => p[0]), row = hits.filter((p) => p[1] > 18.8 && p[1] < 20.2).map((p) => p[0]); fits([['begins', Math.min(...row), 113], ['ends', Math.max(...row), 144.1]], 0.15, 'the row'); assert.equal(at(18.7).length, 0, 'nothing under it'); assert.ok(at(20.4).length < 12, 'one accent over it');
  for (const [a0, a1] of [[118.75, 119.1], [128.8, 129.1], [132.6, 133]]) assert.equal(row.filter((a) => a > a0 && a < a1).length, 0, `a space at ${a0}`);
  // a cut at half height meets the strokes of plain capitals: M 4, U 2, S 1, E 1 ...
  const strokes = (a0, a1) => { let n = 0, was = false; for (let a = a0; a < a1; a += 0.02) { const is = pale(a, 19.55); if (is && !was) n++; was = is; } return n; };
  assert.deepEqual([[112.8, 118.9], [119, 128.9], [129, 132.7], [132.9, 144.3]].map(([a0, a1]) => strokes(a0, a1)), [9, 15, 4, 13], 'strokes of MUSÉE, CANTONAL, DES, BEAUX-ARTS'); assert.equal(south(60, 0.6).part, 'marble'); assert.equal(south(60, 1.2).part, 'brick');
});

test('MCBA: faces wound outwards, none one in the other, few enough of them, and the same house from afar', () => {
  for (const lod of ['near', 'far']) for (const [m, p] of Object.entries(kits[lod].parts)) if (p.pos.length) assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${lod}, ${m}`);
  const parts = Object.fromEntries(Object.entries(kits.near.parts).filter(([, p]) => p.pos.length).map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3 }])), spots = flicker(parts, { ground: 447.03 }); assert.deepEqual(spots.slice(0, 6).map((s) => `${s.parts} ${LF.L(s.at[0], s.at[2]).map((v) => v.toFixed(1))} h ${(s.at[1] - G).toFixed(2)}`), [], `${spots.length} places flicker`);
  assert.ok(kits.near.triangles < 5000 && kits.near.triangles > 3000, `near ${kits.near.triangles}`); assert.ok(kits.far.triangles <= 340 && kits.far.triangles > 200, `far ${kits.far.triangles}`);
  fits([['fin', north(fin(40), 12, far).b, -21.95], ['wall', north(bay(38), 12, far).b, -20.5], ['box', north(90, 4.8, far, -40).b, -26], ['old place of the entrance', above(70, -23.5, far).h > 1 ? 1 : 0, 0], ['gable', south(80, 5, far).b, 10.62]], 0.03, 'from afar');
  assert.ok(CASTERS.includes('brick'), 'its walls throw a shadow in the far cascade too');
  const mean = (L, a0, a1, h) => { let s = 0, n = 0; for (let a = a0; a < a1; a += 0.11) { s += light(north(a, h, L).col); n++; } return s / n; }; for (const h of [2.5, 12, 20]) { const k = mean(far, 4, 80, h) / mean(near, 4, 80, h); assert.ok(k > 0.8 && k < 1.25, `front at ${h}: ${k.toFixed(2)} times as light from afar`); }
});

test('MCBA: the square before it is level, one rides into the entrance box and not through its walls, the fins or the shed', () => {
  const ground = []; for (let a = 2; a < 145; a += 2) for (const b of [-22.6, -24.5, -27]) { const [x, z] = LF.W(a, b); ground.push([`(${a}, ${b})`, hf.getHeight(x, z), G]); } fits(ground, 0.12, 'the ground before the front');
  const shapes = colliderShapes(data, () => G).filter((s) => s.id.startsWith('hero-lakeside:mcba:')); assert.ok(shapes.length >= 5);
  const hit = (a, b) => { const [x, z] = LF.W(a, b); return world.collide(x, z, 0.3, G, {}).hit || !!world.insideSolid(x, z, G + 0.6); };
  for (const [a, b] of [[3, -21], [60, -21.2], [120, -21], [84.6, -24], [95.2, -24], [84.6, -20], [90, -18], [90, 5], [79, 10], [101, 10], [146, -10]]) assert.ok(hit(a, b), `free at (${a}, ${b})`);
  for (const [a, b] of [[90, -27], [90, -24], [87, -21], [93, -20], [70, -23], [40, -23], [136, -23], [150, -10]]) assert.ok(!hit(a, b), `something stands at (${a}, ${b})`);
  const ride = rider(world, { toLocal: (x, z) => LF.L(x, z) }), way = [[90, -36], [90, -30], [90, -26], [90, -22.5]].map(([a, b]) => { const [x, z] = LF.W(a, b); return [x, z, G]; }), r = ride(way); assert.ok(r.ok, r.why);
  const place = HOUSES.find((h) => /MCBA|Beaux-Arts/.test(h[0])); assert.ok(place, '"Go to" knows the museum'); { const [a, b] = LF.L(place[2], place[3]); assert.ok(!hit(a, b), 'one can stand where "Go to" leads'); assert.ok(a > 60 && a < 120 && b < -22 && b > -45, `"Go to" leads before the entrance: ${a.toFixed(1)}, ${b.toFixed(1)}`); }
});
