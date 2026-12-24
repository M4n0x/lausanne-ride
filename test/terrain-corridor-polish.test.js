// Surface polish of the conditioned heightfield (pipeline/terrain/surface_polish.py, Wave 4c). Run: npm test
// - the Terrasse de la Cathédrale is a level platform up to its retaining wall
// - the Escaliers du Marché run on one continuous, monotone ramp (no crumpled steps)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Heightfield } from '../src/core/heightfield.js';
import { loadJSON } from '../src/core/assets.js';

const hf = await Heightfield.load();
const roads = await loadJSON('roads/roads.json');
const h = (x, z) => hf.getHeight(x, z);

test('polish: the cathedral terrace is a level platform at its real height', () => {
  // the shot spot of the visual QA (was a 42 % grass bank) and a grid over the esplanade
  const ref = h(55, -900);
  assert.ok(ref > 525 && ref < 526.5, `terrace level ${ref.toFixed(2)}`);
  for (let x = 47; x <= 60; x += 1) {
    for (let z = -905; z <= -892; z += 1) {
      assert.ok(Math.abs(h(x, z) - ref) < 0.6, `terrace (${x}, ${z}) at ${h(x, z).toFixed(2)} vs ${ref.toFixed(2)}`);
    }
  }
  assert.ok(Math.abs(h(49, -892) - ref) < 0.3, 'QA spot (49, -892) on the platform');
});

test('polish: Escaliers du Marché climb smoothly on either side of the passage under Rue Pierre-Viret', async () => {
  // the OSM chain (steps 23395578 … 1493604434), the 2 m hairpin landing at (33..35, -925..-928) cut short
  const by = new Map(roads.ways.map((w) => [w.id, w]));
  for (const id of [23395578, 1494277834, 5119059, 302056840, 302056842, 1493604434]) assert.ok(by.get(id), `way ${id}`);
  const lower = [[-8, -876], [-8, -882], [-6, -885], [-2, -890], [0, -892], [9, -900], [13, -903], [18, -905]];
  const upper = [[26.1, -915.4], [29, -921], [32, -921], [35, -925], [35, -928], [38, -931], [42, -933], [45, -934]];
  let n = 0;
  for (const P of [lower, upper]) {
    let prev = null, maxGrade = 0, maxKink = 0, prevGrade = null;
    for (let k = 0; k + 1 < P.length; k++) {
      const [ax, az] = P[k], [bx, bz] = P[k + 1];
      const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let i = k ? 1 : 0; i <= m; i++) {
        const x = ax + ((bx - ax) * i) / m, z = az + ((bz - az) * i) / m, y = h(x, z);
        if (prev) {
          const d = Math.hypot(x - prev[0], z - prev[1]);
          const g = (y - prev[2]) / d;
          assert.ok(g > -0.1, `ramp goes down ${g.toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
          maxGrade = Math.max(maxGrade, g);
          if (prevGrade !== null) maxKink = Math.max(maxKink, Math.abs(g - prevGrade));
          prevGrade = g;
          n++;
        }
        prev = [x, z, y];
      }
    }
    assert.ok(maxGrade < 0.8, `max grade ${maxGrade.toFixed(2)}`);
    assert.ok(maxKink < 0.6, `grade changes by ${maxKink.toFixed(2)} between 1 m samples (crumpled)`); // from the stairs onto the level hairpin landing: 0.5
  }
  assert.ok(n > 50, `samples ${n}`);
});

test('polish: the Escaliers du Marché go under Rue Pierre-Viret, which stays level over them', async () => {
  // laser points of 2025: the landing at the street's wall 509.05 m, the street 512.9-513.1 m, the foot of the open stair 510.35 m
  const near = (y, want, what) => assert.ok(Math.abs(y - want) < 0.25, `${what} at ${y.toFixed(2)} m, not ${want}`);
  near(h(17.5, -904.9), 509.03, 'landing');
  near(h(26.4, -915.9), 510.6, 'foot of the open stair');
  for (const [x, z] of [[21.5, -912], [22.5, -908], [23.3, -905.6], [24.5, -901]]) near(h(x, z), 512.95, `street (${x}, ${z})`);
  const { parseWalls, WALLS_FILE } = await import('../src/world/walls/format.js');
  const tun = parseWalls(await loadJSON(WALLS_FILE)).find((w) => w.id === 'barrel-5119059');
  assert.ok(tun, 'the passage is an open tunnel');
  near(tun.pts[0].yb, 509.15, 'its floor, west'); near(tun.pts.at(-1).yb, 510.4, 'its floor, east');
  assert.ok(tun.open[1] >= 2.1, `headroom ${tun.open[1]} m`);
});
