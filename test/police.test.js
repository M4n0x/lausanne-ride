// The police headquarters between the Rue Saint-Martin and the Route du Tunnel (Rue Saint-Martin 33; w28): roughcast walls under a grey metal roof, brown bays on corbels on the second floor,
// two cut corners with a terrace on top, two barred arches, a curved front of green panels between concrete fins. The game showed a plain old town house there, a metre too small to the east.
// Model: src/world/hero-palud/police.js, police-roof.js, police-plan.js.
// police.points.json: places on the fronts and roofs in the laser survey of 2025, one per cell of 1 m (roof 2 m): [x - 227, z + 1205, height - 500] in cm.
// Windows, fins, gates and the portal: street photographs of March 2017 and October 2024, their scale from the pitch of the piers in the laser survey.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { inRing } from '../src/world/buildings/hide.js';
import { parseProps } from '../src/world/props/format.js';
import { triangles, look, gap } from './rays.js';

const PLACES = JSON.parse(readFileSync(new URL('./police.points.json', import.meta.url), 'utf8')), house = KNOWN.police, near = triangles(house, 'near'), far = triangles(house, 'far');
// corners of the walls on the map, walked so that the outside lies to the right; a front is given by its left and its right end, seen from outside
const E0 = [246.4, -1168.36], E1 = [255.2, -1201.15], E2 = [254.15, -1220.1], E3 = [243.25, -1230.97], E4 = [243.22, -1231.93], E5 = [237.2, -1231.68], W5 = [214.6, -1230.41], W4 = [208.8, -1230.16], W3 = [208.82, -1229.34], W2 = [199.12, -1217.05], W1 = [200.25, -1196.75]; // (walls fitted to the points of plain wall)
const FRONTS = { eastSouth: [E0, E1], east: [E1, E2], cutNE: [E2, E3], recessNE: [E4, E5], recessNW: [W5, W4], cutNW: [W3, W2], west: [W2, W1] }, long = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** Place on a front: s from its left end, c before the wall; and the way out. */
const spot = ([a, b], s, c = 0) => { const l = long([a, b]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { at: [a[0] + s * d[0] - c * d[1], a[1] + s * d[1] + c * d[0]], out: [-d[1], d[0]] }; };
/** The same on the curved front, s from its middle, east positive. */
const ARC = [227.458, -1206.88, 28.33], bow = (s, c = 0) => { const a = s / ARC[2], n = [Math.sin(a), -Math.cos(a)]; return { at: [ARC[0] + (ARC[2] + c) * n[0], ARC[1] + (ARC[2] + c) * n[1]], out: n }; };
/** How far before the wall somebody meets the model who looks straight at it from 1.4 m outside: metres (-Infinity: nothing there), and what it is. */
function meet({ at: [x, z], out }, y, L = near) { const hit = look(L, [x + 1.4 * out[0], y, z + 1.4 * out[1]], [-out[0], 0, -out[1]]); return { c: hit ? 1.4 - hit.t : -Infinity, part: hit?.part, col: hit?.col ?? [0, 0, 0] }; }
const over = (L, x, z, y = 540) => { const h = look(L, [x, y, z], [0, -1, 0]); return h ? y - h.t : -Infinity; };
const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${Number(v).toFixed(2)}, not ${a} to ${b}`);
const row = (n, a, d) => Array.from({ length: n }, (_, i) => a + d * i);

test('the police headquarters has a model of its own', () => { assert.ok(house, 'no entry "police" in known.js'); assert.ok(near.length > 5000 && far.length > 200, `${near.length} and ${far.length} triangles`); });

for (const [name, P] of Object.entries(PLACES)) test(`${name}: what the laser saw is there`, () => {
  const e = []; for (let i = 0; i < P.length; i += 3) { const p = [227 + P[i] / 100, 500 + P[i + 2] / 100, -1205 + P[i + 1] / 100]; e.push([gap(near, p), ...p]); }
  e.sort((p, q) => p[0] - q[0]); const share = e.filter((v) => v[0] < 0.12).length / e.length, mid = e[e.length >> 1]?.[0];
  if (process.env.HOLES) console.log(name, e.length, 'median', mid.toFixed(3), 'share', share.toFixed(2), e.filter((v) => v[0] >= 0.12).map((v) => v.map((x) => x.toFixed(2)).join('/')).join(' '));
  assert.ok(mid < 0.06, `median ${mid.toFixed(3)} m`); assert.ok(share > 0.85, `only ${(100 * share).toFixed(0)} % of the places within 12 cm`);
});

// (the average hides it: the roof over the curved front lay flat for three metres behind its edge at first, up to 0.27 m too low, and 91 % of all places were right)
test('no part of the roof stands a hand too high or too low', () => {
  const P = Array.from({ length: PLACES.roof.length / 3 }, (_, i) => { const [x, z, y] = PLACES.roof.slice(3 * i, 3 * i + 3); return [227 + x / 100, -1205 + z / 100, 500 + y / 100]; });
  for (const [lod, L] of [['near', near], ['far', far]]) {
    const e = P.map(([x, z, y]) => over(L, x, z, y + 1.5) - y), bad = P.filter(([x, z]) => { const n = P.map((p, i) => [Math.hypot(p[0] - x, p[1] - z), e[i]]).sort((a, b) => a[0] - b[0]).slice(0, 7).map((v) => v[1]).sort((a, b) => a - b); return Math.abs(n[3]) > 0.15; });
    assert.equal(bad.length, 0, `${lod}: ${bad.length} of ${P.length} places in such a part, the first at ${bad[0]}`);
  }
});

test('along both streets three floors of windows stand on one axis, on the second floor between brown piers', () => {
  // axes and piers from the left end of each front (laser: 1.70 m to the east, 1.985 m to the west), sill of the first floor
  const S = { eastSouth: { axes: row(10, 17.02, 1.7), piers: row(9, 17.87, 1.7), sill: 521.72 }, east: { axes: row(10, 18.88 - 1.36, -1.7), piers: row(9, 18.88 - 2.21, -1.7), sill: 521.72 }, west: { axes: row(9, 2.05, 1.985), piers: row(9, 3.045, 1.985), sill: 522.35, ledge: 12.4 } };
  for (const [name, { axes, piers, sill, ledge = 99 }] of Object.entries(S)) {
    for (const [i, s] of axes.entries()) {
      const at = (y) => meet(spot(FRONTS[name], s), y); between(at(sill + 0.6).c, -0.5, -0.08, `${name}: window ${i + 1} of the first floor`);
      const w = at(526); between(w.c, -0.5, -0.05, `${name}: window ${i + 1} of the second floor`); assert.equal(w.part, 'glass', `${name}: no glass in window ${i + 1} of the second floor`); between(at(527.6).c, 0.12, 0.38, `${name}: sloped top over window ${i + 1}`); between(at(sill - 0.1).c, ...(s < ledge ? [0.18, 0.32] : [-0.05, 0.06]), `${name}: ${s < ledge ? 'ledge' : 'plain wall (the ledge ends before it)'} under window ${i + 1}`);
    }
    for (const [i, s] of piers.entries()) {
      const at = (y) => meet(spot(FRONTS[name], s), y).c; between(at(sill + 0.6), -0.05, 0.06, `${name}: wall after window ${i + 1} of the first floor`); between(at(526), 0.22, 0.46, `${name}: pier ${i + 1} of the second floor`); between(at(524.7), 0.36, 0.5, `${name}: its foot`); between(at(524.2), -0.05, 0.06, `${name}: the wall under it`);
      if (i && i < piers.length - 1) between(at(529.6), -0.48, -0.22, `${name}: roof beside window ${i + 1} under the roof`);
    }
    for (const s of axes.slice(1, -1)) { const w = meet(spot(FRONTS[name], s), 529.6); between(w.c, -0.95, -0.6, `${name}: window under the roof at ${s.toFixed(2)}`); assert.equal(w.part, 'glass', `${name}: no glass under the roof at ${s.toFixed(2)}`); }
  }
});

test('the cut corner to the crossing: seven windows over fourteen pairs of concrete fins, a terrace behind a parapet', () => {
  const at = (s, y) => meet(spot(FRONTS.cutNE, s), y); let n = 0, wide = 0, was = false;
  for (let s = 1.63; s < 14.39; s += 0.02) { const fin = at(s, 518.9).c > -0.2; if (fin) wide++; else if (was) { if (wide * 0.02 < 0.26) n++; wide = 0; } was = fin; } // (the wall between the two openings is wider)
  assert.equal(n, 28, `${n} fins`);
  for (let i = 0; i < 7; i++) { const s = 1.634 + 1.915 * i + 0.635, w = at(s, 523); assert.equal(w.part, 'glass', `no window ${i + 1}`); between(w.c, -0.5, -0.05, `window ${i + 1}`); if (i < 6) between(at(s + 0.9575, 523).c, -0.05, 0.06, `wall after window ${i + 1}`); }
  for (const s of [0.8, 15]) between(at(s, 521.6).c, -0.05, 0.06, `the ledges end before the corner at ${s}`);
  for (const [name, x, z] of [['cutNE', 248.5, -1224.5], ['cutNW', 204.6, -1221]]) { between(over(near, x, z), 524.5, 524.72, `${name}: terrace`); const [p, q] = spot(FRONTS[name], 7, 0.2).at; between(over(near, p, q), 525.05, 525.25, `${name}: parapet`); }
});

test('two round arches are barred by green gates with pale slats, over each of them a brown bay with three windows', () => {
  for (const [name, at] of [['recessNE', (s) => s], ['recessNW', (s) => long(FRONTS.recessNW) - s]]) {
    const see = (s, y) => meet(spot(FRONTS[name], at(s)), y), l = long(FRONTS[name]), m = name === 'recessNE' ? 2.75 : l - at(2.75);
    let pale = 0, green = 0; for (let s = m - 1.7; s < m + 1.7; s += 0.03) { const g = see(s, 518); between(g.c, -1.05, -0.78, `${name}: gate at ${s.toFixed(2)}`); if (g.col[1] > 0.4) pale++; else if (g.col[1] > 1.6 * g.col[0]) green++; }
    assert.ok(pale > 35 && green > 35, `${name}: ${pale} pale and ${green} green places across the gate`);
    between(see(m, 520.4).c, -Infinity, -0.78, `${name}: the arch is closed at the top`); between(see(m, 521).c, -0.05, 0.06, `${name}: wall over the arch`); for (const e of [-1.75, 1.75]) between(see(m + e, 520.4).c, -0.05, 0.06, `${name}: the arch is not round`);
    for (const s of [1.6, 2.91, 4.21]) { const w = see(s, 522.8); assert.equal(w.part, 'glass', `${name}: no window in the bay at ${s}`); between(w.c, -0.3, 0.06, `${name}: window of the bay at ${s}`); }
    for (const s of [2.255, 3.555]) between(see(s + 0.1, 522.8).c, 0.24, 0.42, `${name}: pier of the bay at ${s}`); between(see(2.9, 523.8).c, 0.3, 0.42, `${name}: head of the bay`); between(see(2.9, 526).c, -0.05, 0.06, `${name}: plain wall over the bay`); between(see(2.9, 528.25).c, 0.1, 0.26, `${name}: brown band under the roof`);
  }
});

test('the curved front: ten fins and a tall pillar, green panels and three rows of windows between them', () => {
  const FIN = [-10.95, -9.23, -7.45, -5.66, -3.87, 0.3, 2.38, 4, 5.65, 7.35], BAY = [-10.09, -8.34, -6.56, -4.77, -3.1, -0.45, 1.34, 3.19, 4.83, 6.5];
  for (const s of FIN) for (const y of [518.6, 521.3, 524.5, 527.5]) { between(meet(bow(s + 0.12), y).c, 0.1, 0.24, `east half of the fin at ${s}, ${y}`); between(meet(bow(s - 0.12), y).c, -0.02, 0.1, `its west half`); } // (laser: 0.16 and 0.03 m, their faces are turned a little to the east)
  for (const s of BAY) {
    for (const y of [519.01, 522.14, 525.41]) between(meet(bow(s), y).c, -0.02, 0.1, `metal sill at ${s}, ${y}`);
    for (const y of [519.8, 522.9, 526.2]) { const w = meet(bow(s), y); assert.equal(w.part, 'glass', `no window at ${s}, ${y}`); between(w.c, -0.42, -0.2, `window at ${s}, ${y}`); }
    for (const y of [518.5, 521.3, 524.5]) { const p = meet(bow(s), y); between(p.c, -0.3, -0.1, `panel at ${s}, ${y}`); assert.ok(p.col[1] > 1.2 * p.col[0], `the panel at ${s}, ${y} is not green: ${p.col.map((v) => v.toFixed(2))}`); }
    const w = meet(bow(s), 529.6); between(w.c, -0.95, -0.6, `window under the roof at ${s}`); assert.equal(w.part, 'glass');
  }
  for (const y of [519, 524, 530]) between(meet(bow(-1.85), y).c, 0.42, 0.56, `pillar at ${y}`); { const [x, z] = bow(-1.85, 0.25).at; between(over(near, x, z), 530.15, 530.45, 'top of the pillar'); }
});

test('the way in at the Rue Saint-Martin: a green portal with its name in white letters, number and street names on the wall', () => {
  const at = (t, y) => meet(spot(FRONTS.east, long(FRONTS.east) - t), y); // (t from the right end)
  const door = at(4.27, 518.5); assert.ok(door.c < -0.28 && Math.max(...door.col) < 0.08, `no dark doorway: ${door.c.toFixed(2)}, ${door.col.map((v) => v.toFixed(2))}`);
  for (const [t, y] of [[3.45, 518.3], [5.1, 518.3], [4.27, 519.75]]) { const g = at(t, y); between(g.c, -0.32, -0.16, `portal at ${t}, ${y}`); assert.ok(g.col[1] > 1.5 * g.col[0], `portal not green at ${t}, ${y}`); }
  const white = near.filter((P) => P.part === 'paint' && Math.min(...P.col) > 0.55 && [0, 3, 6].every((i) => { const x = P[i] - E2[0], z = P[i + 2] - E2[1], t = Math.hypot(x, z); return P[i + 1] > 519.8 && P[i + 1] < 520.15 && t > 3.1 && t < 5.5 && z > 0; })); assert.ok(white.length > 80, `${white.length} white triangles over the door`);
  for (const [t, y] of [[1.6, 518.5], [5.9, 518.5]]) between(at(t, y).c, -1.2, -0.6, `the portal does not stand in an open bay at ${t}`);
  for (const [name, p] of [['Rue Saint-Martin', at(0.61, 520.53)], ['Route du Tunnel', meet(spot(FRONTS.cutNE, 0.52), 520.56)], ['number 33', at(4.27, 520.45)]]) assert.ok(p.c > 0 && p.col[2] > 1.8 * p.col[0], `no blue plate "${name}": ${p.col.map((v) => v.toFixed(2))}`);
});

// (laser of 2025: tops 0.5 to 0.6 m over the ground, one every 2.3 m; street photographs of October 2024: green, a round cap over four rings)
test('green bollards keep the cars off the pavement before the door', async () => {
  const park = parseProps(await assets.loadJSON('props/props.json')).park.filter((p) => p.kind === 'ringBollard');
  for (const [x, z] of [[258.13, -1213.2], [257.9, -1215.5], [257.4, -1217.6], [256.93, -1219.9], [256.5, -1222.2], [256.3, -1224.7], [249.1, -1229.9], [247, -1232.4]]) assert.ok(park.some((p) => Math.hypot(p.x - x, p.z - z) < 0.4), `none at ${x}, ${z}`);
});

test('the wings next door keep the walls and roofs of the survey', () => {
  assert.ok(house, 'no model'); const R = house.hide().map((r) => r.ring ?? r);
  for (const [x, z] of [[214.6, -1167.5], [212.2, -1168.4], [217, -1166], [240, -1166.5], [244.6, -1166.2], [237.2, -1167]]) { assert.ok(!R.some((r) => inRing(x, z, r)), `the model hides the house next door at ${x}, ${z}`); assert.equal(over(near, x, z), -Infinity, `the model covers the house next door at ${x}, ${z}`); }
});

test('a rider meets the house where its walls really stand', async () => {
  const hf = await Heightfield.load(), cw = new CollisionWorld(hf); for (const m of ['stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(cw, { assets, heightfield: hf, config: {} });
  const hit = ([x, z]) => cw.collide(x, z, 0.35, hf.getHeight(x, z)).hit;
  for (const [name, f] of Object.entries(FRONTS)) for (let s = 0.6; s < long(f) - 0.5; s += 0.9) { assert.equal(hit(spot(f, s, 0.2).at), true, `${name}: nothing at the wall at ${s.toFixed(1)}`); if (!name.startsWith('recess')) assert.equal(hit(spot(f, s, 1.1).at), false, `${name}: something stands before the wall at ${s.toFixed(1)}`); }
  for (let s = -12.5; s < 9.5; s += 0.9) { assert.equal(hit(bow(s, 0.3).at), true, `curved front: nothing at the wall at ${s.toFixed(1)}`); assert.equal(hit(bow(s, 1.2).at), false, `curved front: something before the wall at ${s.toFixed(1)}`); }
});
