import test from 'node:test';
import assert from 'node:assert/strict';
import { createStations, PASS } from '../src/world/docks/logic.js';
import { stationList } from '../src/ui/stories.js';
import assets from '../src/core/assets.js';
import { dockLayout } from '../src/world/docks/layout.js';

const row = (id, x, z, y = 500) => ({ id, name: id.toUpperCase(), x, z, y, heading: 0, slots: 6 });
const three = () => [row('start', 0, 0), row('b', 0, -300), row('c', 400, 0)];

test('stations: the one at the start is known, the others once one rides past', () => {
  const docks = three(), saved = [], s = createStations(docks, { startId: 'start', save: (ids) => saved.push(ids) }), found = [];
  assert.deepEqual(docks.map((d) => d.visited), [true, false, false]);
  for (let z = 0; z > -600; z -= 0.2) { const d = s.pass({ x: 15, y: 500, z }); if (d) found.push([d.id, z]); } // along the street, not up to it
  assert.equal(found.length, 1, 'once, and nothing for the start'); assert.equal(found[0][0], 'b');
  assert.ok(found[0][1] < -270 && found[0][1] > -290, `on the way there: ${found[0][1]}`);
  assert.deepEqual(docks.map((d) => d.visited), [true, true, false]); assert.deepEqual(saved, [['start', 'b']]);
});

test('stations: not from far away, not from the bridge above, not without a rider', () => {
  const s = createStations(three(), { startId: 'start' });
  assert.equal(s.pass({ x: 40, y: 500, z: -300 }), null); assert.equal(s.pass({ x: 5, y: 512, z: -300 }), null); assert.equal(s.pass(undefined), null); assert.equal(s.pass({ x: NaN, y: 0, z: 0 }), null);
  assert.equal(s.pass({ x: 5, y: 502, z: -300 }).id, 'b');
});

test('stations: kept from the last time; what is no station any more is dropped', () => {
  const docks = three(); let saved; const s = createStations(docks, { startId: 'start', known: ['c', 'gone'], save: (ids) => { saved = ids; } });
  assert.deepEqual(docks.map((d) => d.visited), [true, false, true]); assert.equal(s.pass({ x: 400, y: 500, z: 3 }), null);
  s.pass({ x: 0, y: 500, z: -300 }); assert.deepEqual(saved, ['start', 'b', 'c']);
});

test('stations: the menu starts from the discovered ones only, each list nearest first', () => {
  const docks = three(); createStations(docks, { startId: 'start', known: ['c'] });
  const { found, open } = stationList(docks, { x: 300, z: 0 });
  assert.deepEqual(found.map((o) => [o.dock.id, o.distance, o.direction]), [['c', 100, 'E'], ['start', 300, 'W']]);
  assert.deepEqual(open.map((o) => o.dock.id), ['b']);
});

test('stations: a street, a square or a path passes each of the real ones', async () => {
  const { docks } = await assets.loadJSON('docks/docks.json'), { ways } = await assets.loadJSON('roads/roads.json');
  for (const d of docks) {
    const L = dockLayout(d); let best = Infinity;
    for (const w of ways) { if (w.bridge || w.tunnel || w.steps) continue; for (let i = 0; i + 3 < w.pts.length; i += 2) for (let k = 0; k <= 8; k++) best = Math.min(best, L.distance(w.pts[i] + (w.pts[i + 2] - w.pts[i]) * k / 8, w.pts[i + 1] + (w.pts[i + 3] - w.pts[i + 1]) * k / 8)); }
    assert.ok(best < PASS - 5, `${d.name}: ${best.toFixed(0)} m from the nearest way`);
  }
});
