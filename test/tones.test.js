// How pale the asphalt lies (w20): old streets are pale, new ones dark, as in the aerial photo; a path across a yard of one surface is only a line on the map
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { buildRoads, polyline } from '../src/world/roads/build.js';
import { TONES_FILE, streetTones, unpackTones } from '../src/world/roads/tones.js';

const [buf, roads, render, hf] = await Promise.all([assets.loadBinary(TONES_FILE), assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), Heightfield.load()]);
const T = unpackTones(buf), at = (x, z) => T.tones[Math.round((z - hf.meta.z0) / 2) * T.cols + Math.round((x - hf.meta.x0) / 2)] / 100;
const inside = (x, z) => Math.abs(x) < 1245 && Math.abs(z) < 1495;

test('the usual grey is the middle of the streets, one in five is clearly darker or paler', () => {
  assert.deepEqual([T.cols, T.rows], [hf.meta.cols, hf.meta.rows]);
  const v = [], q = {};
  for (const w of roads.ways) {
    if (!w.e || w.tunnel) continue;
    const pl = polyline(w.pts);
    for (let s = 2; s < pl.L; s += 4) { pl.at(s, q); if (inside(q.x, q.z)) v.push(at(q.x, q.z)); }
  }
  v.sort((a, b) => a - b);
  const p = (k) => v[Math.floor(v.length * k)];
  assert.ok(v.length > 20_000 && p(0.5) > 0.94 && p(0.5) < 1.08, `${v.length} places, middle ${p(0.5)}`);
  assert.ok(p(0.1) < 0.84 && p(0.9) > 1.2, `${p(0.1)} … ${p(0.9)}`);
  assert.ok(v[0] >= 0.56 && v[v.length - 1] <= 1.72, `${v[0]} … ${v[v.length - 1]}`);
});

test('four streets looked at on the photo', () => {
  for (const [name, x, z] of [['Avenue Frédéric-César-de-La-Harpe', -628, 385], ['Chemin de Beau-Rivage', -322, 599]]) assert.ok(at(x, z) < 0.8, `${name}: new and dark, ${at(x, z)}`);
  for (const [name, x, z] of [['Chemin de Bellevue', 919, -677], ['Avenue Jolimont', 633, -1030]]) assert.ok(at(x, z) > 1.25, `${name}: old and pale, ${at(x, z)}`);
});

test('a street keeps its tone from joint to joint: no more than one step in thirty metres', () => {
  let steps = 0, metres = 0; const q = {};
  for (const w of roads.ways) {
    if (!w.e || w.tunnel || w.kind === 'service') continue;
    const pl = polyline(w.pts); let was = 0;
    for (let s = 8; s < pl.L - 8; s += 2) { pl.at(s, q); if (!inside(q.x, q.z)) { was = 0; continue; } const t = at(q.x, q.z); if (was && Math.abs(t - was) > 0.06) steps++; was = t; metres += 2; }
  }
  assert.ok(metres / steps > 30, `${steps} steps in ${metres} m`);
});

test('the picture lies on the map, and until it is there every street has the usual grey', async () => {
  const u = streetTones({ THREE, assets, heightfield: hf });
  assert.equal(u.uRoadTones.value.image.data[0], 100);
  for (let i = 0; i < 50 && u.uRoadTones.value.image.width === 1; i++) await new Promise((r) => setTimeout(r, 20));
  const { image: { data, width, height } } = u.uRoadTones.value, a = u.uRoadTonesAt.value;
  for (const [x, z] of [[-26, -381], [633, -1030], [-322, 599]]) assert.equal(data[Math.floor((z - a.y) * a.w * height) * width + Math.floor((x - a.x) * a.z * width)] / 100, at(x, z));
});

test('no path is drawn as a band across a yard of one surface', async () => {
  const yards = Object.entries(render.yards ?? {}), by = new Map(roads.ways.map((w) => [String(w.id), w]));
  assert.ok(yards.length > 400, `${yards.length} paths`);
  for (const [id, runs] of yards) { const w = by.get(id), L = polyline(w.pts).L; assert.ok((['footway', 'path', 'cycleway', 'pedestrian'].includes(w.kind) || (w.kind === 'service' && w.e)) && runs.every(([a, b]) => a >= 0 && b <= L + 0.6 && b - a > 2), `${id}: ${JSON.stringify(runs)} of ${L}`); }
  const some = yards.filter(([id]) => ['asphalt', null, undefined].includes(by.get(id).surface)).slice(0, 60).map(([id]) => by.get(id)), q = {};
  const drawn = async (hints) => {      // (without the islands of the streets: one stands where a path ends at the Place du Tunnel)
    const { geos } = await buildRoads({ roads: { ...roads, ways: some }, render: { ...hints, islands: [], rings: [], domes: [] }, bridges: null, areaData: null, hf, markings: null }), out = [];
    for (const g of [geos.asphalt, geos.sidewalk]) { const { position: P, index: I } = g.arrays(); for (let i = 0; i < I.length; i += 3) out.push([I[i], I[i + 1], I[i + 2]].reduce((c, v) => [c[0] + P[3 * v] / 3, c[1] + P[3 * v + 2] / 3], [0, 0])); }
    let n = 0;
    for (const w of some) { const pl = polyline(w.pts); for (const [a, b] of render.yards[w.id]) { if (b - a < 5) continue; pl.at((a + b) / 2, q); if (out.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < Math.min(1.2, w.width / 2))) n++; } }
    return n;
  };
  const before = await drawn({ ...render, yards: {} }), now = await drawn(render);
  assert.ok(before > 20 && now === 0, `bands at ${now} yards, ${before} without the table`);
  // nor a stub of its first metre where the yard begins with the way (report 127: a dark patch before the stair of the Place de la Madeleine)
  const { geos } = await buildRoads({ roads: { ...roads, ways: [by.get('614748454')] }, render, bridges: null, areaData: null, hf, markings: null });
  const [x0, z0, x1, z1] = by.get('614748454').pts, stub = [geos.asphalt, geos.sidewalk].flatMap((g) => { const { position: P, index: I } = g.arrays(), c = []; for (let i = 0; i < I.length; i += 3) c.push([0, 2].map((o) => (P[3 * I[i] + o] + P[3 * I[i + 1] + o] + P[3 * I[i + 2] + o]) / 3)); return c; })
    .filter(([x, z]) => Math.hypot(x - x0 - (x1 - x0) * 0.1, z - z0 - (z1 - z0) * 0.1) < 1.6);
  assert.equal(stub.length, 0, `${stub.length} triangles at its start`);
});

test('nor is a sidewalk mapped as a line a band in the middle of a pavement or a square of one surface (w20: 4 km of them, dark on pale)', () => {
  const by = new Map(roads.ways.map((w) => [String(w.id), w])), n = Object.keys(render.yards).filter((id) => by.get(id).footway === 'sidewalk');
  assert.ok(n.length > 300, `${n.length} sidewalks`);
  // (the first runs past the station square)
  for (const id of [995959770, 713470229, 919950546, 864114852]) assert.ok((render.yards[id] || []).some(([a, b]) => b - a > 8), `way ${id}`);
});

test('no scrap of a path is left on a square or a pavement where the rest of it is not drawn (w20: 500 dark patches of a metre or two)', () => {
  const by = new Map(roads.ways.map((w) => [String(w.id), w]));
  const scraps = Object.entries(render.yards).flatMap(([id, runs]) => [runs[0][0], polyline(by.get(id).pts).L - runs.at(-1)[1]]).filter((d) => d > 0.3 && d < 2);
  assert.ok(scraps.length < 70, `${scraps.length} scraps at the ends of paths`);
  assert.ok(render.yards[995959770].some(([a, b]) => a < 421 && b > 442), 'the west corner of the station square is one pavement');
});
