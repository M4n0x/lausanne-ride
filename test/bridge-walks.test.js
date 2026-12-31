// The streets on the bridges (w20): kerbs and pavements on both sides as the laser of 2025 has them, from railing to railing on one deck. No bridge had any: the lanes ran on to the
// railing, or the kerb stood level on both sides like a low wall, and the Avenue Juste-Olivier crossed the railway on three narrow bridges side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as B from '../src/world/roads/build.js';
import { loadWorld } from '../src/robot/load-world.js';

const [roads, render, bridges, packed, hf, area] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/markings.json.gz'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
const markings = JSON.parse(new TextDecoder().decode(packed)), built = await B.buildRoads({ roads, render, bridges, areaData: B.decodeAreas(area), hf, markings });
const { world } = await loadWorld(), by = new Map(roads.ways.map((w) => [w.id, w]));
const SOLID = ['asphalt', 'sidewalk', 'slabs', 'pavers', 'structure'].map((group) => { const { position: P, index: I } = built.geos[group].arrays(); return { group, P, I, N: I ? I.length : P.length / 3 }; });

/** What lies on top at a place, within 0.6 m of the level y: { y, group } among the drawn streets */
function on(x, z, level) {
  let best = { y: -Infinity, group: null };
  for (const { group, P, I, N } of SOLID) for (let k = 0; k < N; k += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => 3 * (I ? I[k + q] : k + q)); if (Math.abs(P[a + 1] - level) > 3) continue;
    const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], cx = P[c], cz = P[c + 2], det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(det) < 1e-7) continue;
    const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det, v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / det; if (u < 0 || v < 0 || u + v > 1) continue;
    const y = P[a + 1] + u * (P[b + 1] - P[a + 1]) + v * (P[c + 1] - P[a + 1]); if (y > best.y && Math.abs(y - level) < 0.6) best = { y, group };
  }
  return best;
}
/** Place, direction to the right and level s m along a street, `right` m to its right */
function at(id, s, right) {
  const { pts: p, ys } = by.get(id); let L = 0;
  for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz); if (s <= L + l || i === p.length - 2) { const t = s - L; return { x: p[i - 2] + (dx * t - dz * right) / l, z: p[i - 1] + (dz * t + dx * right) / l, nx: -dz / l, nz: dx / l, y: ys[i / 2 - 1] + ((ys[i / 2] - ys[i / 2 - 1]) * t) / l }; } L += l; }
}
// [way, m along it, kerb left, kerb right, edge of the pavement before the railing left, right] in m from its line, laser 2025; null: no pavement there
const SEEN = [
  [5118832, 14, 4.1, 4.05, 6.1, 6.6], [5118832, 27, 4.3, 4.0, 6.2, 6.9], [5118832, 50, 4.25, 3.9, 8.4, 7.0],                     // Grand-Pont
  [1288554698, 6, 4.25, 3.95, 8.4, 7.0], [1288554698, 22, 4.25, 3.9, 8.4, 7.0], [1288554698, 38, 4.35, 3.75, 8.4, 7.0], [1288554698, 56, 4.3, 3.85, 8.4, 7.0],
  [552145167, 11, 6.1, 5.65, 9.4, 8.85], [552145167, 33, 5.85, 5.85, 9.25, 9.2], [552145167, 55, 5.6, 6.05, 8.95, 9.4],          // Pont Chauderon
  [23407531, 12, 5.4, 6.2, 8.75, 9.6], [23407531, 37, 5.35, 6.25, 8.7, 9.7], [23407531, 62, 5.25, 6.4, 8.7, 9.7], [23407531, 87, 5.2, 6.45, 8.5, 9.8], [23407531, 112, 5.05, 6.55, 8.5, 9.9], [23407531, 130, 5.05, 6.5, 8.55, 9.9],
  [5119055, 4, 4.66, 4.9, 7.3, 7.4], [1576963663, 10, 4.68, 4.92, 7.3, 7.4], [1576963663, 30, 4.72, 4.93, 7.35, 7.5], [1576963663, 50, 4.75, 4.87, 7.4, 7.5], [1576963663, 68, 4.83, 4.86, 7.5, 7.5],      // Pont Charles-Bessières
  [10111876, 18, 4.0, 5.05, 6.95, 7.95], [10111876, 30, 3.95, 5.1, 6.95, 7.95],                                                    // Pont Marc-Dufour
  [25748535, 15, 6.2, null, 8.45, null], [25748535, 25, 6.2, null, 8.45, null],                                                    // Avenue Juste-Olivier, over the railway
  [281308703, 12, null, 1.76, null, 3.8], [24811789, 15, 1.4, 2.42, 3.3, 3.35], [24811789, 27, 1.45, 2.35, 3.3, 3.3],               // Chemin du Trabandan, Chemin du Château-Sec
];
/** Each side of each place: { where, id, s, side, k: the kerb, e: the edge } */
const SIDES = SEEN.flatMap(([id, s, l, r, L, R]) => [[-1, l, L], [1, r, R]].filter(([, k]) => k !== null).map(([side, k, e]) => ({ id, s, side, k, e, where: `${by.get(id).name}, ${s} m along ${id}, ${side < 0 ? 'left' : 'right'}` })));

test('a kerb on both sides, behind it the pavement up to the railing, as high as the kerb', () => {
  const bad = [];
  for (const { id, s, side, k, e, where } of SIDES) {
    const [road, walk, edge] = [k - 0.3, k + 0.35, e - 0.3].map((d) => { const q = at(id, s, side * d); return on(q.x, q.z, q.y); });
    if (road.group !== 'asphalt') bad.push(`${where}: ${road.group} for a roadway`);
    for (const [q, n] of [[walk, 'at the kerb'], [edge, 'at the railing']]) if (q.group !== 'sidewalk') bad.push(`${where}: ${q.group} for a pavement ${n}`);
    if (!(walk.y - road.y > 0.08 && walk.y - road.y < 0.2)) bad.push(`${where}: pavement ${(walk.y - road.y).toFixed(2)} m over the lane`);
  }
  assert.deepEqual(bad, []);
});

test('a kerbstone at each of them, where the laser has it', () => {
  const { position: P } = built.geos.curb.arrays(), bad = [];
  for (const { id, s, side, k, where } of SIDES) {
    const q = at(id, s, 0); let best = Infinity, off = 0;
    for (let i = 0; i < P.length; i += 3) { const dx = P[i] - q.x, dz = P[i + 2] - q.z; if (dx * dx + dz * dz > 900 || Math.abs(P[i + 1] - q.y) > 3) continue; const r = (dx * q.nx + dz * q.nz) * side; if (Math.abs(r - k) < Math.abs(best)) { best = r - k; off = r; } }
    if (!(Math.abs(best) < 0.12)) bad.push(`${where}: ${off.toFixed(2)} m, not ${k}`);
  }
  assert.deepEqual(bad, []);
});

test('a bike rolls over the kerb onto the pavement, and stands on what is drawn', () => {
  const bad = [];
  for (const { id, s, side, k, e, where } of SIDES) for (const d of [k + 0.4, (k + e) / 2, e - 0.4]) { const q = at(id, s, side * d), g = world.groundAt(q.x, q.z, q.y + 0.6), t = on(q.x, q.z, q.y); if (Math.abs(g.y - t.y) > 0.06) bad.push(`${where}, ${d.toFixed(1)} m out: ${g.y.toFixed(2)} under the wheels, ${t.y.toFixed(2)} drawn`); }
  assert.deepEqual(bad, []);
});

test('the railing stands where the pavement ends, nothing between that and the lanes', () => {
  const bad = [];
  for (const { id, s, side, k, e, where } of SIDES) { const q = at(id, s, side * (k - 0.5)), hit = world.raycast(q.x, q.z, q.nx * side, q.nz * side, 8, q.y), d = hit ? k - 0.5 + hit.dist : null; if (d === null || d < e - 0.1 || d > e + 0.75) bad.push(`${where}: ${d === null ? 'no railing' : `${d.toFixed(2)} m, not ${e}`}`); }
  assert.deepEqual(bad, []);
});

test('Avenue Juste-Olivier over the railway: a low wall beside the cycle lane, the girder before the west pavement', () => {
  const id = 25748535;
  for (const s of [8, 16, 24, 30]) {
    const mid = at(id, s, 0), wall = world.raycast(mid.x, mid.z, -mid.nx, -mid.nz, 12, mid.y), beam = world.raycast(mid.x, mid.z, mid.nx, mid.nz, 12, mid.y);
    assert.ok(wall && Math.abs(wall.dist - 3.75) < 0.2, `${s} m: the cycle lane's wall at ${wall?.dist.toFixed(2)} m`); assert.ok(beam && Math.abs(beam.dist - 4.05) < 0.2, `${s} m: the girder at ${beam?.dist.toFixed(2)} m`);
    const lane = at(id, s, -5.2), walk = at(id, s, 7.4);
    assert.equal(on(lane.x, lane.z, lane.y).group, 'asphalt', `${s} m: cycle lane`); assert.equal(on(walk.x, walk.z, walk.y).group, 'sidewalk', `${s} m: west pavement`);
    const rail = world.raycast(walk.x, walk.z, walk.nx, walk.nz, 6, walk.y); assert.ok(rail && Math.abs(7.4 + rail.dist - 9.6) < 0.3, `${s} m: the west railing`);
  }
  // drawn: tops 0.75 m and 1 m over the lanes
  for (const s of [10, 18, 27]) for (const [r, h] of [[-3.95, 0.75], [4.1, 1.0]]) { const q = at(id, s, r), t = on(q.x, q.z, q.y + h); assert.ok(t.group === 'structure' && Math.abs(t.y - q.y - h) < 0.12, `${s} m, ${r} m: ${(t.y - q.y).toFixed(2)} m high (${t.group})`); }
});

test('no made-up dashes along the middle of the Grand-Pont: the solid line lies 1 m east of it, the cycle lane 2 m west', () => {
  const { position: P } = built.geos.markings.arrays(), [ax, az, bx, bz] = by.get(1288554698).pts, l = Math.hypot(bx - ax, bz - az), n = [0, 0, 0];
  for (let i = 0; i < P.length; i += 9) {
    if (P[i + 1] < 491) continue;
    const x = (P[i] + P[i + 3] + P[i + 6]) / 3 - ax, z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3 - az, s = (x * (bx - ax) + z * (bz - az)) / l, right = (z * (bx - ax) - x * (bz - az)) / l;
    if (s > 2 && s < l - 6) for (const [k, m, w] of [[0, 0, 0.5], [1, -1, 0.25], [2, 2.1, 0.25]]) if (Math.abs(right - m) < w) n[k]++;
  }
  assert.equal(n[0], 0, `${n[0]} triangles of paint in the middle`); assert.ok(n[1] > 1 && n[2] > 1, `${n}`);
});

test('Chemin du Château-Sec, north end: the parapets swing round to both sides of the street, and behind them lies the street, no pit (laser of 2025, w20x)', () => {
  // [on the street, towards the parapet, m to its outer face (where walls hold back), its top, the street there] (the railing of the deck stood straight on to the street, beside it a hole 2.4 m deep)
  const bad = [];
  for (const [x, z, dx, dz, m, top, y] of [[972.4, 232.8, -0.326, 0.945, 2.85, 441.6, 440.2], [975.2, 233.8, -0.382, 0.924, 2.8, 442.15, 440.6], [978.2, 235.4, -0.616, 0.788, 2.7, 442.5, 441.0],
    [980.6, 237.6, -0.827, 0.562, 2.75, 442.7, 441.4], [991, 236.8, 0, 1, 3.35, 443.4, 442.3], [988.6, 237, 0.203, 0.979, 3.7, 443.25, 442.05], [986.2, 238.4, 0.571, 0.821, 3.55, 443.1, 441.85]]) {
    const low = world.raycast(x, z, dx, dz, 5, y), over = world.raycast(x, z, dx, dz, 5, top + 0.15);
    if (!low || Math.abs(low.dist - m) > 0.25) bad.push(`${x}, ${z}: parapet at ${low?.dist.toFixed(2)} m, measured ${m}`);
    if (over && over.dist < m + 1 || !world.raycast(x, z, dx, dz, m + 0.5, top - 0.75)) bad.push(`${x}, ${z}: its top is not at ${top}`);
    for (let s = 0; s < m - 0.6; s += 0.4) { const h = world.groundAt(x + dx * s, z + dz * s, y + 0.8, {}).y; if (Math.abs(h - y) > 0.3) { bad.push(`${(x + dx * s).toFixed(1)}, ${(z + dz * s).toFixed(1)}: ${(h - y).toFixed(1)} m`); break; } }
  }
  assert.deepEqual(bad, []);
});
