// Contract tests for the shared core. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/config.js';
import { wgs84ToLv95, lv95ToWgs84, lv95ToLocal, localToLv95, chunkOf, chunkBounds, headingToDir, dirToHeading } from '../src/core/geo.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';

test('geo: matches pyproj (EPSG:4326->2056) within 1.5 m, round trips', () => {
  // references computed with pyproj
  for (const [lat, lon, e, n] of [[46.5225, 6.6356, 2538380.88, 1152671.79], [46.5066, 6.6277, 2537756.42, 1150910.6]]) {
    const p = wgs84ToLv95(lat, lon);
    assert.ok(Math.abs(p.e - e) < 1.5 && Math.abs(p.n - n) < 1.5, JSON.stringify({ p, e, n }));
  }
  const w = lv95ToWgs84(2538250, 1151750);
  const back = wgs84ToLv95(w.lat, w.lon);
  assert.ok(Math.abs(back.e - 2538250) < 1.5 && Math.abs(back.n - 1151750) < 1.5);
  const l = lv95ToLocal(2538381, 1152705);
  assert.deepEqual(localToLv95(l.x, l.z), { e: 2538381, n: 1152705 });
  assert.ok(l.z < 0, 'north is -z');
});

test('geo: chunks and headings', () => {
  assert.deepEqual(chunkOf(CONFIG.bounds.xMin + 1, CONFIG.bounds.zMin + 1), { cx: 0, cz: 0 });
  assert.deepEqual(chunkBounds(9, 11), { x0: 1000, z0: 1250, x1: 1250, z1: 1500 });
  const n = headingToDir(0);
  assert.ok(Math.abs(n.x) < 1e-9 && Math.abs(n.z + 1) < 1e-9, 'heading 0 = north = -z');
  const e = headingToDir(Math.PI / 2);
  assert.ok(Math.abs(e.x - 1) < 1e-9, 'heading pi/2 = east = +x');
  assert.ok(Math.abs(dirToHeading(1, 0) - Math.PI / 2) < 1e-9);
});

test('heightfield: real data, lake level, triangle interpolation', async () => {
  const hf = await Heightfield.load();
  assert.equal(hf.cols, 1250);
  assert.equal(hf.rows, 1500);
  assert.ok(Math.abs(hf.getHeight(0, 1450) - CONFIG.lakeLevel) < 0.03, 'south edge is lake');
  assert.ok(hf.isLake(0, 1450));
  const cat = hf.getHeight(CONFIG.places.cathedral.x, CONFIG.places.cathedral.z);
  assert.ok(cat > 500 && cat < 560, `cathedral hill ${cat}`);
  // exact at vertices
  const i = 400, j = 700;
  const x = hf.x0 + i * hf.res, z = hf.z0 + j * hf.res;
  assert.ok(Math.abs(hf.getHeight(x, z) - hf.heightAt(i, j)) < 1e-4);
  // NE-SW diagonal: midpoint of the cell's diagonal = average of B (i+1,j) and C (i,j+1)
  const mid = hf.getHeight(x + hf.res / 2, z + hf.res / 2);
  assert.ok(Math.abs(mid - (hf.heightAt(i + 1, j) + hf.heightAt(i, j + 1)) / 2) < 1e-3);
});

function flatWorld(h = 400) {
  const hf = { getHeight: () => h, lakeLevel: 372.13 };
  return new CollisionWorld(hf);
}

test('collision: walls push circles out and respect vertical extent', () => {
  const w = flatWorld();
  w.addWall(0, -10, 0, 10, { yMin: 400, yMax: 410, kind: 'building' });
  const r = w.collide(0.2, 0, 0.5, 400);
  assert.ok(r.hit && r.x >= 0.5 - 1e-6 && r.kind === 'building', JSON.stringify(r));
  const above = w.collide(0.2, 0, 0.5, 411); // riding above the wall top
  assert.equal(above.hit, false);
});

test('collision: polygon footprint + insideSolid + raycast', () => {
  const w = flatWorld();
  w.addPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], { yMin: 400, yMax: 420, id: 'b1' });
  assert.equal(w.insideSolid(5, 5)?.id, 'b1');
  assert.equal(w.insideSolid(15, 5), null);
  const hit = w.raycast(-20, 5, 1, 0, 100, 400);
  assert.ok(hit && Math.abs(hit.dist - 20) < 1e-6 && hit.nx < 0, JSON.stringify(hit));
});

test('collision: deck surfaces (bridge) vs terrain underneath', () => {
  const w = flatWorld(400);
  w.addDeck([{ x: 0, z: 0, y: 410 }, { x: 100, z: 0, y: 420 }], 8, { railings: true, id: 'pont' });
  const onTop = w.groundAt(50, 0, 415);
  assert.equal(onTop.kind, 'deck');
  assert.ok(Math.abs(onTop.y - 415) < 1e-6);
  const below = w.groundAt(50, 0, 400); // riding under the bridge
  assert.equal(below.kind, 'terrain');
  assert.equal(below.y, 400);
  const top = w.groundAt(50, 0, Infinity);
  assert.equal(top.kind, 'deck');
  // railing blocks sideways exit only at deck height
  assert.ok(w.collide(50, 3.8, 0.5, 415).hit, 'railing at deck height');
  assert.equal(w.collide(50, 3.8, 0.5, 400).hit, false, 'no railing under the bridge');
});

test('collision: water below lake level', () => {
  const w = flatWorld(372.0);
  assert.equal(w.groundAt(0, 0).kind, 'water');
});
