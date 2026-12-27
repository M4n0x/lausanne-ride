// Passage des Saugettes and its square under the station's wall (report 117, w19; aerial photo of 2023, laser of 2025): one surface from the wall of the railway to
// the houses, no kerb; the parked cars stand in a row along the fronts, not on the square; benches and young trees on the square.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProps } from '../src/world/props/format.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const way = json('public/data/roads/roads.json').ways.find((w) => w.id === 26367629), survey = json('pipeline/roads/street_survey.json');
/** m from the line people ride and drive on */
const gap = (x, z) => { let d = Infinity; for (let i = 0; i + 3 < way.pts.length; i += 2) { const [ax, az, bx, bz] = way.pts.slice(i, i + 4), dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };

test('no kerb between the wall and the houses, from the corner of the first house to the square', () => {
  const E = Array.from({ length: way.e.length / 5 }, (_, i) => way.e.slice(i * 5, i * 5 + 5)).filter((r) => r[0] >= 160);
  assert.ok(E.length > 30, `${E.length} sections`);
  assert.deepEqual(E.filter((r) => r[3] !== 0 || r[4] !== 0), [], 'a pavement or a verge behind a kerb');
});

test('the cars stand by the houses, one behind the other, and none on the square', () => {
  const row = survey.stalls.find((r) => r[0] === way.id), [, , length, width] = row, P = Array.from({ length: (row.length - 4) / 3 }, (_, i) => row.slice(4 + i * 3, 7 + i * 3));
  assert.ok(P.length >= 5);
  for (const [k, [x, z]] of P.entries()) {
    assert.ok(gap(x, z) > width / 2 + 0.3 && gap(x, z) < 8.5, `the one at (${x}, ${z}) stands ${gap(x, z).toFixed(1)} m from the line people drive on`);
    if (k) assert.ok(Math.hypot(x - P[k - 1][0], z - P[k - 1][1]) > length, 'two in one place');
  }
  const { cars } = json('public/data/traffic/parked.json'), on = [];
  for (let i = 0; i < cars.length; i += 4) { const x = cars[i] / 10, z = cars[i + 1] / 10; if (x > -313 && x < -292 && z > -226 && z < -204) on.push([x, z]); }
  assert.deepEqual(on, [], 'cars on the square');
});

test('the square has its benches and young trees', () => {
  const near = (p) => p.x > -318 && p.x < -288 && p.z > -228 && p.z < -196, benches = parseProps(json('public/data/props/props.json')).park.filter((p) => p.kind === 'seatWall' && near(p));
  assert.ok(benches.length >= 4, `${benches.length} long benches`);
  assert.ok(json('pipeline/trees/planted.json').filter(near).length >= 5, 'young trees');
});
