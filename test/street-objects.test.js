// The small things of the street (w19): cash machines, taxi ranks, gates, signs of the car parks ... pipeline/props/objects.py, src/world/props/street-models.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseProps } from '../src/world/props/format.js';
import { PARK, parkPoint } from '../src/world/props/parks.js';
import { STREET_MODELS } from '../src/world/props/street-models.js';
import { buildModel } from '../src/world/props/geometry.js';
import { layout } from '../src/world/props/text.js';
import { loadWorld } from '../src/robot/load-world.js';
import { parseDetails } from '../src/world/buildings/details.js';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url));
const data = parseProps(JSON.parse(read('public/data/props/props.json'))), mapped = JSON.parse(read('pipeline/props/objects.json'));
const roads = JSON.parse(read('public/data/roads/roads.json')).ways, things = data.park.filter((p) => STREET_MODELS[p.kind]);
const of = (k) => things.filter((p) => p.kind === k);
const WALL = ['cashMachine', 'defibBox'];

test('of every kind most of what the map has is there', () => {
  const least = { airPost: 5, beachShower: 2, boomGate: 14, carShareSign: 27, cashMachine: 15, chargePost: 2, concreteBlock: 4, cycleFrame: 8, defibBox: 2, dogBags: 3, gateLeaf: 55, hikePost: 5, hospitalPost: 13, newsBox: 8, parcelLocker: 2, repairPost: 5, speedCamera: 2, taxiSign: 9, wcSign: 16 };
  for (const [k, n] of Object.entries(least)) assert.ok(of(k).length >= n, `${k}: ${of(k).length}, at least ${n}`);
  const near = mapped.filter((q) => q[0] === 'bollard' && data.bollards.some((p) => Math.hypot(p.x - q[1], p.z - q[2]) < 3)).length;
  assert.ok(near >= 155, `${near} mapped bollards have one within 3 m`);
  assert.ok(data.meters.length >= 20 && data.postboxes.length >= 57, `${data.meters.length} pay machines, ${data.postboxes.length} post boxes`);
});

test('each stands near its place on the map, or right where it was put by hand (places.json)', () => {
  const placed = JSON.parse(read('pipeline/props/places.json'));
  const far = { taxiSign: 9, carShareSign: 7, wcSign: 7, cashMachine: 7.3, defibBox: 6.3 };
  for (const p of things.filter((q) => q.kind !== 'carParkSign')) {
    if (placed.some((q) => q.k === p.kind && Math.hypot(q.x - p.x, q.z - p.z) < 0.02)) continue;
    const d = Math.min(...mapped.filter((q) => q[0] === p.kind).map((q) => Math.hypot(q[1] - p.x, q[2] - p.z)));
    assert.ok(d < (far[p.kind] ?? 6) + 0.1, `${p.kind} at ${p.x}, ${p.z}: ${d.toFixed(1)} m off`);
  }
});

test('the public car parks have a blue sign with their name', () => {
  const names = new Set(of('carParkSign').map((p) => p.text.split('|')[1]));
  assert.deepEqual([...names].sort(), ['Bellefontaine', 'Centre', 'Chauderon', 'Hôpitaux', 'Mon-Repos', 'Montbenon', "Port d'Ouchy", 'Riponne', 'Rôtillon', 'Saint-François'].sort());
  assert.ok(layout(data).height <= 4096, 'the lettering fits into its atlas');
  for (const p of things) assert.equal(!!p.text, !!PARK[p.kind].t, `${p.kind}: lettering`);
});

test('nothing twice: no two of a kind in the same place, none in another thing', () => {
  const posts = ['bins', 'bollards', 'signals', 'signs', 'planters', 'peds', 'roadsigns', 'stops', 'postboxes', 'ticketm', 'meters', 'hydrants', 'lamps'].flatMap((k) => data[k].map((p) => ({ k, ...p })));
  const bad = [];
  things.forEach((p, i) => {
    for (const q of things.slice(i + 1)) if (Math.hypot(p.x - q.x, p.z - q.z) < (p.kind === q.kind && !['gateLeaf', 'cashMachine', 'concreteBlock', 'newsBox', 'cycleFrame', 'bandPost', 'ringBollard', 'wastePost', 'wasteBell', 'clothesBin', 'tinBin', 'wheelBin'].includes(p.kind) ? 3 : 0.3)) bad.push(`${p.kind} and ${q.kind} at ${p.x}, ${p.z}`);
    for (const q of posts) if (Math.hypot(p.x - q.x, p.z - q.z) < 0.3) bad.push(`${p.kind} and ${q.k} at ${p.x}, ${p.z}`);
  });
  assert.deepEqual(bad, []);
});

test('none on a carriageway, none in the line one rides on, none before a house door', () => {
  const segs = roads.filter((w) => !w.tunnel && !w.bridge && !w.area && !w.indoor).flatMap((w) => Array.from({ length: w.pts.length / 2 - 1 }, (_, i) => [...w.pts.slice(2 * i, 2 * i + 4), w]));
  const raw = gunzipSync(read('public/data/buildings/details.bin.gz')), D = parseDetails(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), bad = [];
  // (the posts of the charging bays: parks.test.js measures the width they leave between the kerbs and on the pavement)
  for (const p of things) {
    const feet = /^(bandPost|ev[A-Z])/.test(p.kind) ? [] : PARK[p.kind].c.flatMap((q) => (q.length === 4 ? [[q[0], q[1]]] : [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]])).map(([u, v]) => parkPoint(p, u, v));
    for (const [x, z] of feet) for (const [ax, az, bx, bz, w] of segs) {
      if (Math.min(ax, bx) > x + 9 || Math.max(ax, bx) < x - 9 || Math.min(az, bz) > z + 9 || Math.max(az, bz) < z - 9) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1))), d = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
      if (d < 1.0) bad.push(`${p.kind} ${p.x},${p.z}: ${d.toFixed(2)} m from the middle of way ${w.id}`);
    }
    for (let i = 0; i < D.n; i++) if (D.kind[i] === 3 && Math.hypot(D.x[i] - p.x, D.z[i] - p.z) < (WALL.includes(p.kind) ? D.w[i] / 2 + 0.3 : 0.9)) bad.push(`${p.kind} ${p.x},${p.z} before a door`);
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('none in a house or in a landmark', async () => {
  const { world, heightfield } = await loadWorld();
  for (const id of ['props', 'park', 'fountain']) world.removeById(id);
  const inside = things.filter((p) => { const [x, z] = parkPoint(p, 0, -0.35 / p.sz); return world.insideSolid(x, z, heightfield.getHeight(x, z) + 0.3); });
  assert.deepEqual(inside.map((p) => `${p.kind} ${p.x}, ${p.z}`), []);
});

test('the models are small', () => {
  for (const k of Object.keys(STREET_MODELS)) { const n = buildModel(k, true).attributes.position.count / 3; assert.ok(n < 300, `${k}: ${n} triangles`); }
});
