// Street marks corrected after street photos of autumn 2024 (w19): the aerial photo of summer 2023 was older, or trees hid the paint. Places from Avenue de Rumine to Avenue du Léman.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';

const marks = JSON.parse(new TextDecoder().decode(await assets.loadBinary('roads/markings.json.gz')));
const survey = JSON.parse(await readFile(new URL('../pipeline/roads/street_survey.json', import.meta.url), 'utf8'));
const [WHITE, YELLOW, BLUE] = [0, 1, 2], NEAR = 0.3;
const signs = marks.glyphs.map(([type, x, z, dx, dz, length, , colour]) => ({ type, colour, dx, dz, x: x + dx * length / 2, z: z + dz * length / 2 }));
/** signs of a kind whose middle lies within r of a place; with a direction: read by who rides that way */
const at = (type, x, z, r = NEAR, d = null) => signs.filter((g) => g.type === type && Math.hypot(g.x - x, g.z - z) <= r && (!d || g.dx * d[0] + g.dz * d[1] > 0.95));
/** lines of a colour within NEAR of a place: [width, dash, gap] */
const lines = (colour, x, z, r = NEAR) => marks.lines.filter(([c, , , , , ...p]) => {
  if (c !== colour) return false;
  for (let i = 2; i < p.length; i += 2) {
    const ux = p[i] - p[i - 2], uz = p[i + 1] - p[i - 1], L2 = ux * ux + uz * uz || 1, f = Math.min(1, Math.max(0, ((x - p[i - 2]) * ux + (z - p[i - 1]) * uz) / L2));
    if (Math.hypot(p[i - 2] + ux * f - x, p[i - 1] + uz * f - z) <= r) return true;
  }
  return false;
}).map((l) => l.slice(1, 4));

test('Avenue de Rumine has the bus lane of 2024 before the lights at the Rue Belle-Fontaine', () => {
  const to = [-0.86, -0.51];
  assert.equal(at('BUS', 509.3, -292.86, NEAR, to).length, 1, 'BUS');
  assert.equal(at('arrowS', 507.03, -294.15, NEAR, to).filter((g) => g.colour === YELLOW).length, 1, 'arrow after BUS');
  for (const [x, z] of [[504.07, -294.25], [498.92, -297.33]]) assert.ok(lines(YELLOW, x, z).some(([w, dash, gap]) => w === 0.2 && dash === 4 && gap === 2), `broken bus line at ${x}, ${z}`);
  const start = survey.starts.find(([, x, z]) => Math.hypot(x - 518.18, z + 285.84) < 1.5);
  assert.ok(start, 'three stripes where it begins');
  assert.ok(lines(WHITE, 485.99, -304.94).some(([, dash]) => !dash), 'where it ends a solid white line goes on');
  assert.equal(at('arrowSL', 464.93, -315.68, NEAR, to).length, 1, 'the left lane may go straight on too');
});

test('what the photos of 2024 show as bare asphalt is gone', () => {
  assert.equal(at('arrowSR', 520.56, -286.18, 2).length, 0, 'the lane arrow under the start of the new bus lane');
  assert.equal(lines(YELLOW, 367.33, -377.78, 0.5).length, 0, 'stripes in the middle of the bus lane at the foot of the avenue');
  assert.equal(at('arrowR', 446.57, -361.99, 2).length, 0, 'the lane for turning right in the Rue Belle-Fontaine');
  assert.equal(lines(WHITE, 448.63, -361.02, 0.4).length, 0, 'and the line beside it');
});

test('twenty more places hold their mark: kind, direction, within 0.3 m', () => {
  for (const [where, type, x, z, dx, dz] of [
    ['Rue Belle-Fontaine, one lane for both', 'arrowSR', 447.53, -357.98, -0.47, 0.88], ['Rue Belle-Fontaine, new cycle lane', 'bike', 448.89, -367.1, -0.47, 0.88],
    ['Avenue du Théâtre', 'TAXI', 187.35, -479.83, -0.87, -0.5], ['Avenue du Théâtre', 'arrowS', 97.5, -528.01, -0.87, -0.5],
    ['Avenue Benjamin-Constant', 'arrowS', 90.01, -563.93, -0.98, -0.2], ['Avenue Benjamin-Constant', 'TAXI', 95.96, -566, -0.98, -0.2],
    ['Avenue du Léman', 'bike', 853.33, -216.71, -0.85, -0.53], ['Avenue du Léman', 'arrowSR', 1164.45, -145.88, 0.91, 0.42],
    ['Avenue Montagibert', '30', 739.72, -1084.06, -0.92, -0.39], ['Avenue de la Dôle', '30', 847.41, -908.07, -0.19, -0.98],
    ['Avenue de Florimont', '30', 445.74, -62.04, 0.77, 0.64], ['Chemin de Montmeillan', '30', 321.92, -1387.45, 0.82, -0.58]]) assert.equal(at(type, x, z, NEAR, [dx, dz]).length, 1, `${where}: ${type} at ${x}, ${z}`);
  for (const [where, x, z, dx, dz] of [['Avenue Montagibert, east end', 1095.52, -959.21, -0.66, -0.75], ['Avenue de la Dôle, south end', 869.92, -796.12, -0.2, -0.98]]) {
    for (const [type, along] of [['30', -1.05], ['ZONE', 1]]) assert.equal(at(type, x + dx * along, z + dz * along, NEAR, [dx, dz]).length, 1, `${where}: ${type}`);
  }
  assert.ok(lines(YELLOW, 446.38, -360.51).some(([, dash, gap]) => dash === 3 && gap === 3), 'Rue Belle-Fontaine: broken yellow line of the cycle lane');
  for (const [where, colour, x, z] of [['Avenue Montagibert, blue in 2023', WHITE, 783.74, -1067.78], ['Avenue de Beaumont, blue in 2023', WHITE, 859.58, -1378.28], ['Avenue de la Dôle, blue in 2023', WHITE, 859.42, -838.79],
    ['Avenue du Léman', BLUE, 764.7, -315.58], ['Avenue de Florimont', BLUE, 538.86, -16.93]]) {
    assert.ok(lines(colour, x, z).length, `${where}: bays at ${x}, ${z}`);
    if (colour === WHITE) assert.equal(lines(BLUE, x, z, 1).length, 0, `${where}: still blue`);
  }
});
