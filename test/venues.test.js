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
import { standing } from '../src/world/props/museum-square.js';
import { loadWorld } from '../src/robot/load-world.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url));
const json = (p) => JSON.parse(read(p));
const gz = (p) => { const b = zlib.gunzipSync(read(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const src = json('pipeline/signs/venues.json');
const built = fs.existsSync(new URL('../public/data/venues/venues.json', import.meta.url)) ? json('public/data/venues/venues.json') : null;
const need = { skip: built ? false : 'public/data/venues/venues.json is not built (node pipeline/signs/venues.mjs)' };

test('45 to 70 places, each with its place on the map, a name and sources for what is said about it', () => {
  assert.ok(src.venues.length >= 45 && src.venues.length <= 70, `${src.venues.length}`);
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

test('laying out: a table keeps clear of what stands on the square already', () => {
  const blocked = obstacles({ ways: [], rings: [], trees: [], things: [[0, 0, 1.5]], ground: () => 0 }), rec = [{ id: 'a', name: 'A', at: [0.6, 0], terrace: { tables: [[0.6, 0, 0.6, 0, 1]], set: { kind: 'bistro', table: '#ffffff', chair: '#ffffff' } } }];
  const [s] = layOut(rec, { blocked, ground: () => 0, wall: () => null, onDeck: () => false }).data.seats;
  assert.ok(s && Math.hypot(s[0], s[1]) > 1.5 + SEAT_R.bistro - 0.02, `${s}`);
});

test('laying out: a parasol stands turned as its record says, one without a word along its row', () => {
  const env = { blocked: obstacles({ ways: [], rings: [], trees: [], ground: () => 0 }), ground: () => 0, wall: () => null, onDeck: () => false }, set = { kind: 'bistro', table: '#ffffff', chair: '#ffffff' };
  const turns = (parasols) => layOut([{ id: 'a', name: 'A', at: [0, 0], terrace: { parasols, set } }], env).data.parasols.map((p) => p[2]);
  assert.deepEqual(turns([[0, 0, 3, 'sq', '#ffffff', 58], [6, 0, 3, 'sq', '#ffffff']]), [58, 0]);
});

test('laying out: a pot at the foot of a wall stays down there, or is left out: it does not go up to the street', () => {
  const step = (x) => (x > 5 ? 9 : 0), walk = (x) => [{ id: 1, kind: 'footway', width: 2, pts: [x, -50, x, 50] }];
  const env = (ways) => ({ blocked: obstacles({ ways, rings: [], trees: [], ground: step }), ground: step, wall: () => null, onDeck: () => false });
  const rec = [{ id: 'a', name: 'A', at: [0, 0], terrace: { tables: [[-0.5, 0, -0.5, 0, 1]], palms: [[4.8, 0]], set: { kind: 'bistro', table: '#ffffff', chair: '#ffffff' } } }];
  const free = layOut(rec, env([])).data.palms;
  assert.equal(free.length, 1);
  assert.ok(free[0][0] < 5, `${free[0]}`);
  const full = layOut(rec, env(walk(3.3)));                     // the walkway takes the last metres before the wall
  assert.deepEqual(full.data.palms, []);
  assert.ok(full.log.some((l) => l.startsWith('a: no room at 4.8, 0')), full.log.join());
});

test('tables and pots stand on their terrace, none metres above or below what is next to it', need, async () => {
  const { heightfield: hf } = await loadWorld(), v = parseVenues(built), odd = [];
  const foot = (x, z) => Math.min(...[[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([a, b]) => hf.getHeight(x + a, z + b)));   // where the drawing stands it
  let n = 0;
  for (const q of v.venues) {
    const all = ['seats', 'planters', 'palms', 'bars', 'sails'].flatMap((k) => { const [a, m] = q.from[k] ?? [0, 0]; return v[k].slice(a, a + m).map((p) => ({ k, x: p.x, z: p.z, y: p.y ?? foot(p.x, p.z) })); });
    if (all.length < 4) continue;
    for (const a of all) {
      const by = all.filter((b) => b !== a).map((b) => [Math.hypot(b.x - a.x, b.z - a.z), b.y]).sort((b, c) => b[0] - c[0]).slice(0, 3).map((b) => b[1]).sort((b, c) => b - c)[1];
      n++;
      if (Math.abs(a.y - by) > 2) odd.push(`${q.id}: ${a.k} ${a.x}, ${a.z}: ${(a.y - by).toFixed(1)} m`);
    }
  }
  assert.ok(n > 300, `${n} looked at`);
  assert.deepEqual(odd, []);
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

test('no table and no parasol stands in a slab, a lamp or the engine on the square of the museums', need, () => {
  const v = parseVenues(built), S = standing(), bad = [];
  assert.ok(S.length > 30);
  for (const s of v.seats) for (const [x, z, r] of S) if (Math.hypot(s.x - x, s.z - z) < r + SEAT_R[s.kind] - 0.05) bad.push(`table ${s.x}, ${s.z} at ${x}, ${z}`);
  for (const p of v.parasols) for (const [x, z, r] of S) if (Math.hypot(p.x - x, p.z - z) < r + 0.3) bad.push(`parasol ${p.x}, ${p.z} at ${x}, ${z}`);
  assert.deepEqual(bad, []);
});

test('the square parasols on the square of the museums stand as the aerial photo of 2023 shows them: each turned its own way, the middle within 0.3 m', need, () => {
  const v = parseVenues(built), white = [[-728.6, -494.9, 58], [-730.6, -491.8, 23], [-726.3, -489.5, 48], [-729.4, -488.4, 6], [-723.8, -487, 41], [-720.7, -485.3, 40], [-727, -484.5, 13], [-724.1, -483, 1], [-718.4, -481.7, 60],
    [-672.2, -454.8, 21], [-664.6, -457.1, 73], [-661.5, -451.1, 23], [-652.6, -450.7, 88], [-647.1, -447.7, 20]], yellow = [[-667.9, -454.8, 18], [-664.1, -453.5, 19], [-657.5, -451.2, 20]];
  for (const [x, z, h] of [...white, ...yellow]) {
    const p = v.parasols.find((q) => Math.hypot(q.x - x, q.z - z) < 0.3); assert.ok(p && !p.round, `parasol at ${x}, ${z}`);
    const d = Math.abs(((((p.h * 180) / Math.PI - h) % 90) + 135) % 90 - 45); assert.ok(d < 4, `${x}, ${z}: turned ${(p.h * 180) / Math.PI}, not ${h}`);
  }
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
