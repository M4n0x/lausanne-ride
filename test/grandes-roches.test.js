// Escaliers des Grandes-Roches (report 155): the stairs from the Rue Saint-Martin up beside the north pier of the Pont Bessières to the terrace over the Rue Charles-Vuillermet: five flights,
// four landings, the parapets of concrete with their lights, the yard with its rendered wall, the masonry under the upper flights with two blind arches, the wall of the terrace.
// One model draws all of it (src/world/hero-palud/roches.js, numbers: roches-plan.js); walls, railings and stairs of the other layers stood in each other there.
// Heights and faces: laser survey of April 2025, medians within 0.25 to 0.4 m. Number of steps, lights, railings, arches: free photographs of 2020 and the aerial photo, their cameras fitted to the laser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { parseWalls } from '../src/world/walls/format.js';
import { parseProps } from '../src/world/props/format.js';
import { parseBushes } from '../src/world/grass/format.js';
import { across } from '../src/world/stairs/mesh.js';
import { triangles, look } from './rays.js';
import { buildChunkArrays, CELLS } from '../src/world/terrain/geometry.js';

const file = (f) => readFileSync(new URL(`../public/data/${f}`, import.meta.url)), json = (f) => JSON.parse(f.endsWith('.gz') ? gunzipSync(file(f)) : file(f));
const { buildRoches } = await import('../src/world/hero-palud/roches.js').catch(() => ({})), house = buildRoches && { build: buildRoches };   // (no model: nothing stands there, every test says what is missing)
const near = triangles(house, 'near'), far = triangles(house, 'far'), { world, heightfield: hf } = await loadWorld();
// a up along the lower flights, b to their right; c along the wall of the terrace to the west, from the pier, d out of it towards the yard
const S = (a, b, y) => [169.35 - 0.3556 * a + 0.9346 * b, y, -778.63 - 0.9346 * a - 0.3556 * b], T = (c, d, y) => [161.6 - 0.9802 * c + 0.198 * d, y, -797.745 + 0.198 * c + 0.9802 * d];
const mix = (R, s) => { let i = 0; while (i + 2 < R.length && s > R[i + 1][0]) i++; const [p, u] = R[i], [q, v] = R[i + 1]; return u + ((v - u) * (s - p)) / (q - p); };
/** What somebody meets who looks from one place to another: metres on the way, material, colour. */
const see = (p, q, L = near) => { const d = q.map((v, i) => v - p[i]), l = Math.hypot(...d), h = look(L, p, d.map((v) => v / l), l); return { t: h ? h.t : Infinity, part: h?.part, col: h?.col ?? [0, 0, 0], tone: h?.tone ?? [0, 0, 0] }; };
const under = (p, L = near, reach = 14) => { const h = look(L, p, [0, -1, 0], reach); return h ? { y: p[1] - h.t, col: h.col } : { y: -Infinity, col: [0, 0, 0] }; };
const fits = (rows, tol, what) => assert.deepEqual(rows.filter(([, got, want]) => !(Math.abs(got - want) <= tol)).map(([at, got, want]) => `${at}: ${Number(got).toFixed(2)}, not ${want.toFixed(2)}`), [], what);
const bare = near.filter((P) => P.part !== 'leaves');   // (ivy lies on the right parapet beside the pier)
const pale = (m) => Math.min(...m.col), brown = (m) => m.col[0] - m.col[2];

// name, axes, start, run of a step, steps, foot, rise, where one looks across the width
const FLIGHTS = [['first', S, 0, 8.6 / 26, 26, 492.13, 4.04 / 26, [-1.55, 0, 1.65]], ['second', S, 10.56, 3.8 / 12, 12, 496.17, 1.78 / 12, [-1.55, -0.5, 0.3]], ['third', S, 15.4, 2.86 / 9, 9, 497.95, 1.32 / 9, [-1.55, -0.7, 0.1]],
  ['fourth', T, 0.8, 6.62 / 20, 20, 499.27, 3.33 / 20, [0.15, 1.2, 2.35]], ['fifth', T, 8.67, 6.63 / 20, 20, 502.6, 3.22 / 20, [0.4, 1.2, 2.35]]];
const LEFT = [[0, 493.2], [8.55, 497.17], [10.6, 497.17], [14.5, 498.9]], LEFT2 = [[15.44, 499.06], [18.2, 500.31]], RIGHT = [[0, 493.2], [8.6, 497.17]], RIGHT2 = [[10.85, 497.28], [14.5, 498.98], [15.5, 499.06], [18.3, 500.33]];

test('Escaliers des Grandes-Roches: 87 steps in five flights, each tread on its measured height, and four landings', () => {
  const off = [];
  for (const [name, at, s0, run, n, y0, rise, across] of FLIGHTS) for (let k = 1; k < n; k++) for (const w of across) {
    const p = at(s0 + k * run, w, y0 + k * rise + 0.8), y = under(p).y - y0 - k * rise; if (!(Math.abs(y) < 0.02)) off.push(`${name}, tread ${k} at ${w}: ${y.toFixed(2)}`);
  }
  assert.deepEqual(off.slice(0, 8), [], `${off.length} places of treads`);
  fits([[9.2, -1, 496.17], [9.2, 0, 496.17], [9.2, 1.3, 496.17], [10.4, 0, 496.17], [10.95, 1.3, 496.17], [14.9, -1.2, 497.95], [14.9, 0.1, 497.95], [18.7, -1.2, 499.27], [18.7, 0, 499.27], [19.6, -0.6, 499.27]].map(([a, b, y]) => [`(${a}, ${b})`, under(S(a, b, y + 0.8)).y, y]), 0.03, 'landings of the lower flights');
  fits([[0.3, 1, 499.27], [8, 0.5, 502.6], [8, 2.2, 502.6]].map(([c, d, y]) => [`(${c}, ${d})`, under(T(c, d, y + 0.8)).y, y]), 0.03, 'landings of the upper flights');
});

test('Escaliers des Grandes-Roches: at the head of every flight a white band across its width, at the foot of all but the first white dashes on the lowest step', () => {
  for (const [name, at, s0, run, n, y0, rise, across] of FLIGHTS) {
    const head = s0 + (n - 0.5) * run + 0.15; for (const w of across) assert.ok(pale(under(at(head, w, y0 + n * rise + 0.8))) > 0.5, `${name}: no white band at ${w}`);
    assert.ok(pale(under(at(s0 + (n / 2 | 0) * run, across[1], y0 + n * rise))) < 0.5, `${name}: white in the middle, too`);
    if (name === 'first') continue;
    let on = 0, was = false, dashes = 0; const [w0, , w1] = across, N = 120; for (let i = 0; i <= N; i++) { const is = pale(under(at(s0 + run, w0 + ((w1 - w0) * i) / N, y0 + rise + 0.6))) > 0.5; on += is; if (is && !was) dashes++; was = is; }
    assert.ok(dashes >= 5 && dashes <= 8 && on / N > 0.3 && on / N < 0.75, `${name}: ${dashes} dashes, ${(on / N).toFixed(2)} of its width`);
  }
});

test('Escaliers des Grandes-Roches: parapets of concrete, 20 cm thick, a metre over the steps, on both sides of the lower flights', () => {
  const wall = (R, a, b0, b1, out) => { const y = mix(R, a), s = Math.sign(b1), i = see(S(a, 0, y - 0.35), S(a, s * 4, y - 0.35)).t, o = see(S(a, s * 4, y - 0.12), S(a, 0, y - 0.12)).t; return [[`top at ${a}`, under(S(a, (b0 + b1) / 2, y + 1), bare).y, y], [`inside at ${a}`, i, Math.abs(b0)], [`outside at ${a}`, 4 - o, Math.abs(b1)]].slice(0, out ? 3 : 2); };
  fits([1, 3, 5, 7, 9.5, 12, 14].flatMap((a) => wall(LEFT, a, -1.72, -1.92, true)), 0.06, 'on the left'); fits([15.7, 17, 18].flatMap((a) => wall(LEFT2, a, -1.72, -1.92, true)), 0.06, 'on the left, over the yard');
  fits([1, 3, 5, 7, 8.4].flatMap((a) => wall(RIGHT, a, 1.8, 2, true)), 0.06, 'on the right');
  fits([[11.8, 0.66, 0.86], [13, 0.57, 0.8], [14.4, 0.47, 0.72]].flatMap(([a, b0, b1]) => wall(RIGHT2, a, b0, b1, false)), 0.07, 'on the right, second flight'); fits([15.2, 16.5, 17.8].map((a) => wall(RIGHT2, a, 0.32, 0.52, false)[0]), 0.08, 'on the right, third flight');
  // the coursed masonry of the passage under the left one, smooth concrete under the right one
  for (const a of [3, 6, 9, 12]) { const y = 492.7 + 0.2 * a, l = see(S(a, -4, y), S(a, 0, y)), r = see(S(a, 4.5, y), S(a, 0, y)); assert.ok(Math.abs(4 - l.t - 1.92) < 0.08, `the wall over the passage at ${a}: ${(4 - l.t).toFixed(2)}`); if (a < 8) { assert.ok(Math.abs(4.5 - r.t - 2) < 0.06, `the wall over the car park at ${a}`); assert.ok(pale(r) > pale(l) * 1.4, `concrete is paler than the masonry at ${a}`); } }
});

test('Escaliers des Grandes-Roches: square lights in the left parapet, a handrail under its top', () => {
  for (const [a, y] of [[2.8, 493.9], [4.58, 494.78], [13.52, 498.17], [15.96, 498.93], [17.53, 499.68]]) { const on = see(S(a, -0.6, y), S(a, -3, y)), beside = see(S(a + 0.45, -0.6, y + 0.1), S(a + 0.45, -3, y + 0.1)); assert.ok(pale(on) > 0.6 && pale(beside) < 0.5, `light at ${a}: ${on.col.map((v) => v.toFixed(2))}, beside ${beside.col.map((v) => v.toFixed(2))}`); }
  for (const a of [2, 5, 7.5, 12, 13]) { let best = 9; for (let y = mix(LEFT, a) - 0.3; y < mix(LEFT, a) - 0.02; y += 0.01) best = Math.min(best, see(S(a, 0, y), S(a, -3, y)).t); assert.ok(best > 1.55 && best < 1.68, `handrail at ${a}: ${best.toFixed(2)} m from the middle`); }
});

test('Escaliers des Grandes-Roches: between the two parts of the left parapet a small gate of bars to the yard, on the right of the lower landing a railing of upright slats', () => {
  let through = 0, n = 0; for (let a = 14.54; a < 15.42; a += 0.02) for (const y of [498.2, 498.45, 498.7]) { n++; if (see(S(a, -1, y), S(a, -4, y)).t === Infinity) through++; }
  assert.ok(through / n > 0.5 && through / n < 0.9, `one sees through ${(through / n).toFixed(2)} of the gate`); for (const a of [14.7, 15, 15.3]) assert.ok(world.collide(...at2(S(a, -1.82)), 0.25, 497.95, {}).hit, `the gate is open at ${a}`);
  let hit = 0; n = 0; for (let a = 8.8; a < 10.2; a += 0.011) for (const y of [496.45, 496.7, 496.95]) { n++; const t = see(S(a, 0.8, y), S(a, 3, y)).t; if (t < Infinity) { hit++; assert.ok(Math.abs(t + 0.8 - 1.65) < 0.08, `slat at ${a.toFixed(2)}: b ${(t + 0.8).toFixed(2)}`); } }
  assert.ok(hit / n > 0.25 && hit / n < 0.75, `slats cover ${(hit / n).toFixed(2)}`); for (const a of [9, 9.9, 11]) assert.equal(see(S(a, 1.3, 497.35), S(a, 3, 497.35)).t, Infinity, `something over the slats at ${a}`);
});
function at2([x, , z]) { return [x, z]; }

test('Escaliers des Grandes-Roches: the yard over the passage: a rendered wall with a dark coping and a railing of three rails, no stone', () => {
  const face = (b) => 14 - 0.132 * (b + 2);
  fits([-6.5, -5, -3.6, -2.7].flatMap((b) => [493.4, 495, 496.6, 497.8].map((y) => [`face at ${b}, ${y}`, 11 + see(S(11, b, y), S(17, b, y)).t, face(b)])), 0.06, 'the wall'); for (const b of [-5, -3.6]) assert.ok(pale(see(S(11, b, 495), S(17, b, 495))) > 0.32, 'the render is pale');
  const cap = see(S(11, -4, 498.2), S(17, -4, 498.2)); assert.ok(11 + cap.t < face(-4) - 0.03 && pale(cap) < 0.3, `a dark coping stands out: ${(11 + cap.t - face(-4)).toFixed(2)}, ${pale(cap).toFixed(2)}`); assert.ok(Math.abs(under(S(face(-4) + 0.05, -4, 499.1)).y - 498.26) < 0.4);
  for (const y of [498.66, 498.99, 499.31]) for (const b of [-6, -4.4, -2.9]) assert.ok([-0.03, -0.015, 0, 0.015, 0.03].some((e) => see(S(12, b, y + e), S(16, b, y + e)).t < Infinity), `rail at ${y}, ${b}`);
  for (const y of [498.5, 498.83, 499.15, 499.5]) for (const b of [-6, -4.4, -2.9]) assert.equal(see(S(12, b, y), S(16, b, y)).t, Infinity, `open between the rails at ${y}, ${b}`);
  for (const b of [-6, -4, -2.4]) assert.ok(world.collide(...at2(S(face(b) + 0.1, b)), 0.3, 497.9, {}).hit, 'the railing stops people');
  for (const [a, b] of [[15.5, -3], [16, -5], [16.8, -7], [17, -10]]) assert.ok(Math.abs(world.groundAt(...at2(S(a, b)), 498.4, {}).y - 497.88) < 0.12, `ground of the yard at (${a}, ${b})`);
});

test('Escaliers des Grandes-Roches: the wall under the upper flights with two blind arches, the steps as blocks that stand out over it, a railing of bars', () => {
  const at = (c, y, L = near) => 5 - see(T(c, 5, y), T(c, -1, y), L).t;
  fits([[1.8, 498.6], [3.6, 499.4], [5.4, 500.3], [7.2, 501.4], [8.4, 501], [9.5, 500], [12.8, 500], [16.1, 501]].map(([c, y]) => [`(${c}, ${y})`, at(c, y), 2.51]), 0.05, 'its face');
  fits([[10.8, 499], [11.1, 500.5], [11.6, 500], [13.9, 499.5], [14.5, 501], [15.1, 500]].map(([c, y]) => [`(${c}, ${y})`, at(c, y), 2.17]), 0.07, 'the arches lie back'); fits([[11.1, 502.1], [14.55, 502.85], [10.1, 501.6], [12.15, 501.6]].map(([c, y]) => [`(${c}, ${y})`, at(c, y), 2.51]), 0.05, 'their heads are round');
  assert.ok(pale(see(T(11.1, 5, 500.4), T(11.1, -1, 500.4))) > 1.3 * pale(see(T(12.8, 5, 500.4), T(12.8, -1, 500.4))), 'they are plastered');
  let blocks = 0; for (const [s0, run, y0, rise] of [[0.8, 0.331, 499.27, 0.1665], [8.67, 0.3315, 502.6, 0.161]]) for (let k = 2; k < 19; k++) { const c = s0 + k * run, y = y0 + k * rise, o = at(c, y - 0.08); if (o > 2.53 && o < 2.66) blocks++; } assert.ok(blocks >= 32, `${blocks} of 34 ends of steps stand out`);
  for (const c of [2, 4, 6, 8, 10.5, 13]) { const y = c < 7.42 ? 499.27 + ((c - 0.8) * 3.33) / 6.62 : c < 8.67 ? 502.6 : 502.6 + ((c - 8.67) * 3.22) / 6.63; let top = -1; for (let d = 2.4; d < 2.62; d += 0.01) top = Math.max(top, under(T(c, d, y + 1.6)).y - y); assert.ok(Math.abs(top - 1) < 0.08, `handrail at ${c}: ${top.toFixed(2)} over the steps`);
    let n = 0, hit = 0; for (let e = -0.6; e < 0.6; e += 0.013) { const yy = y + (e * (c > 7.42 && c < 8.67 ? 0 : 0.5)); n++; if (see(T(c + e, 2.2, yy + 0.55), T(c + e, 3.4, yy + 0.55)).t < Infinity) hit++; } assert.ok(hit / n > 0.04 && hit / n < 0.3, `bars at ${c}: ${(hit / n).toFixed(2)} covered`); }
});

test('Escaliers des Grandes-Roches: the wall of the terrace in one piece from the pier to the head of the stairs, its ledge, coping and railing', () => {
  const at = (c, y) => 1.6 - see(T(c, 1.6, y), T(c, -1.5, y)).t;
  fits([[0.5, 0], [1.5, 0], [2.5, 0], [3.5, 0], [4.5, 0], [5.5, 0], [6.5, 0], [7.5, 0], [8.5, 0.02], [9.5, 0.02], [11.5, 0.06], [12.5, 0.16], [13.5, 0.22], [14.5, 0.25]].map(([c, d]) => [`at ${c}`, at(c, 505.5), d]), 0.09, 'its face, one storey up');
  for (const c of [1, 4, 7, 10, 13]) { assert.ok(at(c, 506.3) > at(c, 505.9) + 0.05, `no ledge at ${c}`); const top = [-0.38, -0.3, -0.12, -0.05, 0.02].map((d) => under(T(c, d, 508.2)).y).sort((p, q) => p - q)[2]; assert.ok(Math.abs(top - 507.32) < 0.08, `coping at ${c}: ${top.toFixed(2)}`); }
  for (const c of [1.2, 4.2, 7.2, 10.2]) { let rail = -Infinity, n = 0, hit = 0; for (let d = -0.4; d < 0.1; d += 0.01) rail = Math.max(rail, under(T(c, d, 510)).y); assert.ok(rail > 508.4 && rail < 508.75, `its railing at ${c}: ${rail.toFixed(2)}`); for (let e = 0; e < 1; e += 0.013) { n++; if (see(T(c + e, 1, 508), T(c + e, -2, 508)).t < Infinity) hit++; } assert.ok(hit / n < 0.35, `one sees through at ${c}: ${(hit / n).toFixed(2)} covered`); }
});

test('Escaliers des Grandes-Roches: nothing of the other layers in the walls of the model: no railing, no second wall, no block of the stairs', () => {
  const O = [169.35, -778.63], inside = (x, z) => { const X = x - O[0], Z = z - O[1], a = -0.3556 * X - 0.9346 * Z, b = 0.9346 * X - 0.3556 * Z, U = x - 161.6, V = z + 797.745, c = -0.9802 * U + 0.198 * V, d = 0.198 * U + 0.9802 * V; return (a > -0.5 && a < 20.5 && b > -2.6 && b < (a < 11.6 ? 2.6 : 0.9)) || (c > -0.5 && c < 15 && d > -0.6 && d < 3.2); };
  const L = parseProps(json('props/props.json')).fences.filter((f) => f.pts.some(([x, z]) => inside(x, z))); assert.deepEqual(L.map((f) => `railing at ${f.pts.find(([x, z]) => inside(x, z)).map((v) => v.toFixed(1))}`), []);
  const W = parseWalls(json('walls/walls.json.gz')).filter((w) => !w.hero && !/^bessieres/.test(w.id) && w.pts.some((p, i) => i && Array.from({ length: 9 }, (_, k) => k / 8).some((f) => inside(w.pts[i - 1].x + (p.x - w.pts[i - 1].x) * f, w.pts[i - 1].z + (p.z - w.pts[i - 1].z) * f)))); assert.deepEqual(W.map((w) => w.id), [], 'walls');
  const ids = [44390472, 1054564183, 1054564181, 1054564180, 1054564178], F = hf.pits.flights.filter((f) => ids.includes(f.id)); assert.equal(F.length, 5); for (const f of F) assert.ok(f.own && f.bare && !across(f, hf).length, `${f.id} is drawn by the stairs, too`);
  assert.deepEqual(hf.pits.solids.filter((o) => !o.own && Array.from({ length: o.p.length / 2 }, (_, i) => inside(o.p[2 * i], o.p[2 * i + 1])).some(Boolean)).map((o) => o.id), [], 'landings');
});

test('Escaliers des Grandes-Roches: walls, parapets and railings of the model stop the rider, the landings carry', () => {
  const stops = [[S(4, -1.82), 494], [S(9.5, -1.82), 496.17], [S(12.5, -1.82), 497.1], [S(17, -1.82), 498.7], [S(4, 1.9), 494], [S(9.5, 1.65), 496.17], [S(11.4, 0.9), 496.17], [S(12.5, 0.72), 497.1], [S(17, 0.42), 498.7], [T(4, 2.5), 500.9], [T(8, 2.5), 502.6], [T(12, 2.5), 504.2], [T(4, 0), 500.9], [T(12, 0.1), 504.2], [T(5, 2.5), 497.9], [T(12.8, 2.5), 497.9], [S(5, -1.9), 492.5], [S(5, 2), 492.2]];
  assert.deepEqual(stops.filter(([p, y]) => !world.collide(...at2(p), 0.25, y, {}).hit).map(([p, y]) => `${at2(p).map((v) => v.toFixed(1))} at ${y}`), []);
  for (const [a, b, y, free = true] of [[9.5, 0, 496.17], [10.6, 1.3, 496.17], [10.95, 1.5, 496.17, false], [14.9, -0.6, 497.95], [19, -0.6, 499.27]]) { const g = world.groundAt(...at2(S(a, b)), y + 0.4, {}).y; assert.ok(Math.abs(g - y) < 0.06, `(${a}, ${b}): ${g.toFixed(2)}`); assert.ok(!free || !world.collide(...at2(S(a, b)), 0.25, y, {}).hit, `free at (${a}, ${b})`); }
  for (const [c, d] of [[15.6, 1.2], [16.5, 2.4], [17.8, 2.5]]) { const g = world.groundAt(...at2(T(c, d)), 506.2, {}).y; assert.ok(Math.abs(g - 505.86) < 0.08, `the place at the head of the stairs, (${c}, ${d}): ${g.toFixed(2)}`); }
  assert.ok(world.collide(...at2(T(17, 2.85)), 0.25, 505.86, {}).hit, 'its railing');
});

test('Escaliers des Grandes-Roches: a light version from far off with the same outline, both within their budget, no black faces', () => {
  assert.ok(near.length > 3000 && near.length <= 12000, `${near.length} triangles near`); assert.ok(far.length > 100 && far.length <= 900, `${far.length} far`);
  fits([[S, 4, 0, 494.01], [S, 9.5, 0, 496.17], [S, 12.5, -0.6, 497.08], [T, 4, 1.2, 500.9], [T, 8, 1.2, 502.6], [T, 12, 1.2, 504.2], [S, 5, -1.82, 495.52], [S, 5, 1.9, 495.5]].map(([at, p, q, y]) => [`(${p}, ${q})`, under(at(p, q, y + 1.3), far).y, y]), 0.2, 'far');
  for (const [name, L] of [['near', near], ['far', far]]) { const black = L.filter((P) => P.part === 'stone' && Math.max(...P.col) < 0.02).length; assert.ok(black < L.length * 0.02, `${name}: ${black} black faces`); assert.ok(L.every((P) => P.every(Number.isFinite)), name); }
});

// Photographs of May 2020 in the sun: each surface against the white paint at the foot of the pier beside it, which is taken for 0.665 of the light. (planes that stand 25 degrees askew: 15 % on the light)
test('Escaliers des Grandes-Roches: grey stone, pale at the foot of the terrace wall and sooty above, render and concrete without a yellow tint', () => {
  const off = [], light = (c) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, ask = (what, m, want, warm) => { const l = light(m.tone), w = m.tone[0] / m.tone[2]; if (!(Math.abs(l / want - 1) < 0.18)) off.push(`${what}: light ${l.toFixed(2)}, not ${want}`); if (!(w > warm[0] && w < warm[1])) off.push(`${what}: red to blue ${w.toFixed(2)}, not ${warm.join(' to ')}`); };
  const wall = (c, y) => see(T(c, 3, y), T(c, -3, y));
  for (const [c, y] of [[1.6, 501.6], [3.5, 502.2], [5, 502.8]]) ask(`foot of the terrace wall at ${c}`, wall(c, y), 0.47, [1, 1.16]);
  for (const c of [2, 4, 6]) { ask(`terrace wall at ${c}`, wall(c, 504.2), 0.33, [1, 1.16]); ask(`terrace wall under its coping at ${c}`, wall(c, 506.5), 0.235, [1, 1.16]); }
  for (const b of [-2.6, -4, -6]) ask(`render of the yard at ${b}`, see(S(4, b, 494.6), S(16, b, 494.6)), 0.61, [1.05, 1.22]);
  for (const a of [2, 5, 7.5]) { const y = 492.6 + 0.2 * a, m = see(S(a, 4.5, y), S(a, 0, y)); ask(`right parapet at ${a}`, m, 0.39, [1, 1.16]); }
  assert.deepEqual(off, []);
});

test('Escaliers des Grandes-Roches: a climbing plant on the masonry over the yard, up to the fifth step', () => {
  const leaf = (c, y) => see(T(c, 5, y), T(c, 0, y)); for (const [c, y] of [[2.5, 498.3], [2.65, 498.8], [2.55, 499.4]]) { const m = leaf(c, y); assert.ok(m.part === 'leaves' && 5 - m.t > 2.55 && 5 - m.t < 3, `no leaves at ${c}, ${y}: ${m.part}`); }
  for (const [c, y] of [[1.6, 498.6], [3.4, 498.6], [2.55, 500.5], [4.5, 499]]) assert.notEqual(leaf(c, y).part, 'leaves', `leaves at ${c}, ${y}, too`); assert.ok(!far.some((P) => P.part === 'leaves'), 'none from far off');
  // (the laser's class of plants has points of the steps and the railing in it: two bushes had grown out of them)
  const wild = parseBushes(gunzipSync(file('grass/bushes.bin.gz'))).map((b) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]).filter(([x, z]) => { const X = x - 161.6, Z = z + 797.745, c = -0.9802 * X + 0.198 * Z, d = 0.198 * X + 0.9802 * Z; return c > 0 && c < 18 && d > 0 && d < 7; }); assert.deepEqual(wild, [], 'bushes that are not there');
});

/** The ground as it is drawn, cut along the walls and the stairs: its triangles between two corners of the map, with the part 'ground'. */
function groundOf(hf, [x0, z0], [x1, z1]) {
  const out = [], seen = new Set();
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const cx = Math.floor((x - hf.x0) / hf.res / CELLS), cz = Math.floor((z - hf.z0) / hf.res / CELLS), key = `${cx},${cz}`; if (seen.has(key)) continue; seen.add(key);
    const { positions: P, indices: I } = buildChunkArrays(hf, cx, cz, 1, { skirts: false });
    for (let k = 0; k < I.length; k += 3) { const t = [0, 1, 2].flatMap((n) => [...P.subarray(3 * I[k + n], 3 * I[k + n] + 3)]); if (Math.max(t[0], t[3], t[6]) > x0 && Math.min(t[0], t[3], t[6]) < x1 && Math.max(t[2], t[5], t[8]) > z0 && Math.min(t[2], t[5], t[8]) < z1) out.push(Object.assign(t, { part: 'ground', col: [0, 0, 0] })); }
  }
  return out;
}
test('Escaliers des Grandes-Roches: no ground shows before the walls of the model, through its landings or in the corner beside the pier', () => {
  const earth = groundOf(hf, [143, -802], [172, -778]), all = [...near, ...earth], off = {}, bad = (where, at, m) => { (off[where] ??= []).push(`${at.map((v) => v.toFixed(1)).join('/')}: ${m.toFixed(2)}`); };
  const range = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + ((b - a) * i) / Math.round((b - a) / by)), earthy = (p, q) => { const m = see(p, q, all); return m.part === 'ground' ? m.t : null; };
  const LINE = [[0.8, 499.27], [7.42, 502.6], [8.67, 502.6], [15.3, 505.82], [17, 505.86]];
  // from above: treads and landings
  for (const a of range(0.2, 19.4, 0.4)) for (const b of a > 9 && a < 10.4 ? [-1.5, -0.6, 0.4, 1.2] : [-1.5, -0.8, a > 18.4 ? -0.3 : 0, a > 18.4 ? -0.5 : a > 10.4 ? 0.2 : 1.5]) { const p = S(a, b, 507), t = earthy(p, S(a, b, 490)); if (t) bad('over the lower flights', [a, b], 507 - t); }
  for (const c of range(0.2, 15.2, 0.3)) for (const d of [0.2, 0.7, 1.2, 1.7, 2.2]) { const t = earthy(T(c, d, 509), T(c, d, 496)); if (t) bad('over the upper flights', [c, d], 509 - t); }
  // level: the wall of the terrace over the steps, the masonry and the parapet over the yard, the pier's flank over the landing
  for (const c of range(0.15, 15, 0.3)) for (let y = Math.max(499.4, mix(LINE, c) + 0.1); y < 506.8; y += 0.4) { const t = earthy(T(c, 2.2, y), T(c, -1.5, y)); if (t) bad('before the terrace wall', [c, y], 2.2 - t); }
  for (const c of range(1, 15, 0.5)) for (let y = 498.08; y < mix(LINE, c) - 0.4; y += 0.4) { const t = earthy(T(c, 4.6, y), T(c, 1.5, y)); if (t) bad('before the masonry over the yard', [c, y], 4.6 - t); }
  for (const a of range(15.6, 18, 0.4)) for (let y = 498.08; y < 499.6; y += 0.3) { const t = earthy(S(a, -3.4, y), S(a, -1, y)); if (t) bad('before the parapet over the yard', [a, y], t - 3.4); }
  for (const a of range(17.2, 20.4, 0.4)) for (let y = 499.7; y < 505.9; y += 0.4) { const p = S(a, -1.2, y), m = see(p, S(a, 3, y), earth); if (m.t - 1.2 < 0.162 + 0.025 * (y - 503) - 0.438 * (a - 19) + 0.05) bad('before the pier', [a, y], m.t - 1.2); }
  // and none for the wheels: a sliver as high as the terrace stood on the last landing
  for (const [on, u, v, y] of [[S, [14.5, 15.3], [-1.6, 0.4], 497.95], [S, [18.4, 20], [-1.15, -0.6], 499.27], [T, [0.05, 0.78], [0.1, 2.3], 499.27], [T, [7.45, 8.65], [0.1, 2.3], 502.6]]) for (const a of range(...u, 0.05)) for (const b of range(...v, 0.1)) { const p = on(a, b, 0), h = hf.getHeight(p[0], p[2]); if (h > y + 0.03) bad('on a landing', [a, b], h - y); }
  assert.deepEqual(Object.fromEntries(Object.entries(off).map(([k, L]) => [k, `${L.length} places, ${L.slice(0, 5).join(', ')}`])), {});
});
