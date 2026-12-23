// Retaining walls (Wave 9): data sane, never on a riding surface, colliders register.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseWalls } from '../src/world/walls/format.js';
import { buildWallArrays } from '../src/world/walls/index.js';
import { registerColliders } from '../src/world/walls/colliders.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))));
const walls = parseWalls(json);

test('walls: data parses, heights sane, small', () => {
  assert.ok(walls.length > 500, `${walls.length} walls`);
  assert.ok(fs.statSync(data('walls/walls.json.gz')).size < 150_000);
  for (const w of walls) for (const p of w.pts) {
    assert.ok(p.yt > p.yb + 0.5 && p.yt - p.yb < 12, `wall height ${p.yt - p.yb}`);
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-6);
  }
});

test('walls: no wall point on a rideable way surface', () => {
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways
    .filter((w) => !w.bridge && !w.tunnel && !w.ys && !['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind));
  let bad = 0;
  for (const w of walls) {
    if (w.kind === 'portal' || w.kind === 'barrel') continue;
    for (const p of w.pts) {
      for (const r of ways) {
        const hw = Math.max(r.width || 2, 1.2) / 2 - 0.1, q = r.pts;
        for (let k = 0; k + 3 < q.length; k += 2) {
          const ax = q[k], az = q[k + 1], dx = q[k + 2] - ax, dz = q[k + 3] - az, L2 = dx * dx + dz * dz || 1e-9;
          const t = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / L2));
          if (Math.hypot(p.x - ax - t * dx, p.z - az - t * dz) < hw) { bad++; k = q.length; }
        }
      }
    }
  }
  assert.equal(bad, 0, `${bad} wall points on a riding surface`);
});

test('walls: geometry builds, colliders register', async () => {
  const a = buildWallArrays(walls);
  assert.ok(a.index.length / 3 < 150_000 && !a.position.some(Number.isNaN));
  const segs = [];
  const world = { addWall: (...args) => segs.push(args) };
  const r = await registerColliders(world, { assets: { loadJSON: async () => json } });
  assert.equal(r.walls, segs.length);
  assert.ok(segs.length > 1000);
});
