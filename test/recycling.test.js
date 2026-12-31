// Recycling points (w28). The map has one point for each and the game drew the same pair of bins at all of them; the aerial photo of 2023 and the laser survey of 2025 show slim steel columns
// or domes over buried containers, blue chests for clothes, turquoise ones for tins, rows of wheeled bins. Models: src/world/props/street-models.js; places: pipeline/props/places.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { PARK } from '../src/world/props/parks.js';
import { buildModel } from '../src/world/props/geometry.js';

const d = parseProps(await assets.loadJSON(PROPS_FILE)), near = (L, x, z, r) => L.filter((p) => Math.hypot(p.x - x, p.z - z) < r);
// middle of what the laser met between 0.45 and 2.6 m over the ground
const SEEN = {
  wastePost: [[-1083.12, -292.8], [-1083.3, -291.15], [-1083.58, -289.54], [-799.68, -137.36], [-795, -139.01], [-541.57, -1237.61], [236.9, 871.65]],
  wasteBell: [[995.07, 284.07], [996.85, 284.79], [998.4, 285.72], [999.83, 286.74], [1001.7, 287.46], [743.65, 514.47], [743.3, 516.57], [742.8, 518.68], [742.5, 521.19], [1044.88, 554.75], [1042.35, 556.86], [1040.86, 558.19], [1039.3, 559.72]],
};
for (const [kind, L] of Object.entries(SEEN)) test(`${kind}: one wherever the laser met one`, () => { for (const [x, z] of L) assert.equal(near(d.park, x, z, 0.35).filter((p) => p.kind === kind).length, 1, `none at ${x}, ${z}`); });

test('the pair of old bins is gone wherever the containers themselves are known', () => {
  const own = d.park.filter((p) => /^(waste|clothesBin|tinBin|wheelBin)/.test(p.kind)); assert.ok(own.length > 45, `${own.length} containers`);
  for (const p of d.recycling) assert.equal(near(own, p.x, p.z, 6).length, 0, `old bins beside them at ${p.x}, ${p.z}`); assert.ok(d.recycling.length >= 8, 'where nothing better is known the pair stays');
});

test('as high as measured: columns 0.9 m, domes 1.3 m', () => {
  for (const [kind, y] of [['wastePost', 0.88], ['wasteBell', 1.28]]) { const g = buildModel(kind, true); g.computeBoundingBox(); assert.ok(Math.abs(g.boundingBox.max.y - y) < 0.06, `${kind}: ${g.boundingBox.max.y.toFixed(2)}`); assert.ok(PARK[kind].c.length && PARK[kind].c[0].at(-1) > 0.8, `${kind}: nothing to run into`); }
});
