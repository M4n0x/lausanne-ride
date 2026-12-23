// Retaining walls (Wave 9): data sane, never on a riding surface, colliders register.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseWalls } from '../src/world/walls/format.js';
import { buildWallArrays } from '../src/world/walls/index.js';
import { registerColliders } from '../src/world/walls/colliders.js';
import { Heightfield } from '../src/core/heightfield.js';
import { measureTeeth, loadScene, places } from '../tools/wall-teeth.mjs';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))));
const walls = parseWalls(json);

test('walls: data parses, heights sane, small', () => {
  assert.ok(walls.length > 500, `${walls.length} walls`);
  assert.ok(fs.statSync(data('walls/walls.json.gz')).size < 150_000);
  for (const w of walls) for (const p of w.pts) {
    assert.ok(p.yt > p.yb + 0.5 && p.yt - p.yb < 14.6, `wall height ${p.yt - p.yb}`);
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-6);
  }
});

test('walls: no wall point on a rideable way surface', () => {
  // (an area's outline is no path: a wall may stand at the edge of a square)
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways
    .filter((w) => !w.bridge && !w.tunnel && !w.ys && !w.area && !['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind));
  const segs = [];
  for (const r of ways) for (let k = 0; k + 3 < r.pts.length; k += 2) segs.push([...r.pts.slice(k, k + 4), Math.max(r.width || 2, 1.2) / 2 - 0.1, r.id]);
  const decks = JSON.parse(fs.readFileSync(data('roads/bridges.json'))).decks.flatMap((d) => d.pts.slice(1).map((q, k) => [d.pts[k], q]));
  const dist = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
    return [Math.hypot(x - ax - t * dx, z - az - t * dz), t];
  };
  // the end of a bridge: the wall stands under the deck, the way goes on above it
  const underDeck = (p) => decks.some(([a, b]) => { const [d, t] = dist(p.x, p.z, a[0], a[1], b[0], b[1]); return d < (a[3] ?? 6) / 2 + 1.2 && p.yt < a[2] + (b[2] - a[2]) * t - 0.4; });
  const bad = [];
  walls.forEach((w, n) => {
    if (w.kind === 'portal' || w.kind === 'barrel') return;
    // a wall on a step of the ground, squeezed between two ways, may take up to 0.5 m of each (build.py CLIFF_PINCH)
    const less = w.id === 'cliff' ? 0.5 : 0;
    for (const p of w.pts) {
      for (const [ax, az, bx, bz, hw, id] of segs) {
        if (Math.abs(p.x - ax) + Math.abs(p.z - az) > Math.abs(bx - ax) + Math.abs(bz - az) + 12) continue;
        if (dist(p.x, p.z, ax, az, bx, bz)[0] < hw - less && !underDeck(p)) { bad.push(`${id} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
      }
    }
  });
  assert.equal(bad.length, 0, `${bad.length} wall points on a riding surface: ${bad.slice(0, 8).join('; ')}`);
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

test('no wall stands where a metro train passes in the open (w14, Grancy and the m1)', () => {
  const metro = JSON.parse(fs.readFileSync(data('metro/metro.json'), 'utf8'));
  const segs = [];
  for (const l of metro.lines) for (const t of l.tracks) {
    for (let i = 0; i + 5 < t.pts.length; i += 3) segs.push([l.id, ...t.pts.slice(i, i + 6)]);
  }
  const hit = [];
  json.walls.forEach((w, n) => {
    let m = 0;
    for (let i = 0; i + 7 < w.p.length; i += 4) {
      const [ax, az, , , bx, bz] = w.p.slice(i, i + 8), L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(L));
      for (let j = 0; j < k; j++) {
        const f = (j + 0.5) / k, x = ax + (bx - ax) * f, z = az + (bz - az) * f;
        const base = w.p[i + 2] + (w.p[i + 6] - w.p[i + 2]) * f, top = w.p[i + 3] + (w.p[i + 7] - w.p[i + 3]) * f;
        for (const [, x0, z0, y0, x1, z1, y1] of segs) {
          const dx = x1 - x0, dz = z1 - z0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
          const y = y0 + (y1 - y0) * t;
          // half a train is 1.22 m wide; 0.3 m over the rail to its roof
          if (Math.hypot(x0 + dx * t - x, z0 + dz * t - z) < 1.3 && top > y + 0.3 && base < y + 3.6) { m += L / k; break; }
        }
      }
    }
    if (m > 1) hit.push(`${n} ${w.k} ${w.id ?? w.w}: ${m.toFixed(1)} m at (${w.p[0]}, ${w.p[1]})`);
  });
  assert.deepEqual(hit, []);
});

// w15: the ground used to stick out of the wall faces like teeth (12.8 % of the walls' length had ground more than
// 0.4 m above the foot within 2 m of the face, 5.9 % more than 1 m). The grid cells are cut along the faces now.
test('walls: the ground in front stays at the foot, up to the face (no saw teeth)', async () => {
  const scene = await loadScene(), hf = await Heightfield.load();
  const r = measureTeeth(hf, scene), worst = JSON.stringify(places(r.worst, 5));
  assert.ok(r.length > 20_000, `${r.length} m of wall measured`);
  assert.ok(r.teeth / r.length < 0.032, `${r.teeth.toFixed(0)} of ${r.length.toFixed(0)} m; worst ${worst}`);
  assert.ok(r.high / r.length < 0.016, `${r.high.toFixed(0)} m over 1 m; worst ${worst}`);
  // the wall above Place de l'Europe, the worst of them all
  assert.ok(!r.worst.some((p) => p.x > -307 && p.x < -268 && p.z > -842 && p.z < -792), worst);
});

test('walls: behind a wall the ground is at the top up to the face, a step apart from the foot', async () => {
  const hf = await Heightfield.load();
  // above Place de l'Europe, from (-268.3, -792.3) to (-306.1, -841.1), all along but its last metres
  const w = walls.find((q) => Math.hypot(q.pts[0].x + 268.3, q.pts[0].z + 792.3) < 0.5);
  let n = 0;
  for (let k = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = 0.5; s < L; s += 0.5) {
      const t = s / L, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, nx = -((b.z - a.z) / L) * w.side, nz = ((b.x - a.x) / L) * w.side;
      if (Math.hypot(x + 268.3, z + 792.3) < 3 || Math.hypot(x + 306.1, z + 841.1) < 12) continue;
      const step = hf.getHeight(x - nx * 0.15, z - nz * 0.15) - hf.getHeight(x + nx * 0.15, z + nz * 0.15);
      const want = (a.yt + (b.yt - a.yt) * t - 1) - (a.yb + (b.yb - a.yb) * t + 0.4); // the wall's own top (− parapet) and foot
      assert.ok(step > want - 0.5, `step of ${step.toFixed(2)} m at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      n++;
    }
  }
  assert.ok(n > 60, `${n} samples`);
});
