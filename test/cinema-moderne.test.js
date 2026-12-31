// The Cinéma Moderne at the corner of the Avenue William-Fraisse and the Chemin des Epinettes (w28): a low pink hall without a single window, white pilasters and cornices, round at the corner. There a canopy,
// an entrance of dark red stone, the name in red tubes, above it tubes in the shape of a crown. The game showed a town house with shutters there.
// Model: src/world/hero-palud/cinema-moderne.js, cinema-moderne-plan.js.
// cinema-moderne.points.json: places on its walls, cornices, hoods, canopy and roof in the laser survey of 2025, one per cell of 1 to 2 m: [x + 610, z + 275, height - 440] in cm.
// Doors, pilasters, entrance, tubes, colours: a free photograph of January 2026 from across the avenue, its camera fitted to edges and corners of the laser survey (they agree within 5 pixels of 3840).
// The long side along the Chemin des Epinettes is on no free picture: its three doors are certain (the laser met a hood over each of them and the door behind), the pilasters beside them are drawn as on the avenue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { inRing } from '../src/world/buildings/hide.js';
import { triangles, look, gap } from './rays.js';

const PLACES = JSON.parse(readFileSync(new URL('./cinema-moderne.points.json', import.meta.url), 'utf8')), house = KNOWN.cinemaModerne, near = triangles(house, 'near'), far = triangles(house, 'far');
// Plan: (u, c) from the south-west corner, u along the avenue, c towards it. Straight front, a round corner of 4.8 m over 107 degrees, then the long side with three slight bends.
const A = (-56.01 * Math.PI) / 180, O = [-613.472, -265.584], T = [Math.cos(A), Math.sin(A)], N = [-T[1], T[0]], xz = (u, c) => [O[0] + u * T[0] + c * N[0], O[1] + u * T[1] + c * N[1]];
const M = [14.425, -4.8], R = 4.8, TURN = (107 * Math.PI) / 180, SIDE = [[19.015, -6.203], [15.33, -18.25], [13.15, -25.79], [10.79, -32.58], [7.44, -38.58]], ROUND = M[0], END = ROUND + R * TURN;
/** Place before the walls to the streets, unrolled: s from the south-west corner along front, round corner and long side; d metres before the wall. Also the direction out of the wall. */
function street(s, d = 0) {
  if (s <= ROUND) return [s, d, 0, 1];
  if (s <= END) { const a = (s - ROUND) / R; return [M[0] + (R + d) * Math.sin(a), M[1] + (R + d) * Math.cos(a), Math.sin(a), Math.cos(a)]; }
  let t = s - END; for (let i = 0; i + 1 < SIDE.length; i++) { const [p, q] = [SIDE[i], SIDE[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), v = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; if (t <= l || i + 2 === SIDE.length) return [p[0] + v[0] * t - v[1] * d, p[1] + v[1] * t + v[0] * d, -v[1], v[0]]; t -= l; }
}
/** What somebody sees who stands `from` before the wall at s and looks straight at it: depth (metres before the wall's line), material, colour. */
function see(s, y, { L = near, from = 2.6, skip = [] } = {}) { const [u, c, du, dc] = street(s, from), [x, z] = xz(u, c), h = look(skip.length ? L.filter((P) => !skip.includes(P.part)) : L, [x, y, z], [-(du * T[0] + dc * N[0]), 0, -(du * T[1] + dc * N[1])]); return { d: from - (h?.t ?? Infinity), part: h?.part, col: h?.col ?? [0, 0, 0] }; }
const over = (L, u, c, y = 460) => { const [x, z] = xz(u, c), h = look(L, [x, y, z], [0, -1, 0]); return h ? y - h.t : -Infinity; }, overStreet = (s, d, y = 460, L = near) => { const [u, c] = street(s, d); return over(L, u, c, y); };
const under = (s, d, y) => { const [u, c] = street(s, d), [x, z] = xz(u, c), h = look(near, [x, y, z], [0, 1, 0]); return { y: y + (h?.t ?? Infinity), col: h?.col ?? [0, 0, 0] }; };
const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${Number(v).toFixed(2)}, not ${a} to ${b}`), tone = (m) => m.col.map((v) => v.toFixed(2)).join('/');
const white = (m) => Math.min(...m.col) > 0.55 && Math.max(...m.col) - Math.min(...m.col) < 0.09, pink = (m) => m.col[0] > 0.6 && m.col[0] / m.col[1] > 1.08 && m.col[0] / m.col[1] < 1.2 && Math.abs(m.col[1] - m.col[2]) < 0.06, wine = (m) => m.col[0] < 0.25 && m.col[0] > 1.6 * m.col[1], black = (m) => Math.max(...m.col) < 0.09;
const PILASTERS = [0.53, 4.31, 7.85, 11.65, 12.75], DOORS = [[2.48, 433.0], [9.8, 434.0], [31.09, 434.12], [39.7, 434.12], [48.97, 434.12]];

test('the Cinéma Moderne has a model of its own', () => { assert.ok(house, 'no entry "cinemaModerne" in known.js'); assert.ok(near.length > 3000 && far.length > 200, `${near.length} and ${far.length} triangles`); });

for (const [name, P] of Object.entries(PLACES)) test(`${name}: what the laser saw is there`, () => {
  const e = []; for (let i = 0; i < P.length; i += 3) { const p = [P[i] / 100 - 610, 440 + P[i + 2] / 100, P[i + 1] / 100 - 275]; e.push([gap(near, p), ...p]); }
  e.sort((p, q) => p[0] - q[0]); const share = e.filter((v) => v[0] < 0.12).length / e.length, mid = e[e.length >> 1]?.[0];
  if (process.env.HOLES) console.log(name, e.length, 'median', mid.toFixed(3), 'share', share.toFixed(2), e.filter((v) => v[0] >= 0.12).map((v) => v.map((x) => x.toFixed(2)).join('/')).join(' '));
  assert.ok(mid < 0.06, `median ${mid.toFixed(3)} m`); assert.ok(share > 0.9, `only ${(100 * share).toFixed(0)} % of the places within 12 cm`);
});

test('the roof falls from the west to its edges as in the survey', () => {
  const e = []; for (const [lod, L] of [['near', near], ['far', far]]) for (let i = 0; i < PLACES.roof.length; i += 3) { const [x, z, y] = PLACES.roof.slice(i, i + 3), h = look(L, [x / 100 - 610, 460, z / 100 - 275], [0, -1, 0]), d = Math.abs(460 - (h?.t ?? Infinity) - (440 + y / 100)); e.push(d); between(d, 0, 0.12, `${lod}: roof at ${(x / 100 - 610).toFixed(1)}, ${(z / 100 - 275).toFixed(1)}`); }
  e.sort((a, b) => a - b); assert.ok(e[e.length >> 1] < 0.03, `median ${e[e.length >> 1]}`);
});

// (pale: in the photograph the red of the walls is 3 to 5 % stronger than that of the white beside them)
test('no window anywhere: pink walls between white pilasters, over them white bands', () => {
  for (const s of [1.2, 5.6, 6.6, 8.5, 10.98, 12.2, 13.6]) { const m = see(s, 436.9); assert.ok(pink(m), `wall at ${s} not pink: ${tone(m)}`); between(m.d, -0.08, 0.03, `wall at ${s}`); }
  for (const s of [2, 5, 8, 11, 13.9, 16.2, 18.8, 21, 25, 30, 37, 44, 52, 57]) { const m = see(s, 441.9, { skip: ['paint', 'neon'] }); assert.ok(pink(m), `upper wall at ${s} not pink: ${tone(m)}`); between(m.d, -0.08, 0.05, `upper wall at ${s}`); }
  for (const s of PILASTERS) { const m = see(s, 436.6), k = see(s, 439.6), f = see(s, 434.6); for (const [q, what] of [[m, 'pilaster'], [k, 'capital'], [f, 'base']]) assert.ok(white(q), `${what} at ${s} not white: ${tone(q)}`); between(m.d, 0.02, 0.09, `pilaster at ${s}`); assert.ok(k.d > m.d + 0.03 && f.d > m.d + 0.02, `at ${s} capital and base stand out: ${m.d.toFixed(2)}, ${k.d.toFixed(2)}, ${f.d.toFixed(2)}`); for (const e of [-0.5, 0.5]) if (s + e > 0.1 && Math.abs(s + e - 12.2) > 0.1) assert.ok(pink(see(s + e, 436.6)), `the pilaster at ${s} is too wide`); }
  for (const s of [3, 6, 10, 13.6, 16.5, 20, 24, 35, 45, 56]) for (const y of [440.15, 441.24]) assert.ok(white(see(s, y, { skip: ['paint', 'neon'] })), `no white band at ${s}, ${y}: ${tone(see(s, y))}`);
  for (const s of [5.5, 13.6, 27, 35.5, 44]) { const m = see(s, 434.3); assert.ok(white(m), `plinth at ${s}: ${tone(m)}`); between(m.d, 0, 0.12, `plinth at ${s}`); }
  assert.equal(near.filter((P) => P.part === 'glass' && Math.max(P[1], P[4], P[7]) > 436.6).length, 0, 'glass above the entrance');
});

test('two cornices run round all three sides, dark metal on them', () => {
  for (const s of [2, 7, 12, 15.5, 18, 21, 26, 34, 42, 50, 57]) {
    const c = see(s, 440.7), t = see(s, 442.87); between(c.d, 0.5, 0.66, `lower cornice at ${s}`); between(t.d, 0.38, 0.5, `edge of the roof at ${s}`); assert.ok(white(c), `cornice at ${s}: ${tone(c)}`); assert.ok(black(t), `no dark metal at ${s}: ${tone(t)}`);
    between(overStreet(s, 0.5, 442), 440.86, 441.0, `upper side of the cornice at ${s}`); between(overStreet(s, 0.05, 442), 441.05, 441.25, `its metal at the wall at ${s}`); between(overStreet(s, 0.3), 442.84, 442.98, `roof edge at ${s}`);
  }
});

test('five doors with white leaves under hoods, set back in a moulded frame', () => {
  for (const [s, y0] of DOORS) {
    const leaf = see(s - 0.42, y0 + 1.7); assert.ok(white(leaf), `no white leaf at ${s}: ${tone(leaf)}`); between(leaf.d, -0.36, -0.2, `leaf at ${s}`); assert.ok(white(see(s, 437.05)), `no panel over the door at ${s}`);
    for (const e of [-0.92, 0.92]) { const f = see(s + e, 436); assert.ok(white(f), `no frame beside the door at ${s + e}`); between(f.d, 0.03, 0.11, `frame at ${s + e}`); }
    between(see(s, 438.27).d, 0.3, 0.45, `hood at ${s}`); between(overStreet(s, 0.3, 439), 438.26, 438.4, `upper side of the hood at ${s}`); assert.ok(see(s - 1.4, 438.27).d < 0.1 && see(s + 1.4, 438.27).d < 0.1, `the hood at ${s} is too long`);
  }
});

test('five steps lead up to the second door, two to the first', () => {
  for (const [d, y] of [[0.15, 433.76], [0.45, 433.55], [0.75, 433.34], [1.05, 433.17]]) between(overStreet(9.7, d, 435), y - 0.08, y + 0.08, `step ${d} m before the second door`);
  for (const [d, y] of [[0.18, 432.76], [0.52, 432.56]]) between(overStreet(2.4, d, 435), y - 0.08, y + 0.08, `step ${d} m before the first door`);
  for (const s of [7.5, 12.1]) assert.ok(overStreet(s, 0.6, 435) < 433.1, `a step at ${s}`);
  const rail = near.filter((P) => P.part === 'paint' && Math.min(P[1], P[4], P[7]) > 434.1 && Math.max(P[1], P[4], P[7]) < 434.8).map((P) => { const x = (P[0] + P[3] + P[6]) / 3 - O[0], z = (P[2] + P[5] + P[8]) / 3 - O[1]; return [x * T[0] + z * T[1], x * N[0] + z * N[1]]; }).filter(([u, c]) => c > 0.25 && c < 1.1 && u > 8 && u < 11.4); assert.ok(rail.some(([u]) => u < 9.2) && rail.some(([u]) => u > 10.4), 'no handrails beside the steps');
});

test('a thin white canopy runs round the corner, open below', () => {
  for (const s of [14.6, 16, 17.5, 19, 21]) { const f = see(s, 438.28, { from: 3.4 }); between(f.d, 2.2, 2.3, `edge of the canopy at ${s}`); assert.ok(white(f), `edge at ${s}: ${tone(f)}`); const b = under(s, 1.4, 436); between(b.y, 438.02, 438.16, `underside at ${s}`); assert.ok(b.col[0] > 1.5 * b.col[1], `underside at ${s} not brown: ${tone(b)}`); between(overStreet(s, 1.2, 439), 438.24, 438.46, `upper side at ${s}`); }
  for (const [s, d] of [[12.8, 1], [22.6, 1]]) assert.ok(overStreet(s, d, 439) < 435, `the canopy is too long at ${s}`); assert.ok(over(near, 13.3, 1.9, 439) > 438.2, 'the canopy ends before its western corner');
  for (const s of [14.5, 16, 17.44, 19, 21]) for (const d of [1.5, 2]) assert.ok(see(s, 436, { from: 4 }).d < 0.6, `something stands under the canopy at ${s}, ${d}`);
});

test('the entrance: dark red stone over a black plinth, glass doors set back between two showcases', () => {
  for (const [s, y] of [[14.6, 436], [14.6, 437.6], [20.6, 437], [21.4, 435.5], [17.4, 437.95]]) { const m = see(s, y); assert.ok(wine(m), `stone at ${s}, ${y}: ${tone(m)}`); between(m.d, -0.06, 0.06, `stone at ${s}, ${y}`); }
  for (const s of [14.6, 20.8, 21.5]) assert.ok(black(see(s, 434.25)), `plinth at ${s}: ${tone(see(s, 434.25))}`);
  for (const s of [16.9, 18]) { const m = see(s, 435.4); assert.equal(m.part, 'glass', `no glass door at ${s}`); between(m.d, -1.15, -0.7, `glass door at ${s}`); }
  for (const s of [15.7, 19.2]) { const m = see(s, 435.4, { skip: ['pane'] }); between(m.d, -0.1, 0.24, `showcase at ${s}`); assert.ok(see(s, 435.4).d > 0.1, `the showcase at ${s} does not stand out`); const b = see(s - 0.27, 434.75, { skip: ['pane'] }); assert.ok(b.col[0] > 2 * b.col[1], `the showcase at ${s} is not red inside: ${tone(b)}`); }
  for (const s of [21.95, 22.15]) assert.ok(pink(see(s, 436.5)), `no pink strip after the stone at ${s}`); assert.ok(white(see(22.7, 436.5)), 'no pilaster at the end of the round corner');
  // black steps in the curve; to the right they run into the rising pavement
  for (const [d, y] of [[0.2, 434.09], [0.5, 433.92], [0.8, 433.75]]) between(overStreet(15.6, d, 435), y - 0.04, y + 0.04, `black step ${d} m before the entrance`); assert.ok(overStreet(21.6, 0.5, 435) < 434.05, 'the steps run on to the right');
});

test('a night door stands open in the entrance: at either side a leaf of glass in a dark frame, folded back against the stone', () => {
  for (const side of [-1, 1]) for (const [d, want] of [[-0.1, 'stone'], [-0.3, 'frame'], [-0.6, 'glass'], [-0.83, 'frame']]) { // (from the middle of the opening straight to the side, met d metres behind the front)
    const m = 17.44, turn = 1.02 / R, [u, c, nu, nc] = street(m, (R + d) * Math.cos(turn) - R), [x, z] = xz(u, c), v = [side * nc, -side * nu], h = look(near, [x, 435.5, z], [v[0] * T[0] + v[1] * N[0], 0, v[0] * T[1] + v[1] * N[1]]), stone = (R + d) * Math.sin(turn), what = `${side < 0 ? 'left' : 'right'}, ${-d} m behind the front`;
    if (want === 'stone') { assert.ok(wine(h), `no stone ${what}: ${tone(h)}`); between(h.t, stone - 0.02, stone + 0.02, `stone ${what}`); continue; }
    between(h.t, stone - 0.13, stone - 0.02, `leaf ${what}`); if (want === 'glass') assert.equal(h.part, 'glass', `no glass ${what}`); else assert.ok(h.part !== 'glass' && black(h), `no dark frame ${what}: ${h.part} ${tone(h)}`);
  }
});

test('the name in red tubes under the canopy, black letters on a white board', () => {
  const on = (P) => [0, 3, 6].map((i) => { const x = P[i] - O[0], z = P[i + 2] - O[1], u = x * T[0] + z * T[1], c = x * N[0] + z * N[1]; return [ROUND + R * Math.atan2(u - M[0], c - M[1]), P[i + 1], Math.hypot(u - M[0], c - M[1]) - R]; });
  const red = near.filter((P) => P.part === 'neon' && P.col[0] > 3 * P.col[1]).map(on).filter((q) => q.every(([s, y, d]) => y > 437.15 && y < 437.95 && d > 0 && d < 0.6 && s > 15 && s < 20)), s = red.flat().map((v) => v[0]); assert.ok(red.length > 60, `${red.length} triangles of red tubes`);
  between(Math.min(...s), 15.6, 15.95, 'left end of the name'); between(Math.max(...s), 19.2, 19.6, 'right end of the name');
  for (const x of [15.4, 17.5, 19.5]) { const m = see(x, 436.68); assert.ok(white(m), `no white board at ${x}: ${tone(m)}`); between(m.d, 0.05, 0.3, `board at ${x}`); }
  const ink = near.filter((P) => Math.max(...P.col) < 0.05 && P.part === 'paint').map(on).filter((q) => q.every(([s_, y, d]) => y > 436.8 && y < 437.25 && d > 0.05 && d < 0.35 && s_ > 15.3 && s_ < 19.6)), t = ink.flat().map((v) => v[0]); assert.ok(ink.length > 100, `${ink.length} triangles of black letters`); between(Math.min(...t), 15.45, 15.8, 'left end of the letters'); between(Math.max(...t), 18.9, 19.3, 'right end of the letters');
});

test('tubes over the canopy: a yellow crown between two white scrolls, five white V', () => {
  const hit = (s, y, r = 0.05) => { let best = null; for (let ds = -r; ds <= r + 1e-9; ds += 0.015) for (let dy = -r; dy <= r + 1e-9; dy += 0.015) { const m = see(s + ds, y + dy, { L: front }); if (m.d > 0.06 && (!best || m.d > best.d)) best = m; } return best; }, front = near.filter((P) => Math.min(P[1], P[4], P[7]) < 442.8 && Math.max(P[1], P[4], P[7]) > 438.6);
  for (const [s, y] of [[17.03, 442.445], [17.6, 442.575], [18.17, 442.445], [17.22, 441.47], [17.95, 441.47]]) { const m = hit(s, y); assert.ok(m && m.col[2] < 0.6 * m.col[0] && m.col[1] > 0.5 * m.col[0], `no yellow tube at ${s}, ${y}`); }
  for (const [s, y] of [[15.5, 441.95], [16.45, 441.98], [14.21, 441.65], [19.6, 442.05], [18.75, 441.95], [21.13, 441.75]]) { const m = hit(s, y, 0.09); assert.ok(m && m.d < 0.4 && Math.max(...m.col) - Math.min(...m.col) < 0.12, `no scroll at ${s}, ${y}: ${JSON.stringify(m)}`); }
  for (let i = 0; i < 5; i++) { const s = 14.95 + 1.26 * i; for (const [e, y] of [[0, 438.95], [-0.14, 439.7], [0.14, 439.7]]) assert.ok(hit(s + e, y, 0.05), `no white V at ${(s + e).toFixed(2)}, ${y}`); assert.ok(!hit(s, 440.2, 0.02), `the V at ${s.toFixed(2)} is filled`); }
});

test('chimney, flared vent and skylight stand on the roof', () => {
  for (const [u, c, y, what] of [[13.1, -1.5, 444.36, 'ridge of the chimney'], [1.0, -1.05, 444.25, 'vent'], [10.55, -0.65, 443.42, 'skylight'], [6.15, -24.4, 443.35, 'hatch'], [8.5, -11.65, 443.35, 'hatch'], [9.25, -7.4, 443.35, 'hatch']]) for (const [lod, L] of [['near', near], ['far', far]]) between(over(L, u, c), y - 0.2, y + 0.3, `${lod}: ${what}`);
});

test('the houses next door keep their walls, eaves and roofs', () => {
  assert.ok(house, 'no model'); const R_ = house.hide().map((r) => r.ring ?? r), gone = (u, c) => { const [x, z] = xz(u, c); return R_.some((r) => inRing(x, z, r)); };
  // middles of surveyed triangles: walls over the roof of the hall, eaves, the low front of the restaurant, roofs in the court
  for (const [u, c, what] of [[-0.82, -6.38, 'wall'], [-0.86, -6.62, 'wall'], [-1.12, -7.92, 'wall'], [-1.48, -9.71, 'wall'], [-1.92, -11.88, 'wall'], [-1.0, -6.51, 'eaves'], [-1.28, -7.89, 'eaves'], [-2.25, -12.29, 'eaves'], [-0.77, -0.01, 'low front'], [-0.33, -0.1, 'low front'], [-0.87, -2.03, 'terrace'], [-1.24, -19.86, 'roof in the court'], [-2.04, -37.24, 'roof in the court'], [0.38, -38.06, 'roof in the court']]) assert.ok(!gone(u, c), `the model takes away: ${what} at ${u}, ${c}`);
  // and what goes: the hall's own roof, the old canopy
  for (const [u, c] of [[5.38, -4.45], [-0.62, -10.66], [2.56, -32.56], [5.48, -36.83], [19.99, -4.61], [17.74, 0.12], [13.35, 0.52]]) assert.ok(gone(u, c), `the old hall stays at ${u}, ${c}`);
  // the roof meets the neighbour's wall
  for (const [u, c] of [[-0.75, -6.7], [-1.0, -8.5], [-1.5, -10.8]]) between(over(near, u, c), 442.95, 443.3, `roof at the neighbour's wall at ${u}, ${c}`);
});

test('a rider meets the walls where they stand and passes under the canopy', async () => {
  const hf = await Heightfield.load(), cw = new CollisionWorld(hf); for (const m of ['stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(cw, { assets, heightfield: hf, config: {} });
  const hit = (s, d) => { const [u, c] = street(s, d), [x, z] = xz(u, c); return cw.collide(x, z, 0.35, hf.getHeight(x, z)).hit; };
  for (const s of [0.6, 4.3, 5.9, 7.2, 12.5, 13.7, 14.6, 16.5, 18.4, 20.4, 22, 23.2, 26, 31.1, 34, 39.7, 44.5, 49, 53, 57.4]) assert.equal(hit(s, 0.2), true, `nothing at the wall at ${s}`);
  for (const s of [4.3, 6, 12.6, 14.6, 16, 17.5, 19, 21, 22.5, 26, 31.1, 39.7, 49, 57]) assert.equal(hit(s, 1.75), false, `something before the wall at ${s}`);
  assert.equal(hit(9.8, 0.9), true, 'nobody rides up the steps of the second door'); assert.equal(hit(15.6, 1.0), true, 'nobody rides up the black steps');
});
