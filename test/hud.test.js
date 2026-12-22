// HUD pure helpers: formatting + street-name index (src/ui/format.js, src/ui/street-index.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { CONFIG } from '../src/core/config.js';
import { speedKmh, gradeFromPitch, formatGrade, formatAltitude, compassFromHeading, formatDistance, progressLabel } from '../src/ui/format.js';
import { buildStreetIndex, createStreetTracker } from '../src/ui/street-index.js';

test('speed: km/h, absolute, NaN-safe', () => {
  assert.equal(speedKmh(10), 36);
  assert.equal(speedKmh(-2), 7);
  assert.equal(speedKmh(NaN), 0);
});

test('grade: pitch → percent, sign, typographic minus, no −0', () => {
  assert.equal(Math.round(gradeFromPitch(Math.atan(0.08))), 8);
  assert.equal(Math.round(gradeFromPitch(-Math.atan(0.12))), -12);
  assert.equal(gradeFromPitch(1.5), 99);
  assert.equal(gradeFromPitch(NaN), 0);
  assert.deepEqual(formatGrade(7.6), { text: '+8\u2009%', sign: 1, value: 8 });
  assert.deepEqual(formatGrade(-3.2), { text: '\u22123\u2009%', sign: -1, value: -3 });
  assert.equal(formatGrade(-0.4).text, '0\u2009%');
  assert.equal(formatGrade(-0.4).sign, 0);
  assert.equal(formatGrade(undefined).text, '0\u2009%');
});

test('altitude / distance / compass', () => {
  assert.equal(formatAltitude(527.6), '528\u2009m');
  assert.equal(formatAltitude(NaN), '—');
  assert.equal(formatDistance(83), '80\u2009m');
  assert.equal(formatDistance(1234), '1.2\u2009km');
  assert.deepEqual(compassFromHeading(0), { deg: 0, cardinal: 'N' });
  assert.deepEqual(compassFromHeading(Math.PI / 2), { deg: 90, cardinal: 'E' });
  assert.deepEqual(compassFromHeading(-Math.PI / 4), { deg: 315, cardinal: 'NW' });
  assert.equal(compassFromHeading(2 * Math.PI - 0.001).deg, 0);
  assert.equal(compassFromHeading(Math.PI * 1.25).cardinal, 'SW');
  assert.equal(progressLabel('layer:roads'), 'Streets and bridges');
  assert.equal(progressLabel('foo'), 'Foo');
});

test('street index: synthetic ways, radius, tunnels, bridges, squares', () => {
  const roads = { ways: [
    { name: 'Rue A', kind: 'residential', pts: [0, 0, 100, 0] },
    { name: 'Rue B', kind: 'residential', pts: [50, -50, 50, 50] },
    { name: null, kind: 'footway', pts: [0, 5, 100, 5] },
    { name: 'Tunnel', kind: 'primary', tunnel: true, pts: [0, 2, 100, 2] },
    { name: 'Pont', kind: 'primary', bridge: true, pts: [0, 30, 100, 30], ys: [520, 520] },
    { name: 'Place C', kind: 'pedestrian', area: true, pts: [200, 0, 260, 0, 260, 60, 200, 60, 200, 0] },
    { name: 'Lift', kind: 'elevator', pts: [10, 1, 11, 1] },
  ] };
  const idx = buildStreetIndex(roads, { cell: 16 });
  assert.equal(idx.nearest(20, 3)?.name, 'Rue A');
  assert.equal(Math.round(idx.nearest(20, 3).dist), 3);
  assert.equal(idx.nearest(50, -20)?.name, 'Rue B');
  assert.equal(idx.nearest(20, -40, { radius: 15 }), null);
  assert.equal(idx.nearest(20, 28, { y: 520 })?.name, 'Pont');
  assert.equal(idx.nearest(20, 28, { y: 480 }), null, 'under the bridge: not on it');
  assert.equal(idx.nearest(230, 30)?.name, 'Place C', 'inside a named square');
  assert.equal(idx.nearest(230, 30).dist, 0);
  assert.ok(!idx.names.includes('Tunnel') && !idx.names.includes('Lift'));

  const tr = createStreetTracker(idx, { radius: 15, margin: 3 });
  assert.equal(tr.update(40, 1), 'Rue A');
  assert.equal(tr.update(48, 1.5), 'Rue A', 'near the junction: keep the current street');
  assert.equal(tr.update(50, -12), 'Rue B', 'clearly on the other street');
  assert.equal(tr.update(-60, -60), null);
  assert.equal(buildStreetIndex(null).nearest(0, 0), null);
});

test('street index: real roads.json, fast build + named places', async () => {
  let roads;
  try { roads = await assets.loadJSON('roads/roads.json'); } catch { return; } // data not baked: skip
  const t = performance.now();
  const idx = buildStreetIndex(roads);
  const ms = performance.now() - t;
  assert.ok(ms < 200, `build ${ms.toFixed(1)} ms`);
  assert.ok(idx.size > 1000);
  const p = CONFIG.places;
  assert.equal(idx.nearest(p.riponne.x, p.riponne.z)?.name, 'Place de la Riponne');
  assert.equal(idx.nearest(p.palud.x, p.palud.z)?.name, 'Place de la Palud');
  assert.equal(idx.nearest(p.escaliersMarche.x, p.escaliersMarche.z)?.name, 'Escaliers du Marché');
  const t2 = performance.now();
  for (let i = 0; i < 2000; i++) idx.nearest(-1000 + (i % 50) * 40, -1400 + Math.floor(i / 50) * 70);
  assert.ok(performance.now() - t2 < 200, 'queries are cheap');
});

test('place fallback: square, then landmark, then dock, within the radius', async () => {
  const { placeFallback } = await import('../src/ui/street-index.js');
  const idx = buildStreetIndex({ ways: [{ name: 'Place C', kind: 'pedestrian', area: true, pts: [200, 0, 260, 0, 260, 60, 200, 60, 200, 0] }] });
  const landmarks = [{ name: 'Tour', x: 0, z: 0 }];
  const docks = [{ name: 'Navigation', x: 500, z: 0 }];
  assert.equal(placeFallback(230, 90, { index: idx, landmarks, docks })?.name, 'Place C', '30 m from the square');
  assert.equal(placeFallback(230, 90, { index: idx }).kind, 'area');
  assert.equal(placeFallback(10, 20, { index: idx, landmarks, docks })?.label, 'Near Tour');
  assert.equal(placeFallback(520, 10, { index: idx, landmarks, docks })?.label, 'Near Navigation');
  assert.equal(placeFallback(400, 400, { index: idx, landmarks, docks }), null);
  assert.equal(placeFallback(0, 0, {}), null);
});

test('place label chain: way → square/landmark/dock → quarter, never empty in the map', async () => {
  const { placeLabel, quarterAt } = await import('../src/ui/street-index.js');
  let roads;
  try { roads = await assets.loadJSON('roads/roads.json'); } catch { return; }
  const index = buildStreetIndex(roads);
  const tracker = createStreetTracker(index, { radius: 25, keepRadius: 30 });
  let landmarks = [];
  try { landmarks = (await assets.loadJSON('landmarks/landmarks.json')).landmarks; } catch { /* optional */ }
  // QA spots that used to read "Off the street"
  for (const [x, z] of [[-440, 823], [60, -640], [60, -870], [900, -400], [1240, 1490], [-1240, -1490]]) {
    tracker.reset();
    const p = placeLabel(x, z, undefined, { tracker, index, landmarks });
    assert.ok(p.text && !/off the street/i.test(p.text), `${x},${z} → ${JSON.stringify(p)}`);
  }
  assert.equal(quarterAt(-500, 800), 'Ouchy');
  assert.equal(quarterAt(100, -1000), 'Cité');
});
