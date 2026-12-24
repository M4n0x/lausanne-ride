import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { registerColliders } from '../src/world/props/colliders.js';
import { parseHedges } from '../src/world/grass/format.js';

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
  const pts = [...data.lamps, ...data.benches, ...data.fountains, ...data.shelters, ...data.bins, ...data.bollards, ...data.signals, ...data.signs, ...data.tables, ...data.planters, ...data.racks, ...data.stops, ...data.peds, ...data.roadsigns, ...data.postboxes, ...data.recycling, ...data.ticketm, ...data.meters, ...data.hydrants, ...data.flags].map((p) => [p.x, p.z]);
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

test('models build in both levels of detail with matching attributes', async () => {
  const { buildModel, MODEL_NAMES } = await import('../src/world/props/geometry.js');
  for (const name of MODEL_NAMES) {
    const hi = buildModel(name, true), lo = buildModel(name, false);
    for (const g of [hi, lo]) assert.deepEqual(Object.keys(g.attributes).sort(), ['color', 'normal', 'position', 'surf', 'uv'], name);
    assert.ok(lo.attributes.position.count < hi.attributes.position.count, name);
    assert.ok(hi.attributes.position.count / 3 < 9000, `${name} ${hi.attributes.position.count / 3}`);
  }
});

test('every drawn solid keeps its collider', async () => {
  const hf = await Heightfield.load();
  const c = await registerColliders(new CollisionWorld(hf), { assets, heightfield: hf });
  const solids = data.lamps.length + data.bins.length + data.bollards.length + data.signals.length + data.signs.length
    + data.tables.length + data.planters.length + 2 * data.racks.length + 2 * data.shelters.length;
  assert.ok(c.posts >= solids * 0.99, `${c.posts} of ${solids}`);
});

test('city life: stops, signals, plates, signs', async () => {
  assert.ok(data.stops.length > 100 && data.stops.every((s) => s.name), `stops ${data.stops.length}`);
  assert.ok(data.plates.length > 200 && data.plates.every((p) => p.name));
  assert.ok(data.signals.length > 150 && data.peds.length > 80 && data.roadsigns.length > 150 && data.hydrants.length > 80);
  const { vehicleState, CYCLE, junctions } = await import('../src/world/props/signals.js');
  for (let t = 0; t < CYCLE; t += 0.5) assert.ok(!(vehicleState(t, 0).g && !vehicleState(t, 1).r), `both axes open at ${t}`);
  assert.equal(new Set(junctions(data.signals).map((j) => j.j)).size > 10, true);
  const { layout } = await import('../src/world/props/text.js');
  assert.ok(layout(data).height <= 4096, `atlas ${layout(data).height}`);
});

test('wall coping stays level over a ramp cut and follows a plain slope', async () => {
  const { levelCoping } = await import('../src/world/props/strips.js');
  const run = (ys) => ys.slice(1).map((yb, i) => ({ ax: i * 2, az: 0, ya: ys[i], bx: i * 2 + 2, bz: 0, yb }));
  assert.deepEqual(levelCoping(run([4, 4, 3, 3, 4, 4])).flat(), Array(10).fill(4));
  assert.deepEqual(levelCoping(run([1, 2, 3, 4])), [[1, 2], [2, 3], [3, 4]]);
});

test('benches and shelters stand level: every foot / post reaches the ground (legs run 0.35 / 0.4 m below)', async () => {
  const hf = await Heightfield.load();
  const g = (x, z) => hf.getHeight(x, z);
  const worst = (items, feet) => items.map((it) => {
    const c = Math.cos(it.heading), s = Math.sin(it.heading), y = g(it.x, it.z);
    return { it, d: Math.max(...feet.map(([u, v]) => y - g(it.x + u * c - v * s, it.z + u * s + v * c))) };
  }).filter((k) => k.d > 0).sort((a, b) => b.d - a.d);
  const b = worst(data.benches, [[-0.78, -0.2], [0.78, -0.2], [-0.78, 0.26], [0.78, 0.26]]);
  const sh = worst(data.shelters, [[-1.7, -0.65], [1.7, -0.65], [-1.7, 0.7], [1.7, 0.7]]);
  // a re-baked terrain may shift a few spots: re-run pipeline/props/build.py when this fails
  assert.ok(b.filter((k) => k.d > 0.35).length <= 3, `benches with a foot in the air: ${b.slice(0, 5).map((k) => `${k.it.x.toFixed(1)},${k.it.z.toFixed(1)} ${k.d.toFixed(2)}`)}`);
  assert.ok(sh.filter((k) => k.d > 0.4).length <= 1, `shelters with a post in the air: ${sh.slice(0, 5).map((k) => `${k.it.x.toFixed(1)},${k.it.z.toFixed(1)} ${k.d.toFixed(2)}`)}`);
});

test('one stop totem per stop name within 15 m', () => {
  for (const [i, a] of data.stops.entries()) {
    for (const b of data.stops.slice(i + 1)) assert.ok(a.name !== b.name || Math.hypot(a.x - b.x, a.z - b.z) >= 15, `${a.name} twice at ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
  }
});

test('benches and drinking fountains stand beside a path, not on it', () => {
  const near = (x, z, reach) => {
    const hits = [];
    for (const w of roads.ways) {
      if (w.tunnel || w.bridge || w.area) continue;
      for (let i = 0; i + 3 < w.pts.length; i += 2) {
        const d = segDist(x, z, w.pts[i], w.pts[i + 1], w.pts[i + 2], w.pts[i + 3]);
        if (d < reach) hits.push([d, w.width / 2]);
      }
    }
    return hits;
  };
  // positions are stored in decimetres: 0.1 m of tolerance
  const onPath = data.benches.filter((b) => near(b.x, b.z, 3.4).some(([d, half]) => half <= 3 && d < half + 0.2));
  assert.ok(onPath.length <= 3, `${onPath.length} benches on a path, e.g. ${JSON.stringify(onPath.slice(0, 3))}`);
  const blocked = data.fountains.filter((f) => f.r < 1 && near(f.x, f.z, 2).some(([d]) => d < f.r + 0.4));
  assert.ok(blocked.length <= 3, `${blocked.length} drinking fountains across a path, e.g. ${JSON.stringify(blocked.slice(0, 3))}`);
});

test('bus stop totems stand level with their street, posts clear of the hedges (w17)', async () => {
  const hf = await Heightfield.load();
  const ways = roads.ways.filter((w) => !w.tunnel && !['footway', 'path', 'pedestrian', 'steps', 'platform', 'corridor', 'elevator', 'cycleway'].includes(w.kind));
  for (const s of data.stops) {
    let dh = Infinity;       // the best level street within reach of the totem
    for (const w of ways) for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const [ax, az, bx, bz] = w.pts.slice(i, i + 4);
      if (segDist(s.x, s.z, ax, az, bx, bz) > w.width / 2 + 4.5) continue;
      const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((s.x - ax) * (bx - ax) + (s.z - az) * (bz - az)) / l2));
      dh = Math.min(dh, Math.abs(hf.getHeight(ax + (bx - ax) * t, az + (bz - az) * t) - hf.getHeight(s.x, s.z)));
    }
    assert.ok(dh < 0.9, `totem at (${s.x}, ${s.z}) is ${dh.toFixed(1)} m off its street's height`);
  }
  const hedges = parseHedges(await assets.loadBinary('grass/hedges.bin.gz'));
  for (const k of ['stops', 'signals', 'roadsigns', 'bins']) for (const p of data[k]) {
    const h = hedges.find((g) => segDist(p.x, p.z, g.x0, g.z0, g.x1, g.z1) < g.width / 2);
    assert.ok(!h, `${k} at (${p.x}, ${p.z}) stands in a hedge`);
  }
});
