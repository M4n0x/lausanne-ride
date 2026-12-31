// The old hospital at the Rue Mercerie 24 (1766-71, today the Gymnase de la Mercerie; w28): house of molasse round a court, giant pilasters over three storeys,
// seven round niches to the south, a gate with a gilded fence to the street. The game showed a plain plastered house without court gate, pilasters or arches.
// Model: src/world/hero-palud/mercerie.js and mercerie-roof.js.
// mercerie.points.json: places on all eight fronts in the laser survey of 2025, one per cell of 0.8 m: [along the front, height over 500, distance before the wall] in cm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { triangles, look, gap } from './rays.js';

const FRONTS = JSON.parse(readFileSync(new URL('./mercerie.points.json', import.meta.url), 'utf8')), house = KNOWN.mercerie;
const near = triangles(house, 'near'), far = triangles(house, 'far');
// the house in its own axes: u east, c south, from a place in the main roof
const O = [118, -808], T = [0.98129, -0.19252], N = [0.19252, 0.98129], world = (u, y, c) => [O[0] + u * T[0] + c * N[0], y, O[1] + u * T[1] + c * N[1]];
/** How far before the wall of a front the model is met at (s, y): metres, -Infinity when one looks through. Seen from 1.4 m outside. */
function depth(L, name, s, y, from = 1.4) {
  const [a, b] = FRONTS[name].run, l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]];
  const p = world(a[0] + s * d[0] + from * n[0], y, a[1] + s * d[1] + from * n[1]), q = world(a[0] + s * d[0], y, a[1] + s * d[1]), hit = look(L, p, [(q[0] - p[0]) / from, 0, (q[2] - p[2]) / from]);
  return Object.assign([hit ? from - hit.t : -Infinity], { part: hit?.part, col: hit?.col });
}
/** Height of the model over a place of the house, looking down from `y`. */
const over = (L, u, c, y = 540) => { const h = look(L, world(u, y, c), [0, -1, 0]); return h ? y - h.t : -Infinity; };
// the middle lines of the windows, along each front from its left end
const AXES = {
  south: Array.from({ length: 13 }, (_, k) => 2.49 + 2.577 * k), east: Array.from({ length: 9 }, (_, i) => 2.59 + 3.225 * i), eastNorth: [2.6, 5.75], eastCourt: [2.62, 5.72, 8.81, 11.9], back: [1.95, 5.42, 12.38, 15.85],
  westCourt: [2.3, 5.33, 8.36, 11.3], westNorth: [2.5, 5.55], west: Array.from({ length: 9 }, (_, i) => 2.66 + 3.229 * i),
};

test('the old hospital has a model of its own', () => { assert.ok(house, 'no entry "mercerie" in known.js'); assert.ok(near.length > 5000 && far.length > 200, `${near.length} and ${far.length} triangles`); });

for (const [name, f] of Object.entries(FRONTS)) test(`${name}: walls, pilasters, ledges and niches stand where the laser saw them`, () => {
  const [a, b] = f.run, l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], e = [];
  for (let i = 0; i < f.points.length; i += 3) { const [s, y, c] = [f.points[i] / 100, 500 + f.points[i + 1] / 100, f.points[i + 2] / 100]; e.push([gap(near, world(a[0] + s * d[0] - c * d[1], y, a[1] + s * d[1] + c * d[0])), s, y, c]); }
  e.sort((p, q) => p[0] - q[0]); const share = e.filter((v) => v[0] < 0.12).length / e.length, mid = e[e.length >> 1]?.[0];
  if (process.env.HOLES) console.log(name, e.length, 'median', mid.toFixed(3), 'share', share.toFixed(2), e.filter((v) => v[0] >= 0.12).map((v) => v.map((x) => x.toFixed(2)).join('/')).join(' '));
  assert.ok(mid < 0.05, `median ${mid.toFixed(3)} m`); assert.ok(share > 0.85, `only ${(100 * share).toFixed(0)} % of the places within 12 cm`);
});

test('three rows of windows in deep frames, a giant pilaster between any two of them', () => {
  for (const [name, A] of Object.entries(AXES)) for (const [i, s] of A.entries()) {
    for (const y of [516.4, 519.8, 523]) { const d = depth(near, name, s + 0.26, y); assert.ok(d[0] < -0.2 && d[0] > -0.6 && d.part === 'glass', `${name}: window ${i + 1} at ${y}: ${d[0].toFixed(2)} m, ${d.part}`); }
    for (const y of [518.3, 521.75]) { const d = depth(near, name, s, y)[0]; assert.ok(Math.abs(d) < 0.06, `${name}: no plain wall over window ${i + 1} at ${y}: ${d.toFixed(2)}`); }
    const next = A[i + 1]; if (next === undefined || (name === 'back' && i === 1)) continue; // (the door of the court stands between these two)
    for (const y of [516.4, 519.7, 523]) { const d = depth(near, name, (s + next) / 2, y)[0]; assert.ok(d > 0.06 && d < 0.2, `${name}: no pilaster between windows ${i + 1} and ${i + 2} at ${y}: ${d.toFixed(2)}`); }
  }
  for (const [name, A] of Object.entries(AXES)) { const d = depth(near, name, A[0] + 0.5, 525.75)[0]; assert.ok(d > 0.6, `${name}: no cornice: ${d.toFixed(2)}`); assert.ok(depth(near, name, A[0] + 0.5, 524.8)[0] < 0.3, `${name}: no frieze under it`); }
});

test('to the south the house stands on seven round niches, each with an arched window over a small one, a door in the middle', () => {
  const at = (u) => u + 15.8, U = [17.61, 12.46, 7.31, 2.15, -3, -8.16, -13.31];
  for (const [i, u] of U.entries()) {
    for (const y of i === 3 ? [511.2] : [508.9, 509.6, 511.2]) { // hollowed like a shell: deeper and deeper from its edge (r 1.38) to the flat back (r 0.68)
      const [a, b, c] = [1.28, 1.05, 0.75].map((r) => [-r, r].map((du) => depth(near, 'south', at(u + du), y)[0])); for (const e of [0, 1]) assert.ok(a[e] > b[e] + 0.1 && b[e] > c[e] + 0.03 && c[e] < -0.2 && c[e] > -0.4, `niche ${i + 1} at ${y}: ${[a[e], b[e], c[e]].map((v) => v.toFixed(2))}`);
    }
    const w = depth(near, 'south', at(u) + 0.3, 511.1); assert.ok(w[0] < -0.55 && w[0] > -0.8 && w.part === 'glass', `no window in niche ${i + 1}: ${w[0].toFixed(2)}, ${w.part}`);
    for (const du of [-1.15, 1.15]) assert.ok(depth(near, 'south', at(u + du), 513.05)[0] > 0.3, `niche ${i + 1} is not round`);
    if (i < 6) for (const y of [507.6, 510, 512.6]) assert.ok(depth(near, 'south', at(u - 2.577), y)[0] > 0.3, `no pier after niche ${i + 1}`);
  }
});

test('the court is open to the street: gate between stone pillars, fence with gilded tips', async () => {
  for (const [u, y] of [[4.65, 517.5], [0.6, 517.5], [11, 517.7], [-5.9, 517.7]]) assert.ok(Math.abs(over(near, u, -13.9, 519) - y) < 0.12, `pillar at ${u}: ${over(near, u, -13.9, 519).toFixed(2)}`);
  const gold = near.filter((P) => P.part === 'paint' && P.col[0] > 0.4 && P.col[2] < 0.2 && Math.min(P[1], P[4], P[7]) > 516.5 && Math.max(P[1], P[4], P[7]) < 517.4); assert.ok(gold.length > 60, `${gold.length} gilded triangles over the fence`);
  const hf = await Heightfield.load(), cw = new CollisionWorld(hf); for (const m of ['stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(cw, { assets, heightfield: hf, config: {} });
  const hit = (u, c, r = 0.35) => { const [x, , z] = world(u, 0, c); return cw.collide(x, z, r, hf.getHeight(x, z)).hit; };
  for (let c = -17; c <= -5; c += 0.25) for (const u of [2.2, 2.7, 3.2]) assert.equal(hit(u, c), false, `the way through the gate is blocked at ${u}, ${c}`);
  for (const u of [4.2, 1.15, 10.6, -5.3, 7.5, -2.5]) assert.equal(hit(u, -13.9), true, `nothing stops a rider at ${u}`); // (at the edges of the pillars and the fence: the engine knows outlines)
  for (const [u, c] of [[2.5, -3.7], [22.7, 3], [23.3, 10]]) assert.equal(hit(u, c), true, `no stairs or terrace at ${u}, ${c}`);
  for (let u = 4.4; u > 1; u -= 0.2) assert.ok(look(near, world(u, 514.2, -16), [N[0], 0, N[1]], 6) === null || u > 3.9 || u < 1.5, `the gate is shut at ${u.toFixed(1)}`);
});

test('over the door of the court a round gable with a clock, a bell behind it', () => {
  assert.ok(Math.abs(over(near, 1.6, -1.75) - 528.1) < 0.2, `gable ${over(near, 1.6, -1.75).toFixed(2)}`); assert.ok(over(near, -0.3, -1.75) < 527.2 && over(near, 5.2, -1.75) < 527.2, 'the gable is not round');
  const face = look(near, world(2.45, 527.0, -6), [N[0], 0, N[1]]); assert.ok(face && face.col[0] > 3 * face.col[1], `no red face of a clock: ${face?.col}`);
  assert.ok(Math.abs(over(near, 2.55, -1.35) - 531.1) < 0.35, `bell ${over(near, 2.5, -1.35).toFixed(2)}`);
});

test('dark dormers with copper roofs stand in the roof where the photographs have them', () => {
  const roof = (u, c) => over(far, u, c);
  for (const [u, c] of [[-7.8, 15.6], [0.5, 15.6], [7.5, 15.6], [13, 15.6], [-8.4, 11.8], [-3.3, 11.8], [3.5, 11.8], [9.2, 11.8], [13.5, 11.8], [19.7, -5.9], [19.7, -2.8], [19.7, 1.1], [19.7, 4.9], [19.7, 8.8], [-15.3, -8.8], [-15.3, -2.8], [-15.3, 5.3], [16.1, -14.4], [-10.7, -14.4]]) {
    const hn = over(near, u, c), side = Math.abs(u) > 14.5 && Math.abs(c) < 14 ? [0, 1.25] : [1.25, 0], plain = (over(near, u + side[0], c + side[1]) + over(near, u - side[0], c - side[1])) / 2; assert.ok(hn - plain > 0.6 && hn - plain < 2.6, `no dormer at ${u}, ${c}: ${hn.toFixed(2)} over ${plain.toFixed(2)}`);
  }
  assert.ok(Math.abs(roof(2, 7.45) - 535) < 0.3, `ridge ${roof(2, 7.45)}`);
});

// (laser April 2025, aerial 2023: three slim columns 0.88 m high over buried containers at x 111 to 115, the board of the zone at 120.9; the photograph has the hydrant, the sign and the bicycles outside the fence)
test('before the gate stand the things that really stand there, and nothing in the fence', async () => {
  const d = parseProps(await assets.loadJSON(PROPS_FILE)), frame = (p) => [(p.x - O[0]) * T[0] + (p.z - O[1]) * T[1], (p.x - O[0]) * N[0] + (p.z - O[1]) * N[1]], near_ = (L, x, z, r) => L.filter((p) => Math.hypot(p.x - x, p.z - z) < r);
  const post = d.park.filter((p) => p.kind === 'wastePost'); for (const [x, z] of [[111.1, -829.65], [112.77, -829.7], [114.55, -829.7]]) assert.equal(near_(post, x, z, 0.25).length, 1, `no column of a buried container at ${x}, ${z}`);
  assert.deepEqual(near_(d.recycling, 113, -829.7, 12), [], 'the old bins still stand before the gate');
  const zone = near_(d.park, 120.88, -830.65, 0.3).filter((p) => p.kind === 'walkZoneBoard'); assert.equal(zone.length, 1, 'no board of the pedestrian zone'); assert.ok(Math.abs(Math.sin(zone[0].heading) - 1) < 0.02, 'the board does not face the Rue Pierre-Viret');
  assert.deepEqual(near_(d.roadsigns, 121, -831, 20).filter((p) => p.kind === 2), [], 'a second board of the same zone');
  assert.equal(near_(d.hydrants, 133.64, -826.97, 0.3).length, 1, 'no hydrant at the east wing'); assert.equal(near_(d.park, 131.1, -826.77, 0.3).filter((p) => p.kind === 'signPole' && /nopark/.test(p.text)).length, 1, 'no sign against parking');
  for (const [name, L] of Object.entries({ racks: d.racks, bins: d.bins, lanterns: d.lanterns, benches: d.benches })) for (const p of L) { const [u, c] = frame(p); assert.ok(!(u > -17.5 && u < 22 && c > -15.05 && c < 17.5), `${name} in the fence or on the walls at ${u.toFixed(1)}, ${c.toFixed(1)}`); }
  const row = d.racks.map(frame).filter(([u, c]) => u > 3 && u < 11 && c < -15 && c > -17); assert.equal(row.length, 1, `${row.length} rows of bicycles before the fence`);
});

test('notice boards hang on the foot of the west wing', () => {
  const at = (u, y) => { const d = depth(near, 'westNorth', -6.86 - u, y); return d; };
  for (const [u, y] of [[-8.3, 512.95], [-11.35, 512.6], [-14.55, 512.35]]) { const b = at(u, y), beside = at(-10.45, y); assert.ok(b[0] - beside[0] > 0.03 && beside[0] < 0.48 && b.col.some((v, k) => Math.abs(v - beside.col[k]) > 0.1), `no board at ${u}: ${b[0].toFixed(2)} and ${beside[0].toFixed(2)} beside it, ${b.col.map((v) => v.toFixed(2))}`); }
});
