// hero-gare: gare.json shape, local frame, model budgets per LOD, canopy columns on platforms, colliders in Node,
// and corridors: no collider wall crosses a way that runs through the station.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { buildCanopies } from '../src/world/hero-gare/canopy.js';
import { makeFrame, platformAt, canopyColumns } from '../src/world/hero-gare/layout.js';
import { squareSolids } from '../src/world/hero-gare/square.js';
import { registerColliders } from '../src/world/hero-gare/colliders.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url)));
const fr = makeFrame(D.frame);
const G = 447.4;
const p1 = platformAt(D, '1');
const env = { ground: () => G, south: (u) => { const p = p1(u); return p ? p[2] : G; } };

function build(lod) {
  const B = new Builder();
  const out = {};
  let worst = 0;
  for (const t of stationTasks(B, D, env, lod, out)) { const a = performance.now(); t(); worst = Math.max(worst, performance.now() - a); }
  buildCanopies(B, D, lod);
  return { B, out, worst };
}

test('data: ids, frame, station parts, platforms, canopies, colliders; size budget', () => {
  assert.deepEqual(D.ids, [1359, 1347, 2779, 2796, 2800, 3139]);   // (3139: a container of the building years, not there on the square of 2020)
  for (const k of ['wing', 'hall', 'eastPav', 'westPav']) {
    const p = D.station[k];
    assert.ok(p.u1 > p.u0 && p.vS > p.vN, k);
  }
  assert.ok(D.station.wing.u1 - D.station.wing.u0 > 200, 'the passenger building is ~215 m long');
  assert.ok(D.platforms.length >= 4 && D.canopies.length >= 4);
  assert.ok(D.colliders.walls.length > 50);
  assert.ok(fs.statSync(new URL('../public/data/hero-gare/gare.json', import.meta.url)).size < 300e3);
});

test('frame: toWorld / toLocal round trip', () => {
  for (const [u, v] of [[0, 0], [100, 20], [-50, 80], [214, -6]]) {
    const [x, z] = fr.toWorld(u, v);
    const [u2, v2] = fr.toLocal(x, z);
    assert.ok(Math.abs(u2 - u) < 1e-9 && Math.abs(v2 - v) < 1e-9);
  }
});

test('model: far and near LODs within budget, finite, few materials, small tasks', () => {
  const far = build('far'), near = build('near');
  assert.ok(far.B.triangles > 5e3 && far.B.triangles <= 40e3, `far ${far.B.triangles}`);
  assert.ok(near.B.triangles > far.B.triangles && near.B.triangles <= 250e3, `near ${near.B.triangles}`);
  for (const { B } of [far, near]) {
    assert.ok(Object.keys(B.parts).length <= 7, Object.keys(B.parts).join());
    for (const p of Object.values(B.parts)) {
      for (let i = 0; i < p.n * 3; i++) assert.ok(Number.isFinite(p.pos[i]));
      for (let i = 0; i < p.ni; i++) assert.ok(p.idx[i] < p.n);
    }
  }
  assert.ok(near.out.ceilings?.length > 0, 'marquee ceilings exported');
  assert.ok(near.worst < 200, `worst build task (generous: CI machines are loaded) ${near.worst.toFixed(1)} ms`);
});

test('canopy columns stand on platforms, clear of the edges', () => {
  const cols = canopyColumns(D);
  assert.ok(cols.length > 40);
  for (const c of cols) {
    const near = D.platforms.map((p) => platformAt(D, p.name)(c.u)).filter(Boolean)
      .some(([v, w]) => Math.abs(c.v - v) <= w / 2 - 0.75);
    assert.ok(near, `column at u ${c.u.toFixed(1)} v ${c.v.toFixed(1)} is off the platforms`);
    assert.ok(c.y1 > c.y0 + 2.5);
  }
});

test('colliders: register in Node (walls + columns)', async () => {
  let walls = 0, circles = 0;
  const world = {
    addWall(x0, z0, x1, z1, o) { assert.ok([x0, z0, x1, z1, o.yMin, o.yMax].every(Number.isFinite)); walls++; },
    addCircle(x, z, r, o) { assert.ok(r > 0 && o.yMax > o.yMin); circles++; },
  };
  const assets = { loadJSON: async () => D }, square = squareSolids();   // (the roofs and walls of the square in front stand on its ground, so a ground is needed)
  const r = await registerColliders(world, { assets, heightfield: { getHeight: () => 447 } });
  assert.equal(walls, D.colliders.walls.length + square.walls.length);
  assert.equal(circles, canopyColumns(D).length + square.circles.length);
  assert.deepEqual(r, { walls, columns: circles });
});

test('corridors: no wall crosses a way that runs through the station', () => {
  const roadsUrl = new URL('../public/data/roads/roads.json', import.meta.url);
  if (!fs.existsSync(roadsUrl)) return;
  const roads = JSON.parse(fs.readFileSync(roadsUrl, 'utf8'));
  const ids = new Set(D.colliders.corridors);
  const ways = roads.ways.filter((w) => ids.has(w.id));
  assert.ok(ways.length >= ids.size - 2, 'corridor ways still exist in roads.json');
  const cross = (a, b, c, d) => {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  };
  let hits = 0;
  for (const w of ways) {
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const a = [w.pts[i], w.pts[i + 1]], b = [w.pts[i + 2], w.pts[i + 3]];
      for (const [x0, z0, x1, z1] of D.colliders.walls) if (cross(a, b, [x0, z0], [x1, z1])) hits++;
    }
  }
  assert.equal(hits, 0);
});

test('indoor passages: doors at both ends, nothing in the vestibules of the hall (w17)', () => {
  const { walls, ceil, doors } = D.interior, H = D.station.hall;
  assert.ok(doors.length >= 6);
  const vest = (u, v) => u > H.u0 && u < H.u1 && (v < H.vN + 5 || v > H.vS - 5);
  for (const [ua, va, ub, vb] of [...walls, ...ceil]) assert.ok(!vest((ua + ub) / 2, (va + vb) / 2), `${ua}, ${va} stands in a vestibule`);
  // every edge of the ceiling's outline is a wall or a door: no way to look out into the hollow building
  const cells = new Set(), G = 0.5, key = (i, j) => `${i},${j}`;
  for (const [ua, va, ub] of ceil) for (let i = Math.round(ua / G); i < Math.round(ub / G); i++) cells.add(key(i, Math.round(va / G)));
  const edges = new Set();
  for (const [ua, va, ub, vb] of [...walls, ...doors]) {
    const flat = va === vb, a = Math.round((flat ? ua : va) / G), b = Math.round((flat ? ub : vb) / G), c = Math.round((flat ? va : ua) / G);
    for (let i = a; i < b; i++) edges.add(`${flat ? 'h' : 'v'}${flat ? key(i, c) : key(c, i)}`);
  }
  for (const k of cells) {
    const [i, j] = k.split(',').map(Number);
    for (const [n, e] of [[key(i, j - 1), `h${key(i, j)}`], [key(i, j + 1), `h${key(i, j + 1)}`], [key(i - 1, j), `v${key(i, j)}`], [key(i + 1, j), `v${key(i + 1, j)}`]]) {
      assert.ok(cells.has(n) || edges.has(e), `open edge at ${i * G}, ${j * G}`);
    }
  }
});
