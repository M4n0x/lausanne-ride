import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { registerColliders } from '../src/world/props/colliders.js';

const data = parseProps(await assets.loadJSON(PROPS_FILE));
const roads = await assets.loadJSON('roads/roads.json');

test('props data: counts and bounds', () => {
  assert.ok(data.lamps.length > 500, `lamps ${data.lamps.length}`);
  assert.ok(data.benches.length > 500, `benches ${data.benches.length}`);
  assert.ok(data.fountains.length > 50, `fountains ${data.fountains.length}`);
  assert.ok(data.shelters.length > 20, `shelters ${data.shelters.length}`);
  assert.ok(data.walls.length > 100 && data.fences.length > 50);
  for (const p of [...data.lamps, ...data.benches, ...data.fountains, ...data.shelters]) {
    assert.ok(Math.abs(p.x) <= 1250 && Math.abs(p.z) <= 1500);
  }
});

const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
const crosses = (ax, az, bx, bz, cx, cz, dx, dz) => {
  const o = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  return o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) < 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) < 0;
};

test('no wall or fence piece enters a road or footway corridor', () => {
  const CELL = 20, grid = new Map();
  for (const w of roads.ways) {
    if (w.tunnel) continue;
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const s = [w.pts[i], w.pts[i + 1], w.pts[i + 2], w.pts[i + 3], w.width / 2, w.id];
      for (let x = Math.floor((Math.min(s[0], s[2]) - s[4]) / CELL); x <= Math.floor((Math.max(s[0], s[2]) + s[4]) / CELL); x++)
        for (let z = Math.floor((Math.min(s[1], s[3]) - s[4]) / CELL); z <= Math.floor((Math.max(s[1], s[3]) + s[4]) / CELL); z++) {
          const k = `${x},${z}`;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(s);
        }
    }
  }
  const bad = [];
  for (const strip of [...data.walls, ...data.fences]) {
    for (let i = 0; i < strip.pts.length - 1; i++) {
      const [ax, az] = strip.pts[i], [bx, bz] = strip.pts[i + 1];
      const near = new Set();
      for (let x = Math.floor(Math.min(ax, bx) / CELL); x <= Math.floor(Math.max(ax, bx) / CELL); x++)
        for (let z = Math.floor(Math.min(az, bz) / CELL); z <= Math.floor(Math.max(az, bz) / CELL); z++)
          for (const s of grid.get(`${x},${z}`) || []) near.add(s);
      for (const [cx, cz, dx, dz, half, id] of near) {
        const d = crosses(ax, az, bx, bz, cx, cz, dx, dz) ? 0 : Math.min(
          segDist(ax, az, cx, cz, dx, dz), segDist(bx, bz, cx, cz, dx, dz),
          segDist(cx, cz, ax, az, bx, bz), segDist(dx, dz, ax, az, bx, bz));
        if (d < half) bad.push({ ax, az, id, d, half });
      }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} intrusions, e.g. ${JSON.stringify(bad.slice(0, 3))}`);
});

test('1.5 m clear around every dock', async () => {
  const { dockLayout } = await import('../src/world/docks/layout.js');
  const { docks } = await assets.loadJSON('docks/docks.json');
  const pts = [...data.lamps, ...data.benches, ...data.fountains, ...data.shelters].map((p) => [p.x, p.z]);
  for (const s of [...data.walls, ...data.fences]) pts.push(...s.pts);
  for (const d of docks) {
    for (const [fx, fz] of dockLayout(d).footprint(0, 0.5)) {
      const hit = pts.find(([x, z]) => Math.hypot(x - fx, z - fz) < 1.45);
      assert.ok(!hit, `${d.id}: prop at ${hit}`);
    }
  }
});

test('colliders register', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const c = await registerColliders(world, { assets, heightfield: hf });
  assert.ok(c.posts > 500 && c.fountains > 30 && c.walls > 2000, JSON.stringify(c));
  assert.equal(world.walls.length, c.walls);
  assert.equal(world.circles.length, c.posts + c.fountains);
  const f = world.circles.find((k) => k.id === 'fountain');
  assert.ok(world.collide(f.x + f.r, f.z, 0.3, hf.getHeight(f.x, f.z)).hit);
  console.log('props colliders', c);
});
