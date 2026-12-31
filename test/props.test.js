import test from 'node:test';
import assert from 'node:assert/strict';
import { pointInRing } from '../src/physics/collision.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { BODY_CLEARANCE, CollisionWorld } from '../src/physics/collision.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { registerColliders } from '../src/world/props/colliders.js';
import { parkSolids } from '../src/world/props/parks.js';
import { shelterAt, shelterSolids } from '../src/world/props/shelter-plan.js';
import { buildWalls } from '../src/world/props/strips.js';
import { parseHedges } from '../src/world/grass/format.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { loadMaybeGz } from '../src/world/buildings/load.js';
import { pieces, edgeGap } from './spans.js';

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

test('no wall or fence piece enters a road or footway corridor', async () => {
  const hf = await Heightfield.load();
  const above = (x, z) => Math.max(...[-2, 0, 2].flatMap((a) => [-2, 0, 2].map((b) => hf.getHeight(x + a, z + b))));      // (on the edge of a terrace: its upper level)
  const levelOf = ({ x0, z0, x1, z1 }, x, z) => { const dx = x1 - x0, dz = z1 - z0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); return hf.getHeight(x0 + dx * u, z0 + dz * u); };
  const CELL = 20, grid = new Map();
  for (const w of roads.ways) {
    if (w.tunnel || w.area) continue;                          // (area: the outline of a square, no corridor. Its railing stands right on it, report 55)
    for (const [i, p] of pieces(w).entries()) {
      const s = { ...p, id: w.id, deck: w.bridge && w.ys ? Math.min(...(w.ys.slice(i, i + 2).length ? w.ys.slice(i, i + 2) : w.ys)) : null };      // deck: the level of this very piece of a bridge, or of the stairs that wind down from it
      for (let x = Math.floor((Math.min(p.x0, p.x1) - p.half) / CELL); x <= Math.floor((Math.max(p.x0, p.x1) + p.half) / CELL); x++)
        for (let z = Math.floor((Math.min(p.z0, p.z1) - p.half) / CELL); z <= Math.floor((Math.max(p.z0, p.z1) + p.half) / CELL); z++) {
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
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
      for (const p of near) {
        if (p.deck != null && p.deck - above((ax + bx) / 2, (az + bz) / 2) > 2.2) continue;      // high over it
        let d = Infinity;
        for (let k = 0; k <= n; k++) {
          const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, gap = edgeGap(p, x, z);
          if (gap < 0 && p.deck == null && hf.getHeight(x, z) - levelOf(p, x, z) > 2.2) continue;      // on top of the wall over it (w20x: the barrier of the Chemin de Mont-Paisible, 2.9 m over the end of a yard's drive)
          d = Math.min(d, gap);
        }
        if (d < 0) bad.push({ ax, az, id: p.id, d: +d.toFixed(2) });
      }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} intrusions, e.g. ${JSON.stringify(bad.slice(0, 3))}`);
});

test('railings the laser or the map shows on a wall are drawn on it (w19, report 70: the terrace south of the Palais de Rumine)', async () => {
  const { parseWalls, railPieces } = await import('../src/world/walls/format.js');
  const measured = JSON.parse(fs.readFileSync(new URL('../pipeline/walls/railings.json', import.meta.url))), F = data.fences.flatMap((s) => s.pts.slice(1).map((q, k) => [...s.pts[k], ...q]));
  const near = (x, z, r) => F.some((f) => segDist(x, z, ...f) < r);
  for (const [x, z] of [[-63.4, -978.5], [-63.5, -974], [-63.7, -968], [-64, -963], [-64.2, -960]]) assert.ok(near(x, z, 0.7), `no railing on the terrace at ${x}, ${z}`);
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url))))).flatMap(railPieces);
  let asked = 0, drawn = 0;
  for (const [, ...q] of measured) for (let i = 0; i + 3 < q.length; i += 2) {
    const x = (q[i] + q[i + 2]) / 2, z = (q[i + 1] + q[i + 3]) / 2;
    if (walls.some((w) => segDist(x, z, ...w) < 0.3)) { asked++; drawn += near(x, z, 0.8); }
  }
  assert.ok(measured.length > 100 && asked > 150 && drawn > 0.9 * asked, `${drawn} of ${asked} measured pieces beside a walk have a railing`);
});

test('a wall that asks for a railing has one drawn on it, also along the edge of a square (w19, reports 21 and 55)', async () => {
  const { parseWalls, railPieces } = await import('../src/world/walls/format.js');
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url))))).filter((w) => w.rail);
  assert.ok(walls.length > 200, `${walls.length} walls with a railing`);
  const F = data.fences.flatMap((s) => s.pts.slice(1).map((q, k) => [...s.pts[k], ...q]));
  const share = (w) => {
    let n = 0, on = 0;
    for (const [ax, az, bx, bz] of railPieces(w)) {
      const L = Math.hypot(bx - ax, bz - az);
      for (let s = 0.25; s < L; s += 0.5) { const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L; n++; on += F.some((f) => segDist(x, z, ...f) < 0.5); }
    }
    return [on, n];
  };
  const all = walls.map((w) => [w, ...share(w)]), of = (id) => all.filter(([w]) => w.id === id).reduce((q, [, a, b]) => [q[0] + a, q[1] + b], [0, 0]);
  for (const id of ['chateau-esplanade', 'europe-haut-n']) { const [on, n] = of(id); assert.ok(n > 20 && on > 0.9 * n, `${id}: a railing on ${on} of ${n} half metres`); }
  const [on, n] = all.reduce((q, [, a, b]) => [q[0] + a, q[1] + b], [0, 0]); assert.ok(on > 0.8 * n, `${on} of ${n} half metres of wall that ask for a railing have one`);
});

test('1.5 m clear around every dock', async () => {
  const { dockLayout } = await import('../src/world/docks/layout.js');
  const { docks } = await assets.loadJSON('docks/docks.json');
  const pts = [...data.lamps, ...data.benches, ...data.fountains, ...data.bins, ...data.bollards, ...data.signals, ...data.signs, ...data.tables, ...data.planters, ...data.racks, ...data.stops, ...data.peds, ...data.roadsigns, ...data.postboxes, ...data.recycling, ...data.ticketm, ...data.meters, ...data.hydrants, ...data.flags].map((p) => [p.x, p.z]);
  for (const s of [...data.walls, ...data.fences]) pts.push(...s.pts);
  for (const s of data.shelters) for (let i = 0; i <= 12; i++) for (const v of [-0.5, 0, 0.5]) pts.push(shelterAt(s, (i / 12 - 0.5) * s.l, v * s.w));      // its whole roof
  for (const d of docks) {
    for (const [fx, fz] of dockLayout(d).footprint(0, 0.5)) {
      const hit = pts.find(([x, z]) => Math.hypot(x - fx, z - fz) < 1.45);
      assert.ok(!hit, `${d.id}: prop at ${hit}`);
    }
  }
});

test('no retaining wall between a bus shelter and the street it faces (w19)', async () => {
  const { gunzipSync } = await import('node:zlib'), { readFileSync } = await import('node:fs');
  const read = (f) => JSON.parse(gunzipSync(readFileSync(new URL(`../public/data/${f}`, import.meta.url)))), segs = [];
  for (const w of read('walls/walls.json.gz').walls) for (let i = 0; i + 7 < w.p.length; i += 4) segs.push([w.p[i], w.p[i + 1], w.p[i + 4], w.p[i + 5]]);
  const { streets } = await import('../pipeline/trees/streets.mjs'), street = streets(roads.ways.filter((w) => !w.bridge)), bad = [];
  for (const s of data.shelters) {
    const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
    let k = 0;
    while (k < 5 && street(s.x + dx * k, s.z + dz * k) !== 'way') k += 0.25;
    if (k < 5 && segs.some((g) => crosses(s.x, s.z, s.x + dx * k, s.z + dz * k, ...g))) bad.push(`${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  }
  assert.deepEqual(bad, []);
  for (const [x, z] of [[990, 858.6], [306.5, -347.8], [-874.2, -1084], [-118, -1036]]) assert.ok(data.shelters.some((s) => Math.hypot(s.x - x, s.z - z) < 3), `the roof the photo shows at ${x}, ${z}`);
});

test('colliders register', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const c = await registerColliders(world, { assets, heightfield: hf });
  assert.ok(c.posts > 500 && c.fountains > 30 && c.walls > 2000, JSON.stringify(c));
  const solid = data.park.flatMap(parkSolids).filter((s) => s.h >= BODY_CLEARANCE);      // (w20: one rolls over what is no higher than a kerb)
  assert.equal(world.walls.length, c.walls + 4 * c.shelters + solid.reduce((n, s) => n + (s.ring?.length ?? 0), 0));      // (a block has four sides, a planter as many as it has)
  assert.equal(solid.filter((s) => s.ring).length, c.parkBlocks);
  assert.equal(world.circles.length, c.posts + c.fountains + c.parkRound);
  const f = world.circles.find((k) => k.id === 'fountain');
  assert.ok(world.collide(f.x + f.r, f.z, 0.3, hf.getHeight(f.x, f.z)).hit);
  console.log('props colliders', c);
});

test('models build in both levels of detail with matching attributes', async () => {
  const { buildModel, MODEL_NAMES, POOLS } = await import('../src/world/props/geometry.js');
  const flat = new Set(Object.values(POOLS).map(([m]) => m));       // the water of a fountain is one flat piece from near and far
  for (const name of MODEL_NAMES) {
    const hi = buildModel(name, true), lo = buildModel(name, false);
    for (const g of [hi, lo]) assert.deepEqual(Object.keys(g.attributes).sort(), ['color', 'normal', 'position', 'surf', 'uv'], name);
    assert.ok(flat.has(name) ? hi.attributes.position.count <= 120 : lo.attributes.position.count < hi.attributes.position.count, name);
    assert.ok(hi.attributes.position.count / 3 < 9000, `${name} ${hi.attributes.position.count / 3}`);
  }
});

test('every drawn solid keeps its collider', async () => {
  const hf = await Heightfield.load();
  const c = await registerColliders(new CollisionWorld(hf), { assets, heightfield: hf });
  const solids = data.lamps.length + data.bins.length + data.bollards.length + data.signals.length + data.signs.length
    + data.tables.length + data.planters.length + 2 * data.racks.length;
  assert.ok(c.posts >= solids * 0.99, `${c.posts} of ${solids}`);
  assert.equal(c.shelters, data.shelters.reduce((n, s) => n + shelterSolids(s).length, 0)); assert.ok(c.shelters >= 4 * data.shelters.length, `${c.shelters} pieces of shelters`);
});

test('city life: stops, signals, plates, signs', async () => {
  const named = data.shelters.filter((s) => s.name);      // (a stop with a shelter has its name there: w20z)
  assert.ok(data.stops.length + named.length > 150 && data.stops.length > 80 && data.stops.every((s) => s.name), `stops ${data.stops.length} and ${named.length}`);
  assert.ok(data.plates.length > 200 && data.plates.every((p) => p.name));
  assert.ok(data.signals.length > 150 && data.peds.length > 80 && data.roadsigns.length > 150 && data.hydrants.length > 80);
  const { vehicleState, CYCLE, junctions } = await import('../src/world/props/signals.js');
  for (let t = 0; t < CYCLE; t += 0.5) assert.ok(!(vehicleState(t, 0).g && !vehicleState(t, 1).r), `both axes open at ${t}`);
  assert.equal(new Set(junctions(data.signals).map((j) => j.j)).size > 10, true);
  const { layout } = await import('../src/world/props/text.js');
  assert.ok(layout(data).height <= 4096, `atlas ${layout(data).height}`);
});

test('no blue street plate with the name of a tunnel or a car park: only streets have one (w20)', () => {
  const wrong = data.plates.filter((p) => /^(Tunnel|Parking)\b/.test(p.name)).map((p) => `${p.name} (${Math.round(p.x)}, ${Math.round(p.z)})`);
  assert.deepEqual(wrong, []);      // (Tunnel Est Saint-François hung on the music school)
});

test('lanterns and street plates hang beside a corner of a house, not where its front goes straight on over a joint with windows (w19, report 7)', async () => {
  const { parseFootprints, FOOTPRINTS_FILE } = await import('../src/world/buildings/colliders.js');
  const houses = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)).map((f) => ({ ...f, x0: Math.min(...f.ring.filter((_, i) => !(i % 2))), x1: Math.max(...f.ring.filter((_, i) => !(i % 2))) }));
  const at = (x, z) => houses.filter((f) => x > f.x0 && x < f.x1 && pointInRing(x, z, f.ring)), bad = [];
  for (const { x, z, heading: h } of [...data.lanterns, ...data.plates]) {
    const nx = Math.sin(h), nz = -Math.cos(h), beside = (d) => [-0.95, 0.95].map((t) => at(x + nx * d - nz * t, z + nz * d + nx * t)), [a, b] = beside(-0.33);   // half a metre past the corner, on both sides
    if (beside(0.27).some((f) => f.length)) continue;     // an inner corner: another part of the house stands forward there
    if (a.some((f) => b.some((g) => f !== g && f.id === g.id && !b.includes(f) && !a.includes(g)))) bad.push([+x.toFixed(1), +z.toFixed(1)]);
  }
  assert.deepEqual(bad, []);
});

test('wall coping stays level over a ramp cut and follows a plain slope', async () => {
  const { levelCoping } = await import('../src/world/props/strips.js');
  const run = (ys) => ys.slice(1).map((yb, i) => ({ ax: i * 2, az: 0, ya: ys[i], bx: i * 2 + 2, bz: 0, yb }));
  assert.deepEqual(levelCoping(run([4, 4, 3, 3, 4, 4])).flat(), Array(10).fill(4));
  assert.deepEqual(levelCoping(run([1, 2, 3, 4])), [[1, 2], [2, 3], [3, 4]]);
});

test('benches stand level: every foot reaches the ground (legs run 0.35 m below; shelters: test/shelters.test.js)', async () => {
  const hf = await Heightfield.load();
  const g = (x, z) => hf.getHeight(x, z);
  const worst = (items, feet) => items.map((it) => {
    const c = Math.cos(it.heading), s = Math.sin(it.heading), y = g(it.x, it.z);
    return { it, d: Math.max(...feet.map(([u, v]) => y - g(it.x + u * c - v * s, it.z + u * s + v * c))) };
  }).filter((k) => k.d > 0).sort((a, b) => b.d - a.d);
  const b = worst(data.benches, [[-0.78, -0.2], [0.78, -0.2], [-0.78, 0.26], [0.78, 0.26]]);
  // a re-baked terrain may shift a few spots: re-run pipeline/props/build.py when this fails
  assert.ok(b.filter((k) => k.d > 0.35).length <= 3, `benches with a foot in the air: ${b.slice(0, 5).map((k) => `${k.it.x.toFixed(1)},${k.it.z.toFixed(1)} ${k.d.toFixed(2)}`)}`);
});

test('one stop totem per stop name within 15 m', () => {
  for (const [i, a] of data.stops.entries()) {
    for (const b of data.stops.slice(i + 1)) assert.ok(a.name !== b.name || Math.hypot(a.x - b.x, a.z - b.z) >= 15, `${a.name} twice at ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
  }
});

test('a mapped fountain stays in the game also on a spot kept clear of other furniture (w19)', () => {
  for (const [name, x, z] of [['Rue du Maupas', -504.8, -1054.7], ['Avenue de Georgette', 152.2, -536.5]]) {
    const d = Math.min(...data.fountains.map((f) => Math.hypot(f.x - x, f.z - z)));
    assert.ok(d < 4.5, `${name}: the nearest fountain is ${d.toFixed(1)} m away`);
  }
});

test('benches and drinking fountains stand beside a path, not on it', () => {
  const near = (x, z, reach) => {
    const hits = [];
    for (const w of roads.ways) {
      if (w.tunnel || w.bridge || w.area) continue;
      for (const p of pieces(w)) {
        const d = edgeGap(p, x, z) + p.half;
        if (d < Math.max(reach, p.half + 0.4)) hits.push([d, p.half]);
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
  const streets = ways.flatMap(pieces);
  for (const s of data.stops) {
    let dh = Infinity;       // the best level street within reach of the totem
    for (const p of streets) {
      const { x0: ax, z0: az, x1: bx, z1: bz } = p;
      if (edgeGap(p, s.x, s.z) > 4.5) continue;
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

test('traffic lights: no head in a wall or in a bank (w19)', async () => {
  const hf = await Heightfield.load();
  const { walls } = JSON.parse(new TextDecoder().decode(await assets.loadBinary('walls/walls.json.gz')));
  const bad = [];
  for (const s of [...data.signals, ...data.peds]) {
    const y = hf.getHeight(s.x, s.z), at = `${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
    for (const { p } of walls) for (let i = 4; i + 3 < p.length; i += 4) {
      if (Math.max(p[i - 1], p[i + 3]) > y + 1 && segDist(s.x, s.z, p[i - 4], p[i - 3], p[i], p[i + 1]) < 0.4) { bad.push(`wall: ${at}`); break; }
    }
    // (steeper than any pavement: the heightfield climbs a wall in about 2 m)
    if ([0, 1, 2, 3, 4, 5, 6, 7].some((k) => hf.getHeight(s.x + 0.4 * Math.cos((k * Math.PI) / 4), s.z + 0.4 * Math.sin((k * Math.PI) / 4)) - y > 1)) bad.push(`bank: ${at}`);
  }
  assert.deepEqual(bad, []);
});

test('props: no post on the asphalt where a rounded kerb joins two streets (w19: 56 poles of the trolley wires, 52 road signs, 27 pedestrian lights, 22 lamps)', async () => {
  const { Corner } = await import('../src/world/roads/edges.js');
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
  const corners = read('roads/render.json').corners.map((r) => new Corner(r)).filter((c) => c.open), P = parseProps(read('props/props.json')), W = read('traffic/wires.json').poles;
  const posts = ['lamps', 'signals', 'peds', 'roadsigns', 'signs', 'stops', 'hydrants', 'bins', 'postboxes'].flatMap((k) => P[k].map((q) => [k, q.x, q.z]));
  for (let i = 0; i < W.length; i += 4) posts.push(['wire pole', W[i], W[i + 1]]);
  assert.ok(corners.length > 300 && posts.length > 2500, `${corners.length} corners, ${posts.length} posts`);
  const on = posts.filter(([, x, z]) => corners.some((c) => Math.abs(x - c.x) < 32 && Math.abs(z - c.z) < 32 && c.drives(x, z) && Math.hypot(x - c.cx, z - c.cz) > c.R + 0.1));
  assert.deepEqual(on.map(([k, x, z]) => `${k} (${x}, ${z})`), []);
});

test('garden walls: no slit of daylight at a bend, none under the coping (w20)', () => {
  const at = (chunks, near, up) => { // the corners of all upright faces near a place, at a height
    const out = new Set();
    for (const c of chunks.values()) for (let i = 0; i < c.pos.length; i += 3) if (Math.abs(c.nor[i + 1]) < 0.1 && Math.hypot(c.pos[i] - near[0], c.pos[i + 2] - near[1]) < 0.6 && Math.abs(c.pos[i + 1] - up) < 1e-6) out.add(`${c.pos[i].toFixed(3)},${c.pos[i + 2].toFixed(3)}`);
    return [...out];
  };
  const L = buildWalls([{ height: 1.4, pts: [[0, 0], [5, 0], [5, 5]] }], () => 0);
  assert.equal(at(L, [5, 0], 1.51).length, 4, 'both pieces share the corners of their faces (2) and of the lip of their coping (2), at the very top');
  assert.equal(at(L, [5, 0], -0.5).length, 2);
  const ring = buildWalls([{ height: 1.4, pts: [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]] }], () => 0);
  assert.equal(at(ring, [0, 0], -0.5).length, 2, 'a wall all round is closed where it began');
  const back = buildWalls([{ height: 1.4, pts: [[0, 0], [5, 0], [0.5, 1]] }], () => 0);
  assert.ok(at(back, [5, 0], -0.5).length >= 4, 'a hairpin: both ends closed instead of a spike');
  for (const c of [L, ring, back]) for (const q of c.values()) for (let i = 0; i < q.pos.length; i += 3) assert.ok(Math.abs(q.pos[i]) < 6.1 && Math.abs(q.pos[i + 2]) < 6.1, 'no spike');
});

/** Outlines of the houses, each with the box round it, and how many of n × n points of a thing (from a to b along itself, d to both sides) lie in one of them. */
const houses = async () => parseFootprints(await loadMaybeGz(assets, FOOTPRINTS_FILE)).map((r) => { let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < r.ring.length; i += 2) { x0 = Math.min(x0, r.ring[i]); x1 = Math.max(x1, r.ring[i]); z0 = Math.min(z0, r.ring[i + 1]); z1 = Math.max(z1, r.ring[i + 1]); } return { ...r, box: [x0, x1, z0, z1] }; });
function inWalls(rings, { x, z, heading = 0 }, a, b, d, n = 8) {
  const near = rings.filter(({ box: [x0, x1, z0, z1] }) => x > x0 - 2 && x < x1 + 2 && z > z0 - 2 && z < z1 + 2), c = Math.cos(heading), s = Math.sin(heading); let k = 0;
  if (near.length) for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = a + ((b - a) * i) / n, v = -d + (2 * d * j) / n; if (near.some((r) => pointInRing(x + u * c - v * s, z + u * s + v * c, r.ring))) k++; }
  return k;
}

test('rows of bicycles stand before the walls of houses, not half inside them', async () => {
  // (w36: 15 of 128; the map has a point, the row is 2.1 m wide and its bicycles are 1.76 m long)
  const rings = await houses(), WIDE = [[-0.88, 1.12], [-1.12, 0.88], [-0.77, 1.12]]; assert.ok(data.racks.length > 100, `${data.racks.length} rows`);
  assert.deepEqual(data.racks.filter((q) => inWalls(rings, q, ...WIDE[q.variant], 0.83)).map(({ x, z }) => `(${x.toFixed(1)}, ${z.toFixed(1)})`), []);
});

test('nothing else on the streets stands in the wall of a house: no lamp, bench, hydrant, bin, post box ...', async () => {
  // (w36: 13 lamps, 8 benches and 7 other things; half their length and depth in m; a post whose place laser or photo shows stays there: posts.json)
  const seen = JSON.parse(fs.readFileSync(new URL('../pipeline/props/posts.json', import.meta.url)));
  const rings = await houses(), HALF = { lamps: [0.08, 0.08], benches: [0.85, 0.3], bins: [0.18, 0.18], ticketm: [0.35, 0.25], meters: [0.12, 0.12], hydrants: [0.12, 0.12], postboxes: [0.2, 0.15], recycling: [0.8, 0.5], tables: [0.7, 0.7], planters: [0.35, 0.35], signals: [0.08, 0.08], peds: [0.06, 0.06], roadsigns: [0.05, 0.05], stops: [0.06, 0.06], signs: [0.08, 0.08] }, bad = [];
  for (const [k, [a, d]] of Object.entries(HALF)) { assert.ok(data[k].length > 5, k); for (const q of data[k]) if (inWalls(rings, q, -a, a, d) && !seen.some((t) => t.k === (k === 'lamps' ? 'lamp' : k) && Math.hypot(t.to[0] - q.x, t.to[1] - q.z) < 0.15)) bad.push(`${k} (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`); }
  assert.deepEqual(bad, []);
});
