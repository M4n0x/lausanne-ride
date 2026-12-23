import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders as buildings } from '../src/world/buildings/colliders.js';
import { registerColliders } from '../src/world/trees/colliders.js';
import { loadExclusions } from '../pipeline/trees/exclusions.mjs';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';

const trees = parseTrees(await assets.loadBinary(TREES_FILE));
const hf = await Heightfield.load();

test('data: enough trees, compact, on the ground, out of the lake', () => {
  assert.ok(trees.length >= 5000, `${trees.length}`);
  assert.ok(fs.statSync(new URL(`../public/data/${TREES_FILE}`, import.meta.url)).size <= 500e3);
  for (const t of trees) {
    assert.ok(Math.abs(t.x) <= 1250 && Math.abs(t.z) <= 1500);
    assert.ok(!hf.isLake(t.x, t.z), `in lake ${t.x},${t.z}`);
    assert.ok(t.type >= 0 && t.type <= 9 && t.height >= 2);
  }
});

test('no tree inside a building footprint', async () => {
  const world = new CollisionWorld(hf);
  await buildings(world, { assets, heightfield: hf });
  const bad = trees.filter((t) => world.insideSolid(t.x, t.z));
  assert.equal(bad.length, 0, JSON.stringify(bad.slice(0, 3)));
});

test('no tree on a primary/secondary/tertiary road', async () => {
  const roads = await assets.loadJSON('roads/roads.json');
  const bad = [];
  for (const w of roads.ways) {
    if (!/^(primary|secondary|tertiary)/.test(w.kind) || w.tunnel || w.area) continue;
    const p = w.pts, half = w.width / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [x0, z0, x1, z1] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1;
      for (const t of trees) {
        if (Math.abs(t.x - x0) > Math.abs(dx) + half || Math.abs(t.z - z0) > Math.abs(dz) + half) continue;
        const u = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.z - z0) * dz) / l2));
        if (Math.hypot(t.x - x0 - dx * u, t.z - z0 - dz * u) < half) bad.push([t.x, t.z, w.name]);
      }
    }
  }
  assert.equal(bad.length, 0, JSON.stringify(bad.slice(0, 3)));
});

test('trunks stay out of every way corridor', async () => {
  const roads = await assets.loadJSON('roads/roads.json');
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  const bad = [];
  for (const w of roads.ways) {
    if (w.tunnel || w.indoor) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [x0, z0, x1, z1] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, r = w.width / 2 + 0.75;
      for (const t of trees) {
        if (Math.abs(t.x - x0) > Math.abs(dx) + r || Math.abs(t.z - z0) > Math.abs(dz) + r) continue;
        const u = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.z - z0) * dz) / l2));
        if (Math.hypot(t.x - x0 - dx * u, t.z - z0 - dz * u) < r) bad.push([t.x, t.z, w.kind]);
      }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} ${JSON.stringify(bad.slice(0, 3))}`);
});

test('trunk colliders register', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  assert.equal(world.stats().circles, trees.length);
  const t = trees[0];
  const hit = world.collide(t.x + 0.2, t.z, 0.3, hf.getHeight(t.x, t.z));
  assert.ok(hit.hit);
  assert.equal(hit.kind, 'tree');
});

test('tree colliders expose crown sizes for the camera', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  for (const c of world.circles) {
    assert.ok(c.crownR >= 1 && c.crownBase < c.top, c.id);
    assert.ok(Math.abs(c.yMin + 0.5 - hf.getHeight(c.x, c.z)) < 1e-6, 'base on the current terrain');
  }
});

test('no trunk on open metro/tram track, railway, platforms, shelters, stop poles, traffic lights or hero decks', async () => {
  const occupied = await loadExclusions();
  const bad = trees.map((t) => [occupied(t.x, t.z), t.x, t.z]).filter((b) => b[0]);
  assert.equal(bad.length, 0, `${bad.length} ${JSON.stringify(bad.slice(0, 4))}`);
});

test('trunks keep clear of roof edges, street lamps and fountain basins', async () => {
  const { loadOverhead } = await import('../pipeline/trees/overhead.mjs');
  const { parseProps } = await import('../src/world/props/format.js');
  const { pointInRing } = await import('../src/physics/collision.js');
  const { roofs, CELL } = await loadOverhead();
  const { lamps, fountains } = parseProps(await assets.loadJSON('props/props.json'));
  const bad = [];
  for (const t of trees) {
    const y = hf.getHeight(t.x, t.z);
    if (lamps.some((l) => Math.hypot(l.x - t.x, l.z - t.z) < 0.9)) bad.push(['lamp', t.x, t.z]);
    if (fountains.some((f) => Math.hypot(f.x - t.x, f.z - t.z) < f.r + 0.8)) bad.push(['basin', t.x, t.z]);
    for (const [dx, dz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
      const over = roofs.get(`${Math.floor((t.x + dx) / CELL)},${Math.floor((t.z + dz) / CELL)}`) || [];
      if (over.some((r) => r.y > y + 1.5 && pointInRing(t.x + dx, t.z + dz, r.ring))) { bad.push(['roof', t.x, t.z]); break; }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} ${JSON.stringify(bad.slice(0, 4))}`);
});

test('models: flared foot, bark coordinates on wood, triangle budget', async () => {
  const { createModels, VARIANTS } = await import('../src/world/trees/geometry.js');
  const [near, mid] = [createModels(0), createModels(1)];
  const mean = (m) => trees.reduce((n, t) => n + m[t.type * VARIANTS].index.count / 3, 0) / trees.length;
  assert.ok(mean(near) <= 2500 && mean(mid) <= 230, `${mean(near)} ${mean(mid)}`);
  for (const g of near) {
    const p = g.attributes.position, leaf = g.attributes.leaf, col = g.attributes.color, girth = { foot: 0, chest: 0 };
    for (let i = 0; i < p.count; i++) {
      if (leaf.getX(i) > 0) continue;
      const kind = -leaf.getX(i);
      assert.ok(kind > 0 && kind < 6 && kind % 1 > 0.001 && kind % 1 < 0.2, `bark layer + radius ${kind}`);
      assert.ok(col.getY(i) >= 0 && col.getY(i) <= 1 && Number.isFinite(col.getZ(i)));
      const r = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i);
      if (Math.abs(y) < 1e-6) girth.foot = Math.max(girth.foot, r);
      if (y > 0.09 && y < 0.2 && r < 0.05) girth.chest = Math.max(girth.chest, r);
    }
    assert.ok(girth.foot > girth.chest * 1.3, `foot ${girth.foot} chest ${girth.chest}`);
  }
});
