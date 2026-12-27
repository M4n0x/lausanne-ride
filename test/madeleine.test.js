// Place de la Madeleine (report 127) and the great stair of the Place du Château (report 130), as the laser of 2025 and the photos have them.
// Data: pipeline/cover/madeleine.json and chateau.json, pipeline/walls, pipeline/stairs/by_hand.json; the hedges are solid (src/world/grass/colliders.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { KIND, classAt, parseCover } from '../src/world/terrain/cover.js';
import { parseWalls } from '../src/world/walls/format.js';
import { Flight } from '../src/world/stairs/pits.js';

const file = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url));
const hf = await Heightfield.load(), world = new CollisionWorld(hf), cover = parseCover(gunzipSync(file('terrain/cover.bin.gz')));
for (const m of ['walls', 'stairs', 'props', 'grass']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const walls = parseWalls(JSON.parse(gunzipSync(file('walls/walls.json.gz')))), named = (id) => walls.filter((w) => w.id === id);
const flights = JSON.parse(file('stairs/stairs.json')).flights, flight = (id) => new Flight(flights.find((f) => f.id === id));
const h = (x, z) => hf.getHeight(x, z), off = (a, b, [x, z]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/** Every metre of the line stands beside one of these walls. */
const along = (ids, line, reach = 0.7) => {
  const S = ids.flatMap(named).flatMap((w) => w.pts.slice(1).map((q, k) => [[w.pts[k].x, w.pts[k].z], [q.x, q.z]])), open = [];
  for (let k = 0; k + 1 < line.length; k++) { const [a, b] = [line[k], line[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= L; s++) { const p = [a[0] + ((b[0] - a[0]) * s) / L, a[1] + ((b[1] - a[1]) * s) / L]; if (!S.some(([u, v]) => off(u, v, p) < reach)) open.push(p.map((v) => +v.toFixed(1))); } }
  return open;
};
/** A bicycle ridden from point to point at an easy pace. -> how many points it reached, and where it is. */
function ride(P, seconds = 60) {
  const [a, b] = P, st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world);
  let k = 1;
  for (let t = 0; t < seconds && k < P.length; t += STEP) {
    const [x, z] = P[k]; if (Math.hypot(x - st.x, z - st.z) < 1.2) { k++; continue; }
    let e = Math.atan2(x - st.x, -(z - st.z)) - st.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    stepBike(st, { steer: Math.max(-1, Math.min(1, e * 3)), throttle: st.speed < 3 ? 1 : 0, boost: true, brake: st.speed > 4 }, STEP, world);
  }
  return { done: k === P.length, st };
}
const there = (P) => { for (const Q of [P, [...P].reverse()]) { const r = ride(Q); assert.ok(r.done, `from (${Q[0]}) to (${Q.at(-1)}) one stands still at (${r.st.x.toFixed(1)}, ${r.st.z.toFixed(1)})`); } };

test('Madeleine: gravel, two lawns, a planted bank; no paving from wall to wall', () => {
  for (const [k, P] of Object.entries({
    loose: [[-42, -950], [-17.5, -941], [-40, -960], [-38, -970], [-55, -962], [-45, -975]], grass: [[-26.5, -963], [-28.5, -959.3], [-49.5, -970.3], [-51.3, -968.3]],
    bed: [[-12, -968], [-8, -966], [-12, -954], [-10, -951.5], [-15.5, -967]], asphalt: [[-22, -970], [-20.3, -961], [-30, -949], [-21.7, -940]] }))
    for (const [x, z] of P) assert.equal(classAt(cover, x, z), KIND[k], `${k} at (${x}, ${z})`);
});

test('Madeleine: the square is level, the stair climbs 4 m in two flights, as wide as measured', () => {
  for (const [x, z, y] of [[-40, -960, 509.15], [-30, -970, 509.05], [-22, -962, 509.1], [-55, -965, 508.66]]) assert.ok(Math.abs(h(x, z) - y) < 0.2, `(${x}, ${z}): ${h(x, z).toFixed(2)}, measured ${y}`);
  const f = flight(164244499); assert.ok(f.half > 1.75 && f.half < 1.95, `half as wide: ${f.half}`); assert.equal(f.n.reduce((a, b) => a + b), 25);
  const q = {}; for (const [s, y] of [[1, 509.13], [7.8, 511.47], [12.6, 513.07]]) { f.at(s, 0, q); assert.ok(Math.abs(world.groundAt(q.x, q.z, y + 0.5).y - y) < 0.15, `${s} m along: ${world.groundAt(q.x, q.z, y + 0.5).y.toFixed(2)}, measured ${y}`); }
});

test('Madeleine: the walls run on without a gap, each with an even top', () => {
  assert.deepEqual(along(['madeleine-rand-n'], [[-20, -972], [-18.4, -966], [-17.3, -963.9]]), []);
  assert.deepEqual(along(['madeleine-rand-s'], [[-17.6, -958.6], [-23, -955], [-25, -952]]), []);
  assert.deepEqual(along(['madeleine-efeu'], [[-44, -954], [-39, -952.8], [-26, -950.7]]), []);
  assert.deepEqual(along(['madeleine-spielplatz'], [[-24.5, -950.9], [-17.5, -948.7], [-15.1, -947.3], [-13.6, -941], [-12.8, -936]]), []);
  assert.deepEqual(along(['madeleine-garten'], [[-44, -942.4], [-35.4, -942.9], [-30.1, -941.5], [-29.3, -933]]), []);
  for (const id of ['madeleine-rand-n', 'madeleine-rand-s', 'madeleine-efeu', 'madeleine-spielplatz', 'madeleine-garten']) for (const w of named(id)) for (let k = 1; k < w.pts.length; k++) {
    const [a, b] = [w.pts[k - 1], w.pts[k]], L = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(Math.abs(b.yt - a.yt) < 0.15 + 0.75 * L, `${id}: its top jumps ${(b.yt - a.yt).toFixed(2)} m at (${b.x.toFixed(1)}, ${b.z.toFixed(1)})`);
  }
  for (const w of named('madeleine-efeu')) for (const p of w.pts) assert.ok(p.yt > 511.4 && p.yt < 512, `the wall with the creeper: top ${p.yt.toFixed(2)}`);
});

test('Madeleine: one rides from the Riponne up to the square and on to the Rue Pierre-Viret, and back', () => {
  there([[-60, -990.4], [-50.6, -986.4], [-45, -983.8], [-34, -979]].slice(1));
  there([[-36, -964], [-34, -972], [-30, -974.5]]);
  there([[-34, -966], [-22.5, -969.5], [-20.6, -962.2], [-12, -959.7], [-4.5, -957.6]]);
});

test('Madeleine: nobody rides through a hedge, a wall or the statue', () => {
  for (const [from, to, what] of [[[-38, -958], [-37.5, -950], 'hedge and wall to the playground'], [[-41, -972], [-38.6, -978.5], 'hedge along the palace'], [[-55, -968.3], [-44, -968.3], 'statue'], [[-22, -960], [-19, -953], 'stone edge and hedge, south'], [[-24, -969], [-14, -971], 'stone edge and hedge, north']]) {
    const L = Math.hypot(to[0] - from[0], to[1] - from[1]), st = createBikeState({ x: from[0], z: from[1], heading: Math.atan2(to[0] - from[0], -(to[1] - from[1])) }, world); let far = 0;
    for (let t = 0; t < 8; t += STEP) { stepBike(st, { throttle: 1 }, STEP, world); if (off(from, to, [st.x, st.z]) < 0.4) far = Math.max(far, ((st.x - from[0]) * (to[0] - from[0]) + (st.z - from[1]) * (to[1] - from[1])) / L); }
    assert.ok(far < L - 0.8, `${what}: ${far.toFixed(1)} of ${L.toFixed(1)} m`);
  }
});

const A = [129.3, -1152.5], U = [-0.3023895, 0.9531844], N = [0.9531844, 0.3023895], at = (s, o) => [A[0] + U[0] * s + N[0] * o, A[1] + U[1] * s + N[1] * o];    // s along the stair to the south, o downhill
test('Château: the great stair is 14 m wide, 14 and 13 steps with a landing between them', () => {
  const f = flight(45269833); assert.ok(f.half > 7 && f.half < 7.4, `half as wide: ${f.half}`); assert.deepEqual(f.n.filter(Boolean), [14, 13]);
  for (const s of [1.2, 4, 7.5, 11, 13.8]) for (const [o, y] of [[-1.5, 541.3], [4.8, 539.28], [11.3, 537.2]]) { const g = world.groundAt(...at(s, o), y + 0.6).y; assert.ok(Math.abs(g - y) < 0.2, `(${s}, ${o}): ${g.toFixed(2)}, measured ${y}`); }
});

test('Château: grass and a level way on both sides of it, one parapet along the esplanade', () => {
  for (const [s, o] of [[-3, 1.7], [-8, 1.7], [18, 1.7], [22, 1.6]]) assert.equal(classAt(cover, ...at(s, o)), KIND.grass, `grass at (${s}, ${o})`);
  for (const [s, o] of [[-9, 4.6], [-3, 4.6], [18, 4.3], [22, 4.2]]) { assert.equal(classAt(cover, ...at(s, o)), KIND.paving, `way at (${s}, ${o})`); assert.ok(Math.abs(h(...at(s, o)) - 539.3) < 0.2, `way at (${s}, ${o}): ${h(...at(s, o)).toFixed(2)}`); }
  assert.deepEqual(along(['chateau-cour'], [[129.2, -1152.8], [130.8, -1158.4], [133.1, -1164]]), []); assert.deepEqual(along(['chateau-cour-s'], [[121.2, -1129.8], [122.6, -1133.7], [124.2, -1137.6]]), []);
  for (const w of [...named('chateau-cour'), ...named('chateau-cour-s')]) for (const p of w.pts) assert.ok(Math.abs(p.yt - 542.1) < 0.2, `parapet: ${p.yt.toFixed(2)} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
});

test('Château: one rides down the great stair and up again, and along the way over its landing', () => {
  there([at(4, -4), at(4, 3), at(4, 10), at(4, 13.5)]); there([at(11, -4), at(11, 3), at(11, 10), at(11, 13.5)]);
  there([at(-8, 4.6), at(0, 4.8), at(7, 4.8), at(15, 4.7), at(21, 4.2)]);
});
