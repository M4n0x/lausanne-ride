// Docks layer: docks.json contract (ARCHITECTURE §6) and placement validity against the real
// CollisionWorld (heightfield + buildings + roads/bridges + the docks' own colliders).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assets from '../src/core/assets.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders as buildingColliders } from '../src/world/buildings/colliders.js';
import { registerColliders as roadColliders } from '../src/world/roads/colliders.js';
import { registerColliders as dockColliders } from '../src/world/docks/colliders.js';
import { dockLayout, emptySlots, RANGE } from '../src/world/docks/layout.js';

const data = await assets.loadJSON('docks/docks.json');
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
const env = { assets, heightfield: hf, config: CONFIG };
await buildingColliders(world, env);
await roadColliders(world, env);
const dockStats = await dockColliders(world, env);

const CORE = { xMin: -1250, xMax: 1250, zMin: -1500, zMax: 1500 };
const inCore = (x, z) => x > CORE.xMin && x < CORE.xMax && z > CORE.zMin && z < CORE.zMax;

test('docks.json: schema', () => {
  assert.equal(data.version, 1);
  assert.ok(Array.isArray(data.docks));
  assert.ok(data.docks.length >= 15 && data.docks.length <= 25, `count ${data.docks.length}`);
  const ids = new Set();
  for (const d of data.docks) {
    assert.match(d.id, /^[a-z0-9-]+$/, `id ${d.id}`);
    assert.ok(!ids.has(d.id), `duplicate id ${d.id}`);
    ids.add(d.id);
    assert.ok(typeof d.name === 'string' && d.name.length > 1 && d.name.length <= 20, `name ${d.id}`);
    for (const k of ['x', 'z', 'y', 'heading']) assert.ok(Number.isFinite(d[k]), `${k} ${d.id}`);
    assert.ok(Number.isInteger(d.capacity) && d.capacity >= 8 && d.capacity <= 12, `capacity ${d.id}`);
    assert.ok(typeof d.source === 'string' && d.source.length, `source ${d.id}`);
    assert.ok(d.spawn && ['x', 'z', 'heading'].every((k) => Number.isFinite(d.spawn[k])), `spawn ${d.id}`);
  }
  assert.ok(ids.has(data.spawnId), `spawnId ${data.spawnId}`);
  // several docks come from the historical network
  assert.ok(data.docks.filter((d) => d.source.startsWith('osm-history:')).length >= 5);
});

test('docks.json: generic — no real bike-share brand in names', () => {
  const raw = readFileSync(fileURLToPath(new URL('../public/data/docks/docks.json', import.meta.url)), 'utf8');
  for (const d of data.docks) assert.doesNotMatch(d.name, /publi|lime|velospot|donkey|bike ?share/i, d.name);
  assert.doesNotMatch(raw.replace(/"source"[^\n]*|"alsoSources"[^\]]*\]/g, ''), /publibike|velospot|\blime\b/i);
});

test('docks: spread out over the core area', () => {
  for (const d of data.docks) assert.ok(inCore(d.x, d.z), `${d.id} outside the core`);
  for (const a of data.docks) for (const b of data.docks) {
    if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 60, `${a.id} too close to ${b.id}`);
  }
  // old town, Flon/centre, station and lakeside are all covered
  const near = (p, r) => data.docks.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < r);
  for (const k of ['cathedral', 'riponne', 'stFrancois', 'europe', 'gare', 'ouchy', 'olympic']) {
    assert.ok(near(CONFIG.places[k], 160), `no dock near ${k}`);
  }
});

test('docks: footprint on open, dry, solid-free ground', () => {
  for (const d of data.docks) {
    const L = dockLayout(d);
    const g = world.groundAt(d.x, d.z, Infinity);
    assert.equal(g.kind, 'terrain', `${d.id} ground ${g.kind}`);
    assert.ok(Math.abs(d.y - g.y) < 0.2, `${d.id} y ${d.y} vs ground ${g.y}`);
    for (const [x, z] of L.footprint(0.2, 0.5)) {
      assert.equal(world.insideSolid(x, z), null, `${d.id} footprint inside a building at ${x.toFixed(1)},${z.toFixed(1)}`);
      assert.notEqual(world.groundAt(x, z, Infinity).kind, 'water', `${d.id} footprint in water`);
    }
  }
});

test('docks: spawn poses are rideable', () => {
  for (const d of data.docks) {
    const s = d.spawn;
    assert.ok(inCore(s.x, s.z), `${d.id} spawn outside the core`);
    const g = world.groundAt(s.x, s.z, Infinity);
    assert.equal(g.kind, 'terrain', `${d.id} spawn ground ${g.kind}`);
    assert.equal(world.insideSolid(s.x, s.z, g.y), null, `${d.id} spawn insideSolid`);
    const c = world.collide(s.x, s.z, 0.6, g.y);
    assert.ok(!c.hit, `${d.id} spawn collides with ${c.kind} ${c.id}`);
    const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
    const ray = world.raycast(s.x, s.z, dx, dz, 10, g.y);
    assert.ok(!ray || ray.dist >= 8, `${d.id} spawn blocked ${ray?.dist.toFixed(1)} m ahead by ${ray?.kind}`);
    for (let t = 1; t <= 8; t++) {
      const k = world.groundAt(s.x + dx * t, s.z + dz * t, g.y).kind;
      assert.notEqual(k, 'water', `${d.id} water ${t} m ahead of spawn`);
    }
    // spawn is next to its dock: within check-in range
    assert.ok(dockLayout(d).distance(s.x, s.z) < RANGE, `${d.id} spawn out of check-in range`);
  }
});

test('docks: colliders registered, spawn dock has its middle slot free', () => {
  const posts = data.docks.reduce((s, d) => s + d.capacity, 0);
  assert.ok(dockStats.circles > posts, `circles ${dockStats.circles}`);
  const sd = data.docks.find((d) => d.id === data.spawnId);
  assert.ok(emptySlots(sd, true).has(Math.floor(sd.capacity / 2)));
  // a post blocks the rider
  const p = dockLayout(sd).posts()[0];
  const y = hf.getHeight(p.x, p.z);
  assert.ok(world.collide(p.x + 0.3, p.z, 0.3, y).hit);
});
