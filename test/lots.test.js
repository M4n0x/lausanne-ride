// Car parks with their painted bays (w19, report 110): pipeline/roads/lots.json, lots.py. Reads public/data. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseParked } from '../src/world/traffic/format.js';
import { inRoom } from '../src/world/traffic/placement.js';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url));
const lots = JSON.parse(read('pipeline/roads/lots.json')), survey = JSON.parse(read('pipeline/roads/street_survey.json'));
const marks = JSON.parse(gunzipSync(read('public/data/roads/markings.json.gz'))), parked = JSON.parse(read('public/data/traffic/parked.json'));
const stalls = survey.stalls.flatMap((q) => Array.from({ length: (q.length - 4) / 3 }, (_, i) => [q[4 + 3 * i], q[5 + 3 * i]]));
const cars = Array.from({ length: parked.cars.length / 4 }, (_, i) => [parked.cars[4 * i] / 10, parked.cars[4 * i + 1] / 10]);
const EDGE = 1240;
/** Is (x, z) inside the parallelogram of a row? */
const within = (r) => { const [a, b] = [0, 1].map((k) => r.p1[k] - r.p0[k]), [c, d] = [0, 1].map((k) => r.q0[k] - r.p0[k]), D = a * d - b * c;
  return ([x, z]) => { const p = x - r.p0[0], q = z - r.p0[1], s = (p * d - q * c) / D, t = (a * q - b * p) / D; return s > 0 && s < 1 && t > 0 && t < 1; }; };
const rows = Object.entries(lots.rows).flatMap(([id, v]) => v.map((r) => ({ id, ...r }))).filter((r) => Math.min(r.p0[0], r.p1[0], r.q0[0]) > -EDGE && r.k !== 'moto');
const count = (list, id) => { const f = rows.filter((r) => r.id === id).map(within); return list.filter((q) => f.some((g) => g(q))).length; };

test('the park and ride of Ouchy has its 289 places, painted, with cars in the usual share', () => {
  const n = count(stalls, '24683929'), c = count(cars, '24683929');
  assert.ok(Math.abs(n - 289) <= 5, `${n} places`);
  assert.ok(c > 0.35 * n && c < 0.9 * n, `${c} cars on ${n} places`);
});

// (`empty` in lots.json: painted, but nowhere in them may a car of the game stand)
test('every car park read off the photo has its paint and its cars in the game', () => {
  const ends = marks.lines.map((l) => { const p = l.slice(5); return [(p[0] + p.at(-2)) / 2, (p[1] + p.at(-1)) / 2]; });
  assert.ok(ends.length > 5000, 'the format of the lines');
  for (const id of Object.keys(lots.rows)) {
    const own = rows.filter((r) => r.id === id), n = count(stalls, id);
    if (own.some((r) => r.share !== 0)) assert.ok(n >= 0.4 * own.reduce((a, r) => a + (r.share === undefined ? r.n : 0), 0) && n > 0, `${id}: ${n} places`);
    if (own.reduce((a, r) => a + r.n, 0) >= 7 && !(id in lots.empty)) assert.ok(count(cars, id) > 0, `${id}: no car at all`);
    if (own.some((r) => r.k === 'box')) assert.ok(count(ends, id) > Math.min(5, own.filter((r) => r.k === 'box').reduce((a, r) => a + r.n, 0) - 2), `${id}: ${count(ends, id)} lines`);
  }
});

// every car park on the map (pipeline/traffic/data/landcover.json), with what is measured, painted and parked in it
const { parking } = JSON.parse(read('pipeline/traffic/data/landcover.json'));
const inRing = (r, x, z) => { let s = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + ((z - r[i + 1]) / (r[j + 1] - r[i + 1])) * (r[j] - r[i])) s = !s; return s; };
const size = (r) => { let a = 0; for (let i = 0; i + 3 < r.length; i += 2) a += r[i] * r[i + 3] - r[i + 2] * r[i + 1]; return Math.abs(a) / 2; };
const middle = (r) => [0, 1].map((k) => r.filter((_, i) => i % 2 === k).slice(1).reduce((a, v, _, l) => a + v / l.length, 0));
const maps = parking.map((r) => ({ r, a: size(r), at: middle(r) })).filter((p) => p.a >= 30 && Math.abs(p.at[0]) < 1240 && Math.abs(p.at[1]) < 1490);
const near = (list, p) => Object.values(list).some(([x, z]) => Math.hypot(x - p.at[0], z - p.at[1]) < 25 && (inRing(p.r, x, z) || Math.hypot(x - p.at[0], z - p.at[1]) < 6));
const strokes = marks.lines.map((l) => [(l[5] + l.at(-2)) / 2, (l[6] + l.at(-1)) / 2]);

test('every car park of 100 m2 and more has its bays, or a reason why not, and cars', () => {
  const big = maps.filter((p) => p.a >= 100), bays = [], none = [];
  assert.ok(big.length > 80, `${big.length} car parks`);
  for (const p of big) {
    const has = (list) => list.some(([x, z]) => inRing(p.r, x, z)), name = `${Math.round(p.at[0])}, ${Math.round(p.at[1])} (${Math.round(p.a)} m2)`;
    if (!has(strokes) && !near(lots.bare, p)) bays.push(name);
    if (!has(cars) && !near(lots.empty, p)) none.push(name);
  }
  assert.deepEqual(bays, [], 'car parks without a bay');
  assert.deepEqual(none, [], 'car parks without a car');
});

test('no car of a painted bay stands outside it', () => {
  const list = parseParked(parked).filter((c) => c.bay);
  const all = survey.stalls.flatMap(([, , L, W, ...q]) => Array.from({ length: q.length / 3 }, (_, i) => ({ x: q[3 * i], z: q[3 * i + 1], L, W })));
  assert.ok(list.length > 1200, `${list.length} cars in bays`);
  for (const c of list) {
    const ok = all.some((room) => { if (Math.hypot(room.x - c.x, room.z - c.z) > 2.2) return false; const { a, b, A, B } = inRoom({ ...c, room }); return Math.abs(a) < A + 0.12 && Math.abs(b) < B + 0.12; });      // (parked.json is in dm)
    assert.ok(ok, `car at ${c.x}, ${c.z}`);
  }
});
