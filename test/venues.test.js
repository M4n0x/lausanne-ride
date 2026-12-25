// The best-known bars, cafés and restaurants: every fact has a source, the signs hang on the right house front, and the
// terraces leave lanes, crossings, stairs and trees free.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseVenues, chairsOf, SEAT_R, ownFronts, overOwn } from '../src/world/venues/format.js';
import { obstacles, layOut, laneHalf } from '../pipeline/signs/venues.mjs';
import { parseTrees } from '../src/world/trees/format.js';
import { parseSigns } from '../src/world/signs/format.js';
import { parseFootprints } from '../src/world/buildings/colliders.js';
import { findPlaces, placeList } from '../src/ui/report/places.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { parseProps } from '../src/world/props/format.js';
import { registerColliders } from '../src/world/venues/colliders.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url));
const json = (p) => JSON.parse(read(p));
const gz = (p) => { const b = zlib.gunzipSync(read(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const src = json('pipeline/signs/venues.json');
const built = fs.existsSync(new URL('../public/data/venues/venues.json', import.meta.url)) ? json('public/data/venues/venues.json') : null;
const need = { skip: built ? false : 'public/data/venues/venues.json is not built (node pipeline/signs/venues.mjs)' };

test('45 to 60 places, each with its place on the map, a name and sources for what is said about it', () => {
  assert.ok(src.venues.length >= 45 && src.venues.length <= 60, `${src.venues.length}`);
  assert.equal(new Set(src.venues.map((v) => v.id)).size, src.venues.length);
  assert.equal(new Set(src.venues.map((v) => v.osm)).size, src.venues.length);
  for (const v of src.venues) {
    assert.match(v.osm, /^[nw]\d+$/, v.id);
    assert.ok(v.name && Math.abs(v.at[0]) < 1249 && Math.abs(v.at[1]) < 1499, v.id);
    for (const [k, list] of Object.entries(v.sources)) for (const s of list) assert.ok(src.sources[s] || /^https?:\/\//.test(s), `${v.id}: ${k}: ${s}`);
    if (v.terrace) assert.ok(v.sources.terrace || v.general.some((g) => /table/.test(g)), `${v.id}: where does the terrace come from?`);
    assert.ok(v.special.length || v.general.length, `${v.id}: says neither what is its own nor what is general`);
  }
});

test('laying out: a table on a lane moves off it, one that cannot is left out', () => {
  const way = (id, pts, o = {}) => ({ id, kind: 'residential', width: 6, pts, ...o });
  const env = (ways) => ({ blocked: obstacles({ ways, rings: [], trees: [], ground: () => 0 }), ground: () => 0, wall: () => null, onDeck: () => false });
  const rec = (x, z) => [{ id: 'a', name: 'A', at: [x, z], terrace: { tables: [[x, z, x, z, 1]], set: { kind: 'bistro', table: '#ffffff', chair: '#ffffff' } } }];
  const one = layOut(rec(0, 3.2), env([way(1, [-50, 0, 50, 0])]));
  assert.equal(one.data.seats.length, 1);
  assert.ok(Math.abs(one.data.seats[0][1]) >= laneHalf({ kind: 'residential', width: 6 }) + SEAT_R.bistro - 0.02, `${one.data.seats[0]}`);
  assert.equal(layOut(rec(0, 0), env([way(1, [-50, 0, 50, 0])])).data.seats.length, 0);
  assert.equal(laneHalf({ kind: 'footway', footway: 'crossing', width: 2 }), 1.6);
});

test('no table, planter or post stands in a lane, on a crossing, on stairs, in a house or in a tree', need, () => {
  const v = parseVenues(built);
  const ways = json('public/data/roads/roads.json').ways;
  const rings = parseFootprints(gz('public/data/buildings/footprints.bin.gz')), trees = parseTrees(gz('public/data/trees/trees.bin.gz'));
  const blocked = obstacles({ ways, rings, trees, ground: () => 0 });
  const bad = [];
  for (const s of v.seats) if (s.y === undefined) { const b = blocked(s.x, s.z, SEAT_R[s.kind] - 0.05); if (b) bad.push(`table ${s.x}, ${s.z}: ${b}`); }
  for (const p of [...v.planters, ...v.palms]) { const b = blocked(p.x, p.z, 0.35); if (b) bad.push(`planter ${p.x}, ${p.z}: ${b}`); }
  // a canopy hangs over 2 m high: only a trunk may not go through it
  for (const p of v.parasols) for (const t of trees) if (Math.hypot(p.x - t.x, p.z - t.z) < 0.6) bad.push(`parasol ${p.x}, ${p.z} in a tree`);
  assert.deepEqual(bad, []);
});

test('street furniture keeps off the terraces', need, () => {
  const v = parseVenues(built), p = parseProps(json('public/data/props/props.json')), bad = [];
  for (const k of ['tables', 'planters', 'benches', 'racks', 'bins']) for (const q of p[k]) for (const s of v.seats) if (Math.hypot(q.x - s.x, q.z - s.z) < 0.9) bad.push(`${k} at ${s.x}, ${s.z}`);
  assert.deepEqual(bad, []);
});

test('chairs stand round the table and look at it', need, () => {
  for (const s of parseVenues(built).seats) for (const c of chairsOf(s)) {
    const d = Math.hypot(c.x - s.x, c.z - s.z);
    assert.ok(d > 0.5 && d < 0.95, `${d}`);
    assert.ok(Math.hypot(c.x + Math.sin(c.h) * 0.6 - s.x, c.z - Math.cos(c.h) * 0.6 - s.z) < d, 'the guest turns the back on the table');
  }
});

test('the sign of each place hangs within reach of its door', need, () => {
  const g = parseSigns(gz('public/data/signs/signs.bin.gz'));
  const signs = Array.from(g.x, (x, i) => ({ x, z: g.z[i] })), missing = [];
  for (const v of src.venues) {
    const spots = [...(v.sign ? [v.door ?? v.at] : []), ...(v.signs ?? []).map((s) => s.at)];
    for (const [x, z] of spots) if (!signs.some((s) => Math.hypot(s.x - x, s.z - z) < 9)) missing.push(v.id);
  }
  assert.deepEqual(missing, []);
});

test('"Go to" finds them by name', () => {
  const list = placeList({ venues: src.venues.map((v) => ({ name: v.name, address: v.address, x: v.at[0], z: v.at[1] })) });
  for (const [q, name] of [['grutli', 'Café du Grütli'], ['arches', 'Les Arches'], ['pointu', 'Le Pointu'], ['eveche', "Le Café de l'Evêché"], ['lacustre', 'Le Lacustre']]) assert.equal(findPlaces(list, q)[0]?.name, name);
});

test('small to load, solid to ride into', need, async () => {
  assert.ok(zlib.gzipSync(read('public/data/venues/venues.json')).length < 12000);
  const world = new CollisionWorld();
  const n = await registerColliders(world, { assets: { loadJSON: async (f) => json(`public/data/${f}`) }, heightfield: { getHeight: () => 0 } });
  assert.ok(n.tables > 0.95 * built.seats.length, `${n.tables} of ${built.seats.length}`);
});

test('no general awning hangs where a place has its own (À la Bossette, Le Vaudois)', need, () => {
  const b = new DataView(gz('public/data/buildings/details.bin.gz')), own = ownFronts(built), twice = [];
  assert.ok(own.length >= 5, `${own.length} fronts and awnings`);
  for (let i = 0; i < b.getUint32(4, true); i++) {
    const o = 8 + 24 * i, f = (k) => b.getFloat32(o + k, true);
    if (b.getUint8(o + 20) === 1 && own.some((q) => overOwn(q, f(0), f(8), f(12), f(16)))) twice.push(`${f(0).toFixed(1)}, ${f(8).toFixed(1)}`);
  }
  assert.deepEqual(twice, []);
});
