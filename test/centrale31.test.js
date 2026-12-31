// Rue Centrale 31, the salmon coloured house at the foot of the Escaliers des Grandes-Roches (report 155: the old survey drew its fronts up to 0.9 m beside the real ones, without balconies, bay or shops).
// Every number was read from the laser survey of 2025; the look of the windows, the corner and the shops from two free photographs of May 2020. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { loadWorld } from '../src/robot/load-world.js';
import { triangles, look } from './rays.js';

const H = KNOWN.centrale31, NEAR = triangles(H, 'near'), FAR = triangles(H, 'far'), { world } = await loadWorld();
// Lines of the walls on the map, walked with the outside on the right hand.
const FRONT = [[146, -756.17], [148.6, -756.15], [153, -756.72], [155.6, -757.05], [160.4, -758.05], [162.7, -758.6], [167.2, -760], [169.44, -760.92], [169.66, -762.22], [169.93, -762.25]];
const EAST = [[169.8, -762.25], [159.32, -788.86]], NORTH = [[159.34, -788.86], [142, -784.95]], WEST = [[141.85, -784.9], [143.15, -777.5]], COURT_N = [[143.2, -777.5], [153.7, -779.9]], COURT_E = [[153.9, -779.8], [156.4, -775]];
const SILLS = [498.35, 501.2, 504.15, 507.1], side = (i) => [FRONT[i], FRONT[i + 1]];

/** Somebody stands `from` m before a wall, u m along it, and looks straight at it at the height y: what is met, d = metres before the line of the wall. */
function meet(L, [a, b], u, y, from = 4, far = 9) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]], h = look(L, [a[0] + t[0] * u + n[0] * from, y, a[1] + t[1] * u + n[1] * from], [-n[0], 0, -n[1]], far);
  return h ? { ...h, d: from - h.t } : { d: -Infinity, part: 'nothing', tone: [0, 0, 0] };
}
/** The first height met from above (or, up = true, from below). */
const down = (L, x, z, y = 530) => { const h = look(L, [x, y, z], [0, -1, 0], 60); return h ? y - h.t : -Infinity; }, upTo = (L, x, z, y) => { const h = look(L, [x, y, z], [0, 1, 0], 40); return h ? y + h.t : Infinity; };
const place = ([a, b], u, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [a[0] + t[0] * u - t[1] * d, a[1] + t[1] * u + t[0] * d]; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`);
const salmon = ([r, g, b]) => r / b > 1.7 && r / g > 1.25 && g / b > 1.15;

test('centrale31: the walls stand where the laser met them, salmon coloured, near and from afar', () => {
  assert.ok(H, 'no model of the house');
  for (const [lod, L] of [['near', NEAR], ['far', FAR]]) for (const y of [500.5, 503.45, 506.4]) for (const [name, w, u, d] of [['turret', side(0), 0.35, 0], ['turret, under its window', side(0), 1.35, 0], ['between A and B', side(2), 1.41, 0], ['between B and C', side(4), 1.14, 0], ['last window', side(6), 1.21, 0], ['cut corner', side(7), 0.66, 0], ['pilaster', side(8), 0.13, 0], ['bay', EAST, 5.4, 0.79], ['behind the bay', EAST, 11.8, 0]]) {
    const h = meet(L, w, u, y); near(h.d, d, 0.06, `${lod}, ${name} at ${y}`); assert.ok(salmon(h.tone), `${lod}, ${name} at ${y}: ${h.tone.map((v) => v.toFixed(2))}`);
  }
});

test('centrale31: windows with a pale frame, a sill slab and a guard on every floor to the street and beside the bay', () => {
  for (const [name, w, u, half] of [['turret', side(0), 1.35, 0.65], ['between A and B', side(2), 1.41, 0.65], ['between B and C', side(4), 1.14, 0.71], ['last window', side(6), 1.21, 0.71], ['beside the bay', EAST, 10.03, 0.76]]) for (const s of SILLS) {
    const g = meet(NEAR, w, u + 0.3, s + 0.72); assert.equal(g.part, 'glass', `${name}, ${s}: ${g.part}`); assert.ok(g.d < -0.12 && g.d > -0.4, `${name}, ${s}: glass at ${g.d.toFixed(2)}`);
    const f = meet(NEAR, w, u - half - 0.09, s + 0.9), [r, , b] = f.tone; assert.ok(f.d > 0 && f.d < 0.12 && r / b < 1.6, `${name}, ${s}: frame ${f.d.toFixed(2)} ${f.tone.map((v) => v.toFixed(2))}`);
    near(meet(NEAR, w, u, s - 0.06).d, 0.12, 0.07, `${name}, slab at ${s}`); const [x, z] = place(w, u + 0.3, 0.05); near(down(NEAR, x, z, s + 0.25), s, 0.05, `${name}, sill`);
  }
});

test('centrale31: three bays of loggias, their parapets 0.5 m before the wall, the rooms open 1 m behind it', () => {
  for (const [name, w, u0, u1] of [['A', side(1), 0.35, 4.3], ['B', side(3), 0.44, 4.34], ['C', side(5), 0.12, 4.27]]) for (const s of SILLS) for (const [lod, L] of [['near', NEAR], ['far', FAR]]) {
    const m = (u0 + u1) / 2; near(meet(L, w, m, s - 0.35).d, 0.5, 0.08, `${lod}, parapet ${name} ${s}`); const [x, z] = place(w, m, 0.42); near(down(L, x, z, s + 0.2), s, 0.05, `${lod}, top of the parapet ${name}`);
    if (lod === 'near') { assert.ok(meet(NEAR, w, u0 + 0.6, s + 0.95).d < -0.9, `${name} ${s}: closed`); const [p, q] = place(w, m, -0.5); near(down(NEAR, p, q, s), s - 0.55, 0.06, `floor of ${name} at ${s}`); }
  }
});

test('centrale31: four round balconies between the corner and the bay, open under the lowest', () => {
  for (const s of SILLS) {
    for (const [lod, L] of [['near', NEAR], ['far', FAR]]) { near(meet(L, EAST, 2.6, s - 0.35).d, 1.3, 0.07, `${lod}, balcony ${s}`); const [x, z] = place(EAST, 2.6, 1.22); near(down(L, x, z, s + 0.2), s, 0.05, `${lod}, its parapet`); }
    // its end to the street is round: from the pilaster it goes 1 m out within the first metre
    const e = [0.05, 0.3, 0.6].map((u) => meet(NEAR, EAST, u, s - 0.35).d); assert.ok(e[0] < 0.75 && e[1] > e[0] + 0.1 && e[2] > e[1] + 0.05 && e[2] < 1.3, `${s}: ${e.map((v) => v.toFixed(2))}`);
    const [p, q] = place(EAST, 2.6, 0.6); near(down(NEAR, p, q, s), s - 0.55, 0.06, `floor of the balcony ${s}`);
  }
  for (const [u, d] of [[1.5, 0.8], [3, 0.8], [4, 1]]) { const [x, z] = place(EAST, u, d); near(upTo(NEAR, x, z, 492.5), 497.5, 0.15, 'underside of the lowest balcony'); assert.ok(down(NEAR, x, z, 497) < 492.5, 'something stands under the balconies'); }
});

test('centrale31: the bay beside the balconies, three small windows under one frame on every floor', () => {
  for (const s of [499.1, 502, 504.95, 507.9]) { for (const u of [0.51, 1.535, 2.56]) { const h = meet(NEAR, EAST, 4.92 + u + 0.12, s + 0.45); assert.equal(h.part, 'glass', `${s}, ${u}: ${h.part}`); assert.ok(h.d < 0.79 && h.d > 0.5); } for (const u of [1.02, 2.05]) { const h = meet(NEAR, EAST, 4.92 + u, s + 0.45); assert.ok(h.part !== 'glass' && h.d > 0.78 && h.d < 0.9 && !salmon(h.tone), `${s}: pier ${h.d.toFixed(2)}`); } }
  near(meet(NEAR, EAST, 8.1, 503.5).d, 0.79, 0.06, 'end of the bay'); near(meet(NEAR, EAST, 8.6, 503.5).d, 0, 0.06, 'wall after the bay');
});

test('centrale31: the shops stand back 1.3 m under the first floor, a pillar carries the corner', () => {
  for (const [lod, L] of [['near', NEAR], ['far', FAR]]) for (const [w, u] of [[side(1), 2.6], [side(3), 0.4], [side(5), 2.4], [side(6), 1.7]]) { const h = meet(L, w, u, 492.4, 0); assert.ok(Math.abs(h.d + 1.3) < 0.13, `${lod}: shop ${h.d.toFixed(2)} at ${place(w, u, 0).map((v) => v.toFixed(1))}`); }
  for (const [w, u, d] of [[side(3), 2.4, -2.45], [side(5), 4.45, -2.25]]) near(meet(NEAR, w, u, 493, 0).d, d, 0.15, 'door set back');
  for (const y of [492.3, 494, 496.5]) { near(meet(NEAR, [[169, -762.25], [170, -762.25]], 0.55, y).d, 0, 0.06, `pillar at ${y}`); near(meet(NEAR, EAST, 0.45, y).d, 0, 0.08, `pillar, east side at ${y}`); }
  const [x, z] = place(side(4), 1.2, -0.2); near(upTo(NEAR, x, z, 495), 497.6, 0.12, 'underside of the first floor');
  // the red board of the tattoo shop round the corner, with its letters
  for (const [w, u0, u1, d] of [[side(6), -0.4, 2.6, -1.25], [EAST, 1.2, 5.8, -0.1], [EAST, 7.2, 10.6, -0.1]]) { let red = 0, letters = 0; for (let u = u0; u < u1; u += 0.07) { const h = meet(NEAR, w, u, 494.87, 0.42); assert.ok(Math.abs(h.d - d) < 0.12, `board ${h.d.toFixed(2)}`); if (h.tone[0] > 4 * h.tone[1]) red++; else if (h.tone[1] > 0.35) letters++; } assert.ok(red > 8 && letters > 6, `board at ${u0}: ${red} red, ${letters} letters`); }
});

test('centrale31: terrace with a glass railing over the fourth floor, the attic behind it', () => {
  for (const [w, u, set, rail] of [[side(3), 2.4, 2.25, 0], [side(5), 2.4, 2.25, 0], [EAST, 2.4, 1.2, -0.2], [EAST, 11, 1.2, -0.2]]) {
    const p = meet(NEAR, w, u + 0.3, 510); assert.ok(p.part === 'pane' && Math.abs(p.d - rail) < 0.15, `railing ${p.part} ${p.d.toFixed(2)}`); const [x, z] = place(w, u, rail - 0.5); near(down(NEAR, x, z, 511), 509.4, 0.06, 'floor of the terrace'); assert.ok(down(NEAR, x, z) < 510, 'roof over the terrace');
    near(meet(NEAR.filter((t) => t.part !== 'pane'), w, u + 0.3, 511.65).d, -set, 0.2, 'wall of the attic'); near(meet(NEAR, w, u, 509.37).d, u > 5 && u < 8.3 ? 1.2 : 0.45, 0.08, 'edge of the terrace');
  }
  near(meet(NEAR, side(0), 0.35, 511.7).d, 0, 0.08, 'the turret goes up to the roof'); assert.ok(down(NEAR, 146.6, -756.6) > 512.3, 'no roof on the turret');
});

test('centrale31: the wing behind it: rows of windows between pale piers on three sides, flat roof, open court', () => {
  for (const [lod, L] of [['near', NEAR], ['far', FAR]]) { for (const [name, w, u] of [['east', EAST, 14.8], ['east', EAST, 20.5], ['east', EAST, 26.4], ['north', NORTH, 2.2], ['north', NORTH, 12.5], ['court north', COURT_N, 5], ['court east', COURT_E, 2.5]]) for (const y of [501.85, 505.1]) { const h = meet(L, w, u, y, 2.5); near(h.d, 0, 0.08, `${lod}, ${name} at ${y}`); assert.ok(salmon(h.tone), `${lod}, ${name}: ${h.tone.map((v) => v.toFixed(2))}`); } near(meet(L, WEST, 3.5, 503).d, 0, 0.08, `${lod}, west`); }
  for (const [w, U] of [[EAST, [14.9, 17.6, 20.55, 23.5, 26.45]], [NORTH, [2.17, 5.57, 9.02, 12.47, 15.85]]]) for (const u of U) for (const s of [499.05, 502.57]) { let n = 0; for (let v = -0.9; v < 1; v += 0.1) if (meet(NEAR, w, u + v, s + 0.8, 2.5).part === 'glass') n++; assert.ok(n > 12, `${s} at ${u}: ${n} of 19 places are glass`); }
  for (const u of [16.15, 19.1, 22, 24.95]) { const h = meet(NEAR, EAST, u, 503.4); assert.ok(h.part !== 'glass' && !salmon(h.tone), `pier at ${u}`); }
  for (const [x, z] of [[148, -776], [150, -777.5], [146, -774.5], [153, -776]]) assert.equal(down(NEAR, x, z), -Infinity, `the court is covered at ${x}, ${z}`); near(down(NEAR, 157, -773.6), 501.6, 0.08, 'terrace over the court');
});

test('centrale31: the low terrace has its wall towards the court and ends in a round balcony; no gutter hangs over the roof of number 29', () => {
  // (the check of the whole map, tools/leftovers.mjs, found both: one looked from the court through the house, and the neighbour's ridge stood over the new gutter)
  const LOW = [[156.4, -775], [155.3, -771.3]], BOW = [[155.1, -773.9], [154.87, -773.1]];
  for (const [lod, L] of [['near', NEAR], ['far', FAR]]) {
    for (const u of [0.5, 1.9, 3.3]) for (const y of [491.2, 494, 497.6, 501]) { const h = meet(L, LOW, u, y, 0.5); assert.ok(h.d > -0.3 && h.d < 0.1, `${lod}, wall to the court ${u} m along at ${y}: ${h.d.toFixed(2)}`); }
    near(down(L, 155.4, -773.2), 501.6, 0.08, `${lod}, floor of the balcony`); assert.equal(down(L, 154.6, -773.2), -Infinity, `${lod}: the balcony reaches too far over the court`);
    for (const z of [-769.5, -766, -763.5, -761]) assert.equal(down(L, 144.68, z), -Infinity, `${lod}: something of the house over number 29 at ${z}`);
  }
  const rail = [502.35, 502.4, 502.45, 502.5, 502.55].filter((y) => Math.abs(meet(NEAR, BOW, 0.4, y, 1).d) < 0.15); assert.ok(rail.length, 'no handrail 0.9 m over the balcony');
});

test('centrale31: nobody rides through the house, its pillar or its base; the way under the balconies is free', () => {
  const hit = (x, z, y) => world.collide(x, z, 0.3, y, {}).hit;
  for (const [w, u, d, y] of [[side(1), 2, -1.3, 490.4], [side(3), 0.4, -1.3, 490.9], [side(5), 2.4, -1.3, 491.3], [EAST, 3, -0.1, 491.8], [EAST, 9, 0, 492], [EAST, 20, 0, 492.5], [EAST, 0.4, 0, 491.8]]) { const [x, z] = place(w, u, d + 0.15), [p, q] = place(w, u, d + 0.95); assert.ok(hit(x, z, y), `through the wall at ${x.toFixed(1)}, ${z.toFixed(1)}`); assert.ok(!hit(p, q, y), `stopped before it at ${p.toFixed(1)}, ${q.toFixed(1)}`); }
});
