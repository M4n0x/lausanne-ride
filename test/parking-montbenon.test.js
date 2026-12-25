// The front of the car park Montbenon (w19, report 78, src/world/hero-palud/parking-montbenon.js): five storeys of windows after the laser and the city's photo, red letters where the
// aerial photo has them, the mouth of the car park open.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Builder, rgb } from '../src/world/hero-palud/geom.js';
import { buildParkingMontbenon, pmonFrame, PM } from '../src/world/hero-palud/parking-montbenon.js';

const F = pmonFrame(), list = (lod) => { const B = new Builder(); buildParkingMontbenon(B, { lod }); return Object.entries(B.parts).flatMap(([m, p]) => Array.from({ length: p.pos.length / 9 }, (_, i) => ({ m, v: [0, 3, 6].map((k) => F.inv([p.pos[9 * i + k], p.pos[9 * i + k + 1], p.pos[9 * i + k + 2]])), col: p.col.slice(9 * i, 9 * i + 3) }))); };
const T = list('near'), is = (t, hex) => rgb(hex).every((k, i) => Math.abs(k - t.col[i]) < 1e-6), span = (l, k) => [Math.min(...l.flatMap((t) => t.v.map((p) => p[k]))), Math.max(...l.flatMap((t) => t.v.map((p) => p[k])))];

test('Montbenon: ledges where the laser has them, 81 windows with dark panels on each of the five storeys', () => {
  assert.deepEqual(PM.ledges.map((y, i) => Math.abs(y - [468.1, 471.1, 474.05, 477.0, 479.95][i]) < 0.1), Array(5).fill(true));
  for (const y of PM.ledges) { const p = T.filter((t) => is(t, '#1c3440') && t.v.every((q) => q[1] > y && q[1] < y + 1)); assert.equal(p.length, 162); const [a, b] = span(p, 0); assert.ok(a < 0 && b > 129); }
});
test('Montbenon: the red letters stand 47 to 80 m from the west end on the roof edge, readable from the street', () => {
  const l = T.filter((t) => is(t, '#cf2027') && t.v.every((q) => q[1] > PM.roof)), [a, b] = span(l, 0), [y0, y1] = span(l, 1); assert.ok(l.length > 80 && Math.abs(a - 47.2) < 0.6 && Math.abs(b - 79.4) < 1.2 && y0 > 483 && y1 < 484.8, `${a} ${b} ${y0} ${y1}`);
  const left = l.filter((t) => t.v.every((q) => q[0] < 49.2)); assert.ok(Math.max(...left.flatMap((t) => t.v.map((q) => q[1]))) > 484.2);
});
test('Montbenon: nothing stands in the mouth of the car park, near or far', async () => {
  for (const lod of ['near', 'far']) assert.equal(list(lod).filter((t) => t.v.some((q) => q[1] < 467.1) && Math.max(...t.v.map((q) => q[0])) > PM.mouth[0] + 0.05 && Math.min(...t.v.map((q) => q[0])) < PM.mouth[1] - 0.05).length, 0);
  assert.equal((await assets.loadJSON('hero-palud/palud.json')).parkingMontbenon.blocks.length, 1);
});
test('Montbenon: no garage gate of the old blank wall is left on the front', () => {
  const g = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/gates.json', import.meta.url))).gates.filter(({ l }) => { const [u, , c] = F.inv([(l[0] + l[2]) / 2, 0, (l[1] + l[3]) / 2]); return u > 0 && u < PM.L && Math.abs(c) < 1.5; });
  assert.deepEqual(g, []);
});
