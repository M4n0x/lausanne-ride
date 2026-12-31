// The Place du Tunnel as it has been since June 2024 (w19): planters, gravel and wood chips, the play hexagon, pavilion and deck. The numbers below are read off the laser
// survey of 2025, not off the plan of the game. Reads public/data. Run: node --test test/place-tunnel.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { parseProps } from '../src/world/props/format.js';
import { parkSolids, PARK } from '../src/world/props/parks.js';
import { TUNNEL, EDGES, PLAY } from '../src/world/props/tunnel.js';
import { buildModel } from '../src/world/props/geometry.js';
import { parseCover, pieceAt, inRing, KIND } from '../src/world/terrain/cover.js';
import { parsePlants } from '../src/world/grass/format.js';
import { decodeAreas } from '../src/world/roads/build.js';
import { dockLayout } from '../src/world/docks/layout.js';

const file = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)), data = parseProps(JSON.parse(file('props/props.json'))), roads = JSON.parse(file('roads/roads.json'));
const { world, heightfield: hf } = await loadWorld();
const one = (k) => { const l = data.park.filter((p) => p.kind === k); assert.equal(l.length, 1, `${l.length} of ${k}`); return l[0]; };
const HERE = (x, z) => x > 36 && x < 108 && z > -1316 && z < -1200;
/** m from a point to an outline */
const off = (ring, x, z) => Math.min(...ring.map(([ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
// corners, and the height of the planks at the first of them (m a.s.l.)
const SEEN = {
  tunnelBedA: [[[47.5, -1234.4], [52.7, -1236.4], [53.5, -1234.8], [51.6, -1229.1]], 512.7], tunnelBedB: [[[52.3, -1228.5], [60.6, -1223], [58.7, -1219.7]], 512.9], tunnelBedC: [[[60, -1217.8], [69.6, -1219.8], [69.4, -1214.1], [64.1, -1211.9]], 513],
  tunnelBedD: [[[68, -1206.6], [74.8, -1213.5], [76, -1212.3], [70.3, -1202.8]], 513.2], tunnelBedE: [[[84.4, -1252.9], [91.5, -1254.4], [90.6, -1249.4], [84.4, -1250.8]], 514.1], tunnelBedF: [[[63.3, -1246.4], [70.3, -1249.1], [70.5, -1245.2], [68.3, -1242.3]], 513.4],
  tunnelPlay: [[[81.3, -1239.5], [89.4, -1239.4], [84.7, -1230.2], [76.9, -1227], [74.7, -1230.8], [79.7, -1238]], 513.95],
};
const rings = () => Object.keys(SEEN).map((k) => parkSolids(one(k))[0].ring);
const solidAt = (x, z) => world.insideSolid(x, z, hf.getHeight(x, z));

test('Place du Tunnel: planters and play hexagon where the laser has them, as high as there, and solid', () => {
  for (const [k, [corners, top]] of Object.entries(SEEN)) {
    const [{ ring, h }] = parkSolids(one(k));
    for (const [x, z] of corners) assert.ok(Math.min(...ring.map((q) => Math.hypot(q[0] - x, q[1] - z))) < 0.5, `${k}: no corner at ${x}, ${z}`);
    const g = buildModel(k, true).attributes.position, [cx, cz] = corners[0]; let y = -Infinity;
    for (let i = 0; i < g.count; i++) if (Math.hypot(g.getX(i) + one(k).x - cx, g.getZ(i) + one(k).z - cz) < 0.35) y = Math.max(y, g.getY(i) + PARK[k].base);
    assert.ok(Math.abs(y - top) < 0.15, `${k}: planks up to ${y.toFixed(2)} for ${top}`); assert.ok(h > 0.4 && h < 1.7, `${k}: ${h} m`);
    const m = [0, 1].map((i) => corners.reduce((s, q) => s + q[i], 0) / corners.length); assert.ok(solidAt(...m), `${k} is not solid`);
    for (const [x, z] of corners) assert.ok(y - hf.getHeight(x, z) > 0.15 - 0.6 && PARK[k].base - 0.35 < hf.getHeight(x, z), `${k}: a gap under it at ${x}, ${z}`);
  }
});

test('Place du Tunnel: the pavilion and the deck in the north are solid, high enough and on the measured spot', () => {
  const p = one('tunnelPavilion'), roof = [[53.9, -1301.7], [55.5, -1303], [66.75, -1289.9], [65.3, -1289]], c = [0, 1].map((i) => roof.reduce((s, q) => s + q[i], 0) / 4);
  assert.ok(Math.hypot(p.x - c[0], p.z - c[1]) < 1, 'pavilion'); assert.ok(solidAt(p.x, p.z), 'the pavilion is not solid');
  const g = buildModel('tunnelPavilion', true).boundingBox ?? (() => { const q = buildModel('tunnelPavilion', true); q.computeBoundingBox(); return q.boundingBox; })();
  assert.ok(Math.abs(g.max.x - g.min.x - 17.2) < 0.4 && Math.abs(PARK.tunnelPavilion.base + g.max.y - 516.65) < 0.15, 'roof of 17.2 m, up to 516.65 m');
  const d = one('tunnelDeck'); assert.ok(Math.hypot(d.x - 45.9, d.z + 1306.9) < 0.6, 'deck'); assert.ok(solidAt(d.x, d.z), 'the deck is not solid');
  for (const k of ['tunnelPavilion', 'tunnelDeck']) for (const { ring } of parkSolids(one(k)).filter((s) => s.ring)) for (const [x, z] of ring) assert.ok(hf.getHeight(x, z) - PARK[k].base < 0.35, `${k}: the ground stands in it`);
});

test('Place du Tunnel: gravel, wood chips and soil on the ground, no asphalt drawn over them', () => {
  const cover = parseCover(gunzipSync(file('terrain/cover.bin.gz'))), raw = gunzipSync(file('roads/areas.bin.gz')), areas = decodeAreas(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const paved = (x, z) => Object.values(areas).some(({ xz, idx }) => { for (let i = 0; i < idx.length; i += 3) if (inRing([0, 1, 2].flatMap((k) => [xz[2 * idx[i + k]] / 20, xz[2 * idx[i + k] + 1] / 20]), x, z)) return true; return false; });
  assert.ok(paved(72, -1241.5), 'the asphalt between the islets is there');
  const spots = [[60, -1234, 'loose'], [66, -1222, 'loose'], [48, -1241.5, 'loose'], [80, -1222, 'loose'], [100, -1246, 'loose'], [80, -1249.8, 'loose'], [52, -1292, 'loose'], [51, -1233, 'bed'], [57, -1224.5, 'bed'], [65, -1216, 'bed'], [88, -1252, 'bed']];
  for (const [x, z, k] of spots) { assert.equal(pieceAt(cover, x, z)?.kind, KIND[k], `${k} at ${x}, ${z}`); assert.ok(!paved(x, z), `asphalt over the ${k} at ${x}, ${z}`); }
  const [r, g, b] = pieceAt(cover, 80, -1222).rgb; assert.ok(r > 1.4 * g && g > 1.4 * b, `wood chips are orange-brown: ${r}, ${g}, ${b}`);
});

test('Place du Tunnel: one rides over the gravel and the chips, and between the islets', () => {
  // (the third line runs under the canopies, between their posts: these stop a rider since w28)
  const lines = [[[62, -1240], [66, -1221.4]], [[61.5, -1238.5], [62.5, -1221.5]], [[80.5, -1223.6], [93, -1236.1]], [[38, -1236.8], [92, -1243.4]], [[72, -1240], [71.8, -1212]], [[50, -1282], [44, -1300]], [[57, -1279.5], [47.8, -1299.5]]];
  const stuck = [];
  for (const line of lines) for (const [[x, z], [x1, z1]] of [line, [...line].reverse()]) {
    const L = Math.hypot(x1 - x, z1 - z), s = createBikeState({ x, z, y: hf.getHeight(x, z), heading: Math.atan2(x1 - x, -(z1 - z)) }, world); let u = 0;
    for (let i = 0; i < 120 * 25 && u < L; i++) { stepBike(s, { throttle: 1, steer: 0, brake: 0, boost: false }, 1 / 120, world); u = ((s.x - x) * (x1 - x) + (s.z - z) * (z1 - z)) / L; }
    if (u < L) stuck.push(`${x}, ${z} -> ${x1}, ${z1}: ${u.toFixed(1)} of ${L.toFixed(1)} m, ${s.lastHit?.id}`);
  }
  assert.deepEqual(stuck, []);
});

test('Place du Tunnel: nothing of it stands on a street, no way leads through it, no bench or bin of the usual kind in a planter', () => {
  const own = data.park.filter((p) => HERE(p.x, p.z) && (TUNNEL[p.kind] || ['picnicTable', 'cycleFrame'].includes(p.kind))), bad = [];
  assert.ok(own.length > 40, `${own.length} things`);
  for (const w of roads.ways.filter((q) => !q.tunnel && !q.area && !q.steps)) for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [ax, az, bx, bz] = w.pts.slice(i, i + 4), foot = ['footway', 'path', 'pedestrian'].includes(w.kind), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; if (!HERE(x, z)) continue;
      for (const it of own) for (const { ring, circle } of parkSolids(it)) { const d = circle ? Math.hypot(x - circle[0], z - circle[1]) - circle[2] : inRing(ring.flat(), x, z) ? 0 : off(ring, x, z); if (d < (foot ? 0.7 : 1.5)) bad.push(`${it.kind} on way ${w.id}`); } }
  }
  assert.deepEqual([...new Set(bad)], []);
  assert.ok(!roads.ways.some((w) => w.id === 46881627), 'the bus drive of before, across the gravel field'); assert.equal(roads.ways.find((w) => w.id === 23405172).oneway, false, 'the street before the restaurant is two-way');
  const { cars } = JSON.parse(file('traffic/parked.json')), soft = JSON.parse(fs.readFileSync(new URL('../pipeline/cover/tunnel.json', import.meta.url))).pieces.map((p) => p.p.flat());
  for (let i = 0; i < cars.length; i += 4) { const x = cars[i] / 10, z = cars[i + 1] / 10; if (HERE(x, z)) assert.ok(!soft.some((r) => inRing(r, x, z)), `a car is parked on the gravel or in a planter at ${x}, ${z}`); }
  const R = rings();
  for (const k of ['benches', 'bins', 'planters', 'tables', 'racks', 'lamps', 'bollards']) for (const p of data[k]) if (HERE(p.x, p.z)) assert.ok(!R.some((r) => inRing(r.flat(), p.x, p.z)), `${k} in a planter at ${p.x}, ${p.z}`);
  assert.equal(own.filter((p) => p.kind.endsWith('Table')).length, 5, 'five picnic tables, none twice');
  assert.equal(data.benches.filter((b) => HERE(b.x, b.z) && b.z > -1256 && b.z < -1202).length, 0, 'the old benches of the map are still there');
});

test('Place du Tunnel: shrubs grow in the planters and nowhere on the gravel', () => {
  const seen = parsePlants(gunzipSync(file('grass/gardens.bin.gz'))).map((h) => [(h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2]).filter(([x, z]) => HERE(x, z) && z > -1256);
  assert.ok(seen.length > 60, `${seen.length} shrubs`);
  const R = rings(), loose = seen.filter(([x, z]) => !R.some((r) => inRing(r.flat(), x, z) || off(r, x, z) < 0.4) && !(z < -1250));
  assert.deepEqual(loose, []);
});

test('Place du Tunnel: six young trees stand in the soil of the planters and of the hexagon, no trunk in its planks or decks', async () => {
  const { parseTrees, TREES_FILE } = await import('../src/world/trees/format.js');
  const b = gunzipSync(file(TREES_FILE)), trees = parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), solids = Object.keys(SEEN).flatMap((k) => parkSolids(one(k)));
  const within = trees.filter((t) => solids.some(({ ring }) => inRing(ring.flat(), t.x, t.z)));
  assert.deepEqual(within.map((t) => `${t.x}, ${t.z}: ${t.height} m`).filter((q, i) => !(within[i].height < 5)), [], 'a big trunk in a planter'); assert.equal(within.length, 6);
  for (const t of within) {
    assert.ok(solids.some(({ bed }) => inRing(bed.flat(), t.x, t.z)), `not in soil: ${t.x}, ${t.z}`); assert.ok(solids.every(({ ring }) => off(ring, t.x, t.z) > 0.3), `in the planks: ${t.x}, ${t.z}`);
    assert.ok(t.height > 3 && t.height < 5, `${t.height} m`);      // (laser of 2025: 3.6 to 4.1 m)
  }
  // the plane trees round the islets, trunks off the laser: none lost to a bench or a crate, and the station of bicycles left the planters
  for (const [x, z] of [[43, -1242.9], [52.3, -1245.3], [63.8, -1248.4], [75.3, -1251.2], [85.1, -1253.7]]) assert.ok(trees.some((t) => t.height > 14 && Math.hypot(t.x - x, t.z - z) < 2), `no plane tree at ${x}, ${z}`);      // (2 m: a lamp or a sign beside it moves a trunk that far)
  assert.ok(!trees.some((t) => Math.hypot(t.x - 62.7, t.z + 1243.5) < 2), 'a trunk in the passage between the islets');
  const { docks } = JSON.parse(file('docks/docks.json')), dock = docks.find((d) => d.id === 'tunnel'), L = dockLayout(dock);
  for (const [x, z] of L.footprint(0.2)) assert.ok(!data.park.some((it) => HERE(it.x, it.z) && parkSolids(it).some(({ ring }) => ring && inRing(ring.flat(), x, z))), `the station of bicycles stands in something at ${x}, ${z}`);
});

test('Place du Tunnel: timber edges lie on the ground and stop nobody; light models', () => {
  for (const [k, { ring, h, open }] of Object.entries(EDGES)) {
    assert.deepEqual(parkSolids(one(k)), [], k);
    for (let i = 0; i < ring.length - (open ? 1 : 0); i++) for (let t = 0; t <= 1; t += 0.1) { const a = ring[i], b = ring[(i + 1) % ring.length], y = a[2] + (b[2] - a[2]) * t + h - hf.getHeight(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); assert.ok(y > 0.03 && y < 0.4, `${k}: ${y.toFixed(2)} m over the ground`); }
  }
  for (const [x, z, y] of [...PLAY.blue, ...PLAY.bed, ...PLAY.pale, ...PLAY.decks.flat()]) assert.ok(y > hf.getHeight(x, z), `the ground comes through the play hexagon at ${x}, ${z}`);
  let near = 0, far = 0;
  for (const k of Object.keys(TUNNEL)) { near += buildModel(k, true).attributes.position.count / 3; far += buildModel(k, false).attributes.position.count / 3; }
  assert.ok(near < 4500 && far < 1800, `${near} triangles, from afar ${far}`);
});
