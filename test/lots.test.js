// Car parks with their painted bays (w19, report 110): pipeline/roads/lots.json, lots.py. Reads public/data. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';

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

// (44505405, behind the Avenue Marc-Dufour, lies on a slope steeper than any car of the game may stand on: painted, but empty)
test('every car park read off the photo has its paint and its cars in the game', () => {
  const ends = marks.lines.map((l) => { const p = l.slice(5); return [(p[0] + p.at(-2)) / 2, (p[1] + p.at(-1)) / 2]; });
  assert.ok(ends.length > 5000, 'the format of the lines');
  for (const id of Object.keys(lots.rows)) {
    const own = rows.filter((r) => r.id === id), n = count(stalls, id);
    if (own.some((r) => r.share !== 0)) assert.ok(n >= 0.4 * own.reduce((a, r) => a + (r.share === undefined ? r.n : 0), 0) && n > 0, `${id}: ${n} places`);
    if (id !== '44505405') assert.ok(count(cars, id) > 0, `${id}: no car at all`);
    if (own.some((r) => r.k === 'box')) assert.ok(count(ends, id) > 5, `${id}: ${count(ends, id)} lines`);
  }
});
