// Avenue Louis-Ruchonnet 23 to 31, the long house of flats that stands over the arches of the museums' square (w31: the old survey drew it as a plain block with a hole for every window).
// Heights, depths and the whole roof were read from the laser survey of 2025; windows, shutters, stripes and arches of the front from one free photograph of April 2026, laid flat with a camera fitted to
// the house. No free picture shows its other sides: their windows and balconies stand where the laser met sills, floors and parapets. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { loadWorld } from '../src/robot/load-world.js';
import { triangles, look, axes } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { Builder } from '../src/world/hero-palud/geom.js';

const H = KNOWN.ruchonnet, NEAR = triangles(H, 'near'), FAR = triangles(H, 'far'), LODS = [['near', NEAR], ['far', FAR]], { world, heightfield: hf } = await loadWorld();
// The house's own axes: u along the front from its west corner, c out to the avenue (south); everything is the same on both sides of the axis u 30.53.
const T = [0.84805, 0.52992], { at, meet, down, up } = axes([-733.562, -522.84], T, [-0.52992, 0.84805]), AXIS = 30.53;
// Its walls, walked with the outside on the right hand
const FRONT = { west: [[0, 0.46], [13.1, 0.46]], middle: [[13.1, 0], [47.96, 0]], east: [[47.96, 0.46], [61.06, 0.46]] }, WEST = [[0, -27.15], [0, 0.46]], EAST = [[61.06, 0.46], [61.06, -27.15]], COURT = [[48.6, -12.7], [12.44, -12.7]];
const INNER = { west: [[12.44, -12.7], [12.44, -27.15]], east: [[48.6, -27.15], [48.6, -12.7]] }, NORTH = { west: [[12.44, -27.15], [0, -27.15]], east: [[61.06, -27.15], [48.6, -27.15]] };
const FLOORS = [460.19, 463.36, 466.48, 469.56, 472.52], SILLS = [461, 464.4, 467.46, 470.55, 473.77], HEADS = [462.8, 465.86, 468.94, 472.06, 475.1];

/** The front, o m to the right (east) of the axis. */
const front = (L, o, y, from = 5) => { const u = AXIS + o, w = u < 13.1 ? FRONT.west : u > 47.96 ? FRONT.east : FRONT.middle; return meet(L, w, u - w[0][0], y, from); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`), say = (h) => `${h.part} at ${h.d.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`;
const peach = ([r, g, b]) => r / b > 1.35 && r / b < 1.95 && r > g, grey = ([r, , b]) => r / b > 0.95 && r / b < 1.33, orange = ([r, g, b]) => r / b > 2 && r / g > 1.2, green = ([r, g, b]) => g > 1.12 * r && g > 1.25 * b, pale = ([r, g, b]) => Math.min(r, g, b) > 0.35 && r / b < 1.35, both = (o) => [-o, o];

test('ruchonnet: the walls stand where the laser met them; peach round the windows, grey between them, the top floor orange', () => {
  assert.ok(H, 'no model of the house');
  for (const [lod, L] of LODS) {
    for (const o of [...both(3.55), ...both(7.4), ...both(10.85), ...both(14.05), ...both(18.2), ...both(22.1), ...both(26), ...both(29.9)]) for (const y of [465, 468.1, 471.2]) { const h = front(L, o, y); near(h.d, 0, 0.06, `${lod}, grey strip at ${o}, ${y}`); assert.ok(grey(h.tone), `${lod}, strip at ${o}, ${y}: ${say(h)}`); }
    for (const o of [...both(1.63), ...both(9.25), ...both(12.5), ...both(20.2), ...both(27.95)]) for (const y of [463.95, 467.05, 470.1]) { const h = front(L, o, y); near(h.d, 0, 0.06, `${lod}, field at ${o}, ${y}`); assert.ok(peach(h.tone), `${lod}, field at ${o}, ${y}: ${say(h)}`); }
    for (const o of [0, ...both(3.6), ...both(7.4), ...both(18.4), ...both(22), ...both(29.9)]) { const h = front(L, o, 474.4); near(h.d, 0, 0.06, `${lod}, top floor at ${o}`); assert.ok(orange(h.tone), `${lod}, top floor at ${o}: ${say(h)}`); }
    for (const [name, w, s] of [['west', WEST, 23.2], ['west', WEST, 1.2], ['west', WEST, 7.4], ['east', EAST, 4.35], ['east', EAST, 26.4], ['court', COURT, 13.6], ['court', COURT, 22.4], ['wing, inside', INNER.west, 2.6], ['wing, inside', INNER.east, 11.8], ['north', NORTH.west, 7.8], ['north', NORTH.east, 4.4]]) for (const y of [468.1, 471.2]) near(meet(L, w, s, y).d, 0, 0.06, `${lod}, ${name} ${s} m along, at ${y}`);
  }
});

// pairs closed on the day of the photograph: floor, metres from the axis
const SHUT = [[1, 27.95], [1, 12.5], [2, 12.5], [2, -27.95], [4, -12.5], [0, -20.2]];
test('ruchonnet: five windows in each half of the front on every floor, their green shutters open but for a few', () => {
  for (const o of [1.63, 9.25, 12.5, 20.2, 27.95].flatMap(both)) for (let k = 0; k < 5; k++) {
    const y = (SILLS[k] + HEADS[k]) / 2 + 0.12, shut = SHUT.some(([f, a]) => f === k && Math.abs(a - o) < 0.01), mid = front(NEAR, o + 0.22, y);
    if (shut) { assert.ok(green(mid.tone) && Math.abs(mid.d) < 0.15, `floor ${k + 1}, ${o}: not shut, ${say(mid)}`); continue; }
    assert.equal(mid.part, 'glass', `floor ${k + 1}, ${o}: ${say(mid)}`); assert.ok(mid.d < -0.1 && mid.d > -0.4, `floor ${k + 1}, ${o}: glass at ${mid.d.toFixed(2)}`);
    for (const e of [-0.05, 0.05, -0.45, 0.45]) { const c = front(NEAR, o + e, y); assert.ok(c.part === 'paint' && pale(c.tone), `floor ${k + 1}, ${o}: two white casements, ${say(c)}`); }
    for (const e of [-0.97, 0.97]) { const s = front(NEAR, o + e, y); assert.ok(green(s.tone) && s.d > 0.02 && s.d < 0.13, `floor ${k + 1}, ${o}: shutter ${say(s)}`); }
    const from = k ? 5 : 1.2;      // (on the first floor from inside the long balcony: its parapet is as high as the sills)
    near(front(NEAR, o, SILLS[k] - 0.05, from).d, 0.1, 0.06, `floor ${k + 1}, ${o}: sill`); assert.ok(front(NEAR, o + 0.22, SILLS[k] + 0.15, from).d < -0.08 && front(NEAR, o + 0.22, HEADS[k] - 0.12, from).d < -0.08, `floor ${k + 1}, ${o}: height of the opening`);
    const f = front(FAR, o + 0.1, y), g = front(FAR, o + 0.97, y); assert.ok(Math.max(...f.tone) < 0.12, `far, floor ${k + 1}, ${o}: ${say(f)}`); assert.ok(green(g.tone), `far, floor ${k + 1}, ${o}: shutter ${say(g)}`);
  }
});

test('ruchonnet: rounded balconies in three columns of each half, iron railings on three floors, a solid cream parapet on the top one', () => {
  for (const o of [5.42, 15.6, 24.2].flatMap(both)) {
    const out = Math.abs(o) > 17.43 ? 1.22 : 1.12;
    for (const k of [1, 2, 3]) {
      const y = FLOORS[k], u = AXIS + o, c0 = out > 1.2 ? 0.46 : 0;
      for (const [lod, L] of LODS) { near(front(L, o, y - 0.12).d, out, 0.06, `${lod}, edge of the balcony ${o}, floor ${k + 1}`); near(down(L, u, c0 + 0.6, y + 0.8), y, 0.05, `${lod}, its floor`); }
      near(up(NEAR, u + 0.2, c0 + 0.8, y - 2), y - 0.28, 0.3, 'its underside'); assert.ok(front(NEAR, o + 1.32, y - 0.12).d < out - 0.25, 'its corners are round'); const edge = front(NEAR, o, y - 0.08).tone; assert.ok(grey(edge) && Math.max(...edge) < 0.36, `edge of the balcony: grey, darker than the wall: ${edge}`);
      const rail = [464.5, 467.5, 470.6][k - 1], bar = [0, 0.02, -0.02, 0.04, -0.04].map((e) => front(NEAR, o + 0.45, rail - 0.03 + e).d).filter((d) => d > out - 0.2); assert.ok(bar.length, `no handrail at ${rail}, ${o}`);
      const door = front(NEAR.filter((t) => t.part !== 'bars'), o + 0.25, y + 1.55); assert.ok(door.d < -0.05 && door.d > -0.45, `door behind the balcony ${o}, floor ${k + 1}: ${say(door)}`);
    }
    { const h = front(NEAR, o + 0.05, 475.05), b = front(NEAR, o, 474.05); for (const [q, what] of [[h, 'white board in the arch of the top door'], [b, 'its casements']]) assert.ok(q.part === 'paint' && pale(q.tone) && q.d < -0.2 && q.d > -0.5, `${what} at ${o}: ${say(q)}`); }
    { const a = front(NEAR, o + 0.4, 471.9), open = Math.abs(o - 5.42) < 0.01, b = front(NEAR, o + 0.4, 471.4); assert.ok(a.part === 'paint' && a.d > 0.85 && a.d < (open ? 1.6 : 1.15), `awning under the top balcony ${o}: ${say(a)}`); assert.equal(b.d > 1.4, open, `let down at ${o}: ${say(b)}`); }
    for (const [lod, L] of LODS) { const p = front(L, o, 472.95); assert.ok(p.d > out - 0.15 && p.d < out + 0.12 && peach(p.tone), `${lod}, parapet of the top balcony ${o}: ${say(p)}`); near(down(L, AXIS + o, (out > 1.2 ? 0.46 : 0) + out - 0.08, 474), 473.47, 0.08, `${lod}, its coping`); near(down(L, AXIS + o, (out > 1.2 ? 0.46 : 0) + 0.6, 474), 472.52, 0.06, `${lod}, its floor`); }
  }
});

test('ruchonnet: balconies on the west and the east side, one double and two single ones on every floor', () => {
  for (const [name, w, s] of [['west', WEST, (c) => c + 27.15], ['east', EAST, (c) => 0.46 - c]]) for (const [c, half] of [[-13.4, 2.45], [-2.15, 1.1], [-24.55, 1]]) for (const k of [1, 2, 3, 4]) {
    for (const [lod, L] of LODS) { near(meet(L, w, s(c), FLOORS[k] - 0.12).d, 1.2, 0.08, `${lod}, ${name} side, balcony at ${c}, floor ${k + 1}`); near(down(L, name === 'west' ? -0.6 : 61.66, c + 0.5, FLOORS[k] + 0.8), FLOORS[k], 0.05, `${lod}, ${name} side, its floor`); }
    assert.ok(meet(NEAR, w, s(c - half - 0.45), FLOORS[k] - 0.12).d < 0.3 && meet(NEAR, w, s(c + half + 0.45), FLOORS[k] - 0.12).d < 0.3, `${name} side: the balcony at ${c} is too long`);
  }
  for (const [w, s] of [[WEST, (c) => c + 27.15], [EAST, (c) => 0.46 - c]]) for (const c of [-5.5, -8.6, -18.1, -21.4]) for (const y of [465.2, 468.3, 471.4]) assert.equal(meet(NEAR, w, s(c) + 0.22, y).part, 'glass', `window at ${c}, ${y}: ${say(meet(NEAR, w, s(c) + 0.22, y))}`);
});

test('ruchonnet: the long balcony of the first floor runs round the front on pale consoles, with walls between the flats', () => {
  for (const [lod, L] of LODS) {
    for (const o of [0.9, 5.42, 9.3, 14.5, 23.6, 28.4].flatMap(both)) {
      const e = Math.abs(o) > 16.5 ? 0.5 : 0, u = AXIS + o; near(down(L, u, e + 0.9, 461.9), 460.19, 0.05, `${lod}, its floor at ${o}`); near(down(L, u, e + 1.5, 462), 461.17, 0.06, `${lod}, its parapet at ${o}`);
      near(meet(L, [[0, 0], [61.06, 0]], u, 460.8).d, e + 1.67, 0.06, `${lod}, outside of the parapet at ${o}`); near(meet(L, [[0, 0], [61.06, 0]], u, 460.09).d, e + 1.8, 0.07, `${lod}, edge of the slab at ${o}`);
    }
    for (const [u, c] of [[-0.9, -8], [-0.9, -16], [61.95, -8], [61.95, -20], [61.95, -26]]) { near(down(L, u, c, 461.9), 460.19, 0.05, `${lod}, floor beside the house at ${u}, ${c}`); near(up(L, u, c, 458), 460, 0.12, `${lod}, its underside`); }
  }
  // consoles: double ones towards the corners of the pavilions; between them the underside is free
  for (const o of [0, ...both(3.58), ...both(7.18), ...both(10.73), ...both(13.92), ...both(17.92), ...both(21.9), ...both(25.86), ...both(29.82)]) { const c = Math.abs(o) > 17.43 ? 1.1 : 0.64, twin = [17.92, 29.82].includes(Math.abs(o)) ? 0.35 : 0, y = up(NEAR, AXIS + o + twin, c, 457); assert.ok(y > 458.2 && y < 459.5, `console at ${o}: ${y.toFixed(2)}`); }
  for (const o of [1.8, 5.4, 9, 12.3, 15.9, 19.9, 23.9, 27.8].flatMap(both)) { const y = up(NEAR, AXIS + o, 1.2, 456); near(y, 460, 0.12, `between two consoles at ${o}`); assert.ok(down(NEAR, AXIS + o, 1.2, 459.5) < 454.5, `something stands on the pavement at ${o}`); }
  for (const u of [12.2, 19.4, 30, 40.5, 48]) { const [x, z] = at(u - 1, 1.25), h = look(NEAR, [x, 461.5, z], [T[0], 0, T[1]], 3); assert.ok(h && Math.abs(h.t - 1) < 0.3 && peach(h.tone), `wall between two flats at ${u}`); }
});

test('ruchonnet: on the pavement fourteen round arches, white garage doors in eleven, three filled in peach with a low window; small windows between the consoles', () => {
  for (const o of [1.75, 5.4, 9, 13.95, 20.03, 23.9, 27.78].flatMap(both)) {
    const blind = [1.75, 5.4, 9].includes(o);
    for (const [lod, L] of LODS) { const h = front(L, o + 0.6, blind ? 457 : 455.6); assert.ok(blind ? peach(h.tone) || orange(h.tone) : pale(h.tone), `${lod}, arch at ${o}: ${say(h)}`); if (lod === 'near') assert.ok(h.d < -0.08 && h.d > -0.5, `arch at ${o}: ${h.d.toFixed(2)}`); }
    // round: 1.3 m either side at the springing, less higher up
    assert.ok(front(NEAR, o + 1.2, 456.1).d < -0.08 && front(NEAR, o - 1.2, 456.1).d < -0.08 && [1.42, -1.42].some((e) => Math.abs(front(NEAR, o + e, 456.1).d) < 0.05), `width of the arch at ${o}`);      // (on one side a downpipe may hang)
    assert.ok(front(NEAR, o, 457.45).d < -0.05 && Math.abs(front(NEAR, o + 1, 457.4).d) < 0.05 && Math.abs(front(NEAR, o, 457.75).d) < 0.08, `head of the arch at ${o}`);
    if (blind) assert.equal(front(NEAR, o + 0.2, 456.3).part, 'glass', `low window at ${o}`);
  }
  for (const o of [1.19, 2.49, 4.8, 6.05, 8.4, 9.67, 19.92, 23.14, 24.5, 27.66].flatMap(both)) assert.equal(front(NEAR, o + 0.14, 459.4, 1).part, 'glass', `small window at ${o}: ${say(front(NEAR, o + 0.14, 459.4, 1))}`);
  for (const [lod, L] of LODS) for (const o of [3.6, 7.3, 11.5, 16.6, 22, 25.8].flatMap(both)) { const h = front(L, o, 455.4, 1); near(h.d, 0, 0.06, `${lod}, wall of the ground floor at ${o}`); assert.ok(orange(h.tone), `${lod}, ground floor at ${o}: ${say(h)}`); }
});

test('ruchonnet: the roof as the laser has it: tiled slopes, six dormers to the avenue, two loggias, dormers along the wings, chimneys', () => {
  // tiles: middle, wings, their hips
  for (const [lod, L] of LODS) for (const [u, c, y] of [[25, 0.4, 476.37], [45.5, -3, 478.17], [20, -9, 478.53], [36, -11.8, 477], [46.5, -5.5, 479.5], [2.6, -23.5, 478.72], [58.4, -23.4, 478.75], [6.27, -20.5, 481.35], [54.79, -17, 481.35], [11.6, -23, 477.52], [49.5, -23, 477.55], [6.3, -26.4, 477.23], [54.8, -26.4, 477.23], [1.8, 0.3, 476.92], [59.6, 0.2, 476.99]]) near(down(L, u, c), y, 0.14, `${lod}, tiles at ${u}, ${c}`);
  // dormers with a level top, two of them double: the edge of that top from the laser (the photograph has its corners at the same places, within 0.2 m); the dark front stands 0.33 m back under it, its windows right on the tiles
  for (const [a, b, y, wins] of [[20.2, 22.28, 478.11, [21.24]], [23.2, 26.85, 478.15, [24.2, 25.85]], [27.9, 29.97, 478.11, [28.94]], [31, 33.2, 478.11, [32.1]], [34.1, 37.83, 478.15, [36.79]], [38.9, 40.9, 478.11, [39.9]]]) {
    for (const [lod, L] of LODS) { for (const [u, c] of [[(a + b) / 2, -0.9], [(a + b) / 2, -0.2], [a + 0.08, -0.5], [b - 0.08, -0.5]]) near(down(L, u, c), y, 0.08, `${lod}, dormer ${a} at ${u}, ${c}`); near(down(L, (a + b) / 2, -0.06), 476.62, 0.1, `${lod}, tiles before the dormer ${a}`);
      const h = meet(L, [[0, 0], [61.06, 0]], a + 0.4, 477.4); near(h.d, -0.47, 0.06, `${lod}, front of the dormer ${a}`); assert.ok(Math.max(...h.tone) < 0.08, `${lod}, front of the dormer ${a}: ${say(h)}`); }
    for (const u of wins) assert.equal(meet(NEAR, [[0, 0], [61.06, 0]], u + 0.13, 477.05).part, 'glass', `window of the dormer at ${u}`);
  }
  for (const u of [22.8, 30.5, 38.2]) for (const [lod, L] of LODS) near(down(L, u, -11.5), 478.1, 0.1, `${lod}, dormer to the court at ${u}`);
  for (const u of [0.9, 60.16]) for (const c of [-8.6, -11.75, -15, -18.1]) near(down(NEAR, u, c), 479.2, 0.2, `side dormer at ${u}, ${c}`);
  // loggias in the south hips: a tiled roof of their own over an open terrace
  for (const m of [6.35, 54.7]) { for (const [lod, L] of LODS) { near(down(L, m, -1.65), 479.9, 0.12, `${lod}, ridge of the loggia at ${m}`); near(down(L, m, 0.7), 478.43, 0.12, `${lod}, its eaves`); } near(down(NEAR, m, 1.1, 477.6), 475.93, 0.06, 'its floor'); assert.equal(meet(NEAR.filter((t) => t.part !== 'bars'), FRONT.west, m + 0.4, 477, 3).d > -Infinity, true);
    for (const s of [-1, 1]) for (const [lod, L] of LODS) { const [x, z] = at(m + s * 5, -0.35), h = look(L, [x, 478, z], [-s * T[0], 0, -s * T[1]], 6); assert.ok(h && Math.abs(5 - h.t - 2.3) < 0.1 && Math.max(...h.tone) < 0.08, `${lod}, dark boards at the side of the loggia ${m}: ${h && [5 - h.t, h.tone]}`); } }
  for (const [u, c, y] of [[4.25, -5.2, 481.5], [56.7, -5.2, 481.7], [7.8, -14.2, 481.35], [53.2, -14, 481.5], [26.1, -8.35, 479.85], [40.7, -6.4, 481.2], [21.5, -5.85, 480.6], [44.2, -7.4, 480.8], [5.65, -13.6, 481.9], [55.4, -10.8, 481.98]]) for (const [lod, L] of LODS) near(down(L, u, c), y, 0.15, `${lod}, chimney at ${u}, ${c}`);
  // the court is open to the sky, nothing reaches out over the avenue but the eaves
  for (const [u, c] of [[20, -20], [30.5, -22], [41, -17], [25, 2.4], [6, 3], [55, 3], [-2.4, -10], [63.3, -10]]) for (const [lod, L] of LODS) assert.ok(down(L, u, c) < 465, `${lod}: covered at ${u}, ${c}`);
});

test('ruchonnet: triangles face outside, nothing flickers, the budget holds', () => {
  const made = Object.fromEntries(['near', 'far'].map((lod) => { const B = new Builder(); H.build(B, { lod }); return [lod, B]; }));
  assert.ok(made.near.triangles <= 32_000 && made.near.triangles > 9000, `near ${made.near.triangles}`); assert.ok(made.far.triangles <= 3000, `far ${made.far.triangles}`);
  for (const [lod, B] of Object.entries(made)) for (const [m, p] of Object.entries(B.parts)) if (p.pos.length) assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${lod}, ${m}`);
  const P = Object.fromEntries(Object.entries(made.near.parts).filter(([m, p]) => p.pos.length && m !== 'bars').map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }]));
  assert.deepEqual(flicker(P, { ground: 453.8 }).map((e) => `${e.area.toFixed(2)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 8), []);
});

test('ruchonnet: nobody rides through the house; the pavement under the long balcony is free up to the wall, and nobody rides from the garden onto the balcony', () => {
  const g = (u, c) => { const [x, z] = at(u, c); return [x, z, hf.getHeight(x, z)]; }, hit = (u, c, y) => { const [x, z] = at(u, c); return world.collide(x, z, 0.3, y, {}).hit; };
  for (const [u, c, du, dc] of [[6, 0.46, 0, 1], [30, 0, 0, 1], [40, 0, 0, 1], [55, 0.46, 0, 1], [0, -8, -1, 0], [61.06, -8, 1, 0], [30, -12.7, 0, -1], [20, -12.7, 0, -1], [55, -27.15, 0, -1], [12.44, -22, 1, 0], [48.6, -18, -1, 0]]) {
    const y = g(u + du * 1.2, c + dc * 1.2)[2]; assert.ok(hit(u + du * 0.15, c + dc * 0.15, y), `through the wall at ${u}, ${c}`); assert.ok(!hit(u + du * 0.8, c + dc * 0.8, y), `stopped before the wall at ${u}, ${c}`);      // (the outline of the survey, which stays in the physics, stands up to 0.45 m before it)
  }
  for (const u of [3, 12, 14.5, 22, 30.5, 38, 46.6, 52, 60]) { const [x, z, y] = g(u, 1.4); near(world.groundAt(x, z, y + 0.5, {}).y, y, 0.05, `ground under the balcony at ${u}`); assert.ok((world.ceilingAt(x, z, y + 0.2) ?? Infinity) > y + 2.5, `head room at ${u}`); }
  assert.ok(hit(-0.9, -19.7, 460.2), 'from the garden onto the long balcony');
});
