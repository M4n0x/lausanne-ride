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
import { BIKE_LENGTH, dockLayout, emptySlots, RANGE } from '../src/world/docks/layout.js';
import { pieces, edgeGap } from './spans.js';

const data = await assets.loadJSON('docks/docks.json');
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
const env = { assets, heightfield: hf, config: CONFIG };
await buildingColliders(world, env);
await roadColliders(world, env);
const dockStats = await dockColliders(world, env);

// every collider layer of the game (buildings, roads, trees, docks, props, heroes, traffic…)
async function fullWorld(w, but = null) {
  const { COLLIDERS } = await import('../src/world/layers.js');
  for (const c of COLLIDERS) if (c.name !== but) await (await c.load()).registerColliders(w, env);
  return w;
}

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

test('docks: the Parc de Milan and the Montriond have a station (nearest before: 620 m)', async () => {
  const { landmarks } = await assets.loadJSON('landmarks/landmarks.json');
  for (const [id, r] of [['parc-de-milan', 120], ['montriond', 220]]) {
    const [x, , z] = landmarks.find((l) => l.id === id).post, away = Math.min(...data.docks.map((d) => Math.hypot(d.x - x, d.z - z)));
    assert.ok(away < r, `${id}: ${away.toFixed(0)} m to the next station`);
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
    // spawn is next to its dock
    assert.ok(dockLayout(d).distance(s.x, s.z) < RANGE, `${d.id} spawn away from it`);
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

test('start dock: Ouchy by the lake, facing the lake, clean chase-camera line', async () => {
  assert.equal(data.spawnId, 'navigation');
  const sd = data.docks.find((d) => d.id === data.spawnId);
  assert.ok(sd.spawn.x < -300 && sd.spawn.z > 700, 'start dock is at Ouchy');
  // a world with everything that could block the view: + trees, props (docks already in)
  const w = new CollisionWorld(hf);
  await fullWorld(w);
  const s = sd.spawn;
  const deg = (((s.heading * 180) / Math.PI) % 360 + 360) % 360;
  // along the quay promenade (east or west), not at the lake
  assert.ok((deg >= 60 && deg <= 120) || (deg >= 240 && deg <= 300), `heading ${deg.toFixed(0)}°`);
  const y = w.groundAt(s.x, s.z, Infinity).y;
  assert.ok(!w.collide(s.x, s.z, 0.6, y).hit, 'spawn collides');
  const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
  // ≥ 60 m clear and rideable straight ahead, no water within 8 m of that line
  const ray = w.raycast(s.x, s.z, dx, dz, 60, y);
  assert.ok(!ray, `blocked ${ray?.dist.toFixed(1)} m ahead by ${ray?.kind} ${ray?.id}`);
  let py = y;
  for (let t = 0.5; t <= 60; t += 0.5) {
    const g = w.groundAt(s.x + dx * t, s.z + dz * t, Infinity);
    assert.ok(Math.abs(g.y - py) < 0.45, `ledge ${t} m ahead`);
    assert.equal(w.insideSolid(s.x + dx * t, s.z + dz * t, g.y), null);
    py = g.y;
    for (let o = -8; o <= 8; o += 1) {
      assert.notEqual(w.groundAt(s.x + dx * t - dz * o, s.z + dz * t + dx * o, Infinity).kind, 'water', `water ${o} m beside the line, ${t} m ahead`);
    }
  }
  // …but the lake is in the frame: water within 40 m to one side
  let lake = false;
  for (const sg of [-1, 1]) for (let o = 8; o <= 40 && !lake; o += 2) lake = w.groundAt(s.x + dx * 25 - dz * o * sg, s.z + dz * 25 + dx * o * sg, Infinity).kind === 'water';
  assert.ok(lake, 'lake not beside the start line');
  // nothing between the rider and the chase camera (7.5 m back, 3 m up)
  const back = w.raycast(s.x, s.z, -dx, -dz, 7.5, y);
  assert.ok(!back, `camera line blocked at ${back?.dist.toFixed(1)} m by ${back?.kind} ${back?.id}`);
  assert.ok(hf.getHeight(s.x - dx * 7.5, s.z - dz * 7.5) < y + 2, 'camera spot below ground');
  // the start dock keeps its empty slot
  assert.ok(emptySlots(sd, true).has(Math.floor(sd.capacity / 2)));
});

test('docks: rows stay off every rideable way corridor (footways included)', async () => {
  const roads = await assets.loadJSON('roads/roads.json');
  const segs = [];
  for (const w of roads.ways) {
    if (w.tunnel || w.indoor || w.area || w.bridge) continue;
    if (['elevator', 'corridor', 'platform'].includes(w.kind)) continue;
    for (const p of pieces(w)) segs.push({ ...p, id: w.id });
  }
  for (const d of data.docks.filter((q) => !q.painted)) {      // (those on painted bays of a street: next test)
    const near = segs.filter((s) => Math.hypot(s.x0 - d.x, s.z0 - d.z) < 200 || Math.hypot(s.x1 - d.x, s.z1 - d.z) < 200);
    for (const [x, z] of dockLayout(d).footprint(0, 0.5)) {
      for (const p of near) assert.ok(edgeGap(p, x, z) >= 0, `${d.id} row on way ${p.id} (${edgeGap(p, x, z).toFixed(2)} m)`);
    }
  }
});

test('Mirabeau stands where it does: ten bikes in the slanted bays before Avenue de la Gare 4, each between two white lines, nothing else in there (report 150)', async () => {
  const d = data.docks.find((q) => q.id === 'mirabeau'), L = dockLayout(d), w = await fullWorld(new CollisionWorld(hf), 'docks');
  assert.deepEqual(data.docks.filter((q) => q.painted), [d]); assert.equal(d.capacity, 10);
  assert.ok(Math.hypot(d.x - 182.31, d.z + 305.21) < 0.3, `at ${d.x}, ${d.z}`);
  const { lines } = JSON.parse(new TextDecoder().decode(await assets.loadBinary('roads/markings.json.gz'))), white = lines.filter((l) => l[0] === 0 && !l[2] && l.length === 9).map((l) => l.slice(5)).filter(([x, z]) => Math.hypot(x - d.x, z - d.z) < 8);
  for (const p of L.posts()) for (const t of [0.25, 1, BIKE_LENGTH]) {
    const [x, z] = L.along(p.u, t), side = [Infinity, Infinity], at = `post ${p.i}, ${t} m out`;
    for (const [ax, az, bx, bz] of white) {      // how far beside it, left and right: the lines that run with the bike
      const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, f = (x - ax) * ux + (z - az) * uz, c = (x - ax) * uz - (z - az) * ux, [qx, qz] = L.along(p.u, t + 1);
      if (Math.abs((qx - x) * ux + (qz - z) * uz) > 0.98 && f > -0.35 && f < l + 0.35) side[c > 0 ? 0 : 1] = Math.min(side[c > 0 ? 0 : 1], Math.abs(c));
    }
    assert.ok(side.every((v) => v > 0.3 && v < 0.55), `${at}: ${side.map((v) => v.toFixed(2))} m to the lines of its bay`);
    const hit = w.collide(x, z, 0.3, hf.getHeight(x, z)); assert.ok(!hit.hit, `${at}: ${hit.kind} ${hit.id} stands in it`);
  }
  const T = L.terminal(); assert.ok(!w.collide(T.x, T.z, 0.35, hf.getHeight(T.x, T.z)).hit, 'the terminal');
});

test('Mirabeau: the two street trees stand in line with its bays, one walks behind them and past its column (laser of 2025, photos of 2017 and 2023, report 150)', async () => {
  const { parseTrees, TREES_FILE } = await import('../src/world/trees/format.js'), trees = parseTrees(await assets.loadBinary(TREES_FILE));
  const way = (await assets.loadJSON('roads/roads.json')).ways.find((w) => w.id === 1355621909), T = dockLayout(data.docks.find((q) => q.id === 'mirabeau')).terminal();
  const off = (x, z) => { let b = Infinity; for (let i = 0; i + 3 < way.pts.length; i += 2) { const [ax, az, bx, bz] = way.pts.slice(i, i + 4), dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return b; };
  for (const [x, z] of [[180.25, -306.33], [189.18, -305.21]]) {
    const t = trees.reduce((a, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(a.x - x, a.z - z) ? q : a));
    assert.ok(Math.hypot(t.x - x, t.z - z) < 0.6, `the tree at ${x}, ${z}: the nearest stands at ${t.x}, ${t.z}`);
    assert.ok(off(t.x, t.z) > 0.8, `the path passes ${off(t.x, t.z).toFixed(2)} m from the tree at ${t.x}, ${t.z}`);
  }
  assert.ok(off(T.x, T.z) > 0.65, `the path passes ${off(T.x, T.z).toFixed(2)} m from the column`);
});

test('docks: every spawn is flat/downhill with a clean chase-camera line', async () => {
  const w = new CollisionWorld(hf);
  await fullWorld(w);
  for (const d of data.docks) {
    const s = d.spawn;
    const y = w.groundAt(s.x, s.z, Infinity).y;
    const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
    assert.ok(!w.collide(s.x, s.z, 0.6, y).hit, `${d.id} spawn collides`);
    const ray = w.raycast(s.x, s.z, dx, dz, 25, y);
    assert.ok(!ray, `${d.id}: blocked ${ray?.dist.toFixed(1)} m ahead by ${ray?.kind} ${ray?.id}`);
    const rise = hf.getHeight(s.x + dx * 20, s.z + dz * 20) - y;
    assert.ok(rise <= 0.3, `${d.id}: uphill start (+${rise.toFixed(2)} m over 20 m)`);
    const back = w.raycast(s.x, s.z, -dx, -dz, 7.5, y);
    assert.ok(!back, `${d.id}: camera line blocked at ${back?.dist.toFixed(1)} m by ${back?.kind} ${back?.id}`);
    assert.equal(w.insideSolid(s.x - dx * 7.5, s.z - dz * 7.5), null, `${d.id}: camera spot inside a building`);
    // spawn ≥ 2.5 m clear of the rack (posts + parked bikes) and the kiosk
    let m = Infinity;
    for (const [px, pz] of dockLayout(d).footprint(0, 0.25)) m = Math.min(m, Math.hypot(px - s.x, pz - s.z));
    assert.ok(m >= 2.5, `${d.id}: spawn ${m.toFixed(2)} m from the rack`);
  }
});

test('docks: keep-out corridors published (dock, ride-away run, camera line)', () => {
  for (const d of data.docks) {
    assert.ok(Array.isArray(d.clear) && d.clear.length >= 3, `${d.id} clear`);
    for (const c of d.clear) assert.ok(c.length === 5 && c.every(Number.isFinite) && c[4] > 0, `${d.id} corridor ${c}`);
    const [x0, z0] = d.clear[1];
    assert.ok(Math.hypot(x0 - d.spawn.x, z0 - d.spawn.z) < 0.2, `${d.id} run starts at the spawn`);
  }
  const sd = data.docks.find((d) => d.id === data.spawnId);
  const [x0, z0, x1, z1] = sd.clear[1];
  assert.ok(Math.hypot(x1 - x0, z1 - z0) >= 59, 'start run ≥ 60 m');
});

test('start dock: open sky over the rider and the chase camera (no tree crown)', async () => {
  const w = await fullWorld(new CollisionWorld(hf));
  const s = data.docks.find((d) => d.id === data.spawnId).spawn;
  const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
  const spots = [[s.x, s.z, 0.5], [s.x - dx * 7.5, s.z - dz * 7.5, 1.5]];
  for (const c of w.circles) {
    if (c.kind !== 'tree' || !c.crownR) continue;
    for (const [x, z, pad] of spots) {
      assert.ok(Math.hypot(c.x - x, c.z - z) >= c.crownR + pad - 0.15, `${c.id} crown over (${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
  }
});
