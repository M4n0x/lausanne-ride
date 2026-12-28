// Place de la Riponne 4, the arcade house (w20): arches, windows, eaves, ridge and dormers where the photos of 30 January 2026 and the laser survey of 2025 have them; one rides through the walk
// behind the arches, in and out between the piers; nothing of the old front is left before it. The numbers were read once and are written down here. Reads public/data and pipeline/*.json only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { createCameraRig } from '../src/player/camera-rig.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN, knownParts } from '../src/world/hero-palud/known.js';
import { AC, acCeiling, acFloor, acNames, acOpen } from '../src/world/hero-palud/arcade.js';
import { edge } from '../src/world/hero-palud/fronts.js';
import { makeFrame } from '../src/world/hero-palud/geom.js';
import { parseSigns, hiddenSigns } from '../src/world/signs/format.js';
import { inRing, isHiddenAt, partsById } from '../src/world/buildings/hide.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url))), zip = (f) => gunzipSync(fs.readFileSync(new URL(`../${f}`, import.meta.url)));
const { world, heightfield: hf } = await loadWorld(), H = KNOWN.arcade, SQ = makeFrame([0, 0], [1, 0], [0, 1]);
// the fronts, corner to corner, from the laser's wall points: the square (two pieces, a bend between them), the Rue de la Madeleine (from the corner of the square), the west gable
const FR = { main: edge(SQ, [[-73.68, -954.64], [-99.3, -948.14]]), bend: edge(SQ, [[-99.3, -948.14], [-107.84, -952.64]]), east: edge(SQ, [[-70.95, -938.1], [-73.68, -954.64]]), west: edge(SQ, [[-107.84, -952.64], [-115.8, -939.4]]) };
const EAST = Math.hypot(2.73, 16.54), uOf = (k, u) => (k === 'east' ? EAST - u : u), P = (k, u, y, c) => FR[k](uOf(k, u), y, c), xz = (k, u, c) => { const p = P(k, u, 0, c); return [p[0], p[2]]; };
const make = (lod) => { const B = new Builder(); H.build(B, { lod }); return B; }, tris = (B, m = Object.keys(B.parts)) => m.flatMap((k) => { const { pos } = B.parts[k]; return Array.from({ length: pos.length / 9 }, (_, i) => pos.slice(9 * i, 9 * i + 9)); });
const near = make('near'), far = make('far'), T = tris(near), GL = tris(near, ['glass']);
/** Distance along a -> b to the first triangle, Infinity without one. */
function hit(L, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); let best = Infinity;
  for (const q of L) {
    const e = [q[3] - q[0], q[4] - q[1], q[5] - q[2]], f = [q[6] - q[0], q[7] - q[1], q[8] - q[2]], h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], D = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(D) < 1e-9) continue;
    const s = [a[0] - q[0], a[1] - q[1], a[2] - q[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / D; if (u < 0 || u > 1) continue;
    const r = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / D; if (v < 0 || u + v > 1) continue;
    const t = (f[0] * r[0] + f[1] * r[1] + f[2] * r[2]) / D; if (t > 0 && t <= 1) best = Math.min(best, t * l);
  }
  return best;
}
/** Runs of [u0, u1] on a front where `open(u)` holds, read every 2 cm. */
const runs = (u0, u1, open) => { const out = []; let a = null; for (let i = 0; i <= Math.round((u1 - u0) / 0.02); i++) { const u = u0 + 0.02 * i, o = open(u); if (o && a === null) a = u; if (!o && a !== null) { out.push([(a + u) / 2, u - a]); a = null; } } if (a !== null) out.push([(a + u1) / 2, u1 - a]); return out; };

// middle, width, height of the low wall in it (laser 500.7 to 500.9; photo of 30 January 2026)
const ARCHES = { main: [[1.68], [5.43], [9.18], [12.9], [16.6], [20.42], [24.22, 500.8]], bend: [[1.68, 500.8], [5.4, 500.8]] };
const OPEN = ARCHES.main.filter((a) => !a[1]).map((a) => a[0]);

test('nine round arches to the square, 2.3 to 2.4 m wide, crown at 503.46; low walls in the three western ones', () => {
  for (const [k, end] of [['main', 26.4], ['bend', 9.6]]) {
    const through = (y) => runs(0.05, end - 0.05, (u) => hit(T, P(k, u, y, 0.6), P(k, u, y, -0.9)) === Infinity), eye = through(501.9); assert.equal(eye.length, ARCHES[k].length, `${k}: ${JSON.stringify(eye)}`);
    eye.forEach(([u, w], i) => { assert.ok(Math.abs(u - ARCHES[k][i][0]) < 0.1, `${k}: arch at ${u.toFixed(2)}`); assert.ok(w > 2.25 && w < 2.45, `${k}: ${w.toFixed(2)} m wide`); });
    const top = through(503.2); assert.equal(top.length, eye.length); for (const [, w] of top) assert.ok(w > 1.1 && w < 1.7, `round: ${w.toFixed(2)} m wide 26 cm under the crown`);
    for (const [u, low] of ARCHES[k]) {
      assert.ok(hit(T, P(k, u, 503.38, 0.6), P(k, u, 503.38, -0.4)) === Infinity && hit(T, P(k, u, 503.52, 0.6), P(k, u, 503.52, -0.4)) < 1, `crown of ${k} ${u}`);
      assert.equal(hit(T, P(k, u, 500.7, 0.6), P(k, u, 500.7, -0.9)) < 1.5, !!low, `low wall in ${k} ${u}`);
    }
  }
});

test('windows as on the photos: 1.86 m apart in groups between the pipes', () => {
  const low = [1.77, 5.46, 7.32, 9.17, 12.88, 14.75, 16.62, 20.47, 22.38, 24.3], bend = [1.7, 3.56, 5.42], east = [2.25, 5.72, 7.5, 9.36, 12.9, 14.78];
  const want = { main: [low, low, low.slice(2)], bend: [bend, bend, bend], east: [east, east, east.slice(1, 4)] }, end = { main: 26.4, bend: 9.6, east: EAST };
  for (const k of Object.keys(want)) [505.4, 508.2, 511.75].forEach((y, r) => {
    const got = runs(0.1, end[k] - 0.1, (u) => hit(GL, P(k, u, y, 0.3), P(k, u, y, -0.45)) < 0.75).filter(([u]) => !(k === 'east' && r === 2 && [2.15, 13.85].some((b) => Math.abs(u - b) < 1.3))); // (the two glazed corner rooms)
    const mid = got.reduce((m, [u, w]) => { const l = m.at(-1); if (l && u - l < 0.75) m[m.length - 1] = (l + u) / 2; else m.push(u); return m; }, []); // (a bar in the pane)
    assert.equal(mid.length, want[k][r].length, `${k} row ${r}: ${mid.map((u) => u.toFixed(1))}`); mid.forEach((u, i) => assert.ok(Math.abs(u - want[k][r][i]) < 0.25, `${k} row ${r}: ${u.toFixed(2)} for ${want[k][r][i]}`));
  });
});

test('eaves, ridge and dormers within 0.3 m of the laser', () => {
  const top = (u, c) => 530 - hit(T, P('main', u, 530, c), P('main', u, 490, c));
  for (const [u, c, y] of [[1, 0.85, 512.89], [8, 0.85, 512.86], [15, 0.85, 512.89], [23, 0.85, 512.87], [29.6, 3.94, 512.96], [31.83, 5.95, 512.94], [8.7, -7, 518.23], [18.8, -6, 517.53], [13.19, -1, 516.24], [16.97, -1, 516.2], [20.64, -1, 516.19], [24.42, -1, 516.15], [37.09, 1.32, 516.2], [38.73, -1.43, 516.22], [1.68, -5.54, 516.22], [1.99, -9.26, 516.23], [2.31, -13.03, 516.16]])
    assert.ok(Math.abs(top(u, c) - y) < 0.3, `${u}, ${c}: ${top(u, c).toFixed(2)} for ${y}`);
  const roof = tris(near, ['roof']).flat().filter((_, i) => i % 3 === 1), ridge = roof.reduce((a, b) => Math.max(a, b), 0); for (const y of [518.28, 518.46]) assert.ok(Math.abs(ridge - y) < 0.35 && Math.abs(AC.ridge.mid[2] - y) < 0.3, `ridge ${ridge.toFixed(2)} for ${y}`);
});

/** Rides along [[x, z], …], steering for the next point. */
function ride(W) {
  const [x, z] = W[0], [x1, z1] = W[1], s = createBikeState({ x, z, y: world.groundAt(x, z, hf.getHeight(x, z) + 0.6).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world); let k = 1; const seen = [];
  for (let i = 0; i < 120 * 60 && k < W.length; i++) {
    const [tx, tz] = W[k]; if (Math.hypot(tx - s.x, tz - s.z) < 0.7) { k++; continue; }
    let e = Math.atan2(tx - s.x, -(tz - s.z)) - s.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); stepBike(s, { throttle: s.speed > 2.4 ? 0 : 0.8, steer: Math.max(-1, Math.min(1, 2.5 * e)), brake: 0, boost: false }, 1 / 120, world); seen.push([s.x, s.z, s.y, s.heading, s.speed]);
  }
  return { ok: k === W.length, s, seen, where: `${FR.main.inv([s.x, 0, s.z]).map((v) => v.toFixed(1))} by ${s.lastHit?.id}` };
}
const IN = (x, z) => inRing(x, z, acOpen(0).flat()), MID = -1.8, WALK = [xz('main', -2.5, MID), xz('main', 1, MID), xz('main', 6, MID), xz('main', 13, MID), xz('main', 20, MID), xz('main', 26.6, MID), xz('bend', 4, MID), xz('bend', 9, MID), xz('bend', 12, MID)];

test('one rides through the walk from end to end, both ways, on its floor', () => {
  for (const [name, W] of [['down to the Rue de la Madeleine', [...WALK].reverse()], ['up from it', WALK]]) {
    const r = ride(W); assert.ok(r.ok, `${name}: stopped at ${r.where}`); const inside = r.seen.filter(([x, z]) => IN(x, z)); assert.ok(inside.length > 400);
    for (const [x, z, y] of inside) { const [u, , c] = FR.main.inv([x, 0, z]); if (u > 6 && u < 24) assert.ok(c < -0.4 && Math.abs(y - acFloor('main', u)) < 0.2, `at ${u.toFixed(1)}: ${y.toFixed(2)}, floor ${acFloor('main', u).toFixed(2)}`); }
  }
});

test('in at one arch and out at the next but one, through three of them and more', () => {
  for (const [a, b] of [[5.43, 12.9], [9.18, 16.6], [12.9, 20.42], [20.42, 12.9], [16.6, 9.18]]) {
    const d = Math.sign(b - a), r = ride([xz('main', a - 0.6 * d, 5), xz('main', a, 0.4), xz('main', a + 0.5 * d, -1.3), xz('main', (a + b) / 2, MID), xz('main', b - 0.5 * d, -1.3), xz('main', b, 0.4), xz('main', b + 0.6 * d, 5)]);
    assert.ok(r.ok, `${a} to ${b}: stopped at ${r.where}`); assert.ok(r.seen.some(([x, z]) => IN(x, z)), 'not in the walk');
  }
});

test('piers, low walls and shop fronts are solid, the open arches are not', () => {
  const at = (k, u, c, r = 0.3) => world.collide(...xz(k, u, c), r, acFloor(k, u)).hit;
  for (const u of OPEN.slice(1)) for (const c of [1, 0, -0.25, -1, -2]) if (u !== 5.43 || c < 1) assert.equal(at('main', u, c), false, `arch ${u} shut at ${c}`); // (1 m before the arch at 5.43 stands the lift of the metro)
  for (const u of [3.55, 7.3, 11.04, 14.75, 18.5, 22.3, 26]) assert.ok(at('main', u, 0.1) && at('main', u, -0.6), `pier at ${u}`); for (const u of [3.54, 7.5]) assert.ok(at('bend', u, 0.1), `pier of the bend at ${u}`);
  for (const [k, u] of [['main', 24.22], ['bend', 1.68], ['bend', 5.4]]) assert.ok(at(k, u, 0.1) && at(k, u, -0.6), `low wall ${k} ${u}`);
  for (let u = 0.8; u < 26; u += 1) assert.ok(at('main', u, AC.back + 0.1), `shop front at ${u}`); for (let u = 0; u < 9; u += 1) assert.ok(at('bend', u, AC.back + 0.1), `shop front of the bend at ${u}`);
  const mine = json('pipeline/buildings/collider_patches.json').patches.filter((p) => p.op === 'cut' && p.building === 716); assert.equal(mine.length, 1); assert.deepEqual(mine[0].ring, acOpen(), 'the ring of the model: run the tool again after a change of the walk'); assert.equal(mine[0].over, AC.ceiling);
});

test('no look into the hollow house: ceiling, floor and back of the walk are closed', () => {
  for (const [k, end] of [['main', 26], ['bend', 9]]) for (let u = 0.6; u < end; u += 0.37) {
    if (k === 'bend' || u > 4.6) assert.ok(hit(T, P(k, u, acFloor(k, u) - 0.08, 0.4), P(k, u, acFloor(k, u) - 0.08, -1)) < 0.6, `${k} ${u.toFixed(1)}: open under the floor`);
    const y = acFloor(k, u) + 1.3; for (const [dy, dc] of [[0, -2.2], [-1.4, -2.2], [1.2, -2.2], [0.6, -2.2]]) assert.ok(hit(T, P(k, u, y, -1.2), P(k, u, y + dy, -1.2 + dc)) < 3, `${k} ${u.toFixed(1)}: open to the back`);
    for (const c of [-0.7, -1.8, -3]) { assert.ok(hit(T, P(k, u, y, c), P(k, u, 504, c)) < 4.5, `${k} ${u.toFixed(1)}, ${c}: no ceiling`); assert.ok(hit(T, P(k, u, y, c), P(k, u, y - 2, c)) < 2, `${k} ${u.toFixed(1)}, ${c}: no floor`); }
  }
});

test('the camera stays under the ceiling and before the wall behind', () => {
  const over = acCeiling(); assert.equal(over(...xz('main', 10, MID)), 503.56); assert.equal(over(...xz('bend', 5, MID)), 503.56); for (const [u, c] of [[10, 1], [10, -4], [-4, MID]]) assert.equal(over(...xz('main', u, c)), null, `${u}, ${c}`);
  assert.match(fs.readFileSync(new URL('../src/world/hero-palud/index.js', import.meta.url), 'utf8'), /cameraCeilings \?\?= \[\]\)\.push\([^)]*\barcade\b/, 'the layer hands it to the camera');
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1000), rig = createCameraRig({ THREE, camera, collision: world, heightfield: hf, state: 'ride', cameraCeilings: [over] }), r = ride([...WALK].reverse()); let n = 0; rig.setMode('chase');
  r.seen.filter((_, i) => i % 2 === 0).forEach(([x, z, y, heading, speed], i) => { const s = { x, y, z, heading, speed }; if (!i) rig.snap(s); rig.update(1 / 60, s); const c = camera.position; if (over(c.x, c.z) !== null) { n++; assert.ok(c.y < 503.56 - 0.29, `camera at ${c.y.toFixed(2)}`); } }); assert.ok(n > 200, `${n} pictures under the ceiling`); rig.dispose();
});

test('nothing of the old front is left: no wall, sign, awning or cash machine in the arches; its own yellow and red signs are there', () => {
  const { blocks } = json('public/data/hero-palud/palud.json').arcade, all = knownParts('arcade', blocks), walls = partsById(all), shops = partsById(all, true), det = partsById(all, false, true); assert.ok(blocks.includes(716));
  const s = parseSigns(zip('public/data/signs/signs.bin.gz')), drop = hiddenSigns(s, null, walls, isHiddenAt, null, shops); let n = 0;
  for (let i = 0; i < s.n; i++) for (const [k, end] of [['main', 26.4], ['bend', 9.6]]) { const [u, , c] = FR[k].inv([s.x[i], 0, s.z[i]]); if (u < 0.3 || u > end - 0.3 || Math.abs(c) > 1.4 || s.building[i] !== 716) continue; n++; assert.ok(drop[i], `${k}: a sign at ${u.toFixed(1)}`); }
  for (const [k, end] of [['main', 26.4], ['bend', 9.6]]) for (let u = 0.5; u < end; u += 0.5) { const [x, z] = xz(k, u, 0.4), [x1, z1] = xz(k, u, -0.4); assert.ok(isHiddenAt(716, x, z, null, det) && isHiddenAt(716, x1, z1, null, shops), `${k} ${u}: awnings, doors and shop windows of the old front`); }
  assert.ok(acNames().includes('La Poste')); const machines = json('public/data/props/props.json'), K = machines.parkKinds.indexOf('cashMachine'); assert.ok(K >= 0);
  for (let i = 0; i < machines.park.length; i += 7) if (machines.park[i] === K) { const [u, , c] = FR.main.inv([machines.park[i + 1] / 100, 0, machines.park[i + 2] / 100]); assert.ok(!(u > 0 && u < 26.4 && c > -4 && c < 2), `cash machine in the front at ${u.toFixed(1)}`); }
  for (const [lod, B] of [['near', near], ['far', far]]) { const { pos, col } = B.parts.paint, of = (k, box, pick) => { let m = 0; for (let i = 0; i < pos.length; i += 9) { const q = FR[k].inv([(pos[i] + pos[i + 3] + pos[i + 6]) / 3, (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3]); if (q[0] > box[0] && q[0] < box[1] && q[1] > 503.5 && q[1] < 504.3 && q[2] > 0 && q[2] < 0.3 && pick(col.slice(i, i + 3))) m++; } return m; };
    assert.ok(of('main', [15.5, 17.9], (c) => c[0] > 0.6 && c[1] > 0.3 && c[2] < 0.05) >= 2, `${lod}: yellow sign of the post`); assert.ok(of('bend', [0.7, 2.5], (c) => c[0] > 5 * c[1]) >= 2, `${lod}: red letters`); }
});

test('the mapped path runs in the walk, not before it', () => {
  const w = json('public/data/roads/roads.json').ways.find((q) => q.id === 130073027), p = w.pts; let n = 0, m = 0;
  for (let i = 0; i + 3 < p.length; i += 2) for (let f = 0; f < 1; f += 0.05) { const x = p[i] + (p[i + 2] - p[i]) * f, z = p[i + 1] + (p[i + 3] - p[i + 1]) * f, [u] = FR.main.inv([x, 0, z]); if (u < 1 || u > 34) continue; n++; m += IN(x, z); } assert.ok(n > 10 && m === n, `${m} of ${n} points in the walk`);
  const o = json('pipeline/buildings/passages.json').passages.filter((q) => q.building === 716 && q.way === 130073027); assert.equal(o.length, 1); assert.ok(o[0].own && o[0].do === 'open');
});

test('triangles', () => { assert.ok(near.triangles < 22_000 && near.triangles > 5000, `near ${near.triangles}`); assert.ok(far.triangles < 1500, `far ${far.triangles}`); });
