// Minimap projection, label avoidance around stations, tooltip placement, and dock hit testing.
import test from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { CONFIG } from '../src/core/config.js';
import { foot } from '../src/world/landmarks/spot.js';
import { mapTransform, placeLabels, tipPosition, pickDock } from '../src/ui/map-layout.js';

const RECT = { x0: CONFIG.bounds.xMin, z0: CONFIG.bounds.zMin, x1: CONFIG.bounds.xMax, z1: CONFIG.bounds.zMax };

test('mapTransform: large fits the whole rect, small centres on the rider', () => {
  const lg = mapTransform(RECT, 500, 600, true, { x: 100, z: 200 });
  assert.equal(lg.mpp, 5);
  assert.equal(lg.sx(0), 250);
  assert.equal(lg.sz(0), 300);
  assert.equal(lg.sx(-1250), 0);
  assert.equal(lg.sz(1500), 600);

  const sm = mapTransform(RECT, 200, 200, false, { x: -392, z: 807 });
  assert.equal(sm.mpp, 3);
  assert.equal(sm.sx(-392), 100);
  assert.equal(sm.sz(807), 100);
});

test('placeLabels: no real landmark label covers any real bike station square on the large map', async () => {
  const { docks } = await assets.loadJSON('docks/docks.json');
  const { landmarks } = await assets.loadJSON('landmarks/landmarks.json');
  for (const [cw, ch] of [[483, 580], [437, 524], [640, 768]]) {
    const { sx, sz } = mapTransform(RECT, cw, ch, true);
    const dockBoxes = docks.map((d) => {
      const x = sx(d.x), y = sz(d.z), r = 7;
      return { id: d.id, x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    });
    const labels = landmarks.map((lm) => {
      const at = foot(lm);
      const text = String(lm.name).replace(/^Cathédrale de Lausanne$/, 'Cathédrale').replace(/^Gare de Lausanne$/, 'Gare');
      return { x: sx(at.x), y: sz(at.z), text, w: text.length * 5.8 + 6, done: false };
    });
    const placed = placeLabels(labels, dockBoxes, cw, ch, { top: 32, bottom: 30 });
    assert.ok(placed.length >= 14, `${cw}x${ch}: kept most landmark labels (${placed.length}/${labels.length})`);
    for (const p of placed) {
      assert.ok(p.x0 >= 2 && p.x1 <= cw - 2 && p.y0 >= 32 && p.y1 <= ch - 30, `in bounds: ${p.text}`);
      for (const b of dockBoxes) {
        const hit = p.x0 < b.x1 && p.x1 > b.x0 && p.y0 < b.y1 && p.y1 > b.y0;
        assert.ok(!hit, `${cw}x${ch}: label "${p.text}" covers station "${b.id}"`);
      }
    }
  }
});

test('tipPosition: above the marker by default, flips below near the top bar, clamps horizontally', () => {
  const mid = tipPosition(240, 300, 140, 44, 480, 580);
  assert.ok(mid.y + 44 < 300, 'above the marker');
  assert.equal(mid.x, 170);

  const top = tipPosition(290, 40, 140, 44, 480, 580, { top: 34 });
  assert.ok(top.y > 40, 'flips below when near the top bar');

  const left = tipPosition(20, 300, 140, 44, 480, 580);
  assert.equal(left.x, 8, 'clamped to left margin');

  const right = tipPosition(470, 300, 140, 44, 480, 580);
  assert.equal(right.x, 480 - 140 - 8, 'clamped to right margin');
});

test('pickDock: picks the nearest station within radius and prefers discovered when nearly tied', () => {
  const docks = [
    { id: 'a', x: 0, z: 0, visited: false },
    { id: 'b', x: 100, z: 0, visited: true },
    { id: 'c', x: 105, z: 0, visited: false },
  ];
  const sx = (x) => x, sz = (z) => z;
  assert.equal(pickDock(docks, 5, 4, sx, sz, 16)?.id, 'a');
  assert.equal(pickDock(docks, 50, 50, sx, sz, 16), null);
  assert.equal(pickDock(docks, 103, 0, sx, sz, 16)?.id, 'b', 'discovered wins near-tie');
});
