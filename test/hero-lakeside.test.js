// hero-lakeside: Musée Olympique, Tour Haldimand, Église Anglaise, MCBA — data, budgets, finite geometry, hidden ids,
// footprint fidelity, colliders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { buildLakeside, colliderShapes } from '../src/world/hero-lakeside/models.js';
import { registerColliders } from '../src/world/hero-lakeside/colliders.js';
import { MATS, PBR, DATA_FILE } from '../src/world/hero-lakeside/layout.js';
import { inside, localFrame } from '../src/world/hero-lakeside/kit.js';
import { TH, thaiColumns } from '../src/world/hero-lakeside/thai.js';
import { HOUSES } from '../src/ui/report/places.js';
import { parseFootprints } from '../src/world/buildings/colliders.js';

const pub = (p) => new URL(`../public/data/${p}`, import.meta.url);
const data = JSON.parse(fs.readFileSync(pub(DATA_FILE)));
const footprints = parseFootprints(zlib.gunzipSync(fs.readFileSync(pub('buildings/footprints.bin.gz'))).buffer);
const ground = () => 390;
const built = buildLakeside(data, ground);

function distToRing(ring, x, z) {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    d = Math.min(d, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return d;
}
const byKey = Object.fromEntries(built.sites.map((s) => [s.site.key, s]));

test('data: six sites, small file, hidden ids exist in the footprints', () => {
  assert.deepEqual(data.sites.map((s) => s.key).sort(), ['anglaise', 'haldimand', 'mcba', 'mudac', 'museum', 'thai']);
  assert.ok(fs.statSync(pub(DATA_FILE)).size < 100_000);
  assert.deepEqual(built.ids.sort((a, b) => a - b), [1216, 1760, 2540, 2640, 2723, 2752, 2778]);
  for (const id of built.ids) assert.ok(footprints.some((f) => f.id === id), `footprint ${id} missing`);
  for (const s of data.sites) assert.ok(Number.isFinite(s.center[0]) && s.radius > 0 && s.nearDist > 50, s.key);
});

test('budgets: ≤ 8 materials, ≤ 60k triangles near, ≤ 5k far, far ≪ near', () => {
  const near = built.sites.reduce((t, s) => t + s.near.triangles, 0);
  const far = built.sites.reduce((t, s) => t + s.far.triangles, 0);
  assert.ok(MATS.length <= 8);
  assert.ok(near <= 60_000, `near ${near}`);
  assert.ok(far <= 5_000, `far ${far}`);
  for (const s of built.sites) assert.ok(s.far.triangles < s.near.triangles / 4, `${s.site.key} far ${s.far.triangles} vs ${s.near.triangles}`);
  for (const s of built.sites) assert.ok(s.near.triangles > 1500, `${s.site.key} too plain`);
});

test('geometry: finite, unit normals, consistent attributes, colours in [0, 1]', () => {
  for (const s of built.sites) for (const kit of [s.near, s.far]) for (const [name, p] of Object.entries(kit.parts)) {
    const n = p.pos.length / 3;
    assert.equal(p.nrm.length, n * 3); assert.equal(p.col.length, n * 3); assert.equal(p.uv.length, n * 2);
    for (const v of p.pos) assert.ok(Number.isFinite(v), `${s.site.key} ${name} position`);
    for (const v of p.uv) assert.ok(Number.isFinite(v), `${s.site.key} ${name} uv`);
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(p.nrm[3 * i], p.nrm[3 * i + 1], p.nrm[3 * i + 2]);
      assert.ok(Math.abs(l - 1) < 1e-3, `${s.site.key} ${name} normal ${l}`);
    }
    for (const c of p.col) assert.ok(c >= 0 && c <= 1.0001, `${s.site.key} ${name} colour ${c}`);
  }
});

test('placement: each model sits on its footprint and reaches the measured height', () => {
  for (const s of built.sites) {
    const rings = footprints.filter((f) => s.site.ids.includes(f.id)).map((f) => { const r = []; for (let i = 0; i < f.ring.length; i += 2) r.push([f.ring[i], f.ring[i + 1]]); return r; });
    let n = 0, on = 0, top = -Infinity;
    for (const p of Object.values(s.far.parts)) for (let i = 0; i < p.pos.length; i += 3) {
      top = Math.max(top, p.pos[i + 1]);
      if (p.pos[i + 1] < s.site.yMax - 3) continue; // roof level only (the park's columns and cauldron stand outside)
      n++;
      const x = p.pos[i], z = p.pos[i + 2];
      if (rings.some((r) => inside(r, x, z) || distToRing(r, x, z) < 3.5)) on++; // the museum's louvres overhang 2.4 m (3.4 m at the corners)
    }
    assert.ok(n > 20 && on / n > 0.95, `${s.site.key}: ${on}/${n} far vertices near the footprint`);
    assert.ok(Math.abs(top - s.site.yMax) < 1.5, `${s.site.key}: top ${top.toFixed(1)} vs ${s.site.yMax}`);
  }
  // the tower's crown is broken (ragged), the church has its flèche
  const tower = byKey.haldimand.near.parts.ashlar.pos;
  const ys = []; for (let i = 1; i < tower.length; i += 3) ys.push(tower[i]);
  assert.ok(Math.max(...ys) - data.sites.find((q) => q.key === 'haldimand').g > 6.8);
});

test('PBR sets exist with source.json and CC0 / own-work licence', () => {
  for (const p of Object.values(PBR)) {
    const src = JSON.parse(fs.readFileSync(pub(`materials/${p.set}/source.json`)));
    assert.ok(Array.isArray(src.maps) || typeof src.maps === 'object', p.set);
    assert.ok(fs.existsSync(pub(`materials/${p.set}/albedo.webp`)), p.set);
  }
  for (const set of ['hero-lakeside-rubble', 'hero-lakeside-marble', 'hero-lakeside-brick']) {
    const src = JSON.parse(fs.readFileSync(pub(`materials/${set}/source.json`)));
    assert.equal(src.license, 'CC0-1.0');
    const bytes = fs.readdirSync(pub(`materials/${set}`)).reduce((t, f) => t + fs.statSync(pub(`materials/${set}/${f}`)).size, 0);
    assert.ok(bytes < 1_200_000, `${set} ${bytes}`);
  }
});

test('colliders: columns, cauldron, stele, church plan and buttresses; registered through the world API', async () => {
  const shapes = colliderShapes(data, ground);
  assert.equal(shapes.filter((s) => s.circle).length, 14); // 8 columns + the cauldron, the plate at the Thai pavilion, 4 columns of the kiosk in the park
  assert.ok(shapes.some((s) => s.id.endsWith(':stele')));
  assert.ok(shapes.some((s) => s.id.endsWith(':plan')));
  for (const s of shapes) {
    assert.ok(s.yMax > s.yMin, s.id);
    if (s.ring) for (const v of s.ring) assert.ok(Number.isFinite(v));
  }
  const calls = [];
  const world = { addPolygon: (r, o) => calls.push(['poly', r, o]), addCircle: (x, z, r, o) => calls.push(['circle', r, o]) };
  const res = await registerColliders(world, { assets: { loadJSON: async () => data }, heightfield: { getHeight: ground }, config: {} });
  assert.equal(res.count, shapes.length);
  assert.equal(calls.length, shapes.length);
  // the museum's columns stand outside its footprint (on the esplanade), the entrance recess stays open
  const mus = footprints.filter((f) => f.id === 2540).map((f) => { const r = []; for (let i = 0; i < f.ring.length; i += 2) r.push([f.ring[i], f.ring[i + 1]]); return r; });
  for (const s of shapes.filter((q) => q.circle && q.id.includes(':col'))) assert.ok(!mus.some((r) => inside(r, s.circle[0], s.circle[1])), s.id);
});

test('MCBA: brick fins in relief on the plaza side, blind trackside wall, colliders cover the fins', () => {
  const site = data.sites.find((s) => s.key === 'mcba');
  const { near, far } = byKey.mcba;
  assert.ok(near.parts.brick.triangles > 900, `brick ${near.parts.brick.triangles}`); // ~95 fins
  assert.ok(far.parts.brick.triangles < 260);
  // fins stand proud of the north wall: brick vertices up to ~0.85 m north of the wall plane, along the whole length
  const th = (site.frame.deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const p = near.parts.brick.pos;
  let finVerts = 0, aMin = Infinity, aMax = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - site.frame.ox, z = p[i + 2] - site.frame.oz;
    const a = x * c + z * s, b = -x * s + z * c;
    if (b < -20.4 - 0.5) { finVerts++; aMin = Math.min(aMin, a); aMax = Math.max(aMax, a); }
  }
  assert.ok(finVerts > 400 && aMin < 3 && aMax > 143, `${finVerts} fin vertices over a ${aMin}..${aMax}`);
  const shapes = colliderShapes(data, ground).filter((q) => q.id.startsWith('hero-lakeside:mcba:'));
  assert.ok(shapes.some((q) => q.id.endsWith(':body')) && shapes.filter((q) => q.id.includes(':entrance')).length === 3);
});


test('Pavillon thaïlandais: open hall on twelve columns under two crossing roofs of orange tiles and a gold spire, after laser and photos (report 85)', () => {
  const site = data.sites.find((s) => s.key === 'thai'), LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), { near, far } = byKey.thai;
  const pts = Object.entries(near.parts).flatMap(([m, p]) => { const o = []; for (let i = 0; i < p.pos.length; i += 9) o.push({ m, c: p.col.slice(i, i + 3), v: [0, 3, 6].map((j) => { const [a, b] = LF.L(p.pos[i + j], p.pos[i + j + 2]); return [a, p.pos[i + j + 1] - site.g, b]; }) }); return o; });
  // laser 2025: lower eave 4.0 m over the court and 3.75 m from the centre, ridges at 7.1 (3.3 m out) and 8.0 m; the spire goes on above its last point at 12.3 m
  const top = (a, b, r = 0.2) => Math.max(...pts.flatMap((t) => t.v.filter((p) => Math.hypot(p[0] - a, p[2] - b) < r).map((p) => p[1])));
  for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { assert.ok(Math.abs(top(a * 2.3, b * 2.3) - 7.1) < 0.2, `outer ridge ${top(a * 2.3, b * 2.3)}`); assert.ok(Math.abs(top(a * 1.4, b * 1.4) - 8.05) < 0.25, `inner ridge ${top(a * 1.4, b * 1.4)}`); }
  const tiles = pts.filter((t) => t.m === 'marble' && t.c[0] > 3 * t.c[2] && t.c[1] > 0.1 && t.c[0] > 0.25), low = tiles.flatMap((t) => t.v).filter((p) => p[1] < 5.1);
  assert.ok(tiles.length > 5000, `${tiles.length} triangles of tiles`); assert.ok(Math.abs(Math.min(...low.map((p) => p[1])) - 4.05) < 0.1); assert.ok(Math.max(...low.map((p) => Math.abs(p[0]))) < 3.85);
  assert.ok(top(0, 0) > 15 && top(0, 0) < 15.6);
  // the hall is open: between the columns nothing stands over the railings and their posts and under the arches
  const inHall = pts.filter((t) => t.v.every((p) => p[1] > 2.07 && p[1] < 2.6) && t.v.every((p) => thaiColumns().every(([a, b]) => Math.hypot(p[0] - a, p[2] - b) > 0.25)));
  assert.equal(inHall.length, 0); assert.equal(thaiColumns().length, 12);
  assert.ok(near.triangles < 27_000 && far.triangles < 2_600, `${near.triangles} / ${far.triangles}`);
  // one cannot ride through base, columns and steps; the court in front of the steps is free, and "Go to" leads there
  const solid = colliderShapes(data, ground).filter((s) => s.id.startsWith('hero-lakeside:thai:')), hit = (a, b) => { const [x, z] = LF.W(a, b); return solid.some((s) => (s.ring ? inside(Array.from({ length: s.ring.length / 2 }, (_, i) => [s.ring[2 * i], s.ring[2 * i + 1]]), x, z) : Math.hypot(x - s.circle[0], z - s.circle[1]) < s.circle[2])); };
  for (const [a, b] of [...thaiColumns(), [0, 3.1], [0, 4.2], [4.3, 0], [-4.3, 0]]) assert.ok(hit(a, b), `${a}, ${b}`);
  for (const b of [5, 6, 7, 8]) assert.ok(!hit(0, b));
  const place = HOUSES.find((h) => h[0] === 'Pavillon thaïlandais'), [a, b] = LF.L(place[2], place[3]); assert.ok(Math.abs(a) < 2 && b > 5 && b < 8.5);
  assert.ok(TH.floor > 0.5);
});
